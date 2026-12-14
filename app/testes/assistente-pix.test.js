'use strict';
/* Custo da conversa em reais e pedido de ajuda por Pix, no fim da conversa com o assistente:
   quem recebe (só conta comum, com a chave configurada), o valor (sempre arredondado para cima) e a tela.

   Rodar:  node testes/assistente-pix.test.js */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));
const { espera, sobe, consente, abreWs, ADMIN } = require('./assistente-apoio');
const custo = require('../lib/assistente-custo');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const ate = async (f, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('prazo esperando'); await espera(25); } };
const PIX = '61900000000';

async function conversaCompleta(c) {
  const b = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
  const k = await abreWs(c.base, c.nav, b);
  k.manda({ tipo: 'inicio', modo: 'texto' });
  await k.ate((m) => m.tipo === 'pronto' || m.tipo === 'fim');
  return k;
}
async function umaPergunta(k) { k.manda({ tipo: 'texto', texto: 'qual a situação' }); await k.ate((m) => m.tipo === 'legenda' && m.quem === 'assistente'); await espera(120); }

(async () => {
  console.log('Custo em reais e Pix no fim da conversa');

  await caso('reaisDoCusto: arredonda para cima no centavo, nunca abaixo do custo real, nunca zero para conversa que gastou', async () => {
    assert.equal(custo.reaisDoCusto(0, 6), 0);
    assert.equal(custo.reaisDoCusto(null, 6), 0);
    assert.equal(custo.reaisDoCusto(1, 6), 0.01);                 // US$ 0,000001: ainda assim um centavo
    assert.equal(custo.reaisDoCusto(11667, 6), 0.08);             // US$ 0,011667 x 6 = R$ 0,070002 -> sobe
    assert.equal(custo.reaisDoCusto(10000, 6), 0.06);             // exato: R$ 0,06 fica R$ 0,06
    assert.equal(custo.reaisDoCusto(2_000_000, 5.5), 11);
    assert.equal(custo.reaisDoCusto(100, 0), 0, 'sem cotação não inventa valor');
  });

  const c = await sobe({ pix: PIX, dolar: 6 });
  await consente(c.nav);
  const admin = (v) => c.app.db.prepare('UPDATE contas SET admin = ? WHERE matricula = ?').run(v ? 1 : 0, ADMIN.matricula);

  await caso('conta comum: ao fim da conversa vem o custo em reais e a chave Pix, antes do "fim"', async () => {
    admin(false);
    try {
      const k = await conversaCompleta(c);
      await umaPergunta(k);
      k.manda({ tipo: 'fim' });
      await k.ate((m) => m.tipo === 'fim');
      const i = k.msgs.findIndex((m) => m.tipo === 'custo'), f = k.msgs.findIndex((m) => m.tipo === 'fim');
      assert.ok(i >= 0 && i < f, 'o custo tem de vir antes do fim: ' + JSON.stringify(k.msgs.map((m) => m.tipo)));
      const m = k.msgs[i];
      assert.equal(m.pix, PIX); assert.ok(m.reais >= 0.01 && m.reais < 1, 'valor estranho: ' + m.reais);
      assert.equal(Math.round(m.reais * 100) / 100, m.reais, 'não é múltiplo de centavo');
    } finally { admin(true); }
  });

  await caso('administrador (que já paga): não recebe o custo', async () => {
    admin(true);
    const k = await conversaCompleta(c);
    await umaPergunta(k);
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
    assert.ok(!k.msgs.some((m) => m.tipo === 'custo'));
  });

  await caso('conversa em que ninguém perguntou nada: sem custo, sem pedido de Pix', async () => {
    admin(false);
    try {
      const k = await conversaCompleta(c);
      k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
      assert.ok(!k.msgs.some((m) => m.tipo === 'custo'));
    } finally { admin(true); }
  });

  await caso('a chave Pix e a cotação NÃO estão no código publicado', async () => {
    const raiz = path.join(__dirname, '..', '..');
    // sem a chave escrita aqui: procura qualquer número de 11 dígitos seguidos (telefone ou CPF) nos arquivos do produto
    for (const rel of ['app/servidor.js', 'app/lib/assistente.js', 'app/lib/assistente-custo.js', 'app/web/assistente.mjs', 'app/web/novidades.mjs']) {
      const m = /(?<![\d.])\d{11}(?![\d.])/.exec(fs.readFileSync(path.join(raiz, rel), 'utf8'));
      assert.ok(!m, 'há um número de 11 dígitos (chave Pix?) em ' + rel);
    }
  });
  await c.fecha();

  const semPix = await sobe({ dolar: 6 });
  await caso('sem a chave Pix configurada no servidor: nada é oferecido', async () => {
    await consente(semPix.nav);
    semPix.app.db.prepare('UPDATE contas SET admin = 0').run();
    const k = await conversaCompleta(semPix);
    await umaPergunta(k);
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
    assert.ok(!k.msgs.some((m) => m.tipo === 'custo'));
  });
  await semPix.fecha();

  /* ---------- a tela ---------- */
  const c2 = await sobe({ pix: PIX, dolar: 6 });
  await consente(c2.nav);
  c2.app.db.prepare('UPDATE contas SET admin = 0').run();
  const { criaAssistente } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'assistente.mjs')).href);
  const abreTela = () => {
    const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c2.base + '/computador', pretendToBeVisual: true });
    const w = dom.window;
    const WS = class extends WebSocket { constructor(u) { super(u, { headers: { cookie: c2.nav.cookie(), origin: c2.base } }); } };
    const copiado = [];
    return { w, d: w.document, copiado, opc: { documento: w.document, fetch: (u, op) => { const m = (op && op.method) || 'GET'; return c2.nav.vai(m, u.replace(c2.base, ''), op && op.body ? JSON.parse(op.body) : undefined).then((r) => ({ ok: r.status < 300, status: r.status, json: async () => r.dado })); }, areaDeTransferencia: { writeText: async (x) => { copiado.push(x); } }, WebSocket: WS, ponte: { ativo: () => true, marca: () => true }, base: '', enderecoWs: c2.base.replace('http', 'ws'), semGlobo: true, reduzMovimento: true, plataforma: { so: 'android', navegador: 'chrome', instalado: true }, audioSuportado: () => false } };
  };
  const botao = (d, txt) => [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent.trim() === txt);

  async function conversaNaTela(t) {
    t.d.querySelector('.ia-globo').click();
    await ate(() => botao(t.d, 'Conversar por escrito'));
    botao(t.d, 'Conversar por escrito').click();
    await ate(() => t.d.querySelector('.ia-pe textarea') && !t.d.querySelector('.ia-pe textarea').disabled);
    t.d.querySelector('.ia-pe textarea').value = 'qual a situação';
    await ate(() => !botao(t.d, 'Enviar').disabled); botao(t.d, 'Enviar').click();
    await ate(() => t.d.querySelectorAll('.ia-log p.asst').length >= 2);
    await espera(150);
  }

  await caso('tela: a conversa termina sozinha (despedida) e aparece o cartão com o valor em reais e a chave Pix', async () => {
    const t = abreTela();
    const ui = await criaAssistente(t.opc).inicia();
    await ate(() => true);
    await conversaNaTela(t);
    t.d.querySelector('.ia-pe textarea').value = 'tchau'; await ate(() => !botao(t.d, 'Enviar').disabled); botao(t.d, 'Enviar').click();
    await ate(() => t.d.querySelector('.ia-pix'));
    const txt = t.d.querySelector('.ia-pix').textContent;
    assert.match(txt, /Esta conversa custou cerca de R\$ 0,\d\d em inteligência artificial\./);
    assert.match(txt, /gratuito e mantido por um colega/); assert.match(txt, /totalmente opcional/);
    assert.ok(txt.includes(PIX), 'a chave não aparece na tela');
    // copiar
    botao(t.d, 'Copiar a chave Pix').click();
    await ate(() => t.copiado.length === 1); assert.equal(t.copiado[0], PIX);
    assert.match(t.d.querySelector('.ia-pix [role=status]').textContent, /Chave copiada/);
    // "Agora não" some com o cartão
    botao(t.d, 'Agora não').click();
    assert.equal(t.d.querySelector('.ia-pix'), null);
    assert.ok(botao(t.d, 'Nova conversa'), 'a conversa nova continua à mão');
    ui.destroi();
  });

  await caso('tela: quem fecha a conversa pelo X não vê o cartão', async () => {
    const t = abreTela();
    const ui = await criaAssistente(t.opc).inicia();
    await conversaNaTela(t);
    t.d.querySelector('.ia-topo button[aria-label="Fechar o assistente"]').click();
    await espera(400);
    t.d.querySelector('.ia-globo').click();
    await espera(300);
    assert.equal(t.d.querySelector('.ia-pix'), null);
    ui.destroi();
  });

  await caso('tela: sem área de transferência, a chave continua visível e o recado explica como copiar', async () => {
    const t = abreTela();
    t.opc.areaDeTransferencia = null;
    const ui = await criaAssistente(t.opc).inicia();
    await conversaNaTela(t);
    t.d.querySelector('.ia-pe textarea').value = 'tchau'; await ate(() => !botao(t.d, 'Enviar').disabled); botao(t.d, 'Enviar').click();
    await ate(() => t.d.querySelector('.ia-pix'));
    botao(t.d, 'Copiar a chave Pix').click();
    await ate(() => /Não consegui copiar sozinho/.test(t.d.querySelector('.ia-pix [role=status]').textContent));
    assert.ok(t.d.querySelector('.ia-pix code').textContent === PIX);
    ui.destroi();
  });

  await c2.fecha();
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-assistente-pix.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
