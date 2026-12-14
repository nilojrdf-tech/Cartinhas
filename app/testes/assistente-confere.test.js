'use strict';
/* Conferência dos números que o assistente fala (plano 3.6): o que foi dito contra o que o motor calculou.
   Função pura: sem rede, sem banco.

   Rodar:  node testes/assistente-confere.test.js */

const assert = require('node:assert');
const { confere, esperadoDe, numerosPorExtenso, normaliza } = require('../lib/assistente-confere');

let ok = 0, falhas = 0;
function caso(nome, fn) {
  try { fn(); ok++; console.log('  ok    ' + nome); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

const ESP = { datas: [{ dia: 6, mes: 7, ano: 2027 }, { dia: 25, mes: 7, ano: 2027 }], diasFerias: 20, diasFora: 23, diasVendidos: 0, periodos: 1 };
const estado = (fala, esp = ESP) => confere(esp, fala).estado;

console.log('Conferência da fala do assistente');

caso('números por extenso viram algarismos (inclusive anos e "e")', () => {
  const f = (t) => numerosPorExtenso(normaliza(t));
  assert.equal(f('vinte e três dias'), '23 dias');
  assert.equal(f('dois mil e vinte e sete'), '2027');
  assert.equal(f('seis de julho'), '6 de julho');
  assert.equal(f('primeiro de julho'), '1 de julho');
  assert.equal(f('cento e vinte dias'), '120 dias');
  assert.equal(f('férias e vinte dias fora'), 'ferias e 20 dias fora');
  assert.equal(f('trinta e um dias'), '31 dias');
});

caso('a frase exata do motor confere', () => {
  assert.equal(estado('A melhor opção é de 6 de julho de 2027 a 25 de julho de 2027: 20 dias de férias e 23 dias fora.'), 'ok');
});

caso('a mesma frase falada por extenso confere', () => {
  assert.equal(estado('A melhor opção é de seis de julho de dois mil e vinte e sete a vinte e cinco de julho de dois mil e vinte e sete: vinte dias de férias e vinte e três dias fora.'), 'ok');
});

caso('forma abreviada de intervalo no mesmo mês confere', () => {
  assert.equal(estado('Fica de 6 a 25 de julho, com 20 dias de férias e 23 dias fora.'), 'ok');
});

caso('troca entre dias de férias e dias fora é divergência (lista solta de números não pegaria)', () => {
  const r = confere(ESP, 'A melhor opção é de 6 de julho de 2027 a 25 de julho de 2027: 23 dias de férias e 20 dias fora.');
  assert.equal(r.estado, 'divergente');
  assert.ok(r.achados.some((a) => a.campo === 'dias de ferias' && a.situacao === 'diferente'));
  assert.ok(r.achados.some((a) => a.campo === 'dias fora' && a.situacao === 'diferente'));
});

caso('ano errado é divergência', () => {
  assert.equal(estado('A melhor opção é de 6 de julho de 2028 a 25 de julho de 2028: 20 dias de férias e 23 dias fora.'), 'divergente');
});

caso('dia de início trocado: não confere (a data esperada não aparece)', () => {
  assert.notEqual(estado('A melhor opção é de 8 de julho de 2027 a 25 de julho de 2027: 20 dias de férias e 23 dias fora.'), 'ok');
});

caso('mês trocado: não confere', () => {
  assert.notEqual(estado('A melhor opção é de 6 de agosto de 2027 a 25 de agosto de 2027: 20 dias de férias e 23 dias fora.'), 'ok');
});

caso('número de dias de férias diferente é divergência', () => {
  assert.equal(estado('É de 6 de julho de 2027 a 25 de julho de 2027: 21 dias de férias e 23 dias fora.'), 'divergente');
});

caso('frase que não dá para interpretar fica "não conferida", nunca "ok"', () => {
  assert.equal(estado('Encontrei uma boa opção para você em julho, com bastante tempo fora.'), 'nao_conferida');
  assert.equal(estado(''), 'nao_conferida');
  assert.equal(estado('   '), 'nao_conferida');
});

caso('omitir um campo que se esperava é "não conferida"', () => {
  assert.equal(estado('É de 6 de julho de 2027 a 25 de julho de 2027, com 20 dias de férias.'), 'nao_conferida');
});

caso('venda e número de períodos são conferidos quando existem', () => {
  const esp = { datas: [{ dia: 6, mes: 7, ano: 2027 }], diasFerias: 20, diasFora: 23, diasVendidos: 10, periodos: 2 };
  assert.equal(estado('A melhor opção é começando em 6 de julho de 2027: 20 dias de férias e 23 dias fora, vendendo 10 dias, em 2 períodos.', esp), 'ok');
  assert.equal(estado('A melhor opção é começando em 6 de julho de 2027: 20 dias de férias e 23 dias fora, vendendo 5 dias, em 2 períodos.', esp), 'divergente');
  assert.equal(estado('A melhor opção é começando em 6 de julho de 2027: 20 dias de férias e 23 dias fora, vendendo 10 dias, em 3 períodos.', esp), 'divergente');
});

caso('"16 de julho" não vale como "6 de julho"', () => {
  assert.notEqual(estado('É de 16 de julho de 2027 a 25 de julho de 2027: 20 dias de férias e 23 dias fora.'), 'ok');
});

caso('esperadoDe monta o esperado a partir do resultado do motor (busca e validação válida)', () => {
  const busca = { frase: 'f', opcoes: [{ id: 'op1', diasDeFerias: 20, diasFora: 23, diasVendidos: 0, periodos: [{ inicio: '2027-07-06', fim: '2027-07-25', dias: 20, fora: 23, principal: true }] }] };
  const e = esperadoDe('buscar', busca);
  assert.equal(e.diasFerias, 20); assert.equal(e.diasFora, 23); assert.equal(e.datas.length, 2); assert.equal(e.periodos, 1);
  const v = esperadoDe('validar', { vale: true, inicio: '2027-07-06', fim: '2027-07-25', dias: 20, fora: 23, frase: 'Pode: ...' });
  assert.deepEqual(v.datas.map((d) => d.dia), [6, 25]);
  assert.equal(esperadoDe('validar', { vale: false, motivos: ['DATA_PASSADA'], frase: 'x' }), null);
  assert.equal(esperadoDe('buscar', { opcoes: [], frase: 'x' }), null);
  assert.equal(esperadoDe('situacao', { frase: 'x' }), null);
});

caso('com vários períodos, só o início do principal é conferido', () => {
  const busca = { frase: 'f', opcoes: [{ id: 'op1', diasDeFerias: 30, diasFora: 33, diasVendidos: 0, periodos: [
    { inicio: '2027-07-06', fim: '2027-07-20', dias: 15, fora: 17, principal: true }, { inicio: '2027-12-01', fim: '2027-12-15', dias: 15, fora: 17, principal: false }] }] };
  const e = esperadoDe('buscar', busca);
  assert.equal(e.datas.length, 1); assert.equal(e.periodos, 2);
});

console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
process.exit(falhas ? 1 : 0);
