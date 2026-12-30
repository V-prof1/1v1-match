// Dados fixos dos lutadores. Coordenadas: origem nos pés, olhando para a direita, y negativo sobe.
// Unidades do SVG; velocidades em unidades por quadro (60 fps).
import { ATAQUES } from './esqueleto.js';

const caixa = (x, y, l, a) => Object.freeze({ x, y, l, a });

export const HURTBOX = caixa(-16, -96, 32, 96); // igual para os dois

export const REGRAS = Object.freeze({
  janelaParry: 6, janelaEsquiva: 5, janelaClash: 3,
  quadrosQuebraGuarda: 90, quadrosDash: 12, recargaDash: 90,
});

// Os tempos vêm de esqueleto.js, para nunca divergirem da animação.
function golpe(lutador, id, dados) {
  const [preparo, ativo, recuperacao] = ATAQUES[lutador][id].chaves.map(c => c.q);
  if (dados.hitboxes.length !== ativo) {
    throw new Error(`${lutador}.${id}: esperadas ${ativo} hitboxes (uma por quadro ativo)`);
  }
  return Object.freeze({ preparo, ativo, recuperacao, ...dados, hitboxes: Object.freeze(dados.hitboxes) });
}

// dano em %, empurrao base (x para a frente), escala = quanto o empurrão cresce por 1% acumulado
export const jack = Object.freeze({
  id: 'jack', nome: 'Jack', velocidade: 1.7, peso: 1.15,
  guarda: Object.freeze({ maxima: 100, recuperacao: 0.25, espera: 60 }),
  hurtbox: HURTBOX,
  golpes: Object.freeze({
    ataque_leve: golpe('jack', 'ataque_leve', {
      dano: 7, danoGuarda: 14, atordoa: 14, empurrao: { x: 3, y: -2 }, escala: 0.03,
      hitboxes: [caixa(40, -82, 34, 30), caixa(36, -62, 50, 24), caixa(36, -56, 50, 22)],
    }),
    ataque_pesado: golpe('jack', 'ataque_pesado', {
      dano: 18, danoGuarda: 45, atordoa: 28, empurrao: { x: 7, y: -5 }, escala: 0.07,
      hitboxes: [caixa(-58, -116, 44, 40), caixa(-38, -122, 76, 40), caixa(22, -110, 54, 80), caixa(24, -50, 52, 54)],
    }),
    ataque_aereo: golpe('jack', 'ataque_aereo', {
      dano: 11, danoGuarda: 22, atordoa: 20, empurrao: { x: 5, y: -3 }, escala: 0.05,
      hitboxes: [caixa(-4, -133, 40, 34), caixa(10, -128, 40, 36), caixa(32, -118, 44, 40),
                 caixa(44, -90, 42, 42), caixa(40, -62, 44, 46), caixa(26, -38, 40, 50)],
    }),
  }),
});

export const kaell = Object.freeze({
  id: 'kaell', nome: 'Kaell', velocidade: 2.2, peso: 0.9,
  guarda: Object.freeze({ maxima: 70, recuperacao: 0.25, espera: 60 }),
  hurtbox: HURTBOX,
  golpes: Object.freeze({
    ataque_leve: golpe('kaell', 'ataque_leve', {
      dano: 5, danoGuarda: 9, atordoa: 11, empurrao: { x: 2.5, y: -1.5 }, escala: 0.025,
      hitboxes: [caixa(20, -55, 36, 28), caixa(22, -60, 38, 36), caixa(22, -60, 38, 36)],
    }),
    ataque_pesado: golpe('kaell', 'ataque_pesado', {
      dano: 14, danoGuarda: 34, atordoa: 24, empurrao: { x: 3, y: -8 }, escala: 0.065,
      hitboxes: [caixa(8, -76, 42, 58), caixa(0, -102, 48, 70), caixa(-12, -106, 44, 44), caixa(-18, -108, 36, 40)],
    }),
    ataque_aereo: golpe('kaell', 'ataque_aereo', {
      dano: 9, danoGuarda: 18, atordoa: 18, empurrao: { x: 4, y: 3 }, escala: 0.045,
      hitboxes: [caixa(-24, -101, 36, 28), caixa(-10, -101, 46, 30), caixa(8, -95, 46, 36),
                 caixa(24, -84, 36, 34), caixa(28, -66, 32, 40), caixa(14, -46, 44, 52)],
    }),
  }),
});

export const LUTADORES = Object.freeze({ jack, kaell });

/** Converte uma caixa local para o palco. direcao: 1 direita, -1 esquerda. */
export const noPalco = (c, x, y, direcao = 1, escala = 1) => ({
  x: x + (direcao === 1 ? c.x : -(c.x + c.l)) * escala,
  y: y + c.y * escala, l: c.l * escala, a: c.a * escala,
});

export const sobrepoem = (a, b) => a.x < b.x + b.l && b.x < a.x + a.l && a.y < b.y + b.a && b.y < a.y + a.a;

/** Hitbox local do quadro atual de um Esqueleto, ou null fora da fase ativa. */
export const hitboxAtual = esq => (esq.ativo ? LUTADORES[esq.nome].golpes[esq.estado].hitboxes[esq.n - 1] : null);

/** Velocidade aplicada a quem levou o golpe. dano = % acumulado já com este golpe. */
export function empurraoDe(g, dano, peso, direcao) {
  const fator = (1 + dano * g.escala) / peso;
  return { x: g.empurrao.x * fator * direcao, y: g.empurrao.y * fator };
}
