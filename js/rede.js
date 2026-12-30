// Multiplayer local. O host roda o Combate; o convidado envia comandos e desenha o que recebe.
import { ACOES, comandoVazio } from './entrada.js';

const EFEITOS = ['esquivaPerfeita', 'clash', 'parry', 'atordoado', 'pararAtordoado', 'limpar'];

export function conectar(endereco, aoReceber, aoCair) {
  let url = endereco.trim().replace(/^\w+:\/\//, '').replace(/\/.*$/, '');
  if (!url) throw new Error('Digite o endereço que o servidor mostrou.');
  if (!url.includes(':')) url += ':8080';
  const ws = new WebSocket(`ws://${url}`);
  ws.onmessage = e => aoReceber(JSON.parse(e.data));
  ws.onclose = () => aoCair();
  return {
    enviar: m => ws.readyState === 1 && ws.send(JSON.stringify(m)),
    fechar: () => { ws.onclose = null; ws.close(); },
  };
}

// ---------- host ----------
export class Host {
  constructor(luta) {
    this.luta = luta;
    this.eventos = [];
    this.ultimo = -1;
    this.cmd = comandoVazio();
    const remoto = luta.lutadores[1];
    remoto.remoto = true;
    const esqs = luta.lutadores.map(f => f.esq);
    for (const nome of EFEITOS) {
      const original = luta.fx[nome].bind(luta.fx);
      luta.fx[nome] = (...args) => {
        original(...args);
        // esqueletos viram índices para poder viajar pela rede
        this.eventos.push([nome, args.map(a => (esqs.includes(a) ? { esq: esqs.indexOf(a) } : a))]);
      };
    }
  }

  receber(m) {
    const apertou = { ...this.cmd.apertou };
    for (const a of ACOES) apertou[a] ||= !!m.c.apertou[a];
    this.cmd = { ...m.c, apertou };
    // atraso = quadros entre o que o convidado via ao apertar e agora
    this.luta.lutadores[1].atraso = Math.max(0, Math.min(10, this.luta.quadro - m.q));
  }

  comando() {
    const c = this.cmd;
    this.cmd = { ...c, apertou: comandoVazio().apertou };
    return c;
  }

  foto() {
    const l = this.luta;
    if (l.quadro === this.ultimo && !this.eventos.length) return null;
    this.ultimo = l.quadro;
    return {
      tipo: 'foto', q: l.quadro, hud: l.placar(), fim: l.terminou, vencedor: l.vencedor,
      fx: this.eventos.splice(0),
      f: l.lutadores.map(({ esq, x, y, dir }) => ({
        x, y, dir, estado: esq.estado, n: esq.quadro, noAr: esq.noAr,
        vis: esq.grupo.getAttribute('visibility'), op: esq.grupo.getAttribute('opacity'),
      })),
    };
  }
}

// ---------- convidado ----------
export function aplicarFoto(luta, foto, anterior) {
  const passos = anterior ? Math.min(5, Math.max(0, foto.q - anterior.q)) : 1;
  foto.f.forEach((d, i) => {
    const esq = luta.lutadores[i].esq;
    const novo = d.estado !== esq.estado || d.n < esq.quadro;
    esq.tocar(d.estado, { reiniciar: novo, noAr: d.noAr });
    for (let k = 0; k < 20 && esq.quadro < d.n; k++) esq.atualizar();
    esq.posicionar(d.x, d.y, d.dir, 0.4);
    for (const [nome, valor] of [['visibility', d.vis], ['opacity', d.op]]) {
      if (valor) esq.grupo.setAttribute(nome, valor);
      else esq.grupo.removeAttribute(nome);
    }
  });
  for (let k = 0; k < passos; k++) luta.fx.atualizar();
  for (const [nome, args] of foto.fx) {
    luta.fx[nome](...args.map(a => (a && a.esq !== undefined ? luta.lutadores[a.esq].esq : a)));
  }
}
