'use strict';
/* Salvar a senha em /senha-nova: com código de convite cria a conta (aceitar); com link de senha
   nova troca a senha (senha). O Supabase é simulado.   Rodar:  node testes/convite.test.js */

const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  let tipo, pedidos;
  globalThis.fetch = async (_url, o) => {
    const b = JSON.parse(o.body); pedidos.push(b);
    return new Response(JSON.stringify(b.acao === 'validar' ? { vale: true, tipo, matricula: '12345678' } : { pronto: true, matricula: '12345678' }), { status: 200 });
  };
  const { api } = await import(pathToFileURL(path.join(__dirname, '..', 'pages', 'backend.mjs')).href);
  const casos = [['convite', 'aceitar', '12345678'], ['senha', 'senha', undefined]];
  let ruins = 0;
  for (const [i, [t, acao, mat]] of casos.entries()) {
    tipo = t; pedidos = [];
    const r = await api('POST', '/api/senha-nova', { token: 'c', senha: 'segredo-de-teste' });
    const u = pedidos.at(-1);
    const ok = r.ok && u.acao === acao && u.matricula === mat;
    if (!ok) ruins++;
    console.log(`${ok ? 'PASSOU' : 'FALHOU'}  #0${i + 1} Código de ${t} pede "${acao}" — pediu "${u.acao}"`);
  }
  console.log(`\nTotal: ${casos.length} · passou ${casos.length - ruins} · falhou ${ruins}`);
  process.exit(ruins ? 1 : 0);
})();
