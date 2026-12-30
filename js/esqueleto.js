// Animação dos lutadores em SVG plano (data-pai), com passo fixo de 60 fps.
const SVGNS = 'http://www.w3.org/2000/svg';
const CHAVES = ['q','y','tr','cab','oF','cF','oT','cT','xF','jF','xT','jT','aF','aT','mT','raiz','dx'];
const P = (...v) => Object.fromEntries(CHAVES.map((k, i) => [k, v[i] || 0]));
const k = (pose, q, curva) => ({ pose, q, curva });

// Ordem: q,y, tronco,cabeca, braço F, braço T, perna F, perna T, arma_F, arma_T, mao_T, raiz
const BASE = P();
const QUEDA = P(0,0, 5,10, 90,20, -60,20, 20,-30, -15,-45);
const CORRER = [
  P(0,0, 12,-8, -30,30, 35,40, 35,-20, -30,-60),
  P(0,-3, 14,-8, 0,40, 0,40, 0,-10, 10,-90),
  P(0,0, 12,-8, 35,40, -30,30, -30,-60, 35,-20),
  P(0,-3, 14,-8, 0,40, 0,40, 10,-90, 0,-10),
];

export const ESTADOS = {
  parado: { loop: true, chaves: [k(P(0,1.5, 3,-2, -4,4, -3,3, 4,-8, 2,-6), 30, 'suave'), k(BASE, 30, 'suave')] },
  correr: { loop: true, chaves: CORRER.map(p => k(p, 6, 'lin')) },
  pulo: { ar: true, chaves: [k(P(0,-2, -5,-8, 60,30, -30,20, 50,-80, -15,-30), 4, 'saida')] },
  pulo_duplo: { ar: true, chaves: [k(P(0,-4, 10,0, 100,40, 80,40, 80,-120, 60,-110), 6, 'mola')] },
  queda: { ar: true, chaves: [k(QUEDA, 10, 'suave')] },
  aterrissar: { chaves: [k(P(0,8, 18,-10, -20,30, -30,30, 45,-75, -10,-65), 6, 'saida')] },
  parede: { ar: true, chaves: [k(P(0,3, -10,10, 30,60, 140,20, 60,-90, 20,-50), 5, 'saida')] },
  wall_jump: { ar: true, chaves: [k(P(0,-3, 20,-10, 110,20, -45,20, -30,-20, 70,-100), 5, 'mola')] },
  dash: { chaves: [k(P(0,4, 30,-20, -50,20, -60,20, 50,-40, -45,-25), 3, 'saida')] },
  esquiva_perfeita: { chaves: [k(P(0,5, 38,-25, -65,10, -75,10, 60,-45, -55,-20), 2, 'saida')] },
  bloqueio: { chaves: [k(P(0,4, 6,6, -20,70, 90,30, 25,-40, -20,-30), 3, 'saida')] },
  parry: { chaves: [k(P(0,2, -6,0, -30,60, 110,10, 30,-35, -25,-20), 2, 'mola')] },
  clash: { chaves: [k(P(0,2, -18,-8, -45,30, -40,30, 35,-30, -30,-35), 3, 'saida')] },
  atordoado: { chaves: [k(P(0,3, -20,-18, -50,15, -70,15, 30,-35, -10,-40), 4, 'saida')] },
  nocaute: { chaves: [k(P(0,0, -10,-25, 130,10, 100,10, 40,-30, 10,-15, 0,0,0, -90), 18, 'entrada')] },
  renascer: { chaves: [k(P(0,10, 25,20, -20,60, -20,60, 60,-110, 20,-100), 1, 'lin'), k(BASE, 20, 'mola')] },
  vitoria: { chaves: [k(P(0,-2, -8,-10, 120,20, -20,30, 10,0, -10,0), 16, 'mola')] },
  derrota: { chaves: [k(P(0,12, 30,30, -30,-10, -10,-10, 70,-110, 0,-100), 30, 'suave')] },
};

const golpe = (pre, qp, cp, atv, qa, ca, qr, rec = BASE) => ({
  ataque: true, fases: ['preparo', 'ativo', 'recuperacao'],
  chaves: [k(pre, qp, cp), k(atv, qa, ca), k(rec, qr, 'suave')],
});
const aereo = g => ({ ...g, ar: true });

export const ATAQUES = {
  jack: {
    ataque_leve: golpe(P(0,2, -8,4, -50,60, 30,20, 10,-20, -10,-20, 55), 8, 'saida',
                       P(4,3, 10,-6, 45,0, -30,20, 35,-30, -25,-10, -90), 3, 'saida', 14),
    ataque_pesado: golpe(P(-6,3, -15,8, 150,20, 50,30, 20,-40, -15,-30, -90), 18, 'suave',
                         P(10,8, 25,-12, 40,0, -40,10, 50,-60, -30,-15, -100), 4, 'entrada', 24),
    ataque_aereo: aereo(golpe(P(-8,-2, -5,0, 120,30, 40,20, 60,-90, 30,-80, -90), 10, 'saida',
                              P(8,0, 15,5, 10,10, -50,20, 20,-30, -30,-50, -120), 6, 'lin', 14, QUEDA)),
  },
  kaell: {
    ataque_leve: golpe(P(-4,2, -8,4, -35,50, 30,20, 10,-15, -10,-20), 5, 'saida',
                       P(8,2, 15,-8, 45,-35, -30,20, 30,-25, -25,-5, -5), 3, 'saida', 10),
    ataque_pesado: golpe(P(10,10, 25,-15, -50,10, -30,0, 45,-80, 10,-70), 13, 'suave',
                         P(-12,-6, -18,-10, 90,-10, 170,0, 10,-10, -30,-10, -10,-35), 4, 'saida', 20),
    ataque_aereo: aereo(golpe(P(-10,-3, -12,-5, 100,30, 220,10, 70,-110, 40,-90), 7, 'saida',
                              P(18,2, 30,-20, 20,-40, 110,0, 20,-20, -40,-30, 0,-20), 6, 'lin', 12, QUEDA)),
  },
};

const CURVAS = {
  lin: t => t,
  saida: t => 1 - (1 - t) ** 3,
  entrada: t => t ** 3,
  suave: t => t * t * (3 - 2 * t),
  mola: t => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
};
const misturar = (a, b, t) => Object.fromEntries(CHAVES.map(c => [c, a[c] + (b[c] - a[c]) * t]));

// Pontas das armas (coordenadas locais) usadas no rastro: [de, até]
const ESPADA = { ataque_leve: [-40, -50], ataque_pesado: [-20, -52], ataque_aereo: [-28, -52] };
const GARRAS = [[22, -7], [24, 4], [18, 15]].map(([x, y]) => [[x * .7, y * .7], [x, y]]);

const HORARIO = /^(tronco|cabeca|quadril|cauda|orelha)/;

export class Esqueleto {
  /** grupo: <g> que contém o #raiz do lutador; nome: 'jack' ou 'kaell' */
  constructor(grupo, nome) {
    this.grupo = grupo;
    this.nome = nome;
    this.raiz = grupo.querySelector('#raiz');
    this.partes = {};
    for (const el of this.raiz.querySelectorAll('g[id]')) {
      const t = el.transform.baseVal.consolidate();
      const m = t ? t.matrix : new DOMMatrix();
      this.partes[el.id] = { el, pai: el.dataset.pai, base: new DOMMatrix([m.a, m.b, m.c, m.d, m.e, m.f]) };
    }
    this.repouso = this._resolver(BASE, {}).mundo;
    this.ombroT = this.partes.ombro_T.el;
    this.voltaT = this.ombroT.nextElementSibling;
    this.rastros = grupo.appendChild(document.createElementNS(SVGNS, 'g'));
    this.historico = [];
    this.pose = BASE;
    this.tocar('parado');
  }

  static async carregar(url, palco, nome) {
    const resposta = await fetch(url);
    if (!resposta.ok) throw new Error(`Falha ao carregar ${url}`);
    const doc = new DOMParser().parseFromString(await resposta.text(), 'image/svg+xml');
    const grupo = palco.appendChild(document.createElementNS(SVGNS, 'g'));
    grupo.appendChild(document.importNode(doc.querySelector('#raiz'), true));
    return new Esqueleto(grupo, nome);
  }

  posicionar(x, y, direcao = 1, escala = 1) {
    this.grupo.setAttribute('transform', `translate(${x} ${y}) scale(${direcao * escala} ${escala})`);
  }

  tocar(estado, { reiniciar = false, noAr } = {}) {
    const def = ATAQUES[this.nome][estado] || ESTADOS[estado];
    if (!def) throw new Error(`Estado desconhecido: ${estado}`);
    this.noAr = noAr ?? !!def.ar;
    if (estado === this.estado && !reiniciar) return;
    Object.assign(this, { estado, def, indice: 0, n: 0, quadro: 0, de: this.pose, terminado: false, fase: null });
  }

  get ativo() { return this.fase === 'ativo'; }

  _alvo(chave) {
    const p = { ...chave.pose };
    const defesa = this.estado === 'bloqueio' || this.estado === 'parry';
    if (defesa && this.nome === 'jack') {
      // braço da espada recuado, com a lâmina para trás, para o escudo aparecer
      Object.assign(p, { mT: 150, aT: 90, oF: -75, cF: 25, aF: -195, dx: 9 });
    }
    if (defesa && this.nome === 'kaell') p.oT += 30;
    if (this.estado === 'vitoria' && this.nome === 'jack') p.aF = -120;
    return p;
  }

  /** Avança exatamente um quadro. */
  atualizar() {
    let chave = this.def.chaves[this.indice];
    if (this.n >= chave.q) {
      const ultimo = this.indice === this.def.chaves.length - 1;
      if (!ultimo || this.def.loop) {
        this.de = this._alvo(chave);
        this.indice = (this.indice + 1) % this.def.chaves.length;
        this.n = 0;
        chave = this.def.chaves[this.indice];
      } else this.terminado = true;
    }
    this.n = Math.min(this.n + 1, chave.q);
    this.quadro++;
    this.fase = this.def.fases && !this.terminado ? this.def.fases[this.indice] : null;

    const alvo = this._alvo(chave);
    const poseEm = n => misturar(this.de, alvo, CURVAS[chave.curva](n / chave.q));
    this.pose = poseEm(this.n);

    this.historico.unshift(this.pose);
    this.historico.length = Math.min(this.historico.length, 10);
    const atraso = d => this.historico[Math.min(d, this.historico.length - 1)];
    const extras = {};
    for (let i = 1; i <= 3; i++) {
      const a = atraso(3 * i);
      extras['cauda_' + i] = -a.q + 2 * Math.max(0, a.y);
    }
    extras.orelha_F = atraso(2).cab - this.pose.cab;
    extras.orelha_T = atraso(3).cab - this.pose.cab;

    const { mundo, local } = this._resolver(this.pose, extras);
    for (const [id, m] of Object.entries(local)) this._aplicar(this.partes[id].el, m);
    this._posicionarRaiz();
    this._camada();
    this._envelhecerRastros();
    if (this.ativo) this._rastrear(poseEm, mundo);
  }

  _angulos(p, extras) {
    const pe = (x, j) => this.estado === 'nocaute' ? 0 : this.noAr ? -20 : p.q - x - j;
    return {
      quadril: p.q, tronco: p.tr, cabeca: p.cab,
      ombro_F: p.oF, cotovelo_F: p.cF, arma_F: p.aF,
      ombro_T: p.oT, cotovelo_T: p.cT, mao_T: p.mT, arma_T: p.aT,
      coxa_F: p.xF, joelho_F: p.jF, pe_F: pe(p.xF, p.jF),
      coxa_T: p.xT, joelho_T: p.jT, pe_T: pe(p.xT, p.jT),
      ...extras,
    };
  }

  // Matrizes no espaço da raiz. Quem tem data-pai herda só o movimento do pai.
  _resolver(pose, extras) {
    const ang = this._angulos(pose, extras), mundo = {}, local = {};
    const resolver = id => {
      if (mundo[id]) return mundo[id];
      const { el, pai, base } = this.partes[id];
      const giro = (HORARIO.test(id) ? 1 : -1) * (ang[id] || 0);
      let m = new DOMMatrix().translate(id === 'ombro_T' ? pose.dx : 0, id === 'quadril' ? pose.y : 0).multiply(base).rotate(giro);
      if (pai && this.repouso) {
        m = resolver(pai).multiply(this.repouso[pai].inverse()).multiply(m);
        local[id] = mundo[id] = m;
      } else {
        const acima = el.parentNode.id;
        local[id] = m;
        mundo[id] = this.partes[acima] ? resolver(acima).multiply(m) : m;
      }
      return mundo[id];
    };
    Object.keys(this.partes).forEach(resolver);
    return { mundo, local };
  }

  _aplicar(el, m) {
    el.setAttribute('transform', `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`);
  }

  _camada() {
    const frente = this.estado === 'bloqueio' || this.estado === 'parry' ||
      (this.estado === 'clash' && this.quadro <= 6);
    const antes = frente ? this.partes.cabeca.el : this.voltaT;
    if (this.ombroT.nextElementSibling !== antes) this.raiz.insertBefore(this.ombroT, antes);
  }

  // Se a raiz girar (nocaute), sobe o corpo o necessário para não passar do chão (y = 0).
  _posicionarRaiz() {
    const giro = this.pose.raiz;
    let subir = 0;
    if (giro) {
      const c = this.raiz.getBBox();
      const m = new DOMMatrix().rotate(giro);
      const cantos = [[c.x, c.y], [c.x + c.width, c.y], [c.x, c.y + c.height], [c.x + c.width, c.y + c.height]];
      const fundo = Math.max(...cantos.map(([x, y]) => m.transformPoint(new DOMPoint(x, y)).y));
      const contorno = 1.75 * Math.abs(Math.sin(giro * Math.PI / 180));
      subir = Math.max(0, fundo + contorno);
    }
    this.matrizRaiz = new DOMMatrix().translate(0, -subir).rotate(giro);
    this.raiz.setAttribute('transform', `translate(0 ${-subir}) rotate(${giro})`);
  }

  _bandas(mundo) {
    const giroRaiz = this.matrizRaiz;
    const lados = this.nome === 'kaell' && this.estado !== 'ataque_leve' ? ['F', 'T'] : ['F'];
    return lados.flatMap(lado => {
      let m = giroRaiz.multiply(mundo['arma_' + lado]);
      let segmentos = [ESPADA[this.estado].map(y => [0, y])];
      if (this.nome === 'kaell') {
        const luva = this.partes['arma_' + lado].el.firstElementChild.transform.baseVal.consolidate().matrix;
        m = m.multiply(new DOMMatrix([luva.a, luva.b, luva.c, luva.d, luva.e, luva.f]));
        segmentos = GARRAS;
      }
      return segmentos.map(s => s.map(([x, y]) => m.transformPoint(new DOMPoint(x, y))));
    });
  }

  _rastrear(poseEm, mundoAtual) {
    // 4 amostras dentro do quadro para o arco sair curvo
    const amostras = [.75, .5, .25].map(r => this._bandas(this._resolver(poseEm(this.n - r), {}).mundo));
    const antes = this._bandas(this._resolver(poseEm(this.n - 1), {}).mundo);
    const linha = [antes, ...amostras, this._bandas(mundoAtual)];
    const [borda, miolo] = this.nome === 'jack' ? ['#7FB8FF', '#FFFFFF'] : ['#E8622C', '#FFE14D'];
    const g = this.rastros.appendChild(document.createElementNS(SVGNS, 'g'));
    g.dataset.idade = 0;
    const mix = (a, b, t) => `${a.x + (b.x - a.x) * t} ${a.y + (b.y - a.y) * t}`;
    linha[0].forEach((_, i) => {
      for (const [cor, t0, t1] of [[borda, 0, 1], [miolo, .3, .75]]) {
        const ida = linha.map(a => mix(a[i][0], a[i][1], t1));
        const volta = linha.map(a => mix(a[i][0], a[i][1], t0)).reverse();
        const path = g.appendChild(document.createElementNS(SVGNS, 'path'));
        path.setAttribute('d', `M${[...ida, ...volta].join('L')}Z`);
        path.setAttribute('fill', cor);
      }
    });
  }

  _envelhecerRastros() {
    for (const g of [...this.rastros.children]) {
      const idade = ++g.dataset.idade;
      if (idade >= 6) g.remove();
      else g.setAttribute('opacity', 1 - idade / 6);
    }
  }
}

/** Chama passo() 60 vezes por segundo em qualquer taxa de tela. Devolve uma função que para. */
export function relogio60(passo) {
  const DT = 1000 / 60;
  let antes = performance.now(), sobra = 0, id;
  const tick = agora => {
    sobra += Math.min(Math.max(agora - antes, 0), 100);
    antes = agora;
    while (sobra >= DT) { passo(); sobra -= DT; }
    id = requestAnimationFrame(tick);
  };
  id = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(id);
}
