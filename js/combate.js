// Regras e física da luta. Chame passo(comandos) exatamente 60 vezes por segundo.
import { Esqueleto } from './esqueleto.js';
import { Efeitos } from './efeitos.js';
import { LUTADORES, REGRAS, HURTBOX, noPalco, sobrepoem, hitboxAtual, empurraoDe } from './lutadores.js';
import { ACOES, comandoVazio } from './entrada.js';

export const ESCALA = 0.4; // lutadores de ~40 unidades num palco de 320 x 180
export const PLATAFORMAS = [
  { x: 50, y: 150, l: 220, a: 50, solida: true },
  { x: 72, y: 108, l: 56, a: 4 },
  { x: 192, y: 108, l: 56, a: 4 },
];
const MEIA = HURTBOX.l * ESCALA / 2, ALTURA = HURTBOX.a * ESCALA;
const GRAVIDADE = 0.22, QUEDA_MAX = 4.5, PULO = -4.4, VEL_DASH = 5;
const FORCA = 0.35;       // ajuste geral do empurrão definido em lutadores.js
const ESPERA_PARRY = 20;  // impede parry apertando o bloqueio sem parar
const ATRASO_MAX = 10;    // quadros de compensação para o jogador remoto
const BUFFER = 6;         // quadros em que um aperto antecipado continua valendo
const LIMITES = { esquerda: -50, direita: 370, cima: -100, baixo: 250 };
const INICIO = [{ x: 100, dir: 1 }, { x: 220, dir: -1 }];

export class Combate {
  static async criar(palco, { p1 = 'jack', p2 = 'kaell', pasta = '.' } = {}) {
    const c = new Combate();
    c.palco = palco;
    c.cenario = palco.appendChild(document.createElementNS(palco.namespaceURI, 'g'));
    for (const p of PLATAFORMAS) {
      const r = c.cenario.appendChild(document.createElementNS(palco.namespaceURI, 'rect'));
      const dados = { x: p.x, y: p.y, width: p.l, height: p.a, rx: 2, fill: '#3d3a52', stroke: '#1A1423' };
      for (const [n, v] of Object.entries(dados)) r.setAttribute(n, v);
    }
    c.lutadores = [];
    for (const [i, nome] of [p1, p2].entries()) {
      const esq = await Esqueleto.carregar(`${pasta}/${nome}.svg`, palco, nome);
      c.lutadores.push({ i, esq, dados: LUTADORES[nome], remoto: false, atraso: 0 });
    }
    c.fx = new Efeitos(palco, { escala: ESCALA });
    c.reiniciar();
    return c;
  }

  reiniciar() {
    this.fx.limpar();
    Object.assign(this, { lento: 0, acumulado: 0, terminou: false, vencedor: null, quadro: 0, pendentes: [] });
    for (const f of this.lutadores) {
      f.vidas = 3;
      f.pendente = comandoVazio();
      this._nascer(f, 150);
      this._posicionar(f);
    }
  }

  placar() {
    return this.lutadores.map(f => ({
      nome: f.dados.nome, dano: Math.round(f.dano), vidas: f.vidas,
      guarda: f.guarda / f.dados.guarda.maxima, recargaDash: f.recarga / REGRAS.recargaDash,
    }));
  }

  destruir() {
    this.fx.limpar();
    this.fx.camada.remove();
    this.cenario.remove();
    this.lutadores.forEach(f => f.esq.grupo.remove());
  }

  passo(comandos) {
    // guarda os apertos, mesmo nos quadros pulados pela câmera lenta
    this.lutadores.forEach((f, i) => {
      const c = comandos[i] || comandoVazio();
      const apertou = { ...f.pendente.apertou };
      for (const a of ACOES) apertou[a] ||= c.apertou[a];
      f.pendente = { ...c, apertou };
    });
    if (this.lento > 0) {
      this.lento--;
      this.acumulado += 0.25;
      if (this.acumulado < 1) return;
      this.acumulado -= 1;
    }
    this.quadro++;
    for (const f of this.lutadores) {
      const cmd = f.pendente;
      f.pendente = { ...cmd, apertou: comandoVazio().apertou };
      if (!this.terminou) this._controlar(f, cmd);
      if (f.estado !== 'morto' && f.estado !== 'fim') this._mover(f, cmd);
      this._animar(f);
      f.esq.atualizar();
      this._posicionar(f);
    }
    if (!this.terminou) {
      this._resolverGolpes();
      this._julgarPendentes();
      this._checarQuedas();
    }
    this.fx.atualizar();
  }

  _nascer(f, y) {
    const ini = INICIO[f.i];
    Object.assign(f, {
      x: ini.x, y, dir: ini.dir, vx: 0, vy: 0, noChao: y === 150, parede: 0,
      estado: 'livre', t: 0, dur: 0, golpe: null, acertou: false, dano: 0,
      guarda: f.dados.guarda.maxima, esperaGuarda: 0, quebrado: false,
      recarga: 0, idadeDash: 99, origemDash: null, duplo: true, paredes: 0,
      idadeBloqueio: 99, parryValido: false, esperaParry: 0, invul: 0,
      anim: null, animT: 0, buffer: {}, apertadoEm: {}, adiantar: 0,
    });
    f.esq.grupo.removeAttribute('visibility');
    f.esq.rastros.replaceChildren();
    f.esq.tocar('parado', { reiniciar: true });
  }

  _entrar(f, estado, dur) {
    if (f.estado === 'bloqueio' && estado !== 'bloqueio') f.esperaParry = ESPERA_PARRY;
    Object.assign(f, { estado, dur, t: 0 });
  }

  _controlar(f, cmd) {
    f.t++;
    f.idadeDash++;
    f.idadeBloqueio++;
    f.animT--;
    for (const k of ['recarga', 'invul', 'esperaParry', 'esperaGuarda']) if (f[k] > 0) f[k]--;
    for (const a of ACOES) {
      if (cmd.apertou[a]) {
        f.buffer[a] = BUFFER;
        f.apertadoEm[a] = this.quadro - (f.remoto ? f.atraso : 0);
      }
      else if (f.buffer[a] > 0) f.buffer[a]--;
    }
    if (!f.esperaGuarda && f.estado !== 'bloqueio' && !f.quebrado) {
      f.guarda = Math.min(f.dados.guarda.maxima, f.guarda + f.dados.guarda.recuperacao);
    }

    if (f.estado === 'morto') {
      if (f.t >= f.dur) {
        this._nascer(f, 60);
        Object.assign(f, { invul: 120, anim: null });
        this._entrar(f, 'renascendo', 21);
      }
      return;
    }
    if (f.estado !== 'livre' && f.estado !== 'bloqueio') {
      if (f.t < f.dur) return;
      if (f.quebrado) {
        f.quebrado = false;
        f.guarda = f.dados.guarda.maxima;
      }
      if (f.estado === 'dash') {
        f.vx *= 0.35;
        f.vy *= 0.3;
      }
      f.golpe = null;
      this._entrar(f, 'livre', 0);
    }

    const usar = a => f.buffer[a] > 0 && !(f.buffer[a] = 0);
    // quadros desde que o botão foi apertado na tela de quem joga (0 para jogador local)
    const idade = a => (f.remoto ? Math.min(ATRASO_MAX, this.quadro - (f.apertadoEm[a] ?? this.quadro)) : 0);
    if (!f.recarga && usar('dash')) {
      let dx = cmd.x, dy = cmd.y;
      if (!dx && !dy) dx = f.dir;
      const m = Math.hypot(dx, dy);
      f.vx = dx / m * VEL_DASH;
      f.vy = dy / m * VEL_DASH;
      if (dx) f.dir = Math.sign(dx);
      Object.assign(f, { recarga: REGRAS.recargaDash, idadeDash: idade('dash'), origemDash: { x: f.x, y: f.y } });
      this._entrar(f, 'dash', REGRAS.quadrosDash);
      return;
    }
    if (f.noChao && cmd.segurado.bloqueio && !(f.buffer.pulo > 0)) {
      if (f.estado !== 'bloqueio') {
        f.parryValido = !f.esperaParry;
        f.idadeBloqueio = cmd.apertou.bloqueio && f.remoto ? f.atraso : 0;
        this._entrar(f, 'bloqueio', 0);
      }
      if (Math.abs(cmd.x) > 0.3) f.dir = Math.sign(cmd.x);
      return;
    }
    if (f.estado === 'bloqueio') this._entrar(f, 'livre', 0);
    if (Math.abs(cmd.x) > 0.2) f.dir = Math.sign(cmd.x);

    if (f.buffer.pulo > 0) {
      if (f.noChao) this._pular(f, 'pulo', PULO);
      else if (f.parede && f.paredes < 3) {
        f.paredes++;
        f.duplo = true;
        f.dir = f.parede;
        f.vx = f.parede * 2.4;
        this._pular(f, 'wall_jump', PULO * 0.95);
      } else if (f.duplo) {
        f.duplo = false;
        this._pular(f, 'pulo_duplo', PULO * 0.9);
      }
    }
    const pesado = usar('pesado'), leve = usar('leve');
    if (pesado || leve) {
      const nome = !f.noChao ? 'ataque_aereo' : pesado ? 'ataque_pesado' : 'ataque_leve';
      const g = f.dados.golpes[nome];
      this._entrar(f, 'ataque', g.preparo + g.ativo + g.recuperacao);
      Object.assign(f, { golpe: nome, acertou: false, anim: null, novo: true });
      // o golpe remoto já começa adiantado, sem pular os quadros ativos
      f.t = Math.min(idade(pesado ? 'pesado' : 'leve'), g.preparo - 1);
      f.adiantar = f.t;
    }
  }

  _pular(f, anim, vy) {
    Object.assign(f, { vy, noChao: false, anim, animT: 14, parede: 0 });
    f.buffer.pulo = 0;
  }

  _mover(f, cmd) {
    const v = f.dados.velocidade;
    if (f.estado === 'renascendo') return;
    if (f.estado === 'livre') {
      f.vx = f.noChao ? cmd.x * v : f.vx + (cmd.x * v - f.vx) * 0.15;
    } else if (f.estado === 'atordoado') f.vx *= f.noChao ? 0.88 : 0.95;
    else if (f.estado !== 'dash') f.vx *= f.noChao ? 0.8 : 0.96;
    if (f.estado !== 'dash') f.vy = Math.min(f.vy + GRAVIDADE, f.estado === 'atordoado' ? 20 : QUEDA_MAX);

    const antes = { x: f.x, y: f.y }, estavaNoChao = f.noChao;
    f.x += f.vx;
    f.y += f.vy;
    f.noChao = false;
    for (const p of PLATAFORMAS) {
      const dentro = f.x + MEIA > p.x && f.x - MEIA < p.x + p.l;
      const pousou = dentro && f.vy >= 0 && antes.y <= p.y && f.y >= p.y;
      const desceu = !p.solida && cmd.y > 0.7;
      if (pousou && !desceu) {
        Object.assign(f, { y: p.y, vy: 0, noChao: true, duplo: true, paredes: 0 });
      } else if (p.solida && dentro && f.y > p.y && f.y - ALTURA < p.y + p.a) {
        if (antes.x + MEIA <= p.x) { f.x = p.x - MEIA; f.vx = 0; }
        else if (antes.x - MEIA >= p.x + p.l) { f.x = p.x + p.l + MEIA; f.vx = 0; }
        else if (antes.y - ALTURA >= p.y + p.a) { f.y = p.y + p.a + ALTURA; f.vy = 0; }
      }
    }
    // parede = lado para onde o wall jump empurra: -1 na borda esquerda, +1 na direita
    const s = PLATAFORMAS[0];
    f.parede = 0;
    if (!f.noChao && f.y > s.y && f.y - ALTURA < s.y + s.a) {
      if (Math.abs(f.x - (s.x - MEIA)) < 1.5) f.parede = -1;
      else if (Math.abs(f.x - (s.x + s.l + MEIA)) < 1.5) f.parede = 1;
    }
    if (f.parede && f.estado === 'livre' && cmd.x * f.parede < 0) f.vy = Math.min(f.vy, 0.9);
    if (f.noChao && !estavaNoChao) {
      if (f.golpe === 'ataque_aereo') {
        f.golpe = null;
        this._entrar(f, 'livre', 0);
      }
      f.anim = 'aterrissar';
      f.animT = 6;
    }
  }

  _animar(f) {
    const tocar = (e, o) => f.esq.tocar(e, o);
    switch (f.estado) {
      case 'ataque':
        tocar(f.golpe, { reiniciar: !!f.novo });
        for (; f.adiantar > 0; f.adiantar--) f.esq.atualizar();
        f.novo = false;
        break;
      case 'dash': tocar('dash', { noAr: !f.noChao, reiniciar: f.t === 0 }); break;
      case 'bloqueio': tocar('bloqueio'); break;
      case 'esquiva': tocar('esquiva_perfeita', { noAr: !f.noChao }); break;
      case 'parry': tocar('parry'); break;
      case 'clash': tocar('clash', { reiniciar: f.t === 0 }); break;
      case 'atordoado': tocar('atordoado', { noAr: !f.noChao }); break;
      case 'renascendo': tocar('renascer'); break;
      case 'morto': break;
      case 'fim':
        if (f.t++ >= 40 || f.final === 'vitoria') tocar(f.final);
        break;
      default:
        if (f.anim && f.animT > 0 && (f.anim === 'aterrissar' ? f.noChao : f.vy < 0)) tocar(f.anim);
        else if (f.noChao) tocar(Math.abs(f.vx) > 0.15 ? 'correr' : 'parado');
        else tocar(f.parede && f.vy > 0 ? 'parede' : 'queda');
    }
  }

  _posicionar(f) {
    f.esq.posicionar(f.x, f.y, f.dir, ESCALA);
    if (f.invul && f.invul % 8 < 4) f.esq.grupo.setAttribute('opacity', 0.45);
    else f.esq.grupo.removeAttribute('opacity');
  }

  _corpo(f, pos = f) {
    return noPalco(HURTBOX, pos.x, pos.y, f.dir, ESCALA);
  }

  // O golpe de b alcança a, e o seu momento ativo está a até 3 quadros de agora?
  _contraGolpe(b, a, caixaA) {
    if (b.estado !== 'ataque' || b.acertou) return false;
    const g = b.dados.golpes[b.golpe], folga = REGRAS.janelaClash;
    if (b.t + 1 < g.preparo + 1 - folga || b.t + 1 > g.preparo + g.ativo + folga) return false;
    return g.hitboxes.some(h => {
      const c = noPalco(h, b.x, b.y, b.dir, ESCALA);
      return sobrepoem(c, caixaA) || sobrepoem(c, this._corpo(a));
    });
  }

  _resolverGolpes() {
    // primeiro decide tudo, depois aplica: nenhum jogador tem prioridade pela ordem
    const eventos = [];
    for (const a of this.lutadores) {
      const d = this.lutadores[1 - a.i];
      if (a.estado !== 'ataque' || a.acertou || !a.esq.ativo) continue;
      if (d.estado === 'morto' || d.estado === 'renascendo' || d.invul) continue;
      const local = hitboxAtual(a.esq);
      if (!local) continue;
      const caixa = noPalco(local, a.x, a.y, a.dir, ESCALA);
      const acerta = sobrepoem(caixa, this._corpo(d));
      const outra = d.estado === 'ataque' && !d.acertou && hitboxAtual(d.esq);
      const armas = outra && sobrepoem(caixa, noPalco(outra, d.x, d.y, d.dir, ESCALA));

      const esquivando = d.estado === 'dash' && d.idadeDash < REGRAS.janelaEsquiva;
      if (esquivando && (acerta || sobrepoem(caixa, this._corpo(d, d.origemDash)))) eventos.push({ tipo: 'esquiva', a, d });
      else if (armas || (acerta && this._contraGolpe(d, a, caixa))) {
        if (!eventos.some(e => e.tipo === 'clash')) eventos.push({ tipo: 'clash', a, d });
      } else if (acerta) {
        const parry = d.estado === 'bloqueio' && d.parryValido && d.idadeBloqueio < REGRAS.janelaParry;
        eventos.push({ tipo: parry ? 'parry' : d.estado === 'bloqueio' ? 'bloqueio' : 'acerto', a, d });
      }
    }
    for (const { tipo, a, d } of eventos) {
      // contra jogador remoto, espera a resposta dele chegar antes de confirmar o golpe
      if (d.atraso && (tipo === 'acerto' || tipo === 'bloqueio')) {
        a.acertou = true;
        this.pendentes.push({
          a, d, golpe: a.golpe, dir: a.dir, quadro: this.quadro, prazo: this.quadro + d.atraso,
          caixa: noPalco(hitboxAtual(a.esq), a.x, a.y, a.dir, ESCALA),
        });
      } else this['_' + tipo](a, d);
    }
  }

  // Julga pelo quadro do golpe (p.quadro) contra o quadro em que o botão foi apertado.
  _julgarPendentes() {
    this.pendentes = this.pendentes.filter(p => {
      if (this.quadro < p.prazo) return true;
      const { a, d } = p;
      if (d.estado === 'morto' || d.invul) return false;
      const passou = this.quadro - p.quadro;
      const antes = idade => idade - passou; // quadros entre o aperto e o golpe
      const dentro = (idade, janela) => antes(idade) >= 0 && antes(idade) < janela;
      const atual = { golpe: a.golpe, dir: a.dir };
      Object.assign(a, { golpe: p.golpe, dir: p.dir });
      let tipo = d.estado === 'bloqueio' ? 'bloqueio' : 'acerto';
      if (d.estado === 'dash' && dentro(d.idadeDash, REGRAS.janelaEsquiva)) tipo = 'esquiva';
      else if (d.estado === 'bloqueio' && d.parryValido && dentro(d.idadeBloqueio, REGRAS.janelaParry)) tipo = 'parry';
      else if (this._contraGolpe({ ...d, t: d.t - passou }, a, p.caixa)) tipo = 'clash';
      this['_' + tipo](a, d);
      if (tipo === 'bloqueio' || tipo === 'acerto' || tipo === 'esquiva') Object.assign(a, atual);
      return false;
    });
  }

  _esquiva(a, d) {
    a.acertou = true;
    d.recarga = 0;
    d.invul = a.dados.golpes[a.golpe].ativo;
    this.fx.esquivaPerfeita(d.esq);
    this._entrar(d, 'esquiva', REGRAS.quadrosDash);
    d.vx *= 0.4;
    d.vy *= 0.4;
    this.lento = 12;
    this.acumulado = 0;
  }

  _clash(a, d) {
    this.fx.clash(a.esq, d.esq);
    const lado = Math.sign(a.x - d.x) || -a.dir;
    for (const [f, s] of [[a, lado], [d, -lado]]) {
      f.golpe = null;
      f.vx = s * 2.2;
      this._entrar(f, 'clash', 15);
    }
  }

  _parry(a, d) {
    this.fx.parry(d.esq);
    this.fx.atordoado(a.esq, { quadros: 30 });
    a.golpe = null;
    this._entrar(a, 'atordoado', 30);
    this._entrar(d, 'parry', 12);
    d.esperaParry = 0;
  }

  _bloqueio(a, d) {
    const g = a.dados.golpes[a.golpe];
    a.acertou = true;
    d.guarda -= g.danoGuarda;
    d.esperaGuarda = d.dados.guarda.espera;
    d.vx = a.dir * 1.6;
    if (d.guarda > 0) return;
    d.guarda = 0;
    d.quebrado = true;
    this._entrar(d, 'atordoado', REGRAS.quadrosQuebraGuarda);
    this.fx.atordoado(d.esq, { quebra: true });
  }

  _acerto(a, d) {
    const g = a.dados.golpes[a.golpe];
    a.acertou = true;
    d.dano += g.dano;
    const v = empurraoDe(g, d.dano, d.dados.peso, a.dir);
    d.vx = v.x * FORCA;
    d.vy = v.y * FORCA;
    if (d.vy < 0) d.noChao = false;
    d.golpe = null;
    this.fx.pararAtordoado(d.esq);
    this._entrar(d, 'atordoado', g.atordoa + Math.min(30, Math.round(d.dano * 0.12)));
  }

  _checarQuedas() {
    const caiu = this.lutadores.filter(f => f.estado !== 'morto' &&
      (f.x < LIMITES.esquerda || f.x > LIMITES.direita || f.y < LIMITES.cima || f.y > LIMITES.baixo));
    for (const f of caiu) {
      f.vidas--;
      this.fx.pararAtordoado(f.esq);
      f.esq.grupo.setAttribute('visibility', 'hidden');
      this._entrar(f, 'morto', 40);
    }
    if (this.lutadores.some(f => f.vidas <= 0)) this._encerrar();
  }

  _encerrar() {
    this.terminou = true;
    this.pendentes = [];
    this.lento = 0;
    this.fx.limpar();
    const vivos = this.lutadores.filter(f => f.vidas > 0);
    this.vencedor = vivos.length === 1 ? vivos[0].dados.id : 'empate';
    for (const f of this.lutadores) {
      const final = f.vidas > 0 ? 'vitoria' : 'derrota';
      this._nascer(f, 150);
      Object.assign(f, { estado: 'fim', final });
      if (final === 'derrota') f.esq.tocar('nocaute');
      this._posicionar(f);
    }
  }
}
