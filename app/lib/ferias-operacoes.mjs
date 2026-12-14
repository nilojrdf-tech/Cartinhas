/* Operações de férias do servidor (contrato ferias/1). Funções puras: recebem o contexto da conta
   e a entrada, e devolvem dados simples. Quem calcula é sempre o motor (ferias-motor.mjs), o mesmo
   código da página. As frases são fixas e escritas aqui, uma vez; o assistente só as lê.

   Nada aqui grava no plano de férias. */

import { criaMotor, VERSAO_MOTOR } from './ferias-motor.mjs';

export { VERSAO_MOTOR };
export const CONTRATO = 'ferias/1';
export const FRASE_SIMULACAO = 'É uma simulação. Quem aprova é a sua chefia, pelo sistema oficial.';
export const ERRO = (codigo, frase) => ({ erro: codigo, frase });

const RE_ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const pad = (n) => String(n).padStart(2, '0');
const dtUTC = (iso) => new Date(iso + 'T12:00:00Z');
const isoDe = (d) => d.toISOString().slice(0, 10);
const soma = (iso, n) => { const d = dtUTC(iso); d.setUTCDate(d.getUTCDate() + n); return isoDe(d); };
const diasEntre = (a, b) => Math.round((dtUTC(b) - dtUTC(a)) / 864e5);
const ultimoDia = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const br = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const longa = (iso) => `${+iso.slice(8)} de ${MESES[+iso.slice(5, 7) - 1]} de ${iso.slice(0, 4)}`;
const dataOk = (s) => { const m = RE_ISO.exec(s || ''); return !!m && isoDe(dtUTC(s)) === s; };
const plural = (n, um, varios) => (n === 1 ? um : varios);

/* Datas na entrada: AAAA-MM-DD, DD/MM/AAAA ou DD/MM (o ano é achado dentro de [de, ate]). */
function leData(s, de, ate) {
  if (typeof s !== 'string') return { erro: true };
  s = s.trim();
  if (dataOk(s)) return { iso: s };
  let m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (m) { const iso = `${m[3]}-${pad(+m[2])}-${pad(+m[1])}`; return dataOk(iso) ? { iso } : { erro: true }; }
  m = /^(\d{1,2})\/(\d{1,2})$/.exec(s);
  if (!m) return { erro: true };
  const cand = [];
  for (let y = +de.slice(0, 4); y <= +ate.slice(0, 4); y++) {
    const iso = `${y}-${pad(+m[2])}-${pad(+m[1])}`;
    if (dataOk(iso) && iso >= de && iso <= ate) cand.push(iso);
  }
  if (cand.length === 1) return { iso: cand[0] };
  return cand.length ? { ambigua: cand } : { fora: true };
}

export function abre(ctx) {
  const m = criaMotor(ctx);
  return { m, ctxMotor: m.fContexto(), hoje: ctx.hoje };
}

/* Os períodos que valem hoje, como na tela de Férias: os que estão no prazo para tirar e o que ainda
   está sendo adquirido. Período que nem começou fica de fora: ele não dá dia nenhum agora. */
function abertos(m) {
  const cs = m.ciclosAgora();
  if (!cs) return [];
  const l = [...(cs.emConcessivo || [])];
  if (cs.emAquisitivo && !l.includes(cs.emAquisitivo)) l.push(cs.emAquisitivo);
  return l.filter((c) => c.aqIni);
}

/* Escolhe o período aquisitivo: o informado, ou o mais antigo, ainda dentro do prazo, que tem saldo. */
function escolheCiclo(a, chave) {
  const { m, hoje } = a;
  if (!m.hoje()) return null;
  const lista = abertos(m);
  if (chave) return lista.find((c) => c.chave === chave) || null;
  const comSaldo = lista.filter((c) => m.fSaldo(c, m.dadosCiclo(c, false), null, hoje).livre > 0);
  return (comSaldo[0] || lista[0]) || null;
}
const sem = (cod, f) => ERRO(cod, f);
const SEM_PLANO = sem('SEM_PLANO', 'Ainda não há programação de férias com data de admissão. Informe a admissão no Cartinhas.');
const SEM_CICLO = sem('SEM_CICLO', 'Não achei um período de férias aberto para planejar.');

function vendaDe(a, c, s, d) {
  const P = a.ctxMotor.P, maximo = Math.floor(s.direito * P.abonoFracao + 1e-9), prazo = soma(c.aqFim, -P.abonoPrazoDias);
  let motivo = '';
  if (d.abono > 0) motivo = 'já há dias vendidos neste período';
  else if (maximo <= 0 || s.livre - maximo <= 0) motivo = 'não sobrariam dias para tirar depois da venda';
  else if (a.hoje > prazo) motivo = `o prazo para pedir a venda terminou em ${br(prazo)}`;
  return { podeVender: !motivo, maximo, prazo, ...(motivo ? { motivo } : {}) };
}

const CAMPOS_SITUACAO = ['saldo', 'ciclo', 'periodos', 'prazos', 'venda', 'fracionamento', 'admissao', 'lotacao'];

export function situacao(ctx, entrada) {
  const a = abre(ctx), { m, hoje } = a;
  if (!ctx.ferias || !ctx.ferias.admissao) return SEM_PLANO;
  const campos = Array.isArray(entrada.campos) && entrada.campos.length ? entrada.campos : ['saldo', 'ciclo'];
  for (const k of campos) if (!CAMPOS_SITUACAO.includes(k)) return sem('campo_desconhecido', 'Não conheço esse campo.');
  if (entrada.ciclo != null && !dataOk(entrada.ciclo)) return sem('DATA_INVALIDA', 'Não entendi a data.');
  const c = escolheCiclo(a, entrada.ciclo);
  if (!c) return SEM_CICLO;
  const d = m.dadosCiclo(c, false), s = m.fSaldo(c, d, null, hoje), P = a.ctxMotor.P, per = d.periodos || [];
  const out = { ciclo: c.chave }, f = [];
  const livreDe = (x) => m.fSaldo(x, m.dadosCiclo(x, false), null, hoje).livre;
  const aberto = abertos(m).filter((x) => x.chave !== c.chave && livreDe(x) > 0).length;
  if (aberto) out.outrosCiclos = aberto;
  /* o período escolhido ainda está sendo adquirido: os dias dele só valem depois do fim do aquisitivo */
  const adquirindo = hoje <= c.aqFim;
  const vistos = new Set(campos);
  if (vistos.has('saldo')) {
    const usados = s.usufruido + s.aprovado + s.planejado;
    out.saldo = { direito: s.direito, gozados: s.usufruido, programados: s.aprovado + s.planejado, vendidos: s.abono, livre: s.livre };
    if (adquirindo) {
      out.saldo.adquirido = false; out.saldo.completaEm = c.aqFim;
      for (const x of abertos(m).filter((y) => y.chave !== c.chave && y.coIni <= hoje)) {
        const sx = m.fSaldo(x, m.dadosCiclo(x, false), null, hoje);
        f.push(sx.livre > 0
          ? `No período de agora, para tirar até ${longa(x.coFim)}, você tem ${sx.livre} ${plural(sx.livre, 'dia livre', 'dias livres')}.`
          : `No período de agora, para tirar até ${longa(x.coFim)}, você não tem mais dias livres: os ${sx.direito} já foram usados ou marcados.`);
      }
      f.push(`O próximo período terá ${s.direito} dias, mas você ainda está adquirindo esse direito: ele fica completo em ${longa(c.aqFim)}.`
        + (usados ? ` Desses, ${usados} já ${plural(usados, 'está marcado', 'estão marcados')}, e ${plural(s.livre, 'sobra', 'sobram')} ${s.livre}.` : ''));
    } else {
      f.push(`Você tem ${s.livre} ${plural(s.livre, 'dia livre', 'dias livres')} de ${s.direito}`
        + (usados ? `, com ${usados} já ${plural(usados, 'usado ou marcado', 'usados ou marcados')}` : '') + '.');
    }
  }
  if (vistos.has('ciclo')) {
    out.ciclo = { chave: c.chave, aquisitivo: { de: c.aqIni, ate: c.aqFim }, concessivo: { de: c.coIni, ate: c.coFim } };
    f.push(`O período para tirar vai de ${longa(c.coIni)} a ${longa(c.coFim)}.`);
  }
  if (vistos.has('periodos')) {
    out.periodos = per.map((p) => ({
      inicio: p.ini, fim: p.fim, dias: diasEntre(p.ini, p.fim) + 1, fora: m.fAvalia(p.ini, diasEntre(p.ini, p.fim) + 1, a.ctxMotor).descanso,
      estado: p.estado === 'usufruido' ? (p.ini <= hoje && hoje <= p.fim ? 'em_gozo' : 'gozado') : 'programado',
    }));
    f.push(per.length ? `Há ${per.length} ${plural(per.length, 'período registrado', 'períodos registrados')}.` : 'Ainda não há período registrado.');
  }
  if (vistos.has('prazos')) {
    const v = vendaDe(a, c, s, d);
    out.prazos = { limiteParaTirar: c.coFim, limiteParaPedirVenda: v.prazo, diasAteOLimite: Math.max(0, diasEntre(hoje, c.coFim)) };
    f.push(`Faltam ${out.prazos.diasAteOLimite} dias até o limite para tirar.`);
  }
  if (vistos.has('venda')) {
    const v = vendaDe(a, c, s, d);
    out.venda = { podeVender: v.podeVender, maximo: v.maximo, ...(v.motivo ? { motivo: v.motivo } : {}) };
    f.push(v.podeVender ? `Dá para vender até ${v.maximo} dias.` : `Não dá para vender dias: ${v.motivo}.`);
  }
  if (vistos.has('fracionamento')) {
    out.fracionamento = { maxPeriodos: P.maxPeriodos, periodosUsados: per.length, menorPeriodo: P.minDemais, umPeriodoDePeloMenos: P.minMaior };
    f.push(`Pode dividir em até ${P.maxPeriodos} períodos, um deles com pelo menos ${P.minMaior} dias.`);
  }
  if (vistos.has('admissao')) { out.admissao = ctx.ferias.admissao; f.push(`A admissão é ${longa(ctx.ferias.admissao)}.`); }
  if (vistos.has('lotacao')) { out.lotacao = (ctx.ferias.config && ctx.ferias.config.uf) || ''; f.push(out.lotacao ? `A lotação é ${out.lotacao}.` : 'A lotação não foi informada.'); }
  out.frase = f.join(' ');
  return out;
}

/* A regra de início, o saldo, o prazo, o encontro com períodos já marcados e a divisão em períodos. */
function checa(a, c, ini, dias) {
  const { m, hoje } = a, d = m.dadosCiclo(c, false), s = m.fSaldo(c, d, null, hoje), P = a.ctxMotor.P, motivos = [];
  const fim = soma(ini, dias - 1), per = (d.periodos || []);
  const durs = per.map((p) => diasEntre(p.ini, p.fim) + 1), max = P.maxPeriodos;
  if (ini <= hoje) motivos.push('DATA_PASSADA');
  if (!m.fInicio(ini, a.ctxMotor).ok) motivos.push('INICIO_ANTES_DE_FERIADO');
  if (dias > s.livre) motivos.push('SALDO_INSUFICIENTE');
  if (ini < c.coIni || fim > c.coFim) motivos.push('FORA_DO_CONCESSIVO');
  if (per.some((p) => ini <= p.fim && p.ini <= fim)) motivos.push('SOBREPOE_PERIODO');
  if (!motivos.includes('SALDO_INSUFICIENTE')) {
    const resto = s.livre - dias, todos = durs.concat([dias]);
    const ok = resto === 0 ? m.fCombinacao(todos, true, max).ok : [1, 2, 3].some((n) => m.fOuroCabe(todos, resto, n, max));
    if (!ok) motivos.push('FRACIONAMENTO_INVALIDO');
  }
  return { motivos, fim, livre: s.livre };
}
const FRASE_MOTIVO = {
  INICIO_ANTES_DE_FERIADO: 'Não pode começar nos dois dias antes de feriado ou do repouso semanal.',
  SALDO_INSUFICIENTE: 'Você não tem dias livres suficientes.',
  FRACIONAMENTO_INVALIDO: 'Do jeito que ficaria, os períodos não respeitam a regra de divisão.',
  FORA_DO_CONCESSIVO: 'Esse período passa do prazo para tirar as férias.',
  PRAZO_VENDA_VENCIDO: 'O prazo para pedir a venda de dias já passou.',
  SOBREPOE_PERIODO: 'Bate com um período que já está marcado.',
  DATA_PASSADA: 'Essa data já passou.',
  DATA_INVALIDA: 'Não entendi a data.',
};
export const FRASES_MOTIVO = FRASE_MOTIVO;

export function validar(ctx, entrada) {
  if (!ctx.ferias || !ctx.ferias.admissao) return SEM_PLANO;
  const a = abre(ctx), { m, hoje } = a;
  const dias = entrada.dias;
  if (!Number.isInteger(dias) || dias < 1 || dias > 366) return sem('DATA_INVALIDA', 'Não entendi quantos dias.');
  const c = escolheCiclo(a, entrada.ciclo);
  if (!c) return SEM_CICLO;
  const lido = leData(entrada.inicio, soma(hoje, 1), soma(hoje, 800));
  if (lido.erro || lido.fora) return { vale: false, inicio: null, fim: null, dias, fora: null, motivos: ['DATA_INVALIDA'], frase: FRASE_MOTIVO.DATA_INVALIDA };
  if (lido.ambigua) return sem('DATA_AMBIGUA', 'Essa data cai duas vezes no período. Diga o ano.');
  const ini = lido.iso, r = checa(a, c, ini, dias);
  const fora = r.motivos.includes('DATA_PASSADA') ? null : m.fAvalia(ini, dias, a.ctxMotor).descanso;
  const out = { vale: !r.motivos.length, inicio: ini, fim: r.fim, dias, fora, motivos: r.motivos };
  if (!out.vale) {
    for (let k = 1; k <= 60 && !out.alternativa; k++) for (const x of [soma(ini, k), soma(ini, -k)]) {
      if (x <= hoje || checa(a, c, x, dias).motivos.length) continue;
      out.alternativa = { inicio: x, fim: soma(x, dias - 1), fora: m.fAvalia(x, dias, a.ctxMotor).descanso }; break;
    }
  }
  out.frase = out.vale
    ? `Pode: de ${longa(ini)} a ${longa(r.fim)}, ${dias} dias de férias e ${fora} dias seguidos fora.`
    : r.motivos.map((k) => FRASE_MOTIVO[k]).join(' ') + (out.alternativa ? ` O início válido mais perto é ${longa(out.alternativa.inicio)}.` : '');
  return out;
}

/* ---- propor_preferencias: entende o que a pessoa disse, sem buscar nada ---- */
export const CAMPOS_PROPOSTA = ['janela', 'minimoGozo', 'minimoFora', 'vender', 'periodos', 'ciclo'];
const PARTES = ['inteiro', 'primeira_quinzena', 'segunda_quinzena'];

function janelaDe(a, c, j, duvidas) {
  const de0 = a.hoje > c.coIni ? soma(a.hoje, 1) : c.coIni, ate0 = c.coFim;
  if (!j || typeof j !== 'object') return null;
  let de, ate;
  if (j.mes != null) {
    if (!Number.isInteger(j.mes) || j.mes < 1 || j.mes > 12) { duvidas.push('MES_INVALIDO'); return null; }
    const anos = j.ano ? [+j.ano] : [];
    if (!j.ano) for (let y = +de0.slice(0, 4); y <= +ate0.slice(0, 4); y++) anos.push(y);
    const part = PARTES.includes(j.parte) ? j.parte : 'inteiro';
    const cand = anos.map((y) => {
      const u = ultimoDia(y, j.mes), i = part === 'segunda_quinzena' ? 16 : 1, f = part === 'primeira_quinzena' ? 15 : u;
      return { de: `${y}-${pad(j.mes)}-${pad(i)}`, ate: `${y}-${pad(j.mes)}-${pad(f)}` };
    }).filter((x) => x.ate >= de0 && x.de <= ate0);
    if (!cand.length) { duvidas.push('JANELA_FORA_DO_PRAZO'); return null; }
    if (cand.length > 1) { duvidas.push('MES_AMBIGUO'); return { ambiguo: cand, mes: j.mes }; }
    ({ de, ate } = cand[0]);
  } else if (j.de || j.ate) {
    const a1 = j.de ? leData(j.de, de0, ate0) : { iso: de0 }, a2 = j.ate ? leData(j.ate, de0, ate0) : { iso: ate0 };
    if (a1.erro || a2.erro) { duvidas.push('DATA_INVALIDA'); return null; }
    if (a1.fora || a2.fora) { duvidas.push('JANELA_FORA_DO_PRAZO'); return null; }
    if (a1.ambigua || a2.ambigua) { duvidas.push('MES_AMBIGUO'); return null; }
    de = a1.iso; ate = a2.iso;
    if (de > ate) { duvidas.push('DATA_INVALIDA'); return null; }
  } else return null;
  if (ate < de0 || de > ate0) { duvidas.push('JANELA_FORA_DO_PRAZO'); return null; }
  const modo = j.modo === 'caber' || j.modo === 'comecar' ? j.modo : null;
  if (!modo) duvidas.push('MODO_INDEFINIDO');
  return { de, ate, modo: modo || 'comecar', parte: PARTES.includes(j.parte) ? j.parte : null, mes: j.mes != null ? j.mes : null };
}

const FRASE_DUVIDA = {
  MES_AMBIGUO: (x) => x && x.mes ? `${MESES[x.mes - 1][0].toUpperCase() + MESES[x.mes - 1].slice(1)} de ${x.ambiguo.map((q) => q.de.slice(0, 4)).join(' ou de ')}?` : 'Qual ano?',
  JANELA_FORA_DO_PRAZO: () => 'Esse mês fica fora do prazo. Quer ver o mais perto dele?',
  MODO_INDEFINIDO: () => 'Você quer começar nessa data ou quer as férias inteiras dentro dela?',
  VENDA_PARCIAL: (x) => `Só dá para vender ${x || 'o máximo'} dias ou nenhum. Qual prefere?`,
  MINIMOS_EM_CONFLITO: (x) => `Você tem ${x} dias livres. Quer ver com ${x}?`,
  TUDO_NA_JANELA: () => 'Hoje só consigo prender o período principal ao mês. Sigo assim?',
  SEM_PREFERENCIA: () => 'Quer que eu procure o melhor aproveitamento sem restrição?',
  DATA_INVALIDA: () => 'Não entendi a data.',
  MES_INVALIDO: () => 'Qual mês?',
};

/* "anterior" são os campos da proposta antiga (para corrigir só um); devolve os campos novos já mesclados. */
export function propor(ctx, entrada) {
  if (!ctx.ferias || !ctx.ferias.admissao) return SEM_PLANO;
  const a = abre(ctx), { m, hoje } = a;
  const c = escolheCiclo(a, entrada.ciclo || (entrada.anterior && entrada.anterior.ciclo));
  if (!c) return SEM_CICLO;
  const campos = { ...(entrada.anterior || {}) };
  for (const k of CAMPOS_PROPOSTA) if (k !== 'ciclo' && entrada[k] !== undefined) campos[k] = entrada[k];
  const d = m.dadosCiclo(c, false), s = m.fSaldo(c, d, null, hoje), vd = vendaDe(a, c, s, d);
  const duvidas = [], info = {}, entendi = [];
  const jan = janelaDe(a, c, campos.janela, duvidas);
  info.janela = jan && !jan.ambiguo ? jan : null;
  if (jan && jan.ambiguo) info.ambiguo = jan;
  if (info.janela) {
    const j = info.janela;
    const nome = j.mes != null ? `${j.parte === 'primeira_quinzena' ? 'a primeira quinzena de ' : j.parte === 'segunda_quinzena' ? 'a segunda quinzena de ' : ''}${MESES[j.mes - 1]} de ${j.de.slice(0, 4)}`
      : `${longa(j.de)} a ${longa(j.ate)}`;
    entendi.push(j.modo === 'caber' ? `O período principal fica inteiro dentro de ${nome}.` : `O período principal começa em ${nome}.`);
    entendi.push(`Somente o período principal ${j.modo === 'caber' ? 'cabe' : 'começa'} na janela; os outros podem cair em outros meses.`);
  }
  let vender = campos.vender;
  if (vender != null && !['nao', 'maximo', 'tanto_faz'].includes(vender)) {
    if (vender === 0) vender = 'nao';
    else if (vender === vd.maximo) vender = 'maximo';
    else { duvidas.push('VENDA_PARCIAL'); info.venda = vd.maximo; vender = null; }
  }
  if (vender === 'maximo' && !vd.podeVender) { entendi.push(`Não dá para vender dias: ${vd.motivo}.`); vender = 'nao'; }
  if (vender === 'nao') entendi.push('Sem vender dias.');
  if (vender === 'maximo') entendi.push(`Vendendo ${vd.maximo} dias.`);
  if (vender === 'tanto_faz') entendi.push('Vender dias ou não, tanto faz.');
  const intOk = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
  let minGozo = 0, minFora = 0, periodos = 0;
  if (campos.minimoGozo != null) { if (intOk(campos.minimoGozo, 5, 30)) { minGozo = campos.minimoGozo; entendi.push(`Pelo menos ${minGozo} dias de férias no período principal.`); } else duvidas.push('MINIMOS_EM_CONFLITO'); }
  if (campos.minimoFora != null) { if (intOk(campos.minimoFora, 5, 60)) { minFora = campos.minimoFora; entendi.push(`Pelo menos ${minFora} dias seguidos fora no período principal.`); } else duvidas.push('MINIMOS_EM_CONFLITO'); }
  const disponivel = vender === 'maximo' ? s.livre - vd.maximo : s.livre;
  if (minGozo > disponivel) { duvidas.push('MINIMOS_EM_CONFLITO'); info.livre = disponivel; }
  if (campos.periodos != null && campos.periodos !== 'tanto_faz') {
    if (intOk(campos.periodos, 1, 3)) { periodos = campos.periodos; entendi.push(periodos === 1 ? 'Tudo de uma vez.' : `Em ${periodos} períodos.`); }
    else duvidas.push('MINIMOS_EM_CONFLITO');
  }
  if (info.janela && info.janela.modo === 'caber' && periodos !== 1 && !duvidas.includes('MODO_INDEFINIDO')) duvidas.push('TUDO_NA_JANELA');
  const restringe = info.janela || vender === 'nao' || vender === 'maximo' || minGozo || minFora || periodos;
  if (!restringe && !duvidas.length) duvidas.push('SEM_PREFERENCIA');
  const lista = [...new Set(duvidas)];
  const primeira = lista[0];
  const frase = lista.length
    ? FRASE_DUVIDA[primeira](primeira === 'MES_AMBIGUO' ? info.ambiguo : primeira === 'VENDA_PARCIAL' ? info.venda : primeira === 'MINIMOS_EM_CONFLITO' ? (info.livre != null ? info.livre : s.livre) : undefined)
    : `Entendi assim: ${entendi.join(' ')} Toque em Buscar para ver as opções.`;
  return {
    campos, ciclo: c.chave, entendi, duvidas: lista, frase,
    resolvido: lista.length ? null : { janela: info.janela || null, vender: vender || 'tanto_faz', periodos, minGozo, minFora, ciclo: c.chave },
  };
}

/* ---- buscar_opcoes: roda só com o que foi aceito ---- */
export function buscar(ctx, entrada) {
  if (!ctx.ferias || !ctx.ferias.admissao) return SEM_PLANO;
  const a = abre(ctx), { m, hoje } = a, r = entrada.resolvido;
  if (!r) return sem('SEM_ACEITE', 'Confira o que entendi e toque em Buscar.');
  const c = escolheCiclo(a, r.ciclo);
  if (!c) return SEM_CICLO;
  const res = m.buscaComJanela(c, a.ctxMotor, {
    janela: r.janela ? { de: r.janela.de, ate: r.janela.ate, modo: r.janela.modo } : undefined,
    vender: r.vender, periodos: r.periodos || 0, minGozo: r.minGozo || 0, minFora: r.minFora || 0,
  });
  if (res.vazio) return { opcoes: [], motivo: res.codigo, frase: res.motivo };
  const opcoes = res.opcoes.map((o, i) => {
    const per = o.periodos.map((p) => ({ inicio: p.ini, fim: p.fim, dias: diasEntre(p.ini, p.fim) + 1, fora: p.descanso, principal: !!p.principal }));
    const condicoes = o.venda ? [{ codigo: 'PEDIR_VENDA_ATE', data: soma(c.aqFim, -a.ctxMotor.P.abonoPrazoDias) }] : [];
    const principal = per.find((p) => p.principal) || per[0];
    const frase = `A melhor opção é ${per.length === 1 ? 'de' : 'começando em'} ${longa(principal.inicio)}${per.length === 1 ? ' a ' + longa(principal.fim) : ''}: `
      + `${o.dias} dias de férias e ${o.fora} dias fora${o.venda ? `, vendendo ${o.venda} dias` : ''}${per.length > 1 ? `, em ${per.length} períodos` : ''}.`;
    return { id: 'op' + (i + 1), periodos: per, diasDeFerias: o.dias, diasFora: o.fora, diasVendidos: o.venda, condicoes, frase };
  });
  return { opcoes, frase: opcoes[0].frase };
}

export function executa(op, ctx, entrada) {
  switch (op) {
    case 'situacao': return situacao(ctx, entrada || {});
    case 'propor': return propor(ctx, entrada || {});
    case 'buscar': return buscar(ctx, entrada || {});
    case 'validar': return validar(ctx, entrada || {});
    default: return sem('operacao_desconhecida', 'Operação desconhecida.');
  }
}
