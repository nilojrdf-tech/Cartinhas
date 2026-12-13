'use strict';
/* Serviço de férias do servidor (contrato ferias/1, app/contrato-ferias-v1.md).

   - monta, para cada pedido, o contexto da conta: plano de férias, meses do ponto e dispensas;
   - roda o motor num worker, um pedido por vez, com prazo: passou do prazo, o worker é encerrado e
     o pedido volta com TEMPO_ESGOTADO, sem travar o resto do servidor;
   - guarda UMA proposta por conta, na memória, por 15 minutos (o aceite só vem do botão Buscar);
   - nada aqui grava no plano de férias. */

const path = require('node:path');
const crypto = require('node:crypto');
const { Worker } = require('node:worker_threads');
const { Recusa } = require('./contas');
const ponto = require('./ponto');

const CONTRATO = 'ferias/1';
const VALIDADE_PROPOSTA_MS = 15 * 60 * 1000;
const ENTRADA_MAX = 2048;
const PERMITIDOS = {
  situacao: ['campos', 'ciclo'],
  propor: ['janela', 'minimoGozo', 'minimoFora', 'vender', 'periodos', 'ciclo', 'proposta'],
  buscar: ['proposta', 'versao'],
  validar: ['inicio', 'dias', 'ciclo'],
  aceitar: ['proposta', 'versao'],
};
const PROIBIDOS = ['confirmado', 'aceito', 'aceite', 'aceitar', 'matricula', 'conta', 'contaId', 'email', 'nome'];

function hojeSaoPaulo(agora = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora);
}

function criaServico({ db, agora = () => new Date(), prazoMs = 8000, maxFila = 8, arquivoTrabalhador } = {}) {
  const arquivo = arquivoTrabalhador || path.join(__dirname, 'ferias-trabalhador.mjs');
  let worker = null, ocupado = null;
  const fila = [];
  const propostas = new Map();   // contaId -> { id, versao, campos, resolvido, duvidas, aceita, criadoEm }
  let motorVersao = null;

  function abreWorker() {
    const w = new Worker(arquivo);
    w.on('message', (msg) => {
      if (!ocupado || msg.id !== ocupado.id) return;
      const o = ocupado; ocupado = null; clearTimeout(o.timer);
      msg.falha ? o.rejeita(new Recusa('motor_falhou', 'Não consegui calcular agora.', 500)) : o.resolve(msg.res);
      proximo();
    });
    w.on('error', () => derruba(new Recusa('motor_falhou', 'Não consegui calcular agora.', 500)));
    w.on('exit', () => { if (worker === w) worker = null; });
    return w;
  }
  function derruba(erro) {
    const w = worker; worker = null;
    if (w) w.terminate().catch(() => {});
    if (ocupado) { const o = ocupado; ocupado = null; clearTimeout(o.timer); o.rejeita(erro); }
    proximo();
  }
  function proximo() {
    if (ocupado || !fila.length) return;
    const t = fila.shift();
    if (!worker) worker = abreWorker();
    ocupado = t;
    t.timer = setTimeout(() => derruba(new Recusa('TEMPO_ESGOTADO', 'A busca demorou demais. Tente com menos restrições.', 503)), prazoMs);
    worker.postMessage({ id: t.id, op: t.op, ctx: t.ctx, entrada: t.entrada });
  }
  let seq = 0;
  function roda(op, ctx, entrada) {
    if (fila.length >= maxFila) return Promise.reject(new Recusa('ocupado', 'Muitos pedidos ao mesmo tempo. Tente de novo em instantes.', 503));
    return new Promise((resolve, rejeita) => { fila.push({ id: ++seq, op, ctx, entrada, resolve, rejeita }); proximo(); });
  }

  /* o que o motor precisa saber da conta: o plano, os meses do ponto e as dispensas */
  function contexto(contaId) {
    const d = ponto.doc(db, contaId, 'ferias');
    const months = {};
    for (const l of db.prepare('SELECT data FROM dias WHERE conta_id = ? GROUP BY substr(data,1,7)').all(contaId)) {
      const ym = l.data.slice(0, 7);
      months[ym] = { days: ponto.mes(db, contaId, ym).dias };
    }
    const dispensas = {};
    for (const f of ponto.feriados(db)) if (f.tipo === 'dispensa') dispensas[f.data] = f.nome;
    return { rev: d.rev, ctx: { ferias: d.valor, months, hoje: hojeSaoPaulo(agora()), dispensas } };
  }

  function confere(op, entrada) {
    if (entrada == null) entrada = {};
    if (typeof entrada !== 'object' || Array.isArray(entrada)) throw new Recusa('formato', 'Pedido fora do formato.', 400);
    if (JSON.stringify(entrada).length > ENTRADA_MAX) throw new Recusa('formato', 'Pedido grande demais.', 400);
    for (const k of Object.keys(entrada)) {
      if (PROIBIDOS.includes(k) && op !== 'aceitar') throw new Recusa('campo_desconhecido', 'Campo desconhecido: ' + k, 400);
      if (!PERMITIDOS[op].includes(k)) throw new Recusa('campo_desconhecido', 'Campo desconhecido: ' + k, 400);
    }
    return entrada;
  }

  async function versaoDoMotor() {
    if (!motorVersao) motorVersao = (await import('./ferias-motor.mjs')).VERSAO_MOTOR;
    return motorVersao;
  }
  function versaoRegras() {
    const f = ponto.feriados(db);
    return crypto.createHash('sha256').update(JSON.stringify(f)).digest('hex').slice(0, 12);
  }

  /* contaId vem da sessão, nunca do pedido */
  async function executa(conta, op, entradaBruta) {
    if (!PERMITIDOS[op]) throw new Recusa('operacao_desconhecida', 'Operação desconhecida.', 404);
    const entrada = confere(op, entradaBruta);
    const { rev, ctx } = contexto(conta.id);
    const env = {
      contrato: CONTRATO, motor: await versaoDoMotor(), regras: versaoRegras(), revDoc: rev,
      referencia: { hoje: ctx.hoje, fuso: 'America/Sao_Paulo' }, requisicao: crypto.randomBytes(6).toString('hex'),
    };
    const agoraMs = agora().getTime();
    let p = propostas.get(conta.id);
    if (p && agoraMs - p.criadoEm > VALIDADE_PROPOSTA_MS) { propostas.delete(conta.id); p = null; }

    if (op === 'situacao' || op === 'validar') return { ...env, ...(await roda(op, ctx, entrada)) };

    if (op === 'propor') {
      const { proposta, ...resto } = entrada;
      const anterior = p && proposta && proposta === p.id ? p.campos : null;
      const r = await roda('propor', ctx, { ...resto, anterior });
      if (r.erro) return { ...env, ...r };
      const nova = { id: anterior ? p.id : crypto.randomBytes(5).toString('hex'), versao: anterior ? p.versao + 1 : 1,
        campos: r.campos, resolvido: r.resolvido, duvidas: r.duvidas, aceita: false, criadoEm: agoraMs, revDoc: rev };
      propostas.set(conta.id, nova);
      return { ...env, id: nova.id, versao: nova.versao, entendi: r.entendi, duvidas: r.duvidas, frase: r.frase };
    }

    const semAceite = { ...env, erro: 'SEM_ACEITE', frase: 'Confira o que entendi e toque em Buscar.' };
    if (op === 'aceitar') {      // só o botão da tela chama; o assistente não tem esta ferramenta
      if (!p || entrada.proposta !== p.id || entrada.versao !== p.versao || p.duvidas.length || !p.resolvido) return semAceite;
      p.aceita = true;
      return { ...env, aceito: true, id: p.id, versao: p.versao };
    }
    if (op === 'buscar') {
      if (!p || entrada.proposta !== p.id || entrada.versao !== p.versao || !p.aceita || p.revDoc !== rev) return semAceite;
      return { ...env, ...(await roda('buscar', ctx, { resolvido: p.resolvido })) };
    }
  }

  function fecha() { const w = worker; worker = null; if (w) return w.terminate(); }
  return { executa, fecha, hojeSaoPaulo };
}

module.exports = { criaServico, hojeSaoPaulo, CONTRATO, VALIDADE_PROPOSTA_MS };
