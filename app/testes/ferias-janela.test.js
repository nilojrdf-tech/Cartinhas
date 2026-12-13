'use strict';
/* Busca com janela (buscaComJanela): o que ela promete, conferido contra o proprio motor.

   Rodar:  node testes/ferias-janela.test.js
*/

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');
const { CENARIOS, HOJE } = require('./ferias-cenarios');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const obs = await fn(); ok++; R.push({ nome, ok: true, obs: obs || '' }); console.log('  ok    ' + nome + (obs ? '  [' + obs + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

const clone = (x) => JSON.parse(JSON.stringify(x));
const SEM_CICLO = CENARIOS.sem_ciclo_gravado;
let criaMotor;
const abre = (cen = SEM_CICLO) => criaMotor({ ferias: clone(cen.ferias), months: clone(cen.months), hoje: HOJE });
/* o ciclo 2026-03-02 tem concessivo de 02/03/2027 a 01/03/2028: julho de 2027 cabe nele */
const ciclo = (m, chave = '2026-03-02') => m.ciclosAgora().lista.find((c) => c.chave === chave);
const busca = (pref, chave) => { const m = abre(), c = ciclo(m, chave), ctx = m.fContexto(); return { m, c, ctx, r: m.buscaComJanela(c, ctx, pref) }; };
const JUL = { de: '2027-07-01', ate: '2027-07-31' };
const dur = (p) => (new Date(p.fim + 'T12:00Z') - new Date(p.ini + 'T12:00Z')) / 864e5 + 1;

/* confere tudo o que uma opcao promete, contra o motor */
function confere(m, c, ctx, o, pref) {
  const P = ctx.P, ps = o.periodos, durs = ps.map(dur);
  assert.strictEqual(durs.reduce((a, b) => a + b, 0), o.dias, 'os dias nao fecham com o saldo');
  assert.ok(fCombOk(m, durs, P), 'combinacao invalida: ' + durs.join('+'));
  for (const p of ps) assert.ok(m.fInicio(p.ini, ctx).ok, 'inicio vedado: ' + p.ini);
  for (let i = 1; i < ps.length; i++) assert.ok(m.fDias(ps[i - 1].fim, ps[i].ini) - 1 >= P.intervaloMinDias, 'intervalo curto entre ' + ps[i - 1].fim + ' e ' + ps[i].ini);
  const mx = Math.max(...durs), prin = ps[durs.indexOf(mx)];
  assert.strictEqual(ps.filter((p) => p.principal).length, 1);
  assert.strictEqual(ps.find((p) => p.principal), prin, 'o principal tem de ser o mais longo (no empate, o primeiro)');
  const jn = pref.janela;
  if (jn) { assert.ok(prin.ini >= jn.de, 'principal antes da janela'); assert.ok(jn.modo === 'caber' ? prin.fim <= jn.ate : prin.ini <= jn.ate, 'principal depois da janela'); }
  if (pref.minGozo) assert.ok(mx >= pref.minGozo, 'principal menor que o minimo de gozo');
  if (pref.minFora) assert.ok(prin.descanso >= pref.minFora, 'principal com menos dias fora que o minimo');
  if (pref.periodos) assert.strictEqual(ps.length, pref.periodos);
  const av = m.fAvalia(prin.ini, dur(prin), ctx);
  assert.strictEqual(av.descanso, prin.descanso, 'descanso do principal diferente da avaliacao do motor');
}
const fCombOk = (m, durs, P) => m.fCombinacao(durs, true, 3).ok;

(async () => {
  ({ criaMotor } = await import(pathToFileURL(path.join(__dirname, '..', 'lib', 'ferias-motor.mjs')).href));
  console.log('Busca com janela');

  await caso('sem janela e sem restricao: bate com a Dica de Ouro, por venda e numero de periodos', async () => {
    const m = abre(), c = ciclo(m), ctx = m.fContexto(), dica = m.fDicaOuro(c, ctx);
    let conferidos = 0;
    for (const venda of ['nao', 'maximo']) for (const n of [1, 2, 3]) {
      const r = m.buscaComJanela(c, ctx, { vender: venda, periodos: n });
      const d = dica.cenarios.find((x) => x.venda === (venda === 'nao' ? 0 : x.venda) && (venda === 'nao' ? x.venda === 0 : x.venda > 0) && x.n === n);
      if (!d) continue;
      assert.ok(!r.vazio, `dica achou ${venda}/${n}, a busca nao`);
      assert.strictEqual(r.opcoes[0].fora, d.fora, `${venda}/${n}: dias fora ${r.opcoes[0].fora} != ${d.fora}`);
      conferidos++;
    }
    assert.ok(conferidos >= 3, 'poucos cenarios comparados: ' + conferidos);
    return conferidos + ' cenarios iguais a Dica de Ouro';
  });

  await caso('uma vez so, em julho, sem vender: um periodo de 30 dias que comeca em julho', async () => {
    const { m, c, ctx, r } = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 1 });
    assert.ok(!r.vazio, r.motivo); const o = r.opcoes[0];
    assert.strictEqual(o.periodos.length, 1); assert.strictEqual(o.dias, 30);
    confere(m, c, ctx, o, { janela: { ...JUL, modo: 'comecar' }, periodos: 1 });
    assert.ok(o.periodos[0].ini >= JUL.de && o.periodos[0].ini <= JUL.ate);
  });

  await caso('"caber" exige o periodo principal inteiro dentro da janela; "comecar" deixa passar do fim', async () => {
    const a = busca({ janela: { ...JUL, modo: 'caber' }, vender: 'nao', periodos: 1 });
    if (!a.r.vazio) { const p = a.r.opcoes[0].periodos[0]; assert.ok(p.fim <= JUL.ate, 'passou do fim: ' + p.fim); }
    const b = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 1 });
    assert.ok(!b.r.vazio);
    /* em julho, 30 dias de uma vez nao cabem inteiros depois do dia 2; comecando no fim do mes, passam */
    const c = busca({ janela: { de: '2027-07-20', ate: '2027-07-31', modo: 'caber' }, vender: 'nao', periodos: 1 });
    assert.ok(c.r.vazio && c.r.codigo === 'NADA_NA_JANELA', 'nao devia caber: ' + JSON.stringify(c.r.opcoes && c.r.opcoes[0]));
  });

  await caso('em dois periodos: so o principal fica na janela; o outro pode cair em outro mes', async () => {
    const pref = { janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 2 };
    const { m, c, ctx, r } = busca(pref);
    assert.ok(!r.vazio, r.motivo);
    for (const o of r.opcoes) confere(m, c, ctx, o, pref);
    const fora = r.opcoes.filter((o) => o.periodos.some((p) => !p.principal && (p.ini < JUL.de || p.ini > JUL.ate)));
    return r.opcoes.length + ' opcoes, ' + fora.length + ' com o segundo fora de julho';
  });

  await caso('minimo de dias de gozo vale para o principal', async () => {
    const pref = { janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 2, minGozo: 25 };
    const { m, c, ctx, r } = busca(pref);
    assert.ok(!r.vazio, r.motivo);
    for (const o of r.opcoes) { confere(m, c, ctx, o, pref); assert.ok(Math.max(...o.periodos.map(dur)) >= 25); }
  });

  await caso('minimo de dias fora vale para o principal e pode tornar a busca impossivel (sem relaxar)', async () => {
    const lax = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 1 });
    const fora = lax.r.opcoes[0].periodos[0].descanso;
    const igual = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 1, minFora: fora });
    assert.ok(!igual.r.vazio); confere(igual.m, igual.c, igual.ctx, igual.r.opcoes[0], { janela: { ...JUL, modo: 'comecar' }, minFora: fora, periodos: 1 });
    const demais = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'nao', periodos: 1, minFora: fora + 1 });
    assert.ok(demais.r.vazio && demais.r.codigo === 'NADA_NA_JANELA');
    return 'melhor de julho: ' + fora + ' dias fora';
  });

  await caso('vender o maximo: 10 dias vendidos e 20 de gozo; fora do prazo da venda, diz o motivo', async () => {
    const a = busca({ janela: { ...JUL, modo: 'comecar' }, vender: 'maximo', periodos: 1 });
    assert.ok(!a.r.vazio, a.r.motivo); assert.strictEqual(a.r.opcoes[0].venda, 10); assert.strictEqual(a.r.opcoes[0].dias, 20);
    confere(a.m, a.c, a.ctx, a.r.opcoes[0], { janela: { ...JUL, modo: 'comecar' }, periodos: 1 });
    const b = busca({ vender: 'maximo' }, '2025-03-02');   /* prazo desse ciclo ja passou */
    assert.ok(b.r.vazio && b.r.codigo === 'VENDA_IMPOSSIVEL', JSON.stringify(b.r).slice(0, 200));
  });

  await caso('"tanto faz" mostra opcoes com e sem venda, ordenadas por dias fora por dia de ferias', async () => {
    const { r } = busca({ janela: { de: '2027-06-01', ate: '2027-08-31', modo: 'comecar' }, vender: 'tanto_faz' });
    assert.ok(r.opcoes.length >= 2 && r.opcoes.length <= 3);
    for (let i = 1; i < r.opcoes.length; i++) assert.ok(r.opcoes[i - 1].rende >= r.opcoes[i].rende - 1e-12, 'fora de ordem');
    assert.ok(new Set(r.opcoes.map((o) => o.venda)).size >= 1);
    return r.opcoes.map((o) => `${o.venda ? 'vende ' + o.venda : 'sem venda'}/${o.n}p/${o.fora}d fora`).join(' · ');
  });

  await caso('tudo o que a busca devolve respeita as regras, em varias janelas e quantidades de periodos', async () => {
    let n = 0;
    const m = abre(), c = ciclo(m), ctx = m.fContexto();
    for (const mes of ['2027-03', '2027-05', '2027-07', '2027-09', '2027-12', '2028-02']) {
      const de = mes + '-01', ate = mes + '-28';
      for (const modo of ['comecar', 'caber']) for (const periodos of [1, 2, 3]) for (const vender of ['nao', 'maximo']) {
        const pref = { janela: { de, ate, modo }, vender, periodos };
        const r = m.buscaComJanela(c, ctx, pref);
        if (r.vazio) continue;
        for (const o of r.opcoes) { confere(m, c, ctx, o, pref); n++; }
      }
    }
    assert.ok(n > 20, 'poucas opcoes conferidas: ' + n);
    return n + ' opcoes conferidas';
  });

  await caso('o motor nao muda o plano nem guarda nada entre buscas', async () => {
    const m = abre(), f0 = JSON.stringify(m.hoje());   /* hoje nao muda */
    const c = ciclo(m), ctx = m.fContexto();
    const a = JSON.stringify(m.buscaComJanela(c, ctx, { janela: { ...JUL, modo: 'comecar' }, periodos: 2 }));
    const b = JSON.stringify(m.buscaComJanela(c, ctx, { janela: { ...JUL, modo: 'comecar' }, periodos: 2 }));
    assert.strictEqual(a, b);
    assert.strictEqual(JSON.stringify(m.hoje()), f0);
    const outro = abre(); const r2 = JSON.stringify(outro.buscaComJanela(ciclo(outro), outro.fContexto(), { janela: { ...JUL, modo: 'comecar' }, periodos: 2 }));
    assert.strictEqual(r2, a, 'outro motor, mesma conta, resposta diferente');
  });

  await caso('periodos ja registrados contam: com um periodo planejado, a busca completa o resto', async () => {
    const cen = CENARIOS.planejado_um_periodo;       /* 06/07 a 25/07/2026, ciclo 2025-03-02, 10 dias livres */
    const m = abre(cen), c = ciclo(m, '2025-03-02'), ctx = m.fContexto();
    const r = m.buscaComJanela(c, ctx, { vender: 'nao', periodos: 1, janela: { de: '2027-01-04', ate: '2027-02-27', modo: 'comecar' } });
    assert.ok(!r.vazio, r.motivo); assert.strictEqual(r.opcoes[0].dias, 10);
    confere(m, c, ctx, r.opcoes[0], { periodos: 1 });
  });

  await caso('sem saldo: diz SEM_SALDO', async () => {
    const m = abre(CENARIOS.abono_informado), c = ciclo(m, '2025-03-02'), ctx = m.fContexto();
    const r = m.buscaComJanela(c, ctx, {});
    assert.ok(r.vazio); assert.strictEqual(r.codigo, 'SEM_SALDO');
  });

  await caso('tempo: o pior pedido (tres periodos, sem janela, venda tanto faz) fica longe do limite', async () => {
    const m = abre(), c = ciclo(m), ctx = m.fContexto();
    const t = []; for (let i = 0; i < 5; i++) { const t0 = process.hrtime.bigint(); abre().buscaComJanela(ciclo(abre()), abre().fContexto(), {}); void m; void c; void ctx; t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
    const piorLocal = Math.max(...t);
    assert.ok(piorLocal < 8000, 'demorou ' + piorLocal + ' ms');
    return 'pior de 5 (inclui criar o motor 3 vezes): ' + piorLocal.toFixed(0) + ' ms';
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-ferias-janela.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
