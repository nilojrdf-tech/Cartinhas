'use strict';
/* Assistente de férias, texto com áudio mudo: consentimento, bilhete, WebSocket, ferramentas, limites,
   custo e fechamento. O Google é um servidor de mentira na porta local; nada sai da máquina e nada é cobrado.

   Rodar:  node testes/assistente.test.js */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const custo = require('../lib/assistente-custo');
const { ADMIN, SENHA, CHAVE, HOJE, espera, navegador, abreWs, sobe, consente, conversa } = require('./assistente-apoio');
let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

(async () => {
  console.log('Assistente de férias (texto, áudio mudo)');
  const c = await sobe();

  await caso('estado: ligado, sem consentimento; bilhete só depois de aceitar o aviso', async () => {
    const e = (await c.nav.get('/api/assistente')).dado;
    assert.equal(e.ligada, true); assert.equal(e.consentimento, null); assert.equal(e.versaoAviso, 1);
    assert.equal((await c.nav.post('/api/assistente/bilhete')).status, 403);
    assert.equal((await c.nav.post('/api/assistente/consentimento', { versao: 99, texto: true, voz: false })).status, 400);
    assert.equal((await c.nav.post('/api/assistente/consentimento', { versao: 1, texto: false, voz: false })).status, 400);
    assert.equal((await consente(c.nav)).status, 200);
    assert.equal((await c.nav.get('/api/assistente')).dado.consentimento.texto, true);
  });

  await caso('o WebSocket recusa: sem bilhete, bilhete reaproveitado, origem de fora e sem sessão', async () => {
    await assert.rejects(abreWs(c.base, c.nav, 'inventado'));
    const b = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
    await assert.rejects(abreWs(c.base, c.nav, b, 'http://site-de-fora.example'));
    await assert.rejects(abreWs(c.base, c.nav, b), 'bilhete já foi gasto');
    const sem = navegador(c.base);
    const b2 = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
    await assert.rejects(abreWs(c.base, sem, b2), 'sem cookie de sessão');
  });

  await caso('conversa: texto → ferramenta → "Entendi assim" → aceite pelo botão → opções', async () => {
    const k = await conversa(c);
    assert.equal(k.msgs.find((m) => m.tipo === 'pronto').limites.turnos, 20);
    k.manda({ tipo: 'texto', texto: 'Quero tirar em julho, de uma vez só, sem vender.' });
    const en = await k.ate((m) => m.tipo === 'entendi');
    assert.deepEqual(en.proposta.duvidas, []); assert.ok(en.proposta.entendi.length >= 3);
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'parado');
    const leg = k.msgs.filter((m) => m.tipo === 'legenda');
    assert.equal(leg[0].quem, 'voce'); assert.match(leg[1].texto, /Entendi assim/);
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'), 'buscou sem o aceite');
    k.manda({ tipo: 'aceite', proposta: en.proposta.id, versao: en.proposta.versao });
    const op = await k.ate((m) => m.tipo === 'opcoes');
    assert.ok(op.lista.length >= 1 && /2027/.test(op.lista[0].periodos[0].inicio));
    await k.ate((m) => m.tipo === 'legenda' && /melhor opção/.test(m.texto));
    k.manda({ tipo: 'fim' });
    await k.ate((m) => m.tipo === 'fim');
  });

  await caso('o que foi ao Google: modelo, voz, ferramentas sem busca na web, nenhum dado da conta, chave só no cabeçalho', async () => {
    const st = c.google.visto.setups[0];
    assert.equal(st.model, 'models/gemini-3.8-live');
    assert.equal(st.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName, 'Charon');
    const nomes = st.tools[0].functionDeclarations.map((f) => f.name).sort();
    assert.deepEqual(nomes, ['buscar_opcoes', 'encerrar_conversa', 'propor_preferencias', 'situacao_ferias', 'validar_periodo']);
    assert.ok(!JSON.stringify(st).includes('google_search') && !/gravar|salvar/i.test(JSON.stringify(st.tools)));
    assert.ok(c.google.visto.chaves.every((x) => x === CHAVE));
    const tudo = JSON.stringify([c.google.visto.setups, c.google.visto.textos, c.google.visto.respostas]);
    assert.ok(!tudo.includes(CHAVE) && !tudo.includes(ADMIN.matricula) && !tudo.includes(ADMIN.email), 'dado da conta chegou ao Google');
    assert.ok(c.google.visto.respostas.every((r) => !('contrato' in r.response) && !('requisicao' in r.response)), 'o envelope foi ao modelo');
  });

  await caso('o consumo informado entra na conta e a reserva fecha uma vez só', async () => {
    const r = c.app.db.prepare('SELECT * FROM assistente_reservas').all();
    assert.equal(r.length, 1); assert.ok(r[0].fechado_micro_usd > 0 && r[0].fechado_micro_usd < r[0].reservado_micro_usd, JSON.stringify(r[0]));
    const esperado = Math.round((300 * 3 + 120 * 12) / 1e6 * 1e6 * 3);   // 3 turnos (texto, aceite, ...)
    const turnos = c.app.db.prepare('SELECT turnos FROM assistente_uso').get().turnos;
    assert.equal(turnos, 1, 'só a mensagem da pessoa conta como turno');
    return `${r[0].fechado_micro_usd} micro-US$`;
  });

  await caso('limites da conversa: texto longo, espera, chamadas por turno e despedida', async () => {
    const k = await conversa(c);
    k.manda({ tipo: 'texto', texto: 'x'.repeat(4001) });
    assert.equal((await k.ate((m) => m.tipo === 'aviso')).codigo, 'TEXTO_LONGO');
    k.manda({ tipo: 'texto', texto: 'muitas consultas' });
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'parado');
    const lim = c.google.visto.respostas.filter((r) => /^m\d/.test(r.id));
    assert.equal(lim.length, 5); assert.equal(lim.filter((r) => r.response.erro === 'LIMITE_CHAMADAS').length, 1, 'a 5ª chamada devia ser barrada');
    k.manda({ tipo: 'texto', texto: 'tchau' });
    const f = await k.ate((m) => m.tipo === 'fim');
    assert.equal(f.motivo, 'despedida');
  });

  await caso('uma conversa por conta, e não há limite de mensagens por dia', async () => {
    const k1 = await conversa(c);
    const k2 = await conversa(c);
    assert.equal(k2.msgs.find((m) => m.tipo === 'aviso').codigo, 'SESSAO_ABERTA');
    for (let i = 0; i < 18; i++) {      // o antigo limite era 15 por dia
      const antes = k1.msgs.filter((m) => m.tipo === 'estado' && m.estado === 'parado').length;
      k1.manda({ tipo: 'texto', texto: 'bom dia ' + i });
      const f = await k1.ate((m) => (m.tipo === 'estado' && m.estado === 'parado' && k1.msgs.filter((x) => x.tipo === 'estado' && x.estado === 'parado').length > antes) || m.tipo === 'aviso');
      if (f.tipo === 'aviso') throw new Error('parou na mensagem ' + (i + 1) + ': ' + f.codigo);
    }
    k1.manda({ tipo: 'fim' });
    await k1.ate((m) => m.tipo === 'fim');
    for (let i = 0; i < 40 && c.app.assistente.sessoesAbertas() > 0; i++) await espera(50);
    return '18 mensagens sem aviso';
  });

  await caso('revogar o consentimento fecha a conversa aberta e impede nova', async () => {
    await c.app.db.prepare('DELETE FROM assistente_uso').run();
    const k = await conversa(c);
    assert.equal((await c.nav.del('/api/assistente/consentimento')).status, 200);
    assert.equal((await k.ate((m) => m.tipo === 'fim')).motivo, 'revogou');
    assert.equal((await c.nav.post('/api/assistente/bilhete')).status, 403);
    await consente(c.nav);
  });

  await caso('sair da conta fecha a conversa', async () => {
    const k = await conversa(c);
    assert.equal((await c.nav.post('/api/sair')).status, 200);
    assert.equal((await k.ate((m) => m.tipo === 'fim')).motivo, 'saiu');
    assert.equal((await c.nav.post('/api/entrar', { matricula: ADMIN.matricula, senha: SENHA })).status, 200);
  });

  await caso('nada sobra aberto: reservas fechadas, sem sessão pendurada', async () => {
    await espera(150);
    assert.equal(c.app.assistente.sessoesAbertas(), 0);
    const abertas = c.app.db.prepare('SELECT COUNT(*) n FROM assistente_reservas WHERE fechado_micro_usd IS NULL').get().n;
    assert.equal(abertas, 0);
  });
  await c.fecha();

  await caso('orçamento: com o mês quase gasto a conversa é recusada, sem abrir o Google', async () => {
    const d = await sobe({ orcamento: 0.3 });   // 80% de 0,30 = 0,24 < reserva de 0,30
    await consente(d.nav);
    const k = await conversa(d);
    assert.equal(k.msgs.find((m) => m.tipo === 'aviso').codigo, 'ORCAMENTO');
    assert.equal(d.google.visto.conexoes, 0, 'abriu o Google mesmo sem orçamento');
    await d.fecha();
  });

  await caso('Google fora do ar: aviso claro e nada é cobrado', async () => {
    const d = await sobe({ google: { recusa: true } });
    await consente(d.nav);
    const k = await conversa(d);
    assert.equal(k.msgs.find((m) => m.tipo === 'aviso').codigo, 'GOOGLE_INDISPONIVEL');
    const r = d.app.db.prepare('SELECT * FROM assistente_reservas').get();
    assert.equal(r.fechado_micro_usd, 0);
    await d.fecha();
  });

  await caso('queda no meio da conversa: o navegador some e a reserva fecha pelo que foi usado', async () => {
    const d = await sobe();
    await consente(d.nav);
    const k = await conversa(d);
    k.manda({ tipo: 'texto', texto: 'qual a minha situação?' });
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'parado');
    k.w.close();
    await espera(300);
    const r = d.app.db.prepare('SELECT * FROM assistente_reservas').get();
    assert.ok(r.fechado_micro_usd > 0 && r.fechado_micro_usd < r.reservado_micro_usd);
    assert.equal(d.app.assistente.sessoesAbertas(), 0);
    await d.fecha();
  });

  await caso('desligado: sem bilhete e sem WebSocket', async () => {
    const d = await sobe({ ligada: false });
    await consente(d.nav);
    assert.equal((await d.nav.get('/api/assistente')).dado.ligada, false);
    assert.equal((await d.nav.post('/api/assistente/bilhete')).status, 404);
    await assert.rejects(abreWs(d.base, d.nav, 'x'));
    await d.fecha();
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-assistente.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
