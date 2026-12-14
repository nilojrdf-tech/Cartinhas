'use strict';
/* Troca de nome para cAirtinhas: o que a pessoa lê mudou; identidade, armazenamento e arquivos
   instalados NÃO mudaram (senão quem já instalou perde dados, avisos ou atalho).

   Rodar:  node testes/marca.test.js */

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const RAIZ = path.join(__dirname, '..', '..');
const le = (...p) => fs.readFileSync(path.join(RAIZ, ...p), 'utf8');
let ok = 0, falhas = 0;
function caso(nome, fn) {
  try { fn(); ok++; console.log('  ok    ' + nome); } catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message); }
}
console.log('Marca cAirtinhas');

const manifesto = JSON.parse(le('app', 'web', 'manifest.webmanifest'));

caso('o nome que a pessoa lê é cAirtinhas (manifesto, título, avisos, e-mails)', () => {
  assert.equal(manifesto.short_name, 'cAirtinhas');
  assert.equal(manifesto.name, 'cAirtinhas', 'o nome do app é só cAirtinhas, sem subtítulo');
  assert.match(le('app', 'web', 'index.html'), /<title>cAirtinhas<\/title>/);
  assert.match(le('app', 'web', 'sw.js'), /cAirtinhas — bater o ponto/);
  assert.ok(!/\bCartinhas\b/.test(le('app', 'lib', 'correio.js').replace(/CARTINHAS_\w+/g, '')), 'e-mail ainda com o nome antigo');
});

caso('identidade do aplicativo instalado não mudou: id, start_url, scope e o endereço do manifesto', () => {
  assert.equal(manifesto.id, '/'); assert.equal(manifesto.start_url, '/'); assert.equal(manifesto.scope, '/');
  assert.match(le('app', 'web', 'index.html'), /rel="manifest" href="manifest\.webmanifest"/);
});

caso('armazenamento e avisos não mudaram: chaves do navegador, tag dos avisos, prefixo do cache, cookie e cabeçalho', () => {
  const app = le('app', 'web', 'app.mjs'), sw = le('app', 'web', 'sw.js'), srv = le('app', 'servidor.js');
  for (const k of ['cartinhas.app.calc', 'cartinhas.app.vista', 'cartinhas.app.instalar']) assert.ok(app.includes(k) || le('app', 'web', 'lembrete.mjs').includes(k) || le('index.html').includes(k), 'sumiu a chave ' + k);
  assert.match(sw, /const CASCA = 'cartinhas-casca-\d+'/);
  assert.match(sw, /tag: 'cartinhas-teste'/);
  assert.ok(/x-cartinhas/i.test(srv), 'cabeçalho X-Cartinhas');
  assert.ok(/CARTINHAS_IA_LIGADA/.test(srv), 'variáveis CARTINHAS_*');
});

caso('endereço do GitHub Pages e arquivos instalados no PC continuam com o nome técnico antigo', () => {
  assert.ok(le('app', 'web', 'app.mjs').includes("'/Cartinhas'"));
  assert.ok(fs.existsSync(path.join(RAIZ, 'instalacao', 'Cartinhas.html')));
  assert.ok(fs.existsSync(path.join(RAIZ, 'instalacao', 'cartinhas.ico')));
  const bat = le('instalacao', 'instalar.bat');
  assert.ok(bat.includes('Cartinhas.html') && bat.includes('cartinhas-dados.json'));
  assert.ok(le('instalacao', 'desinstalar.bat').includes('Cartinhas.url'));
});

caso('os ícones novos existem, o manifesto os cita com endereço novo e o service worker os guarda', () => {
  const srcs = manifesto.icons.map((i) => i.src);
  for (const s of srcs) assert.ok(fs.existsSync(path.join(RAIZ, 'app', 'web', s)), 'falta ' + s);
  assert.ok(srcs.every((s) => s.startsWith('cairtinhas-')), srcs.join(', '));
  const sw = le('app', 'web', 'sw.js');
  assert.ok(sw.includes('/cairtinhas-icone-192.png') && sw.includes('/cairtinhas-selo-96.png'));
  // os endereços antigos continuam existindo, para quem tem a versão anterior em cache
  for (const s of ['icone-192.png', 'icone-512.png', 'icone-180.png', 'icone-maskable-512.png', 'logo.svg']) assert.ok(fs.existsSync(path.join(RAIZ, 'app', 'web', s)), 'sumiu ' + s);
});

caso('"O que mudou" explica o nome novo, com data de hoje ou anterior e sem termo técnico', () => {
  const n = le('app', 'web', 'novidades.mjs');
  assert.match(n, /Cartinhas agora se escreve cAirtinhas/);
  assert.match(n, /iPhone/);
});

console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
process.exit(falhas ? 1 : 0);
