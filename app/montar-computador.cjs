'use strict';
/* Monta web/computador.html: o Cartinhas completo (o mesmo ../index.html, com Ponto e Férias), na
   versão que o servidor entrega em /computador e que grava na conta de quem entrou, no mesmo banco
   do celular.

   Só duas trocas, e cada uma precisa acontecer exatamente uma vez (senão para com erro, em vez de
   gerar uma página meio certa):
   - NO_SERVIDOR passa a true: a página pede a entrada e usa a conta no lugar do arquivo de dados;
   - o leitor de PDF vem do próprio servidor (/vendor/, baixado por montar-pdfjs.cjs), porque a
     página do servidor só carrega código do mesmo endereço.

   Rodar depois de mudar o index.html:  node montar-computador.cjs
   O teste computador.test.js confere se o arquivo montado está em dia com o index.html. */

const fs = require('node:fs');
const path = require('node:path');

const ORIGEM = path.join(__dirname, '..', 'index.html');
const DESTINO = path.join(__dirname, 'web', 'computador.html');
const VENDOR = path.join(__dirname, 'web', 'vendor', 'VERSAO.txt');

function monta(html) {
  const versao = (/data-pdfjs-versao="([\d.]+)"/.exec(html) || [])[1];
  if (!versao) throw new Error('não achei a versão do pdf.js no index.html (data-pdfjs-versao)');
  const doVendor = fs.readFileSync(VENDOR, 'utf8');
  if (!doVendor.includes('pdf.js ' + versao)) {
    throw new Error(`o index.html usa o pdf.js ${versao}, mas web/vendor tem outro. Rode node montar-pdfjs.cjs.`);
  }
  const trocas = [
    ['const NO_SERVIDOR=false;', 'const NO_SERVIDOR=true;'],
    [`const PDFJS='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${versao}/';`, "const PDFJS='/vendor/';"],
  ];
  let t = html;
  for (const [de, para] of trocas) {
    const n = t.split(de).length - 1;
    if (n !== 1) throw new Error(`esperava achar uma vez, achei ${n}: ${de}`);
    t = t.replace(de, () => para);
  }
  return t;
}

module.exports = { monta, ORIGEM, DESTINO };

if (require.main === module) {
  const t = monta(fs.readFileSync(ORIGEM, 'utf8'));
  fs.writeFileSync(DESTINO, t);
  console.log(`computador.html montado: ${t.length} bytes, de index.html`);
}
