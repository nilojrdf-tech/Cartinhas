'use strict';
/* Áudio do assistente no navegador (assistente-audio.mjs): conversões, nível, sinais e o encanamento da
   captura e da reprodução, com um AudioContext de mentira (não precisa de navegador nem de microfone).

   Rodar:  node testes/assistente-audio.test.js */

const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { const o = await fn(); ok++; console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

/* ---------- navegador de mentira ---------- */
function mundo({ taxa = 48000, negaMic = false } = {}) {
  const w = { nos: [], ctxs: [], trilhasParadas: 0, relogio: 1000 };
  class Porta { constructor() { this.enviadas = []; this.onmessage = null; } postMessage(m) { this.enviadas.push(m); } }
  class No { constructor(ctx, nome, op) { this.ctx = ctx; this.nome = nome; this.op = op; this.port = new Porta(); this.cortou = false; w.nos.push(this); } connect() {} disconnect() { this.solto = true; } }
  class Contexto {
    constructor() { this.sampleRate = taxa; this.state = 'suspended'; this.fechado = false; this.destination = {}; w.ctxs.push(this);
      this.audioWorklet = { addModule: async (url) => { w.modulo = url; } }; }
    async resume() { this.state = 'running'; }
    createMediaStreamSource() { return { connect() {} }; }
    createGain() { return { gain: { value: 1 }, connect() {} }; }
    close() { this.fechado = true; }
  }
  const getUserMedia = async () => { if (negaMic) { const e = new Error('negado'); e.name = 'NotAllowedError'; throw e; } return { getTracks: () => [{ stop() { w.trilhasParadas++; } }] }; };
  w.opcoes = (extra = {}) => ({ AudioContext: Contexto, AudioWorkletNode: No, getUserMedia, agora: () => w.relogio, ...extra });
  w.captura = () => w.nos.find((n) => n.nome === 'captura');
  w.toca = () => w.nos.find((n) => n.nome === 'toca');
  return w;
}
const seno = (n, f, taxa, amp = 0.5) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(2 * Math.PI * f * i / taxa));

(async () => {
  console.log('Áudio do assistente no navegador');
  const A = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'assistente-audio.mjs')).href);

  await caso('reamostra: mantém a duração e o tom ao baixar de 48 kHz para 16 kHz e subir de 24 kHz para 48 kHz', () => {
    const x = seno(4800, 440, 48000);
    const y = A.reamostra(x, 48000, 16000);
    assert.equal(y.length, 1600);
    const cruzamentos = (v) => { let c = 0; for (let i = 1; i < v.length; i++) if ((v[i - 1] < 0) !== (v[i] < 0)) c++; return c; };
    assert.ok(Math.abs(cruzamentos(y) - cruzamentos(x)) <= 2, `tom mudou: ${cruzamentos(x)} -> ${cruzamentos(y)}`);
    const z = A.reamostra(A.reamostra(x, 48000, 24000), 24000, 48000);
    assert.equal(z.length, 4800);
    const dc = A.reamostra(new Float32Array(480).fill(0.25), 48000, 16000);
    assert.ok(dc.every((v) => Math.abs(v - 0.25) < 1e-6), 'um nível constante tem de continuar constante');
    assert.equal(A.reamostra(x, 48000, 48000), x);
  });

  await caso('float ↔ PCM de 16 bits: ida e volta sem perda audível, com corte nos extremos', () => {
    const f = Float32Array.from([0, 0.5, -0.5, 1, -1, 2, -2]);
    const p = A.floatParaPcm16(f);
    assert.deepEqual([...p], [0, 16384, -16384, 32767, -32768, 32767, -32768]);
    const volta = A.pcm16ParaFloat(A.floatParaPcm16(seno(1000, 300, 16000)));
    const ref = seno(1000, 300, 16000);
    let maior = 0; for (let i = 0; i < ref.length; i++) maior = Math.max(maior, Math.abs(ref[i] - volta[i]));
    assert.ok(maior < 1 / 16384, 'erro ' + maior);
  });

  await caso('nível: silêncio é 0, a escala é a do Atlas (RMS/6000) e nunca passa de 1', () => {
    assert.equal(A.nivel(new Int16Array(100)), 0);
    assert.equal(A.nivel(new Int16Array(0)), 0);
    assert.ok(Math.abs(A.nivel(new Int16Array(100).fill(3000)) - 0.5) < 1e-9);
    assert.equal(A.nivel(new Int16Array(100).fill(20000)), 1);
  });

  await caso('sinais: dois tons de 70 ms, subindo (660→990 Hz) ou descendo, sem estalo no começo nem no fim', () => {
    const cruz = (v) => { let c = 0; for (let i = 1; i < v.length; i++) if ((v[i - 1] < 0) !== (v[i] < 0)) c++; return c; };
    const sobe = A.sinal(true), desce = A.sinal(false), n = sobe.length / 2;
    assert.equal(n, Math.round(24000 * 0.07));
    assert.ok(cruz(sobe.subarray(0, n)) < cruz(sobe.subarray(n)), 'o primeiro tom é mais grave');
    assert.ok(cruz(desce.subarray(0, n)) > cruz(desce.subarray(n)), 'o primeiro tom é mais agudo');
    assert.ok(Math.abs(sobe[0]) < 500 && Math.abs(sobe[sobe.length - 1]) < 500, 'começa e termina quase em zero');
    assert.ok(Math.max(...sobe) <= Math.round(0.18 * 32767) + 1);
  });

  await caso('liga: abre o contexto, carrega os worklets por Blob e pega o microfone depois de um gesto', async () => {
    const w = mundo(); const a = A.criaAudio(w.opcoes({ aoQuadro() {} }));
    assert.equal(a.ligado, false);
    await a.liga();
    assert.equal(a.ligado, true);
    assert.equal(w.ctxs[0].state, 'running');
    assert.ok(/^blob:/.test(w.modulo), 'o módulo vem de um Blob (o CSP da página permite blob:)');
    assert.equal(w.captura().op.processorOptions.amostras, 1920, '40 ms a 48 kHz');
    assert.equal(a.taxa, 48000);
    a.desliga();
  });

  await caso('captura: cada bloco do microfone vira PCM de 16 kHz em ArrayBuffer (640 amostras de 40 ms)', async () => {
    const w = mundo(); const quadros = []; const niveis = [];
    const a = A.criaAudio(w.opcoes({ aoQuadro: (b) => quadros.push(b), aoNivel: (n) => niveis.push(n) }));
    await a.liga();
    w.captura().port.onmessage({ data: seno(1920, 300, 48000, 0.3) });
    assert.equal(quadros.length, 1);
    assert.ok(quadros[0] instanceof ArrayBuffer && quadros[0].byteLength === 1280);
    assert.ok(niveis.length === 1 && niveis[0] > 0.2 && niveis[0] <= 1, 'nível ' + niveis[0]);
    a.desliga();
  });

  await caso('eco: enquanto a voz do assistente toca (e 0,35 s depois) o microfone não é enviado; interromper libera na hora', async () => {
    const w = mundo(); const quadros = [];
    const a = A.criaAudio(w.opcoes({ aoQuadro: (b) => quadros.push(b) }));
    await a.liga();
    const mic = () => w.captura().port.onmessage({ data: seno(1920, 300, 48000, 0.3) });
    a.toca(new Int16Array(2400).buffer);                      // 100 ms de voz
    assert.equal(a.vozAtiva(), true);
    mic(); assert.equal(quadros.length, 0, 'não podia mandar o microfone durante a voz');
    w.toca().port.onmessage({ data: 'vazia' });               // a fila de som esvaziou
    mic(); assert.equal(quadros.length, 0, 'ainda dentro dos 350 ms de folga contra o eco');
    w.relogio += 400;
    mic(); assert.equal(quadros.length, 1, 'passada a folga, o microfone volta');
    a.toca(new Int16Array(2400).buffer); mic(); assert.equal(quadros.length, 1);
    a.corta();
    assert.deepEqual(w.toca().port.enviadas.at(-1), 'corta');
    mic(); assert.equal(quadros.length, 2, 'interromper libera o microfone na hora');
    a.desliga();
  });

  await caso('com fone de ouvido o microfone segue mesmo com a voz tocando (dá para falar por cima)', async () => {
    const w = mundo(); const quadros = [];
    const a = A.criaAudio(w.opcoes({ aoQuadro: (b) => quadros.push(b), fone: true }));
    await a.liga();
    a.toca(new Int16Array(2400).buffer);
    w.captura().port.onmessage({ data: seno(1920, 300, 48000, 0.3) });
    assert.equal(quadros.length, 1);
    a.setFone(false);
    w.captura().port.onmessage({ data: seno(1920, 300, 48000, 0.3) });
    assert.equal(quadros.length, 1, 'sem fone volta a calar');
    a.desliga();
  });

  await caso('toca: a voz de 24 kHz é reamostrada para a taxa do aparelho; byte solto é descartado; o sinal não conta como voz', async () => {
    const w = mundo(); const a = A.criaAudio(w.opcoes({ aoQuadro() {} }));
    await a.liga();
    a.toca(new Int16Array(2400).buffer);
    assert.equal(w.toca().port.enviadas.at(-1).length, 4800, '2400 amostras a 24 kHz viram 4800 a 48 kHz');
    const antes = w.toca().port.enviadas.length;
    a.toca(new Uint8Array(1).buffer); assert.equal(w.toca().port.enviadas.length, antes);
    a.toca(new Uint8Array(3).buffer); assert.equal(w.toca().port.enviadas.at(-1).length, 2, 'um número ímpar de bytes perde só o último');
    w.toca().port.onmessage({ data: 'vazia' }); w.relogio += 400;
    assert.equal(a.vozAtiva(), false);
    a.apito(true);
    assert.equal(a.vozAtiva(), false, 'o sinal curto não cala o microfone');
    assert.ok(w.toca().port.enviadas.at(-1).length > 0);
    a.desliga();
  });

  await caso('desliga: solta o microfone, fecha o contexto e deixa de tocar; microfone negado não deixa nada aberto', async () => {
    const w = mundo(); const a = A.criaAudio(w.opcoes({ aoQuadro() {} }));
    await a.liga(); a.desliga();
    assert.equal(w.trilhasParadas, 1); assert.equal(w.ctxs[0].fechado, true); assert.equal(a.ligado, false);
    const n = w.toca().port.enviadas.length; a.toca(new Int16Array(100).buffer); assert.equal(w.toca().port.enviadas.length, n);
    const w2 = mundo({ negaMic: true }); const b = A.criaAudio(w2.opcoes({}));
    await assert.rejects(b.liga(), (e) => e.name === 'NotAllowedError');
    assert.equal(b.ligado, false); assert.equal(w2.ctxs[0].fechado, true, 'o contexto de áudio não pode ficar aberto');
  });

  await caso('o código dos worklets é JavaScript válido e registra os dois processadores', () => {
    const regs = []; const AudioWorkletProcessor = class { constructor() { this.port = { postMessage() {} }; } };
    new Function('AudioWorkletProcessor', 'registerProcessor', A.CODIGO_WORKLETS)(AudioWorkletProcessor, (n) => regs.push(n));
    assert.deepEqual(regs, ['captura', 'toca']);
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  process.exit(falhas ? 1 : 0);
})();
