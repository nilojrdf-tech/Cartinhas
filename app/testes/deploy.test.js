'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { cria } = require('../servidor');
const { hashToken } = require('../lib/contas');

(async () => {
  let n = 0;
  const verifica = (cond, mensagem) => { assert.ok(cond, mensagem); n++; };
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'cartinhas-deploy-'));
  const arquivo = path.join(pasta, 'status.json');
  let chamadas = 0;
  const app = cria({ arquivo: ':memory:', porta: 0, adminMatricula: '12345678', adminEmail: 'a@exemplo.test', deployLigado: true, deployArquivo: arquivo, deployIniciar: async () => { chamadas++; } });
  try {
    const agora = Date.now();
    app.db.prepare('UPDATE contas SET ativa=1 WHERE matricula=?').run('12345678');
    app.db.prepare('INSERT INTO contas (matricula,email,admin,ativa,criada_em) VALUES (?,?,0,1,?)').run('87654321', 'b@exemplo.test', agora);
    for (const [mat, token] of [['12345678', 'teste-admin'], ['87654321', 'teste-comum']]) {
      const c = app.db.prepare('SELECT id FROM contas WHERE matricula=?').get(mat);
      app.db.prepare('INSERT INTO sessoes (conta_id,tok_hash,criada_em,expira_em,vista_em) VALUES (?,?,?,?,?)').run(c.id, hashToken(token), agora, agora + 600000, agora);
    }
    const porta = await app.escuta();
    async function pede(metodo, token, cabecalho = true) {
      const headers = {};
      if (token) headers.cookie = `cs=${token}`;
      if (cabecalho) headers['x-cartinhas'] = '1';
      const r = await fetch(`http://127.0.0.1:${porta}/api/deploy`, { method: metodo, headers });
      return { status: r.status, dado: await r.json() };
    }
    verifica((await pede('GET')).status === 401, 'sem sessão');
    verifica((await pede('GET', 'teste-comum')).status === 403, 'consulta por usuário comum');
    verifica((await pede('POST', 'teste-comum')).status === 403, 'publicação por usuário comum');
    verifica((await pede('POST', 'teste-admin', false)).status === 400 && chamadas === 0, 'exige cabeçalho');
    verifica((await pede('GET', 'teste-admin')).dado.estado === 'aguardando', 'estado inicial');
    verifica((await pede('POST', 'teste-admin')).status === 202 && chamadas === 1, 'solicita serviço fixo');
    verifica((await pede('POST', 'teste-admin')).status === 409 && chamadas === 1, 'impede pedidos simultâneos');
    fs.writeFileSync(arquivo, JSON.stringify({ estado: 'concluido', inicio: Date.now(), fim: Date.now(), commit: 'a'.repeat(40) }));
    const pronto = await pede('GET', 'teste-admin');
    verifica(pronto.dado.estado === 'concluido' && pronto.dado.commit === 'a'.repeat(40), 'resultado após publicação');
    console.log(`Total: ${n} · passou ${n} · falhou 0`);
  } finally {
    await app.fecha();
    fs.rmSync(pasta, { recursive: true, force: true });
  }
})().catch((e) => { console.error(e); console.log('Total: 1 · passou 0 · falhou 1'); process.exitCode = 1; });
