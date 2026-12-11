'use strict';
/* Monta a versão do Cartinhas para o GitHub Pages (página estática + Supabase).

   Parte de web/ (a mesma tela do servidor próprio) e troca só o que muda de endereço e de
   fonte de dados: backend.mjs (fala com o Supabase), caminhos relativos no service worker e
   no manifesto, <base>, CSP, 404.html (para os links /convite, /usuarios e /senha-nova
   abrirem a tela) e robots.txt.

   Rodar:  node montar-pages.cjs <pasta de saída>
   Pré-requisito: node montar-regras.cjs e node montar-pdfjs.cjs já rodados. */

const fs = require('node:fs');
const path = require('node:path');

const saida = process.argv[2];
if (!saida) { console.error('Uso: node montar-pages.cjs <pasta de saída>'); process.exit(1); }

const WEB = path.join(__dirname, 'web');
const cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'pages', 'config.json'), 'utf8'));
if (!/^\/[^/]+\/$/.test(cfg.caminho)) throw new Error('caminho deve ser /nome/');

for (const f of ['regras.mjs', 'vendor/pdf.min.mjs']) {
  if (!fs.existsSync(path.join(WEB, f))) throw new Error(`Falta ${f}. Rode montar-regras.cjs e montar-pdfjs.cjs antes.`);
}

fs.rmSync(saida, { recursive: true, force: true });
fs.cpSync(WEB, saida, { recursive: true });
// o Cartinhas completo (/computador) só funciona com o servidor próprio: fica fora da publicação no GitHub Pages
fs.rmSync(path.join(saida, 'computador.html'), { force: true });

function troca(arquivo, fn) {
  const p = path.join(saida, arquivo);
  const antes = fs.readFileSync(p, 'utf8');
  const depois = fn(antes);
  if (depois === antes) throw new Error(`Nada mudou em ${arquivo}: a montagem não reconheceu o conteúdo.`);
  fs.writeFileSync(p, depois);
}

// 1. fonte de dados
const be = fs.readFileSync(path.join(__dirname, 'pages', 'backend.mjs'), 'utf8')
  .replace('__SUPABASE_URL__', cfg.url).replace('__SUPABASE_CHAVE__', cfg.chave);
fs.writeFileSync(path.join(saida, 'backend.mjs'), be);

// 2. página: base, CSP
const csp = "default-src 'self'; script-src 'self' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; " +
  `img-src 'self' data:; connect-src 'self' ${cfg.url}; base-uri 'self'; form-action 'none'`;
troca('index.html', (h) => h.replace('<head>',
  `<head>\n<base href="${cfg.caminho}">\n<meta http-equiv="Content-Security-Policy" content="${csp}">`));

// 3. service worker: caminhos relativos ao próprio arquivo
troca('sw.js', (s) => s
  .replace(/const ARQUIVOS = \[[\s\S]*?\];/, (bloco) => bloco.replace(/'\/(?=[^']*')/g, "'./"))
  .replace("caches.match('/index.html')", "caches.match('./index.html')"));

// 4. manifesto
troca('manifest.webmanifest', (t) => {
  const m = JSON.parse(t);
  m.id = './'; m.start_url = './'; m.scope = './';
  for (const a of m.shortcuts || []) a.url = '.' + a.url;
  return JSON.stringify(m, null, 2);
});

// 5. links diretos e robôs
fs.copyFileSync(path.join(saida, 'index.html'), path.join(saida, '404.html'));
fs.writeFileSync(path.join(saida, '.nojekyll'), '');
fs.writeFileSync(path.join(saida, 'robots.txt'), 'User-agent: *\nDisallow: /\n');
console.log('Montado em', saida);
