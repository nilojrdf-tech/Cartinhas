'use strict';
/* Tela do assistente por VOZ (web/assistente.mjs) num navegador simulado, com áudio de mentira:
   aviso próprio da voz, microfone sempre à vista, "mostrei" depois do cartão, interrupção e microfone negado.

   Rodar:  node testes/assistente-tela-voz.test.js */

const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));
const { espera, sobe, consente } = require('./assistente-apoio');

let ok = 0, falhas = 0;
async function caso(nome, fn) {
  try { const o = await fn(); ok++; console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const ate = async (f, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('prazo esperando a tela'); await espera(25); } };

(async () => {
  console.log('Tela do assistente por voz');
  const { criaAssistente } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'assistente.mjs')).href);
  const c = await sobe({ voz: true });
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c.base + '/computador', pretendToBeVisual: true });
  const w = dom.window, d = w.document;
  const WS = class extends WebSocket { constructor(u) { super(u, { headers: { cookie: c.nav.cookie(), origin: c.base } }); } };
  const audio = { chamadas: [], quadros: [], negar: false, ligado: false };
  const criaAudio = (o) => {
    audio.opc = o;
    return {
      async liga() { if (audio.negar) { const e = new Error('negado'); e.name = 'NotAllowedError'; throw e; } audio.ligado = true; },
      toca(b) { audio.chamadas.push(['toca', b.byteLength]); }, corta() { audio.chamadas.push(['corta']); },
      apito(s) { audio.chamadas.push(['apito', s]); }, desliga() { audio.ligado = false; audio.chamadas.push(['desliga']); },
      setFone(v) { audio.chamadas.push(['fone', v]); }, vozAtiva: () => false,
    };
  };
  let marcados = null; const enviados = [];
  const opc = {
    documento: d, WebSocket: WS, ponte: { ativo: () => true, marca: (p) => { marcados = p; return true; } }, base: '', enderecoWs: c.base.replace('http', 'ws'),
    semGlobo: true, reduzMovimento: true, criaAudio, audioSuportado: () => true,
    fetch: (u, op) => c.nav.vai((op && op.method) || 'GET', u.replace(c.base, ''), op && op.body ? JSON.parse(op.body) : undefined).then((r) => ({ ok: r.status < 300, status: r.status, json: async () => r.dado })),
  };
  const botoes = (txt) => [...d.querySelectorAll('#cartinhas-ia button')].filter((b) => b.textContent.trim() === txt);
  const log = () => d.querySelector('.ia-log')?.textContent || '';
  await consente(c.nav, false);                       // o aviso do texto já foi aceito; o da voz ainda não
  const ui = await criaAssistente(opc).inicia();
  d.querySelector('.ia-globo').click();

  await caso('sem o aviso da voz aceito, só aparece "Ativar a voz"; o aviso é próprio e o microfone não abre antes', async () => {
    const b = await ate(() => botoes('Ativar a voz')[0]);
    assert.ok(!botoes('Conversar por voz')[0]);
    b.click();
    await ate(() => d.querySelector('#ia-ac-voz'));
    const t = d.querySelector('.ia-corpo').textContent;
    assert.match(t, /microfone é enviado em tempo real ao Google/); assert.match(t, /indicador de microfone/);
    assert.equal(audio.ligado, false);
    const ac = botoes('Aceitar')[0]; assert.equal(ac.disabled, true);
    d.querySelector('#ia-ac-voz').checked = true; d.querySelector('#ia-ac-voz').dispatchEvent(new w.Event('change'));
    ac.click();
    await ate(() => botoes('Conversar por voz')[0]);
    assert.equal(c.app.db.prepare('SELECT voz FROM assistente_consentimento').get().voz, 1);
  });

  await caso('microfone negado pelo navegador: mensagem clara, nada fica aberto e a conversa por escrito continua', async () => {
    audio.negar = true;
    botoes('Conversar por voz')[0].click();
    await ate(() => /não deixou usar o microfone/.test(d.querySelector('.ia-corpo').textContent));
    assert.equal(audio.ligado, false); assert.equal(d.querySelector('.ia-mic').hidden, true);
    botoes('Tentar de novo')[0].click();
    await ate(() => botoes('Conversar por escrito')[0]);
    audio.negar = false;
  });

  await caso('conversa por voz: indicador de microfone à vista, quadros do microfone vão como binário, sinal ao começar', async () => {
    botoes('Conversar por voz')[0].click();
    await ate(() => /Pode falar/.test(log()));
    assert.equal(d.querySelector('.ia-mic').hidden, false, 'o indicador de microfone tem de estar à vista');
    assert.ok(audio.chamadas.some((x) => x[0] === 'apito' && x[1] === true));
    const w0 = ui._s.ws, orig = w0.send.bind(w0);
    w0.send = (x) => { enviados.push(x); return orig(x); };       // espiona o que a tela manda ao servidor
    audio.opc.aoQuadro(new Int16Array(640).buffer);
    assert.ok(enviados.some((x) => x instanceof ArrayBuffer && x.byteLength === 1280), 'o quadro do microfone vai como binário');
    audio.opc.aoNivel(0.5);
    assert.equal(d.querySelector('.ia-mic .barra b').style.width, '50%');
  });

  await caso('"Entendi assim" por voz: a tela avisa o servidor que mostrou o cartão; interromper corta o som e avisa o servidor', async () => {
    const ent = d.querySelector('.ia-pe textarea');
    ent.value = 'Quero tirar em julho, de uma vez só, sem vender.';
    botoes('Enviar')[0].click();
    const cartao = await ate(() => d.querySelector('.ia-cartao[data-proposta]'));
    const mostrei = enviados.map((x) => (typeof x === 'string' ? JSON.parse(x) : null)).find((m) => m && m.tipo === 'mostrei');
    assert.ok(mostrei && mostrei.proposta === cartao.getAttribute('data-proposta'), 'a tela tem de avisar que mostrou o cartão: ' + JSON.stringify(enviados.map((x) => typeof x)));
    audio.chamadas.length = 0; enviados.length = 0;
    botoes('Interromper')[0].click();
    assert.ok(audio.chamadas.some((x) => x[0] === 'corta'));
    assert.ok(enviados.some((x) => typeof x === 'string' && JSON.parse(x).tipo === 'interrompe'));
    cartao.querySelector('[data-buscar]').click();
    const op = await ate(() => d.querySelector('[data-opcao]'));
    assert.match(op.textContent, /30 dias de férias/);
  });

  await caso('voz que chega do servidor vai para o alto-falante; "interrompido" corta; ao encerrar o microfone é solto', async () => {
    audio.chamadas.length = 0;
    const { _s } = ui;
    const ws = _s.ws;
    ws.dispatchEvent(new MessageEvent('message', { data: new Uint8Array(4800).buffer }));
    assert.deepEqual(audio.chamadas.at(-1), ['toca', 4800]);
    ws.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ tipo: 'interrompido' }) }));
    assert.deepEqual(audio.chamadas.at(-1), ['corta']);
    ws.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ tipo: 'correcao', frase: 'A melhor opção é X.', suspensa: true }) }));
    assert.match(log(), /Leia na tela, não pela voz/); assert.match(log(), /A melhor opção é X\./);
    d.querySelector('.ia-fechar, button[aria-label="Fechar o assistente"]').click();
    await ate(() => audio.chamadas.some((x) => x[0] === 'desliga'));
    assert.equal(d.querySelector('.ia-mic').hidden, true, 'indicador some quando o microfone é solto');
  });


  /* ---- "Oi, Cartinhas": opção desligada por padrão, escuta só na aba Férias, chamada abre a voz ---- */
  ui.destroi();
  const dom2 = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c.base + '/computador', pretendToBeVisual: true });
  const d2 = dom2.window.document;
  const guarda = new Map(); const armazenamento = { getItem: (k) => (guarda.has(k) ? guarda.get(k) : null), setItem: (k, v) => guarda.set(k, String(v)), removeItem: (k) => guarda.delete(k) };
  const escuta = { liga: 0, pausa: 0, desliga: 0, estado: 'parado', criou: 0 };
  let aoChamar = null; let ativo = true;
  const criaEscuta = (o) => { escuta.criou++; aoChamar = o.aoChamar; return { get estado() { return escuta.estado; }, async liga() { escuta.liga++; escuta.estado = 'ouvindo'; }, pausa() { escuta.pausa++; escuta.estado = 'parado'; }, desliga() { escuta.desliga++; escuta.estado = 'parado'; } }; };
  const opc2 = { ...opc, documento: d2, WebSocket: class extends WebSocket { constructor(u) { super(u, { headers: { cookie: c.nav.cookie(), origin: c.base } }); } }, ponte: { ativo: () => ativo, marca: () => true }, criaEscuta, armazenamento, celular: false };
  const ui2 = await criaAssistente(opc2).inicia();
  const botoes2 = (txt) => [...d2.querySelectorAll('#cartinhas-ia button')].filter((b) => b.textContent.trim() === txt);

  await caso('"Oi, Cartinhas": vem DESLIGADO: sem a opção ligada, nada escuta e o microfone não abre', async () => {
    await espera(900);
    assert.equal(escuta.liga, 0); assert.equal(escuta.criou, 0);
    d2.querySelector('.ia-globo').click();
    await ate(() => botoes2('Conversar por voz')[0]);
    const cx = d2.querySelector('#ia-chamada'); assert.ok(cx, 'a opção tem de estar no painel'); assert.equal(cx.checked, false);
    assert.match(d2.querySelector('.ia-corpo').textContent, /Oi, Cartinhas/); assert.match(d2.querySelector('.ia-corpo').textContent, /seu aparelho/);
  });

  await caso('ligar a opção: passa a escutar com a aba Férias aberta e o globo mostra que está ouvindo; desligar solta tudo', async () => {
    const cx = d2.querySelector('#ia-chamada'); cx.checked = true; cx.dispatchEvent(new dom2.window.Event('change'));
    await ate(() => escuta.liga >= 1);
    assert.equal(armazenamento.getItem('cartinhas-chamada-por-voz'), '1');
    assert.ok(d2.querySelector('.ia-globo').classList.contains('ia-escutando'));
    cx.checked = false; cx.dispatchEvent(new dom2.window.Event('change'));
    assert.equal(escuta.desliga, 1); assert.equal(armazenamento.getItem('cartinhas-chamada-por-voz'), null);
    assert.ok(!d2.querySelector('.ia-globo').classList.contains('ia-escutando'));
  });

  await caso('fora da aba Férias a escuta para; ao voltar, retoma', async () => {
    armazenamento.setItem('cartinhas-chamada-por-voz', '1');
    await ate(() => escuta.estado === 'ouvindo');
    const p0 = escuta.pausa; ativo = false;
    await ate(() => escuta.estado === 'parado' && escuta.pausa > p0);
    const l0 = escuta.liga; ativo = true;
    await ate(() => escuta.liga > l0 && escuta.estado === 'ouvindo');
  });

  await caso('"Oi, Cartinhas" reconhecido: abre o painel e a conversa por voz; a escuta fica parada enquanto conversa', async () => {
    const l0 = escuta.liga; audio.ligado = false;
    aoChamar('rapido');
    await ate(() => /Pode falar/.test(d2.querySelector('.ia-log')?.textContent || ''));
    assert.equal(d2.querySelector('.ia-painel').hidden, false);
    assert.equal(audio.ligado, true, 'o microfone da conversa abriu');
    assert.equal(escuta.estado, 'parado'); await espera(900); assert.equal(escuta.liga, l0, 'a escuta não volta durante a conversa');
  });

  await caso('celular: a mesma opção aparece (desligada), avisa do download e da bateria, e ligada escuta com o app visível', async () => {
    ui2.destroi(); escuta.liga = 0; guarda.clear();
    const d3 = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c.base + '/computador', pretendToBeVisual: true }).window.document;
    const ui3 = await criaAssistente({ ...opc2, documento: d3, celular: true }).inicia();
    await espera(900); assert.equal(escuta.liga, 0, 'desligada por padrão também no celular');
    d3.querySelector('.ia-globo').click();
    await ate(() => d3.querySelector('#ia-chamada'));
    assert.match(d3.querySelector('.ia-corpo').textContent, /38 MB[\s\S]*Wi-Fi[\s\S]*bateria/);
    const cx = d3.querySelector('#ia-chamada'); cx.checked = true; cx.dispatchEvent(new dom2.window.Event('change'));
    await ate(() => escuta.liga >= 1);
    ui3.destroi();
  });

  await c.fecha();
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  process.exit(falhas ? 1 : 0);
})();
