'use strict';
/* Serviço de férias (contrato ferias/1): rotas, envelope, proposta e aceite, isolamento entre contas,
   prazo do worker e fila. Servidor de verdade, banco em memória, worker de verdade.

   Rodar:  node testes/ferias-servico.test.js */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');
const { cria } = require('../servidor');
const banco = require('../lib/banco');
const contas = require('../lib/contas');
const ponto = require('../lib/ponto');
const { criaServico } = require('../lib/ferias-servico');
const { CENARIOS } = require('./ferias-cenarios');

const ADMIN = { matricula: '12345678', email: 'admin@exemplo.test' };
const SENHA = 'senha-do-admin-1';
let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

function navegador(base) {
  const pote = new Map();
  const n = {
    async vai(metodo, caminho, corpo, semCab) {
      const h = new Headers(semCab ? {} : { 'x-cartinhas': '1' });
      if (pote.size) h.set('cookie', [...pote].map(([k, v]) => `${k}=${v}`).join('; '));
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
    post: (c, b, s) => n.vai('POST', c, b === undefined ? {} : b, s),
  };
  return n;
}

async function sobe() {
  const enviadas = [];
  const postal = { modo: 'teste', async envia(msg) { enviadas.push(msg); return { modo: 'teste', para: msg.para }; } };
  const app = cria({ arquivo: ':memory:', porta: 0, endereco: '', adminMatricula: ADMIN.matricula, adminEmail: ADMIN.email, postal });
  const base = `http://127.0.0.1:${await app.escuta()}`;
  const p = navegador(base);
  await p.post('/api/recuperar', { matricula: ADMIN.matricula });
  const tok = /senha-nova#([A-Za-z0-9_-]+)/.exec(enviadas.filter((m) => m.para === ADMIN.email).pop().corpo)[1];
  assert.equal((await p.post('/api/senha-nova', { token: tok, senha: SENHA })).status, 200);
  const n = navegador(base);
  assert.equal((await n.post('/api/entrar', { matricula: ADMIN.matricula, senha: SENHA })).status, 200);
  return { app, base, n };
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const F = '/api/ferias/v1/';
const PLANO = clone(CENARIOS.sem_ciclo_gravado.ferias);
const contaId = (db) => db.prepare('SELECT id FROM contas ORDER BY id LIMIT 1').get().id;
const HOJE_FIXO = new Date('2026-12-13T15:00:00Z');

(async () => {
  console.log('Serviço de férias');
  const { app, n, base } = await sobe();
  /* o serviço do teste usa a data fixa dos cenários; o do servidor usa a data de hoje, por isso o plano é montado em torno dela */
  const fixo = criaServico({ db: app.db, agora: () => HOJE_FIXO });

  await caso('as rotas exigem sessão e o cabeçalho próprio', async () => {
    const sem = navegador(base);
    assert.equal((await sem.post(F + 'situacao', {})).status, 401);
    assert.equal((await n.post(F + 'situacao', {}, true)).status, 400);
  });
  await caso('sem plano de férias: SEM_PLANO, com o envelope', async () => {
    const r = (await n.post(F + 'situacao', { campos: ['saldo'] })).dado;
    assert.equal(r.erro, 'SEM_PLANO');
    assert.equal(r.contrato, 'ferias/1'); assert.ok(r.motor && r.regras && r.requisicao && r.referencia.hoje);
  });

  const cid = contaId(app.db);
  ponto.gravaDoc(app.db, { id: cid }, 'ferias', { rev: 0, valor: PLANO });
  const doc0 = ponto.doc(app.db, cid, 'ferias');

  await caso('campos desconhecidos e o que o assistente nunca manda são recusados', async () => {
    for (const corpo of [{ matricula: '1' }, { confirmado: true }, { campos: ['saldo'], extra: 1 }, { conta: 5 }]) {
      const r = await n.post(F + 'situacao', corpo);
      assert.equal(r.status, 400, JSON.stringify(corpo)); assert.equal(r.dado.erro || r.dado.codigo, 'campo_desconhecido');
    }
    assert.equal((await n.post(F + 'situacao', { campos: ['salario'] })).dado.erro, 'campo_desconhecido');
    assert.equal((await n.post(F + 'situacao', { campos: ['x'.repeat(3000)] })).status, 400);
  });

  await caso('situação: o saldo e o ciclo vêm do plano da conta', async () => {
    const r = (await n.post(F + 'situacao', { campos: ['saldo', 'ciclo', 'admissao', 'lotacao'] })).dado;
    assert.ok(r.saldo && r.saldo.direito >= 0 && r.ciclo.chave, JSON.stringify(r).slice(0, 300));
    assert.equal(r.admissao, PLANO.admissao); assert.ok(typeof r.frase === 'string' && r.frase.length > 10);
    assert.ok(!('periodos' in r) && !('venda' in r), 'devolveu campo que não foi pedido');
  });

  await caso('situação pela data fixa dos cenários: bate com o motor', async () => {
    const r = await fixo.executa({ id: cid }, 'situacao', { campos: ['saldo', 'ciclo', 'prazos', 'venda', 'fracionamento'] });
    assert.equal(r.saldo.livre, 30); assert.equal(r.ciclo.concessivo.ate, '2027-03-01');
    assert.equal(r.prazos.diasAteOLimite, 78); assert.equal(r.venda.podeVender, false);
    assert.equal(r.fracionamento.umPeriodoDePeloMenos, 14);
    assert.equal(r.referencia.hoje, '2026-12-13');
  });

  await caso('proposta → sem aceite não busca → aceite → busca; mudar um campo apaga o aceite', async () => {
    const p1 = await fixo.executa({ id: cid }, 'propor', { janela: { mes: 1, modo: 'comecar' }, vender: 'nao', periodos: 1 });
    assert.deepEqual(p1.duvidas, []); assert.equal(p1.versao, 1);
    let b = await fixo.executa({ id: cid }, 'buscar', { proposta: p1.id, versao: 1 });
    assert.equal(b.erro, 'SEM_ACEITE');
    assert.equal((await fixo.executa({ id: cid }, 'aceitar', { proposta: p1.id, versao: 1 })).aceito, true);
    b = await fixo.executa({ id: cid }, 'buscar', { proposta: p1.id, versao: 1 });
    assert.ok(b.opcoes.length >= 1 && b.opcoes[0].id === 'op1', JSON.stringify(b).slice(0, 300));
    assert.ok(/2027/.test(b.opcoes[0].periodos[0].inicio));
    const p2 = await fixo.executa({ id: cid }, 'propor', { proposta: p1.id, vender: 'tanto_faz' });
    assert.equal(p2.id, p1.id); assert.equal(p2.versao, 2);
    assert.equal((await fixo.executa({ id: cid }, 'buscar', { proposta: p1.id, versao: 2 })).erro, 'SEM_ACEITE');
    assert.equal((await fixo.executa({ id: cid }, 'buscar', { proposta: p1.id, versao: 1 })).erro, 'SEM_ACEITE', 'versão antiga ainda aceita');
  });

  await caso('dúvida pendente impede o aceite; a pergunta é a fixa do contrato', async () => {
    const p = await fixo.executa({ id: cid }, 'propor', { vender: 5 });
    assert.deepEqual(p.duvidas, ['VENDA_PARCIAL']); assert.match(p.frase, /Só dá para vender 10 dias ou nenhum/);
    assert.equal((await fixo.executa({ id: cid }, 'aceitar', { proposta: p.id, versao: 1 })).erro, 'SEM_ACEITE');
    const j = await fixo.executa({ id: cid }, 'propor', { janela: { mes: 7 } });
    assert.deepEqual(j.duvidas, ['JANELA_FORA_DO_PRAZO']);
    const s = await fixo.executa({ id: cid }, 'propor', {});
    assert.deepEqual(s.duvidas, ['SEM_PREFERENCIA']);
  });

  await caso('a proposta vale 15 minutos', async () => {
    let t = HOJE_FIXO.getTime();
    const sv = criaServico({ db: app.db, agora: () => new Date(t) });
    const p = await sv.executa({ id: cid }, 'propor', { vender: 'nao', periodos: 1 });
    await sv.executa({ id: cid }, 'aceitar', { proposta: p.id, versao: 1 });
    t += 14 * 60 * 1000;
    assert.ok((await sv.executa({ id: cid }, 'buscar', { proposta: p.id, versao: 1 })).opcoes);
    t += 2 * 60 * 1000;
    assert.equal((await sv.executa({ id: cid }, 'buscar', { proposta: p.id, versao: 1 })).erro, 'SEM_ACEITE');
    await sv.fecha();
  });

  await caso('uma proposta de uma conta não serve a outra', async () => {
    const outra = contas.criaAdmin(app.db, '87654321', 'outra@exemplo.test');
    const p = await fixo.executa({ id: cid }, 'propor', { vender: 'nao', periodos: 1 });
    await fixo.executa({ id: cid }, 'aceitar', { proposta: p.id, versao: 1 });
    ponto.gravaDoc(app.db, { id: outra.id }, 'ferias', { rev: 0, valor: clone(PLANO) });
    assert.equal((await fixo.executa({ id: outra.id }, 'buscar', { proposta: p.id, versao: 1 })).erro, 'SEM_ACEITE');
    assert.equal((await fixo.executa({ id: outra.id }, 'aceitar', { proposta: p.id, versao: 1 })).erro, 'SEM_ACEITE');
  });

  await caso('validar: início vedado traz o motivo e a alternativa; data ruim é DATA_INVALIDA', async () => {
    const a = await fixo.executa({ id: cid }, 'validar', { inicio: '2027-01-04', dias: 20 });
    assert.equal(a.vale, true);
    const b = await fixo.executa({ id: cid }, 'validar', { inicio: '2027-01-02', dias: 20 });
    assert.deepEqual(b.motivos, ['INICIO_ANTES_DE_FERIADO']); assert.equal(b.alternativa.inicio, '2027-01-04');
    const c = await fixo.executa({ id: cid }, 'validar', { inicio: '2027-02-20', dias: 20 });
    assert.ok(c.motivos.includes('FORA_DO_CONCESSIVO'));
    const d = await fixo.executa({ id: cid }, 'validar', { inicio: '2027-01-04', dias: 40 });
    assert.ok(d.motivos.includes('SALDO_INSUFICIENTE') || d.erro);
    const e = await fixo.executa({ id: cid }, 'validar', { inicio: 'xx', dias: 10 });
    assert.deepEqual(e.motivos, ['DATA_INVALIDA']);
    const f = await fixo.executa({ id: cid }, 'validar', { inicio: '2026-12-01', dias: 10 });
    assert.ok(f.motivos.includes('DATA_PASSADA'));
  });

  await caso('faltas do ponto entram na conta: 8 faltas no aquisitivo dão 24 dias de direito', async () => {
    const meses = CENARIOS.direito_24_por_faltas.months;
    for (const ym of Object.keys(meses)) ponto.grava(app.db, { id: cid, matricula: ADMIN.matricula }, { ym, dias: meses[ym].days.map((x) => ({ ...x })) });
    const r = await fixo.executa({ id: cid }, 'situacao', { campos: ['saldo'] });
    assert.equal(r.saldo.direito, 24, JSON.stringify(r.saldo));
  });

  await caso('nada do que o serviço faz grava no plano de férias', async () => {
    const d = ponto.doc(app.db, cid, 'ferias');
    assert.equal(d.rev, doc0.rev); assert.equal(JSON.stringify(d.valor), JSON.stringify(doc0.valor));
  });

  await caso('o motor que passa do prazo é encerrado, devolve TEMPO_ESGOTADO e o próximo pedido funciona', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartinhas-trab-'));
    const lento = path.join(dir, 'lento.mjs');
    fs.writeFileSync(lento, "import { parentPort } from 'node:worker_threads';\nparentPort.on('message', ({ id, op }) => { if (op === 'situacao') { const t = Date.now(); while (Date.now() - t < 5000); } parentPort.postMessage({ id, res: { ok: op } }); });\n");
    const sv = criaServico({ db: app.db, agora: () => HOJE_FIXO, prazoMs: 300, arquivoTrabalhador: lento });
    const t0 = Date.now();
    await assert.rejects(sv.executa({ id: cid }, 'situacao', {}), (e) => e.codigo === 'TEMPO_ESGOTADO' && e.http === 503);
    assert.ok(Date.now() - t0 < 2000, 'demorou demais para desistir');
    const r = await sv.executa({ id: cid }, 'validar', { inicio: '2027-01-04', dias: 10 });
    assert.equal(r.ok, 'validar');
    await sv.fecha();
    return 'desistiu em ' + (Date.now() - t0) + ' ms';
  });

  await caso('fila cheia: recusa em vez de acumular', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cartinhas-trab-'));
    const lento = path.join(dir, 'lento.mjs');
    fs.writeFileSync(lento, "import { parentPort } from 'node:worker_threads';\nparentPort.on('message', ({ id }) => setTimeout(() => parentPort.postMessage({ id, res: {} }), 150));\n");
    const sv = criaServico({ db: app.db, agora: () => HOJE_FIXO, maxFila: 2, arquivoTrabalhador: lento });
    const rs = await Promise.allSettled([1, 2, 3, 4, 5].map(() => sv.executa({ id: cid }, 'validar', { inicio: '2027-01-04', dias: 10 })));
    const recusados = rs.filter((x) => x.status === 'rejected' && x.reason.codigo === 'ocupado').length;
    assert.ok(recusados >= 1, 'ninguém foi recusado'); assert.ok(rs.some((x) => x.status === 'fulfilled'));
    await sv.fecha();
    return recusados + ' recusados de 5';
  });

  await fixo.fecha();
  await app.fecha();
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-ferias-servico.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
