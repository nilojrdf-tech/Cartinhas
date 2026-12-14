'use strict';
/* Refaz web/vendor/vosk (o reconhecedor da chamada "Oi, Cartinhas"), para quem precisar atualizar:

     node montar-vosk.cjs <pasta do modelo vosk-model-small-pt-0.3>

   - vosk-browser.js: biblioteca vosk-browser 0.0.8 (Apache-2.0), WebAssembly embutido, baixada do npm;
   - modelo-pt.tar.gz: o modelo pequeno de português do Vosk (Apache-2.0, ~52 MB soltos), compactado.
   Os dois ficam no repositório e são servidos pelo próprio servidor (a página só aceita script da própria origem). */
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const { execFileSync } = require('node:child_process');
const destino = path.join(__dirname, 'web', 'vendor', 'vosk');
const modelo = process.argv[2];
if (!modelo || !fs.existsSync(path.join(modelo, 'final.mdl'))) { console.error('Uso: node montar-vosk.cjs <pasta do modelo vosk-model-small-pt-0.3>'); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vosk-'));
execFileSync('npm', ['pack', 'vosk-browser@0.0.8', '--silent'], { cwd: tmp, shell: true });
execFileSync('tar', ['-xzf', 'vosk-browser-0.0.8.tgz'], { cwd: tmp });
fs.mkdirSync(destino, { recursive: true });
fs.copyFileSync(path.join(tmp, 'package', 'dist', 'vosk.js'), path.join(destino, 'vosk-browser.js'));
execFileSync('tar', ['-C', path.dirname(path.resolve(modelo)), '-czf', path.join(destino, 'modelo-pt.tar.gz'), path.basename(path.resolve(modelo))]);
console.log('Pronto em', destino);
