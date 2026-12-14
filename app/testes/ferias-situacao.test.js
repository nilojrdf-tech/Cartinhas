'use strict';
/* O que o assistente diz do saldo (situacao): o período certo e a frase certa.

   Rodar:  node testes/ferias-situacao.test.js
*/

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { CENARIOS, HOJE, plano, ciclo, per } = require('./ferias-cenarios');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const obs = await fn(); ok++; R.push({ nome, ok: true, obs: obs || '' }); console.log('  ok    ' + nome + (obs ? '  [' + obs + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}
const clone = (x) => JSON.parse(JSON.stringify(x));

/* admissão 02/03/2020, hoje 13/12/2026: o período de agora (aquisitivo 2025) já foi todo tirado em
   maio e junho; o próximo (aquisitivo 2026) ainda está sendo adquirido até 01/03/2027. */
const TUDO_TIRADO = { ferias: plano({ ciclos: { '2025-03-02': ciclo({ periodos: [per('p1', '2026-05-04', '2026-06-02', 'usufruido', { origem: 'relatorio', confirmado: true })] }) } }), months: {} };

(async () => {
  const ops = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'ferias-operacoes.mjs')).href);
  const sit = (cen, entrada) => ops.situacao({ ferias: clone(cen.ferias), months: clone(cen.months), hoje: HOJE, dispensas: {} }, entrada);

  await caso('com saldo no período de agora: fala dele, como antes', async () => {
    const r = sit(CENARIOS.sem_ciclo_gravado, { campos: ['saldo', 'ciclo'] });
    assert.strictEqual(r.ciclo.chave, '2025-03-02');
    assert.strictEqual(r.saldo.livre, 30); assert.ok(!('adquirido' in r.saldo));
    assert.ok(r.frase.startsWith('Você tem 30 dias livres de 30.'), r.frase);
  });

  await caso('período de agora todo tirado: não diz que há 30 dias livres', async () => {
    const r = sit(TUDO_TIRADO, { campos: ['saldo', 'ciclo'] });
    assert.strictEqual(r.ciclo.chave, '2026-03-02');
    assert.strictEqual(r.saldo.adquirido, false); assert.strictEqual(r.saldo.completaEm, '2027-03-01');
    assert.ok(!/Você tem 30/.test(r.frase), r.frase);
    assert.ok(r.frase.includes('No período de agora, para tirar até 1 de março de 2027, você não tem mais dias livres: os 30 já foram usados ou marcados.'), r.frase);
    assert.ok(r.frase.includes('ainda está adquirindo esse direito: ele fica completo em 1 de março de 2027.'), r.frase);
    return r.frase;
  });

  await caso('período que nem começou não conta como "outro período com saldo"', async () => {
    const r = sit(TUDO_TIRADO, { campos: ['saldo'] });
    assert.ok(!('outrosCiclos' in r), 'outrosCiclos = ' + r.outrosCiclos);
  });

  await caso('pedir um período futuro pela data: SEM_CICLO', async () => {
    const r = sit(TUDO_TIRADO, { campos: ['saldo'], ciclo: '2027-03-02' });
    assert.strictEqual(r.erro, 'SEM_CICLO');
  });

  await caso('pedir o período de agora pela data: diz que não sobrou nada', async () => {
    const r = sit(TUDO_TIRADO, { campos: ['saldo'], ciclo: '2025-03-02' });
    assert.strictEqual(r.saldo.livre, 0);
    assert.ok(r.frase.startsWith('Você tem 0 dias livres de 30, com 30 já usados ou marcados.'), r.frase);
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-ferias-situacao.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
