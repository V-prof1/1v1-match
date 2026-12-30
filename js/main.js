import { Combate } from './combate.js';
import { Entrada, comandoVazio } from './entrada.js';
import { Bot, NIVEIS } from './bot.js';
import { relogio60 } from './esqueleto.js';
import { conectar, Host, aplicarFoto } from './rede.js';

const $ = id => document.getElementById(id);
const opcao = (select, valor, texto) => select.add(new Option(texto, valor));
for (const nome of Object.keys(NIVEIS)) opcao($('nivel'), nome, nome);
$('nivel').value = 'Normal';
for (const s of document.querySelectorAll('.fonte')) {
  opcao(s, 'touch', 'Touch');
  opcao(s, 'teclado', 'Teclado');
  opcao(s, 'controle0', 'Controle 1');
  opcao(s, 'controle1', 'Controle 2');
}
const temToque = matchMedia('(pointer: coarse)').matches;
$('fonte1').value = temToque ? 'touch' : 'teclado';
$('fonte2').value = temToque ? 'teclado' : 'controle0';
// aberto pelo server.js, o endereço já vem preenchido
if (location.port === '8080') $('servidor').value = location.host;
$('modo').onchange = () => {
  const modo = $('modo').value;
  $('campo-nivel').hidden = modo !== 'bot';
  $('campo-fonte2').hidden = modo !== 'local';
  $('campo-servidor').hidden = modo !== 'wifi';
  $('campo-lutador2').hidden = modo === 'wifi'; // cada um escolhe o seu em "Jogador 1"
};

let partida = null, carregando = false;

// "controle0" = primeiro controle conectado, seja qual for o índice dado pelo navegador
function fonte(valor, entrada) {
  if (!valor.startsWith('controle')) return { tipo: valor };
  const controle = entrada.controles()[Number(valor.slice(-1))];
  if (!controle) throw new Error('Controle não encontrado. Conecte e aperte um botão nele.');
  return { tipo: 'controle', indice: controle.indice };
}

async function iniciar() {
  if (carregando || partida || sala) return;
  if ($('modo').value === 'wifi') return entrarNaSala();
  const local = $('modo').value === 'local';
  await montar({
    p1: $('lutador1').value, p2: $('lutador2').value,
    rotulos: ['P1', local ? 'P2' : `Bot ${$('nivel').value}`],
    preparar: (entrada, luta) => {
      // com bot, o P2 da entrada fica numa fonte que não existe
      entrada.atribuir(fonte($('fonte1').value, entrada),
        local ? fonte($('fonte2').value, entrada) : { tipo: 'controle', indice: 99 });
      return { bot: local ? null : new Bot($('nivel').value, 1) };
    },
  });
}

async function montar({ p1, p2, rotulos, preparar }) {
  carregando = true;
  $('aviso').textContent = '';
  let entrada, luta;
  try {
    entrada = new Entrada({ container: $('jogo') });
    $('menu').hidden = true;
    $('jogo').hidden = false;
    $('fim').hidden = true;
    luta = await Combate.criar($('palco'), { p1, p2 });
    if (p1 === p2) luta.lutadores[1].esq.grupo.style.filter = 'hue-rotate(110deg)';
    partida = { entrada, luta, espera: 0, ...preparar(entrada, luta) };
    montarHud(rotulos);
    partida.parar = relogio60(passo);
  } catch (erro) {
    entrada?.destruir();
    luta?.destruir();
    partida = null;
    sair(erro.message);
  } finally {
    carregando = false;
  }
}

// ---------- Wi-Fi ----------
let sala = null;

function entrarNaSala() {
  $('aviso').textContent = 'Conectando…';
  try {
    const temporaria = new Entrada({ container: document.createElement('div') });
    const minha = fonte($('fonte1').value, temporaria);
    temporaria.destruir();
    const meu = $('lutador1').value;
    let papel, fila = Promise.resolve();
    // as mensagens são tratadas em ordem, mesmo enquanto a arena carrega
    const receber = m => (fila = fila.then(() => tratar(m)));
    const montarSala = (p1, p2, extra) => montar({
      p1, p2, rotulos: papel === 'host' ? ['Você', 'Rival'] : ['Rival', 'Você'],
      preparar: (entrada, luta) => {
        entrada.atribuir(minha, { tipo: 'controle', indice: 99 });
        return extra(luta);
      },
    });
    const tratar = async m => {
      if (m.tipo === 'papel') {
        papel = m.papel;
        const onde = m.enderecos.join(' ou ') || $('servidor').value;
        $('aviso').textContent = papel === 'host' ? `Sala em ${onde}. Aguardando o 2º jogador…` : 'Entrando na sala…';
      } else if (m.tipo === 'cheio') sair('A sala já tem 2 jogadores.');
      else if (m.tipo === 'saiu') sair('O outro jogador saiu.');
      else if (m.tipo === 'par' && papel === 'convidado') sala.enviar({ tipo: 'ola', lutador: meu });
      else if (m.tipo === 'ola' && papel === 'host') {
        const p2 = m.lutador === 'jack' ? 'jack' : 'kaell';
        await montarSala(meu, p2, luta => ({ host: new Host(luta) }));
        sala?.enviar({ tipo: 'inicio', p1: meu, p2 });
      } else if (m.tipo === 'inicio') {
        await montarSala(m.p1, m.p2, luta => ({ convidado: { foto: null }, placar: luta.placar() }));
      } else if (m.tipo === 'cmd') partida?.host?.receber(m);
      else if (m.tipo === 'foto' && partida?.convidado) {
        const { luta, convidado } = partida;
        luta.placar = () => m.hud;
        Object.assign(luta, { terminou: m.fim, vencedor: m.vencedor });
        aplicarFoto(luta, m, convidado.foto);
        convidado.foto = m;
      } else if (m.tipo === 'revanche' && partida?.host) revanche();
    };
    sala = conectar($('servidor').value, receber, () => sair('Sem conexão com o servidor.'));
    $('jogar').hidden = true;
    $('cancelar').hidden = false;
  } catch (erro) {
    $('aviso').textContent = erro.message;
  }
}

function passo() {
  if (getComputedStyle($('gire')).display !== 'none') return; // pausa com o celular em pé
  const { entrada, luta, bot, host, convidado } = partida;
  const comandos = entrada.ler();
  if (convidado) {
    sala.enviar({ tipo: 'cmd', q: convidado.foto?.q ?? 0, c: comandos[0] });
  } else {
    if (bot) comandos[1] = luta.terminou ? comandoVazio() : bot.ler(luta);
    if (host) comandos[1] = host.comando();
    luta.passo(comandos);
    const foto = host?.foto();
    if (foto) sala.enviar(foto);
  }
  atualizarHud();
  if (!luta.terminou) {
    partida.espera = 0;
    $('fim').hidden = true;
  } else if (++partida.espera === 90) {
    const nomes = { jack: 'Jack', kaell: 'Kaell' };
    const [a, b] = luta.placar();
    const eu = partida.convidado ? b : a;
    let texto = `${a.vidas > 0 ? 'P1' : 'Oponente'} venceu com ${nomes[luta.vencedor]}`;
    if (partida.host || partida.convidado) texto = eu.vidas > 0 ? 'Você venceu!' : 'Você perdeu';
    $('resultado').textContent = a.vidas === b.vidas ? 'Empate' : texto;
    $('fim').hidden = false;
  }
}

function montarHud(rotulos) {
  $('hud').innerHTML = rotulos.map(r => `<div class="placa">
    <div class="linha"><span><span class="nome"></span> · ${r}</span><span class="vidas"></span></div>
    <b class="dano"></b>
    <div class="barra guarda" title="Guarda"><i></i></div>
    <div class="barra dash" title="Dash"><i></i></div></div>`).join('');
  atualizarHud();
}

function atualizarHud() {
  partida.luta.placar().forEach((p, i) => {
    const placa = $('hud').children[i];
    const q = s => placa.querySelector(s);
    q('.nome').textContent = p.nome;
    q('.dano').textContent = `${p.dano}%`;
    q('.vidas').textContent = '●'.repeat(Math.max(0, p.vidas)) + '○'.repeat(3 - Math.max(0, p.vidas));
    q('.guarda i').style.transform = `scaleX(${p.guarda})`;
    q('.dash i').style.transform = `scaleX(${1 - p.recargaDash})`;
  });
}

function sair(aviso = '') {
  sala?.fechar();
  sala = null;
  if (partida) {
    partida.parar?.();
    partida.entrada.destruir();
    partida.luta.destruir();
    partida = null;
  }
  $('jogo').hidden = true;
  $('menu').hidden = false;
  $('jogar').hidden = false;
  $('cancelar').hidden = true;
  $('aviso').textContent = aviso;
}

function revanche() {
  if (!partida) return;
  if (partida.convidado) return sala.enviar({ tipo: 'revanche' });
  partida.luta.reiniciar();
  partida.bot?.reiniciar();
  partida.entrada.soltarTudo();
  partida.espera = 0;
  $('fim').hidden = true;
}

$('jogar').onclick = iniciar;
$('sair').onclick = $('voltar').onclick = $('cancelar').onclick = () => sair();
$('revanche').onclick = revanche;
