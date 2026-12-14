/* "Oi, Cartinhas": a chamada falada, reconhecida NO APARELHO (Vosk em WebAssembly).

   É o wake_word.py do Atlas levado para o navegador, com as mesmas decisões já provadas lá:
   - vocabulário restrito: o reconhecedor só escolhe entre a frase de chamada, "iscas" (palavras comuns e de
     som parecido) e "[unk]". Sem as iscas, ele encaixava qualquer fala parecida na frase;
   - o reconhecedor rápido dispara quando a frase se mantém na hipótese por alguns blocos seguidos
     (a hipótese parcial oscila, então um bloco só não vale);
   - um segundo reconhecedor, só com a frase e "[unk]", dispara no fim da fala, mas só com confiança alta
     e só no começo da frase (no meio de uma fala longa, som parecido enganava);
   - depois de disparar, ignora tudo por um tempo e zera a contagem.

   NADA sai do aparelho aqui: o som vai só para o reconhecedor local. A conversa com o Google só começa
   depois que a frase é reconhecida, e quem decide isso é a tela (assistente.mjs).

   A decisão (classe Chamada) não conhece o Vosk: recebe dois "reconhecedores" com o formato do vosk-browser,
   então é testada em Node com reconhecedores de mentira. O que carrega o Vosk de verdade é carregaVosk(). */

import { pcm16ParaFloat } from './assistente-audio.mjs';

/* O vocabulário do modelo tem "cartinha" mas não "cartinhas" (testado): o reconhecedor escreve a chamada
   no singular, e as duas formas valem. */
export const FRASE = 'oi cartinha';
export const BLOCOS_SEGUIDOS = 3;       // hipóteses parciais seguidas com a frase (Atlas: 3 blocos de 32 ms)
export const CONFIANCA = 0.95;          // confiança mínima no reconhecedor de confirmação
export const SILENCIO_APOS_MS = 2500;   // depois de disparar, ignora (a própria frase ainda termina de chegar)
export const TAXA = 16000;

/* iscas: som parecido com a frase, e as palavras mais comuns do português (como no Atlas) */
const ISCAS = (
  'cartinha carta cartas cartão cartões carteira carteiro cartilha cartola cartolina cartaz cartazes ' +
  'carinha carinhas casinha casinhas caminha caminhas partinha partinhas cartório cartuchos ' +
  'ei oi ói oie olá hoi boi foi noi doi só sô ' +
  'altas alta alto altos atrás atrasa atraso latas lata atletas atleta malas mala alças alça antes aulas aula ' +
  'plantas planta datas data batatas gatas gatos ratos pratos patas matas chatas talas tapas mapas mapa capas ' +
  'caças casas casa massas ataque ataca atacar atua atual ator ato atos até assa asas alas ala alma almas armas ' +
  'arma artes arte alface almoço alguém algo ' +
  'a o e é de do da dos das em no na nos nas um uma uns umas que se por para com ' +
  'não sim mais mas como foi ser tem são está estão isso isto esse essa ele ela eles elas eu você nós meu minha ' +
  'seu sua já só bem muito também quando onde quem qual porque então agora hoje ontem amanhã aqui ali lá depois ainda ' +
  'fazer ter ir ver dar falar dizer saber poder querer vai vou tenho temos ' +
  'dia ano vez tempo coisa gente pessoa trabalho vida mundo tudo nada ' +
  'férias julho dezembro saldo dias ponto banco horas mês semana relatório chefia'
).split(/\s+/);

export function normaliza(t) {
  return String(t == null ? '' : t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}
const PALAVRAS = normaliza(FRASE).split(' ');            // ['oi', 'cartinha']
const canon = (w) => (w === 'cartinhas' ? 'cartinha' : w);

/* os dois vocabulários (JSON, como o vosk-browser pede) */
export function gramaticas() {
  const rapida = [...new Set([...PALAVRAS, ...ISCAS, '[unk]'])];
  return { rapida: JSON.stringify(rapida), estrita: JSON.stringify([FRASE, '[unk]']) };
}

/* a frase de chamada aparece inteira (palavras vizinhas, na ordem) numa lista de palavras? */
export function temFrase(palavras, de = 0, ate = palavras.length) {
  for (let i = de; i + PALAVRAS.length <= Math.min(ate, palavras.length); i++) {
    if (PALAVRAS.every((p, k) => canon(palavras[i + k]) === p)) return i;
  }
  return -1;
}

export class Chamada {
  /* opc: { rapido, estrito, aoChamar(motivo), agora() } — rapido/estrito no formato do vosk-browser */
  constructor(opc) {
    this.rapido = opc.rapido; this.estrito = opc.estrito;
    this.aoChamar = opc.aoChamar || (() => {});
    this.agora = opc.agora || (() => Date.now());
    this.seguidos = 0; this.mudoAte = 0; this.disparos = 0;
    this.rapido.on('partialresult', (m) => this._parcial((m.result && m.result.partial) || ''));
    this.rapido.on('result', (m) => this._parcial((m.result && m.result.text) || '', true));
    this.estrito.on('result', (m) => this._estrito((m.result && m.result.result) || []));
  }

  alimenta(f32, taxa = TAXA) {
    this.rapido.acceptWaveformFloat(f32, taxa);
    this.estrito.acceptWaveformFloat(f32, taxa);
  }

  _mudo() { return this.agora() < this.mudoAte; }

  _parcial(texto, final = false) {
    if (this._mudo()) return;
    const palavras = normaliza(texto).split(/\s+/).filter(Boolean);
    const ouviu = temFrase(palavras) >= 0;
    // a hipótese parcial oscila: só vale quando se mantém por alguns blocos seguidos
    this.seguidos = ouviu ? this.seguidos + 1 : 0;
    if (this.seguidos >= BLOCOS_SEGUIDOS || (final && ouviu)) this._dispara('rapido');
  }

  _estrito(palavras) {
    if (this._mudo()) return;
    const w = palavras.map((p) => ({ palavra: normaliza(p.word), conf: p.conf || 0 }));
    // só no começo da fala ("Oi, Cartinhas, ..."): no meio de uma fala longa, som parecido enganava
    const i = temFrase(w.map((p) => p.palavra), 0, 4);
    if (i >= 0 && w.slice(i, i + PALAVRAS.length).every((p) => p.conf >= CONFIANCA)) this._dispara('estrito');
  }

  _dispara(motivo) {
    this.seguidos = 0; this.mudoAte = this.agora() + SILENCIO_APOS_MS; this.disparos++;
    this.aoChamar(motivo);
  }
}

/* ---------------- carga do Vosk (só no navegador) ---------------- */

/* carrega o script do vosk-browser (UMD, cria window.Vosk) e o modelo; devolve { model } */
export async function carregaVosk(opc = {}) {
  const doc = opc.documento || document;
  const lib = opc.biblioteca || '/vendor/vosk/vosk-browser.js';
  const modelo = opc.modelo || '/vendor/vosk/modelo-pt.tar.gz';
  const janela = opc.janela || globalThis;
  if (!janela.Vosk) {
    await new Promise((ok, erro) => {
      const s = doc.createElement('script'); s.src = lib; s.async = true;
      s.onload = ok; s.onerror = () => erro(new Error('biblioteca da chamada não carregou'));
      doc.head.append(s);
    });
  }
  if (!janela.Vosk) throw new Error('biblioteca da chamada indisponível');
  const model = await janela.Vosk.createModel(modelo, -1);
  return { model };
}

/* escuta de verdade: microfone (assistente-audio) → Chamada. opc: { criaAudio, carrega, aoChamar, aoEstado } */
export function criaEscuta(opc) {
  const s = { chamada: null, audio: null, model: null, estado: 'parado', carregando: null };
  const estado = (e) => { s.estado = e; if (opc.aoEstado) opc.aoEstado(e); };

  async function preparaModelo() {
    if (s.chamada) return;
    if (!s.carregando) {
      s.carregando = (async () => {
        const { model } = await (opc.carrega || carregaVosk)();
        const g = gramaticas();
        const rapido = new model.KaldiRecognizer(TAXA, g.rapida);
        const estrito = new model.KaldiRecognizer(TAXA, g.estrita);
        estrito.setWords(true);
        s.model = model;
        s.chamada = new Chamada({ rapido, estrito, aoChamar: (m) => { if (opc.aoChamar) opc.aoChamar(m); } });
      })();
    }
    try { await s.carregando; } catch (e) { s.carregando = null; throw e; }
  }

  async function liga() {
    if (s.estado === 'ouvindo') return;
    estado('carregando');
    try {
      await preparaModelo();
      s.audio = opc.criaAudio({ aoQuadro: (buf) => { if (s.chamada && s.estado === 'ouvindo') s.chamada.alimenta(pcm16ParaFloat(new Int16Array(buf)), TAXA); }, aoNivel: opc.aoNivel });
      await s.audio.liga();
      estado('ouvindo');
    } catch (e) { pausa(); estado('erro'); throw e; }
  }

  /* solta o microfone (a conversa vai abrir o dela) e deixa o modelo carregado */
  function pausa() {
    if (s.audio) { try { s.audio.desliga(); } catch (_) { /* ja fechou */ } s.audio = null; }
    if (s.estado !== 'erro') estado('parado');
  }

  function desliga() {
    pausa();
    if (s.model && s.model.terminate) { try { s.model.terminate(); } catch (_) { /* ja parou */ } }
    s.model = s.chamada = s.carregando = null;
  }

  return { liga, pausa, desliga, get estado() { return s.estado; }, get chamada() { return s.chamada; } };
}
