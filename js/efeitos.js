// Efeitos visuais no palco SVG. Chame atualizar() uma vez por quadro, depois dos esqueletos.
const SVGNS = 'http://www.w3.org/2000/svg';
const CONTORNO = '#1A1423';

function criar(tag, pai, atributos = {}) {
  const el = pai.appendChild(document.createElementNS(SVGNS, tag));
  for (const [n, v] of Object.entries(atributos)) el.setAttribute(n, v);
  return el;
}

export class Efeitos {
  constructor(palco, { escala = 1 } = {}) {
    this.palco = palco;
    this.escala = escala;
    this.camada = criar('g', palco, { 'pointer-events': 'none' });
    this.ativos = [];
    this.atordoados = new Map();
  }

  // Ponto local de uma articulação convertido para o espaço do palco.
  _ponto(esq, id, x = 0, y = 0) {
    const m = this.camada.getScreenCTM().inverse().multiply(esq.raiz.querySelector('#' + id).getScreenCTM());
    return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
  }

  _direcao(esq) {
    return Math.sign(this.camada.getScreenCTM().inverse().multiply(esq.grupo.getScreenCTM()).a) || 1;
  }

  _somar(el, duracao, desenhar) {
    const efeito = { el, duracao, desenhar, n: 0 };
    desenhar(0, 0);
    this.ativos.push(efeito);
    return efeito;
  }

  esquivaPerfeita(esq) {
    const cor = esq.nome === 'jack' ? '#7FB8FF' : '#FFE14D';
    for (let i = 3; i >= 1; i--) {
      const g = this.palco.insertBefore(document.createElementNS(SVGNS, 'g'), esq.grupo);
      g.setAttribute('transform', `${esq.grupo.getAttribute('transform') || ''} translate(${-13 * i} 0)`);
      const copia = g.appendChild(esq.raiz.cloneNode(true));
      for (const el of [copia, ...copia.querySelectorAll('*')]) {
        el.removeAttribute('id');
        for (const a of ['fill', 'stroke']) {
          if (el.hasAttribute(a) && el.getAttribute(a) !== 'none') el.setAttribute(a, cor);
        }
      }
      const forca = 0.75 - 0.17 * i;
      this._somar(g, 12, n => g.setAttribute('opacity', forca * (1 - n / 12)));
    }
  }

  clash(a, b) {
    const arma = e => this._ponto(e, 'arma_F', e.nome === 'jack' ? 0 : 12, e.nome === 'jack' ? -35 : 0);
    const p = arma(a), q = arma(b);
    const g = criar('g', this.camada, { transform: `translate(${(p.x + q.x) / 2} ${(p.y + q.y) / 2}) scale(${this.escala})` });
    const anel = criar('circle', g, { fill: 'none', stroke: '#FFFFFF' });
    const faiscas = Array.from({ length: 10 }, (_, i) => ({
      ang: (i / 10) * Math.PI * 2 + 0.3, vel: 2 + (i % 3) * 0.8,
      el: criar('path', g, { stroke: i % 2 ? '#FFC83D' : '#E8F1FF', 'stroke-width': 3, 'stroke-linecap': 'round' }),
    }));
    this._somar(g, 14, (n, t) => {
      anel.setAttribute('r', 4 + 24 * (1 - (1 - t) ** 3));
      anel.setAttribute('stroke-width', 6 * (1 - t));
      for (const f of faiscas) {
        const pos = k => [Math.cos(f.ang) * f.vel * k, Math.sin(f.ang) * f.vel * k + 0.07 * k * k];
        f.el.setAttribute('d', `M${pos(n)}L${pos(n + 2)}`);
      }
      g.setAttribute('opacity', 1 - t * t);
    });
  }

  parry(esq) {
    const c = this._ponto(esq, 'arma_T');
    const g = criar('g', this.camada, { transform: `translate(${c.x + 7 * this._direcao(esq) * this.escala} ${c.y}) scale(${this.escala})` });
    const clarao = criar('circle', g, { fill: '#FFFFFF' });
    const miolo = criar('circle', g, { fill: esq.nome === 'jack' ? '#7FB8FF' : '#FFE14D' });
    const pulso = criar('circle', g, { fill: 'none', stroke: '#FFFFFF' });
    this._somar(g, 10, (n, t) => {
      const some = Math.max(0, 1 - n / 6);
      clarao.setAttribute('r', 10 + 8 * t);
      clarao.setAttribute('opacity', 0.85 * some);
      miolo.setAttribute('r', 6 * some);
      pulso.setAttribute('r', 12 + 22 * t);
      pulso.setAttribute('stroke-width', 4 * (1 - t));
      pulso.setAttribute('opacity', 1 - t);
    });
  }

  /** Atordoamento comum: atordoado(esq, { quadros }). Quebra de guarda: atordoado(esq, { quebra: true }). */
  atordoado(esq, { quebra = false, quadros = quebra ? 90 : 30 } = {}) {
    this.pararAtordoado(esq);
    const g = criar('g', this.camada);
    const total = quebra ? 5 : 3, r = quebra ? 6 : 4.5;
    const anel = quebra ? criar('ellipse', g, { rx: 25, ry: 9, fill: 'none', stroke: '#FF3B4E' }) : null;
    const desenhoEstrela = Array.from({ length: 10 }, (_, i) => {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2, d = i % 2 ? r * 0.45 : r;
      return `${Math.cos(a) * d},${Math.sin(a) * d}`;
    }).join(' ');
    const estrelas = Array.from({ length: total }, () => criar('polygon', g, {
      points: desenhoEstrela, fill: '#FFC83D', stroke: CONTORNO, 'stroke-width': 1.5, 'stroke-linejoin': 'round',
    }));
    const efeito = this._somar(g, quadros, n => {
      const c = this._ponto(esq, 'cabeca', 0, -44);
      g.setAttribute('transform', `translate(${c.x} ${c.y}) scale(${this.escala})`);
      estrelas.forEach((e, i) => {
        const a = n * (quebra ? 0.2 : 0.12) + (i / total) * Math.PI * 2;
        e.setAttribute('transform', `translate(${Math.cos(a) * (quebra ? 22 : 17)} ${Math.sin(a) * (quebra ? 7 : 5)})`);
        if (quebra) e.setAttribute('fill', (n + i * 4) % 16 < 8 ? '#FFC83D' : '#FF3B4E');
      });
      anel?.setAttribute('stroke-width', 1.5 + Math.abs(Math.sin(n * 0.25)) * 2);
    });
    this.atordoados.set(esq, efeito);
  }

  pararAtordoado(esq) {
    const efeito = this.atordoados.get(esq);
    if (efeito) efeito.duracao = 0, efeito.el.remove();
    this.atordoados.delete(esq);
  }

  atualizar() {
    this.ativos = this.ativos.filter(e => {
      if (++e.n >= e.duracao) {
        e.el.remove();
        return false;
      }
      e.desenhar(e.n, e.n / e.duracao);
      return true;
    });
  }

  limpar() {
    this.ativos.forEach(e => e.el.remove());
    this.ativos = [];
    this.atordoados.clear();
  }
}
