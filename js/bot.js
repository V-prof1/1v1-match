// IA que devolve o mesmo comando de Entrada.ler(). Chame ler() uma vez antes de cada passo().
import { comandoVazio } from './entrada.js';
import { ESCALA } from './combate.js';

// reacao: atraso em quadros; erro: chance de errar o tempo; recuperacao: chance de voltar ao palco direito
const n = (reacao, erro, agressao, bloqueio, parry, esquiva, recuperacao, parede) =>
  ({ reacao, erro, agressao, bloqueio, parry, esquiva, recuperacao, parede });
export const NIVEIS = {
  'Easy':       n(30, .50, .20, .10, 0,   0,   .25, false),
  'Normal':     n(22, .35, .35, .30, .05, .03, .50, false),
  'Médio':      n(16, .25, .50, .40, .15, .10, .70, true),
  'Alta':       n(12, .16, .65, .40, .25, .20, .85, true),
  'Pro Player': n(8,  .08, .75, .30, .40, .28, .95, true),
  'Masoquista': n(7,  .08, 1.0, 0,   .50, .40, .90, true), // nunca só bloqueia: arrisca tudo
  'Hardcore':   n(3,  .01, .90, .05, .55, .39, 1.0, true),
};

export class Bot {
  constructor(nivel = 'Normal', indice = 1) {
    this.p = NIVEIS[nivel];
    this.indice = indice;
    this.reiniciar();
  }

  reiniciar() {
    Object.assign(this, { historico: [], quadro: -1, ultimo: comandoVazio(), plano: null, bloquear: 0,
      espera: 0, esperaPulo: 0, volta: null });
  }

  ler(luta) {
    // em câmera lenta a simulação não anda: mantém o que está segurado
    if (luta.quadro === this.quadro) return { ...this.ultimo, apertou: comandoVazio().apertou };
    this.quadro = luta.quadro;
    const eu = luta.lutadores[this.indice], outro = luta.lutadores[1 - this.indice];
    const { x, y, estado, t, golpe } = outro;
    this.historico.unshift({ x, y, estado, t, golpe, quadro: luta.quadro });
    this.historico.length = Math.min(this.historico.length, 40);
    const visto = this.historico[Math.min(this.p.reacao, this.historico.length - 1)];
    const cmd = comandoVazio();
    const apertar = a => { cmd.apertou[a] = cmd.segurado[a] = true; };
    this.espera--;
    this.esperaPulo--;

    if (!this._recuperar(eu, cmd, apertar) && !this._defender(eu, outro, visto, cmd, apertar)) {
      this._atacar(eu, outro, visto, cmd, apertar);
    }
    return (this.ultimo = cmd);
  }

  _recuperar(eu, cmd, apertar) {
    const fora = eu.x < 56 || eu.x > 264 || eu.y > 152;
    if (!fora || (eu.noChao && eu.y <= 150)) {
      this.volta = null;
      return false;
    }
    this.volta ??= Math.random() < this.p.recuperacao; // decide uma vez por queda
    cmd.x = Math.sign(160 - eu.x);
    if (eu.estado !== 'livre' || eu.vy <= 0 || this.esperaPulo > 0) return true;
    const fundo = eu.y > (this.volta ? 140 : 175); // quem erra pula tarde
    if (eu.parede && this.p.parede && this.volta && eu.paredes < 3) apertar('pulo');
    else if (fundo && eu.duplo) apertar('pulo');
    else if (fundo && this.volta && !eu.recarga) {
      cmd.y = -1;
      apertar('dash');
    } else return true;
    this.esperaPulo = 12;
    return true;
  }

  _defender(eu, outro, visto, cmd, apertar) {
    if (this.bloquear > 0) {
      this.bloquear--;
      cmd.segurado.bloqueio = true;
      return true;
    }
    if (visto.estado !== 'ataque') return false;
    const inicio = visto.quadro - visto.t;
    if (this.plano?.inicio !== inicio) {
      const s = Math.random(), p = this.p;
      const tipo = s < p.parry ? 'parry' : s < p.parry + p.esquiva ? 'esquiva'
        : s < p.parry + p.esquiva + p.bloqueio ? 'bloqueio' : null;
      const desvio = Math.random() < p.erro ? (Math.random() < .5 ? -1 : 1) * (4 + Math.random() * 6) : 0;
      this.plano = { inicio, tipo, alvo: (tipo === 'esquiva' ? 1 : 2) + Math.round(desvio), feito: false };
    }
    const plano = this.plano;
    const falta = outro.dados.golpes[visto.golpe].preparo - (this.quadro + 1 - inicio);
    const perto = Math.abs(visto.x - eu.x) < 45 && Math.abs(visto.y - eu.y) < 50;
    if (!plano.tipo || plano.feito || !perto || falta < -4) return false;
    const antecedencia = plano.tipo === 'bloqueio' ? 10 : plano.alvo;
    if (falta > antecedencia) return plano.tipo !== 'bloqueio'; // espera parado o momento certo
    plano.feito = true;
    if (plano.tipo === 'esquiva' && !eu.recarga) {
      cmd.x = Math.sign(visto.x - eu.x) || 1;
      apertar('dash');
    } else if (eu.noChao) {
      apertar('bloqueio');
      this.bloquear = plano.tipo === 'bloqueio' ? 18 : 6;
    }
    return true;
  }

  _atacar(eu, outro, visto, cmd, apertar) {
    const dx = visto.x - eu.x, dy = visto.y - eu.y, lado = Math.sign(dx) || 1;
    const golpes = eu.dados.golpes;
    const alcance = g => Math.max(...g.hitboxes.map(h => h.x + h.l)) * ESCALA + 4;
    if (outro.estado === 'morto') {
      cmd.x = Math.abs(160 - eu.x) > 20 ? Math.sign(160 - eu.x) : 0;
      return;
    }
    if (Math.abs(dx) > alcance(golpes.ataque_leve) * 0.8) cmd.x = lado;
    // não persegue para fora do palco
    if ((eu.x < 62 && cmd.x < 0) || (eu.x > 258 && cmd.x > 0)) cmd.x = 0;
    if (dy < -25 && this.esperaPulo <= 0 && Math.random() < this.p.agressao * .3) {
      apertar('pulo');
      this.esperaPulo = 18;
    }
    if (dy > 25 && eu.noChao && eu.y < 150) cmd.y = 1;

    const punir = visto.estado === 'atordoado';
    const nome = !eu.noChao ? 'ataque_aereo' : punir && Math.random() > this.p.erro ? 'ataque_pesado'
      : Math.random() < .2 ? 'ataque_pesado' : 'ataque_leve';
    if (this.espera <= 0 && Math.abs(dy) < 30 && Math.abs(dx) < alcance(golpes[nome]) &&
        Math.random() < this.p.agressao * (punir ? 1 : .4)) {
      cmd.x = lado;
      apertar(nome === 'ataque_pesado' ? 'pesado' : 'leve');
      this.espera = Math.round(12 + (1 - this.p.agressao) * 60);
    }
  }
}
