'use strict';
/* Monta lib/ferias-motor.mjs a partir do index.html: o motor das Ferias, para o servidor.

   O motor NAO e reescrito. Ele e extraido do proprio index.html (a versao auditada), dos trechos
   entre /* FERIAS-MOTOR:INICIO *\/ e /* FERIAS-MOTOR:FIM *\/, que ficam onde sempre estiveram:
   a pagina continua executando esses mesmos trechos, em linha, e nenhuma linha muda de lugar.
   O servidor recebe a copia dentro de uma fabrica, criaMotor(ctx), que cria o motor de UMA conta
   em UM pedido: nao ha estado global entre chamadas.

   O gerador PARA com erro se, dentro do que ele extrai:
   - houver document, window, localStorage, sessionStorage, navigator ou $( ... ) (DOM);
   - houver um nome declarado no index.html que nao seja do proprio trecho, nem estado da
     fabrica, nem um ajudante da lista AJUDANTES (uma dependencia nova precisa ser decidida, nao
     entrar sozinha).

   Rodar:  node montar-ferias.cjs            (grava lib/ferias-motor.mjs)
           node montar-ferias.cjs --confere  (so confere se o arquivo gravado esta em dia)
*/

const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

/* --origem=ARQ e --destino=ARQ existem para os testes; no uso normal valem os caminhos do projeto */
const opcao = (nome) => (process.argv.find((a) => a.startsWith(`--${nome}=`)) || '').slice(nome.length + 3) || null;
const ORIGEM = opcao('origem') || path.join(__dirname, '..', 'index.html');
const DESTINO = opcao('destino') || path.join(__dirname, 'lib', 'ferias-motor.mjs');

/* O que a fabrica recebe do pedido (ctx) e guarda como estado do motor. */
const ESTADO = ['ferias', 'months', 'cur', 'days', 'todayISO', 'DISP'];

/* Funcoes e constantes puras, de fora do trecho, que o motor usa. Extraidas pelo nome, como o
   montar-regras.cjs faz. Ficam no nivel do modulo, fora da fabrica. */
const AJUDANTES = ['iso', 'br', 'toM', 'dur', 'comDoisPontos', 'parseList', 'pascoa', 'sextaSanta', 'nomeMes', 'mesAnt', 'EST_OP', 'ESCOLHA_DECIMO', 'ESCOLHA_ADIANT', 'validaOpcoes'];

/* O que o motor devolve a quem cria uma instancia. Nomes das funcoes da pagina, sem renomear. */
const EXPORTA = [
  'FERIAS_PARAM', 'FERIAS_DIREITOS', 'fNum', 'fDataNum', 'fSoma', 'fDias', 'fWd', 'fDur', 'fCiclos', 'fSaldo', 'fFaltasCiclo',
  'fCombinacao', 'validaFerias', 'validaPeriodoFer', 'dadosCiclo', 'ciclosAgora', 'pendencias', 'fParam', 'fCalendario', 'fContexto',
  'fFila', 'fInicio', 'fAvalia', 'fMelhorCombinacao', 'fDicaOuro', 'fOuroBase', 'fOuroCabe', 'buscaComJanela', 'prazoPeriodo', 'cicloNovo',
];

const DOM = /(?<![\w$.])(document|window|localStorage|sessionStorage|navigator)\b|(?<![\w$.])\$\(/;
const BUILTINS_DE_FORA = new Set(); /* nomes de topo do index.html que sao seguros mesmo fora do trecho: nenhum, por enquanto */

const linhas = fs.readFileSync(ORIGEM, 'utf8').split('\n').map((l) => l.replace(/\r$/, ''));

/* ---------- 1. os trechos marcados ---------- */
const trechos = [];
{
  let aberto = null;
  linhas.forEach((l, i) => {
    if (l.trim() === '/* FERIAS-MOTOR:INICIO */') {
      if (aberto != null) throw new Error(`marcador INICIO repetido na linha ${i + 1} (o da linha ${aberto + 1} nao foi fechado)`);
      aberto = i;
    } else if (l.trim() === '/* FERIAS-MOTOR:FIM */') {
      if (aberto == null) throw new Error(`marcador FIM sem INICIO na linha ${i + 1}`);
      trechos.push({ de: aberto + 2, ate: i, texto: linhas.slice(aberto + 1, i).join('\n') });
      aberto = null;
    }
  });
  if (aberto != null) throw new Error(`marcador INICIO da linha ${aberto + 1} sem FIM`);
  if (!trechos.length) throw new Error('nenhum marcador FERIAS-MOTOR no index.html');
}

/* ---------- 2. declaracoes de topo do index.html ---------- */
const declarado = new Map(); /* nome -> linha */
linhas.forEach((l, i) => {
  const m = /^(?:async\s+)?(?:function\*?|const|let|var)\s+([A-Za-z_$][\w$]*)/.exec(l);
  if (m && !declarado.has(m[1])) declarado.set(m[1], i + 1);
  const m2 = /^(?:const|let|var)\s+(.+)/.exec(l);
  if (m2) for (const x of m2[1].matchAll(/(?:^|,)\s*([A-Za-z_$][\w$]*)\s*=/g)) if (!declarado.has(x[1])) declarado.set(x[1], i + 1);
});
const dentroDeTrecho = (n) => trechos.some((t) => n >= t.de && n <= t.ate);

const semTextos = (s) => s.replace(/\/\*[\s\S]*?\*\//g, ' ')
  .replace(/'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`/g, "''");

/* ---------- 3. ajudantes, pelo nome ---------- */
function equilibrado(txt) {
  let c = 0;
  for (const ch of txt) { if ('{(['.includes(ch)) c++; else if ('})]'.includes(ch)) c--; }
  return c === 0;
}
function pega(nome) {
  const re = new RegExp(`^(?:const|let|var|function)\\s+${nome}\\b`);
  const re2 = new RegExp(`^(?:const|let|var)\\s+.*,\\s*${nome}\\s*=`); /* segundo declarador da mesma linha */
  const i = linhas.findIndex((l) => re.test(l) || re2.test(l));
  if (i < 0) throw new Error(`nao achei a declaracao do ajudante "${nome}" no index.html`);
  let texto = linhas[i], j = i;
  while (!(equilibrado(semTextos(texto)) && /[;}]\s*(?:\/\*.*\*\/\s*)?$/.test(texto.trimEnd()))) {
    j++;
    if (j >= linhas.length || j > i + 60) throw new Error(`a declaracao de "${nome}" nao terminou onde eu esperava`);
    texto += '\n' + linhas[j];
  }
  return { nome, linha: i + 1, texto };
}
const ajudantes = [...new Map(AJUDANTES.map(pega).map((a) => [a.linha, a])).values()].sort((a, b) => a.linha - b.linha);
const nomesDosAjudantes = new Set(AJUDANTES);

/* ---------- 4. conferencias ---------- */
const problemas = [];
const confere = (origem, texto, linhaBase) => {
  const limpo = semTextos(texto);
  limpo.split('\n').forEach((l, k) => { if (DOM.test(l)) problemas.push(`${origem}, linha ${linhaBase + k}: usa o navegador (${DOM.exec(l)[0]})`); });
  const vistos = new Set();
  for (const t of limpo.matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)) {
    const n = t[0];
    if (vistos.has(n)) continue;
    const d = declarado.get(n);
    if (!d || dentroDeTrecho(d)) continue;
    if (ESTADO.includes(n) || AJUDANTES.includes(n) || BUILTINS_DE_FORA.has(n)) continue;
    /* o nome pode ser local (parametro, variavel interna) e so coincidir com um nome de topo: so acusa
       se a declaracao de topo for uma funcao ou constante de verdade, nao uma letra solta */
    if (n.length <= 2) continue;
    /* declarado de novo dentro do proprio texto (variavel local que so coincide com o nome de topo) */
    if (new RegExp(`(?:const|let|var)\\s+${n.replace(/\$/g, '\\$')}\\b`).test(limpo)) continue;
    vistos.add(n);
    problemas.push(`${origem}: usa "${n}", declarado no index.html:${d}, que nao e do trecho, nem estado, nem ajudante`);
  }
};
trechos.forEach((t) => confere(`trecho index.html:${t.de}-${t.ate}`, t.texto, t.de));
ajudantes.forEach((a) => confere(`ajudante ${a.nome}`, a.texto, a.linha));
if (problemas.length) {
  console.error('O motor de ferias nao pode ser gerado:\n - ' + problemas.join('\n - '));
  process.exit(1);
}

/* ---------- 5. saida ---------- */
const corpoTrechos = trechos.map((t) => `/* index.html:${t.de}-${t.ate} */\n${t.texto}`).join('\n\n');
/* Ajudante que usa algo declarado DENTRO dos trechos (ex.: mesAnt usa fSoma) tem de morar dentro da
   fabrica, junto com eles; os demais ficam fora, no nivel do modulo. */
const usaTrecho = (a) => [...semTextos(a.texto).matchAll(/(?<![\w$.])[A-Za-z_$][\w$]*/g)]
  .some((t) => t[0] !== a.nome && declarado.has(t[0]) && dentroDeTrecho(declarado.get(t[0])));
const ajFora = ajudantes.filter((a) => !usaTrecho(a)), ajDentro = ajudantes.filter(usaTrecho);
const fmtAj = (l) => l.map((a) => `/* index.html:${a.linha} */\n${a.texto}`).join('\n\n');
const corpoAjudantes = fmtAj(ajFora);
const corpoAjDentro = fmtAj(ajDentro);
const versao = crypto.createHash('sha256').update(corpoAjudantes + '\n' + corpoAjDentro + '\n' + corpoTrechos + '\n' + EXPORTA.join()).digest('hex').slice(0, 12);

const recuo = (s) => s.split('\n').map((l) => (l ? '  ' + l : l)).join('\n');
const saida = `/* GERADO por app/montar-ferias.cjs a partir de index.html. NAO EDITAR A MAO:
   a proxima montagem apaga qualquer mudanca feita aqui. Para mudar uma regra de ferias, mude o
   trecho marcado com FERIAS-MOTOR no index.html e rode "node montar-ferias.cjs" de novo.

   O motor e o mesmo codigo que a pagina executa. Aqui ele vive dentro de criaMotor(ctx), que cria
   um motor por pedido e por conta: nada fica guardado entre chamadas. So o servidor usa este arquivo. */

export const VERSAO_MOTOR = '${versao}';

/* ---- ajudantes puros (fora da fabrica) ---- */
${corpoAjudantes}

/* ctx = { ferias, months, cur, days, hoje, dispensas }
     ferias    o plano de ferias da conta (o documento "ferias"); nunca e alterado pelo motor
     months    os meses do ponto da conta ({ 'AAAA-MM': { days, meta } }); o motor le as faltas deles
     hoje      'AAAA-MM-DD', a data de hoje que vale para este pedido (America/Sao_Paulo)
     dispensas { 'AAAA-MM-DD': texto }, dias de dispensa da conta (opcional) */
export function criaMotor(ctx) {
  ctx = ctx || {};
  let ferias = ctx.ferias == null ? null : ctx.ferias;
  let months = ctx.months || {};
  let cur = ctx.cur || null;
  let days = ctx.days || [];
  let todayISO = ctx.hoje;
  const DISP = { ...(ctx.dispensas || {}) };
  if (typeof todayISO !== 'string' || !/^\\d{4}-\\d{2}-\\d{2}$/.test(todayISO)) throw new Error('ctx.hoje precisa ser AAAA-MM-DD');

${recuo(corpoAjDentro)}

${recuo(corpoTrechos)}

  return {
    ${EXPORTA.join(',\n    ')},
    hoje: () => todayISO,
  };
}
`;

if (process.argv.includes('--confere')) {
  const atual = fs.existsSync(DESTINO) ? fs.readFileSync(DESTINO, 'utf8') : '';
  if (atual !== saida) { console.error('lib/ferias-motor.mjs esta desatualizado em relacao ao index.html. Rode: node montar-ferias.cjs'); process.exit(1); }
  console.log('lib/ferias-motor.mjs esta em dia (motor ' + versao + ').');
} else {
  fs.writeFileSync(DESTINO, saida);
  console.log(`Gerado lib/ferias-motor.mjs: ${trechos.length} trechos, ${ajudantes.length} ajudantes, motor ${versao}.`);
}
