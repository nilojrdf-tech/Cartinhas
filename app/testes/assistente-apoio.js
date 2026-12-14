'use strict';
/* Apoio dos testes do assistente: um Google de mentira, cliente HTTP/WebSocket e um servidor de teste.
   Nada sai da maquina e nada e cobrado. */

const http = require('node:http');
const assert = require('node:assert');
const { cria } = require('../servidor');
const ws = require('../lib/ws');
const custo = require('../lib/assistente-custo');
const ponto = require('../lib/ponto');
const { CENARIOS } = require('./ferias-cenarios');

const ADMIN = { matricula: '12345678', email: 'admin@exemplo.test' };
const SENHA = 'senha-do-admin-1';
const CHAVE = 'AQ.chave-falsa-de-teste-1234567890';
const HOJE = new Date('2026-12-13T15:00:00Z');
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

/* ---------- um Google de mentira ---------- */
function googleFalso(opcoes = {}) {
  const visto = { chaves: [], setups: [], textos: [], respostas: [], conexoes: 0 };
  const srv = http.createServer((q, r) => r.end('x'));
  const vivas = new Set();
  srv.on('upgrade', (req, socket, cab) => {
    visto.conexoes++;
    visto.chaves.push(req.headers['x-goog-api-key']);
    if (opcoes.recusa) { socket.end('HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\n\r\n'); return; }
    const c = ws.aceita(req, socket, cab, {});
    if (!c) return;
    vivas.add(c);
    c.on('fecha', () => vivas.delete(c));
    const manda = (o) => c.enviaTexto(JSON.stringify(o));
    const fala = (frase) => {
      manda({ serverContent: { outputTranscription: { text: frase } } });
      manda({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(4800).toString('base64') } }] } } });
      manda({ usageMetadata: { promptTokenCount: 300, responseTokenCount: 120, promptTokensDetails: [{ modality: 'AUDIO', tokenCount: 300 }], responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 120 }] } });
      manda({ serverContent: { turnComplete: true } });
    };
    c.on('texto', (t) => {
      const m = JSON.parse(t);
      if (m.setup) { visto.setups.push(m.setup); return manda({ setupComplete: {} }); }
      if (m.realtimeInput && m.realtimeInput.text != null) {
        const txt = m.realtimeInput.text; visto.textos.push(txt);
        if (/tocou em Buscar/.test(txt)) {
          const id = /proposta "([^"]+)"/.exec(txt)[1], v = +/versao (\d+)/.exec(txt)[1];
          return manda({ toolCall: { functionCalls: [{ id: 'c3', name: 'buscar_opcoes', args: { proposta: id, versao: v } }] } });
        }
        // modo Desenvolvimento
        if (/procure no c[oó]digo/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'd1', name: 'buscar_no_codigo', args: { termo: 'acompanhaTeclado', pasta: 'app/web' } }] } });
        if (/leia o env/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'd2', name: 'ler_trecho', args: { arquivo: '../.env', de: 1 } }] } });
        if (/rascunho/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'd3', name: 'rascunhar_pedido', args: { titulo: 'Teclado cobre o painel', aconteceu: 'O teclado cobriu a caixa. Me avise em fulano@exemplo.test', certeza: 'hipotese', achados: 'app/web/assistente.mjs:42 max-height', prompt: 'Claude, confira o painel com o teclado aberto.' } }] } });
        if (/julho/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'c1', name: 'propor_preferencias', args: { janela: { mes: 1, modo: 'comecar' }, vender: 'nao', periodos: '1', minimoGozo: null } }] } });
        if (/situa/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'c2', name: 'situacao_ferias', args: { campos: ['saldo'] } }] } });
        if (/html/i.test(txt)) return fala('<img src=x onerror=window.__xss=1> <b>negrito</b> & "aspas"');
        if (/tchau/i.test(txt)) return manda({ toolCall: { functionCalls: [{ id: 'c4', name: 'encerrar_conversa', args: {} }] } });
        if (/muitas/i.test(txt)) return manda({ toolCall: { functionCalls: [1, 2, 3, 4, 5].map((i) => ({ id: 'm' + i, name: 'situacao_ferias', args: { campos: ['saldo'] } })) } });
        return fala('Aqui eu só ajudo com a programação de férias.');
      }
      if (m.toolResponse) {
        const rs = m.toolResponse.functionResponses; visto.respostas.push(...rs);
        const r = rs[0].response; return fala(r.frase || 'ok');
      }
    });
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res({
    url: `ws://127.0.0.1:${srv.address().port}`, visto,
    fecha: () => new Promise((ok2) => { for (const c of vivas) c.fecha(1000); srv.close(ok2); setTimeout(ok2, 300); }),
  })));
}

/* ---------- cliente HTTP e WebSocket do teste ---------- */
function navegador(base) {
  const pote = new Map();
  const n = {
    cookie: () => [...pote].map(([k, v]) => `${k}=${v}`).join('; '),
    async vai(metodo, caminho, corpo) {
      const h = new Headers({ 'x-cartinhas': '1' });
      if (pote.size) h.set('cookie', n.cookie());
      let body;
      if (corpo !== undefined) { h.set('content-type', 'application/json'); body = JSON.stringify(corpo); }
      const res = await fetch(new URL(caminho, base), { method: metodo, headers: h, body });
      for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
        const [par] = sc.split(';'); const i = par.indexOf('=');
        const k = par.slice(0, i).trim(), v = par.slice(i + 1).trim();
        if (!v || /Max-Age=0/i.test(sc)) pote.delete(k); else pote.set(k, v);
      }
      const txt = await res.text(); let dado = null;
      try { dado = txt ? JSON.parse(txt) : null; } catch (_) { dado = { bruto: txt.slice(0, 200) }; }
      return { status: res.status, dado };
    },
    get: (c) => n.vai('GET', c),
    post: (c, b) => n.vai('POST', c, b === undefined ? {} : b),
    del: (c) => n.vai('DELETE', c),
  };
  return n;
}

function abreWs(base, nav, bilhete, origem) {
  return new Promise((resolve, reject) => {
    const alvo = base.replace('http', 'ws') + '/api/assistente/ao-vivo?b=' + encodeURIComponent(bilhete);
    const w = new WebSocket(alvo, { headers: { cookie: nav.cookie(), origin: origem || base } });
    const msgs = [], bins = []; let espera1 = null, fechou = null; w.binaryType = 'arraybuffer';
    w.addEventListener('message', (ev) => { if (typeof ev.data !== 'string') { bins.push(Buffer.from(ev.data)); return; } const m = JSON.parse(ev.data); msgs.push(m); if (espera1 && espera1.f(m)) { const e = espera1; espera1 = null; clearTimeout(e.t); e.ok(m); } });
    w.addEventListener('close', (ev) => { fechou = ev.code; if (espera1) { const e = espera1; espera1 = null; clearTimeout(e.t); e.no(new Error('fechou antes (' + ev.code + ')')); } });
    w.addEventListener('error', () => reject(new Error('recusado no upgrade')));
    w.addEventListener('open', () => resolve({
      w, msgs, bins, manda: (o) => w.send(JSON.stringify(o)), mandaBin: (b) => w.send(b),
      ate: (f, ms = 4000) => { const j = msgs.find(f); if (j) return Promise.resolve(j); return new Promise((ok2, no) => { const t = setTimeout(() => { espera1 = null; no(new Error('prazo; vi: ' + JSON.stringify(msgs.map((m) => m.tipo)))); }, ms); espera1 = { f, ok: ok2, no, t }; }); },
      fechou: () => fechou,
    }));
  });
}

async function sobe(extra = {}) {
  const google = await (extra.criaGoogle || googleFalso)(extra.google);
  const enviadas = [];
  const postal = { modo: 'teste', async envia(msg) { enviadas.push(msg); return { modo: 'teste', para: msg.para }; } };
  const app = cria({ arquivo: ':memory:', porta: 0, endereco: '', adminMatricula: ADMIN.matricula, adminEmail: ADMIN.email, postal,
    iaLigada: extra.ligada !== false, iaVozLigada: !!extra.voz, iaChave: CHAVE, iaEndereco: google.url, iaOrcamentoUsd: extra.orcamento || 5, agoraFerias: () => HOJE,
    pixChave: extra.pix || '', dolarReais: extra.dolar, iaInativoMs: extra.inativoMs,
    devLigado: !!extra.dev, devGithubToken: extra.githubToken || '', fetchGithub: extra.fetchGithub, devRaiz: extra.devRaiz, guardaErros: extra.guardaErros });
  const base = `http://127.0.0.1:${await app.escuta()}`;
  const p = navegador(base);
  await p.post('/api/recuperar', { matricula: ADMIN.matricula });
  const tok = /senha-nova#([A-Za-z0-9_-]+)/.exec(enviadas.filter((m) => m.para === ADMIN.email).pop().corpo)[1];
  assert.equal((await p.post('/api/senha-nova', { token: tok, senha: SENHA })).status, 200);
  const nav = navegador(base);
  assert.equal((await nav.post('/api/entrar', { matricula: ADMIN.matricula, senha: SENHA })).status, 200);
  const cid = app.db.prepare('SELECT id FROM contas ORDER BY id LIMIT 1').get().id;
  ponto.gravaDoc(app.db, { id: cid }, 'ferias', { rev: 0, valor: JSON.parse(JSON.stringify(CENARIOS.sem_ciclo_gravado.ferias)) });
  return { app, base, nav, google, cid, fecha: async () => { await app.fecha(); await google.fecha(); } };
}
const consente = (nav, voz = false) => nav.post('/api/assistente/consentimento', { versao: custo.VERSAO_AVISO, texto: true, voz });
async function conversa(c, origem, modo = 'texto') {
  const b = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
  const k = await abreWs(c.base, c.nav, b, origem);
  k.manda({ tipo: 'inicio', modo });
  await k.ate((m) => m.tipo === 'pronto' || m.tipo === 'fim');
  return k;
}


module.exports = { ADMIN, SENHA, CHAVE, HOJE, espera, googleFalso, navegador, abreWs, sobe, consente, conversa };
