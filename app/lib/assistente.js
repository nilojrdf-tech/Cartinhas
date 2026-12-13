'use strict';
/* Assistente de ferias (fase 4: texto, com o audio mudo).

   O navegador fala com ESTE servidor por WebSocket; este servidor fala com o Gemini Live; o navegador
   nunca fala com o Google. As ferramentas do modelo sao as rotas do servico de ferias (contrato
   ferias/1), sempre com a conta da sessao. Nao existe ferramenta de gravar. O aceite da busca so vem
   do botao Buscar da tela (mensagem "aceite"), nunca do modelo.

   Protocolo (JSON em quadros de texto)
     do navegador: inicio {modo:'texto'} · texto {texto} · aceite {proposta, versao} · fim
     do servidor:  pronto · estado {estado} · legenda {quem, texto} · entendi {proposta} ·
                   opcoes {lista, frase} · aviso {codigo, frase} · fim {motivo} */

const crypto = require('node:crypto');
const ws = require('./ws');
const custo = require('./assistente-custo');
const google = require('./assistente-google');
const { anota } = require('./banco');

const BILHETE_MS = 30 * 1000;
const FERRAMENTA_PARA_OPERACAO = { situacao_ferias: 'situacao', propor_preferencias: 'propor', buscar_opcoes: 'buscar', validar_periodo: 'validar' };
const ENVELOPE = ['contrato', 'motor', 'regras', 'revDoc', 'referencia', 'requisicao'];
const INATIVO_MS = 100 * 1000;

/* o modelo as vezes manda numero como texto e campo vazio: arruma antes de o servico validar */
function arruma(a) {
  const limpa = (o) => { const f = {}; for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined && v !== '') f[k] = v; return f; };
  a = a && typeof a === 'object' && !Array.isArray(a) ? limpa(a) : {};
  const num = (o, k) => { if (typeof o[k] === 'string' && /^\d+$/.test(o[k])) o[k] = +o[k]; };
  for (const k of ['minimoGozo', 'minimoFora', 'periodos', 'vender', 'versao', 'dias']) num(a, k);
  if (a.janela && typeof a.janela === 'object') { a.janela = limpa(a.janela); num(a.janela, 'mes'); num(a.janela, 'ano'); }
  return a;
}

function criaAssistente({ db, cfg, ferias, agora = () => Date.now(), abreLive = google.abreLive }) {
  const bilhetes = new Map();
  const sessoes = new Set();
  const ligado = () => !!(cfg.iaLigada && cfg.iaChave);

  function estado(contaId) {
    return {
      ligada: ligado(), versaoAviso: custo.VERSAO_AVISO,
      consentimento: custo.consentimento(db, contaId),
      limites: { turnosPorSessao: custo.LIMITES.turnosPorSessao, segundosPorSessao: custo.LIMITES.segundosPorSessao, caracteresPorTexto: custo.LIMITES.caracteresPorTexto },
    };
  }

  function bilhete(conta) {
    for (const [k, v] of bilhetes) if (v.ate < agora()) bilhetes.delete(k);
    if (bilhetes.size > 200) return null;
    const b = crypto.randomBytes(24).toString('hex');
    bilhetes.set(b, { contaId: conta.id, ate: agora() + BILHETE_MS });
    return b;
  }

  function recusaHttp(socket, status, texto) {
    try { socket.end(`HTTP/1.1 ${status} ${texto}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); } catch (_) { /* ja caiu */ }
  }

  /* Chamado pelo evento 'upgrade' do servidor, depois de achar a conta pelo cookie. */
  function upgrade(req, socket, cabeca, conta, bilheteApresentado, origens) {
    if (!conta) return recusaHttp(socket, 401, 'Unauthorized');
    if (!ligado()) return recusaHttp(socket, 404, 'Not Found');
    const b = bilhetes.get(bilheteApresentado || '');
    bilhetes.delete(bilheteApresentado || '');                 // uso unico, valendo ou nao
    if (!b || b.ate < agora() || b.contaId !== conta.id) return recusaHttp(socket, 403, 'Forbidden');
    if (!custo.consentimento(db, conta.id)) return recusaHttp(socket, 403, 'Forbidden');
    const conn = ws.aceita(req, socket, cabeca, { origens, maxQuadro: 64 * 1024, maxMensagem: 64 * 1024, maxPorSegundo: 128 * 1024, inatividade: 0 });
    if (!conn) return;
    abreSessao(conn, conta);
  }

  function abreSessao(conn, conta) {
    const s = {
      conta, conn, live: null, reserva: null, iniciada: false, pronta: false, fechada: false, inicio: agora(),
      turnos: 0, chamadasSessao: 0, chamadasTurno: 0, emTurno: false, legenda: '', usoTurno: null, custoMicro: 0, recebeuUso: false,
      encerrarNoFim: false, timers: [],
    };
    sessoes.add(s);
    const envia = (o) => { if (!s.fechada) { try { conn.enviaTexto(JSON.stringify(o)); } catch (_) { /* ja caiu */ } } };
    const aviso = (codigo, frase) => envia({ tipo: 'aviso', codigo, frase });
    const toqueInativo = () => { clearTimeout(s.inativo); s.inativo = setTimeout(() => encerra('inatividade'), INATIVO_MS); };
    toqueInativo();

    function encerra(motivo) {
      if (s.fechada) return;
      envia({ tipo: 'fim', motivo });
      s.fechada = true;
      sessoes.delete(s);
      clearTimeout(s.inativo); clearTimeout(s.limiteTempo);
      if (s.live) s.live.fecha();
      if (s.reserva) {
        const custoMicro = s.turnos === 0 ? 0 : (s.recebeuUso ? s.custoMicro : null);
        try { custo.fecha(db, conta.id, s.reserva, { custoMicro, turnos: s.turnos, segundos: (agora() - s.inicio) / 1000, agoraMs: agora() }); }
        catch (e) { console.error('assistente: nao consegui fechar a reserva:', e.message); }
      }
      try { conn.fecha(1000, motivo); } catch (_) { /* ja caiu */ }
    }
    s.encerra = encerra;

    function fimDoTurno() {
      s.emTurno = false; s.chamadasTurno = 0;
      if (s.usoTurno) { const c = custo.custoDoUso(s.usoTurno); if (c != null) { s.custoMicro += c; s.recebeuUso = true; } s.usoTurno = null; }
      if (s.legenda.trim()) envia({ tipo: 'legenda', quem: 'assistente', texto: s.legenda.trim() });
      s.legenda = '';
      envia({ tipo: 'estado', estado: 'parado' });
      if (s.encerrarNoFim) encerra('despedida');
    }

    async function chamaFerramenta(c) {
      const op = FERRAMENTA_PARA_OPERACAO[c.name];
      if (c.name === 'encerrar_conversa') { s.encerrarNoFim = true; return { frase: 'Conversa encerrada.' }; }
      if (!op) return { erro: 'ferramenta_desconhecida', frase: 'Não conheço essa ferramenta.' };
      if (++s.chamadasTurno > custo.LIMITES.chamadasPorTurno || ++s.chamadasSessao > 20) return { erro: 'LIMITE_CHAMADAS', frase: 'Já consultei o que podia nesta conversa.' };
      let r;
      try { r = await ferias.executa(conta, op, arruma(c.args)); }
      catch (e) { return { erro: e.codigo || 'falhou', frase: e.recado || 'Não consegui consultar agora.' }; }
      if (r && r.id && r.versao && !r.erro && op === 'propor') envia({ tipo: 'entendi', proposta: { id: r.id, versao: r.versao, entendi: r.entendi, duvidas: r.duvidas, frase: r.frase } });
      if (r && r.opcoes && op === 'buscar') envia({ tipo: 'opcoes', lista: r.opcoes, frase: r.frase });
      const f = {}; for (const [k, v] of Object.entries(r || {})) if (!ENVELOPE.includes(k)) f[k] = v;
      return f;
    }

    async function doGoogle(m) {
      if (s.fechada) return;
      if (m.usageMetadata) s.usoTurno = m.usageMetadata;
      if (m.toolCall) {
        const respostas = [];
        for (const c of m.toolCall.functionCalls || []) respostas.push({ id: c.id, name: c.name, response: await chamaFerramenta(c) });
        if (!s.fechada && s.live) s.live.manda({ toolResponse: { functionResponses: respostas } });
      }
      if (m.goAway) aviso('GOAWAY', 'O assistente vai encerrar em instantes.');
      const c = m.serverContent;
      if (!c) return;
      if (c.outputTranscription && c.outputTranscription.text) s.legenda += c.outputTranscription.text;
      /* o audio vem sempre e e jogado fora: no modo texto nada de som sai do servidor */
      if (c.turnComplete) fimDoTurno();
    }

    async function inicio() {
      if (s.iniciada) return;
      s.iniciada = true;
      const daConta = [...sessoes].filter((x) => x !== s && x.conta.id === conta.id).length;
      const r = custo.reserva(db, conta.id, { agoraMs: agora(), orcamentoUsd: cfg.iaOrcamentoUsd, sessoesAbertas: sessoes.size - 1, daConta });
      if (r.recusa) { aviso(r.recusa, r.recado); return encerra('recusada'); }
      s.reserva = r.id;
      try {
        s.live = await abreLive({
          endereco: cfg.iaEndereco, chave: cfg.iaChave, modelo: cfg.iaModelo, voz: cfg.iaVoz,
          aoMensagem: (m) => { doGoogle(m).catch((e) => { console.error('assistente:', e.message); encerra('erro'); }); },
          aoFechar: () => encerra('google_fechou'),
        });
      } catch (e) {
        console.error('assistente: Google indisponivel:', e.message);
        aviso('GOOGLE_INDISPONIVEL', 'O assistente não conseguiu conectar agora. Use os controles da tela.');
        return encerra('google_indisponivel');
      }
      if (s.fechada) { s.live.fecha(); return; }
      s.pronta = true;
      s.limiteTempo = setTimeout(() => encerra('tempo'), custo.LIMITES.segundosPorSessao * 1000);
      anota(db, conta.id, 'assistente.abriu', 'texto');
      envia({ tipo: 'pronto', limites: { turnos: custo.LIMITES.turnosPorSessao, segundos: custo.LIMITES.segundosPorSessao } });
    }

    function texto(t) {
      if (!s.pronta) return aviso('AINDA_NAO', 'Espere a conexão terminar.');
      if (typeof t !== 'string' || !t.trim()) return;
      if (t.length > custo.LIMITES.caracteresPorTexto) return aviso('TEXTO_LONGO', 'Escreva uma mensagem menor.');
      if (s.emTurno) return aviso('ESPERE', 'Espere a resposta terminar.');
      const u = custo.usoDaConta(db, conta.id, agora());
      if (u.turnosHoje + s.turnos >= custo.LIMITES.mensagensPorDia) { aviso('LIMITE_DIA', 'Você usou as mensagens de hoje. Volte amanhã ou use os controles da tela.'); return encerra('limite'); }
      if (u.turnosMes + s.turnos >= custo.LIMITES.mensagensPorMes) { aviso('LIMITE_MES', 'Você usou as mensagens do mês.'); return encerra('limite'); }
      if (s.turnos >= custo.LIMITES.turnosPorSessao) { aviso('LIMITE_TURNOS', 'Chegamos ao limite desta conversa.'); return encerra('limite'); }
      s.turnos++; s.emTurno = true;
      envia({ tipo: 'legenda', quem: 'voce', texto: t });
      envia({ tipo: 'estado', estado: 'pensando' });
      s.live.manda({ realtimeInput: { text: t } });
    }

    async function aceite(p, v) {
      if (!s.pronta) return aviso('AINDA_NAO', 'Espere a conexão terminar.');
      if (s.emTurno) return aviso('ESPERE', 'Espere a resposta terminar.');
      let r;
      try { r = await ferias.executa(conta, 'aceitar', { proposta: p, versao: v }); }
      catch (e) { return aviso(e.codigo || 'falhou', e.recado || 'Não consegui registrar o aceite.'); }
      if (!r.aceito) return aviso('SEM_ACEITE', r.frase || 'Confira o que entendi e toque em Buscar.');
      s.emTurno = true;
      envia({ tipo: 'estado', estado: 'pensando' });
      s.live.manda({ realtimeInput: { text: `A pessoa tocou em Buscar. Chame buscar_opcoes com proposta "${r.id}" e versao ${r.versao}, e leia só a primeira opção.` } });
    }

    conn.on('texto', (txt) => {
      toqueInativo();
      let m; try { m = JSON.parse(txt); } catch (_) { return conn.fecha(1007, 'json'); }
      if (!m || typeof m !== 'object') return;
      if (m.tipo === 'inicio') {
        if (m.modo !== 'texto') { aviso('MODO', 'Por enquanto o assistente só conversa por texto.'); return encerra('modo'); }
        inicio().catch((e) => { console.error('assistente:', e.message); encerra('erro'); });
      } else if (m.tipo === 'texto') texto(m.texto);
      else if (m.tipo === 'aceite') aceite(m.proposta, m.versao).catch(() => encerra('erro'));
      else if (m.tipo === 'fim') encerra('pessoa');
    });
    conn.on('fecha', () => encerra('navegador'));
    conn.on('lotado', () => encerra('lotado'));
  }

  function fechaConta(contaId, motivo) {
    for (const s of [...sessoes]) if (s.conta.id === contaId) s.encerra(motivo);
  }
  function fechaTudo() { for (const s of [...sessoes]) s.encerra('servidor'); }

  return { estado, bilhete, upgrade, fechaConta, fechaTudo, sessoesAbertas: () => sessoes.size, ligado };
}

module.exports = { criaAssistente, arruma };
