'use strict';
/* Planos ficticios e a rotina que os roda dentro de qualquer motor de ferias (a pagina ou o
   modulo gerado). Nenhum dado de pessoa real. */

const HOJE = '2026-12-13';

const cfg = (extra) => ({ diasTrabalhados: [1, 2, 3, 4, 5], dsr: 0, leituraInicio: 'clt', estrategia: 'descanso', uf: '', feriadosLocais: [], ...extra });
const ciclo = (extra) => ({ direito: 30, direitoInformado: false, abono: 0, abonoInformado: false, concordaFracionar: false, historicoConfirmado: false, periodos: [], ...extra });
const per = (id, ini, fim, estado, extra) => ({ id, ini, fim, estado, ...extra });
const plano = (extra) => ({ rev: 1, alteradoEm: '2026-11-20T10:00:00.000Z', admissao: '2020-03-02', aquisitivoIni: null, config: cfg(), ciclos: {}, aConfirmar: [], unidade: { sei: '', gestor: '' }, ...extra });

/* meses do ponto, so com o que o motor le: dias uteis com falta de dia inteiro (CLT, art. 130) */
function mesesComFaltas(ym, n) {
  const days = [];
  for (let d = 1; d <= 28; d++) {
    const s = `${ym}-${String(d).padStart(2, '0')}`;
    const w = new Date(s + 'T12:00:00Z').getUTCDay();
    const util = w >= 1 && w <= 5;
    const x = { d: s, tipo: util ? 'util' : 'folga', marcas: '', srpMarcas: '', obs: '' };
    if (util && days.filter((y) => y.srp).length < n) x.srp = { falta: '08:00' };
    days.push(x);
  }
  return { [ym]: { days, meta: { nome: 'PESSOA FICTICIA', periodo: ym } } };
}

const CENARIOS = {
  'sem_ciclo_gravado': { ferias: plano(), months: {} },
  'planejado_um_periodo': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ periodos: [per('p1', '2026-07-06', '2026-07-25', 'planejado')] }) } }), months: {} },
  'usufruido_e_aprovado': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ concordaFracionar: true, periodos: [per('p1', '2026-05-04', '2026-05-18', 'usufruido'), per('p2', '2027-01-11', '2027-01-20', 'aprovado')] }) } }), months: {} },
  'tres_periodos_com_concordancia': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ concordaFracionar: true, periodos: [per('p1', '2026-04-06', '2026-04-19', 'usufruido'), per('p2', '2026-09-14', '2026-09-23', 'usufruido')] }) } }), months: {} },
  'abono_informado': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ abono: 10, abonoInformado: true, periodos: [per('p1', '2027-02-01', '2027-02-20', 'planejado')] }) } }), months: {} },
  'direito_24_por_faltas': { ferias: plano(), months: mesesComFaltas('2025-08', 8) },
  'direito_12_por_faltas': { ferias: plano(), months: Object.assign(mesesComFaltas('2025-06', 14), mesesComFaltas('2025-09', 14)) },
  'jornada_seis_por_um': { ferias: plano({ config: cfg({ diasTrabalhados: [1, 2, 3, 4, 5, 6], dsr: 0 }) }), months: {} },
  'dsr_no_domingo_e_uf_df': { ferias: plano({ config: cfg({ uf: 'DF', feriadosLocais: [{ data: '12-07', nome: 'aniversario do local' }, { data: '2027-01-20', nome: 'um dia so' }] }) }), months: {} },
  'leitura_estrita': { ferias: plano({ config: cfg({ leituraInicio: 'estrita', leituraInicioEscolhida: true }) }), months: {} },
  'admissao_29_de_fevereiro': { ferias: plano({ admissao: '2020-02-29' }), months: {} },
  'aquisitivo_ajustado': { ferias: plano({ admissao: '2018-05-14', aquisitivoIni: '2025-09-01' }), months: {} },
  'virada_de_ano_no_concessivo': { ferias: plano({ admissao: '2020-12-01', ciclos: { '2025-12-01': ciclo({ periodos: [per('p1', '2027-12-13', '2027-12-30', 'planejado')] }) } }), months: {} },
  'ciclo_vencendo_prazo_de_venda': { ferias: plano({ admissao: '2025-12-20' }), months: {} },
  'direito_informado_zero': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ direito: 0, direitoInformado: true }) } }), months: {} },
  'periodos_sobrepostos': { ferias: plano({ ciclos: { '2025-03-02': ciclo({ concordaFracionar: true, periodos: [per('p1', '2026-07-06', '2026-07-20', 'planejado'), per('p2', '2026-07-15', '2026-07-25', 'planejado')] }) } }), months: {} },
  'sem_admissao': { ferias: plano({ admissao: '' }), months: {} },
  'plano_invalido_data': { ferias: plano({ admissao: '2020-13-45' }), months: {} },
  'plano_invalido_ciclos': { ferias: plano({ ciclos: [] }), months: {} },
  'plano_invalido_uf': { ferias: plano({ config: cfg({ uf: 'XX' }) }), months: {} },
};

/* As funcoes do motor que os cenarios usam. A pagina e o modulo gerado precisam oferecer todas. */
const USADAS = ['validaFerias', 'ciclosAgora', 'fContexto', 'dadosCiclo', 'fSaldo', 'pendencias', 'fFaltasCiclo', 'fDicaOuro',
  'fMelhorCombinacao', 'fOuroBase', 'prazoPeriodo', 'fDur', 'fCombinacao', 'fParam', 'fInicio', 'fAvalia'];

/* Roda um cenario num motor. `abre(ferias, months)` devolve o motor ja com esse estado: a pagina
   muda as suas variaveis; o modulo gerado cria um motor novo (criaMotor). */
function rodaCenario(abre, c) {
  const ferias = JSON.parse(JSON.stringify(c.ferias)), months = JSON.parse(JSON.stringify(c.months));
  const m = abre(ferias, months);
  const r = { valida: m.validaFerias(ferias) };
  if (r.valida) return r;
  const cs = m.ciclosAgora();
  r.ciclos = cs ? cs.lista.map((x) => x.chave) : null;
  r.emenda = cs ? cs.emenda : null;
  r.emConcessivo = cs ? cs.emConcessivo.map((x) => x.chave) : null;
  r.emAquisitivo = cs && cs.emAquisitivo ? cs.emAquisitivo.chave : null;
  r.porCiclo = {};
  if (!cs) return r;
  const ctx = m.fContexto();
  for (const c1 of cs.lista) {
    const d = m.dadosCiclo(c1, false);
    const o = {};
    o.saldo = m.fSaldo(c1, d, null, m.hoje());
    o.saldoComPendencias = m.fSaldo(c1, d, m.pendencias(c1), m.hoje());
    o.faltas = m.fFaltasCiclo(c1);
    o.dica = m.fDicaOuro(c1, ctx);
    o.melhor = m.fMelhorCombinacao(c1, ctx, {});
    o.melhorComConcordancia = m.fMelhorCombinacao(c1, ctx, { concorda: true, max: 3 });
    o.ouroBase = m.fOuroBase(c1);
    o.prazos = (d.periodos || []).map((p) => m.prazoPeriodo(p));
    o.durs = (d.periodos || []).map(m.fDur);
    o.combinacao = m.fCombinacao(o.durs, d.concordaFracionar, m.fParam().maxPeriodos);
    /* inicio e avaliacao de datas escolhidas: uma em cada dia da semana, perto de feriados */
    o.inicios = {};
    o.avalia = {};
    for (const dia of ['2027-01-04', '2027-02-05', '2027-03-26', '2027-04-19', '2027-04-20', '2027-04-30', '2027-06-04', '2027-07-06', '2027-09-04', '2027-10-11', '2027-12-23', '2027-12-30', '2028-01-04']) {
      o.inicios[dia] = m.fInicio(dia, ctx);
      o.avalia[dia + ':20'] = m.fAvalia(dia, 20, ctx);
      o.avalia[dia + ':5'] = m.fAvalia(dia, 5, ctx);
    }
    r.porCiclo[c1.chave] = o;
  }
  return r;
}

/* A saida inteira dos motores passa de 1 MB. A referencia guarda, por campo, uma impressao digital
   (SHA-256 do JSON com chaves em ordem) e, onde cabe, o valor legivel para quem for investigar. */
const crypto = require('node:crypto');
const canon = (v) => JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map((c) => [c, x[c]])) : x));
const sha = (v) => crypto.createHash('sha256').update(canon(v === undefined ? null : v)).digest('hex').slice(0, 20);

function reduz(r) {
  if (!r.porCiclo) return r;
  const fora = { ...r, porCiclo: {} };
  for (const [chave, o] of Object.entries(r.porCiclo)) {
    const c = {};
    for (const [campo, v] of Object.entries(o)) c[campo] = { sha: sha(v) };
    c.saldo.legivel = { direito: o.saldo.direito, livre: o.saldo.livre, faltas: o.saldo.faltas, motivos: o.saldo.motivos };
    c.dica.legivel = o.dica.vazio ? { vazio: true, motivo: o.dica.motivo } : { cenarios: o.dica.cenarios.length, melhor: { venda: o.dica.cenarios[0].venda, n: o.dica.cenarios[0].n, fora: o.dica.cenarios[0].fora, periodos: o.dica.cenarios[0].periodos } };
    c.melhor.legivel = o.melhor.vazio ? { vazio: true, motivo: o.melhor.motivo } : { periodos: o.melhor.periodos, descanso: o.melhor.descanso };
    fora.porCiclo[chave] = c;
  }
  return fora;
}

module.exports = { CENARIOS, HOJE, USADAS, rodaCenario, reduz, plano, ciclo, per, cfg };
