'use strict';
/* Tela do assistente (web/assistente.mjs) num navegador simulado, ligada ao servidor de verdade e a um
   Google de mentira: consentimento, conversa, "Entendi assim", Buscar, opções, Marcar, Esc, Desligar
   e proteção contra HTML vindo do modelo.

   Rodar:  node testes/assistente-tela.test.js */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));
const { espera, sobe } = require('./assistente-apoio');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const CSS_PAINEL = (d) => [...d.querySelectorAll('style')].map((x) => x.textContent).join('\n').match(/#cartinhas-ia \.ia-painel\{[^}]*\}/)[0];
const ate = async (f, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('prazo esperando a tela'); await espera(25); } };

function abreTela(c, ponte, extra = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c.base + '/computador', pretendToBeVisual: true });
  const w = dom.window;
  const WS = class extends WebSocket { constructor(u) { super(u, { headers: { cookie: c.nav.cookie(), origin: c.base } }); } };
  return { w, d: w.document, opc: { documento: w.document, fetch: (u, op) => { const m = (op && op.method) || 'GET'; return c.nav.vai(m, u.replace(c.base, ''), op && op.body ? JSON.parse(op.body) : undefined).then((r) => ({ ok: r.status < 300, status: r.status, json: async () => r.dado })); }, WebSocket: WS, ponte, base: '', enderecoWs: c.base.replace('http', 'ws'), semGlobo: true, reduzMovimento: true, ...extra } };
}

(async () => {
  console.log('Tela do assistente');
  const { criaAssistente } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'assistente.mjs')).href);

  /* desligado */
  const off = await sobe({ ligada: false });
  await caso('assistente desligado no servidor: nada aparece na página', async () => {
    const t = abreTela(off, { ativo: () => true, marca: () => true });
    const r = await criaAssistente(t.opc).inicia();
    assert.equal(r, null); assert.equal(t.d.getElementById('cartinhas-ia'), null);
  });
  await off.fecha();

  const c = await sobe();
  let marcados = null, ativo = true;
  const ponte = { ativo: () => ativo, marca: (ps) => { marcados = ps; return true; } };
  const t = abreTela(c, ponte);
  const d = t.d;
  const raiz = () => d.getElementById('cartinhas-ia');
  const botoes = (txt) => [...d.querySelectorAll('#cartinhas-ia button')].filter((b) => b.textContent.trim() === txt);
  let ui;

  await caso('ligado: o globo aparece só na aba Férias (a ponte diz quando)', async () => {
    ui = await criaAssistente(t.opc).inicia();
    assert.ok(ui && raiz()); assert.equal(raiz().hidden, false);
    ativo = false; ui.sincroniza(); assert.equal(raiz().hidden, true);
    ativo = true; ui.sincroniza(); assert.equal(raiz().hidden, false);
    const b = d.querySelector('.ia-globo'); assert.ok(b.getAttribute('aria-label').length > 10, 'botão sem nome para leitor de tela');
  });

  await caso('primeiro toque: aviso de consentimento; só aceita com a caixa marcada; "Agora não" fecha', async () => {
    d.querySelector('.ia-globo').click();
    await ate(() => d.querySelector('#ia-ac-texto'));
    const texto = d.querySelector('.ia-corpo').textContent;
    assert.match(texto, /vão para o Google/); assert.match(texto, /Não vão/); assert.match(texto, /nome, sua matrícula/);
    assert.ok(!/treinar/i.test(texto), 'afirma algo sobre treino de modelos que não foi confirmado');
    const aceitar = botoes('Aceitar')[0]; assert.equal(aceitar.disabled, true);
    d.querySelector('#ia-ac-texto').checked = true; d.querySelector('#ia-ac-texto').dispatchEvent(new t.w.Event('change'));
    assert.equal(aceitar.disabled, false);
    botoes('Agora não')[0].click();
    assert.equal(d.querySelector('.ia-painel').hidden, true);
    assert.equal(c.app.db.prepare('SELECT COUNT(*) n FROM assistente_consentimento').get().n, 0, 'gravou aceite sem aceitar');
  });

  await caso('aceitar grava o consentimento e oferece a conversa', async () => {
    d.querySelector('.ia-globo').click();
    await ate(() => d.querySelector('#ia-ac-texto'));
    d.querySelector('#ia-ac-texto').checked = true; d.querySelector('#ia-ac-texto').dispatchEvent(new t.w.Event('change'));
    botoes('Aceitar')[0].click();
    await ate(() => botoes('Conversar por escrito')[0]);
    assert.equal(c.app.db.prepare('SELECT texto, voz FROM assistente_consentimento').get().voz, 0);
  });

  await caso('conversa: escrever → "Entendi assim" → Buscar → opções → Marcar estas', async () => {
    botoes('Conversar por escrito')[0].click();
    await ate(() => /Oi! Diga/.test(d.querySelector('.ia-log')?.textContent || ''));
    const ent = d.querySelector('.ia-pe textarea');
    ent.value = 'Quero tirar em julho, de uma vez só, sem vender.';
    botoes('Enviar')[0].click();
    const cartao = await ate(() => d.querySelector('.ia-cartao[data-proposta]'));
    assert.match(cartao.textContent, /Entendi assim:/); assert.ok(cartao.querySelectorAll('li').length >= 3);
    await ate(() => /Entendi assim:.*Toque em Buscar/.test(d.querySelector('.ia-log').textContent));
    assert.ok(!d.querySelector('[data-opcao]'), 'buscou antes do aceite');
    cartao.querySelector('[data-buscar]').click();
    const op = await ate(() => d.querySelector('[data-opcao]'));
    assert.match(op.textContent, /30 dias de férias/); assert.match(op.textContent, /\/01\/2027/);
    assert.match(d.querySelector('.ia-log').textContent, /É uma simulação\. Quem aprova é a sua chefia/);
    assert.equal(marcados, null, 'marcou sem o toque da pessoa');
    [...op.querySelectorAll('button')].find((b) => b.textContent === 'Marcar estas').click();
    assert.ok(marcados && marcados.length === 1 && /^2027-01/.test(marcados[0].ini), JSON.stringify(marcados));
  });

  await caso('o que o modelo escreve nunca vira HTML da página', async () => {
    const ent = d.querySelector('.ia-pe textarea');
    await ate(() => !botoes('Enviar')[0].disabled);
    ent.value = 'mostre html'; botoes('Enviar')[0].click();
    await ate(() => /negrito/.test(d.querySelector('.ia-log').textContent));
    assert.equal(d.querySelector('.ia-log img'), null); assert.equal(d.querySelector('.ia-log p.asst b'), null);
    assert.equal(t.w.__xss, undefined);
    assert.match(d.querySelector('.ia-log').textContent, /<img src=x onerror=window\.__xss=1>/);
  });

  await caso('Esc fecha o painel e encerra a conversa no servidor', async () => {
    d.dispatchEvent(new t.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    assert.equal(d.querySelector('.ia-painel').hidden, true);
    await ate(() => c.app.assistente.sessoesAbertas() === 0);
    const r = c.app.db.prepare('SELECT * FROM assistente_reservas ORDER BY id DESC LIMIT 1').get();
    assert.ok(r.fechado_micro_usd != null);
  });

  await caso('Desligar apaga o consentimento e volta ao aviso', async () => {
    d.querySelector('.ia-globo').click();
    await ate(() => botoes('Conversar por escrito')[0]);
    botoes('Desligar')[0].click();
    await ate(() => d.querySelector('#ia-ac-texto'));
    assert.equal(c.app.db.prepare('SELECT COUNT(*) n FROM assistente_consentimento').get().n, 0);
  });

  await caso('sem rede para o servidor: mensagem clara, sem travar', async () => {
    const t2 = abreTela(c, ponte);
    let cai = false;
    const f0 = t2.opc.fetch; t2.opc.fetch = (u, o) => (cai ? Promise.reject(new TypeError('Failed to fetch')) : f0(u, o));
    const u2 = await criaAssistente(t2.opc).inicia();
    cai = true;
    t2.d.querySelector('.ia-globo').click();
    await ate(() => /Sem conexão/.test(t2.d.querySelector('.ia-corpo').textContent));
    u2.destroi();
  });

  await caso('teclado do celular: o painel sobe o quanto o teclado cobre e cabe na área visível; fechou, volta', async () => {
    const ouvintes = { vv: {}, janela: {} };
    const ouve = (k) => ({ addEventListener: (ev, f) => { (ouvintes[k][ev] = ouvintes[k][ev] || new Set()).add(f); }, removeEventListener: (ev, f) => { ouvintes[k][ev] && ouvintes[k][ev].delete(f); } });
    const vv = { height: 805, offsetTop: 0, scale: 1, ...ouve('vv') };
    const janela = { innerHeight: 805, innerWidth: 412, requestAnimationFrame: (f) => { f(); return 1; }, ...ouve('janela') };
    const dispara = () => { for (const f of [...(ouvintes.vv.resize || [])]) f(); };
    const t3 = abreTela(c, ponte, { visualViewport: vv, janela });
    const u3 = await criaAssistente(t3.opc).inicia();
    const r3 = t3.d.getElementById('cartinhas-ia');
    const v = (k) => r3.style.getPropertyValue(k);
    assert.equal(v('--ia-sobe'), '0px'); assert.equal(v('--ia-alto'), '805px'); assert.ok(!r3.classList.contains('ia-teclado'));
    vv.height = 419.43; dispara();                       // medido no Galaxy S22: teclado aberto
    assert.equal(v('--ia-sobe'), '386px'); assert.equal(v('--ia-alto'), '419px'); assert.ok(r3.classList.contains('ia-teclado'), 'globo sai com o teclado');
    assert.equal(v('--ia-globo'), '0px');
    vv.offsetTop = 120; dispara();                       // a página rolou com o teclado aberto (iPhone)
    assert.equal(v('--ia-sobe'), '266px');
    vv.offsetTop = 0; vv.height = 805; dispara();        // teclado fechou
    assert.equal(v('--ia-sobe'), '0px'); assert.ok(!r3.classList.contains('ia-teclado'));
    janela.innerHeight = 419; vv.height = 419; dispara(); // navegador que já encolhe o layout: não compensa duas vezes
    assert.equal(v('--ia-sobe'), '0px');
    janela.innerHeight = 805; vv.height = 300; vv.scale = 2; dispara();   // zoom de pinça: não mexe
    assert.equal(v('--ia-sobe'), '0px');
    assert.match(CSS_PAINEL(t3.d), /var\(--ia-alto/, 'a altura do painel usa a área visível');
    u3.destroi();
    assert.equal((ouvintes.vv.resize || new Set()).size + (ouvintes.vv.scroll || new Set()).size + (ouvintes.janela.resize || new Set()).size, 0, 'ouvintes soltos ao destruir');
  });

  await caso('navegador sem visualViewport: o assistente funciona como antes', async () => {
    const t4 = abreTela(c, ponte, { visualViewport: null });
    const u4 = await criaAssistente(t4.opc).inicia();
    assert.ok(t4.d.getElementById('cartinhas-ia')); assert.equal(t4.d.getElementById('cartinhas-ia').style.getPropertyValue('--ia-sobe'), '');
    u4.destroi();
  });

  ui.destroi();
  await c.fecha();
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-assistente-tela.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
