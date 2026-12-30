// Touch, teclado e controle convertidos no mesmo comando por quadro:
// { x, y, segurado: {pulo, dash, leve, pesado, bloqueio}, apertou: {...} }   (y positivo = baixo)
export const ACOES = ['pulo', 'dash', 'leve', 'pesado', 'bloqueio'];
const ZONA_MORTA = 0.2;
const TECLAS = { Space: 'pulo', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'leve', KeyK: 'pesado', KeyL: 'bloqueio' };
const DIRECOES = ['KeyW', 'KeyA', 'KeyS', 'KeyD'];
const BOTOES = { pulo: [0], dash: [1, 5], leve: [2], pesado: [3], bloqueio: [4] };

const nada = () => Object.fromEntries(ACOES.map(a => [a, false]));
export const comandoVazio = () => ({ x: 0, y: 0, segurado: nada(), apertou: nada() });

function zonaMorta(x, y) {
  const m = Math.hypot(x, y);
  if (m < ZONA_MORTA) return [0, 0];
  const f = Math.min(1, (m - ZONA_MORTA) / (1 - ZONA_MORTA)) / m;
  return [x * f, y * f];
}

export class Entrada {
  constructor({ container = document.body } = {}) {
    this.fontes = [{ tipo: 'touch' }, { tipo: 'teclado' }];
    this.anterior = [nada(), nada()];
    this.teclas = new Set();
    this.toques = { teclado: new Set(), touch: new Set() }; // apertos mais curtos que um quadro
    this.joystick = { id: null, x: 0, y: 0, ox: 0, oy: 0 };
    this.dedos = Object.fromEntries(ACOES.map(a => [a, new Set()]));
    this.abort = new AbortController();
    this._teclado();
    this._criarTouch(container);
    this.atribuir(this.fontes[0], this.fontes[1]);
  }

  /** Ex.: atribuir({tipo:'controle', indice:0}, {tipo:'controle', indice:1}) */
  atribuir(p1, p2) {
    const chave = f => (f.tipo === 'controle' ? `controle${f.indice}` : f.tipo);
    if (chave(p1) === chave(p2)) throw new Error('P1 e P2 precisam de fontes diferentes');
    this.fontes = [p1, p2];
    this.soltarTudo();
    this.tela.style.display = [p1, p2].some(f => f.tipo === 'touch') ? '' : 'none';
  }

  /** Controles visíveis para o navegador (só aparecem depois de apertar um botão). */
  controles() {
    return [...(navigator.getGamepads?.() || [])].filter(Boolean).map(g => ({ indice: g.index, nome: g.id }));
  }

  soltarTudo() {
    this.teclas.clear();
    this.toques.teclado.clear();
    this.toques.touch.clear();
    Object.values(this.dedos).forEach(s => s.clear());
    this.joystick.id = null;
    this.joystick.x = this.joystick.y = 0;
    if (this.pino) this.pino.style.display = 'none';
  }

  /** Chame uma vez por quadro. Devolve [comandoP1, comandoP2]. */
  ler() {
    const saida = this.fontes.map((fonte, i) => {
      const c = comandoVazio();
      const toques = this.toques[fonte.tipo];
      if (fonte.tipo === 'teclado') {
        const t = k => Number(this.teclas.has(k));
        c.x = t('KeyD') - t('KeyA');
        c.y = t('KeyS') - t('KeyW');
        for (const [code, acao] of Object.entries(TECLAS)) if (this.teclas.has(code)) c.segurado[acao] = true;
      } else if (fonte.tipo === 'touch') {
        [c.x, c.y] = zonaMorta(this.joystick.x, this.joystick.y);
        for (const a of ACOES) c.segurado[a] = this.dedos[a].size > 0;
      } else {
        const g = navigator.getGamepads?.()[fonte.indice];
        if (g?.connected) {
          const b = n => !!g.buttons[n]?.pressed;
          [c.x, c.y] = zonaMorta(g.axes[0] || 0, g.axes[1] || 0);
          if (b(14) || b(15)) c.x = b(15) - b(14);
          if (b(12) || b(13)) c.y = b(13) - b(12);
          for (const a of ACOES) c.segurado[a] = BOTOES[a].some(b);
        }
      }
      for (const a of ACOES) c.apertou[a] = !!toques?.has(a) || (c.segurado[a] && !this.anterior[i][a]);
      this.anterior[i] = { ...c.segurado };
      return c;
    });
    this.toques.teclado.clear();
    this.toques.touch.clear();
    return saida;
  }

  destruir() {
    this.abort.abort();
    this.tela.remove();
  }

  _teclado() {
    const opcoes = { signal: this.abort.signal };
    addEventListener('keydown', e => {
      if (!TECLAS[e.code] && !DIRECOES.includes(e.code)) return;
      e.preventDefault();
      this.teclas.add(e.code);
      if (!e.repeat && TECLAS[e.code]) this.toques.teclado.add(TECLAS[e.code]);
    }, opcoes);
    addEventListener('keyup', e => this.teclas.delete(e.code), opcoes);
    addEventListener('blur', () => this.soltarTudo(), opcoes);
  }

  _criarTouch(container) {
    const el = (classe, pai, texto = '') => {
      const d = pai.appendChild(document.createElement('div'));
      d.className = classe;
      d.textContent = texto;
      return d;
    };
    this.tela = el('tq', container);
    el('', this.tela).outerHTML = `<style>
      .tq{position:fixed;inset:0;pointer-events:none;user-select:none;-webkit-user-select:none;z-index:5}
      .tq-zona,.tq-bt{position:absolute;pointer-events:auto;touch-action:none}
      .tq-zona{left:0;bottom:0;width:45%;height:75%}
      .tq-pino{position:fixed;width:100px;height:100px;margin:-50px;border-radius:50%;border:3px solid #fff8;display:none;pointer-events:none}
      .tq-pino i{position:absolute;left:28px;top:28px;width:38px;height:38px;border-radius:50%;background:#fffc}
      .tq-bt{width:64px;height:64px;border-radius:50%;background:#1A1423aa;border:3px solid #fffa;color:#fff;
        font:bold 11px system-ui;display:flex;align-items:center;justify-content:center;
        margin:0 env(safe-area-inset-right) env(safe-area-inset-bottom) 0}
    </style>`;
    const zona = el('tq-zona', this.tela);
    this.pino = el('tq-pino', this.tela);
    const bola = this.pino.appendChild(document.createElement('i'));
    const j = this.joystick;
    const mover = e => {
      if (e.pointerId !== j.id) return;
      const dx = (e.clientX - j.ox) / 50, dy = (e.clientY - j.oy) / 50;
      const m = Math.max(1, Math.hypot(dx, dy));
      j.x = dx / m;
      j.y = dy / m;
      bola.style.transform = `translate(${j.x * 40}px, ${j.y * 40}px)`;
    };
    const soltar = e => {
      if (e.pointerId !== j.id) return;
      j.id = null;
      j.x = j.y = 0;
      this.pino.style.display = 'none';
    };
    zona.onpointerdown = e => {
      if (j.id !== null) return;
      e.preventDefault();
      zona.setPointerCapture(e.pointerId);
      Object.assign(j, { id: e.pointerId, ox: e.clientX, oy: e.clientY });
      Object.assign(this.pino.style, { display: 'block', left: `${e.clientX}px`, top: `${e.clientY}px` });
      mover(e);
    };
    zona.onpointermove = mover;
    zona.onpointerup = zona.onpointercancel = zona.onlostpointercapture = soltar;

    const posicoes = { pulo: [20, 20], leve: [96, 24], dash: [24, 96], pesado: [92, 100], bloqueio: [170, 20] };
    for (const [acao, [direita, baixo]] of Object.entries(posicoes)) {
      const b = el('tq-bt', this.tela, acao.toUpperCase());
      b.style.right = `${direita}px`;
      b.style.bottom = `${baixo}px`;
      b.onpointerdown = e => {
        e.preventDefault();
        b.setPointerCapture(e.pointerId);
        this.dedos[acao].add(e.pointerId);
        this.toques.touch.add(acao);
      };
      b.onpointerup = b.onpointercancel = b.onlostpointercapture = e => this.dedos[acao].delete(e.pointerId);
    }
  }
}
