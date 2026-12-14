'use strict';
/* Confere o que o assistente FALOU contra o que o motor calculou (plano, secao 3.6).

   O modelo recebe a "frase" pronta do motor e deve le-la exatamente. Aqui o servidor compara a
   transcricao da fala com os campos do resultado, um a um e pelo significado: inicio, fim, ano, dias
   de ferias, dias fora, dias vendidos e numero de periodos. Uma lista solta de algarismos nao serve:
   nao pegaria a troca entre "20 de ferias" e "23 fora".

   Funcao pura, sem rede e sem banco. Devolve { estado, achados } com estado
     ok             tudo o que se esperava bateu
     divergente     algum campo foi dito diferente do calculado
     nao_conferida  algum campo nao pode ser interpretado na transcricao (conta como divergencia na
                    qualificacao: nao se pode afirmar que a voz acertou) */

const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const UNID = { zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13,
  catorze: 14, quatorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50,
  sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300,
  quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600, setecentos: 700, setecentas: 700,
  oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900, primeiro: 1 };

/* minusculas, sem acento, pontuacao vira espaco (virgula e ponto entre digitos ficam) */
function normaliza(t) {
  return String(t == null ? '' : t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2')              // 2.027 -> 2027
    .replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/* "vinte e tres dias" -> "23 dias"; "dois mil e vinte e sete" -> "2027" */
function numerosPorExtenso(norm) {
  const w = norm.split(' ').filter(Boolean), out = [];
  const ehNum = (x) => x != null && (Object.prototype.hasOwnProperty.call(UNID, x) || x === 'mil');
  for (let i = 0; i < w.length; i++) {
    if (!ehNum(w[i])) { out.push(w[i]); continue; }
    let total = 0, cur = 0, j = i, liga = true;   // liga: este numero pode se juntar ao anterior
    for (; j < w.length; j++) {
      const x = w[j];
      if (x === 'mil') { total += (cur || 1) * 1000; cur = 0; liga = true; continue; }
      if (Object.prototype.hasOwnProperty.call(UNID, x)) {
        if (!liga && j > i) break;                          // "2027 vinte dias": sao dois numeros
        cur += UNID[x]; liga = false; continue;
      }
      if (x === 'e' && ehNum(w[j + 1]) && j > i) { liga = true; continue; }   // "vinte e tres", "mil e vinte"
      break;
    }
    out.push(String(total + cur));
    i = j - 1;
  }
  return out.join(' ');
}

const prepara = (t) => numerosPorExtenso(normaliza(t));

/* Quando o numero do dia vem de "primeiro de julho", numerosPorExtenso ja o virou 1. */
function temData(txt, dia, mes) {
  const m = MESES[mes - 1];
  if (new RegExp(`(^| )${dia} de ${m}( |$)`).test(txt)) return true;
  // forma abreviada de intervalo no mesmo mes: "6 a 25 de julho"
  if (new RegExp(`(^| )${dia} a \\d{1,2} de ${m}( |$)`).test(txt)) return true;
  if (new RegExp(`(^| )\\d{1,2} a ${dia} de ${m}( |$)`).test(txt)) return true;
  return false;
}

/* esperado: { datas:[{dia,mes,ano}], diasFerias?, diasFora?, diasVendidos?, periodos? } */
function confere(esperado, fala) {
  const txt = prepara(fala);
  const achados = [];
  const marca = (campo, situacao, esp, visto) => achados.push({ campo, situacao, esperado: esp, visto });
  if (!txt) { return { estado: 'nao_conferida', achados: [{ campo: 'fala', situacao: 'vazia' }] }; }

  for (const d of esperado.datas || []) {
    const nome = `data ${d.dia}/${d.mes}`;
    marca(nome, temData(txt, d.dia, d.mes) ? 'ok' : 'ausente', `${d.dia}/${d.mes}`, null);
  }
  // o ano, quando dito, tem de bater com algum ano esperado
  const anosEsp = new Set((esperado.datas || []).map((d) => d.ano).filter(Boolean));
  if (anosEsp.size) {
    const ditos = [...txt.matchAll(/(^| )(20\d\d)( |$)/g)].map((m) => +m[2]);
    if (ditos.length) { const errado = ditos.find((a) => !anosEsp.has(a)); marca('ano', errado ? 'diferente' : 'ok', [...anosEsp].join('/'), errado || null); }
  }
  const numero = (campo, re, esp) => {
    if (esp == null) return;
    const m = re.exec(txt);
    if (!m) return marca(campo, 'ausente', esp, null);
    marca(campo, +m[1] === esp ? 'ok' : 'diferente', esp, +m[1]);
  };
  numero('dias de ferias', /(\d+) dias? de ferias/, esperado.diasFerias);
  numero('dias fora', /(\d+) dias? (?:seguidos )?fora/, esperado.diasFora);
  if (esperado.diasVendidos) numero('dias vendidos', /vendendo (\d+)/, esperado.diasVendidos);
  if (esperado.periodos > 1) numero('periodos', /em (\d+) periodos/, esperado.periodos);

  const dif = achados.some((a) => a.situacao === 'diferente');
  const aus = achados.some((a) => a.situacao === 'ausente' || a.situacao === 'vazia');
  // "ausente" de uma data combinada com um numero diferente tambem e divergencia clara
  return { estado: dif ? 'divergente' : aus ? 'nao_conferida' : 'ok', achados };
}

/* O que se espera de cada resultado do motor. So buscar e validar (valido) tem numeros a conferir. */
function esperadoDe(operacao, r) {
  const data = (iso) => (typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? { dia: +iso.slice(8), mes: +iso.slice(5, 7), ano: +iso.slice(0, 4) } : null);
  if (operacao === 'buscar' && r && Array.isArray(r.opcoes) && r.opcoes.length) {
    const o = r.opcoes[0], per = o.periodos || [], p = per.find((x) => x.principal) || per[0];
    if (!p) return null;
    const datas = [data(p.inicio)];
    if (per.length === 1) datas.push(data(p.fim));
    return { frase: r.frase || o.frase, datas: datas.filter(Boolean), diasFerias: o.diasDeFerias, diasFora: o.diasFora, diasVendidos: o.diasVendidos || 0, periodos: per.length };
  }
  if (operacao === 'validar' && r && r.vale === true) {
    return { frase: r.frase, datas: [data(r.inicio), data(r.fim)].filter(Boolean), diasFerias: r.dias, diasFora: r.fora };
  }
  return null;
}

module.exports = { confere, esperadoDe, normaliza, numerosPorExtenso, prepara, MESES };
