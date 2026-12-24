'use strict';
/* Roda todas as suítes do Cartinhas, a do computador junto com as do aplicativo, e
   termina com erro se qualquer uma falhar.

   Rodar:  node testes/todos.js
*/

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const APP = path.join(__dirname, '..');
const RAIZ = path.join(APP, '..');

const SUITES = [
  { nome: 'Publicação pelo administrador', cwd: APP, arquivo: 'testes/deploy.test.js' },
  { nome: 'Cartinhas do computador (auditoria)', cwd: path.join(RAIZ, 'testes'), arquivo: 'auditoria.test.js', args: ['../index.html'] },
  { nome: 'Regras iguais nos dois', cwd: APP, arquivo: 'testes/regras.test.js' },
  { nome: 'Calculadora igual nos dois', cwd: APP, arquivo: 'testes/calculadora.test.js' },
  { nome: 'Fase 1 — contas, convites e gravação', cwd: APP, arquivo: 'testes/fase1.test.js' },
  { nome: 'Senha esquecida e apagar a conta', cwd: APP, arquivo: 'testes/conta.test.js' },
  { nome: 'Fase 2 — tela do celular', cwd: APP, arquivo: 'testes/fase2.test.js' },
  { nome: 'Link de convite no Supabase', cwd: APP, arquivo: 'testes/convite.test.js' },
  { nome: 'Tema claro e escuro', cwd: APP, arquivo: 'testes/tema.test.js' },
  { nome: 'Versão e O que mudou', cwd: APP, arquivo: 'testes/novidades.test.js' },
  { nome: 'Cartinhas completo no servidor', cwd: APP, arquivo: 'testes/computador.test.js' },
  { nome: 'Lembrete para bater o ponto', cwd: APP, arquivo: 'testes/lembretes.test.js' },
  { nome: 'Fase 3 — migração dos meses', cwd: APP, arquivo: 'testes/fase3.test.js' },
  { nome: 'Fase 6 — backup e restauração', cwd: APP, arquivo: 'testes/fase6.test.js' },
  { nome: 'Motor de férias do servidor igual ao da página', cwd: APP, arquivo: 'testes/ferias-motor.test.js' },
  { nome: 'Busca com janela de férias', cwd: APP, arquivo: 'testes/ferias-janela.test.js' },
  { nome: 'Saldo de férias dito pelo assistente', cwd: APP, arquivo: 'testes/ferias-situacao.test.js' },
  { nome: 'Busca com preferências na tela de férias', cwd: APP, arquivo: 'testes/ferias-janela-tela.test.js' },
  { nome: 'Serviço de férias (contrato ferias/1)', cwd: APP, arquivo: 'testes/ferias-servico.test.js' },
  { nome: 'WebSocket do servidor (núcleo)', cwd: APP, arquivo: 'testes/ws.test.js' },
  { nome: 'Assistente de férias (texto, áudio mudo)', cwd: APP, arquivo: 'testes/assistente.test.js' },
  { nome: 'Tela do assistente de férias', cwd: APP, arquivo: 'testes/assistente-tela.test.js' },
  { nome: 'Assistente: conferência dos números falados', cwd: APP, arquivo: 'testes/assistente-confere.test.js' },
  { nome: 'Assistente por voz (servidor)', cwd: APP, arquivo: 'testes/assistente-voz.test.js' },
  { nome: 'Áudio do assistente no navegador', cwd: APP, arquivo: 'testes/assistente-audio.test.js' },
  { nome: 'Tela do assistente por voz', cwd: APP, arquivo: 'testes/assistente-tela-voz.test.js' },
  { nome: 'Modo Desenvolvimento do globo (só o administrador)', cwd: APP, arquivo: 'testes/assistente-dev.test.js' },
  { nome: 'Custo em reais e Pix no fim da conversa', cwd: APP, arquivo: 'testes/assistente-pix.test.js' },
  { nome: 'Chamada por voz "Oi, Cartinhas"', cwd: APP, arquivo: 'testes/assistente-chamada.test.js' },
  { nome: 'Marca cAirtinhas (nome novo, identificadores preservados)', cwd: APP, arquivo: 'testes/marca.test.js' },
  { nome: 'Globo igual ao do Atlas', cwd: APP, arquivo: 'testes/globo.test.js' },
];

let totais = 0, falhas = 0, suitesRuins = 0;
const linhas = [];

for (const s of SUITES) {
  const t0 = Date.now();
  const r = spawnSync(process.execPath, [s.arquivo, ...(s.args || [])], {
    cwd: s.cwd, encoding: 'utf8', maxBuffer: 20 * 1024 * 1024,
  });
  const saida = (r.stdout || '') + (r.stderr || '');
  const m = /Total:\s*(\d+)\s*·\s*passou\s*(\d+)\s*·\s*falhou\s*(\d+)/.exec(saida);
  const seg = ((Date.now() - t0) / 1000).toFixed(0);
  if (!m) {
    suitesRuins++;
    linhas.push(`FALHOU  ${s.nome} — não consegui ler o total (${seg}s)`);
    console.log(saida.split('\n').slice(-12).join('\n'));
    continue;
  }
  const [, n, ok, fal] = m.map(Number);
  totais += n;
  falhas += fal;
  if (fal || r.status !== 0) {
    suitesRuins++;
    for (const l of saida.split('\n').filter((l) => l.startsWith('FALHOU'))) console.log('   ' + l);
  }
  linhas.push(`${fal || r.status !== 0 ? 'FALHOU ' : 'PASSOU '} ${s.nome} — ${ok} de ${n} (${seg}s)`);
}

console.log('');
for (const l of linhas) console.log(l);
console.log('');
console.log(`TUDO: ${totais} verificações · falhou ${falhas} · suítes com problema ${suitesRuins}`);
if (falhas || suitesRuins) process.exitCode = 1;
