/* Áudio do assistente no navegador: captura do microfone (PCM 16 kHz) e reprodução da voz (PCM 24 kHz).

   As decisões vêm do Atlas (audio_io.py), que já foram provadas em uso:
   - o microfone fica aberto durante a conversa inteira (reabrir entre turnos perde o começo das frases);
   - blocos curtos na captura (40 ms) para a resposta começar logo;
   - o nível da voz que toca anima o globo (RMS dividido por 6000, de 0 a 1);
   - enquanto a voz do assistente toca, e por 0,35 s depois, o microfone NÃO é enviado, para o eco não
     voltar como se fosse a pessoa falando. Com fone de ouvido dá para falar por cima (opção "fone");
   - interromper limpa a fila de som na hora;
   - dois sinais curtos (660 e 990 Hz) marcam "comecei a ouvir" (subindo) e "encerrei" (descendo).

   As funções puras ficam exportadas e são testadas em Node; criaAudio() recebe o AudioContext e o
   getUserMedia por parâmetro, para o teste não precisar de navegador. */

export const TAXA_ENTRADA = 16000;       // o que o servidor espera do microfone
export const TAXA_SAIDA = 24000;         // o que o Google devolve
export const MS_POR_QUADRO = 40;         // tamanho de cada pedaço de microfone enviado
export const GRACA_ECO_MS = 350;         // microfone calado depois que a voz acaba (Atlas: VOICE_HANGOVER_S)
const ESCALA_NIVEL = 6000;               // RMS do int16 que vale "nível 1" (Atlas)

/* ---------------- funções puras ---------------- */

/* Troca a taxa de amostragem. Para baixar, tira a média da janela (evita chiado); para subir, interpola. */
export function reamostra(entrada, de, para) {
  if (de === para) return entrada;
  const n = Math.max(1, Math.round(entrada.length * para / de));
  const saida = new Float32Array(n);
  const r = de / para;
  if (r > 1) {
    for (let i = 0; i < n; i++) {
      const ini = i * r, fim = Math.min(entrada.length, (i + 1) * r);
      let soma = 0, peso = 0;
      for (let j = Math.floor(ini); j < Math.ceil(fim); j++) {
        const p = Math.min(j + 1, fim) - Math.max(j, ini);
        if (p > 0 && j < entrada.length) { soma += entrada[j] * p; peso += p; }
      }
      saida[i] = peso ? soma / peso : 0;
    }
  } else {
    for (let i = 0; i < n; i++) {
      const x = i * r, a = Math.floor(x), b = Math.min(a + 1, entrada.length - 1), f = x - a;
      saida[i] = entrada[a] * (1 - f) + entrada[b] * f;
    }
  }
  return saida;
}

export function floatParaPcm16(f) {
  const o = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) { const v = Math.max(-1, Math.min(1, f[i])); o[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767); }
  return o;
}

export function pcm16ParaFloat(p) {
  const o = new Float32Array(p.length);
  for (let i = 0; i < p.length; i++) o[i] = p[i] / 32768;
  return o;
}

/* 0 a 1, como o Atlas: RMS do int16 dividido por 6000 */
export function nivel(pcm) {
  if (!pcm || !pcm.length) return 0;
  let s = 0; for (let i = 0; i < pcm.length; i++) s += pcm[i] * pcm[i];
  return Math.min(1, Math.sqrt(s / pcm.length) / ESCALA_NIVEL);
}

/* Sinal de dois tons (como o chime do Atlas): subindo ao começar a ouvir, descendo ao encerrar. PCM 24 kHz. */
export function sinal(subindo = true) {
  const freqs = subindo ? [660, 990] : [990, 660], n = Math.round(TAXA_SAIDA * 0.07);
  const out = new Int16Array(n * 2);
  freqs.forEach((f, k) => {
    for (let i = 0; i < n; i++) {
      const t = i / TAXA_SAIDA, fim = (n - 1) / TAXA_SAIDA;
      const env = Math.min(1, Math.min(t / 0.008, (fim - t) / 0.02));
      out[k * n + i] = Math.round(Math.sin(2 * Math.PI * f * t) * Math.max(0, env) * 0.18 * 32767);
    }
  });
  return out;
}

/* ---------------- código dos AudioWorklets (vira um Blob; o CSP da página já permite blob:) ---------------- */
export const CODIGO_WORKLETS = `
class Captura extends AudioWorkletProcessor {
  constructor(o) { super(); this.n = (o.processorOptions && o.processorOptions.amostras) || 1920; this.b = new Float32Array(this.n); this.i = 0; }
  process(entradas) {
    const c = entradas[0] && entradas[0][0];
    if (c) for (let k = 0; k < c.length; k++) { this.b[this.i++] = c[k]; if (this.i === this.n) { this.port.postMessage(this.b); this.b = new Float32Array(this.n); this.i = 0; } }
    return true;
  }
}
class Toca extends AudioWorkletProcessor {
  constructor() { super(); this.fila = []; this.pos = 0; this.total = 0;
    this.port.onmessage = (e) => { if (e.data === 'corta') { this.fila = []; this.pos = 0; this.total = 0; } else { this.fila.push(e.data); this.total += e.data.length; } }; }
  process(_e, saidas) {
    const o = saidas[0][0]; let i = 0;
    while (i < o.length && this.fila.length) {
      const b = this.fila[0], n = Math.min(o.length - i, b.length - this.pos);
      o.set(b.subarray(this.pos, this.pos + n), i); i += n; this.pos += n; this.total -= n;
      if (this.pos >= b.length) { this.fila.shift(); this.pos = 0; }
    }
    for (; i < o.length; i++) o[i] = 0;
    if (this.total === 0 && this.avisouVazio !== true) { this.avisouVazio = true; this.port.postMessage('vazia'); } else if (this.total > 0) this.avisouVazio = false;
    return true;
  }
}
registerProcessor('captura', Captura);
registerProcessor('toca', Toca);
`;

/* O navegador consegue captar e tocar áudio desta forma? */
export function audioSuportado(janela = globalThis) {
  const AC = janela.AudioContext || janela.webkitAudioContext;
  return !!(AC && janela.AudioWorkletNode && janela.navigator && janela.navigator.mediaDevices && janela.navigator.mediaDevices.getUserMedia && janela.Blob && janela.URL && janela.URL.createObjectURL);
}

/* opc: { AudioContext, AudioWorkletNode, getUserMedia, aoQuadro(ArrayBuffer), aoNivel(0..1), aoVozAcabou(), fone, agora() } */
export function criaAudio(opc = {}) {
  const g = globalThis;
  const AC = opc.AudioContext || g.AudioContext || g.webkitAudioContext;
  const AWN = opc.AudioWorkletNode || g.AudioWorkletNode;
  const pedeMic = opc.getUserMedia || (() => g.navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } }));
  const agora = opc.agora || (() => Date.now());
  const s = { ctx: null, mic: null, fonte: null, captura: null, toca: null, mudo: null, ligado: false, fone: !!opc.fone, vozAte: 0, pendente: 0, ultimoNivel: 0, url: null };

  /* o microfone só segue para o servidor quando a voz do assistente NÃO está saindo (ou com fone) */
  const vozAtiva = () => s.pendente > 0 || agora() < s.vozAte;
  const podeEnviar = () => s.ligado && (s.fone || !vozAtiva());

  function aoBloco(f32) {
    if (!s.ligado) return;
    const pcm = floatParaPcm16(reamostra(f32, s.ctx.sampleRate, TAXA_ENTRADA));
    if (opc.aoNivel && !vozAtiva()) opc.aoNivel(nivel(pcm));
    if (podeEnviar() && opc.aoQuadro) opc.aoQuadro(pcm.buffer);
  }

  async function liga() {
    if (s.ligado) return;
    try { await abre(); } catch (e) { desliga(); throw e; }   // microfone negado ou sem suporte: nada fica aberto
  }

  async function abre() {
    s.ctx = new AC(opc.taxa ? { sampleRate: opc.taxa } : undefined);
    if (s.ctx.state === 'suspended' && s.ctx.resume) await s.ctx.resume();     // precisa ter vindo de um toque da pessoa
    const blob = new g.Blob([CODIGO_WORKLETS], { type: 'text/javascript' });
    s.url = g.URL.createObjectURL(blob);
    try { await s.ctx.audioWorklet.addModule(s.url); } finally { g.URL.revokeObjectURL(s.url); }
    s.mic = await pedeMic();                                                  // pode recusar: o erro sobe para a tela
    const amostras = Math.round(s.ctx.sampleRate * MS_POR_QUADRO / 1000);
    s.fonte = s.ctx.createMediaStreamSource(s.mic);
    s.captura = new AWN(s.ctx, 'captura', { processorOptions: { amostras } });
    s.captura.port.onmessage = (e) => aoBloco(e.data);
    s.mudo = s.ctx.createGain(); s.mudo.gain.value = 0;                       // mantém o grafo vivo sem devolver o microfone ao alto-falante
    s.fonte.connect(s.captura); s.captura.connect(s.mudo); s.mudo.connect(s.ctx.destination);
    s.toca = new AWN(s.ctx, 'toca', { numberOfInputs: 0, outputChannelCount: [1] });
    s.toca.port.onmessage = (e) => { if (e.data === 'vazia') { s.pendente = 0; s.vozAte = agora() + GRACA_ECO_MS; if (opc.aoVozAcabou) opc.aoVozAcabou(); } };
    s.toca.connect(s.ctx.destination);
    s.ligado = true;
  }

  /* PCM 24 kHz (ArrayBuffer) vindo do servidor. Conta como voz: o microfone se cala até a fila esvaziar. */
  function toca(buf, comoVoz = true) {
    if (!s.ligado) return;
    const bytes = buf.byteLength & ~1;                       // amostras de 16 bits: descarta byte solto
    if (!bytes) return;
    const pcm = new Int16Array(buf.slice(0, bytes));
    const f = reamostra(pcm16ParaFloat(pcm), TAXA_SAIDA, s.ctx.sampleRate);
    if (comoVoz) { s.pendente += f.length; s.vozAte = agora() + GRACA_ECO_MS; if (opc.aoNivel) opc.aoNivel(nivel(pcm)); }
    s.toca.port.postMessage(f, [f.buffer]);
  }

  /* interromper: limpa a fila de som e libera o microfone na hora (Atlas: Player.clear) */
  function corta() {
    if (!s.ligado) return;
    s.toca.port.postMessage('corta'); s.pendente = 0; s.vozAte = 0;
  }

  function apito(subindo) { if (s.ligado) toca(sinal(subindo).buffer, false); }

  function desliga() {
    s.ligado = false;
    try { if (s.mic) for (const t of s.mic.getTracks()) t.stop(); } catch (_) { /* ja parou */ }
    try { if (s.captura) { s.captura.port.onmessage = null; s.captura.disconnect(); } } catch (_) { /* ja soltou */ }
    try { if (s.toca) { s.toca.port.onmessage = null; s.toca.disconnect(); } } catch (_) { /* ja soltou */ }
    try { if (s.ctx && s.ctx.close) s.ctx.close(); } catch (_) { /* ja fechou */ }
    s.ctx = s.mic = s.fonte = s.captura = s.toca = s.mudo = null; s.pendente = 0; s.vozAte = 0;
  }

  return { liga, toca, corta, apito, desliga, vozAtiva, setFone: (v) => { s.fone = !!v; }, get ligado() { return s.ligado; }, get taxa() { return s.ctx ? s.ctx.sampleRate : 0; } };
}
