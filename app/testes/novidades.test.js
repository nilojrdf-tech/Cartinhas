'use strict';
/* Versão e "O que mudou": entradas em ordem e sem data futura, versao.json em dia com
   novidades.mjs e a tela ligada (aviso, Atualizar, O que mudou).

   Rodar:  node testes/novidades.test.js
*/

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const WEB = path.join(__dirname, '..', 'web');
const resultados = [];
const caso = async (nome, fn) => {
  try { const r = await fn(); resultados.push({ nome, ok: !!r.ok, obs: r.obs }); }
  catch (e) { resultados.push({ nome, ok: false, obs: 'erro: ' + e.message }); }
};

(async () => {
  const nov = await import(pathToFileURL(path.join(WEB, 'novidades.mjs')).href);
  const { MUDANCAS, chaveDaMudanca, VERSAO_APP } = nov;

  await caso('Entradas válidas, da mais nova para a mais velha, sem chave repetida', () => {
    const datas = MUDANCAS.map((m) => m.data);
    const chaves = MUDANCAS.map((_, i) => chaveDaMudanca(i));
    const ok = datas.every((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) &&
      JSON.stringify([...datas].sort().reverse()) === JSON.stringify(datas) &&
      JSON.stringify([...chaves].sort().reverse()) === JSON.stringify(chaves) &&
      new Set(chaves).size === chaves.length && MUDANCAS.every((m) => m.itens.length > 0);
    return { ok, obs: `${MUDANCAS.length} entradas, versão ${VERSAO_APP}` };
  });

  await caso('Nenhuma data no futuro', () => {
    const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
    const futuras = MUDANCAS.filter((m) => m.data >= amanha).map((m) => m.data);
    return { ok: !futuras.length, obs: futuras.length ? 'datas futuras: ' + futuras.join(', ') : 'todas de hoje para trás' };
  });

  await caso('A versão é a data da entrada de cima e quantas há naquele dia', () => {
    const d = MUDANCAS[0].data;
    const n = MUDANCAS.filter((m) => m.data === d).length;
    return { ok: VERSAO_APP === `${d.replaceAll('-', '.')}.${n}`, obs: VERSAO_APP };
  });

  await caso('versao.json está em dia (rode node montar-versao.cjs se falhar)', () => {
    const v = JSON.parse(fs.readFileSync(path.join(WEB, 'versao.json'), 'utf8')).versao;
    return { ok: v === VERSAO_APP, obs: `versao.json diz ${v}, as novidades dizem ${VERSAO_APP}` };
  });

  await caso('A tela mostra a versão, o aviso com Atualizar e o O que mudou, e a casca guarda as novidades', () => {
    const html = fs.readFileSync(path.join(WEB, 'index.html'), 'utf8');
    const app = fs.readFileSync(path.join(WEB, 'app.mjs'), 'utf8');
    const sw = fs.readFileSync(path.join(WEB, 'sw.js'), 'utf8');
    const ok = ['btnVersao', 'btnAtualizar', 'oQueMudou', 'btnEntendi'].every((id) => html.includes(`id="${id}"`)) &&
      html.includes('Nova versão disponível') && /fetch\('versao\.json', \{ cache: 'no-store' \}\)/.test(app) &&
      /\/novidades\.mjs/.test(sw) && /endsWith\('\/versao\.json'\)/.test(sw);
    return { ok, obs: ok ? 'versão ao lado do nome, aviso, tela e service worker ligados' : 'alguma peça não está ligada' };
  });

  const ruins = resultados.filter((r) => !r.ok).length;
  resultados.forEach((r, i) => console.log(`${r.ok ? 'PASSOU' : 'FALHOU'}  #${String(i + 1).padStart(2, '0')} ${r.nome} — ${r.obs}`));
  console.log(`\nTotal: ${resultados.length} · passou ${resultados.length - ruins} · falhou ${ruins}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-novidades.json'), JSON.stringify(resultados, null, 2));
  process.exit(ruins ? 1 : 0);
})();
