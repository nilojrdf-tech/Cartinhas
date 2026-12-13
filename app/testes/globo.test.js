'use strict';
/* Globo: o desenho em JavaScript igual aos quadros que o Atlas gera (referência gravada uma vez por
   materiais/fase4/gera-globo.py), mais a animação e o formato das texturas.

   Rodar:  node testes/globo.test.js */

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const assert = require('node:assert');
const { pathToFileURL } = require('node:url');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const o = await fn(); ok++; R.push({ nome, ok: true, obs: o || '' }); console.log('  ok    ' + nome + (o ? '  [' + o + ']' : '')); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

(async () => {
  console.log('Globo');
  const G = await import(pathToFileURL(path.join(__dirname, '..', 'web', 'globo.mjs')).href);
  const bruto = zlib.gunzipSync(fs.readFileSync(path.join(__dirname, '..', 'web', 'globo-texturas.bin.gz')));
  const tex = G.leTexturas(bruto);
  const ref = JSON.parse(fs.readFileSync(path.join(__dirname, 'globo-referencia.json'), 'utf8'));

  await caso('as texturas têm o formato esperado (1024 x 512) e valores entre 0 e 1', async () => {
    assert.equal(tex.w, 1024); assert.equal(tex.h, 512);
    for (const v of [tex.cor, tex.nuvens, tex.mar]) { let mn = 1, mx = 0; for (let i = 0; i < v.length; i += 97) { mn = Math.min(mn, v[i]); mx = Math.max(mx, v[i]); } assert.ok(mn >= 0 && mx <= 1); }
    assert.throws(() => G.leTexturas(Buffer.from('lixo lixo lixo')), /formato desconhecido/);
    assert.throws(() => G.leTexturas(bruto.subarray(0, 100)), /tamanho inesperado/);
  });

  for (const [d, dados] of Object.entries(ref.diametros)) {
    const globo = G.criaGlobo(tex, +d);
    await caso(`diâmetro ${d}: o lado do quadro é o do Atlas (${dados.lado})`, async () => assert.equal(globo.lado, dados.lado));
    for (const q of dados.quadros) {
      await caso(`diâmetro ${d}, "${q.nome}": igual ao quadro do Atlas, com tolerância`, async () => {
        const esperado = Buffer.from(q.bgra, 'base64');
        const meu = globo.renderiza(q.rot, q.nuv, q.glow, q.g);
        assert.equal(meu.length, esperado.length);
        let diferentes = 0, maior = 0, alfaDif = 0;
        for (let i = 0; i < meu.length; i += 4) {
          const b = esperado[i], g = esperado[i + 1], r = esperado[i + 2], a = esperado[i + 3];
          if (meu[i + 3] !== a) alfaDif++;
          const dr = Math.abs(meu[i] - r), dg = Math.abs(meu[i + 1] - g), db = Math.abs(meu[i + 2] - b);
          const m = Math.max(dr, dg, db); maior = Math.max(maior, m);
          if (m > 3) diferentes++;
        }
        const pixels = meu.length / 4;
        assert.equal(alfaDif, 0, 'a transparência da borda tem de ser idêntica');
        assert.ok(diferentes / pixels < 0.01, `${diferentes} de ${pixels} pixels diferem em mais de 3 níveis (maior diferença ${maior})`);
        return `maior diferença ${maior}, ${diferentes} fora da tolerância`;
      });
    }
  }

  await caso('nenhum canal passa da opacidade (premultiplicado) e fora da esfera é transparente', async () => {
    const g = G.criaGlobo(tex, 64), f = g.renderiza(0.4, 0.1, [1, 0.7, 0.25], 1.0);
    for (let i = 0; i < f.length; i += 4) assert.ok(f[i] <= f[i + 3] && f[i + 1] <= f[i + 3] && f[i + 2] <= f[i + 3], 'canal acima do alfa');
    assert.equal(f[3], 0); assert.equal(f[f.length - 1], 0);
    const comum = G.desmultiplica(f);
    for (let i = 0; i < comum.length; i += 4) if (comum[i + 3] === 0) assert.equal(comum[i] + comum[i + 1] + comum[i + 2], 0);
  });

  await caso('animação: gira devagar, pensando gira 4 vezes mais, o nível sobe rápido e desce devagar, a cor segue o estado', async () => {
    const a = G.animacaoInicial(); const r0 = a.rotacao;
    G.passo(a, 0.1, 'ouvindo', 0); const dOuvindo = r0 - a.rotacao;
    const b = G.animacaoInicial(); G.passo(b, 0.1, 'pensando', 0); const dPensando = r0 - b.rotacao;
    assert.ok(Math.abs(dPensando / dOuvindo - 4) < 1e-9, 'pensando devia girar 4 vezes mais');
    assert.ok(Math.abs(dOuvindo - 0.1 / 40) < 1e-12, 'uma volta em 40 s');
    const c = G.animacaoInicial(); G.passo(c, 0.05, 'falando', 1); const sobe = c.nivel;
    G.passo(c, 0.05, 'falando', 0); const desce = sobe - c.nivel;
    assert.ok(sobe > 0.5 && desce < sobe * 0.2, `sobe ${sobe}, desce ${desce}`);
    const d = G.animacaoInicial(); for (let i = 0; i < 60; i++) G.passo(d, 0.1, 'pensando', 0);
    G.CORES_ESTADO.pensando.forEach((v, i) => assert.ok(Math.abs(d.cor[i] - v) < 1e-3));
    const e = G.animacaoInicial(); G.passo(e, 5, 'ouvindo', 0);     // quadro atrasado nunca salta mais que 0,1 s
    assert.ok(Math.abs(r0 - e.rotacao - 0.1 / 40) < 1e-12);
    G.passo(e, 0.1, 'falando', 0); for (let i = 0; i < 2000; i++) G.passo(e, 0.1, 'ouvindo', 0);
    assert.ok(e.rotacao >= 0 && e.rotacao < 1 && e.nuvens >= 0 && e.nuvens < 1);
  });

  await caso('brilho do halo por estado, como no Atlas', async () => {
    assert.equal(G.brilho('falando', 0.5, 0), 0.25 + 0.75 * 0.5);
    assert.ok(Math.abs(G.brilho('ouvindo', 0, 0) - 0.30 - 0.25 * 0.5) < 1e-12);
    for (let t = 0; t < 10; t += 0.37) { const p = G.brilho('pensando', 0, t); assert.ok(p >= 0.45 - 1e-9 && p <= 0.80 + 1e-9); }
  });

  await caso('tempo de um quadro: 64 px e 200 px cabem em 30 quadros por segundo', async () => {
    const tempos = {};
    for (const d of [64, 200]) {
      const g = G.criaGlobo(tex, d); g.renderiza(0, 0, [0.3, 0.85, 1], 0.5);
      const t0 = process.hrtime.bigint(); for (let i = 0; i < 30; i++) g.renderiza(i / 30, 0, [0.3, 0.85, 1], 0.5);
      tempos[d] = Number(process.hrtime.bigint() - t0) / 1e6 / 30;
    }
    assert.ok(tempos[200] < 33, 'um quadro de 200 px levou ' + tempos[200].toFixed(1) + ' ms');
    return `64 px: ${tempos[64].toFixed(2)} ms · 200 px: ${tempos[200].toFixed(2)} ms por quadro`;
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-globo.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
