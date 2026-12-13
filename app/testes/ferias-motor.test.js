'use strict';
/* O motor de ferias do servidor (lib/ferias-motor.mjs) tem de dar EXATAMENTE as respostas da pagina.

   Confere, para os cenarios de ferias-cenarios.js:
   1. a pagina (index.html) bate com a referencia gravada antes de qualquer linha mudar de lugar;
   2. o modulo gerado bate com a mesma referencia;
   3. duas contas intercaladas dao o mesmo que isoladas, inclusive depois de um erro;
   4. o modulo nao le nada de fora (so nomes do proprio JavaScript);
   5. o gerador e reproduzivel e recusa o navegador dentro do motor.

   Rodar:  node testes/ferias-motor.test.js
*/

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { CENARIOS, HOJE, USADAS, rodaCenario, reduz } = require('./ferias-cenarios');
const { geraDaPagina, SAIDA } = require('./gera-referencia-ferias');

const APP = path.join(__dirname, '..');
const MOTOR = path.join(APP, 'lib', 'ferias-motor.mjs');
const GERADOR = path.join(APP, 'montar-ferias.cjs');

let ok = 0, falhas = 0;
const R = [];
async function caso(nome, fn) {
  try { const obs = await fn(); ok++; R.push({ nome, ok: true, obs: obs || '' }); console.log('  ok    ' + nome); }
  catch (e) { falhas++; R.push({ nome, ok: false, obs: e.message }); console.log('  FALHA ' + nome + '\n        ' + e.message.split('\n').join('\n        ')); }
}

const roda = (abre, nome) => reduz(JSON.parse(JSON.stringify(rodaCenario(abre, CENARIOS[nome]))));
const referencia = JSON.parse(fs.readFileSync(SAIDA, 'utf8'));

function diferencas(a, b) {
  const d = [];
  const ve = (x, y, caminho) => {
    if (JSON.stringify(x) === JSON.stringify(y)) return;
    if (x && y && typeof x === 'object' && typeof y === 'object') { for (const k of new Set([...Object.keys(x), ...Object.keys(y)])) ve(x[k], y[k], caminho + '.' + k); } else d.push(caminho + ': ' + JSON.stringify(x) + ' != ' + JSON.stringify(y));
  };
  ve(a, b, '');
  return d.slice(0, 6);
}

(async () => {
  const { criaMotor, VERSAO_MOTOR } = await import(pathToFileURL(MOTOR).href);
  const abreModulo = (ferias, months) => criaMotor({ ferias, months, hoje: HOJE });
  console.log('Motor de ferias');

  await caso('a referencia cobre ' + Object.keys(CENARIOS).length + ' cenarios e a data fixa de hoje', async () => {
    assert.strictEqual(referencia.hoje, HOJE);
    assert.deepStrictEqual(Object.keys(referencia.cenarios).sort(), Object.keys(CENARIOS).sort());
  });

  await caso('a pagina (index.html) bate com a referencia gravada', async () => {
    const dePagina = geraDaPagina();
    for (const n of Object.keys(CENARIOS)) {
      const d = diferencas(referencia.cenarios[n], dePagina[n]);
      assert.deepStrictEqual(d, [], `cenario ${n}: ${d.join(' | ')}`);
    }
  });

  await caso('o modulo gerado expoe todas as funcoes que os cenarios usam', async () => {
    const m = criaMotor({ ferias: null, hoje: HOJE });
    const falta = USADAS.filter((n) => typeof m[n] !== 'function');
    assert.deepStrictEqual(falta, []);
    assert.match(VERSAO_MOTOR, /^[0-9a-f]{12}$/);
  });

  for (const nome of Object.keys(CENARIOS)) {
    await caso(`modulo = referencia: ${nome}`, async () => {
      const d = diferencas(referencia.cenarios[nome], roda(abreModulo, nome));
      assert.deepStrictEqual(d, [], d.join(' | '));
    });
  }

  await caso('duas contas intercaladas dao o mesmo que isoladas', async () => {
    const nomes = ['planejado_um_periodo', 'direito_24_por_faltas', 'dsr_no_domingo_e_uf_df', 'abono_informado'];
    const motores = nomes.map((n) => abreModulo(JSON.parse(JSON.stringify(CENARIOS[n].ferias)), JSON.parse(JSON.stringify(CENARIOS[n].months))));
    /* cada motor calcula o ciclo de 2025 varias vezes, na ordem trocada, entre os outros */
    const lido = nomes.map(() => []);
    for (let volta = 0; volta < 3; volta++) for (const i of [2, 0, 3, 1]) {
      const m = motores[i], ctx = m.fContexto(), c = m.ciclosAgora().lista.find((x) => x.chave === '2025-03-02');
      lido[i].push(JSON.stringify([m.fSaldo(c, m.dadosCiclo(c, false), null, HOJE), m.fDicaOuro(c, ctx)]));
    }
    nomes.forEach((n, i) => {
      const so = abreModulo(JSON.parse(JSON.stringify(CENARIOS[n].ferias)), JSON.parse(JSON.stringify(CENARIOS[n].months)));
      const ctx = so.fContexto(), c = so.ciclosAgora().lista.find((x) => x.chave === '2025-03-02');
      const esperado = JSON.stringify([so.fSaldo(c, so.dadosCiclo(c, false), null, HOJE), so.fDicaOuro(c, ctx)]);
      for (const v of lido[i]) assert.strictEqual(v, esperado, 'a conta ' + n + ' mudou por causa de outra');
    });
  });

  await caso('depois de um erro no meio do calculo, a conta seguinte sai igual', async () => {
    const quebra = criaMotor({ ferias: { admissao: '2020-03-02', ciclos: 'quebrado', config: {} }, hoje: HOJE });
    let erro = null;
    try { quebra.ciclosAgora(); quebra.fSaldo(null, null, null, HOJE); quebra.fContexto(); quebra.fDicaOuro(null, quebra.fContexto()); } catch (e) { erro = e; }
    const apos = roda(abreModulo, 'planejado_um_periodo');
    assert.deepStrictEqual(diferencas(referencia.cenarios.planejado_um_periodo, apos), []);
    return erro ? 'o erro provocado foi: ' + erro.message : 'o motor quebrado nao chegou a lancar erro';
  });

  await caso('o motor nao altera o plano de ferias que recebe', async () => {
    const f = JSON.parse(JSON.stringify(CENARIOS.usufruido_e_aprovado.ferias)), antes = JSON.stringify(f);
    const m = abreModulo(f, {});
    const ctx = m.fContexto();
    for (const c of m.ciclosAgora().lista) { m.fSaldo(c, m.dadosCiclo(c, false), m.pendencias(c), HOJE); m.fDicaOuro(c, ctx); m.fMelhorCombinacao(c, ctx, {}); }
    assert.strictEqual(JSON.stringify(f), antes);
  });

  await caso('o motor so enxerga nomes do proprio JavaScript (nada de document, window, process, require...)', async () => {
    const fonte = fs.readFileSync(MOTOR, 'utf8').replace(/^export const /gm, 'const ').replace(/^export function /gm, 'function ');
    const permitidos = new Set(Object.getOwnPropertyNames(globalThis).filter((n) => !['process', 'require', 'module', 'console', 'fetch', 'WebSocket', 'Buffer', 'setTimeout', 'setInterval', 'setImmediate', 'queueMicrotask', 'global', 'globalThis', 'performance', 'navigator', 'crypto'].includes(n)));
    const lidos = new Set();
    const sandbox = new Proxy({}, {
      has: () => true,
      get: (t, k) => { if (k === Symbol.unscopables) return undefined; if (typeof k === 'string' && !permitidos.has(k) && !(k in t)) lidos.add(k); return permitidos.has(k) ? globalThis[k] : t[k]; },
      set: (t, k, v) => { t[k] = v; return true; },
    });
    const ctx = vm.createContext(sandbox);
    vm.runInContext(fonte + '\n;__saida = criaMotor;', ctx);
    const cria = sandbox.__saida;
    for (const nome of Object.keys(CENARIOS)) {
      try { roda((f, ms) => cria({ ferias: f, months: ms, hoje: HOJE }), nome); } catch (e) { throw new Error('cenario ' + nome + ' falhou no isolamento: ' + e.message); }
    }
    const de_fora = [...lidos].filter((n) => !['criaMotor', '__saida', 'VERSAO_MOTOR'].includes(n));
    assert.deepStrictEqual(de_fora, [], 'o motor leu nomes de fora: ' + de_fora.join(', '));
  });

  await caso('o gerador e reproduzivel: o arquivo gravado esta em dia com o index.html', async () => {
    const r = spawnSync(process.execPath, [GERADOR, '--confere'], { encoding: 'utf8' });
    assert.strictEqual(r.status, 0, r.stderr || r.stdout);
  });

  await caso('o gerador recusa document dentro do trecho do motor', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-'));
    const html = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8');
    const sujo = html.replace('function prazoPeriodo(p){const P=fParam(),h=todayISO;', 'function prazoPeriodo(p){const P=fParam(),h=todayISO;document.title="x";');
    assert.notStrictEqual(sujo, html);
    fs.writeFileSync(path.join(tmp, 'index.html'), sujo);
    const r = spawnSync(process.execPath, [GERADOR, '--origem=' + path.join(tmp, 'index.html'), '--destino=' + path.join(tmp, 'saida.mjs')], { encoding: 'utf8' });
    assert.notStrictEqual(r.status, 0); assert.match(r.stderr, /usa o navegador \(document\)/); assert.ok(!fs.existsSync(path.join(tmp, 'saida.mjs')));
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  await caso('o gerador recusa dependencia nova de fora do trecho', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-'));
    const html = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8');
    const sujo = html.replace('function prazoPeriodo(p){const P=fParam(),h=todayISO;', 'function prazoPeriodo(p){const P=fParam(),h=todayISO;fAvisoTxt="x";');
    assert.notStrictEqual(sujo, html);
    fs.writeFileSync(path.join(tmp, 'index.html'), sujo);
    const r = spawnSync(process.execPath, [GERADOR, '--origem=' + path.join(tmp, 'index.html'), '--destino=' + path.join(tmp, 'saida.mjs')], { encoding: 'utf8' });
    assert.notStrictEqual(r.status, 0); assert.match(r.stderr, /usa "fAvisoTxt"/);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  await caso('o gerador recusa marcador sem par', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'motor-'));
    const html = fs.readFileSync(path.join(APP, '..', 'index.html'), 'utf8');
    const sujo = html.replace('/* FERIAS-MOTOR:FIM */', '');
    fs.writeFileSync(path.join(tmp, 'index.html'), sujo);
    const r = spawnSync(process.execPath, [GERADOR, '--origem=' + path.join(tmp, 'index.html'), '--destino=' + path.join(tmp, 'saida.mjs')], { encoding: 'utf8' });
    assert.notStrictEqual(r.status, 0); assert.match(r.stderr, /marcador/);
    fs.rmSync(tmp, { recursive: true, force: true });
  });

  console.log(`\nTotal: ${ok + falhas} · passou ${ok} · falhou ${falhas}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-ferias-motor.json'), JSON.stringify({ ok, falhas, casos: R }, null, 1) + '\n');
  process.exit(falhas ? 1 : 0);
})();
