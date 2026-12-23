'use strict';
/* Cartinhas completo no servidor: a página do computador (com Ponto e Férias) gravando na conta,
   no mesmo banco do celular.

   Sobe um servidor de verdade numa porta livre, com banco em memória, e abre web/computador.html
   num navegador simulado (jsdom) cujo fetch fala com esse servidor, com biscoito de sessão. Do
   outro lado, um "celular" conversa com a mesma API. Os dados são inventados aqui: nada de dado real.

   Rodar:  node testes/computador.test.js
*/

const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cria } = require('../servidor');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));

const ADMIN = { matricula: '12345678', email: 'admin@exemplo.test' };
const SENHA = 'senha-do-admin-1';
const HOJE = '2026-11-25';
const PAGINA = path.join(__dirname, '..', 'web', 'computador.html');

/* ---------- harness ---------- */

const R = [];
let id = 0;
let fila = Promise.resolve();
function caso(grupo, nome, fn) {
  const meu = ++id;
  fila = fila.then(async () => {
    let r;
    try { r = (await fn()) || { ok: true, obs: '' }; }
    catch (e) { r = { ok: false, obs: 'ERRO: ' + (e && e.message) }; }
    R.push({ id: meu, grupo, nome, ...r });
  });
}

const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));
async function ate(cond, ms = 6000, oque = 'a condição') {
  const fim = Date.now() + ms;
  for (;;) {
    let v;
    try { v = await cond(); } catch (_) { v = false; }
    if (v) return v;
    if (Date.now() > fim) throw new Error('esperei e não aconteceu: ' + oque);
    await espera(25);
  }
}

/* fetch com pote de biscoitos, como um navegador; "fora" simula a falta de sinal */
function navegador(base) {
  const pote = new Map();
  const n = {
    fora: false,
    async fetch(url, op = {}) {
      if (n.fora) throw new TypeError('Failed to fetch');
      const h = new Headers(op.headers || {});
      if (pote.size) h.set('cookie', [...pote].map(([k, v]) => `${k}=${v}`).join('; '));
      const res = await fetch(new URL(url, base), { method: op.method || 'GET', headers: h, body: op.body });
      for (const sc of res.headers.getSetCookie ? res.headers.getSetCookie() : []) {
        const [par] = sc.split(';');
        const i = par.indexOf('=');
        const k = par.slice(0, i).trim();
        const v = par.slice(i + 1).trim();
        if (!v || /Max-Age=0/i.test(sc)) pote.delete(k); else pote.set(k, v);
      }
      return res;
    },
    async vai(metodo, caminho, corpo) {
      const op = { method: metodo, headers: { 'x-cartinhas': '1' } };
      if (corpo !== undefined) { op.headers['content-type'] = 'application/json'; op.body = JSON.stringify(corpo); }
      const res = await n.fetch(caminho, op);
      const txt = await res.text();
      let dado = null;
      try { dado = txt ? JSON.parse(txt) : null; } catch (_) { dado = { bruto: txt.slice(0, 200) }; }
      return { status: res.status, dado };
    },
    get: (c) => n.vai('GET', c),
    post: (c, b) => n.vai('POST', c, b === undefined ? {} : b),
  };
  return n;
}

async function sobe() {
  const enviadas = [];
  const postal = { modo: 'teste', async envia(msg) { enviadas.push(msg); return { modo: 'teste', para: msg.para }; } };
  const app = cria({ arquivo: ':memory:', porta: 0, endereco: '', adminMatricula: ADMIN.matricula, adminEmail: ADMIN.email, postal });
  const porta = await app.escuta();
  const base = `http://127.0.0.1:${porta}`;
  /* senha do administrador pelo caminho de recuperação, como seria de verdade */
  const p = navegador(base);
  await p.post('/api/recuperar', { matricula: ADMIN.matricula });
  const msg = enviadas.filter((m) => m.para === ADMIN.email).pop();
  const tok = /senha-nova#([A-Za-z0-9_-]+)/.exec(msg.corpo)[1];
  const r = await p.post('/api/senha-nova', { token: tok, senha: SENHA });
  assert.equal(r.status, 200, 'não consegui definir a senha do administrador');
  return { app, base, fecha: () => app.fecha() };
}

async function celular(c) {
  const n = navegador(c.base);
  const e = await n.post('/api/entrar', { matricula: ADMIN.matricula, senha: SENHA });
  assert.equal(e.status, 200, 'o celular não entrou');
  return n;
}

const DECL = /(?:const|let) todayISO=iso\(new Date\(\)\);(?:\/\*[^*]*\*\/)?/;
const HTML = (() => {
  const t = fs.readFileSync(PAGINA, 'utf8').replace(/<script src=[^>]+><\/script>/g, '');
  if (!DECL.test(t)) throw new Error('não achei a declaração de todayISO');
  return t.replace(DECL, `let todayISO='${HOJE}';`);
})();
const JANELAS = [];

/* a página do computador, aberta em /computador do servidor */
function abrePC(c, nav) {
  nav = nav || navegador(c.base);
  const erros = [];
  const observadores = [];
  const dom = new JSDOM(HTML, {
    runScripts: 'dangerously', url: c.base + '/computador', pretendToBeVisual: true,
    beforeParse(w) {
      w.fetch = (u, op) => nav.fetch(u, op);
      w.scrollTo = () => {};
      w.confirm = () => true;
      w.addEventListener('error', (e) => erros.push(e.message));
      w.MutationObserver = class extends w.MutationObserver { constructor(cb) { super(cb); observadores.push(this); } };
      const dlg = w.HTMLDialogElement.prototype;
      if (!dlg.showModal) dlg.showModal = function () { this.open = true; };
      if (!dlg.close) dlg.close = function () { this.open = false; };
    },
  });
  const w = dom.window;
  JANELAS.push(() => { observadores.forEach((o) => o.disconnect()); w.close(); });
  const d = w.document;
  const pc = {
    w, d, nav, erros,
    t: () => w.cartinhasTeste,
    nuvem: () => (d.getElementById('nuvem') || { textContent: '' }).textContent.replace(/\s+/g, ' ').trim(),
    async entra() {
      await ate(() => d.getElementById('srvForm'), 6000, 'a tela de entrada');
      d.getElementById('srvMat').value = ADMIN.matricula;
      d.getElementById('srvSenha').value = SENHA;
      d.getElementById('srvForm').dispatchEvent(new w.Event('submit', { cancelable: true }));
      await ate(() => d.getElementById('srvConta'), 6000, 'a barra da conta');
    },
    dia(data) { const m = w.cartinhasTeste.estado().months[data.slice(0, 7)]; return m && m.days.find((x) => x.d === data); },
    /* edita um campo da linha do dia, como a pessoa faz (o mês aberto é o de HOJE) */
    edita(ddmm, campo, val) {
      const tr = [...d.querySelectorAll('#tb tr')].find((x) => x.querySelector('td') && x.querySelector('td').textContent.startsWith(ddmm));
      if (!tr) throw new Error('não achei a linha de ' + ddmm);
      const i = tr.querySelector(`[data-f=${campo}]`);
      i.value = val; i.dispatchEvent(new w.Event('change', { bubbles: true }));
    },
    clica(id) { const b = d.getElementById(id); if (!b) throw new Error('não achei o botão ' + id); b.click(); },
  };
  return pc;
}

/* Um arquivo de dados como o do computador, inventado: outubro e novembro de 2026 completos. */
function arquivoDeTeste() {
  const months = {};
  for (const ym of ['2026-10', '2026-11']) {
    const days = [];
    const d = new Date(ym + '-01T12:00');
    const mes = d.getMonth();
    for (; d.getMonth() === mes; d.setDate(d.getDate() + 1)) {
      const s = d.toISOString().slice(0, 10);
      const w = d.getDay();
      const fds = w === 0 || w === 6;
      const passado = s < HOJE;
      const x = { d: s, tipo: fds ? 'folga' : 'util', marcas: !fds && passado ? '08:00 12:00 13:00 17:05' : '', srpMarcas: '', obs: '' };
      if (!passado) x.futuro = true;
      days.push(x);
    }
    months[ym] = { days, meta: { nome: 'PESSOA DE TESTE', periodo: ym } };
  }
  const o = months['2026-10'].days.find((x) => x.d === '2026-10-28');
  Object.assign(o, { tipo: 'feriado', fac: true, marcas: '', obs: 'ponto facultativo' });
  const t = months['2026-11'].days.find((x) => x.d === '2026-11-10');
  Object.assign(t, { marcas: '08:00 12:00 13:00 18:00', campos: ['08:00', '12:00', '13:00', '18:00'] });
  months['2026-11'].days.find((x) => x.d === '2026-11-12').abono = '2:00';
  const ferias = {
    rev: 3, alteradoEm: '2026-11-20T10:00:00.000Z', admissao: '2020-03-02', aquisitivoIni: null,
    config: { diasTrabalhados: [1, 2, 3, 4, 5], dsr: 0, leituraInicio: 'clt', estrategia: 'descanso', uf: '', feriadosLocais: [] },
    ciclos: { '2025-03-02': { direito: 30, direitoInformado: false, abono: 0, abonoInformado: false, concordaFracionar: false, historicoConfirmado: false,
      periodos: [{ id: 'p1', ini: '2026-07-06', fim: '2026-07-25', estado: 'planejado' }] } },
    aConfirmar: [], unidade: { sei: '', gestor: '' },
  };
  return { app: 'Cartinhas', versao: 2, salvoEm: '2026-11-24T20:00:00.000Z', cur: '2026-11', months, ferias };
}

/* conta com o arquivo de teste já trazido, e a página aberta e sincronizada */
async function comDados(c) {
  const pc = abrePC(c);
  await pc.entra();
  await ate(() => pc.d.getElementById('srvImp'), 6000, 'a oferta de trazer o arquivo');
  pc.t().srv.leImportacao(JSON.stringify(arquivoDeTeste()));
  pc.clica('srvImpSim');
  await ate(() => /^Pronto/.test(pc.nuvem()), 8000, 'a importação conferida');
  return pc;
}

/* ---------- servidor ---------- */

caso('Servidor', 'O dia guarda os campos que só o computador usa (fac, campos) e o celular não os apaga ao editar', async () => {
  const c = await sobe();
  try {
    const p = await celular(c);
    const dia = { d: '2026-11-10', rev: 0, marcas: '08:00 12:00', tipo: 'util', fac: true, campos: ['08:00', '', '12:00', ''] };
    const g = await p.post('/api/dias', { ym: '2026-11', dias: [dia] });
    assert.equal(g.status, 200, JSON.stringify(g.dado));
    const lido = (await p.get('/api/mes/2026-11')).dado.dias[0];
    const volta = lido.fac === true && JSON.stringify(lido.campos) === JSON.stringify(dia.campos);
    /* o celular manda o dia como veio, menos a data de gravação (paraEnvio em web/app.mjs) */
    const { salvoEm, ...x } = lido;
    await p.post('/api/dias', { ym: '2026-11', dias: [{ ...x, marcas: '08:00 12:00 13:00 17:00' }] });
    const depois = (await p.get('/api/mes/2026-11')).dado.dias[0];
    const fica = depois.fac === true && JSON.stringify(depois.campos) === JSON.stringify(dia.campos) && depois.marcas === '08:00 12:00 13:00 17:00';
    const fonte = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.mjs'), 'utf8');
    const passa = /const paraEnvio = \(\{ salvoEm, \.\.\.x \}\) => \(\{\s*\.\.\.x,/.test(fonte);
    return { ok: volta && fica && passa, obs: `volta igual: ${volta} · continua depois da edição do celular: ${fica} · o celular repassa os campos: ${passa}` };
  } finally { await c.fecha(); }
});

caso('Servidor', 'Campo de dia com nome estranho ou dados demais é recusado sem gravar nada', async () => {
  const c = await sobe();
  try {
    const p = await celular(c);
    const a = await p.post('/api/dias', { ym: '2026-11', dias: [{ d: '2026-11-03', rev: 0, 'a-b': 1 }] });
    const b = await p.post('/api/dias', { ym: '2026-11', dias: [{ d: '2026-11-04', rev: 0, nota: 'x'.repeat(5000) }] });
    const n = (await p.get('/api/mes/2026-11')).dado.dias.length;
    return { ok: a.status === 400 && b.status === 400 && n === 0, obs: `nome estranho: ${a.status} · grande demais: ${b.status} · dias gravados: ${n}` };
  } finally { await c.fecha(); }
});

caso('Férias no servidor', 'O plano de férias grava com revisão; revisão atrasada devolve o do servidor; outra conta não vê', async () => {
  const c = await sobe();
  try {
    const p = await celular(c);
    const z = await p.get('/api/doc/ferias');
    const a = await p.post('/api/doc/ferias', { rev: 0, valor: { admissao: '2020-03-02', rev: 1 } });
    const b = await p.post('/api/doc/ferias', { rev: 0, valor: { admissao: '2021-01-04' } });
    const d2 = await p.post('/api/doc/ferias', { rev: 1, valor: { admissao: '2020-03-02', rev: 2 } });
    const semSessao = await navegador(c.base).get('/api/doc/ferias');
    const semCab = await p.vai('POST', '/api/doc/ferias', undefined);
    const cru = await p.fetch('/api/doc/ferias', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ rev: 2, valor: {} }) });
    const outro = await p.get('/api/doc/outro');
    const lista = await p.post('/api/doc/ferias', { rev: 2, valor: [1, 2] });
    const ok = z.status === 200 && z.dado.rev === 0 && z.dado.valor === null &&
      a.status === 200 && a.dado.rev === 1 &&
      b.status === 409 && b.dado.dele.rev === 1 && b.dado.dele.valor.admissao === '2020-03-02' &&
      d2.status === 200 && d2.dado.rev === 2 &&
      semSessao.status === 401 && cru.status === 400 && outro.status === 404 && lista.status === 400;
    return { ok, obs: `vazio rev ${z.dado.rev} · grava rev ${a.dado.rev} · atrasada ${b.status} · segue rev ${d2.dado.rev} · sem sessão ${semSessao.status} · sem cabeçalho ${cru.status} · documento desconhecido ${outro.status} · lista ${lista.status} (${semCab.status})` };
  } finally { await c.fecha(); }
});

caso('Servidor', 'Banco criado antes desta versão ganha a coluna nova sem perder os dias', async () => {
  const { DatabaseSync } = require('node:sqlite');
  const banco = require('../lib/banco');
  const arq = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'cartinhas-banco-')), 'velho.sqlite');
  const velho = new DatabaseSync(arq);
  velho.exec(`CREATE TABLE dias (conta_id INTEGER NOT NULL, data TEXT NOT NULL, rev INTEGER NOT NULL DEFAULT 1,
    marcas TEXT NOT NULL DEFAULT '', srp_marcas TEXT NOT NULL DEFAULT '', tipo TEXT NOT NULL DEFAULT 'util',
    tipo_manual INTEGER NOT NULL DEFAULT 0, abono TEXT, obs TEXT NOT NULL DEFAULT '', carga INTEGER, srp TEXT,
    futuro INTEGER NOT NULL DEFAULT 0, salvo_em INTEGER NOT NULL, PRIMARY KEY (conta_id, data));
    INSERT INTO dias (conta_id, data, marcas, salvo_em) VALUES (1, '2026-10-05', '08:00 17:00', 1);`);
  velho.close();
  const db = banco.abre(arq);
  try {
    const cols = db.prepare('PRAGMA table_info(dias)').all().map((x) => x.name);
    const dia = require('../lib/ponto').umDia(db, 1, '2026-10-05');
    return { ok: cols.includes('extra') && dia && dia.marcas === '08:00 17:00', obs: `coluna extra: ${cols.includes('extra')} · dia antigo: ${dia && dia.marcas}` };
  } finally { db.close(); fs.rmSync(path.dirname(arq), { recursive: true, force: true }); }
});

caso('Página', 'O servidor entrega o Cartinhas completo em /computador, montado do index.html em dia', async () => {
  const c = await sobe();
  try {
    const r = await fetch(c.base + '/computador');
    const t = await r.text();
    const csp = r.headers.get('content-security-policy') || '';
    const { monta, ORIGEM } = require('../montar-computador.cjs');
    const emDia = monta(fs.readFileSync(ORIGEM, 'utf8')) === fs.readFileSync(PAGINA, 'utf8');
    const ok = r.status === 200 && /text\/html/.test(r.headers.get('content-type')) && /connect-src 'self'/.test(csp) &&
      t.includes('const NO_SERVIDOR=true;') && t.includes("const PDFJS='/vendor/';") && !t.includes('cdnjs') && emDia;
    return { ok, obs: `status ${r.status} · página no modo servidor: ${t.includes('const NO_SERVIDOR=true;')} · pdf.js do próprio servidor: ${t.includes("const PDFJS='/vendor/';")} · em dia com o index.html: ${emDia}` };
  } finally { await c.fecha(); }
});

/* ---------- página no navegador ---------- */

caso('Página', 'Sem sessão pede a entrada; depois mostra a conta e, com a conta vazia, oferece trazer o arquivo de dados', async () => {
  const c = await sobe();
  try {
    const pc = abrePC(c);
    await ate(() => pc.d.getElementById('srvForm'), 6000, 'a tela de entrada');
    await pc.entra();
    await ate(() => pc.d.getElementById('srvImp'), 6000, 'a oferta de trazer o arquivo');
    const conta = pc.d.getElementById('srvConta').textContent;
    return { ok: conta.includes(ADMIN.matricula) && !pc.d.getElementById('srvEntrar') && pc.erros.length === 0, obs: `${conta.trim()} · ${pc.nuvem().slice(0, 80)}… · erros: ${pc.erros.length}` };
  } finally { await c.fecha(); }
});

caso('Página', 'Trazer o arquivo: tudo vai para a conta, conferido dia a dia e no saldo, com o plano de férias e os campos do computador', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    const p = await celular(c);
    const nov = (await p.get('/api/mes/2026-11')).dado.dias;
    const out = (await p.get('/api/mes/2026-10')).dado.dias;
    const fer = (await p.get('/api/doc/ferias')).dado;
    const d10 = nov.find((x) => x.d === '2026-11-10');
    const fac = out.find((x) => x.d === '2026-10-28');
    const ab = nov.find((x) => x.d === '2026-11-12');
    const ok = d10 && JSON.stringify(d10.campos) === '["08:00","12:00","13:00","18:00"]' && fac && fac.fac === true && fac.tipo === 'feriado' &&
      ab && ab.abono === '2:00' && fer.rev === 1 && fer.valor.ciclos['2025-03-02'].periodos[0].id === 'p1' && pc.erros.length === 0;
    return { ok, obs: `${pc.nuvem()} · ${out.length + nov.length} dias no banco · férias rev ${fer.rev}` };
  } finally { await c.fecha(); }
});

caso('Página', 'O que muda no computador vai para o servidor, e o que muda no celular aparece no computador', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    pc.dia('2026-11-03').marcas = '07:00 11:00 12:00 16:00';
    await pc.t().srv.envia();
    const p = await celular(c);
    const nov = (await p.get('/api/mes/2026-11')).dado.dias;
    const la = nov.find((x) => x.d === '2026-11-03');
    const d4 = nov.find((x) => x.d === '2026-11-04');
    const { salvoEm, ...x } = d4;
    const g = await p.post('/api/dias', { ym: '2026-11', dias: [{ ...x, obs: 'consulta médica' }] });
    await pc.t().srv.sincroniza();
    const aqui = pc.dia('2026-11-04');
    const ok = la && la.marcas === '07:00 11:00 12:00 16:00' && g.status === 200 && aqui && aqui.obs === 'consulta médica' &&
      pc.dia('2026-11-03').marcas === '07:00 11:00 12:00 16:00' && !pc.t().srv.pendente();
    return { ok, obs: `no servidor: ${la && la.marcas} · no computador, o do celular: "${aqui && aqui.obs}" · pendente: ${pc.t().srv.pendente()}` };
  } finally { await c.fecha(); }
});

caso('Página', 'Mês que chegou do servidor só com alguns dias (importado em outro aparelho) aparece inteiro na tabela, sem precisar recarregar', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    const p = await celular(c);
    const dias = ['2026-12-01', '2026-12-02', '2026-12-03'].map((d) => ({ d, rev: 0, marcas: '08:00 12:00 13:00 17:00', srpMarcas: '08:00 12:00 13:00 17:00', tipo: 'util', obs: '' }));
    const g = await p.post('/api/dias', { ym: '2026-12', dias });
    await pc.t().srv.sincroniza();
    const naTabela = [...pc.d.querySelectorAll('#tb tr')].filter((tr) => tr.querySelector('td') && /^\s*\d{2}\/12/.test(tr.querySelector('td').textContent)).length;
    const noEstado = (pc.t().estado().months['2026-12'] || { days: [] }).days.length;
    const ok = g.status === 200 && pc.t().estado().cur === '2026-12' && naTabela === 31 && noEstado === 31 && !pc.t().srv.pendente();
    return { ok, obs: `mês na tela: ${pc.t().estado().cur} · linhas na tabela: ${naTabela} · dias no mês: ${noEstado} · pendente: ${pc.t().srv.pendente()}` };
  } finally { await c.fecha(); }
});

caso('Página', 'Instalar no computador: o botão só aparece quando o navegador oferece a instalação, e chama a instalação ao clicar', async () => {
  const c = await sobe();
  try {
    const pc = abrePC(c);
    await pc.entra();
    const b = () => pc.d.getElementById('srvInst');
    const antes = b() && b().hidden;
    const manifesto = !!pc.d.querySelector('link[rel=manifest][href="/manifest.webmanifest"]');
    let chamou = 0;
    const ev = new pc.w.Event('beforeinstallprompt', { cancelable: true });
    ev.prompt = async () => { chamou++; };
    pc.w.dispatchEvent(ev);
    const depois = b() && !b().hidden;
    b().click();
    await new Promise((r) => setTimeout(r, 20));
    const ok = antes && manifesto && depois && chamou === 1 && b().hidden && ev.defaultPrevented;
    return { ok, obs: `escondido antes: ${antes} · manifesto: ${manifesto} · aparece com a oferta: ${depois} · instalação chamada: ${chamou}` };
  } finally { await c.fecha(); }
});

caso('Página', 'Janela aberta durante uma publicação: ao conferir, avisa que há versão nova e oferece Atualizar; sem versão nova não avisa', async () => {
  const c = await sobe();
  try {
    const pc = abrePC(c);
    await pc.entra();
    const original = pc.w.fetch;
    let v = null;
    pc.w.fetch = async (u, op) => (v && String(u).includes('versao.json') ? { ok: true, json: async () => ({ versao: v }) } : original(u, op));
    await pc.w.cartinhasTeste.verNova();
    await pc.w.cartinhasTeste.verNova();
    const antes = !!pc.d.getElementById('srvNova');
    v = '2099.01.01.1';
    await pc.w.cartinhasTeste.verNova();
    await pc.w.cartinhasTeste.verNova();
    const n = pc.d.querySelectorAll('#srvNova').length;
    return { ok: !antes && n === 1 && !!pc.d.getElementById('srvNovaBt'), obs: `sem versão nova: ${antes ? 'avisou' : 'calado'} · com versão nova: ${n} aviso` };
  } finally { await c.fecha(); }
});

caso('Página', 'O mesmo dia mudado nos dois: fica o do servidor, o daqui fica guardado, e "usar só os meus" manda o daqui', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    const p = await celular(c);
    const d5 = (await p.get('/api/mes/2026-11')).dado.dias.find((x) => x.d === '2026-11-05');
    const { salvoEm, ...x } = d5;
    await p.post('/api/dias', { ym: '2026-11', dias: [{ ...x, marcas: '09:00 18:00' }] });
    pc.dia('2026-11-05').marcas = '06:00 15:00';
    await pc.t().srv.envia();
    const ficou = pc.dia('2026-11-05').marcas;
    const msg = pc.nuvem();
    pc.clica('btnMeu');
    await ate(async () => ((await p.get('/api/mes/2026-11')).dado.dias.find((y) => y.d === '2026-11-05') || {}).marcas === '06:00 15:00', 6000, 'o dia daqui no servidor');
    const ok = ficou === '09:00 18:00' && /alterado aqui e em outro aparelho/.test(msg) && pc.dia('2026-11-05').marcas === '06:00 15:00';
    return { ok, obs: `depois do conflito ficou "${ficou}" · aviso: ${msg.slice(0, 90)}… · depois de "usar só os meus": ${pc.dia('2026-11-05').marcas}` };
  } finally { await c.fecha(); }
});

caso('Página', 'Plano de férias: a mudança daqui sobe com revisão; mudado nos dois, fica o do servidor e o daqui guardado', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    const f = pc.t().fer.estado();
    f.unidade.gestor = 'Chefe A';
    await pc.t().srv.envia();
    const p = await celular(c);
    const um = (await p.get('/api/doc/ferias')).dado;
    await p.post('/api/doc/ferias', { rev: um.rev, valor: { ...um.valor, unidade: { sei: '', gestor: 'Chefe B' } } });
    pc.t().fer.estado().unidade.sei = '123';
    await pc.t().srv.envia();
    const fim = (await p.get('/api/doc/ferias')).dado;
    const aqui = pc.t().fer.estado();
    const ok = um.rev === 2 && um.valor.unidade.gestor === 'Chefe A' && fim.rev === 3 && aqui.unidade.gestor === 'Chefe B' &&
      aqui.unidade.sei === '' && /plano de férias foi alterado aqui e em outro aparelho/.test(pc.nuvem()) && !!pc.d.getElementById('btnMeu');
    return { ok, obs: `subiu rev ${um.rev} (${um.valor.unidade.gestor}) · no conflito ficou "${aqui.unidade.gestor}", rev ${fim.rev} · ${pc.nuvem().slice(0, 80)}…` };
  } finally { await c.fecha(); }
});

caso('Página', 'Sem conexão: avisa, guarda neste navegador e manda quando a conexão volta', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    pc.nav.fora = true;
    pc.edita('06/11', 'obs', 'sem sinal');
    await pc.t().srv.envia();
    const msg = pc.nuvem();
    const pend = pc.t().srv.pendente();
    const guardado = JSON.stringify(JSON.parse(pc.w.localStorage.getItem('cartinhas.v4')).months['2026-11'].days.find((x) => x.d === '2026-11-06'));
    pc.nav.fora = false;
    await pc.t().srv.envia();
    const p = await celular(c);
    const la = (await p.get('/api/mes/2026-11')).dado.dias.find((x) => x.d === '2026-11-06');
    const ok = /Sem conexão/.test(msg) && pend && /sem sinal/.test(guardado) && la && la.obs === 'sem sinal' && !pc.t().srv.pendente();
    return { ok, obs: `aviso: ${msg.slice(0, 60)}… · pendente: ${pend} · no servidor depois: "${la && la.obs}"` };
  } finally { await c.fecha(); }
});

caso('Página', 'Sessão encerrada: pede a entrada de novo e não perde o que mudou', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    await pc.nav.post('/api/sair');
    pc.dia('2026-11-09').obs = 'mudado sem sessão';
    await pc.t().srv.envia();
    await ate(() => pc.d.getElementById('srvForm'), 6000, 'a tela de entrada de novo');
    const aviso = pc.d.getElementById('srvAviso').textContent;
    pc.d.getElementById('srvConta').remove();
    await pc.entra();
    const p = await celular(c);
    await ate(async () => ((await p.get('/api/mes/2026-11')).dado.dias.find((x) => x.d === '2026-11-09') || {}).obs === 'mudado sem sessão', 6000, 'o dia no servidor depois de entrar');
    return { ok: /sessão terminou/.test(aviso), obs: `aviso: ${aviso.slice(0, 70)}… · o dia foi para o servidor depois de entrar` };
  } finally { await c.fecha(); }
});

caso('Página', 'Sair apaga deste navegador os dados da conta e encerra a sessão', async () => {
  const c = await sobe();
  try {
    const pc = await comDados(c);
    pc.clica('srvSair');
    await ate(() => !pc.w.localStorage.getItem('cartinhas.v4.servidor'), 6000, 'a limpeza');
    const eu = await pc.nav.get('/api/eu');
    const ok = !pc.w.localStorage.getItem('cartinhas.v4') && !pc.w.localStorage.getItem('cartinhas.v4.ferias') && eu.dado.entrou === false;
    return { ok, obs: `ponto apagado: ${!pc.w.localStorage.getItem('cartinhas.v4')} · férias apagadas: ${!pc.w.localStorage.getItem('cartinhas.v4.ferias')} · sessão: ${eu.dado.entrou}` };
  } finally { await c.fecha(); }
});

/* ---------- saída ---------- */

fila.then(() => {
  R.sort((a, b) => a.id - b.id);
  const fal = R.filter((r) => !r.ok);
  for (const r of R) console.log(`${r.ok ? 'PASSOU ' : 'FALHOU '} #${String(r.id).padStart(2, '0')} [${r.grupo}] ${r.nome} — ${r.obs}`);
  console.log(`\nTotal: ${R.length} · passou ${R.length - fal.length} · falhou ${fal.length}`);
  for (const f of JANELAS) { try { f(); } catch (_) {} }
  if (fal.length) process.exitCode = 1;
  setTimeout(() => process.exit(process.exitCode || 0), 50);
});
