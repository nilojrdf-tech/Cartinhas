/* Assistente de férias: o globo, o aviso de consentimento e a conversa por escrito.

   Só o servidor fala com o Google; este arquivo fala com o servidor (HTTPS e WebSocket do mesmo endereço).
   O assistente NUNCA grava nada nas férias: marcar um período é sempre um toque da pessoa, aqui ou na
   tela de Férias. O que aparece nos cartões vem do motor de cálculo do servidor, não do que o modelo diz.

   Carregado pela página do computador (computador.html) só quando o servidor diz que o assistente
   está ligado. Com o assistente desligado, nada disto aparece. */

import { carregaTexturas, montaGlobo } from './globo.mjs';
import { criaAudio, audioSuportado } from './assistente-audio.mjs';
import { criaEscuta } from './chamada.mjs';

const TEXTOS = {
  parado: 'Toque para conversar sobre as suas férias.',
  semRede: 'Sem conexão. O assistente volta quando a internet voltar.',
  erro: 'Não consegui agora. Tente de novo em instantes.',
  simulacao: 'É uma simulação. Quem aprova é a sua chefia, pelo sistema oficial.',
  fim: {
    tempo: 'A conversa chegou ao tempo máximo. Toque no globo para começar outra.',
    limite: 'Chegamos ao limite desta conversa. Toque no globo para começar outra.',
    inatividade: 'A conversa foi encerrada por falta de uso. Toque no globo para começar outra.',
    revogou: 'O assistente foi desligado.',
    saiu: 'Você saiu da conta.',
    despedida: 'Conversa encerrada. Toque no globo para começar outra.',
    pessoa: 'Conversa encerrada.',
    google_indisponivel: 'Não consegui conectar agora. Use os controles da tela.',
    google_fechou: 'A conversa foi interrompida. Toque no globo para começar outra.',
    lotado: 'A conversa foi interrompida. Toque no globo para começar outra.',
    servidor: 'O servidor reiniciou. Toque no globo para começar outra.',
  },
};
const TEXTOS_DEV = {
  parado: 'Toque para conversar sobre um erro ou uma dúvida do cAirtinhas.',
  peq: 'Modo Desenvolvimento, só para você. Ele lê o código que está no ar e o manual, e prepara o pedido para o Claude. Nada é enviado sem o seu toque.',
  pronto: 'Conte o erro ou a dúvida: o que você fez, o que esperava e o que apareceu.',
  publico: 'O repositório é público: confira se não há nome, matrícula, e-mail ou dado pessoal antes de enviar.',
};
const br = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const CSS = `
#cartinhas-ia{position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px) + var(--ia-sobe,0px));z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font:14px/1.4 system-ui,sans-serif}
#cartinhas-ia[hidden]{display:none}
#cartinhas-ia .ia-globo{background:none;border:0;padding:0;cursor:pointer;border-radius:50%;line-height:0}
#cartinhas-ia .ia-globo:focus-visible{outline:3px solid #ffcc00;outline-offset:2px}
#cartinhas-ia .ia-globo canvas{display:block}
#cartinhas-ia .ia-circ{border-radius:50%;background:radial-gradient(circle at 35% 35%,#6fb4ff,#0b3a73)}
#cartinhas-ia .ia-painel{width:min(380px,calc(100vw - 24px));max-height:min(520px,70vh,calc(var(--ia-alto,100vh) - 24px - var(--ia-globo,76px)));display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1a1a1a);border:1px solid var(--line,#ccd);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.25);overflow:hidden}
#cartinhas-ia .ia-painel[hidden]{display:none}
#cartinhas-ia .ia-topo{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line,#ccd);font-weight:700}
#cartinhas-ia .ia-topo span{flex:1}
#cartinhas-ia .ia-topo button,#cartinhas-ia .ia-link{background:none;border:0;color:inherit;cursor:pointer;font:inherit;padding:2px 6px}
#cartinhas-ia .ia-link{text-decoration:underline;font-weight:400;font-size:12px}
#cartinhas-ia .ia-corpo{padding:10px 12px;overflow:auto;flex:1;min-height:0}
#cartinhas-ia.ia-teclado .ia-globo{display:none}
#cartinhas-ia .ia-log p{margin:6px 0;padding:6px 10px;border-radius:10px;max-width:92%}
#cartinhas-ia .ia-log .voce{background:#e6f0ff;color:#0b2a55;margin-left:auto}
#cartinhas-ia .ia-log .asst{background:var(--bg,#f1f1f4)}
#cartinhas-ia .ia-aviso{color:#8a4b00;font-size:13px}
#cartinhas-ia .ia-cartao{border:1px solid var(--line,#ccd);border-radius:10px;padding:8px 10px;margin:8px 0}
#cartinhas-ia .ia-cartao h4{margin:0 0 4px;font-size:14px}
#cartinhas-ia .ia-cartao ul{margin:4px 0;padding-left:18px}
#cartinhas-ia .ia-cartao .row{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap}
#cartinhas-ia .ia-pe{display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--line,#ccd)}
#cartinhas-ia .ia-pe[hidden]{display:none}
#cartinhas-ia .ia-pe textarea{flex:1;resize:none;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--bg,#fff);color:inherit;min-height:38px}
#cartinhas-ia .ia-peq{font-size:12px;opacity:.8;margin:6px 0 0}
#cartinhas-ia .ia-erro-mic ol{padding-left:18px;margin:6px 0 0}
#cartinhas-ia .ia-erro-mic li{margin:3px 0}
#cartinhas-ia .ia-passos[hidden]{display:none}
#cartinhas-ia .ia-barra-teste{display:block;height:8px;margin:8px 0;background:#0002;border-radius:4px;overflow:hidden}
#cartinhas-ia .ia-barra-teste b{display:block;height:100%;width:0;background:#003e6b;transition:width .08s}
#cartinhas-ia .ia-tecnico{font-family:ui-monospace,monospace;font-size:11px;opacity:.65}
#cartinhas-ia button.pri{background:#003e6b;color:#fff;border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font:inherit}
#cartinhas-ia button.sec{background:none;border:1px solid var(--line,#99a);color:inherit;border-radius:8px;padding:6px 12px;cursor:pointer;font:inherit}
#cartinhas-ia .ia-mic{display:flex;align-items:center;gap:8px;padding:6px 12px;border-top:1px solid var(--line,#ccd);background:#fff4d6;color:#4a3500;font-size:13px}
#cartinhas-ia .ia-mic[hidden]{display:none}
#cartinhas-ia .ia-mic i{width:10px;height:10px;border-radius:50%;background:#c62828;flex:none}
#cartinhas-ia .ia-mic .barra{flex:1;height:6px;background:#0002;border-radius:3px;overflow:hidden}
#cartinhas-ia .ia-mic .barra b{display:block;height:100%;width:0;background:#003e6b;transition:width .08s}
#cartinhas-ia .ia-mic button{font-size:12px;padding:3px 8px}
#cartinhas-ia button:disabled{opacity:.5;cursor:default}
#cartinhas-ia .ia-pedido label{display:block;font-size:12px;margin:6px 0 2px;opacity:.85}
#cartinhas-ia .ia-pedido input,#cartinhas-ia .ia-pedido textarea{width:100%;box-sizing:border-box;font:13px/1.35 ui-monospace,monospace;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--bg,#fff);color:inherit}
#cartinhas-ia .ia-pedido textarea{min-height:180px;resize:vertical}
#cartinhas-ia .ia-pedido input{font-family:inherit}
#cartinhas-ia .ia-pedido a{color:inherit}
#cartinhas-ia .ia-pix{background:#fff8dc;color:#3b2f00;border-color:#e6cf7a}
#cartinhas-ia .ia-pix code{font:600 14px ui-monospace,monospace;user-select:all;word-break:break-all}
#cartinhas-ia .ia-area{display:flex;gap:6px;margin:0 0 8px}
#cartinhas-ia .ia-area button[aria-pressed=true]{background:#003e6b;color:#fff;border-color:#003e6b}
#cartinhas-ia .ia-globo.ia-escutando{box-shadow:0 0 0 3px #fc0,0 0 0 5px #003e6b}
body.ia-ativa{padding-bottom:calc(88px + env(safe-area-inset-bottom,0px))}
`;

export function criaAssistente(opc) {
  const doc = opc.documento || document;
  const $f = opc.fetch || ((...a) => fetch(...a));
  const WS = opc.WebSocket || WebSocket;
  const ponte = opc.ponte || { ativo: () => true, marca: () => false };
  const base = opc.base || '';
  const fazAudio = opc.criaAudio || criaAudio;
  const temAudio = opc.audioSuportado || audioSuportado;
  const fazEscuta = opc.criaEscuta || criaEscuta;
  const guarda = opc.armazenamento || (typeof localStorage !== 'undefined' ? localStorage : null);
  const CHAVE_CHAMADA = 'cartinhas-chamada-por-voz';
  // "Oi, Cartinhas": computador e celular, e só se a pessoa ligar. No celular o aparelho solta o microfone com a tela
  // apagada ou o app em segundo plano; a escuta só vale com o app aberto e visível.
  const ehCelular = () => (opc.celular != null ? !!opc.celular : (typeof matchMedia === 'function' && matchMedia('(hover: none) and (pointer: coarse)').matches));
  const chamadaLigada = () => { try { return !!guarda && guarda.getItem(CHAVE_CHAMADA) === '1'; } catch (_) { return false; } };
  const gravaChamada = (v) => { try { if (guarda) { if (v) guarda.setItem(CHAVE_CHAMADA, '1'); else guarda.removeItem(CHAVE_CHAMADA); } } catch (_) { /* sem armazenamento */ } };
  const reduzMovimento = () => !!(opc.reduzMovimento != null ? opc.reduzMovimento : (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches));
  // Permissão do microfone. O "Oi, Cartinhas" NÃO pede o microfone sozinho: pedir sem um toque faz o Chrome do
  // Android mostrar a pergunta fora de hora e, depois de algumas dispensadas, negar em silêncio por dias (sem
  // perguntar e sem listar o microfone nas permissões do site). A escuta só começa sozinha se o microfone já
  // estiver liberado; senão, espera um toque (marcar a opção, "Ativar a escuta" ou "Conversar por voz").
  const permissoes = opc.permissoes !== undefined ? opc.permissoes : ((typeof navigator !== 'undefined' && navigator.permissions) || null);
  // Pede o microfone JÁ, no toque. No Chrome do Android o gesto vale por pouco tempo: se o pedido vier depois de
  // baixar o modelo do "Oi, Cartinhas" (38 MB) ou de preparar o áudio, o navegador já não o liga ao toque e pode
  // negar sem perguntar. Aqui só se obtém a licença e o microfone é solto na hora; quem usa abre o seu depois.
  // Um caminho só para abrir o microfone (só áudio). O pedido no toque e o teste local passam por aqui.
  const temMicApi = () => !!(opc.abreMicrofone || opc.pedeMicrofone || (typeof navigator !== 'undefined' && navigator.mediaDevices && typeof navigator.mediaDevices.getUserMedia === 'function'));
  const abreMicrofone = opc.abreMicrofone || (() => {
    if (!temMicApi()) { const x = new Error('Este navegador não oferece o microfone para sites'); x.name = 'SemMicrofone'; return Promise.reject(x); }
    return navigator.mediaDevices.getUserMedia({ audio: true, video: false });
  });
  const paraFaixas = (st) => { try { for (const t of st.getTracks()) t.stop(); } catch (_) { /* já parou */ } };
  const pedeMicrofone = opc.pedeMicrofone || (() => abreMicrofone().then(paraFaixas,
    (err) => { if (err && err.name === 'SemMicrofone') return; throw err; }));        // sem a API: quem abrir o áudio decide
  const erroNegado = () => { const x = new Error('Permission denied'); x.name = 'NotAllowedError'; return x; };
  // "Microfone testado" só serve para não repetir a configuração onde o navegador não conta o estado da
  // permissão; não prova que ela continua valendo: o pedido real no toque confirma toda vez.
  const CHAVE_MIC_OK = 'cartinhas-microfone-testado';
  const micTestado = () => { try { return !!guarda && guarda.getItem(CHAVE_MIC_OK) === '1'; } catch (_) { return false; } };
  const gravaMicTestado = () => { try { if (guarda) guarda.setItem(CHAVE_MIC_OK, '1'); } catch (_) { /* sem armazenamento */ } };
  const precisaConfigurar = () => s.permMic === 'prompt' || (s.permMic !== 'granted' && s.permMic !== 'denied' && !micTestado());

  /* Aparelho e navegador, para mostrar o caminho certo de liberar o microfone em cada um. */
  function plataforma() {
    if (opc.plataforma) return opc.plataforma;
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const ua = nav.userAgent || '';
    const toque = (nav.maxTouchPoints || 0) > 1;
    const so = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && toque) ? 'ios'
      : /Android/.test(ua) ? 'android' : /Windows/.test(ua) ? 'windows' : /Mac OS X|Macintosh/.test(ua) ? 'mac' : 'outro';
    const navegador = /SamsungBrowser/.test(ua) ? 'samsung' : /EdgA?\/|EdgiOS|Edg\//.test(ua) ? 'edge' : /Firefox|FxiOS/.test(ua) ? 'firefox'
      : /CriOS|Chrome\//.test(ua) ? 'chrome' : /Safari/.test(ua) ? 'safari' : 'outro';
    const instalado = (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || nav.standalone === true;
    return { so, navegador, instalado };
  }
  const NOME_NAV = { chrome: 'Chrome', samsung: 'Samsung Internet', edge: 'Edge', firefox: 'Firefox', safari: 'Safari', outro: 'navegador' };
  function passosLiberar() {
    const p = plataforma(), site = (typeof location !== 'undefined' && location.hostname) || 'o cAirtinhas';
    const nn = NOME_NAV[p.navegador] || 'navegador';
    if (p.so === 'android') return [
      p.navegador === 'chrome'
        ? `No Chrome: ⋮ → Configurações → Configurações do site → Microfone. Deixe ligada a opção "Os sites podem pedir acesso ao microfone" e, se ${site} estiver em Bloqueado, toque nele e escolha Permitir.`
        : `No ${nn}: abra o menu → Configurações → permissões (ou configurações) do site → Microfone, e permita ${site}.`,
      `Se ainda não funcionar, no Android: Configurações → Apps → ${nn} → Permissões → Microfone → "Permitir durante o uso do app".`,
      'Confira também se o acesso geral ao microfone do celular está ligado (Configurações → Privacidade, ou o atalho no painel rápido).',
    ];
    if (p.so === 'ios') return [
      p.navegador === 'safari' || p.instalado
        ? `No Safari: toque em "aA" na barra de endereço → Ajustes do Site → Microfone → Permitir.${p.instalado ? ' No app da Tela de Início, use Ajustes do iPhone/iPad → Apps → Safari → Microfone → Permitir.' : ''}`
        : `Em Ajustes do iPhone/iPad → Apps → ${nn}: ligue o Microfone.`,
      'Confira em Ajustes → Privacidade e Segurança → Microfone se o acesso está ligado para o navegador.',
      'Feche o cAirtinhas e abra de novo: o aparelho volta a perguntar.',
    ];
    const l = [p.navegador === 'firefox'
      ? 'Clique no ícone à esquerda do endereço, tire o bloqueio do microfone e recarregue a página.'
      : p.navegador === 'safari'
        ? `No Safari: menu Safari → Ajustes → Sites → Microfone → ${site}: Permitir. Recarregue a página.`
        : 'Clique no ícone à esquerda do endereço → Microfone → Permitir, e recarregue a página.'];
    if (p.so === 'windows') l.push('No Windows: Configurações → Privacidade e segurança → Microfone: deixe ligado o acesso ao microfone e o dos aplicativos da área de trabalho.');
    if (p.so === 'mac') l.push(`No Mac: Ajustes do Sistema → Privacidade e Segurança → Microfone: ligue o ${nn}.`);
    return l;
  }

  /* Chamado DIRETO no evento de toque: o pedido sai antes de qualquer await. Com a licença já negada no navegador,
     nem pede (o Chrome não mostraria a pergunta): devolve o erro para a tela ir direto ao passo a passo.
     "forca" é o "Tentar novamente": um toque novo da pessoa, que pode ter acabado de liberar nas configurações. */
  function liberaMicNoToque(forca) {
    if (s.permMic === 'denied' && !forca) return Promise.reject(erroNegado());
    let p; try { p = pedeMicrofone(); } catch (err) { p = Promise.reject(err); }
    return Promise.resolve(p).then(() => { s.micToque = true; s.escutaFalhou = false; s.erroEscuta = null; });
  }
  const e = {};            // elementos
  const s = { estado: null, ws: null, pronto: false, aguardando: false, proposta: null, globo: null, diametro: 64, texturas: null, aberto: false, falhaGlobo: false, modo: 'texto', audio: null,
    micToque: false, permMic: 'desconhecido', erroEscuta: null, teste: null, adiouConfig: false };

  const el = (tag, atrib, ...filhos) => {
    const x = doc.createElement(tag);
    for (const [k, v] of Object.entries(atrib || {})) { if (k === 'class') x.className = v; else if (k === 'texto') x.textContent = v; else x.setAttribute(k, v); }
    for (const f of filhos) if (f != null) x.append(f);
    return x;
  };

  /* O estado da permissão do microfone, quando o navegador conta (Chrome e Edge contam; outros podem não
     conhecer o nome "microphone": aí fica "desconhecido" e a escuta espera um toque). */
  async function confereMic() {
    if (!permissoes || typeof permissoes.query !== 'function') return;
    try {
      const st = await permissoes.query({ name: 'microphone' });
      s.permMic = st.state;
      st.onchange = () => { s.permMic = st.state; if (st.state === 'granted') { s.escutaFalhou = false; s.erroEscuta = null; } atualizaEscuta(); };
    } catch (_) { s.permMic = 'desconhecido'; }
  }

  /* O erro do microfone com a causa e o caminho para liberar — no aparelho da pessoa — e o código técnico
     em letra pequena, para saber na hora se foi permissão, aparelho sem microfone ou microfone ocupado. */
  /* NotAllowedError nem sempre é "você negou" (pode ser o navegador, o sistema ou a página): a mensagem
     é curta e neutra; o passo a passo, do aparelho e do navegador em uso, só abre em "Como liberar".
     opc: { daEscuta, tentar } — tentar() é o "Tentar novamente", chamado no próprio toque. */
  function blocoErroMic(err, o = {}) {
    const nome = (err && err.name) || 'Erro';
    let msg, passos = null, tenta = !!o.tentar;
    if (nome === 'NotAllowedError' || nome === 'SecurityError') {
      msg = 'Não conseguimos acessar o microfone. Confira a permissão do cAirtinhas no navegador e tente novamente. Você também pode conversar por escrito.';
      passos = passosLiberar();
    } else if (nome === 'SemMicrofone') { msg = 'Este navegador não oferece o microfone para sites. Converse por escrito ou abra o cAirtinhas no Chrome, no Edge ou no Safari atualizado.'; tenta = false; }
    else if (nome === 'NotFoundError' || nome === 'OverconstrainedError') { msg = 'Não achei microfone neste aparelho. Converse por escrito.'; tenta = false; }
    else if (nome === 'NotReadableError' || nome === 'AbortError') msg = 'O microfone está ocupado por outro aplicativo (ligação, gravador). Feche o outro e tente de novo.';
    else if (o.daEscuta) msg = 'Não consegui preparar o "Oi, Cartinhas" (o reconhecimento é baixado na primeira vez). Confira a internet e desmarque e marque a opção de novo. A conversa por voz e por escrito continua funcionando.';
    else msg = 'Não consegui abrir o microfone. Tente novamente ou converse por escrito.';
    const caixa = el('div', { class: 'ia-erro-mic' }, el('p', { class: 'ia-aviso', texto: msg }));
    const botoes = el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' });
    if (passos) {
      const lista = el('div', { class: 'ia-passos', hidden: '' },
        el('ol', { class: 'ia-peq' }, ...passos.map((t) => el('li', { texto: t }))),
        el('p', { class: 'ia-peq', texto: 'Se o cAirtinhas abrir em outro navegador, confira as permissões dele; os nomes dos menus podem variar. Não precisa reinstalar nem limpar os dados.' }));
      const como = el('button', { type: 'button', class: 'sec', 'aria-expanded': 'false', texto: 'Como liberar' });
      como.addEventListener('click', () => { lista.hidden = !lista.hidden; como.setAttribute('aria-expanded', String(!lista.hidden)); });
      botoes.append(como); caixa.append(lista);
    }
    if (tenta) { const t = el('button', { type: 'button', class: 'sec', texto: 'Tentar novamente' }); t.addEventListener('click', o.tentar); botoes.append(t); }
    if (!o.daEscuta) { const w = el('button', { type: 'button', class: 'sec', texto: 'Conversar por escrito' }); w.addEventListener('click', () => inicia('texto')); botoes.append(w); }
    if (botoes.childNodes.length) caixa.insertBefore(botoes, caixa.childNodes[1] || null);
    caixa.append(el('p', { class: 'ia-peq ia-tecnico', texto: 'Detalhe técnico: ' + nome + (err && err.message ? ' — ' + err.message : '') }));
    return caixa;
  }
  /* o erro da voz no lugar do painel, com "Tentar novamente" pedindo de novo no toque */
  function mostraErroMic(err) {
    cancelaTeste();
    e.corpo.textContent = ''; e.pe.hidden = true;
    e.corpo.append(blocoErroMic(err, { tentar: () => { liberaMicNoToque(true).then(() => inicia('voz'), mostraErroMic); } }));
  }

  /* ---------------- configurar a voz: ativar e testar o microfone, só no aparelho ---------------- */
  /* Caminho único para a voz, chamado no toque: aviso da voz → configuração → conversa. */
  function vozNoToque() {
    if (!s.estado || !s.estado.consentimento) return mostra();
    if (!s.estado.consentimento.voz) { e.corpo.textContent = ''; mostraConsentimentoVoz(); return; }
    if (!temMicApi()) return mostraErroMic(Object.assign(new Error('Este navegador não oferece o microfone para sites'), { name: 'SemMicrofone' }));
    if (s.permMic === 'denied') return mostraErroMic(erroNegado());
    if (precisaConfigurar()) return mostraConfigMic();
    liberaMicNoToque().then(() => inicia('voz'), mostraErroMic);
  }
  function mostraConfigMic() {
    cancelaTeste();
    e.corpo.textContent = ''; e.pe.hidden = true;
    if (!temMicApi()) return mostraErroMic(Object.assign(new Error('Este navegador não oferece o microfone para sites'), { name: 'SemMicrofone' }));
    const ativa = el('button', { type: 'button', class: 'pri', texto: 'Ativar e testar microfone' });
    const nao = el('button', { type: 'button', class: 'sec', texto: 'Agora não' });
    ativa.addEventListener('click', testaMicrofone);
    nao.addEventListener('click', () => { s.adiouConfig = true; mostra(); });
    e.corpo.append(
      el('h3', { texto: 'Configurar a voz' }),
      el('p', { texto: 'Para conversar por voz, precisamos da sua autorização para usar o microfone.' }),
      el('p', { class: 'ia-peq', texto: 'O teste é feito só neste aparelho: o som não é gravado nem enviado, e nenhuma conversa com o assistente é aberta.' }),
      el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, ativa, nao),
    );
    ativa.focus({ preventScroll: true });
  }
  /* Chamado DIRETO no toque. Pede só áudio, mostra uma barra de volume por alguns segundos e solta o
     microfone no fim, no Cancelar e ao fechar o painel. Se a licença chegar depois do cancelamento, o
     microfone recebido é solto na hora. Nada é gravado nem enviado. */
  function testaMicrofone() {
    cancelaTeste();
    const t = { cancelado: false, stream: null, ctx: null, timer: null, pico: 0 };
    s.teste = t;
    let p; try { p = abreMicrofone(); } catch (err) { p = Promise.reject(err); }
    const nivel = el('b');
    const msg = el('p', { texto: 'Quando aparecer a pergunta do navegador, escolha Permitir (no Chrome: "Permitir ao acessar o site").' });
    const cancela = el('button', { type: 'button', class: 'sec', texto: 'Cancelar' });
    cancela.addEventListener('click', () => { cancelaTeste(); mostra(); });
    e.corpo.textContent = ''; e.pe.hidden = true;
    e.corpo.append(el('h3', { texto: 'Testando o microfone' }), msg, el('span', { class: 'ia-barra-teste', 'aria-hidden': 'true' }, nivel), cancela);
    Promise.resolve(p).then((st) => {
      if (t.cancelado || s.teste !== t) { paraFaixas(st); return; }       // a licença chegou depois do Cancelar
      t.stream = st; s.micToque = true; s.escutaFalhou = false; s.erroEscuta = null;
      if (s.permMic === 'prompt') s.permMic = 'granted';                  // o aviso de mudança do navegador pode atrasar
      msg.textContent = 'Fale alguma coisa perto do aparelho…';
      const AC = opc.AudioContext !== undefined ? opc.AudioContext : (globalThis.AudioContext || globalThis.webkitAudioContext);
      let le = null;
      try {
        if (AC) {
          t.ctx = new AC();
          const an = t.ctx.createAnalyser(); an.fftSize = 512;
          t.ctx.createMediaStreamSource(st).connect(an);
          const buf = new Uint8Array(an.fftSize);
          le = () => { an.getByteTimeDomainData(buf); let q = 0; for (const v of buf) { const x = (v - 128) / 128; q += x * x; } return Math.sqrt(q / buf.length); };
        }
      } catch (_) { le = null; }                                             // sem medidor: o teste vale pela licença
      const ini = Date.now(), dur = opc.tempoTesteMic != null ? opc.tempoTesteMic : 4000;
      t.timer = setInterval(() => {
        if (le) { const n = Math.min(1, le() * 4); t.pico = Math.max(t.pico, n); nivel.style.width = Math.round(n * 100) + '%'; }
        if (Date.now() - ini >= dur) fimDoTeste(t, !le || t.pico >= 0.08);
      }, 100);
    }, (err) => { if (t.cancelado || s.teste !== t) return; s.teste = null; mostraErroMic(err); });
  }
  function cancelaTeste() {
    const t = s.teste; if (!t) return;
    t.cancelado = true; s.teste = null; clearInterval(t.timer);
    if (t.stream) paraFaixas(t.stream);
    if (t.ctx && t.ctx.close) { try { const r = t.ctx.close(); if (r && r.catch) r.catch(() => {}); } catch (_) { /* já fechou */ } }
  }
  function fimDoTeste(t, ouviu) {
    if (s.teste !== t) return;
    cancelaTeste();                                                          // solta o microfone antes de qualquer outra coisa
    gravaMicTestado();
    if (!s.aberto) return;
    e.corpo.textContent = '';
    const voz = el('button', { type: 'button', class: 'pri', texto: 'Conversar por voz' });
    voz.addEventListener('click', vozNoToque);
    const esc = el('button', { type: 'button', class: 'sec', texto: 'Conversar por escrito' });
    esc.addEventListener('click', () => inicia('texto'));
    const fila = el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px;flex-wrap:wrap' }, voz, esc);
    if (ouviu) e.corpo.append(el('p', { texto: 'Microfone pronto. Agora você pode conversar por voz.' }), fila);
    else {
      const de = el('button', { type: 'button', class: 'sec', texto: 'Testar de novo' });
      de.addEventListener('click', testaMicrofone); fila.append(de);
      e.corpo.append(el('p', { texto: 'O navegador liberou o microfone, mas não captei som. Fale mais perto do aparelho, confira se não está no mudo e teste de novo.' }), fila);
    }
    voz.focus({ preventScroll: true });
  }
  const post = (c, corpo) => $f(base + c, { method: 'POST', headers: { 'x-cartinhas': '1', 'content-type': 'application/json' }, body: JSON.stringify(corpo || {}) });

  /* ---------------- montagem ---------------- */
  function monta() {
    const estilo = el('style', { texto: CSS });
    doc.head.append(estilo);
    e.raiz = el('div', { id: 'cartinhas-ia', hidden: '' });
    e.painel = el('section', { class: 'ia-painel', role: 'dialog', 'aria-label': 'Assistente de férias', hidden: '' });
    e.fechar = el('button', { type: 'button', 'aria-label': 'Fechar o assistente', texto: '×' });
    e.desligar = el('button', { type: 'button', class: 'ia-link', texto: 'Desligar', hidden: '' });
    e.titulo = el('span', { texto: 'Assistente de férias' });
    // só para o administrador: troca entre o assistente de férias e o de desenvolvimento sem sair da conversa
    e.trocaArea = el('button', { type: 'button', class: 'ia-link', id: 'ia-troca-area', hidden: '' });
    e.topo = el('div', { class: 'ia-topo' }, e.titulo, e.trocaArea, e.desligar, e.fechar);
    e.corpo = el('div', { class: 'ia-corpo' });
    e.entrada = el('textarea', { rows: '1', maxlength: '4000', 'aria-label': 'Escreva para o assistente', placeholder: 'Escreva aqui…' });
    e.enviar = el('button', { type: 'button', class: 'pri', texto: 'Enviar' });
    e.pe = el('div', { class: 'ia-pe', hidden: '' }, e.entrada, e.enviar);
    e.micNivel = el('b');
    e.micFone = el('input', { type: 'checkbox', id: 'ia-fone' });
    e.micParar = el('button', { type: 'button', class: 'sec', texto: 'Interromper' });
    e.paraEscrito = el('button', { type: 'button', class: 'sec', id: 'ia-para-escrito', texto: 'Trocar para escrito' });
    e.mic = el('div', { class: 'ia-mic', role: 'status', hidden: '' }, el('i', { 'aria-hidden': 'true' }), el('span', { texto: 'Microfone ligado' }), el('span', { class: 'barra', 'aria-hidden': 'true' }, e.micNivel), el('label', {}, e.micFone, ' fone'), e.micParar, e.paraEscrito);
    e.painel.append(e.topo, e.corpo, e.mic, e.pe);
    e.micFone.addEventListener('change', () => { if (s.audio) s.audio.setFone(e.micFone.checked); });
    e.micParar.addEventListener('click', interrompe);
    e.paraEscrito.addEventListener('click', trocaParaEscrito);
    e.botao = el('button', { type: 'button', class: 'ia-globo', 'aria-label': TEXTOS.parado, title: TEXTOS.parado, 'aria-expanded': 'false' });
    e.canvas = el('canvas', { 'aria-hidden': 'true' });
    e.botao.append(e.canvas);
    e.raiz.append(e.painel, e.botao);
    doc.body.append(e.raiz);

    e.botao.addEventListener('click', alterna);
    e.fechar.addEventListener('click', () => fechaPainel());
    e.desligar.addEventListener('click', desliga);
    e.trocaArea.addEventListener('click', trocaArea);
    e.enviar.addEventListener('click', envia);
    e.entrada.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); envia(); } });
    doc.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && s.aberto) fechaPainel(); });
  }

  /* ---------------- globo ---------------- */
  async function preparaGlobo() {
    if (opc.semGlobo || s.globo || s.falhaGlobo) return;
    try {
      s.texturas = s.texturas || await carregaTexturas(opc.texturas || base + '/globo-texturas.bin.gz');
      s.diametro = (typeof innerWidth === 'number' && innerWidth >= 700) ? 120 : 64;
      s.globo = montaGlobo(e.canvas, s.texturas, { diametro: s.diametro, reduzMovimento });
    } catch (_) {
      s.falhaGlobo = true;
      e.canvas.replaceWith(el('div', { class: 'ia-circ', style: 'width:64px;height:64px', 'aria-hidden': 'true' }));
    }
  }
  const globoEstado = (x) => { if (s.globo) s.globo.setEstado(x); };

  /* ---------------- painel ---------------- */
  function alterna() { s.aberto ? fechaPainel() : abrePainel(true); }
  /* a voz é o jeito padrão: quem já aceitou a voz e não bloqueou o microfone entra direto nela */
  const vozDireto = () => !!(s.estado && s.estado.voz && s.estado.consentimento && s.estado.consentimento.voz
    && temAudio() && s.permMic !== 'denied');
  /* Modo Desenvolvimento (só o administrador): o servidor diz se pode (estado.dev) e confere de novo a cada conversa.
     Na aba Férias o globo abre no assistente de férias; nas outras abas, que só o administrador vê, no Desenvolvimento. */
  const CHAVE_AVISO_DEV = 'cartinhas-dev-aviso';
  const podeDev = () => !!(s.estado && s.estado.dev);
  const avisoDevVisto = () => { try { return !!guarda && guarda.getItem(CHAVE_AVISO_DEV) === '1'; } catch (_) { return false; } };
  /* O modo que a pessoa escolheu da última vez vale; sem escolha, o Desenvolvimento só abre sozinho fora da aba Férias.
     O modo fica guardado neste aparelho (não é segredo nem dado de ninguém). */
  const CHAVE_MODO = 'cartinhas-globo-modo';
  const modoGuardado = () => { try { return guarda ? guarda.getItem(CHAVE_MODO) : null; } catch (_) { return null; } };
  const guardaModo = (m) => { try { if (guarda) guarda.setItem(CHAVE_MODO, m); } catch (_) { /* sem armazenamento */ } };
  const areaPadrao = () => {
    if (!podeDev()) return 'ferias';
    if (!ponte.ativo()) return 'dev';                     // fora da aba Férias só existe o Desenvolvimento
    const g = modoGuardado();
    return g === 'dev' ? 'dev' : g === 'ferias' ? 'ferias' : 'ferias';
  };
  function atualizaTrocaArea() {
    if (!e.trocaArea) return;
    const dev = s.area === 'dev';
    const pode = podeDev() && (!dev || ponte.ativo());     // de Desenvolvimento só se volta a Férias na aba Férias
    e.trocaArea.hidden = !pode;
    e.trocaArea.textContent = dev ? 'Ir para Férias' : 'Ir para Desenvolvimento';
    e.trocaArea.setAttribute('aria-label', dev ? 'Trocar para o assistente de férias' : 'Trocar para o assistente de desenvolvimento');
  }
  function trocaArea() {
    const alvo = s.area === 'dev' ? 'ferias' : 'dev';
    if (alvo === 'ferias' && !ponte.ativo()) return;
    guardaModo(alvo);
    if (s.ws) fimDaConversa('pessoa', true);              // encerra a conversa de um modo antes de abrir o outro
    cancelaTeste();
    poeArea(alvo);
    mostra();
  }
  function poeArea(a) {
    s.area = a === 'dev' && podeDev() ? 'dev' : 'ferias';
    const dev = s.area === 'dev';
    e.titulo.textContent = dev ? 'Desenvolvimento' : 'Assistente de férias';
    e.painel.setAttribute('aria-label', dev ? 'Assistente de desenvolvimento' : 'Assistente de férias');
    atualizaTrocaArea();
  }
  async function abrePainel(toque) {
    if (!s.ws) poeArea(areaPadrao());
    const semAvisoDev = s.area === 'dev' && !avisoDevVisto();      // o aviso do modo vem antes da primeira conversa
    // tocar no globo já abre a conversa por voz; o pedido do microfone sai aqui, ainda dentro do toque.
    // Na primeira vez (o navegador ainda não perguntou), vem antes a configuração com o teste local.
    const vozAceita = !!(s.estado && s.estado.voz && s.estado.consentimento && s.estado.consentimento.voz && temAudio() && temMicApi());
    if (toque === true && !s.ws && vozAceita && s.permMic === 'denied' && !s.adiouConfig) {
      // bloqueado no navegador: o toque não traria a pergunta; vai direto ao "Como liberar"
      s.aberto = true; e.painel.hidden = false; e.botao.setAttribute('aria-expanded', 'true');
      await atualizaEstado();
      if (s.aberto && !s.ws) mostraErroMic(erroNegado());
      return;
    }
    const viaToque = toque === true && !s.ws && vozDireto() && temMicApi() && !semAvisoDev;
    const mic = viaToque && !precisaConfigurar() && !s.adiouConfig
      ? liberaMicNoToque().then(() => null, (err) => err || new Error('microfone')) : null;
    s.aberto = true; e.painel.hidden = false; e.botao.setAttribute('aria-expanded', 'true');
    await atualizaEstado();
    if (!s.aberto || s.ws) return;
    if (!s.ws) poeArea(areaPadrao());                       // o estado acabou de chegar: o administrador pode ter mudado
    if (mic) {
      const err = await mic;
      if (!s.aberto || s.ws) return;
      if (!err && vozDireto()) return inicia('voz');
      if (err) return mostraErroMic(err);
    } else if (viaToque && !s.adiouConfig && vozDireto() && precisaConfigurar()) return mostraConfigMic();
    mostra();
  }
  function fechaPainel() {
    cancelaTeste();                                       // fechar no meio do teste solta o microfone
    s.aberto = false; e.painel.hidden = true; e.botao.setAttribute('aria-expanded', 'false');
    if (s.ws) fimDaConversa('pessoa', true);
    e.botao.focus({ preventScroll: true });
  }
  async function atualizaEstado() {
    try { const r = await $f(base + '/api/assistente'); s.estado = r.ok ? await r.json() : null; }
    catch (_) { s.estado = null; }
  }

  function mostra() {
    e.corpo.textContent = ''; e.pe.hidden = true; e.desligar.hidden = true;
    if (!s.estado) { e.corpo.append(el('p', { class: 'ia-aviso', texto: TEXTOS.semRede })); return; }
    if (!s.estado.consentimento) return mostraConsentimento();
    e.desligar.hidden = false;
    if (s.ws) return mostraConversa();
    if (s.area === 'dev' && !podeDev()) poeArea('ferias');
    if (podeDev()) {
      // seletor só para o administrador; nas abas sem Férias, só o Desenvolvimento existe
      const fer = el('button', { type: 'button', class: 'sec', 'aria-pressed': String(s.area !== 'dev'), texto: 'Férias' });
      const dv = el('button', { type: 'button', class: 'sec', 'aria-pressed': String(s.area === 'dev'), texto: 'Desenvolvimento' });
      fer.disabled = !ponte.ativo();
      fer.addEventListener('click', () => { guardaModo('ferias'); poeArea('ferias'); mostra(); });
      dv.addEventListener('click', () => { guardaModo('dev'); poeArea('dev'); mostra(); });
      e.corpo.append(el('div', { class: 'ia-area', role: 'group', 'aria-label': 'Modo do assistente' }, fer, dv));
    }
    if (s.area === 'dev' && !avisoDevVisto()) return mostraAvisoDev();
    e.corpo.append(
      el('p', { texto: s.area === 'dev' ? TEXTOS_DEV.parado : TEXTOS.parado }),
      el('p', { class: 'ia-peq', texto: s.area === 'dev' ? TEXTOS_DEV.peq : 'O assistente só ajuda com a programação de férias e não grava nada: quem marca é você.' }),
    );
    // a voz vem primeiro e em destaque; por escrito fica ao lado, para quem preferir
    let b = null;
    if (s.estado.voz && temAudio()) {
      b = el('button', { type: 'button', class: 'pri', texto: s.estado.consentimento.voz ? 'Conversar por voz' : 'Ativar a voz' });
      b.addEventListener('click', vozNoToque);
      e.corpo.append(b);
    }
    const t = el('button', { type: 'button', class: b ? 'sec' : 'pri', style: b ? 'margin-left:8px' : '', texto: 'Conversar por escrito' });
    t.addEventListener('click', () => inicia('texto'));
    e.corpo.append(t);
    if (b && s.estado.consentimento.voz && temMicApi()) {
      // a configuração guiada fica à mão depois também, para testar de novo ou depois de liberar nas configurações
      const tm = el('button', { type: 'button', class: 'ia-link', texto: 'Testar o microfone' });
      tm.addEventListener('click', testaMicrofone);
      e.corpo.append(el('p', { class: 'ia-peq' }, tm));
    }
    b = b || t;
    if (s.estado.voz && temAudio() && s.estado.consentimento.voz && s.area !== 'dev') {
      const cx = el('input', { type: 'checkbox', id: 'ia-chamada' }); cx.checked = chamadaLigada();
      // marcar a caixa é um toque: é aqui que o microfone pode ser pedido pela primeira vez
      const depoisDoToque = () => atualizaEscuta().then(() => { if (s.aberto && !s.ws) mostra(); });
      const falhouNoToque = (err) => { s.escutaFalhou = true; s.erroEscuta = err; if (s.aberto && !s.ws) mostra(); };
      cx.addEventListener('change', () => {
        gravaChamada(cx.checked);
        if (!cx.checked) { s.escutaFalhou = false; s.erroEscuta = null; paraEscuta(true); depoisDoToque(); return; }
        liberaMicNoToque().then(depoisDoToque, falhouNoToque);
      });
      e.corpo.append(el('p', { class: 'ia-peq' }, el('label', {}, cx, ' Chamar falando "Oi, Cartinhas" (só com a aba Férias aberta; o som fica no seu aparelho até a chamada)' + (ehCelular() ? '. Baixa uns 38 MB na primeira vez (use Wi-Fi) e gasta mais bateria.' : ''))));
      if (chamadaLigada() && s.escutaFalhou && s.erroEscuta) e.corpo.append(blocoErroMic(s.erroEscuta, { daEscuta: true }));
      else if (chamadaLigada() && !s.micToque && s.permMic !== 'granted') {
        // a opção está ligada, mas o microfone ainda não foi liberado: espera o toque, não pede sozinho
        const at = el('button', { type: 'button', class: 'sec', id: 'ia-ativa-escuta', texto: 'Ativar a escuta' });
        at.addEventListener('click', () => { liberaMicNoToque().then(depoisDoToque, falhouNoToque); });
        e.corpo.append(el('p', { class: 'ia-peq' }, 'Para ouvir o "Oi, Cartinhas", o navegador precisa liberar o microfone. ', at));
      }
    }
    b.focus({ preventScroll: true });
  }

  function mostraAvisoDev() {
    e.corpo.append(
      el('h3', { texto: 'Modo Desenvolvimento' }),
      el('p', { texto: 'Aqui você conversa sobre um erro ou uma dúvida do cAirtinhas. O assistente lê o código que está no ar e o manual, explica o que achou e prepara um pedido para o Claude.' }),
      el('p', { texto: 'Vão para o Google: o que você falar ou escrever, trechos do código (que já é público) e as últimas mensagens de erro do servidor, sem e-mails, matrículas e senhas. Não vão: o banco, o ponto e as férias de ninguém.' }),
      el('p', { texto: 'O pedido só vira uma issue no GitHub quando você tocar em Enviar. O repositório é público: tudo o que for enviado fica visível.' }),
      el('p', { class: 'ia-peq', texto: 'O assistente pode errar: ele marca o que é hipótese e o que foi confirmado no código.' }),
    );
    const ok = el('button', { type: 'button', class: 'pri', texto: 'Entendi' });
    ok.addEventListener('click', () => { try { if (guarda) guarda.setItem(CHAVE_AVISO_DEV, '1'); } catch (_) { /* sem armazenamento */ } mostra(); });
    e.corpo.append(el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px' }, ok));
    ok.focus({ preventScroll: true });
  }

  function mostraConsentimento() {
    const caixaTexto = el('input', { type: 'checkbox', id: 'ia-ac-texto' });
    e.corpo.append(
      el('h3', { texto: 'Antes de conversar com o assistente' }),
      el('p', { texto: 'Para responder, o assistente usa um serviço do Google. Ao conversar, vão para o Google:' }),
      el('ul', {}, el('li', { texto: 'o que você digitar na conversa;' }),
        el('li', { texto: 'dados das suas férias que a conversa precisar: saldo de dias, períodos, prazos, a data de admissão e a UF da lotação.' })),
      el('p', {}, el('b', { texto: 'Não vão: ' }), 'seu nome, sua matrícula, seu ponto, seu banco de horas nem dados de outras pessoas.'),
      el('p', { texto: 'O cAirtinhas não guarda o texto da conversa. O que o Google faz com o que recebe segue as regras dele, e esse serviço pode guardar o conteúdo por um tempo e processá-lo em outros países. Se você escrever o nome de alguém, ele também vai.' }),
      el('p', { texto: 'Você pode desligar o assistente quando quiser, e usar o cAirtinhas sem ele.' }),
      el('label', {}, caixaTexto, ' Aceito conversar por escrito com o assistente.'),
    );
    const ok = el('button', { type: 'button', class: 'pri', texto: 'Aceitar', disabled: '' });
    const nao = el('button', { type: 'button', class: 'sec', texto: 'Agora não' });
    caixaTexto.addEventListener('change', () => { ok.disabled = !caixaTexto.checked; });
    nao.addEventListener('click', () => fechaPainel());
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try {
        const r = await post('/api/assistente/consentimento', { versao: s.estado.versaoAviso, texto: true, voz: false });
        if (!r.ok) throw new Error('recusado');
        s.estado = await r.json();
      } catch (_) { e.corpo.append(el('p', { class: 'ia-aviso', texto: TEXTOS.erro })); ok.disabled = false; return; }
      mostra();
    });
    e.corpo.append(el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px' }, ok, nao));
    caixaTexto.focus({ preventScroll: true });
  }

  function mostraConsentimentoVoz() {
    const caixa = el('input', { type: 'checkbox', id: 'ia-ac-voz' });
    e.corpo.append(
      el('h3', { texto: 'Antes de conversar por voz' }),
      el('p', { texto: 'Por voz, o som do seu microfone é enviado em tempo real ao Google, que o transforma em texto e responde falando. Só funciona enquanto a conversa está aberta, e um indicador de microfone fica sempre visível.' }),
      el('p', { texto: 'O cAirtinhas não grava o áudio nem o texto da conversa. O que o Google faz com o que recebe segue as regras dele. Evite falar nomes, matrículas ou assuntos que não sejam as suas férias, e use em lugar onde ninguém ouça por perto.' }),
      el('p', { texto: 'Os números que o assistente fala são conferidos pelo programa; se algo não bater, ele corrige ou a tela vale mais que a voz.' }),
      el('label', {}, caixa, ' Aceito conversar por voz com o assistente.'),
    );
    const ok = el('button', { type: 'button', class: 'pri', texto: 'Aceitar', disabled: '' });
    const nao = el('button', { type: 'button', class: 'sec', texto: 'Agora não' });
    caixa.addEventListener('change', () => { ok.disabled = !caixa.checked; });
    nao.addEventListener('click', () => mostra());
    ok.addEventListener('click', async () => {
      ok.disabled = true;
      try {
        const r = await post('/api/assistente/consentimento', { versao: s.estado.versaoAviso, texto: true, voz: true });
        if (!r.ok) throw new Error('recusado');
        s.estado = await r.json();
      } catch (_) { e.corpo.append(el('p', { class: 'ia-aviso', texto: TEXTOS.erro })); ok.disabled = false; return; }
      if (temMicApi() && temAudio() && precisaConfigurar()) return mostraConfigMic();   // primeira vez: configura o microfone
      mostra();
    });
    e.corpo.append(el('div', { class: 'row', style: 'display:flex;gap:8px;margin-top:8px' }, ok, nao));
    caixa.focus({ preventScroll: true });
  }

  async function desliga() {
    try { await $f(base + '/api/assistente/consentimento', { method: 'DELETE', headers: { 'x-cartinhas': '1' } }); } catch (_) { /* tenta de novo depois */ }
    if (s.ws) fimDaConversa('revogou', true);
    await atualizaEstado(); mostra();
  }

  /* ---------------- conversa ---------------- */
  function mostraConversa() {
    e.corpo.append(el('div', { class: 'ia-log', 'aria-live': 'polite' }));
    e.pe.hidden = false;
    e.entrada.disabled = !s.pronto; e.enviar.disabled = !s.pronto;
  }
  const log = () => e.corpo.querySelector('.ia-log');
  const rola = () => { e.corpo.scrollTop = e.corpo.scrollHeight; };
  function fala(quem, texto) { const l = log(); if (!l) return; l.append(el('p', { class: quem === 'voce' ? 'voce' : 'asst', texto })); rola(); }
  function aviso(texto) { const l = log(); (l || e.corpo).append(el('p', { class: 'ia-aviso', texto })); rola(); }

  async function inicia(modo = 'texto') {
    cancelaTeste();                                        // um microfone de cada vez: o teste local sai antes da conversa
    e.corpo.textContent = ''; s.pronto = false; s.proposta = null; s.modo = modo;
    s.ws = {}; mostraConversa(); aviso('Conectando…');
    if (modo === 'voz') {                                  // o microfone só abre por um toque da pessoa, com o indicador à vista
      try {
        s.audio = fazAudio({
          fone: e.micFone.checked,
          aoQuadro: (buf) => { if (s.ws && s.ws.send && s.pronto && s.ws.readyState === 1) s.ws.send(buf); },
          aoNivel: (n) => { e.micNivel.style.width = Math.round(n * 100) + '%'; },
          aoVozAcabou: () => globoEstado('ouvindo'),
        });
        await s.audio.liga();
        s.micToque = true;                                 // liberou por um toque: a escuta do "Oi, Cartinhas" pode voltar sozinha
        e.mic.hidden = false;
      } catch (err) {
        s.audio = null; s.ws = null;
        return mostraErroMic(err);
      }
    }
    let b;
    try {
      const r = await post('/api/assistente/bilhete');
      if (!r.ok) throw new Error('bilhete');
      b = (await r.json()).bilhete;
    } catch (_) { paraAudio(); s.ws = null; e.corpo.textContent = ''; e.corpo.append(el('p', { class: 'ia-aviso', texto: TEXTOS.erro })); return mostraDepois(); }
    const origem = opc.enderecoWs || (base || (typeof location !== 'undefined' ? location.origin : '')).replace(/^http/, 'ws');
    const w = new WS(origem + '/api/assistente/ao-vivo?b=' + encodeURIComponent(b));
    s.ws = w; w.binaryType = 'arraybuffer';
    const area = s.area === 'dev' ? 'dev' : 'ferias';
    w.addEventListener('open', () => w.send(JSON.stringify(area === 'dev' ? { tipo: 'inicio', modo, area, contexto: contextoDev() } : { tipo: 'inicio', modo })));
    w.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') { if (s.audio) s.audio.toca(ev.data); return; }     // voz do assistente
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; } trata(m);
    });
    w.addEventListener('close', () => { if (s.ws === w) fimDaConversa('google_fechou', false); });
    w.addEventListener('error', () => { /* o close vem em seguida */ });
  }
  function mostraDepois() {
    const b = el('button', { type: 'button', class: 'sec', texto: 'Tentar de novo' });
    b.addEventListener('click', () => { mostra(); });
    e.corpo.append(b);
  }

  function trata(m) {
    switch (m.tipo) {
      case 'pronto': {
        s.pronto = true; e.corpo.textContent = ''; mostraConversa();
        if (s.audio) s.audio.apito(true);
        if (m.area === 'dev') fala('asst', (s.modo === 'voz' ? 'Pode falar. ' : '') + TEXTOS_DEV.pronto);
        else fala('asst', s.modo === 'voz' ? 'Pode falar. Por exemplo: "quero férias em julho, sem vender dias".' : 'Oi! Diga o que você quer, por exemplo: "quero férias em julho, sem vender dias".');
        if (s.modo !== 'voz') e.entrada.focus({ preventScroll: true });   // na voz não abre o teclado do celular
        break;
      }
      case 'estado': globoEstado(m.estado === 'pensando' ? 'pensando' : m.estado === 'falando' ? 'falando' : 'ouvindo'); s.aguardando = m.estado === 'pensando'; e.enviar.disabled = !s.pronto || s.aguardando; break;
      case 'legenda': fala(m.quem === 'voce' ? 'voce' : 'asst', m.texto); break;
      case 'entendi': cartaoEntendi(m.proposta); break;
      case 'opcoes': cartaoOpcoes(m.lista); break;
      case 'aviso': aviso(m.frase || TEXTOS.erro); break;
      case 'interrompido': if (s.audio) s.audio.corta(); break;
      case 'correcao': cartaoCorrecao(m); break;
      case 'pedido': cartaoPedido(m); break;
      case 'custo': s.custo = (m && m.reais > 0 && m.pix) ? { reais: m.reais, pix: String(m.pix) } : null; break;   // chega logo antes do fim
      case 'fim': fimDaConversa(m.motivo, false); break;
      default: break;
    }
  }

  function cartaoEntendi(p) {
    s.proposta = p;
    const l = log(); if (!l) return;
    const c = el('div', { class: 'ia-cartao', 'data-proposta': p.id });
    c.append(el('h4', { texto: p.duvidas && p.duvidas.length ? 'Preciso confirmar uma coisa' : 'Entendi assim:' }));
    if (p.entendi && p.entendi.length) c.append(el('ul', {}, ...p.entendi.map((t) => el('li', { texto: t }))));
    if (p.duvidas && p.duvidas.length) c.append(el('p', { class: 'ia-peq', texto: p.frase }));
    else {
      const buscar = el('button', { type: 'button', class: 'pri', 'data-buscar': '1', texto: 'Buscar' });
      const corrigir = el('button', { type: 'button', class: 'sec', texto: 'Corrigir' });
      buscar.addEventListener('click', () => { if (!s.ws || !s.ws.send) return; buscar.disabled = true; s.ws.send(JSON.stringify({ tipo: 'aceite', proposta: p.id, versao: p.versao })); });
      corrigir.addEventListener('click', () => e.entrada.focus());
      c.append(el('p', { class: 'ia-peq', texto: 'Confira o que entendi. Para procurar, toque em Buscar.' }), el('div', { class: 'row' }, buscar, corrigir));
    }
    l.append(c); rola();
    // avisa o servidor que a pessoa JÁ viu o cartão: só então "pode buscar" por voz vale
    if (s.modo === 'voz' && !(p.duvidas && p.duvidas.length) && s.ws && s.ws.send) s.ws.send(JSON.stringify({ tipo: 'mostrei', proposta: p.id, versao: p.versao }));
  }

  const areaDeTransferencia = () => {
    const cb = opc.areaDeTransferencia !== undefined ? opc.areaDeTransferencia : (typeof navigator !== 'undefined' ? navigator.clipboard : null);
    if (!cb || typeof cb.writeText !== 'function') throw new Error('sem área de transferência');
    return cb;
  };
  const emReais = (v) => 'R$ ' + (Math.round(v * 100) / 100).toFixed(2).replace('.', ',');
  /* No fim da conversa, quanto ela custou em reais e a chave Pix, para quem quiser ajudar a pagar. É opcional, não
     bloqueia nada e some com "Agora não". A chave vem do servidor; não está no código. */
  function cartaoPix(custo) {
    const l = log() || e.corpo; if (!l) return;
    const situacao = el('p', { class: 'ia-peq', role: 'status' });
    const copiar = el('button', { type: 'button', class: 'pri', texto: 'Copiar a chave Pix' });
    const nao = el('button', { type: 'button', class: 'sec', texto: 'Agora não' });
    const c = el('div', { class: 'ia-cartao ia-pix' },
      el('h4', { texto: `Esta conversa custou cerca de ${emReais(custo.reais)} em inteligência artificial.` }),
      el('p', { texto: 'O cAirtinhas é gratuito e mantido por um colega, e essa conta sai do bolso dele. Se o assistente te ajudou e você quiser dividir o custo, pode mandar um Pix de qualquer valor. É totalmente opcional.' }),
      el('p', { class: 'ia-peq' }, 'Chave Pix: ', el('code', { texto: custo.pix })),
      el('div', { class: 'row' }, copiar, nao), situacao);
    copiar.addEventListener('click', async () => {
      try {
        await areaDeTransferencia().writeText(custo.pix); situacao.textContent = 'Chave copiada. Abra o app do seu banco e cole em Pix. Obrigado!';
      } catch (_) { situacao.textContent = 'Não consegui copiar sozinho: toque na chave acima, copie pelo menu do aparelho e cole no app do seu banco.'; }
    });
    nao.addEventListener('click', () => c.remove());
    l.append(c); rola();
  }

  /* O aparelho, para o pedido: versão com que a página abriu, aba, sistema, navegador, se está instalado e a tela.
     Nada do ponto nem das férias. */
  function contextoDev() {
    const p = plataforma();
    const nomeSo = { android: 'Android', ios: 'iPhone/iPad', windows: 'Windows', mac: 'Mac', outro: 'outro sistema' };
    const j = opc.janela || (typeof window !== 'undefined' ? window : {});
    const c = { sistema: nomeSo[p.so] || 'outro sistema', navegador: NOME_NAV[p.navegador] || 'navegador', instalado: !!p.instalado };
    c.aba = opc.aba ? String(opc.aba()) : ponte.ativo() ? 'Férias' : (typeof location !== 'undefined' && /usuarios/.test(location.pathname) ? 'Usuários' : 'Ponto');
    if (j.innerWidth && j.innerHeight) c.tela = `${j.innerWidth}x${j.innerHeight}`;
    if (s.versaoPagina) c.versaoAparelho = s.versaoPagina;
    if (typeof navigator !== 'undefined' && navigator.language) c.idioma = navigator.language;
    return c;
  }

  /* O rascunho do pedido: editável; só vai ao GitHub com o toque em Enviar (o servidor confere de novo). */
  function cartaoPedido(m) {
    const l = log(); if (!l) return;
    const c = el('div', { class: 'ia-cartao ia-pedido' });
    const titulo = el('input', { type: 'text', maxlength: '120', id: 'ia-pedido-titulo' }); titulo.value = m.titulo || '';
    const corpo = el('textarea', { id: 'ia-pedido-corpo', rows: '10' }); corpo.value = m.corpo || '';
    const situacao = el('p', { class: 'ia-peq', role: 'status' });
    const enviar = el('button', { type: 'button', class: 'pri', texto: 'Enviar ao GitHub' });
    const copiar = el('button', { type: 'button', class: m.envio ? 'sec' : 'pri', texto: 'Copiar' });
    const descartar = el('button', { type: 'button', class: 'sec', texto: 'Descartar' });
    const fila = el('div', { class: 'row' });
    if (m.envio) fila.append(enviar);
    fila.append(copiar, descartar);
    c.append(el('h4', { texto: 'Pedido para o Claude' }),
      el('label', { for: 'ia-pedido-titulo', texto: 'Título' }), titulo,
      el('label', { for: 'ia-pedido-corpo', texto: 'Pedido (pode editar)' }), corpo,
      el('p', { class: 'ia-peq', texto: TEXTOS_DEV.publico + (m.envio ? '' : ' O envio ao GitHub ainda não foi configurado: use Copiar.') }), fila, situacao);
    enviar.addEventListener('click', async () => {
      enviar.disabled = true; situacao.textContent = 'Enviando…';
      try {
        const r = await post('/api/dev/pedido', { titulo: titulo.value, corpo: corpo.value });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.recado || TEXTOS.erro);
        situacao.textContent = '';
        situacao.append(`Pedido nº ${j.numero} criado no GitHub. `);
        if (/^https:\/\/github\.com\//.test(j.url || '')) situacao.append(el('a', { href: j.url, target: '_blank', rel: 'noopener', texto: 'Abrir' }));
        if (j.venceEm) { const d = Date.parse(j.venceEm); if (d && d - Date.now() < 20 * 86400000) situacao.append(el('br'), 'A chave do GitHub vence em breve: crie uma nova.'); }
        titulo.disabled = true; corpo.disabled = true; descartar.hidden = true;
      } catch (err) { situacao.textContent = (err && err.message) || TEXTOS.erro; enviar.disabled = false; }
    });
    copiar.addEventListener('click', async () => {
      const txt = `${titulo.value}

${corpo.value}`;
      try {
        await areaDeTransferencia().writeText(txt); situacao.textContent = 'Copiado. Cole onde quiser.';
      } catch (_) { corpo.focus(); corpo.select(); situacao.textContent = 'Não consegui copiar sozinho: o texto está selecionado, copie pelo menu do aparelho.'; }
    });
    descartar.addEventListener('click', () => { c.remove(); });
    l.append(c); rola();
  }

  function cartaoCorrecao(m) {
    const l = log(); if (!l) return;
    const c = el('div', { class: 'ia-cartao' });
    c.append(el('h4', { texto: m.suspensa ? 'Leia na tela, não pela voz:' : 'O certo é:' }), el('p', { texto: m.frase }));
    l.append(c); rola();
  }

  function cartaoOpcoes(lista) {
    const l = log(); if (!l) return;
    const c = el('div', { class: 'ia-cartao' });
    c.append(el('h4', { texto: lista.length === 1 ? 'Uma opção' : `${lista.length} opções` }));
    lista.forEach((o, i) => {
      const caixa = el('div', { class: 'ia-cartao', 'data-opcao': o.id });
      caixa.append(el('p', {}, el('b', { texto: `${i + 1}. ${o.diasDeFerias} dias de férias, ${o.diasFora} dias fora${o.diasVendidos ? `, vendendo ${o.diasVendidos}` : ''}` })));
      caixa.append(el('ul', {}, ...o.periodos.map((p) => el('li', { texto: `${br(p.inicio)} a ${br(p.fim)} · ${p.dias} dias${p.principal && o.periodos.length > 1 ? ' · principal' : ''} · ${p.fora} seguidos fora` }))));
      (o.condicoes || []).forEach((cd) => { if (cd.codigo === 'PEDIR_VENDA_ATE') caixa.append(el('p', { class: 'ia-peq', texto: `Para vender dias, registre o pedido até ${br(cd.data)}.` })); });
      const marcar = el('button', { type: 'button', class: 'pri', texto: 'Marcar estas' });
      marcar.addEventListener('click', () => {
        const feito = ponte.marca(o.periodos.map((p) => ({ ini: p.inicio, fim: p.fim })));
        marcar.textContent = feito === false ? 'Não consegui marcar' : 'Marcado na tela de Férias';
        marcar.disabled = true;
      });
      caixa.append(el('div', { class: 'row' }, marcar));
      c.append(caixa);
    });
    c.append(el('p', { class: 'ia-peq', texto: TEXTOS.simulacao }));
    l.append(c); rola();
  }

  function interrompe() {
    if (s.audio) s.audio.corta();
    if (s.ws && s.ws.send) s.ws.send(JSON.stringify({ tipo: 'interrompe' }));
    globoEstado('ouvindo');
  }
  function paraAudio() {
    if (s.audio) { try { s.audio.apito(false); } catch (_) { /* ja fechou */ } const a = s.audio; s.audio = null; setTimeout(() => a.desliga(), 160); }
    e.mic.hidden = true; e.micNivel.style.width = '0%';
  }

  function envia() {
    const t = e.entrada.value.trim();
    if (!t || !s.pronto || s.aguardando || !s.ws || !s.ws.send) return;
    s.ws.send(JSON.stringify({ tipo: 'texto', texto: t }));
    e.entrada.value = '';
  }

  /* sai da voz e abre a conversa por escrito; espera o servidor fechar a de voz (uma conversa por conta) */
  function trocaParaEscrito() {
    const w = s.ws;
    fimDaConversa('pessoa', true);
    let foi = false;
    const vai = () => { if (foi) return; foi = true; if (s.aberto && !s.ws) inicia('texto'); };
    if (w && w.addEventListener && w.readyState !== 3) { w.addEventListener('close', () => setTimeout(vai, 200)); setTimeout(vai, 2000); }
    else vai();
  }

  function fimDaConversa(motivo, daqui) {
    const w = s.ws; s.ws = null; s.pronto = false; s.aguardando = false; paraAudio();
    if (daqui) s.custo = null;                         // a pessoa fechou a conversa: nada de cartão
    if (w && w.close && daqui) { try { w.send(JSON.stringify({ tipo: 'fim' })); w.close(); } catch (_) { /* ja fechou */ } }
    globoEstado('ouvindo');
    if (!s.aberto) return;
    const l = log();
    const txt = TEXTOS.fim[motivo] || TEXTOS.erro;
    if (l && motivo !== 'pessoa') { aviso(txt); }
    e.pe.hidden = true;
    const custo = s.custo; s.custo = null;
    if (custo && !daqui) cartaoPix(custo);
    if (!daqui) { const b = el('button', { type: 'button', class: 'sec', texto: 'Nova conversa' }); b.addEventListener('click', () => { atualizaEstado().then(mostra); }); (l || e.corpo).append(b); }
    else mostra();
  }

  /* ---------------- ciclo de vida ---------------- */
  /* ---------------- "Oi, Cartinhas" ---------------- */
  function querEscutar() {
    const visivel = !doc.hidden;
    return chamadaLigada() && !!(s.estado && s.estado.ligada && s.estado.voz && s.estado.consentimento && s.estado.consentimento.voz)
      && temAudio() && ponte.ativo() && visivel && !s.ws && !s.aguardandoEscuta
      && (s.micToque || s.permMic === 'granted');          // nunca pede o microfone sem um toque da pessoa
  }
  function paraEscuta(tudo) {
    if (!s.escuta) return;
    if (tudo) { s.escuta.desliga(); s.escuta = null; } else s.escuta.pausa();
    e.botao.classList.remove('ia-escutando');
  }
  async function atualizaEscuta() {
    if (!s.estado || !e.botao) return;
    if (!querEscutar()) { paraEscuta(false); return; }
    if (s.escuta && s.escuta.estado !== 'parado' && s.escuta.estado !== 'erro') return;
    if (s.escutaFalhou) return;                          // negou o microfone ou o modelo não carregou: não insiste
    s.escuta = s.escuta || fazEscuta({
      criaAudio: fazAudio,
      aoChamar: () => {
        paraEscuta(false); s.aguardandoEscuta = true;       // até a conversa abrir, a escuta não volta sozinha
        const vai = () => { s.aguardandoEscuta = false; if (!s.ws) inicia('voz'); };
        if (!s.aberto) abrePainel().then(vai, vai); else vai();
      },
    });
    try { await s.escuta.liga(); e.botao.classList.add('ia-escutando'); e.botao.title = TEXTOS.parado + ' (ouvindo "Oi, Cartinhas")'; }
    catch (err) { s.escutaFalhou = true; s.erroEscuta = err || null; paraEscuta(true); if (s.aberto && !s.ws) mostra(); }
  }

  function sincroniza() {
    // o globo fica na aba Férias para todos; para o administrador, em todas as abas (modo Desenvolvimento)
    const vivo = !!(s.estado && s.estado.ligada) && (ponte.ativo() || podeDev() || (!!s.ws && s.area === 'dev'));
    e.raiz.hidden = !vivo;
    atualizaEscuta();
    atualizaTrocaArea();
    doc.body.classList.toggle('ia-ativa', vivo);        // folga no fim da página para o globo não cobrir o conteúdo
    if (!vivo && s.aberto) fechaPainel();
  }

  /* Teclado do celular: em vários navegadores (Chrome no Android, Safari no iPhone e iPad) ele encolhe só a área
     visível (visualViewport) e o elemento fixo continua preso ao fim da altura de layout, atrás do teclado.
     Aqui o assistente sobe o quanto falta e limita a altura do painel ao que está visível. Onde o navegador já
     encolhe a altura de layout junto, a diferença é zero e nada é compensado duas vezes. Com zoom de pinça não
     mexe (o fixo acompanha o layout). Sem visualViewport (navegadores antigos), fica como era. */
  function acompanhaTeclado() {
    const janela = opc.janela || (typeof window !== 'undefined' ? window : null);
    const vv = opc.visualViewport !== undefined ? opc.visualViewport : (janela && janela.visualViewport) || null;
    if (!vv || !janela || typeof vv.addEventListener !== 'function') return () => {};
    let pendente = null;
    const ajusta = () => {
      pendente = null;
      const zoom = (vv.scale || 1) > 1.01;
      const sobe = zoom ? 0 : Math.max(0, Math.round(janela.innerHeight - (vv.offsetTop + vv.height)));
      const teclado = sobe > 80;                        // mais que uma barra de navegador: é o teclado
      e.raiz.style.setProperty('--ia-sobe', sobe + 'px');
      e.raiz.style.setProperty('--ia-alto', Math.round(zoom ? janela.innerHeight : vv.height) + 'px');
      e.raiz.style.setProperty('--ia-globo', (teclado ? 0 : (janela.innerWidth >= 700 && !s.falhaGlobo ? 120 : 64) + 12) + 'px');
      e.raiz.classList.toggle('ia-teclado', teclado);   // com o teclado aberto, o globo sai e o espaço fica para o painel
    };
    const agenda = () => { if (pendente) return; pendente = true; if (janela.requestAnimationFrame) janela.requestAnimationFrame(ajusta); else setTimeout(ajusta, 16); };
    vv.addEventListener('resize', agenda); vv.addEventListener('scroll', agenda); janela.addEventListener('resize', agenda);
    ajusta();
    return () => { vv.removeEventListener('resize', agenda); vv.removeEventListener('scroll', agenda); janela.removeEventListener('resize', agenda); };
  }

  async function iniciaTudo() {
    await atualizaEstado();
    if (!s.estado || !s.estado.ligada) return null;     // desligado: nada aparece
    monta();
    poeArea(areaPadrao());
    if (podeDev()) $f(base + '/versao.json', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (j && j.versao) s.versaoPagina = j.versao; }).catch(() => {});
    const soltaTeclado = acompanhaTeclado();
    preparaGlobo();
    await confereMic();
    sincroniza();
    const t = setInterval(sincroniza, 600);
    return { sincroniza, abre: abrePainel, fecha: fechaPainel, destroi() { clearInterval(t); soltaTeclado(); cancelaTeste(); paraEscuta(true); if (s.globo) s.globo.para(); if (s.ws && s.ws.close) try { s.ws.close(); } catch (_) {} if (s.audio) s.audio.desliga(); e.raiz.remove(); doc.body.classList.remove('ia-ativa'); }, _s: s, _e: e };
  }
  return { inicia: iniciaTudo };
}
