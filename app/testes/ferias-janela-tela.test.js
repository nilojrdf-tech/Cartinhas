'use strict';
/* "Buscar com preferências" na tela de Férias: abre, busca, mostra opções ou o motivo e marca.
   Rodar:  node testes/ferias-janela-tela.test.js */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { abrePagina } = require('./gera-referencia-ferias');
const { CENARIOS } = require('./ferias-cenarios');

let ok = 0, falhas = 0;
const R = [];
function caso(nome, fn) {
  try { const o = fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message); }
}
console.log('Busca com preferências na tela');
const win = abrePagina();
const ev = (s) => win.cartinhasEval(s);
const cen = CENARIOS.sem_ciclo_gravado;
ev(`ferias=${JSON.stringify(cen.ferias)};months=${JSON.stringify(cen.months)};cur=null;days=[];fMemo={};modoFerias=true;fAba='planejar';renderFerias();0`);
const doc = win.document;
const muda = (campo, v) => { const el = doc.querySelector(`[data-fpref="${campo}"]`); el.value = v; el.dispatchEvent(new win.Event('change', { bubbles: true })); };
const clica = (sel) => doc.querySelector(sel).click();

caso('o formulário aparece junto da melhor combinação, fechado', () => {
  const d = doc.getElementById('fPref'); assert.ok(d, 'sem o formulário'); assert.ok(!d.open);
  assert.ok(doc.getElementById('fBuscaJan'));
});
caso('escolher campos não perde o que foi digitado quando a tela se refaz', () => {
  muda('de', '2027-01-04'); muda('ate', '2027-01-31'); muda('vender', 'nao'); muda('periodos', '1');
  ev('renderFerias();0');
  assert.strictEqual(doc.querySelector('[data-fpref="de"]').value, '2027-01-04');
  assert.strictEqual(doc.querySelector('[data-fpref="vender"]').value, 'nao');
  assert.strictEqual(doc.querySelector('[data-fpref="periodos"]').value, '1');
});
caso('buscar mostra a opção e deixa o formulário aberto', () => {
  clica('#fBuscaJan');
  assert.ok(doc.getElementById('fPref').open, 'fechou');
  const r = doc.getElementById('fJanRes'); assert.ok(r, 'sem resultado: ' + doc.getElementById('fPref').textContent.slice(-200));
  assert.ok(/Sem vender dias · de uma vez/.test(r.textContent), r.textContent.slice(0, 200));
  assert.ok(/\/01\/2027/.test(r.textContent));
});
caso('uma janela impossível diz o motivo, sem inventar opção', () => {
  muda('de', '2027-01-25'); muda('modo', 'caber'); clica('#fBuscaJan');
  assert.ok(!doc.getElementById('fJanRes')); assert.ok(/Não há combinação/.test(doc.getElementById('fPref').textContent));
});
caso('data inicial depois da final é recusada com aviso', () => {
  muda('de', '2027-09-01'); muda('ate', '2027-08-01'); clica('#fBuscaJan');
  assert.ok(/depois da final/.test(doc.getElementById('fPref').textContent));
});
caso('"Marcar estas" põe o período no plano', () => {
  muda('de', '2027-01-04'); muda('ate', '2027-01-31'); muda('modo', 'comecar'); clica('#fBuscaJan');
  const botao = doc.querySelector('[data-fjanm="0"]'); assert.ok(botao);
  const antes = ev('JSON.stringify(ferias)');
  botao.click();
  const depois = ev('JSON.stringify(ferias)');
  assert.notStrictEqual(antes, depois, 'o plano não mudou');
  assert.ok(/2027-01/.test(depois));
});
console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
fs.writeFileSync(path.join(__dirname, 'resultado-ferias-janela-tela.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
process.exit(falhas ? 1 : 0);
