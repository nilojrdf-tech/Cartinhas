'use strict';
/* "Oi, Cartinhas" (web/chamada.mjs): a decisão de disparar (com reconhecedores de mentira no formato do
   vosk-browser), a escuta com microfone de mentira, e o servidor entregando o modelo em fluxo, com o CSP certo.

   Rodar:  node testes/assistente-chamada.test.js */

const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert');
const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url');
const { sobe } = require('./assistente-apoio');

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { const o = await fn(); ok++; console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

/* reconhecedor de mentira, no formato do vosk-browser */
function reco() {
  const ouvintes = {}; const r = { recebido: [], palavras: null };
  r.on = (ev, cb) => { (ouvintes[ev] = ouvintes[ev] || []).push(cb); };
  r.emite = (ev, result) => (ouvintes[ev] || []).forEach((cb) => cb({ event: ev, result }));
  r.acceptWaveformFloat = (f, taxa) => r.recebido.push([f.length, taxa]);
  r.setWords = (v) => { r.palavras = v; };
  r.parcial = (t) => r.emite('partialresult', { partial: t });
  r.final = (t) => r.emite('result', { text: t });
  r.palavrasConf = (lista) => r.emite('result', { text: lista.map((p) => p[0]).join(' '), result: lista.map(([word, conf]) => ({ word, conf })) });
  return r;
}

(async () => {
  console.log('"Oi, Cartinhas" (chamada local)');
  const C = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'chamada.mjs')).href);
  let t = 0;
  const monta = () => { const rapido = reco(), estrito = reco(); const chamadas = []; const c = new C.Chamada({ rapido, estrito, aoChamar: (m) => chamadas.push(m), agora: () => t }); return { rapido, estrito, chamadas, c }; };

  await caso('a frase vale com "oi" e "cartinha(s)" juntos, com ou sem acento e vírgula; sozinha ou trocada, não', () => {
    const tf = (s) => C.temFrase(C.normaliza(s).replace(/[,.!?]/g, '').split(/\s+/));
    assert.ok(tf('Oi, Cartinhas') >= 0); assert.ok(tf('oi cartinha') >= 0); assert.ok(tf('quero falar, oi cartinhas me ajuda') >= 0);
    assert.equal(tf('cartinhas'), -1); assert.equal(tf('oi carta'), -1); assert.equal(tf('cartinhas oi'), -1); assert.equal(tf('oi tudo cartinhas'), -1);
  });

  await caso('vocabulários: o rápido tem a frase, iscas e [unk]; o de confirmação só a frase e [unk]', () => {
    const g = C.gramaticas(); const r = JSON.parse(g.rapida), e = JSON.parse(g.estrita);
    for (const p of ['oi', 'cartinha', '[unk]', 'carta', 'cartão', 'casa', 'férias']) assert.ok(r.includes(p), 'falta ' + p);
    assert.equal(new Set(r).size, r.length, 'palavra repetida');
    assert.deepEqual(e, ['oi cartinha', '[unk]']);
  });

  await caso('rápido: só dispara depois de 3 hipóteses seguidas com a frase; uma que oscila zera a conta', () => {
    const { rapido, chamadas } = monta();
    rapido.parcial('oi cartinha'); rapido.parcial('oi cartinha'); assert.equal(chamadas.length, 0);
    rapido.parcial('oi'); rapido.parcial('oi cartinha'); rapido.parcial('oi cartinha'); assert.equal(chamadas.length, 0, 'a conta zerou');
    rapido.parcial('oi cartinhas'); assert.deepEqual(chamadas, ['rapido']);
  });

  await caso('rápido: o resultado final com a frase dispara na hora; fala comum nunca dispara', () => {
    const a = monta(); a.rapido.final('oi cartinhas quero férias'); assert.deepEqual(a.chamadas, ['rapido']);
    const b = monta(); for (const f of ['quero tirar férias em julho', 'a carta chegou ontem', 'oi tudo bem', '[unk]', '', 'cartinhas chegaram']) { b.rapido.parcial(f); b.rapido.parcial(f); b.rapido.parcial(f); b.rapido.final(f); }
    assert.equal(b.chamadas.length, 0);
  });

  await caso('confirmação: só com confiança alta nas duas palavras e no começo da fala', () => {
    const a = monta(); a.estrito.palavrasConf([['oi', 0.99], ['cartinha', 0.97]]); assert.deepEqual(a.chamadas, ['estrito']);
    const b = monta(); b.estrito.palavrasConf([['oi', 0.99], ['cartinha', 0.9]]); assert.equal(b.chamadas.length, 0, 'confiança baixa');
    const c = monta(); c.estrito.palavrasConf([['[unk]', 1], ['[unk]', 1], ['[unk]', 1], ['[unk]', 1], ['oi', 1], ['cartinha', 1]]); assert.equal(c.chamadas.length, 0, 'no meio da fala');
    const d = monta(); d.estrito.palavrasConf([['[unk]', 1], ['oi', 1], ['cartinha', 0.99]]); assert.deepEqual(d.chamadas, ['estrito'], 'logo depois de uma palavra solta, ainda é o começo');
  });

  await caso('depois de disparar, ignora tudo por 2,5 s (a própria frase ainda chega) e volta a valer depois', () => {
    t = 1000; const { rapido, estrito, chamadas } = monta();
    rapido.final('oi cartinha'); assert.equal(chamadas.length, 1);
    t += 1000; rapido.final('oi cartinha'); estrito.palavrasConf([['oi', 1], ['cartinha', 1]]); assert.equal(chamadas.length, 1, 'ainda no silêncio');
    t += 2000; rapido.final('oi cartinha'); assert.equal(chamadas.length, 2);
  });

  await caso('alimenta: o mesmo som vai aos dois reconhecedores, em 16 kHz', () => {
    const { rapido, estrito, c } = monta(); c.alimenta(new Float32Array(640));
    assert.deepEqual(rapido.recebido, [[640, 16000]]); assert.deepEqual(estrito.recebido, [[640, 16000]]);
  });

  await caso('escuta: carrega o modelo uma vez, abre o microfone, entrega os quadros, e pausa solta o microfone', async () => {
    const estados = []; let cargas = 0, audio = null; const recos = [];
    const modelo = { KaldiRecognizer: function (taxa, g) { const r = reco(); r.taxa = taxa; r.g = g; recos.push(r); return r; }, terminate() { modelo.terminou = true; } };
    const esc = C.criaEscuta({
      carrega: async () => { cargas++; return { model: modelo }; },
      criaAudio: (o) => { audio = { o, ligado: false, async liga() { this.ligado = true; }, desliga() { this.ligado = false; } }; return audio; },
      aoEstado: (e) => estados.push(e), aoChamar: () => {},
    });
    await esc.liga();
    assert.deepEqual(estados, ['carregando', 'ouvindo']); assert.equal(audio.ligado, true);
    assert.equal(recos.length, 2); assert.equal(recos[0].taxa, 16000); assert.equal(recos[1].palavras, true);
    audio.o.aoQuadro(new Int16Array(640).buffer);
    assert.deepEqual(recos[0].recebido, [[640, 16000]]);
    esc.pausa(); assert.equal(audio.ligado, false); assert.equal(esc.estado, 'parado');
    audio.o.aoQuadro(new Int16Array(640).buffer); assert.equal(recos[0].recebido.length, 1, 'parado não alimenta');
    await esc.liga(); assert.equal(cargas, 1, 'o modelo carrega uma vez só'); assert.equal(recos.length, 2);
    esc.desliga(); assert.equal(modelo.terminou, true);
  });

  await caso('escuta: microfone negado → estado "erro", nada fica aberto e o erro chega a quem chamou', async () => {
    let audio; const modelo = { KaldiRecognizer: function () { return reco(); }, terminate() {} };
    const esc = C.criaEscuta({ carrega: async () => ({ model: modelo }), criaAudio: () => (audio = { ligado: false, async liga() { const e = new Error('negado'); e.name = 'NotAllowedError'; throw e; }, desliga() { this.fechou = true; } }) });
    await assert.rejects(esc.liga(), (e) => e.name === 'NotAllowedError');
    assert.equal(esc.estado, 'erro'); assert.equal(audio.fechou, true);
  });

  /* ---- servidor: modelo em fluxo e CSP ---- */
  const c = await sobe();
  await caso('servidor: o modelo (32 MB) é entregue inteiro, em fluxo, com tamanho certo; HEAD também', async () => {
    const arq = path.join(__dirname, '..', 'web', 'vendor', 'vosk', 'modelo-pt.tar.gz');
    const tam = fs.statSync(arq).size; assert.ok(tam > 20e6, 'o modelo não está no repositório');
    const r = await fetch(c.base + '/vendor/vosk/modelo-pt.tar.gz');
    assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'application/gzip'); assert.equal(+r.headers.get('content-length'), tam);
    const h = crypto.createHash('sha256'); let n = 0; for await (const p of r.body) { h.update(p); n += p.length; }
    assert.equal(n, tam); assert.equal(h.digest('hex'), crypto.createHash('sha256').update(fs.readFileSync(arq)).digest('hex'), 'bytes diferentes');
    const hd = await fetch(c.base + '/vendor/vosk/modelo-pt.tar.gz', { method: 'HEAD' }); assert.equal(hd.status, 200); assert.equal(+hd.headers.get('content-length'), tam);
    const lib = await fetch(c.base + '/vendor/vosk/vosk-browser.js'); assert.equal(lib.status, 200); assert.match(lib.headers.get('content-type'), /javascript/);
    await lib.arrayBuffer();
    return `${(tam / 1e6).toFixed(1)} MB`;
  });
  await caso('servidor: o CSP libera WebAssembly (sem unsafe-eval) e o microfone só para a própria página', async () => {
    const r = await fetch(c.base + '/computador'); const csp = r.headers.get('content-security-policy');
    assert.match(csp, /script-src [^;]*'wasm-unsafe-eval'/); assert.ok(!/'unsafe-eval'/.test(csp), 'unsafe-eval genérico'); assert.match(csp, /worker-src 'self' blob:/);
    assert.equal(r.headers.get('permissions-policy'), 'microphone=(self)'); await r.text();
  });
  await caso('servidor: arquivo pequeno segue o caminho de sempre e caminho fora da pasta segue recusado', async () => {
    const r = await fetch(c.base + '/manifest.webmanifest'); assert.equal(r.status, 200); assert.match(await r.text(), /cAirtinhas/);
    const x = await fetch(c.base + '/..%2f..%2fservidor.js'); assert.ok(x.status === 403 || x.status === 404 || (await x.text()).includes('<html'), 'saiu da pasta web');
  });
  await c.fecha();

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  process.exit(falhas ? 1 : 0);
})();
