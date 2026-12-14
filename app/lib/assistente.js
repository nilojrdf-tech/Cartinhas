'use strict';
/* Assistente de ferias (fase 4: texto com o audio mudo; fase 5: voz).

   O navegador fala com ESTE servidor por WebSocket; este servidor fala com o Gemini Live; o navegador
   nunca fala com o Google. As ferramentas do modelo sao as rotas do servico de ferias (contrato
   ferias/1), sempre com a conta da sessao. Nao existe ferramenta de gravar. O aceite da busca so vem
   do botao Buscar da tela ou da frase exata dita por voz com a busca armada (plano 3.7), nunca do modelo.

   Protocolo (JSON em quadros de texto; audio em quadros binarios PCM)
     do navegador: inicio {modo:'texto'|'voz'} · texto {texto} · aceite {proposta, versao} ·
                   mostrei {proposta, versao} · interrompe · fim · [binario: PCM 16 kHz, 16 bits, mono]
     do servidor:  pronto {modo} · estado {ouvindo|pensando|falando|parado} · legenda {quem, texto} ·
                   entendi {proposta} · opcoes {lista, frase} · correcao {frase, suspensa?} · interrompido ·
                   aviso {codigo, frase} · fim {motivo} · [binario: PCM 24 kHz, 16 bits, mono] */

const crypto = require('node:crypto');
const ws = require('./ws');
const custo = require('./assistente-custo');
const google = require('./assistente-google');
const { confere, esperadoDe, prepara } = require('./assistente-confere');
const { anota } = require('./banco');
const devPedido = require('./dev-pedido');

const BILHETE_MS = 30 * 1000;
const FERRAMENTA_PARA_OPERACAO = { situacao_ferias: 'situacao', propor_preferencias: 'propor', buscar_opcoes: 'buscar', validar_periodo: 'validar' };
const ENVELOPE = ['contrato', 'motor', 'regras', 'revDoc', 'referencia', 'requisicao'];
const INATIVO_MS = 100 * 1000;
const ARMADO_MS = 90 * 1000;              // a busca armada por voz vale por 90 s
const MAX_QUADRO_AUDIO = 16 * 1024;       // bytes de microfone por quadro (o navegador manda ~3 KB)
const MAX_AUDIO_PERDIDO = 20;             // quadros de voz que nao couberam na fila antes de cortar a fala
/* Frases que valem como "Buscar" (a fala final INTEIRA, normalizada). "Pode" sozinho, "ok" e "sim" nao valem. */
const FRASES_ACEITE = new Set(['pode buscar', 'buscar essas opcoes', 'sim busca', 'busca']);
/* Modo Desenvolvimento (so o administrador): conversa mais longa e mais consultas, porque ler codigo pede varias */
const LIMITES_DEV = { turnosPorSessao: 40, segundosPorSessao: 600, chamadasPorTurno: 12, chamadasPorSessao: 80 };
const CONTEXTO_DEV = ['versaoAparelho', 'aba', 'sistema', 'navegador', 'tela', 'idioma'];

/* o que a tela manda do aparelho: so as chaves conhecidas, texto curto, sem quebra de linha */
function contextoDoAparelho(c) {
  const r = {};
  if (!c || typeof c !== 'object') return r;
  for (const k of CONTEXTO_DEV) if (typeof c[k] === 'string' && c[k].trim()) r[k] = c[k].replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, 60);
  if (typeof c.instalado === 'boolean') r.instalado = c.instalado;
  return r;
}

/* o modelo as vezes manda numero como texto e campo vazio: arruma antes de o servico validar */
function arruma(a) {
  const limpa = (o) => { const f = {}; for (const [k, v] of Object.entries(o)) if (v !== null && v !== undefined && v !== '') f[k] = v; return f; };
  a = a && typeof a === 'object' && !Array.isArray(a) ? limpa(a) : {};
  const num = (o, k) => { if (typeof o[k] === 'string' && /^\d+$/.test(o[k])) o[k] = +o[k]; };
  for (const k of ['minimoGozo', 'minimoFora', 'periodos', 'vender', 'versao', 'dias']) num(a, k);
  if (a.janela && typeof a.janela === 'object') { a.janela = limpa(a.janela); num(a.janela, 'mes'); num(a.janela, 'ano'); }
  return a;
}

function criaAssistente({ db, cfg, ferias, dev = null, agora = () => Date.now(), abreLive = google.abreLive }) {
  const bilhetes = new Map();
  const sessoes = new Set();
  const ligado = () => !!(cfg.iaLigada && cfg.iaChave);
  const vozLigada = () => ligado() && !!cfg.iaVozLigada;

  /* o modo Desenvolvimento so existe para o administrador, com o assistente ligado e as ferramentas prontas */
  const podeDev = (conta) => !!(conta && conta.admin && dev && ligado() && cfg.devLigado);

  function estado(contaId, conta) {
    return {
      ligada: ligado(), voz: vozLigada(), versaoAviso: custo.VERSAO_AVISO,
      dev: podeDev(conta) ? { envio: !!cfg.devGithubToken } : null,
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
      conta, conn, live: null, reserva: null, iniciada: false, pronta: false, fechada: false, inicio: agora(), voz: false,
      turnos: 0, chamadasSessao: 0, chamadasTurno: 0, emTurno: false, legenda: '', usoTurno: null, custoMicro: 0, recebeuUso: false,
      encerrarNoFim: false, timers: [], cadeia: Promise.resolve(),
      // voz
      entrada: '', falou: false, perdidos: 0, descarta: false,
      esperado: null, emCorrecao: false,
      ultimoEntendi: null, mostrada: null, armado: null, aceitouPorVoz: null, buscouNoTurno: false,
      dev: false, contexto: {},
    };
    const lim = () => (s.dev ? LIMITES_DEV : custo.LIMITES);
    sessoes.add(s);
    const envia = (o) => { if (!s.fechada) { try { conn.enviaTexto(JSON.stringify(o)); } catch (_) { /* ja caiu */ } } };
    const aviso = (codigo, frase) => envia({ tipo: 'aviso', codigo, frase });
    /* "falta de uso" conta do ultimo sinal de conversa de QUALQUER lado: mensagem da tela, a fala da pessoa (que em voz
       chega como transcricao do Google, nao como texto da tela) e a resposta do modelo, inclusive as consultas */
    const inativoMs = cfg.iaInativoMs || INATIVO_MS;
    const toqueInativo = () => { clearTimeout(s.inativo); s.inativo = setTimeout(() => encerra('inatividade'), inativoMs); };
    toqueInativo();

    /* O custo da conversa, em reais, para quem a usou (e quiser ajudar a pagar). Nao vale para o administrador, que ja
       paga, nem para o modo Desenvolvimento; sem a chave Pix configurada, nao ha o que oferecer. */
    function mostraCusto() {
      if (s.dev || conta.admin || !cfg.pixChave || s.turnos === 0 || !s.recebeuUso) return;
      const reais = custo.reaisDoCusto(s.custoMicro, cfg.dolarReais);
      if (reais > 0) envia({ tipo: 'custo', reais, pix: cfg.pixChave });
    }

    function encerra(motivo) {
      if (s.fechada) return;
      mostraCusto();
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

    /* limites da conta e da sessao antes de abrir mais um turno; devolve null se pode */
    function limiteDoTurno() {
      if (s.turnos >= lim().turnosPorSessao) return { codigo: 'LIMITE_TURNOS', frase: 'Chegamos ao limite desta conversa.' };
      return null;
    }

    /* Em voz o turno nasce quando algo chega: a fala da pessoa ou a resposta do modelo. */
    function turnoDeVoz() {
      if (!s.voz || s.emTurno) return true;
      const l = limiteDoTurno();
      if (l) { aviso(l.codigo, l.frase); encerra('limite'); return false; }
      s.turnos++; s.emTurno = true; s.falou = false; s.descarta = false; s.perdidos = 0;
      s.emCorrecao = false; s.esperado = null; s.buscouNoTurno = false;
      return true;
    }

    /* A fala da pessoa vira legenda antes da resposta; se a busca esta armada e a fala inteira e uma das
       frases fechadas, vale como o toque em Buscar (plano 3.7). */
    function soltaEntrada() {
      const f = s.entrada.trim(); s.entrada = '';
      if (!f) return;
      envia({ tipo: 'legenda', quem: 'voce', texto: f });
      const a = s.armado;
      if (!s.voz || !a) return;
      if (agora() - a.em > ARMADO_MS) { s.armado = null; return; }
      if (FRASES_ACEITE.has(prepara(f))) { s.armado = null; s.mostrada = null; s.aceitouPorVoz = { proposta: a.id, versao: a.versao }; }
    }

    /* Confere o que o modelo falou com o que o motor calculou. Uma tentativa de correcao; na segunda
       divergencia a leitura desse resultado e suspensa e o cartao da tela segue como a verdade. */
    function conferencia(fala) {
      const esp = s.esperado; s.esperado = null;
      if (!s.voz || !esp) return;
      const r = confere(esp, fala);
      try { anota(db, conta.id, 'assistente.confere', r.estado + (s.emCorrecao ? ' (correcao)' : '')); } catch (_) { /* so registro */ }
      if (r.estado === 'ok') { s.emCorrecao = false; return; }
      if (!s.emCorrecao) {
        s.emCorrecao = true; s.esperado = esp;
        envia({ tipo: 'correcao', frase: esp.frase });
        s.emTurno = true; s.falou = false; s.descarta = false; s.perdidos = 0;
        envia({ tipo: 'estado', estado: 'pensando' });
        s.live.manda({ realtimeInput: { text: `Corrija em voz alta: comece dizendo "Corrigindo:" e leia exatamente esta frase, sem mudar nada: ${esp.frase}` } });
      } else {
        s.emCorrecao = false;
        envia({ tipo: 'correcao', frase: esp.frase, suspensa: true });
        aviso('NARRACAO_SUSPENSA', 'Não consegui ler esse resultado com segurança. Confira no cartão da tela.');
      }
    }

    function fimDoTurno() {
      soltaEntrada();
      s.emTurno = false; s.chamadasTurno = 0;
      if (s.usoTurno) { const c = custo.custoDoUso(s.usoTurno); if (c != null) { s.custoMicro += c; s.recebeuUso = true; } s.usoTurno = null; }
      const fala = s.legenda.trim(); s.legenda = '';
      if (fala) envia({ tipo: 'legenda', quem: 'assistente', texto: fala });
      if (s.voz) conferencia(fala);
      if (!s.emTurno) {
        envia({ tipo: 'estado', estado: s.voz ? 'ouvindo' : 'parado' });
        // aceite por voz: se o modelo nao buscou sozinho, manda a instrucao de buscar
        if (s.aceitouPorVoz && s.pronta) {
          const a = s.aceitouPorVoz; s.aceitouPorVoz = null;
          if (!s.buscouNoTurno) aceite(a.proposta, a.versao, true).catch(() => encerra('erro'));
        }
        // arma a busca por voz: so depois de a tela mostrar o "Entendi assim" e o assistente terminar de falar
        else if (s.voz && s.mostrada && !s.armado) s.armado = { ...s.mostrada, em: agora() };
      }
      if (s.encerrarNoFim && !s.emTurno) encerra('despedida');
    }

    /* Modo Desenvolvimento: so leitura. rascunhar_pedido mostra o cartao na tela; o envio e um toque. */
    async function chamaDev(c) {
      const a = (c.args && typeof c.args === 'object') ? c.args : {};
      if (++s.chamadasTurno > LIMITES_DEV.chamadasPorTurno || ++s.chamadasSessao > LIMITES_DEV.chamadasPorSessao) return { erro: 'LIMITE_CHAMADAS', frase: 'Já consultei o que podia nesta conversa.' };
      try {
        switch (c.name) {
          case 'buscar_no_codigo': return dev.leitura.buscar(a);
          case 'ler_trecho': return dev.leitura.ler(a);
          case 'listar_arquivos': return dev.leitura.listar(a);
          case 'consultar_manual': return dev.leitura.consultarManual(a);
          case 'ver_erros_recentes': return dev.leitura.errosRecentes(a);
          case 'versao_publicada': return dev.leitura.versaoPublicada();
          case 'rascunhar_pedido': {
            const p = devPedido.monta(a, s.contexto, dev.extrasPessoais ? dev.extrasPessoais() : []);
            envia({ tipo: 'pedido', titulo: p.titulo, corpo: p.corpo, envio: !!cfg.devGithubToken });
            try { anota(db, conta.id, 'assistente.dev.rascunho', ''); } catch (_) { /* so registro */ }
            return { frase: 'O rascunho está na tela. Revise e, se estiver certo, toque em Enviar.' };
          }
          default: return { erro: 'ferramenta_desconhecida', frase: 'Não conheço essa ferramenta.' };
        }
      } catch (e) {
        console.error('assistente dev:', c.name, e.message);
        return { erro: 'falhou', frase: 'Não consegui consultar agora.' };
      }
    }

    async function chamaFerramenta(c) {
      if (c.name === 'encerrar_conversa') { s.encerrarNoFim = true; return { frase: 'Conversa encerrada.' }; }
      if (s.dev) return chamaDev(c);
      const op = FERRAMENTA_PARA_OPERACAO[c.name];
      if (!op) return { erro: 'ferramenta_desconhecida', frase: 'Não conheço essa ferramenta.' };
      if (++s.chamadasTurno > custo.LIMITES.chamadasPorTurno || ++s.chamadasSessao > 20) return { erro: 'LIMITE_CHAMADAS', frase: 'Já consultei o que podia nesta conversa.' };
      if (op === 'buscar') s.buscouNoTurno = true;
      let r;
      try { r = await ferias.executa(conta, op, arruma(c.args)); }
      catch (e) { return { erro: e.codigo || 'falhou', frase: e.recado || 'Não consegui consultar agora.' }; }
      if (r && r.id && r.versao && !r.erro && op === 'propor') {
        envia({ tipo: 'entendi', proposta: { id: r.id, versao: r.versao, entendi: r.entendi, duvidas: r.duvidas, frase: r.frase } });
        // nova proposta: a busca por voz desarma ate a tela mostrar esta e o assistente terminar de falar
        s.mostrada = null; s.armado = null;
        s.ultimoEntendi = (r.duvidas && r.duvidas.length) ? null : { id: r.id, versao: r.versao };
      }
      if (r && r.opcoes && op === 'buscar') envia({ tipo: 'opcoes', lista: r.opcoes, frase: r.frase });
      if (s.voz && !r.erro) { const e = esperadoDe(op, r); if (e) s.esperado = e; }
      const f = {}; for (const [k, v] of Object.entries(r || {})) if (!ENVELOPE.includes(k)) f[k] = v;
      return f;
    }

    /* o audio da resposta: em voz vai para o navegador (se a fila nao acompanhar, corta a fala); em texto some */
    function audioDoModelo(partes) {
      if (!s.voz || s.descarta) return;
      for (const p of partes || []) {
        const d = p && p.inlineData && p.inlineData.data;
        if (!d) continue;
        if (!s.falou) { s.falou = true; envia({ tipo: 'estado', estado: 'falando' }); }
        let ok = false;
        try { ok = conn.enviaBinario(Buffer.from(d, 'base64')); } catch (_) { ok = false; }
        if (ok === false && ++s.perdidos >= MAX_AUDIO_PERDIDO) {
          s.descarta = true;
          aviso('AUDIO_ATRASADO', 'A conexão está lenta. Leia o que aparece na tela.');
          envia({ tipo: 'interrompido' });
          return;
        }
      }
    }

    async function doGoogle(m) {
      if (s.fechada) return;
      if (m.serverContent || m.toolCall) toqueInativo();
      if (m.usageMetadata) s.usoTurno = m.usageMetadata;
      const c = m.serverContent;
      if (c && c.inputTranscription && c.inputTranscription.text) {
        if (!turnoDeVoz()) return;
        s.entrada += c.inputTranscription.text;
      }
      if (m.toolCall) {
        if (!turnoDeVoz()) return;
        soltaEntrada();
        if (s.aceitouPorVoz) await aceiteJaDito();
        if (s.voz) envia({ tipo: 'estado', estado: 'pensando' });
        const respostas = [];
        for (const f of m.toolCall.functionCalls || []) respostas.push({ id: f.id, name: f.name, response: await chamaFerramenta(f) });
        if (!s.fechada && s.live) s.live.manda({ toolResponse: { functionResponses: respostas } });
      }
      if (m.goAway) aviso('GOAWAY', 'O assistente vai encerrar em instantes.');
      if (!c) return;
      if (c.interrupted) {
        // a pessoa falou por cima: corta o som, guarda o que ja foi dito e desarma a busca por voz
        s.armado = null; s.esperado = null;
        const parcial = s.legenda.trim(); s.legenda = '';
        if (parcial) envia({ tipo: 'legenda', quem: 'assistente', texto: parcial + ' …' });
        s.descarta = false; s.falou = false; s.perdidos = 0;
        envia({ tipo: 'interrompido' });
      }
      const parts = c.modelTurn && c.modelTurn.parts;
      if (parts && s.voz) { if (!turnoDeVoz()) return; soltaEntrada(); audioDoModelo(parts); }
      if (c.outputTranscription && c.outputTranscription.text) {
        if (!turnoDeVoz()) return;
        soltaEntrada();
        s.legenda += c.outputTranscription.text;
      }
      if (c.turnComplete) fimDoTurno();
    }

    /* o aceite foi dito por voz: registra agora, para uma busca que o modelo tente neste mesmo turno passar */
    async function aceiteJaDito() {
      const a = s.aceitouPorVoz; if (!a) return;
      try { await ferias.executa(conta, 'aceitar', { proposta: a.proposta, versao: a.versao }); }
      catch (_) { s.aceitouPorVoz = null; }
    }

    async function inicio(modo, area, contexto) {
      if (s.iniciada) return;
      s.iniciada = true;
      if (area === 'dev') {
        // conferido aqui, a cada conversa: a tela so esconde o botao por conforto
        if (!podeDev(conta)) { aviso('SEM_PERMISSAO', 'O modo Desenvolvimento é só do administrador.'); return encerra('modo'); }
        s.dev = true;
        s.contexto = { ...contextoDoAparelho(contexto) };
        const v = dev.leitura.versaoPublicada();
        if (v.app) s.contexto.versaoServidor = v.app;
        if (v.commit) s.contexto.commit = v.commit;
      }
      if (modo === 'voz') {
        const cs = custo.consentimento(db, conta.id);
        if (!vozLigada()) { aviso('VOZ_DESLIGADA', 'A voz não está ligada. Converse por escrito.'); return encerra('modo'); }
        if (!cs || !cs.voz) { aviso('SEM_CONSENTIMENTO_VOZ', 'Aceite o aviso da voz antes de falar.'); return encerra('modo'); }
        s.voz = true;
      }
      const daConta = [...sessoes].filter((x) => x !== s && x.conta.id === conta.id).length;
      const r = custo.reserva(db, conta.id, { agoraMs: agora(), orcamentoUsd: cfg.iaOrcamentoUsd, sessoesAbertas: sessoes.size - 1, daConta });
      if (r.recusa) { aviso(r.recusa, r.recado); return encerra('recusada'); }
      s.reserva = r.id;
      try {
        s.live = await abreLive({
          endereco: cfg.iaEndereco, chave: cfg.iaChave, modelo: cfg.iaModelo, voz: cfg.iaVoz,
          dev: s.dev, contexto: s.dev ? devPedido.linhaDeContexto(s.contexto) : '',
          // uma mensagem por vez, na ordem em que o Google mandou
          aoMensagem: (m) => { s.cadeia = s.cadeia.then(() => doGoogle(m)).catch((e) => { console.error('assistente:', e.message); encerra('erro'); }); },
          aoFechar: () => encerra('google_fechou'),
        });
      } catch (e) {
        console.error('assistente: Google indisponivel:', e.message);
        aviso('GOOGLE_INDISPONIVEL', 'O assistente não conseguiu conectar agora. Use os controles da tela.');
        return encerra('google_indisponivel');
      }
      if (s.fechada) { s.live.fecha(); return; }
      s.pronta = true;
      s.limiteTempo = setTimeout(() => encerra('tempo'), lim().segundosPorSessao * 1000);
      anota(db, conta.id, 'assistente.abriu', (s.voz ? 'voz' : 'texto') + (s.dev ? ' dev' : ''));
      envia({ tipo: 'pronto', modo: s.voz ? 'voz' : 'texto', area: s.dev ? 'dev' : 'ferias', limites: { turnos: lim().turnosPorSessao, segundos: lim().segundosPorSessao } });
    }

    function texto(t) {
      if (!s.pronta) return aviso('AINDA_NAO', 'Espere a conexão terminar.');
      if (typeof t !== 'string' || !t.trim()) return;
      if (t.length > custo.LIMITES.caracteresPorTexto) return aviso('TEXTO_LONGO', 'Escreva uma mensagem menor.');
      if (s.emTurno) return aviso('ESPERE', 'Espere a resposta terminar.');
      const l = limiteDoTurno();
      if (l) { aviso(l.codigo, l.frase); return encerra('limite'); }
      s.turnos++; s.emTurno = true; s.falou = false; s.descarta = false; s.perdidos = 0; s.emCorrecao = false; s.esperado = null; s.buscouNoTurno = false;
      s.armado = null;
      envia({ tipo: 'legenda', quem: 'voce', texto: t });
      envia({ tipo: 'estado', estado: 'pensando' });
      s.live.manda({ realtimeInput: { text: t } });
    }

    async function aceite(p, v, porVoz = false) {
      if (s.dev) return;                                   // no modo Desenvolvimento nao ha busca de ferias
      if (!s.pronta) return aviso('AINDA_NAO', 'Espere a conexão terminar.');
      if (s.emTurno) return aviso('ESPERE', 'Espere a resposta terminar.');
      let r;
      try { r = await ferias.executa(conta, 'aceitar', { proposta: p, versao: v }); }
      catch (e) { return aviso(e.codigo || 'falhou', e.recado || 'Não consegui registrar o aceite.'); }
      if (!r.aceito) return aviso('SEM_ACEITE', r.frase || 'Confira o que entendi e toque em Buscar.');
      s.armado = null; s.mostrada = null;
      s.emTurno = true; s.falou = false; s.descarta = false; s.perdidos = 0; s.buscouNoTurno = false;
      try { anota(db, conta.id, 'assistente.aceite', porVoz ? 'voz' : 'botao'); } catch (_) { /* so registro */ }
      envia({ tipo: 'estado', estado: 'pensando' });
      s.live.manda({ realtimeInput: { text: `A pessoa ${porVoz ? 'disse "pode buscar"' : 'tocou em Buscar'}. Chame buscar_opcoes com proposta "${r.id}" e versao ${r.versao}, e leia só a primeira opção.` } });
    }

    /* a tela mostrou o "Entendi assim" desta versao: a busca por voz pode armar quando o assistente terminar */
    function mostrei(p, v) {
      const u = s.ultimoEntendi;
      if (s.dev || !s.voz || !u || u.id !== p || u.versao !== v) return;
      s.mostrada = u;
      if (!s.emTurno && !s.armado) s.armado = { ...u, em: agora() };
    }

    conn.on('texto', (txt) => {
      toqueInativo();
      let m; try { m = JSON.parse(txt); } catch (_) { return conn.fecha(1007, 'json'); }
      if (!m || typeof m !== 'object') return;
      if (m.tipo === 'inicio') {
        if (m.modo !== 'texto' && m.modo !== 'voz') { aviso('MODO', 'Modo de conversa desconhecido.'); return encerra('modo'); }
        inicio(m.modo, m.area, m.contexto).catch((e) => { console.error('assistente:', e.message); encerra('erro'); });
      } else if (m.tipo === 'texto') texto(m.texto);
      else if (m.tipo === 'aceite') aceite(m.proposta, m.versao).catch(() => encerra('erro'));
      else if (m.tipo === 'mostrei') mostrei(m.proposta, m.versao);
      else if (m.tipo === 'interrompe') { s.descarta = true; s.armado = null; envia({ tipo: 'interrompido' }); }
      else if (m.tipo === 'fim') encerra('pessoa');
    });
    /* microfone: o navegador manda PCM 16 kHz; so segue para o Google em conversa de voz */
    conn.on('binario', (b) => {
      if (!s.voz || !s.pronta || s.fechada || !s.live) return;
      if (!b || !b.length || b.length > MAX_QUADRO_AUDIO || b.length % 2) return;
      s.live.manda({ realtimeInput: { audio: { data: Buffer.from(b).toString('base64'), mimeType: 'audio/pcm;rate=16000' } } });
    });
    conn.on('fecha', () => encerra('navegador'));
    conn.on('lotado', () => { if (!s.voz) encerra('lotado'); });   // em voz, a fila cheia corta o audio; nao derruba a conversa
  }

  function fechaConta(contaId, motivo) {
    for (const s of [...sessoes]) if (s.conta.id === contaId) s.encerra(motivo);
  }
  function fechaTudo() { for (const s of [...sessoes]) s.encerra('servidor'); }

  return { estado, bilhete, upgrade, fechaConta, fechaTudo, sessoesAbertas: () => sessoes.size, ligado };
}

module.exports = { criaAssistente, arruma, contextoDoAparelho, FRASES_ACEITE, LIMITES_DEV };
