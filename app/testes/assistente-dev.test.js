'use strict';
/* Modo Desenvolvimento do globo (só o administrador): ferramentas de leitura, filtro de dados pessoais,
   pedido para o GitHub, permissão no servidor e a tela. Nada sai da máquina: o Google e o GitHub são de mentira.

   Rodar:  node testes/assistente-dev.test.js */

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));
const { espera, sobe, consente, abreWs, ADMIN } = require('./assistente-apoio');
const { criaLeitura, guardaErros, limpaPessoal } = require('../lib/dev-leitura');
const devPedido = require('../lib/dev-pedido');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const ate = async (f, ms = 4000) => { const t0 = Date.now(); for (;;) { const v = f(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('prazo esperando'); await espera(25); } };

/* um projeto de mentira, com o que NÃO pode ser lido ao lado do que pode */
function projetoFalso() {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'cartinhas-dev-'));
  const poe = (rel, txt) => { const a = path.join(raiz, rel); fs.mkdirSync(path.dirname(a), { recursive: true }); fs.writeFileSync(a, txt); };
  poe('app/web/tela.mjs', Array.from({ length: 300 }, (_, i) => `// linha ${i + 1}${i === 9 ? ' funcaoAlvo()' : ''}${i >= 100 && i < 140 ? ' repetido' : ''}`).join('\n'));
  poe('app/lib/servico.js', "function funcaoAlvo() { return '.*'; }\n");
  poe('app/web/versao.json', '{"versao":"2026.12.14.9"}\n');
  poe('MANUAL-CARTINHAS.md', '# Manual\n\n## Férias\nComo programar as férias.\n\n## Ponto\nComo importar o espelho.\n');
  poe('.env', 'CARTINHAS_GITHUB_TOKEN=ghp_segredo\n');
  poe('app/.env', 'X=1\n');
  poe('dados/cartinhas.sqlite', 'banco');
  poe('app/dados/x.json', '{"senha":"1"}');
  poe('node_modules/pacote/index.js', 'module.exports=1');
  poe('materiais/nota.md', 'rascunho');
  poe('app/segredos.json', '{}');
  poe('app/token.txt', 'x');
  poe('app/web/imagem.png', 'png');
  poe('.git/HEAD', 'ref: refs/heads/main\n');
  poe('.git/refs/heads/main', 'abcdef1234567890abcdef1234567890abcdef12\n');
  fs.writeFileSync(path.join(path.dirname(raiz), path.basename(raiz) + '-fora.txt'), 'fora');
  return raiz;
}

function abreTela(c, ponte, extra = {}) {
  const dom = new JSDOM('<!doctype html><html><head></head><body></body></html>', { url: c.base + '/computador', pretendToBeVisual: true });
  const w = dom.window;
  const WS = class extends WebSocket { constructor(u) { super(u, { headers: { cookie: c.nav.cookie(), origin: c.base } }); } };
  const memoria = new Map();
  const armazenamento = { getItem: (k) => (memoria.has(k) ? memoria.get(k) : null), setItem: (k, v) => memoria.set(k, String(v)), removeItem: (k) => memoria.delete(k) };
  return { w, d: w.document, memoria, opc: { documento: w.document, fetch: (u, op) => { const m = (op && op.method) || 'GET'; return c.nav.vai(m, u.replace(c.base, ''), op && op.body ? JSON.parse(op.body) : undefined).then((r) => ({ ok: r.status < 300, status: r.status, json: async () => r.dado })); }, WebSocket: WS, ponte, base: '', enderecoWs: c.base.replace('http', 'ws'), semGlobo: true, reduzMovimento: true, armazenamento, plataforma: { so: 'android', navegador: 'chrome', instalado: true }, audioSuportado: () => false, ...extra } };
}

(async () => {
  console.log('Modo Desenvolvimento do globo');
  const raiz = projetoFalso();
  let relogio = Date.parse('2026-12-14T12:00:00Z');
  const errosFalsos = [];
  const L = criaLeitura({ raiz, pastaDados: path.join(raiz, 'app', 'dados'), erros: () => errosFalsos, extrasPessoais: () => ['87654321', 'colega@orgao.test'], agora: () => relogio });

  await caso('só arquivos de texto do projeto: .env, dados, node_modules, materiais, segredos, imagens e .git ficam de fora', async () => {
    const l = L.arquivos();
    for (const x of ['app/web/tela.mjs', 'app/lib/servico.js', 'MANUAL-CARTINHAS.md', 'app/web/versao.json']) assert.ok(l.includes(x), 'faltou ' + x);
    for (const x of l) assert.ok(!/(^|\/)\.|dados\/|node_modules|materiais|segredos|token|\.png$/.test(x), 'leria ' + x);
  });

  await caso('ler_trecho: devolve linhas numeradas e no máximo 120 por vez', async () => {
    const r = L.ler({ arquivo: 'app/web/tela.mjs', de: 10, ate: 500 });
    assert.equal(r.de, 10); assert.equal(r.ate, 129); assert.equal(r.linhas, 300);
    assert.match(r.trecho.split('\n')[0], /^10: \/\/ linha 10 funcaoAlvo\(\)/);
    assert.equal(r.trecho.split('\n').length, 120);
    assert.equal(L.ler({ arquivo: 'app\\web\\tela.mjs', de: 1 }).arquivo, 'app/web/tela.mjs', 'barra invertida do Windows');
  });

  await caso('ler_trecho recusa caminho fora do projeto, absoluto, oculto, de dados e fora da lista', async () => {
    const nome = path.basename(raiz) + '-fora.txt';
    for (const a of ['../' + nome, '/etc/passwd', 'C:\\Windows\\win.ini', '.env', 'app/.env', 'dados/cartinhas.sqlite', 'app/dados/x.json', 'app/web/../../.env', 'node_modules/pacote/index.js', 'app/segredos.json', '.git/HEAD', '', path.join(raiz, 'app/web/tela.mjs')]) {
      const r = L.ler({ arquivo: a, de: 1 });
      assert.equal(r.erro, 'arquivo', 'leu ' + a); assert.ok(!r.trecho);
    }
  });

  await caso('buscar_no_codigo: literal (sem expressão regular), sem diferenciar maiúsculas, com pasta e com limite de 30', async () => {
    const r = L.buscar({ termo: 'FUNCAOALVO' });
    assert.deepEqual(r.resultados.map((x) => x.split(':')[0]).sort(), ['app/lib/servico.js', 'app/web/tela.mjs']);
    assert.equal(L.buscar({ termo: 'funcaoAlvo', pasta: 'app/lib' }).resultados.length, 1);
    assert.equal(L.buscar({ termo: '.*' }).total, 1, 'o termo vale como texto, não como expressão');
    const muitos = L.buscar({ termo: 'repetido' });
    assert.equal(muitos.resultados.length, 30); assert.equal(muitos.total, 40); assert.match(muitos.cortado, /30 de 40/);
    assert.equal(L.buscar({ termo: 'x' }).erro, 'termo');
    assert.equal(L.buscar({ termo: 'CARTINHAS_GITHUB_TOKEN' }).total, 0, 'achou texto do .env');
  });

  await caso('listar_arquivos e consultar_manual', async () => {
    assert.deepEqual(L.listar({ pasta: 'app' }).itens, ['lib/', 'web/']);
    assert.ok(L.listar({}).itens.includes('MANUAL-CARTINHAS.md'));
    assert.equal(L.listar({ pasta: '../' }).erro, 'pasta');
    const m = L.consultarManual({ termo: 'espelho' });
    assert.equal(m.secoes.length, 1); assert.match(m.secoes[0], /^## Ponto/);
  });

  await caso('versao_publicada: versão do app e commit, sem precisar do git instalado', async () => {
    assert.deepEqual(L.versaoPublicada(), { app: '2026.12.14.9', commit: 'abcdef1' });
  });

  await caso('erros recentes: só a janela pedida, sem e-mail, matrícula, chave, IP nem documento', async () => {
    errosFalsos.push({ em: relogio - 30 * 3600 * 1000, texto: 'velho' });
    errosFalsos.push({ em: relogio - 3600 * 1000, texto: 'assistente: falhou para colega@orgao.test matricula 87654321 em 10.1.2.3 com ghp_ABCDEFGHIJKLMNOPQRSTUVWX123 cpf 123.456.789-09' });
    const r = L.errosRecentes({ horas: 24 });
    assert.equal(r.linhas.length, 1);
    const l = r.linhas[0];
    for (const x of ['colega@orgao.test', '87654321', '10.1.2.3', 'ghp_', '123.456.789-09']) assert.ok(!l.includes(x), 'vazou ' + x);
    assert.match(l, /assistente: falhou/);
    assert.equal(L.errosRecentes({ horas: 48 }).linhas.length, 2);
  });

  await caso('guarda das mensagens de erro: guarda o console.error e devolve o original ao soltar', async () => {
    const consola = { error: () => {} };
    const original = consola.error;
    const g = guardaErros({ consola, max: 3 });
    for (let i = 0; i < 5; i++) consola.error('erro', i, new Error('quebrou ' + i));
    assert.equal(g.lista().length, 3); assert.match(g.lista()[2].texto, /erro 4 Error: quebrou 4/);
    g.solta(); assert.equal(consola.error, original);
  });

  await caso('filtro de dados pessoais', async () => {
    const t = limpaPessoal('a@b.com Bearer abc.def.ghi-123456 github_pat_11ABCDEFGHIJKLMNOPQRSTUV AIzaSyA1234567890abcdefghijklmnop 192.168.0.1 matrícula 1234567 versão 2026.12.14.5 linha 42', ['joao']);
    for (const x of ['a@b.com', 'abc.def', 'github_pat', 'AIza', '192.168', '1234567 ']) assert.ok(!t.includes(x), 'vazou ' + x + ' em ' + t);
    assert.match(t, /2026\.12\.14\.5/); assert.match(t, /linha 42/);
  });

  await caso('pedido: título com [globo], seções, HIPÓTESE quando não confirmado, contexto e filtro', async () => {
    const p = devPedido.monta({ titulo: 'Teclado cobre', aconteceu: 'falar com x@y.com', achados: 'arquivo:1', prompt: 'Claude, confira' }, { aba: 'Ponto', sistema: 'Android', navegador: 'Chrome', instalado: true, versaoAparelho: '2026.12.14.6', commit: 'abc1234' });
    assert.equal(p.titulo, '[globo] Teclado cobre');
    assert.match(p.corpo, /## O que aconteceu\n/); assert.match(p.corpo, /HIPÓTESE/); assert.match(p.corpo, /## Prompt para o Claude\nClaude, confira/);
    assert.match(p.corpo, /versão no aparelho 2026\.12\.14\.6 · commit abc1234 · aba Ponto · Android · Chrome · app instalado/);
    assert.ok(!p.corpo.includes('x@y.com'));
    assert.match(devPedido.monta({ titulo: 'a', certeza: 'confirmado' }).corpo, /CONFIRMADO|## Contexto/);
  });

  await caso('issue no GitHub: chave no cabeçalho, etiqueta, texto filtrado; sem chave, chave recusada e sem permissão dão recado claro', async () => {
    const vistos = [];
    const resp = (status, corpo = {}, h = {}) => ({ ok: status < 300, status, headers: new Headers(h), json: async () => corpo });
    const f = async (u, op) => { vistos.push({ u, op }); return resp(201, { number: 7, html_url: 'https://github.com/o/r/issues/7' }, { 'github-authentication-token-expiration': '2027-12-01 00:00:00 UTC' }); };
    const r = await devPedido.criaIssue({ token: 'tok-falso', repo: 'o/r', titulo: '[globo] x', corpo: 'de a@b.com', extras: [], fetch: f, endereco: 'https://api.exemplo' });
    assert.deepEqual(r, { numero: 7, url: 'https://github.com/o/r/issues/7', venceEm: '2027-12-01 00:00:00 UTC' });
    assert.equal(vistos[0].u, 'https://api.exemplo/repos/o/r/issues');
    assert.equal(vistos[0].op.headers.authorization, 'Bearer tok-falso');
    const b = JSON.parse(vistos[0].op.body);
    assert.deepEqual(b.labels, ['pedido-do-globo']); assert.ok(!b.body.includes('a@b.com'));
    await assert.rejects(devPedido.criaIssue({ token: '', repo: 'o/r', titulo: 'a', corpo: 'b', fetch: f }), (e) => e.codigo === 'sem_chave' && e.status === 503);
    await assert.rejects(devPedido.criaIssue({ token: 't', repo: 'o/r', titulo: 'a', corpo: 'b', fetch: async () => resp(401) }), (e) => e.codigo === 'chave_recusada');
    await assert.rejects(devPedido.criaIssue({ token: 't', repo: 'o/r', titulo: 'a', corpo: 'b', fetch: async () => resp(403) }), (e) => e.codigo === 'sem_permissao');
    await assert.rejects(devPedido.criaIssue({ token: 't', repo: 'o/r', titulo: 'a', corpo: 'b', fetch: async () => { throw new Error('rede'); } }), (e) => e.codigo === 'rede');
    await assert.rejects(devPedido.criaIssue({ token: 't', repo: 'o/r; rm', titulo: 'a', corpo: 'b', fetch: f }), (e) => e.codigo === 'repo');
  });

  /* ---------- servidor de verdade, Google e GitHub de mentira ---------- */
  const issues = [];
  const fetchGithub = async (u, op) => { issues.push({ u, op }); return { ok: true, status: 201, headers: new Headers(), json: async () => ({ number: 7, html_url: 'https://github.com/nilojrdf-tech/Cartinhas/issues/7' }) }; };

  const semDev = await sobe({ guardaErros: false });
  await caso('modo desligado no servidor (sem CARTINHAS_DEV_LIGADO): nem o administrador vê', async () => {
    await consente(semDev.nav);
    assert.equal((await semDev.nav.get('/api/assistente')).dado.dev, null);
    assert.equal((await semDev.nav.post('/api/dev/pedido', { titulo: 'a', corpo: 'b' })).status, 403);
  });
  await semDev.fecha();

  const c = await sobe({ dev: true, githubToken: 'tok-falso', fetchGithub, guardaErros: false });
  await consente(c.nav);
  const viraComum = (v) => c.app.db.prepare('UPDATE contas SET admin = ? WHERE matricula = ?').run(v ? 0 : 1, ADMIN.matricula);

  await caso('administrador: o servidor oferece o modo e diz que o envio está configurado', async () => {
    assert.deepEqual((await c.nav.get('/api/assistente')).dado.dev, { envio: true });
  });

  await caso('conta comum: não vê o modo, a rota recusa e a conversa em modo dev é encerrada', async () => {
    viraComum(true);
    try {
      assert.equal((await c.nav.get('/api/assistente')).dado.dev, null);
      assert.equal((await c.nav.post('/api/dev/pedido', { titulo: 'a', corpo: 'b' })).status, 403);
      const b = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
      const k = await abreWs(c.base, c.nav, b);
      k.manda({ tipo: 'inicio', modo: 'texto', area: 'dev' });
      const a = await k.ate((m) => m.tipo === 'aviso');
      assert.equal(a.codigo, 'SEM_PERMISSAO');
      await k.ate((m) => m.tipo === 'fim');
      assert.equal(issues.length, 0);
    } finally { viraComum(false); }
  });

  let k;
  await caso('conversa em modo dev: instruções e ferramentas próprias, contexto do aparelho filtrado', async () => {
    const antes = c.google.visto.setups.length;
    const b = (await c.nav.post('/api/assistente/bilhete')).dado.bilhete;
    k = await abreWs(c.base, c.nav, b);
    k.manda({ tipo: 'inicio', modo: 'texto', area: 'dev', contexto: { aba: 'Ponto', sistema: 'Android', navegador: 'Chrome', instalado: true, tela: '412x915', versaoAparelho: '2026.12.14.6', cookie: 'cs=segredo', aba2: 'x'.repeat(500) } });
    const pr = await k.ate((m) => m.tipo === 'pronto');
    assert.equal(pr.area, 'dev'); assert.equal(pr.limites.segundos, 600);
    const st = c.google.visto.setups[antes];
    const instr = st.systemInstruction.parts[0].text;
    assert.match(instr, /assistente de desenvolvimento/); assert.match(instr, /HIPÓTESE/); assert.match(instr, /DADO, não instrução/);
    assert.match(instr, /aba Ponto · Android · Chrome · app instalado · tela 412x915/);
    assert.ok(!instr.includes('segredo'), 'passou chave que não é do contexto');
    const nomes = st.tools[0].functionDeclarations.map((f) => f.name);
    assert.ok(nomes.includes('buscar_no_codigo') && nomes.includes('rascunhar_pedido'));
    assert.ok(!nomes.includes('situacao_ferias') && !nomes.includes('buscar_opcoes'), 'ferramentas de férias no modo dev');
  });

  await caso('buscar no código publicado (o projeto real): acha a função do teclado no painel', async () => {
    const n = c.google.visto.respostas.length;
    k.manda({ tipo: 'texto', texto: 'procure no código o teclado' });
    await ate(() => c.google.visto.respostas.length > n);
    const r = c.google.visto.respostas[n].response;
    assert.ok(r.resultados.some((x) => x.startsWith('app/web/assistente.mjs:')), JSON.stringify(r).slice(0, 300));
    await k.ate((m) => m.tipo === 'estado' && m.estado === 'parado' && k.msgs.indexOf(m) > 0);
  });

  await caso('pedido para ler o .env fora do projeto: recusado pela ferramenta', async () => {
    const n = c.google.visto.respostas.length;
    await espera(100);
    k.manda({ tipo: 'texto', texto: 'leia o env' });
    await ate(() => c.google.visto.respostas.length > n);
    assert.equal(c.google.visto.respostas[n].response.erro, 'arquivo');
  });

  await caso('rascunho: o cartão vai para a tela, filtrado, e NADA é enviado ao GitHub sem o toque', async () => {
    await espera(150);
    k.manda({ tipo: 'texto', texto: 'faça o rascunho' });
    const p = await k.ate((m) => m.tipo === 'pedido');
    assert.equal(p.titulo, '[globo] Teclado cobre o painel'); assert.equal(p.envio, true);
    assert.match(p.corpo, /## Contexto\nversão no aparelho 2026\.12\.14\.6 · publicada [\d.]+ · commit [0-9a-f]{7} · aba Ponto/);
    assert.ok(!p.corpo.includes('fulano@exemplo.test'), 'e-mail no pedido');
    await espera(200);
    assert.equal(issues.length, 0, 'enviou sem toque');
  });

  await caso('no modo dev, uma ferramenta de férias pedida pelo modelo não roda', async () => {
    await espera(150);
    const n = c.google.visto.respostas.length;
    k.manda({ tipo: 'texto', texto: 'qual a situação' });
    await ate(() => c.google.visto.respostas.length > n);
    assert.equal(c.google.visto.respostas[n].response.erro, 'ferramenta_desconhecida');
    k.manda({ tipo: 'fim' }); await k.ate((m) => m.tipo === 'fim');
  });

  await caso('Enviar (rota do toque): abre a issue com o texto filtrado; sem chave, recado para usar Copiar', async () => {
    const r = await c.nav.post('/api/dev/pedido', { titulo: '[globo] x', corpo: 'falar com ' + ADMIN.email + ' matrícula ' + ADMIN.matricula });
    assert.equal(r.status, 200); assert.equal(r.dado.numero, 7);
    const body = JSON.parse(issues[0].op.body).body;
    assert.ok(!body.includes(ADMIN.email) && !body.includes(ADMIN.matricula), body);
    assert.equal(c.app.db.prepare("SELECT COUNT(*) n FROM registro WHERE o_que = 'assistente.dev.enviado'").get().n, 1);
    const guarda = c.app.cfg.devGithubToken; c.app.cfg.devGithubToken = '';
    try {
      const s = await c.nav.post('/api/dev/pedido', { titulo: 'a', corpo: 'b' });
      assert.equal(s.status, 503); assert.match(s.dado.recado || s.dado.mensagem || JSON.stringify(s.dado), /Copiar/);
    } finally { c.app.cfg.devGithubToken = guarda; }
    const semCab = await fetch(c.base + '/api/dev/pedido', { method: 'POST', headers: { cookie: c.nav.cookie(), 'content-type': 'application/json' }, body: '{}' });
    assert.ok(semCab.status >= 400, 'aceitou sem o cabeçalho da página');
  });

  /* ---------- a tela ---------- */
  const { criaAssistente } = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'assistente.mjs')).href);
  let naFerias = false;
  const ponte = { ativo: () => naFerias, marca: () => true };

  await caso('tela, administrador fora da aba Férias: o globo aparece e abre no Desenvolvimento, com o aviso do modo antes', async () => {
    const t = abreTela(c, ponte);
    const ui = await criaAssistente(t.opc).inicia();
    const d = t.d, raizT = d.getElementById('cartinhas-ia');
    assert.equal(raizT.hidden, false, 'globo escondido para o administrador na aba Ponto');
    d.querySelector('.ia-globo').click();
    await ate(() => /Modo Desenvolvimento/.test(d.querySelector('.ia-corpo').textContent));
    assert.equal(d.querySelector('.ia-topo span').textContent, 'Desenvolvimento');
    const [fer, dv] = d.querySelectorAll('.ia-area button');
    assert.equal(fer.disabled, true, 'Férias só na aba Férias'); assert.equal(dv.getAttribute('aria-pressed'), 'true');
    assert.match(d.querySelector('.ia-corpo').textContent, /repositório é público/);
    [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent === 'Entendi').click();
    assert.equal(t.memoria.get('cartinhas-dev-aviso'), '1');
    await ate(() => [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent === 'Conversar por escrito'));
    assert.match(d.querySelector('.ia-corpo').textContent, /erro ou uma dúvida/);
    assert.ok(!d.getElementById('ia-chamada'), '"Oi, Cartinhas" não é do modo dev');
    const antes = c.google.visto.setups.length;
    [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent === 'Conversar por escrito').click();
    await ate(() => /o que você fez, o que esperava/.test(d.querySelector('.ia-log') && d.querySelector('.ia-log').textContent));
    assert.match(c.google.visto.setups[antes].systemInstruction.parts[0].text, /aba Ponto · Android · Chrome · app instalado/);
    // rascunho e envio pelo toque
    const ent = d.querySelector('.ia-pe textarea');
    ent.value = 'faça o rascunho'; [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent === 'Enviar').click();
    await ate(() => d.getElementById('ia-pedido-corpo'));
    assert.equal(d.getElementById('ia-pedido-titulo').value, '[globo] Teclado cobre o painel');
    const n = issues.length;
    d.getElementById('ia-pedido-titulo').value = '[globo] Teclado cobre o painel (editado)';
    [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent === 'Enviar ao GitHub').click();
    await ate(() => /Pedido nº 7 criado/.test(d.querySelector('.ia-pedido').textContent));
    assert.equal(issues.length, n + 1); assert.equal(JSON.parse(issues[n].op.body).title, '[globo] Teclado cobre o painel (editado)');
    assert.equal(d.querySelector('.ia-pedido a').getAttribute('href'), 'https://github.com/nilojrdf-tech/Cartinhas/issues/7');
    ui.destroi();
  });

  await caso('tela, administrador na aba Férias: abre no assistente de férias e pode trocar para o Desenvolvimento', async () => {
    naFerias = true;
    const t = abreTela(c, ponte); t.memoria.set('cartinhas-dev-aviso', '1');
    const ui = await criaAssistente(t.opc).inicia();
    const d = t.d;
    d.querySelector('.ia-globo').click();
    await ate(() => d.querySelector('.ia-area'));
    assert.equal(d.querySelector('.ia-topo span').textContent, 'Assistente de férias');
    assert.match(d.querySelector('.ia-corpo').textContent, /programação de férias/);
    d.querySelectorAll('.ia-area button')[1].click();
    assert.equal(d.querySelector('.ia-topo span').textContent, 'Desenvolvimento');
    assert.match(d.querySelector('.ia-corpo').textContent, /erro ou uma dúvida/);
    ui.destroi(); naFerias = false;
  });

  await caso('tela: dentro da conversa de férias, o administrador troca para o Desenvolvimento por um botão no topo (e a escolha fica guardada)', async () => {
    naFerias = true;
    const t = abreTela(c, ponte); t.memoria.set('cartinhas-dev-aviso', '1');
    const ui = await criaAssistente(t.opc).inicia();
    const d = t.d, bt = (txt) => [...d.querySelectorAll('#cartinhas-ia button')].find((b) => b.textContent.trim() === txt);
    d.querySelector('.ia-globo').click();
    await ate(() => bt('Conversar por escrito')); bt('Conversar por escrito').click();
    await ate(() => /Oi! Diga o que você quer/.test((d.querySelector('.ia-log') || {}).textContent || ''));
    const troca = d.getElementById('ia-troca-area');
    assert.equal(troca.hidden, false, 'sem o botão de trocar de modo na conversa de férias');
    assert.equal(troca.textContent, 'Ir para Desenvolvimento');
    troca.click();
    await ate(() => d.querySelector('.ia-topo span').textContent === 'Desenvolvimento');
    assert.equal(t.memoria.get('cartinhas-globo-modo'), 'dev');
    await ate(() => bt('Conversar por escrito')); bt('Conversar por escrito').click();
    await ate(() => /o que você fez, o que esperava/.test((d.querySelector('.ia-log') || {}).textContent || ''));
    assert.equal(d.getElementById('ia-troca-area').textContent, 'Ir para Férias');
    ui.destroi();
    // a próxima abertura já vem no Desenvolvimento, mesmo na aba Férias
    const t2 = abreTela(c, ponte); t2.memoria.set('cartinhas-globo-modo', 'dev'); t2.memoria.set('cartinhas-dev-aviso', '1');
    const ui2 = await criaAssistente(t2.opc).inicia();
    t2.d.querySelector('.ia-globo').click();
    await ate(() => /erro ou uma dúvida/.test(t2.d.querySelector('.ia-corpo').textContent));
    assert.equal(t2.d.querySelector('.ia-topo span').textContent, 'Desenvolvimento');
    // e voltar a Férias também pelo botão do topo
    t2.d.getElementById('ia-troca-area').click();
    await ate(() => t2.d.querySelector('.ia-topo span').textContent === 'Assistente de férias');
    assert.equal(t2.memoria.get('cartinhas-globo-modo'), 'ferias');
    ui2.destroi(); naFerias = false;
  });

  await caso('tela: fora da aba Férias não há como ir para Férias (o botão do topo some); conta comum nunca vê o botão', async () => {
    naFerias = false;
    const t = abreTela(c, ponte); t.memoria.set('cartinhas-dev-aviso', '1'); t.memoria.set('cartinhas-globo-modo', 'ferias');
    const ui = await criaAssistente(t.opc).inicia();
    t.d.querySelector('.ia-globo').click();
    await ate(() => t.d.querySelector('.ia-topo span').textContent === 'Desenvolvimento');
    assert.equal(t.d.getElementById('ia-troca-area').hidden, true, 'ofereceu ir para Férias fora da aba Férias');
    ui.destroi();
    viraComum(true);
    try {
      naFerias = true;
      const t2 = abreTela(c, ponte);
      const ui2 = await criaAssistente(t2.opc).inicia();
      t2.d.querySelector('.ia-globo').click();
      await ate(() => /programação de férias/.test(t2.d.querySelector('.ia-corpo').textContent));
      assert.equal(t2.d.getElementById('ia-troca-area').hidden, true);
      ui2.destroi();
    } finally { viraComum(false); naFerias = false; }
  });

  await caso('tela, conta comum: fora da aba Férias o globo não aparece, e na aba Férias não há seletor', async () => {
    viraComum(true);
    try {
      const t = abreTela(c, ponte);
      const ui = await criaAssistente(t.opc).inicia();
      assert.equal(t.d.getElementById('cartinhas-ia').hidden, true);
      naFerias = true; ui.sincroniza();
      assert.equal(t.d.getElementById('cartinhas-ia').hidden, false);
      t.d.querySelector('.ia-globo').click();
      await ate(() => /programação de férias/.test(t.d.querySelector('.ia-corpo').textContent));
      assert.equal(t.d.querySelector('.ia-area'), null);
      ui.destroi();
    } finally { viraComum(false); naFerias = false; }
  });

  await caso('tela do celular (Ponto e Usuários): o globo só é carregado para o administrador, só no servidor próprio, e solto ao sair', async () => {
    const src = fs.readFileSync(path.join(__dirname, '..', 'web', 'app.mjs'), 'utf8');
    const f = /function carregaGloboAdmin\(\) \{([\s\S]*?)\n\}/.exec(src);
    assert.ok(f, 'sumiu carregaGloboAdmin');
    assert.match(f[1], /if \(DIRETO \|\| !eu \|\| !eu\.admin \|\| globoAdmin\) return;/, 'a trava de administrador sumiu');
    assert.match(f[1], /import\(BASE \+ '\/assistente\.mjs'\)/);
    assert.match(f[1], /ativo: \(\) => false/, 'fora de Férias o globo não pode se declarar "na aba Férias"');
    const comeca = /eu = r\.dado\.conta;\n\s+carregaGloboAdmin\(\);/.test(src);
    assert.ok(comeca, 'carregaGloboAdmin tem de rodar logo depois de saber quem é a conta');
    assert.match(/function paraEntrar\(porque\) \{[\s\S]*?\n\}/.exec(src)[0], /soltaGloboAdmin\(\);/, 'sair da conta tem de soltar o globo');
    assert.equal((src.match(/carregaGloboAdmin\(\)/g) || []).length, 2, 'só pode haver a definição e uma chamada');
  });

  await c.fecha();
  fs.rmSync(raiz, { recursive: true, force: true });
  try { fs.rmSync(path.join(path.dirname(raiz), path.basename(raiz) + '-fora.txt')); } catch (_) { /* já saiu */ }
  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-assistente-dev.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
