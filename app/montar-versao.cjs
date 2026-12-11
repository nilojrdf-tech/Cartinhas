'use strict';
/* Grava web/versao.json com a versão que está em web/novidades.mjs. É esse arquivo que o
   aplicativo aberto confere para avisar "Nova versão disponível".
   Rodar depois de acrescentar uma entrada nas novidades:  node montar-versao.cjs */

const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

(async () => {
  const nov = await import(pathToFileURL(path.join(__dirname, 'web', 'novidades.mjs')).href);
  const destino = path.join(__dirname, 'web', 'versao.json');
  fs.writeFileSync(destino, JSON.stringify({ versao: nov.VERSAO_APP }) + '\n');
  console.log('Versão', nov.VERSAO_APP);
})();
