'use strict';
/* Testes do nucleo de WebSocket. Rodar: node ws.test.js */
const http = require('node:http');
const net = require('node:net');
const crypto = require('node:crypto');
const assert = require('node:assert');
const ws = require('../lib/ws');

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { await fn(); ok++; console.log('  ok   ' + nome); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + ': ' + e.message); }
}

function servidor(op) {
  return new Promise((res) => {
    const s = http.createServer((q, r) => r.end('oi'));
    const conexoes = [];
    s.on('upgrade', (req, socket, cabeca) => {
      const c = ws.aceita(req, socket, cabeca, { origens: ['http://certo'], ...op });
      if (!c) return;
      conexoes.push(c);
      c.on('texto', (t) => c.enviaTexto('eco:' + t));
      c.on('binario', (b) => c.enviaBinario(b));
    });
    s.listen(0, '127.0.0.1', () => res({ s, porta: s.address().port, conexoes }));
  });
}

/* cliente cru: manda bytes exatos e le o que volta */
function cru(porta, cab = {}) {
  return new Promise((res, rej) => {
    const sock = net.connect(porta, '127.0.0.1');
    const key = crypto.randomBytes(16).toString('base64');
    const h = { Host: 'x', Upgrade: 'websocket', Connection: 'Upgrade', 'Sec-WebSocket-Key': key,
      'Sec-WebSocket-Version': '13', Origin: 'http://certo', ...cab };
    let lido = Buffer.alloc(0), resposta = null;
    const esperas = [];
    sock.on('data', (d) => {
      lido = Buffer.concat([lido, d]);
      if (!resposta) {
        const i = lido.indexOf('\r\n\r\n');
        if (i < 0) return;
        resposta = lido.subarray(0, i).toString();
        lido = lido.subarray(i + 4);
        res({ sock, resposta, ler: () => lido, esperaFim });
      }
      esperas.splice(0).forEach((f) => f());
    });
    let fechou = false;
    sock.on('close', () => { fechou = true; esperas.splice(0).forEach((f) => f()); if (!resposta) res({ sock, resposta: '', ler: () => lido, esperaFim }); });
    sock.on('error', () => {});
    function esperaFim(ms = 3000) {
      return new Promise((ok2) => {
        const t = setTimeout(() => ok2({ fechou, lido }), ms);
        const ver = () => { if (fechou) { clearTimeout(t); ok2({ fechou, lido }); } else esperas.push(ver); };
        ver();
      });
    }
    sock.write('GET /ao-vivo HTTP/1.1\r\n' + Object.entries(h).filter(([, v]) => v != null).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
  });
}

function quadro(op, carga, { fin = true, mascara = true, rsv = 0, len = null } = {}) {
  carga = Buffer.from(carga);
  const n = len != null ? len : carga.length;
  let cab;
  if (n < 126) { cab = Buffer.alloc(2); cab[1] = n; }
  else if (n < 65536) { cab = Buffer.alloc(4); cab[1] = 126; cab.writeUInt16BE(n, 2); }
  else { cab = Buffer.alloc(10); cab[1] = 127; cab.writeBigUInt64BE(BigInt(n), 2); }
  cab[0] = (fin ? 0x80 : 0) | rsv | op;
  if (!mascara) return Buffer.concat([cab, carga]);
  cab[1] |= 0x80;
  const k = crypto.randomBytes(4), m = Buffer.from(carga);
  for (let i = 0; i < m.length; i++) m[i] ^= k[i & 3];
  return Buffer.concat([cab, k, m]);
}

/* le quadros do servidor (sem mascara) */
function quadros(buf) {
  const fora = [];
  let p = 0;
  while (p + 2 <= buf.length) {
    let n = buf[p + 1] & 0x7f, q = p + 2;
    if (n === 126) { n = buf.readUInt16BE(p + 2); q = p + 4; } else if (n === 127) { n = Number(buf.readBigUInt64BE(p + 2)); q = p + 10; }
    if (q + n > buf.length) break;
    fora.push({ op: buf[p] & 0x0f, carga: buf.subarray(q, q + n) });
    p = q + n;
  }
  return fora;
}
const codigoFecha = (buf) => { const f = quadros(buf).find((x) => x.op === 8); return f && f.carga.length >= 2 ? f.carga.readUInt16BE(0) : null; };
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  const { s, porta, conexoes } = await servidor();
  console.log('Nucleo de WebSocket');

  await caso('cliente nativo do Node: abre, ecoa texto e binario, fecha limpo', async () => {
    const c = new WebSocket(`ws://127.0.0.1:${porta}/`, { headers: { Origin: 'http://certo' } });
    c.binaryType = 'arraybuffer';
    const recebidos = [];
    await new Promise((r, j) => { c.onopen = r; c.onerror = () => j(new Error('nao abriu')); });
    const fim = new Promise((r) => { c.onclose = (e) => r(e.code); });
    c.onmessage = (e) => recebidos.push(e.data);
    c.send('olá, férias');
    c.send(new Uint8Array([1, 2, 3, 250]));
    c.send('x'.repeat(70000));
    await espera(200);
    assert.strictEqual(recebidos[0], 'eco:olá, férias');
    assert.deepStrictEqual([...new Uint8Array(recebidos[1])], [1, 2, 3, 250]);
    assert.strictEqual(recebidos[2].length, 70004);
    c.close(1000, 'tchau');
    assert.strictEqual(await fim, 1000);
  });

  await caso('origem errada recebe 403', async () => {
    const r = await cru(porta, { Origin: 'http://outro' });
    assert.match(r.resposta, /^HTTP\/1.1 403/);
  });
  await caso('sem Origin recebe 403', async () => {
    const r = await cru(porta, { Origin: null });
    assert.match(r.resposta, /^HTTP\/1.1 403/);
  });
  await caso('versao diferente de 13 recebe 426', async () => {
    const r = await cru(porta, { 'Sec-WebSocket-Version': '8' });
    assert.match(r.resposta, /^HTTP\/1.1 426/);
  });
  await caso('chave invalida recebe 400', async () => {
    const r = await cru(porta, { 'Sec-WebSocket-Key': 'curta' });
    assert.match(r.resposta, /^HTTP\/1.1 400/);
  });
  await caso('pedido de extensao e ignorado (nenhuma e negociada)', async () => {
    const r = await cru(porta, { 'Sec-WebSocket-Extensions': 'permessage-deflate' });
    assert.match(r.resposta, /^HTTP\/1.1 101/);
    assert.ok(!/Extensions/i.test(r.resposta));
    r.sock.destroy();
  });

  const fechaCom = (nome, bytes, esperado) => caso(nome, async () => {
    const r = await cru(porta);
    r.sock.write(bytes);
    const { lido } = await r.esperaFim();
    assert.strictEqual(codigoFecha(lido), esperado);
  });
  await fechaCom('quadro sem mascara fecha com 1002', quadro(1, 'oi', { mascara: false }), 1002);
  await fechaCom('bit RSV ligado fecha com 1002', quadro(1, 'oi', { rsv: 0x40 }), 1002);
  await fechaCom('texto com UTF-8 invalido fecha com 1007', quadro(1, Buffer.from([0x6f, 0xc3, 0x28])), 1007);
  await fechaCom('codigo de operacao desconhecido fecha com 1002', quadro(3, 'oi'), 1002);
  await fechaCom('continuacao sem inicio fecha com 1002', quadro(0, 'oi'), 1002);
  await fechaCom('ping fragmentado fecha com 1002', quadro(9, 'oi', { fin: false }), 1002);
  await fechaCom('ping maior que 125 bytes fecha com 1002', quadro(9, 'x'.repeat(126)), 1002);
  await fechaCom('mensagem nova antes do fim da anterior fecha com 1002',
    Buffer.concat([quadro(1, 'a', { fin: false }), quadro(1, 'b')]), 1002);
  await fechaCom('quadro maior que o limite fecha com 1009 (pelo cabecalho, sem esperar a carga)',
    quadro(2, Buffer.alloc(10), { len: 300 * 1024 }).subarray(0, 14), 1009);
  await fechaCom('codigo de fechamento invalido (1005) fecha com 1002', quadro(8, Buffer.from([0x03, 0xed])), 1002);
  await fechaCom('fechamento com 1 byte fecha com 1002', quadro(8, Buffer.from([0x03])), 1002);

  await caso('mensagem fragmentada remontando acentos cortados ao meio', async () => {
    const r = await cru(porta);
    const t = Buffer.from('férias em julho', 'utf8');
    r.sock.write(Buffer.concat([quadro(1, t.subarray(0, 2), { fin: false }), quadro(0, t.subarray(2, 9), { fin: false }), quadro(0, t.subarray(9))]));
    await espera(150);
    const q = quadros(r.ler()).find((x) => x.op === 1);
    assert.strictEqual(q.carga.toString(), 'eco:férias em julho');
    r.sock.destroy();
  });

  await caso('ping no meio de uma mensagem fragmentada recebe pong e a mensagem segue', async () => {
    const r = await cru(porta);
    r.sock.write(Buffer.concat([quadro(1, 'meta', { fin: false }), quadro(9, 'p1'), quadro(0, 'de')]));
    await espera(150);
    const qs = quadros(r.ler());
    assert.strictEqual(qs[0].op, 0xA); assert.strictEqual(qs[0].carga.toString(), 'p1');
    assert.strictEqual(qs[1].carga.toString(), 'eco:metade');
    r.sock.destroy();
  });

  await caso('quadros chegando byte a byte', async () => {
    const r = await cru(porta);
    const b = quadro(1, 'devagar');
    for (const x of b) { r.sock.write(Buffer.from([x])); await espera(2); }
    await espera(100);
    assert.strictEqual(quadros(r.ler())[0].carga.toString(), 'eco:devagar');
    r.sock.destroy();
  });

  await caso('soma de fragmentos acima do limite da mensagem fecha com 1009', async () => {
    const { s: s3, porta: p3 } = await servidor({ maxPorSegundo: 50 * 1024 * 1024 });
    const r = await cru(p3);
    const pedaco = Buffer.alloc(200 * 1024);
    r.sock.write(quadro(2, pedaco, { fin: false }));
    for (let i = 0; i < 5; i++) r.sock.write(quadro(0, pedaco, { fin: false }));
    const { lido } = await r.esperaFim();
    assert.strictEqual(codigoFecha(lido), 1009);
    s3.close();
  });

  await caso('fechamento iniciado pelo cliente: servidor responde o mesmo codigo e encerra', async () => {
    const r = await cru(porta);
    const b = Buffer.alloc(2); b.writeUInt16BE(1000, 0);
    r.sock.write(quadro(8, b));
    const { fechou, lido } = await r.esperaFim();
    assert.ok(fechou); assert.strictEqual(codigoFecha(lido), 1000);
  });

  await caso('fechamento iniciado pelo servidor: se o cliente nao responde, cai no prazo', async () => {
    const r = await cru(porta);
    await espera(50);
    const c = conexoes[conexoes.length - 1];
    const ev = new Promise((ok2) => c.on('fecha', (cod) => ok2(cod)));
    c.fecha(1001, 'saindo');
    assert.strictEqual(await ev, 1001);
  });

  await caso('contrapressao: com a fila cheia o envio e recusado e avisa', async () => {
    const { s: s2, porta: p2, conexoes: cs } = await servidor({ maxFila: 64 * 1024 });
    const r = await cru(p2);
    r.sock.pause();                                   // cliente parou de ler
    await espera(50);
    const c = cs[0];
    let lotado = 0; c.on('lotado', () => lotado++);
    let aceitos = 0;
    for (let i = 0; i < 200; i++) if (c.enviaBinario(Buffer.alloc(32 * 1024))) aceitos++;
    assert.ok(aceitos < 200, 'devia recusar parte'); assert.ok(lotado > 0);
    r.sock.destroy(); s2.close();
  });

  await caso('envio rapido demais do cliente fecha com 1008', async () => {
    const { s: s2, porta: p2 } = await servidor({ maxPorSegundo: 100 * 1024 });
    const r = await cru(p2);
    for (let i = 0; i < 4; i++) r.sock.write(quadro(2, Buffer.alloc(40 * 1024)));
    const { lido } = await r.esperaFim();
    assert.strictEqual(codigoFecha(lido), 1008);
    s2.close();
  });

  await caso('o servidor HTTP continua atendendo durante tudo isso', async () => {
    const t = await (await fetch(`http://127.0.0.1:${porta}/`)).text();
    assert.strictEqual(t, 'oi');
  });

  s.close();
  console.log(`\n${ok} ok, ${falhas} falha(s)`);
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  process.exit(falhas ? 1 : 0);
})();
