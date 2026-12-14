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
const br = (iso) => `${iso.slice(8)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const CSS = `
#cartinhas-ia{position:fixed;right:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:60;display:flex;flex-direction:column;align-items:flex-end;gap:8px;font:14px/1.4 system-ui,sans-serif}
#cartinhas-ia[hidden]{display:none}
#cartinhas-ia .ia-globo{background:none;border:0;padding:0;cursor:pointer;border-radius:50%;line-height:0}
#cartinhas-ia .ia-globo:focus-visible{outline:3px solid #ffcc00;outline-offset:2px}
#cartinhas-ia .ia-globo canvas{display:block}
#cartinhas-ia .ia-circ{border-radius:50%;background:radial-gradient(circle at 35% 35%,#6fb4ff,#0b3a73)}
#cartinhas-ia .ia-painel{width:min(380px,calc(100vw - 24px));max-height:min(520px,70vh);display:flex;flex-direction:column;background:var(--card,#fff);color:var(--ink,#1a1a1a);border:1px solid var(--line,#ccd);border-radius:14px;box-shadow:0 8px 28px rgba(0,0,0,.25);overflow:hidden}
#cartinhas-ia .ia-painel[hidden]{display:none}
#cartinhas-ia .ia-topo{display:flex;align-items:center;gap:8px;padding:8px 12px;border-bottom:1px solid var(--line,#ccd);font-weight:700}
#cartinhas-ia .ia-topo span{flex:1}
#cartinhas-ia .ia-topo button,#cartinhas-ia .ia-link{background:none;border:0;color:inherit;cursor:pointer;font:inherit;padding:2px 6px}
#cartinhas-ia .ia-link{text-decoration:underline;font-weight:400;font-size:12px}
#cartinhas-ia .ia-corpo{padding:10px 12px;overflow:auto;flex:1}
#cartinhas-ia .ia-log p{margin:6px 0;padding:6px 10px;border-radius:10px;max-width:92%}
#cartinhas-ia .ia-log .voce{background:#e6f0ff;color:#0b2a55;margin-left:auto}
#cartinhas-ia .ia-log .asst{background:var(--bg,#f1f1f4)}
#cartinhas-ia .ia-aviso{color:#8a4b00;font-size:13px}
#cartinhas-ia .ia-cartao{border:1px solid var(--line,#ccd);border-radius:10px;padding:8px 10px;margin:8px 0}
#cartinhas-ia .ia-cartao h4{margin:0 0 4px;font-size:14px}
#cartinhas-ia .ia-cartao ul{margin:4px 0;padding-left:18px}
#cartinhas-ia .ia-cartao .row{display:flex;gap:8px;margin-top:6px;flex-wrap:wrap}
#cartinhas-ia .ia-pe{display:flex;gap:6px;padding:8px 12px;border-top:1px solid var(--line,#ccd)}
#cartinhas-ia .ia-pe textarea{flex:1;resize:none;font:inherit;padding:6px 8px;border-radius:8px;border:1px solid var(--line,#ccd);background:var(--bg,#fff);color:inherit;min-height:38px}
#cartinhas-ia .ia-peq{font-size:12px;opacity:.8;margin:6px 0 0}
#cartinhas-ia .ia-erro-mic ol{padding-left:18px;margin:6px 0 0}
#cartinhas-ia .ia-erro-mic li{margin:3px 0}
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
  const pedeMicrofone = opc.pedeMicrofone || (() => {
    const md = typeof navigator !== 'undefined' && navigator.mediaDevices;
    if (!md || typeof md.getUserMedia !== 'function') return Promise.resolve();      // sem a API: quem abrir o áudio decide
    return md.getUserMedia({ audio: true }).then((st) => { for (const t of st.getTracks()) t.stop(); });
  });
  const erroNegado = () => { const x = new Error('Permission denied'); x.name = 'NotAllowedError'; return x; };
  /* Chamado DIRETO no evento de toque: o pedido sai antes de qualquer await. Com a licença já negada no navegador,
     nem pede (o Chrome não mostraria a pergunta): devolve o erro para a tela ir direto ao passo a passo. */
  function liberaMicNoToque() {
    if (s.permMic === 'denied') return Promise.reject(erroNegado());
    let p; try { p = pedeMicrofone(); } catch (err) { p = Promise.reject(err); }
    return Promise.resolve(p).then(() => { s.micToque = true; s.escutaFalhou = false; s.erroEscuta = null; });
  }
  const e = {};            // elementos
  const s = { estado: null, ws: null, pronto: false, aguardando: false, proposta: null, globo: null, diametro: 64, texturas: null, aberto: false, falhaGlobo: false, modo: 'texto', audio: null,
    micToque: false, permMic: 'desconhecido', erroEscuta: null };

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
  function blocoErroMic(err, daEscuta) {
    const nome = (err && err.name) || 'Erro';
    const site = (typeof location !== 'undefined' && location.hostname) || 'este site';
    let msg, passos = null;
    if (nome === 'NotAllowedError' || nome === 'SecurityError') {
      msg = 'O navegador não deixou usar o microfone. Para liberar:';
      passos = ehCelular() ? [
        'Nas Configurações do Android: Apps → Chrome → Permissões → Microfone → "Permitir somente durante o uso do app".',
        `No Chrome: ⋮ → Configurações → Configurações do site → Microfone. Deixe a chave ligada e, se ${site} estiver em "Bloqueado", toque nele e escolha Permitir.`,
        `Se o Chrome não pergunta mais nada: ⋮ → Configurações → Configurações do site → Todos os sites → ${site} → "Limpar e redefinir". Depois entre de novo na sua conta (seus dados ficam guardados no servidor) e toque em "Conversar por voz": o Chrome volta a perguntar.`,
      ] : [
        'Clique no ícone à esquerda do endereço → Microfone → Permitir, e recarregue a página.',
        'No Windows: Configurações → Privacidade e segurança → Microfone: deixe ligado o acesso ao microfone e o dos aplicativos da área de trabalho.',
      ];
    } else if (nome === 'NotFoundError' || nome === 'OverconstrainedError') msg = 'Não achei microfone neste aparelho. Converse por escrito.';
    else if (nome === 'NotReadableError' || nome === 'AbortError') msg = 'O microfone está ocupado por outro aplicativo (ligação, gravador). Feche o outro e tente de novo.';
    else if (daEscuta) msg = 'Não consegui preparar o "Oi, Cartinhas" (o reconhecimento é baixado na primeira vez). Confira a internet e desmarque e marque a opção de novo. A conversa por voz e por escrito continua funcionando.';
    else msg = 'Não consegui abrir o microfone. Converse por escrito.';
    const caixa = el('div', { class: 'ia-erro-mic' }, el('p', { class: 'ia-aviso', texto: msg }));
    if (passos) caixa.append(el('ol', { class: 'ia-peq' }, ...passos.map((t) => el('li', { texto: t }))), el('p', { class: 'ia-peq', texto: 'Ou converse por escrito.' }));
    caixa.append(el('p', { class: 'ia-peq ia-tecnico', texto: 'Detalhe técnico: ' + nome + (err && err.message ? ' — ' + err.message : '') }));
    return caixa;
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
    e.topo = el('div', { class: 'ia-topo' }, el('span', { texto: 'Assistente de férias' }), e.desligar, e.fechar);
    e.corpo = el('div', { class: 'ia-corpo' });
    e.entrada = el('textarea', { rows: '1', maxlength: '4000', 'aria-label': 'Escreva para o assistente', placeholder: 'Escreva aqui…' });
    e.enviar = el('button', { type: 'button', class: 'pri', texto: 'Enviar' });
    e.pe = el('div', { class: 'ia-pe', hidden: '' }, e.entrada, e.enviar);
    e.micNivel = el('b');
    e.micFone = el('input', { type: 'checkbox', id: 'ia-fone' });
    e.micParar = el('button', { type: 'button', class: 'sec', texto: 'Interromper' });
    e.mic = el('div', { class: 'ia-mic', role: 'status', hidden: '' }, el('i', { 'aria-hidden': 'true' }), el('span', { texto: 'Microfone ligado' }), el('span', { class: 'barra', 'aria-hidden': 'true' }, e.micNivel), el('label', {}, e.micFone, ' fone'), e.micParar);
    e.painel.append(e.topo, e.corpo, e.mic, e.pe);
    e.micFone.addEventListener('change', () => { if (s.audio) s.audio.setFone(e.micFone.checked); });
    e.micParar.addEventListener('click', interrompe);
    e.botao = el('button', { type: 'button', class: 'ia-globo', 'aria-label': TEXTOS.parado, title: TEXTOS.parado, 'aria-expanded': 'false' });
    e.canvas = el('canvas', { 'aria-hidden': 'true' });
    e.botao.append(e.canvas);
    e.raiz.append(e.painel, e.botao);
    doc.body.append(e.raiz);

    e.botao.addEventListener('click', alterna);
    e.fechar.addEventListener('click', () => fechaPainel());
    e.desligar.addEventListener('click', desliga);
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
  function alterna() { s.aberto ? fechaPainel() : abrePainel(); }
  async function abrePainel() {
    s.aberto = true; e.painel.hidden = false; e.botao.setAttribute('aria-expanded', 'true');
    await atualizaEstado();
    mostra();
  }
  function fechaPainel() {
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
    e.corpo.append(
      el('p', { texto: TEXTOS.parado }),
      el('p', { class: 'ia-peq', texto: 'O assistente só ajuda com a programação de férias e não grava nada: quem marca é você.' }),
    );
    const b = el('button', { type: 'button', class: 'pri', texto: 'Conversar por escrito' });
    b.addEventListener('click', () => inicia('texto'));
    e.corpo.append(b);
    if (s.estado.voz && temAudio()) {
      const v = el('button', { type: 'button', class: 'sec', style: 'margin-left:8px', texto: s.estado.consentimento.voz ? 'Conversar por voz' : 'Ativar a voz' });
      v.addEventListener('click', () => {
        if (!s.estado.consentimento.voz) { e.corpo.textContent = ''; mostraConsentimentoVoz(); return; }
        liberaMicNoToque().then(() => inicia('voz'), (err) => { e.corpo.textContent = ''; e.corpo.append(blocoErroMic(err)); mostraDepois(); });
      });
      e.corpo.append(v);
    }
    if (s.estado.voz && temAudio() && s.estado.consentimento.voz) {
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
      if (chamadaLigada() && s.escutaFalhou && s.erroEscuta) e.corpo.append(blocoErroMic(s.erroEscuta, true));
      else if (chamadaLigada() && !s.micToque && s.permMic !== 'granted') {
        // a opção está ligada, mas o microfone ainda não foi liberado: espera o toque, não pede sozinho
        const at = el('button', { type: 'button', class: 'sec', id: 'ia-ativa-escuta', texto: 'Ativar a escuta' });
        at.addEventListener('click', () => { liberaMicNoToque().then(depoisDoToque, falhouNoToque); });
        e.corpo.append(el('p', { class: 'ia-peq' }, 'Para ouvir o "Oi, Cartinhas", o navegador precisa liberar o microfone. ', at));
      }
    }
    b.focus({ preventScroll: true });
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
        s.audio = null; s.ws = null; e.corpo.textContent = '';
        e.corpo.append(blocoErroMic(err));
        return mostraDepois();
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
    w.addEventListener('open', () => w.send(JSON.stringify({ tipo: 'inicio', modo })));
    w.addEventListener('message', (ev) => {
      if (typeof ev.data !== 'string') { if (s.audio) s.audio.toca(ev.data); return; }     // voz do assistente
      let m; try { m = JSON.parse(ev.data); } catch (_) { return; } trata(m);
    });
    w.addEventListener('close', () => { if (s.ws === w) fimDaConversa('google_fechou', false); });
    w.addEventListener('error', () => { /* o close vem em seguida */ });
  }
  function mostraDepois() {
    // microfone negado no navegador: o toque não traria a pergunta de volta; fica só o passo a passo
    if (s.permMic === 'denied' && e.corpo.querySelector('.ia-erro-mic')) {
      const t = el('button', { type: 'button', class: 'sec', texto: 'Voltar' });
      t.addEventListener('click', () => { mostra(); });
      e.corpo.append(t);
      return;
    }
    const b = el('button', { type: 'button', class: 'sec', texto: 'Tentar de novo' });
    b.addEventListener('click', () => { mostra(); });
    e.corpo.append(b);
  }

  function trata(m) {
    switch (m.tipo) {
      case 'pronto': {
        s.pronto = true; e.corpo.textContent = ''; mostraConversa();
        if (s.audio) s.audio.apito(true);
        fala('asst', s.modo === 'voz' ? 'Pode falar. Por exemplo: "quero férias em julho, sem vender dias".' : 'Oi! Diga o que você quer, por exemplo: "quero férias em julho, sem vender dias".');
        e.entrada.focus({ preventScroll: true }); break;
      }
      case 'estado': globoEstado(m.estado === 'pensando' ? 'pensando' : m.estado === 'falando' ? 'falando' : 'ouvindo'); s.aguardando = m.estado === 'pensando'; e.enviar.disabled = !s.pronto || s.aguardando; break;
      case 'legenda': fala(m.quem === 'voce' ? 'voce' : 'asst', m.texto); break;
      case 'entendi': cartaoEntendi(m.proposta); break;
      case 'opcoes': cartaoOpcoes(m.lista); break;
      case 'aviso': aviso(m.frase || TEXTOS.erro); break;
      case 'interrompido': if (s.audio) s.audio.corta(); break;
      case 'correcao': cartaoCorrecao(m); break;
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

  function fimDaConversa(motivo, daqui) {
    const w = s.ws; s.ws = null; s.pronto = false; s.aguardando = false; paraAudio();
    if (w && w.close && daqui) { try { w.send(JSON.stringify({ tipo: 'fim' })); w.close(); } catch (_) { /* ja fechou */ } }
    globoEstado('ouvindo');
    if (!s.aberto) return;
    const l = log();
    const txt = TEXTOS.fim[motivo] || TEXTOS.erro;
    if (l && motivo !== 'pessoa') { aviso(txt); }
    e.pe.hidden = true;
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
    const vivo = !!(s.estado && s.estado.ligada) && ponte.ativo();
    e.raiz.hidden = !vivo;
    atualizaEscuta();
    doc.body.classList.toggle('ia-ativa', vivo);        // folga no fim da página para o globo não cobrir o conteúdo
    if (!vivo && s.aberto) fechaPainel();
  }

  async function iniciaTudo() {
    await atualizaEstado();
    if (!s.estado || !s.estado.ligada) return null;     // desligado: nada aparece
    monta();
    preparaGlobo();
    await confereMic();
    sincroniza();
    const t = setInterval(sincroniza, 600);
    return { sincroniza, abre: abrePainel, fecha: fechaPainel, destroi() { clearInterval(t); paraEscuta(true); if (s.globo) s.globo.para(); if (s.ws && s.ws.close) try { s.ws.close(); } catch (_) {} if (s.audio) s.audio.desliga(); e.raiz.remove(); doc.body.classList.remove('ia-ativa'); }, _s: s, _e: e };
  }
  return { inicia: iniciaTudo };
}
