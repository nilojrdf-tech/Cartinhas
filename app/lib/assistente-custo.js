'use strict';
/* Consentimento, limites e gasto do assistente de ferias.

   Tudo que decide "pode abrir uma conversa?" mora aqui, em transacao curta e ANTES de abrir a
   conexao com o Google. Nenhuma transacao fica aberta durante uma chamada de rede.

   Gasto do mes = o que as sessoes fechadas informaram + o que as abertas (ou orfas, de uma queda ou
   reinicio) reservaram. Reserva orfa e cobrada inteira: nao se devolve credito de consumo incerto. */

const { emTransacao, anota } = require('./banco');

const VERSAO_AVISO = 1;
const MICRO = 1e6;
const LIMITES = {
  reservaUsd: 0.30,           // por sessao, voz ou muda
  fracaoOrcamento: 0.8,       // sessao nova so abre se gasto + reservas + nova <= 80% do orcamento
  turnosPorSessao: 20,
  caracteresPorTexto: 4000,
  segundosPorSessao: 300,
  mensagensPorDia: 15,
  mensagensPorMes: 60,
  segundosPorMes: 30 * 60,
  sessoesGlobais: 2,
  chamadasPorTurno: 4,
};
/* US$ por milhao de tokens (gemini-3.8-live, conferido em 13/12/2026) */
const PRECO = { ent: { TEXT: 0.75, AUDIO: 3.0 }, sai: { TEXT: 4.5, AUDIO: 12.0 } };

const diaDe = (ms) => new Date(ms - 3 * 3600e3).toISOString().slice(0, 10);   // dia no fuso de Brasilia

function custoDoUso(u) {
  if (!u) return null;
  const soma = (lista, tab) => (lista || []).reduce((a, d) => a + (d.tokenCount || 0) * (tab[d.modality] != null ? tab[d.modality] : tab.TEXT) / 1e6, 0);
  return Math.round((soma(u.promptTokensDetails, PRECO.ent) + soma(u.responseTokensDetails, PRECO.sai)) * MICRO);
}

function consentimento(db, contaId) {
  const l = db.prepare('SELECT versao, texto, voz, aceito_em FROM assistente_consentimento WHERE conta_id = ?').get(contaId);
  return l ? { versao: l.versao, texto: !!l.texto, voz: !!l.voz, aceitoEm: l.aceito_em } : null;
}
function aceita(db, contaId, { versao, texto, voz }, agoraMs = Date.now()) {
  if (versao !== VERSAO_AVISO) return { erro: 'versao_do_aviso', recado: 'O aviso mudou. Leia de novo e aceite.' };
  if (!texto && !voz) return { erro: 'nada_aceito', recado: 'Escolha texto, voz ou os dois.' };
  db.prepare(`INSERT INTO assistente_consentimento (conta_id, versao, texto, voz, aceito_em) VALUES (?,?,?,?,?)
    ON CONFLICT(conta_id) DO UPDATE SET versao = excluded.versao, texto = excluded.texto, voz = excluded.voz, aceito_em = excluded.aceito_em`)
    .run(contaId, versao, texto ? 1 : 0, voz ? 1 : 0, agoraMs);
  anota(db, contaId, 'assistente.consentimento', `texto=${texto ? 1 : 0} voz=${voz ? 1 : 0}`);
  return { ok: true };
}
function revoga(db, contaId) {
  db.prepare('DELETE FROM assistente_consentimento WHERE conta_id = ?').run(contaId);
  anota(db, contaId, 'assistente.revogou', null);
}

function gastoDoMes(db, agoraMs) {
  const mes = diaDe(agoraMs).slice(0, 7);
  const ini = Date.parse(mes + '-01T03:00:00Z'), fim = Date.parse(new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 1)).toISOString().slice(0, 10) + 'T03:00:00Z');
  const l = db.prepare(`SELECT COALESCE(SUM(COALESCE(fechado_micro_usd, reservado_micro_usd)), 0) micro, COUNT(*) n
    FROM assistente_reservas WHERE aberta_em >= ? AND aberta_em < ?`).get(ini, fim);
  return l.micro;
}
function usoDaConta(db, contaId, agoraMs) {
  const dia = diaDe(agoraMs), mes = dia.slice(0, 7);
  const d = db.prepare('SELECT turnos, segundos FROM assistente_uso WHERE conta_id = ? AND dia = ?').get(contaId, dia) || { turnos: 0, segundos: 0 };
  const m = db.prepare("SELECT COALESCE(SUM(turnos),0) turnos, COALESCE(SUM(segundos),0) segundos FROM assistente_uso WHERE conta_id = ? AND substr(dia,1,7) = ?").get(contaId, mes);
  return { turnosHoje: d.turnos, turnosMes: m.turnos, segundosMes: m.segundos };
}

/* Abre a reserva se tudo estiver dentro dos limites. Devolve { id } ou { recusa: CODIGO, recado }. */
function reserva(db, contaId, { agoraMs = Date.now(), orcamentoUsd, sessoesAbertas = 0, daConta = 0 }) {
  return emTransacao(db, () => {
    if (!consentimento(db, contaId)) return { recusa: 'SEM_CONSENTIMENTO', recado: 'Aceite o aviso do assistente antes de conversar.' };
    if (daConta >= 1) return { recusa: 'SESSAO_ABERTA', recado: 'Você já tem uma conversa aberta.' };
    if (sessoesAbertas >= LIMITES.sessoesGlobais) return { recusa: 'OCUPADO', recado: 'O assistente está ocupado agora. Tente de novo em instantes.' };
    const u = usoDaConta(db, contaId, agoraMs);
    if (u.turnosHoje >= LIMITES.mensagensPorDia) return { recusa: 'LIMITE_DIA', recado: 'Você usou as mensagens de hoje. Volte amanhã ou use os controles da tela.' };
    if (u.turnosMes >= LIMITES.mensagensPorMes) return { recusa: 'LIMITE_MES', recado: 'Você usou as mensagens do mês.' };
    if (u.segundosMes >= LIMITES.segundosPorMes) return { recusa: 'LIMITE_TEMPO', recado: 'Você usou o tempo de conversa do mês.' };
    const novo = Math.round(LIMITES.reservaUsd * MICRO), teto = Math.round(orcamentoUsd * LIMITES.fracaoOrcamento * MICRO);
    if (gastoDoMes(db, agoraMs) + novo > teto) return { recusa: 'ORCAMENTO', recado: 'O assistente descansa até o mês que vem. Os controles da tela seguem funcionando.' };
    const r = db.prepare('INSERT INTO assistente_reservas (conta_id, aberta_em, reservado_micro_usd) VALUES (?,?,?)').run(contaId, agoraMs, novo);
    return { id: Number(r.lastInsertRowid), reservadoMicro: novo };
  });
}

/* Fecha a reserva com o consumo informado pelo Google. Sem informe, fica o reservado inteiro. */
function fecha(db, contaId, reservaId, { custoMicro, turnos = 0, segundos = 0, agoraMs = Date.now() }) {
  return emTransacao(db, () => {
    const r = db.prepare('SELECT reservado_micro_usd, fechado_micro_usd FROM assistente_reservas WHERE id = ? AND conta_id = ?').get(reservaId, contaId);
    if (!r || r.fechado_micro_usd != null) return false;       // nunca conta duas vezes
    const fechado = custoMicro == null ? r.reservado_micro_usd : Math.max(0, Math.round(custoMicro));
    db.prepare('UPDATE assistente_reservas SET fechado_micro_usd = ? WHERE id = ?').run(fechado, reservaId);
    db.prepare(`INSERT INTO assistente_uso (conta_id, dia, turnos, segundos, custo_micro_usd) VALUES (?,?,?,?,?)
      ON CONFLICT(conta_id, dia) DO UPDATE SET turnos = turnos + excluded.turnos, segundos = segundos + excluded.segundos, custo_micro_usd = custo_micro_usd + excluded.custo_micro_usd`)
      .run(contaId, diaDe(agoraMs), turnos, Math.round(segundos), fechado);
    anota(db, contaId, 'assistente.sessao', `turnos=${turnos} s=${Math.round(segundos)} micro_usd=${fechado}`);
    return true;
  });
}

module.exports = { VERSAO_AVISO, LIMITES, PRECO, custoDoUso, consentimento, aceita, revoga, reserva, fecha, gastoDoMes, usoDaConta, diaDe };
