'use strict';
/* Grava a REFERENCIA de paridade do motor de ferias: as respostas que a PAGINA (index.html) da
   hoje, para planos ficticios, antes de qualquer linha mudar de lugar.

   Depois, ferias-motor.test.js confere que a pagina e o modulo gerado batem com este arquivo.
   Nao regerar sem motivo: se uma regra mudar de proposito, regerar e dizer isso no commit.

   Rodar:  node testes/gera-referencia-ferias.js            (grava testes/referencia-ferias.json)
           node testes/gera-referencia-ferias.js --confere  (so confere; sai com erro se divergir)
*/

const fs = require('node:fs');
const path = require('node:path');
const { JSDOM } = require(path.join(__dirname, '..', '..', 'testes', 'node_modules', 'jsdom'));
const { CENARIOS, HOJE, USADAS, rodaCenario, reduz } = require('./ferias-cenarios');

const PAGINA = path.join(__dirname, '..', '..', 'index.html');
const SAIDA = path.join(__dirname, 'referencia-ferias.json');

const DECL = /(?:const|let) todayISO=iso\(new Date\(\)\);(?:\/\*[^*]*\*\/)?/;
function abrePagina() {
  const t = fs.readFileSync(PAGINA, 'utf8').replace(/<script src=[^>]+><\/script>/g, '');
  if (!DECL.test(t)) throw new Error('nao achei a declaracao de todayISO no index.html');
  /* O script da pagina fica dentro de um bloco { }, entao as declaracoes nao sao globais. Para
     chamar o motor sem mexer no index.html, o teste injeta, so na copia em memoria, um eval
     DIRETO dentro desse bloco. */
  if (!t.includes('window.cartinhasTeste=')) throw new Error('nao achei window.cartinhasTeste no index.html');
  const dom = new JSDOM(t.replace('window.cartinhasTeste=', 'window.cartinhasEval=(s)=>eval(s);window.cartinhasTeste=')
    .replace(DECL, `let todayISO='${HOJE}';`), {
    runScripts: 'dangerously', url: 'https://teste.local/', pretendToBeVisual: true,
    beforeParse(win) { win.localStorage.clear(); },
  });
  return dom.window;
}

/* A pagina roda cada cenario com o seu proprio estado: ferias, months, cur, days, fMemo. */
function motorDaPagina(win) {
  const fns = USADAS.join(', ');
  const m = win.cartinhasEval(`({ ${fns}, hoje: () => todayISO,
    prepara: (f, ms) => { ferias = f; months = ms; cur = null; days = []; fMemo = {}; } })`);
  return (ferias, months) => { m.prepara(ferias, months); return m; };
}

function geraDaPagina() {
  const win = abrePagina();
  const abre = motorDaPagina(win);
  const fora = {};
  for (const [nome, c] of Object.entries(CENARIOS)) fora[nome] = reduz(JSON.parse(JSON.stringify(rodaCenario(abre, c))));
  return fora;
}

module.exports = { geraDaPagina, abrePagina, SAIDA };

if (require.main === module) {
  process.on('exit', () => {});
  const gerado = { hoje: HOJE, cenarios: geraDaPagina() };
  const texto = JSON.stringify(gerado, null, 1) + '\n';
  if (process.argv.includes('--confere')) {
    const antes = fs.readFileSync(SAIDA, 'utf8');
    if (antes !== texto) { console.error('A pagina deu respostas diferentes da referencia gravada.'); process.exit(1); }
    console.log('A pagina bate com a referencia (' + Object.keys(gerado.cenarios).length + ' cenarios).');
  } else {
    fs.writeFileSync(SAIDA, texto);
    console.log('Referencia gravada: ' + Object.keys(gerado.cenarios).length + ' cenarios, ' + texto.length + ' bytes.');
  }
}
if (require.main === module) process.exit(0);
