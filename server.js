// Servidor da sala local: entrega o jogo e repassa as mensagens entre os 2 aparelhos.
// Uso (Termux ou PC): node server.js      Não precisa de npm install.
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const dgram = require('dgram');

const PORTA = Number(process.env.PORT) || 8080;
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const PUBLICOS = /^\/(index\.html|style\.css|jack\.svg|kaell\.svg|js\/[\w-]+\.js)$/;
const sala = [null, null]; // [host, convidado]

const servidor = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  const caminho = url === '/' ? '/index.html' : url;
  if (!PUBLICOS.test(caminho)) return res.writeHead(404).end();
  fs.readFile(path.join(__dirname, caminho), (erro, dados) => {
    if (erro) return res.writeHead(404).end();
    res.writeHead(200, { 'Content-Type': TIPOS[path.extname(caminho)], 'Cache-Control': 'no-store' }).end(dados);
  });
});

function quadroWs(opcode, dados) {
  const n = dados.length;
  let cab;
  if (n < 126) cab = Buffer.from([0x80 | opcode, n]);
  else if (n < 65536) cab = Buffer.from([0x80 | opcode, 126, n >> 8, n & 255]);
  else return null;
  return Buffer.concat([cab, dados]);
}
const enviar = (s, obj) => s && !s.destroyed && s.write(quadroWs(1, Buffer.from(JSON.stringify(obj))));

servidor.on('upgrade', (req, socket) => {
  const chave = req.headers['sec-websocket-key'];
  if (!chave) return socket.destroy();
  const aceite = crypto.createHash('sha1').update(chave + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${aceite}\r\n\r\n`);
  socket.setNoDelay(true);
  socket.on('error', () => socket.destroy());

  const lugar = sala.indexOf(null);
  if (lugar < 0) {
    enviar(socket, { tipo: 'cheio' });
    return socket.end();
  }
  sala[lugar] = socket;
  enviar(socket, { tipo: 'papel', papel: lugar === 0 ? 'host' : 'convidado', enderecos: enderecos() });
  if (sala[0] && sala[1]) sala.forEach(s => enviar(s, { tipo: 'par' }));

  let resto = Buffer.alloc(0);
  socket.on('data', parte => {
    resto = Buffer.concat([resto, parte]);
    while (resto.length >= 2) {
      const opcode = resto[0] & 15;
      let n = resto[1] & 127, i = 2;
      if (n === 127) return socket.destroy(); // mensagem grande demais
      if (n === 126) {
        if (resto.length < 4) return;
        n = resto.readUInt16BE(2);
        i = 4;
      }
      if (resto.length < i + 4 + n) return;
      const mascara = resto.subarray(i, i + 4);
      const dados = Buffer.from(resto.subarray(i + 4, i + 4 + n));
      for (let k = 0; k < n; k++) dados[k] ^= mascara[k % 4];
      resto = resto.subarray(i + 4 + n);
      const outro = sala[1 - lugar];
      if (opcode === 8) return socket.end();
      if (opcode === 9) socket.write(quadroWs(10, dados));
      if (opcode === 1 && outro && !outro.destroyed) outro.write(quadroWs(1, dados));
    }
  });

  socket.on('close', () => {
    // se alguém sai, a sala é desfeita
    if (sala[lugar] !== socket) return;
    sala[lugar] = null;
    const outro = sala[1 - lugar];
    sala[1 - lugar] = null;
    if (outro) {
      enviar(outro, { tipo: 'saiu' });
      outro.end();
    }
  });
  socket.on('end', () => socket.end());
});

let ipReserva = null;
function enderecos() {
  let ips = [];
  try {
    ips = Object.values(os.networkInterfaces()).flat()
      .filter(i => i.family === 'IPv4' && !i.internal).map(i => i.address);
  } catch { /* alguns Android bloqueiam esta consulta no Termux */ }
  if (!ips.length && ipReserva) ips = [ipReserva];
  return ips.map(ip => `${ip}:${PORTA}`);
}

// plano B para descobrir o IP (não envia nenhum pacote)
const sonda = dgram.createSocket('udp4');
sonda.on('error', () => sonda.close());
sonda.connect(53, '8.8.8.8', erro => {
  if (!erro) ipReserva = sonda.address().address;
  sonda.close();
});

servidor.listen(PORTA, '0.0.0.0', () => setTimeout(() => {
  const lista = enderecos();
  console.log('\nSala aberta! Nos dois aparelhos, na mesma rede Wi-Fi:');
  console.log(lista.length ? lista.map(e => `  http://${e}`).join('\n')
    : `  Não achei o IP. Veja com "ifconfig" e use http://SEU_IP:${PORTA}`);
}, 200));
