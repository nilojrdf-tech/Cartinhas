'use strict';
/* Tema: aplica o que está guardado, o toque troca e grava, "auto" volta a seguir o aparelho.
   Rodar:  node testes/tema.test.js */

const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const guardado = { 'cartinhas.app.tema': 'escuro' };
let atributo = null, clique;
const meta = { media: '(prefers-color-scheme: light)', content: '#ffcc00' };
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'web', 'tema.js'), 'utf8'), {
  localStorage: { getItem: (k) => guardado[k], setItem: (k, v) => { guardado[k] = v; } },
  document: {
    documentElement: { setAttribute: (_, v) => { atributo = v; }, removeAttribute: () => { atributo = null; } },
    querySelectorAll: (s) => (s.startsWith('meta') ? [meta] : []),
    addEventListener: (tipo, f) => { if (tipo === 'click') clique = f; },
  },
});
const toca = (t) => clique({ target: { closest: () => ({ getAttribute: () => t }) } });

assert.strictEqual(atributo, 'escuro');
assert.strictEqual(meta.content, '#6e6232');
toca('claro');
assert.strictEqual(atributo, 'claro');
assert.strictEqual(guardado['cartinhas.app.tema'], 'claro');
toca('auto');
assert.strictEqual(atributo, null);
assert.strictEqual(meta.content, '#ffcc00');
console.log('PASSOU  #01 Tema guardado, troca por toque e volta ao automático\n\nTotal: 1 · passou 1 · falhou 0');
