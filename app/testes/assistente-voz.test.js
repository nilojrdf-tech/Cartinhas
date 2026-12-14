'use strict';
/* Assistente de férias por VOZ (fase 5), no servidor: modo voz e consentimento, áudio de ida e volta,
   legenda da fala da pessoa, interrupção, conferência dos números falados (com uma tentativa de correção)
   e o aceite da busca por voz. O Google é um servidor de mentira; nada sai da máquina e nada é cobrado.

   Rodar:  node testes/assistente-voz.test.js */

const http = require('node:http');
const assert = require('node:assert');
const ws = require('../lib/ws');
const custo = require('../lib/assistente-custo');
const { espera, sobe, consente, conversa } = require('./assistente-apoio');

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { const o = await fn(); ok++; console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

/* ---------- um Google de mentira que ouve e fala ---------- */
function googleVoz(hooks) {
  const visto = { audios: [], textos: [], respostas: [], setups: [], conexoes: 0 };
  const srv = http.createServer((q, r) => r.end('x'));
  const vivas = new Set(); let atual = null;
  const enviaA = (c, o) => { try { c.enviaTexto(JSON.stringify(o)); } catch (_) { /* fechou */ } };
  const api = {
    manda: (o) => atual && enviaA(atual, o),
    ouve: (t) => api.manda({ serverContent: { inputTranscription: { text: t } } }),
    fala(frase, { audio = 4800, fim = true } = {}) {
      api.manda({ serverContent: { outputTranscription: { text: frase } } });
      api.manda({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: Buffer.alloc(audio).toString('base64') } }] } } });
      api.manda({ usageMetadata: { promptTokensDetails: [{ modality: 'AUDIO', tokenCount: 300 }], responseTokensDetails: [{ modality: 'AUDIO', tokenCount: 120 }] } });
      if (fim) api.manda({ serverContent: { turnComplete: true } });
    },
    ferramenta: (id, name, args) => api.manda({ toolCall: { functionCalls: [{ id, name, args }] } }),
  };
  srv.on('upgrade', (req, socket, cab) => {
    visto.conexoes++;
    const c = ws.aceita(req, socket, cab, {});
    if (!c) return;
    vivas.add(c); atual = c; c.on('fecha', () => vivas.delete(c));
    c.on('texto', (t) => {
      const m = JSON.parse(t);
      if (m.setup) { visto.setups.push(m.setup); return enviaA(c, { setupComplete: {} }); }
      const ri = m.realtimeInput;
      if (ri && ri.audio) { visto.audios.push(ri.audio); return; }
      if (ri && ri.text != null) { visto.textos.push(ri.text); if (hooks && hooks.aoTexto) hooks.aoTexto(ri.text, api); return; }
      if (m.toolResponse) { visto.respostas.push(...m.toolResponse.functionResponses); if (hooks && hooks.aoToolResponse) hooks.aoToolResponse(m.toolResponse.functionResponses, api); }
    });
  });
  return new Promise((res) => srv.listen(0, '127.0.0.1', () => res({
    url: `ws://127.0.0.1:${srv.address().port}`, visto, api,
    fecha: () => new Promise((ok2) => { for (const c of vivas) c.fecha(1000); srv.close(ok2); setTimeout(ok2, 300); }),
  })));
}

/* troca os números da frase do motor: "20 dias de férias e 23 dias fora" vira "23 ... e 20 ..." */
const troca = (f) => f.replace(/(\d+) dias de férias e (\d+) dias fora/, '$2 dias de férias e $1 dias fora');
const pcm = (n) => Buffer.alloc(n);

(async () => {
  console.log('Assistente de férias por voz (servidor)');
  let modoNarra = 'certa';        // certa | trocada (só a primeira) | sempre_errada
  const hooks = {
    aoTexto(t, api) {
      if (/Corrija em voz alta/.test(t)) {
        const frase = t.split('sem mudar nada: ')[1];
        return api.fala(modoNarra === 'sempre_errada' ? troca(frase) : 'Corrigindo: ' + frase);
      }
      const b = /(?:tocou em Buscar|disse "pode buscar")\. Chame buscar_opcoes com proposta "([^"]+)" e versao (\d+)/.exec(t);
      if (b) return api.ferramenta('b1', 'buscar_opcoes', { proposta: b[1], versao: +b[2] });
      if (/julho/i.test(t)) return api.ferramenta('p1', 'propor_preferencias', { janela: { mes: 1, modo: 'comecar' }, vender: 'nao', periodos: '1', minimoGozo: null });
      return api.fala('Aqui eu só ajudo com a programação de férias.');
    },
    aoToolResponse(rs, api) {
      const r = rs[0].response;
      if (r.opcoes) return api.fala(modoNarra === 'certa' ? r.frase : troca(r.frase));
      return api.fala(r.frase || 'ok');
    },
  };

  const c = await sobe({ voz: true, criaGoogle: () => googleVoz(hooks) });
  const g = c.google;
  const limpaTudo = () => { g.visto.audios.length = 0; g.visto.textos.length = 0; g.visto.respostas.length = 0; };
  const confere = () => c.app.db.prepare("SELECT detalhe, COUNT(*) n FROM registro WHERE o_que = 'assistente.confere' GROUP BY detalhe").all();
  const esvazia = () => c.app.db.prepare("DELETE FROM registro WHERE o_que = 'assistente.confere'").run();

  await caso('a voz só abre com a voz ligada no servidor e o aviso da voz aceito', async () => {
    assert.equal((await c.nav.get('/api/assistente')).dado.voz, true);
    assert.equal((await consente(c.nav, false)).status, 200);      // só texto
    const k = await conversa(c, undefined, 'voz');
    const av = k.msgs.find((m) => m.tipo === 'aviso');
    assert.equal(av.codigo, 'SEM_CONSENTIMENTO_VOZ');
    assert.equal(k.msgs.at(-1).tipo, 'fim');
    assert.equal(g.visto.conexoes, 0, 'não podia abrir o Google sem o consentimento da voz');
    assert.equal((await consente(c.nav, true)).status, 200);
    const k2 = await conversa(c, undefined, 'voz');
    assert.equal(k2.msgs.find((m) => m.tipo === 'pronto').modo, 'voz');
    k2.manda({ tipo: 'fim' }); await k2.ate((m) => m.tipo === 'fim');
  });

  await caso('áudio de ida e volta: o microfone segue para o Google e a voz volta em quadros binários', async () => {
    limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    for (let i = 0; i < 3; i++) k.mandaBin(pcm(3200));
    k.mandaBin(pcm(3201));                           // tamanho ímpar: lixo, descartado
    k.mandaBin(pcm(32 * 1024));                      // grande demais: descartado
    await espera(150);
    assert.equal(g.visto.audios.length, 3);
    assert.equal(g.visto.audios[0].mimeType, 'audio/pcm;rate=16000');
    assert.equal(Buffer.from(g.visto.audios[0].data, 'base64').length, 3200);
    g.api.fala('Oi, posso ajudar com as suas férias.');
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'ouvindo' && k.msgs.some((x) => x.tipo === 'estado' && x.estado === 'falando'));
    assert.ok(k.bins.length >= 1 && k.bins[0].length === 4800, 'a voz tem de chegar em quadro binário');
    assert.ok(k.msgs.some((m) => m.tipo === 'estado' && m.estado === 'falando'));
    assert.ok(k.msgs.some((m) => m.tipo === 'legenda' && m.quem === 'assistente' && /Oi, posso ajudar/.test(m.texto)));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('em conversa por texto o microfone é ignorado e nenhum áudio vai ao Google', async () => {
    limpaTudo();
    const k = await conversa(c, undefined, 'texto');
    k.mandaBin(pcm(3200)); await espera(120);
    assert.equal(g.visto.audios.length, 0);
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('a fala da pessoa vira legenda antes da resposta; a interrupção corta o som e guarda o que foi dito', async () => {
    const k = await conversa(c, undefined, 'voz');
    g.api.ouve('quero férias '); g.api.ouve('em julho');
    g.api.manda({ serverContent: { outputTranscription: { text: 'Certo, vou ver' } } });
    g.api.manda({ serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: 'audio/pcm;rate=24000', data: pcm(960).toString('base64') } }] } } });
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'falando');
    g.api.manda({ serverContent: { interrupted: true } });
    await k.ate((m) => m.tipo === 'interrompido');
    const leg = k.msgs.filter((m) => m.tipo === 'legenda');
    assert.equal(leg[0].quem, 'voce'); assert.equal(leg[0].texto, 'quero férias em julho');
    assert.equal(leg[1].quem, 'assistente'); assert.match(leg[1].texto, /Certo, vou ver …$/);
    g.api.manda({ serverContent: { turnComplete: true } });
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'ouvindo');
    // o próprio botão de interromper também manda cortar o som
    const antes = k.msgs.filter((m) => m.tipo === 'interrompido').length;
    k.manda({ tipo: 'interrompe' }); await espera(150);
    assert.equal(k.msgs.filter((m) => m.tipo === 'interrompido').length, antes + 1);
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  /* leva a conversa até uma proposta sem dúvidas, já mostrada na tela */
  async function ateProposta(k) {
    k.manda({ tipo: 'texto', texto: 'Quero tirar em julho, de uma vez só, sem vender.' });
    const en = await k.ate((m) => m.tipo === 'entendi');
    assert.deepEqual(en.proposta.duvidas, []);
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'ouvindo' && m.estado && k.msgs.filter((x) => x.tipo === 'legenda' && x.quem === 'assistente').length >= 1);
    return en.proposta;
  }

  await caso('conferência: a leitura certa passa sem correção e fica registrada', async () => {
    modoNarra = 'certa'; esvazia(); limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    const p = await ateProposta(k);
    k.manda({ tipo: 'aceite', proposta: p.id, versao: p.versao });
    await k.ate((m) => m.tipo === 'opcoes');
    await k.ate((m) => m.tipo === 'legenda' && /melhor opção/.test(m.texto));
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'ouvindo' && k.msgs.some((x) => x.tipo === 'opcoes'));
    await espera(150);
    assert.ok(!k.msgs.some((m) => m.tipo === 'correcao'), 'não devia corrigir uma leitura certa');
    assert.ok(confere().some((r) => r.detalhe === 'ok'), JSON.stringify(confere()));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('conferência: números trocados → "correcao" com a frase do motor, e o modelo é mandado corrigir', async () => {
    modoNarra = 'trocada'; esvazia(); limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    const p = await ateProposta(k);
    k.manda({ tipo: 'aceite', proposta: p.id, versao: p.versao });
    const op = await k.ate((m) => m.tipo === 'opcoes');
    const cor = await k.ate((m) => m.tipo === 'correcao');
    assert.equal(cor.frase, op.frase, 'a correção mostra exatamente a frase do motor');
    assert.ok(!cor.suspensa);
    await k.ate((m) => m.tipo === 'legenda' && /^Corrigindo:/.test(m.texto));
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'ouvindo' && k.msgs.some((x) => x.tipo === 'legenda' && /^Corrigindo:/.test(x.texto)));
    await espera(150);
    assert.ok(g.visto.textos.some((t) => /Corrija em voz alta: comece dizendo "Corrigindo:"/.test(t) && t.includes(op.frase)));
    assert.equal(k.msgs.filter((m) => m.tipo === 'correcao').length, 1, 'só uma tentativa de correção');
    assert.ok(!k.msgs.some((m) => m.tipo === 'aviso' && m.codigo === 'NARRACAO_SUSPENSA'));
    const r = confere(); assert.ok(r.some((x) => x.detalhe === 'divergente') && r.some((x) => /ok \(correcao\)/.test(x.detalhe)), JSON.stringify(r));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('conferência: errou de novo → a leitura é suspensa e o cartão da tela segue como a verdade', async () => {
    modoNarra = 'sempre_errada'; esvazia(); limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    const p = await ateProposta(k);
    k.manda({ tipo: 'aceite', proposta: p.id, versao: p.versao });
    await k.ate((m) => m.tipo === 'opcoes');
    const sus = await k.ate((m) => m.tipo === 'correcao' && m.suspensa);
    assert.ok(sus.frase);
    const av = await k.ate((m) => m.tipo === 'aviso' && m.codigo === 'NARRACAO_SUSPENSA');
    assert.match(av.frase, /cartão da tela/);
    await espera(150);
    assert.equal(g.visto.textos.filter((t) => /Corrija em voz alta/.test(t)).length, 1, 'uma única tentativa');
    assert.equal(k.msgs.filter((m) => m.tipo === 'correcao').length, 2);
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  /* ---- aceite por voz ---- */
  async function propostaArmada(k) {
    const p = await ateProposta(k);
    k.manda({ tipo: 'mostrei', proposta: p.id, versao: p.versao });
    await espera(120);
    return p;
  }
  const dizEResponde = async (k, fala, resposta = 'Certo.') => {
    g.api.ouve(fala);
    g.api.fala(resposta);
    await k.ate((m) => m.tipo === 'legenda' && m.quem === 'voce' && m.texto === fala.trim());
    await espera(250);
  };

  await caso('aceite por voz: com a busca armada, "pode buscar" inteiro vale; o assistente busca e mostra as opções', async () => {
    modoNarra = 'certa'; limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    await propostaArmada(k);
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'));
    await dizEResponde(k, 'Pode buscar.', 'Certo, vou procurar.');
    await k.ate((m) => m.tipo === 'opcoes', 5000);
    assert.ok(g.visto.textos.some((t) => /disse "pode buscar"\. Chame buscar_opcoes/.test(t)));
    const reg = c.app.db.prepare("SELECT detalhe FROM registro WHERE o_que = 'assistente.aceite'").all();
    assert.ok(reg.some((r) => r.detalhe === 'voz'));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('aceite por voz: "pode" sozinho, "sim", "ok", "pode ser" e a negação NÃO valem', async () => {
    limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    await propostaArmada(k);
    for (const f of ['Pode.', 'Sim.', 'Ok.', 'Pode ser.', 'Não, não pode buscar.', 'Pode buscar sim? Não sei ainda.', 'quero pode buscar']) await dizEResponde(k, f);
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'), 'não podia buscar sem o aceite');
    assert.ok(!g.visto.textos.some((t) => /disse "pode buscar"/.test(t)));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('aceite por voz: antes de a tela mostrar o "Entendi assim" ou com outra proposta, "pode buscar" não vale', async () => {
    limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    const p = await ateProposta(k);                       // a tela ainda não confirmou ("mostrei")
    await dizEResponde(k, 'Pode buscar.');
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'), 'sem "mostrei" a busca não está armada');
    k.manda({ tipo: 'mostrei', proposta: p.id, versao: p.versao + 99 }); await espera(120);   // versão que o servidor não conhece
    await dizEResponde(k, 'Pode buscar.');
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('aceite por voz: interromper o assistente desarma a busca', async () => {
    limpaTudo();
    const k = await conversa(c, undefined, 'voz');
    await propostaArmada(k);
    g.api.manda({ serverContent: { interrupted: true } });
    await k.ate((m) => m.tipo === 'interrompido');
    await dizEResponde(k, 'Pode buscar.');
    assert.ok(!k.msgs.some((m) => m.tipo === 'opcoes'));
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('o consumo de áudio entra na conta e as conversas de voz contam como turnos', async () => {
    const f = c.app.db.prepare('SELECT COUNT(*) n, SUM(CASE WHEN fechado_micro_usd IS NOT NULL THEN 1 ELSE 0 END) f FROM assistente_reservas').get();
    assert.equal(f.n, f.f, 'toda reserva fechada, nenhuma sobrando');
    // cada turno informou 300 tokens de áudio de entrada (US$ 3/M) e 120 de saída (US$ 12/M): 2340 micro-US$
    const gastos = c.app.db.prepare('SELECT fechado_micro_usd v FROM assistente_reservas WHERE fechado_micro_usd > 0 AND fechado_micro_usd < reservado_micro_usd').all().map((r) => r.v);
    assert.ok(gastos.length >= 3 && gastos.every((v) => v % 2340 === 0), 'o gasto vem do consumo informado, com o áudio a preço de áudio: ' + gastos.join(','));
    f.mx = Math.max(...gastos);
    const u = c.app.db.prepare('SELECT SUM(turnos) t FROM assistente_uso').get();
    assert.ok(u.t >= 5, 'turnos de voz contados: ' + u.t);
    return `${f.n} sessões, maior gasto ${f.mx} micro-US$`;
  });

  await caso('falta de uso: em voz, a fala da pessoa e a resposta do modelo seguram a conversa; só o silêncio dos dois encerra', async () => {
    const c2 = await sobe({ voz: true, inativoMs: 700, criaGoogle: () => googleVoz(hooks) });
    try {
      assert.equal((await consente(c2.nav, true)).status, 200);
      const k = await conversa(c2, undefined, 'voz');
      // a pessoa fala por ~2 s (bem mais que o limite) sem a tela mandar nenhum texto: o relógio não pode vencer
      for (let i = 0; i < 10; i++) { k.mandaBin(pcm(3200)); c2.google.api.ouve('palavra '); await espera(200); }
      assert.ok(!k.msgs.some((m) => m.tipo === 'fim'), 'encerrou com a pessoa falando');
      // o modelo responde devagar, em pedaços: também segura
      for (let i = 0; i < 5; i++) { c2.google.api.fala('pedaço ' + i, { fim: false }); await espera(300); }
      c2.google.api.manda({ serverContent: { turnComplete: true } });
      assert.ok(!k.msgs.some((m) => m.tipo === 'fim'), 'encerrou com o modelo falando');
      // agora ninguém fala: encerra por falta de uso
      const t0 = Date.now();
      const fim = await k.ate((m) => m.tipo === 'fim');
      assert.equal(fim.motivo, 'inatividade');
      return 'encerrou ' + (Date.now() - t0) + ' ms depois do silêncio';
    } finally { await c2.fecha(); }
  });

  await c.fecha();
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  process.exit(falhas ? 1 : 0);
})();
