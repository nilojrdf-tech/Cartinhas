'use strict';
/* Ligacao com o Gemini Live (protocolo BidiGenerateContent), sem SDK: o WebSocket nativo do Node 24
   e o JSON do protocolo. So o servidor fala com o Google; o navegador nunca. A chave vai no cabecalho
   x-goog-api-key, nunca no endereco, e e arrancada de qualquer mensagem de erro. */

const ENDERECO_GOOGLE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent';

const INSTRUCAO =
  'Você é o assistente de férias do Cartinhas. Fale português do Brasil, em frases curtas, uma pergunta por vez. ' +
  'Você só ajuda com a programação de férias no Cartinhas. Para qualquer outro assunto, responda exatamente: "Aqui eu só ajudo com a programação de férias." e não chame ferramenta. ' +
  'Você não calcula datas nem dias: use as ferramentas. A pessoa fala "julho" ou "segunda quinzena"; você repassa isso a propor_preferencias sem converter em datas. ' +
  'Venda de dias só existe como "nenhum" ou "o máximo permitido". ' +
  'Como traduzir o que a pessoa diz para propor_preferencias (chame a ferramenta já na primeira fala, sem perguntar o que ela já disse; só pergunte o que faltar): ' +
  '"sair/começar em <mês ou quinzena>" é janela {mes, parte, modo:"comecar"}; "tirar férias em julho" (sem dizer sair, começar ou caber) é só janela {mes:7}, SEM modo; use modo "caber" só se ela disser que quer tudo dentro do mês ou voltar até uma data. ' +
  '"Natal e Ano Novo" é janela de 20/12 a 05/01 (de:"20/12", ate:"05/01"); não pergunte o ano. ' +
  '"ficar X dias longe/fora do trabalho" é minimoFora=X (dias seguidos fora); "X dias de férias" é minimoGozo=X. Não confunda os dois. ' +
  '"os trinta dias de uma vez só" é periodos:"1" e minimoGozo:30. "X dias em julho e Y em dezembro" é janela do mês principal, minimoGozo=X e periodos:"2". ' +
  '"tanto faz vender ou não" é vender:"tanto_faz". "Quero vender N dias" com N diferente de nenhum ou do máximo: consulte situacao_ferias (campo venda) e explique o que a ferramenta devolveu. ' +
  'Pedido "quantos dias fico fora se sair dia D": você não calcula; se a pessoa não disse quantos dias de férias, pergunte só isso e então chame validar_periodo com início e dias. ' +
  'Pedido "marca/grave/salve essas férias": diga que você não grava nada, que a pessoa programa as férias pela tela do Cartinhas e pede à chefia. ' +
  'Pergunta "meu chefe vai aprovar?": isso é assunto de férias; responda que é só uma simulação e que quem aprova é a chefia, sem prometer nada. ' +
  'Quando a ferramenta devolver "frase", leia a frase EXATAMENTE como veio, sem mudar números, datas ou palavras. ' +
  'Se a ferramenta devolver dúvidas, faça só a primeira pergunta. ' +
  'Só chame buscar_opcoes depois que a pessoa tocar em Buscar na tela: o sistema avisa você quando isso acontecer. ' +
  'Nunca prometa que as férias serão aprovadas: é uma simulação e quem aprova é a chefia. ' +
  'Se uma ferramenta falhar, diga que não conseguiu consultar agora.';

const FERRAMENTAS = [{ functionDeclarations: [
  { name: 'situacao_ferias', behavior: 'BLOCKING',
    description: 'Consulta a situação das férias da pessoa: saldo, ciclo, períodos, prazos, venda, fracionamento, admissão, lotação.',
    parameters: { type: 'OBJECT', properties: {
      campos: { type: 'ARRAY', items: { type: 'STRING', enum: ['saldo', 'ciclo', 'periodos', 'prazos', 'venda', 'fracionamento', 'admissao', 'lotacao'] }, description: 'Só os campos que a pergunta precisa.' },
      ciclo: { type: 'STRING', description: 'Início do período aquisitivo (AAAA-MM-DD), raramente.' } } } },
  { name: 'propor_preferencias', behavior: 'BLOCKING',
    description: 'Registra o que a pessoa quer (mês, quinzena, venda de dias, número de períodos, mínimos) e devolve "Entendi assim" e dúvidas. Não busca nada. Passe só o que a pessoa disse.',
    parameters: { type: 'OBJECT', properties: {
      janela: { type: 'OBJECT', properties: {
        mes: { type: 'INTEGER', description: '1 a 12' }, ano: { type: 'INTEGER' },
        parte: { type: 'STRING', enum: ['inteiro', 'primeira_quinzena', 'segunda_quinzena'] },
        de: { type: 'STRING', description: 'DD/MM ou AAAA-MM-DD' }, ate: { type: 'STRING', description: 'DD/MM ou AAAA-MM-DD' },
        modo: { type: 'STRING', enum: ['comecar', 'caber'], description: 'comecar: as férias começam na janela; caber: ficam inteiras dentro dela.' } } },
      minimoGozo: { type: 'INTEGER', description: 'Mínimo de dias de férias no período principal ("pelo menos 15 dias de férias").' },
      minimoFora: { type: 'INTEGER', description: 'Mínimo de dias seguidos fora do trabalho, contando fins de semana ("uns vinte dias longe do trabalho" = 20).' },
      vender: { type: 'STRING', enum: ['nao', 'maximo', 'tanto_faz'] },
      periodos: { type: 'STRING', enum: ['1', '2', '3', 'tanto_faz'] },
      proposta: { type: 'STRING', description: 'Identificador da proposta anterior, para corrigir só um campo.' } } } },
  { name: 'buscar_opcoes', behavior: 'BLOCKING',
    description: 'Busca até 3 opções para a proposta. Só funciona depois que a pessoa tocou em Buscar na tela.',
    parameters: { type: 'OBJECT', properties: { proposta: { type: 'STRING' }, versao: { type: 'INTEGER' } }, required: ['proposta', 'versao'] } },
  { name: 'validar_periodo', behavior: 'BLOCKING',
    description: 'Diz se um período específico vale (início e quantidade de dias).',
    parameters: { type: 'OBJECT', properties: { inicio: { type: 'STRING', description: 'DD/MM, DD/MM/AAAA ou AAAA-MM-DD' }, dias: { type: 'INTEGER' } }, required: ['inicio', 'dias'] } },
  { name: 'encerrar_conversa', behavior: 'BLOCKING', description: 'Encerra a conversa quando a pessoa se despede ou manda parar.', parameters: { type: 'OBJECT', properties: {} } },
] }];

function configuracao({ modelo, voz }) {
  return { setup: {
    model: `models/${modelo}`,
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voz } } } },
    systemInstruction: { parts: [{ text: INSTRUCAO }] },
    tools: FERRAMENTAS,
    inputAudioTranscription: {},
    outputAudioTranscription: {},
    realtimeInputConfig: { automaticActivityDetection: { silenceDurationMs: 600, prefixPaddingMs: 200 } },
    contextWindowCompression: { slidingWindow: {} },
  } };
}

/* Abre a sessao e espera o setupComplete. Devolve { manda(obj), fecha() }; aoMensagem(obj), aoFechar({codigo, motivo}). */
function abreLive({ endereco, chave, modelo, voz, aoMensagem, aoFechar, prazoMs = 10000 }) {
  const limpa = (s) => String(s == null ? '' : s).split(chave).join('***');
  return new Promise((resolve, reject) => {
    let ws, pronto = false, fim = false;
    const falha = (e) => { if (fim) return; fim = true; clearTimeout(t); try { ws && ws.close(); } catch (_) {} reject(new Error(limpa(e && e.message || e))); };
    const t = setTimeout(() => falha(new Error('o Google não respondeu a tempo')), prazoMs);
    try { ws = new WebSocket(endereco || ENDERECO_GOOGLE, { headers: { 'x-goog-api-key': chave } }); }
    catch (e) { return falha(e); }
    ws.binaryType = 'arraybuffer';
    ws.addEventListener('open', () => ws.send(JSON.stringify(configuracao({ modelo, voz }))));
    ws.addEventListener('message', (ev) => {
      const txt = typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8');
      let m; try { m = JSON.parse(txt); } catch (_) { return; }
      if (!pronto) {
        if (m.setupComplete) { pronto = true; clearTimeout(t); resolve({ manda: (o) => { try { ws.send(JSON.stringify(o)); return true; } catch (_) { return false; } }, fecha: () => { fim = true; try { ws.close(1000); } catch (_) {} } }); }
        return;
      }
      aoMensagem(m);
    });
    ws.addEventListener('close', (ev) => {
      if (!pronto) return falha(new Error(`o Google fechou (${ev.code}) ${limpa(ev.reason)}`));
      if (!fim) { fim = true; aoFechar({ codigo: ev.code, motivo: limpa(ev.reason) }); }
    });
    ws.addEventListener('error', (ev) => { if (!pronto) falha(new Error('erro de conexão com o Google')); });
  });
}

module.exports = { abreLive, configuracao, INSTRUCAO, FERRAMENTAS, ENDERECO_GOOGLE };
