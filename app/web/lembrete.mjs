/* Lembrete para bater o ponto, na tela do celular.

   A pessoa escolhe "daqui a 1 h" (ou um horário) e o servidor avisa na hora, com o cAirtinhas
   fechado. O aviso chega como notificação no aparelho; se o aparelho não puder receber
   (sem permissão, iPhone sem instalar), o lembrete é marcado do mesmo jeito e vai por e-mail. */

import { api, DIRETO } from './backend.mjs';

const $ = (id) => document.getElementById(id);
const hm = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const PODE = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const IPHONE = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALADO = (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

let chave = null, aqui = false, montado = false;
let marcados = [], desvio = 0, relogio = null;      // desvio: diferença entre o relógio do servidor e o do aparelho

/* "falta 1 h 23 min", "faltam 12 min 05 s", "faltam 40 s" */
function falta(ms) {
  const s = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), seg = s % 60;
  const dois = (n) => String(n).padStart(2, '0');
  if (h) return `falta${h > 1 || m > 1 ? 'm' : ''} ${h} h ${dois(m)} min`;
  if (m) return `falta${m > 1 ? 'm' : ''} ${m} min ${dois(seg)} s`;
  return `faltam ${seg} s`;
}

/* Atualiza, a cada segundo, quanto falta para cada aviso. */
function contagem() {
  const agora = Date.now() + desvio;
  const txt = (l) => (l.avisando || l.quando <= agora ? 'avisando agora' : falta(l.quando - agora));
  for (const l of marcados) {
    const e = document.querySelector(`#lembLista [data-falta="${l.id}"]`);
    if (e) e.textContent = txt(l);
  }
  const prox = marcados[0];
  $('lembResumo').textContent = prox ? ` · às ${hm(prox.quando)} · ${txt(prox)}` + (marcados.length > 1 ? ` · mais ${marcados.length - 1}` : '') : '';
  // passou da hora: busca a situação no servidor (o aviso saiu, ou está insistindo)
  if (prox && !prox.avisando && prox.quando + 20000 < agora && !contagem.buscando) {
    contagem.buscando = true;
    atualizaLembrete().catch(() => {}).finally(() => { setTimeout(() => { contagem.buscando = false; }, 20000); });
  }
}

function diz(texto) { $('lembAviso').textContent = texto || ''; }

function chaveEmBytes(b64) {
  const s = atob(b64.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function assinatura() {
  if (!PODE) return null;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? await reg.pushManager.getSubscription() : null;
  } catch (_) { return null; }
}

/* Liga os avisos neste aparelho. Precisa ser chamado dentro de um toque da pessoa. Devolve true se ligou. */
async function ativa() {
  if (!PODE) {
    diz(IPHONE && !INSTALADO
      ? 'No iPhone, o aviso só chega com o cAirtinhas instalado: no Safari, toque em Compartilhar e em "Adicionar à Tela de Início", e abra pelo ícone novo. Até lá, o lembrete vai por e-mail.'
      : 'Este navegador não recebe avisos. O lembrete vai por e-mail.');
    return false;
  }
  if (Notification.permission === 'denied') {
    diz('Os avisos do cAirtinhas estão bloqueados neste aparelho. Libere nas configurações do navegador (Notificações). Até lá, o lembrete vai por e-mail.');
    return false;
  }
  try {
    if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') {
      diz('Sem a permissão de avisos, o lembrete vai por e-mail.');
      return false;
    }
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) throw new Error('sem registro');          // sem isso, esperar por "ready" não terminaria nunca
    const sub = (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveEmBytes(chave) }));
    const r = await api('POST', 'api/lembretes/aparelho', sub.toJSON());
    if (!r.ok) throw new Error('recusado');
    aqui = true;
    return true;
  } catch (_) {
    diz('Não consegui ligar os avisos neste aparelho agora. O lembrete vai por e-mail.');
    return false;
  }
}

function pinta(d) {
  chave = d.chave;
  marcados = d.lembretes;
  if (Number.isFinite(d.agora)) desvio = d.agora - Date.now();
  const ul = $('lembLista');
  ul.textContent = '';
  for (const l of d.lembretes) {
    const li = document.createElement('li');
    const t = document.createElement('span');
    t.textContent = `Aviso às ${hm(l.quando)} · `;
    const f = document.createElement('b');
    f.dataset.falta = l.id;
    t.append(f);
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Cancelar'; b.setAttribute('aria-label', `Cancelar o aviso das ${hm(l.quando)}`);
    b.addEventListener('click', async () => {
      const r = await api('DELETE', 'api/lembretes/' + l.id);
      if (r.ok) { pinta(r.dado); diz('Lembrete cancelado.'); } else { diz(r.dado.recado || 'Sem conexão agora.'); atualizaLembrete(); }
    });
    li.append(t, b);
    ul.append(li);
  }
  contagem();
  if (marcados.length && !relogio) relogio = setInterval(contagem, 1000);
  if (!marcados.length && relogio) { clearInterval(relogio); relogio = null; }
  $('lembSit').textContent = aqui
    ? 'Este aparelho recebe o aviso, mesmo com o cAirtinhas fechado.'
    : 'Este aparelho ainda não recebe o aviso: sem isso, o lembrete vai por e-mail.';
  $('lembAtiva').hidden = aqui;
  $('lembTesta').hidden = !aqui;
}

/* "Às HH:MM": o próximo instante com esse horário no relógio do aparelho (hoje, ou amanhã se já passou) */
export function proximaVez(hhmm, agora = Date.now()) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
  if (!m || +m[1] > 23 || +m[2] > 59) return null;
  const d = new Date(agora); d.setHours(+m[1], +m[2], 0, 0);
  if (d.getTime() <= agora + 30 * 1000) d.setDate(d.getDate() + 1);
  return d.getTime();
}
const ehAmanha = (ms, agora = Date.now()) => new Date(ms).toDateString() !== new Date(agora).toDateString();
const quandoTexto = (ms) => (ehAmanha(ms) ? 'amanhã às ' : 'às ') + hm(ms);

async function marca(pedido) {
  diz('');
  const primeira = !aqui;
  if (!aqui) await ativa();                       // pede a permissão no mesmo toque; se não der, segue por e-mail
  if (primeira && aqui) $('lembSom').open = true;  // acabou de ligar os avisos: mostra como deixar o aviso alto
  const sobra = $('lembAviso').textContent;
  try { pedido.fuso = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) {}
  const r = await api('POST', 'api/lembretes', pedido);
  if (!r.ok) { diz(r.dado.recado || 'Sem conexão agora. Tente de novo.'); return; }
  pinta(r.dado);
  const quando = pedido.quando || r.dado.agora + pedido.emMin * 60000;
  const total = Math.round((quando - r.dado.agora) / 60000);
  const h = Math.floor(total / 60), m = total % 60;
  const dur = (h ? h + ' h' : '') + (h && m ? ' ' : '') + (m || !h ? m + ' min' : '');
  diz(pedido.quando
    ? `Lembrete marcado para ${quandoTexto(quando)} (daqui a ${dur}).` + (sobra ? ' ' + sobra : '')
    : `Lembrete marcado: daqui a ${dur}, ${quandoTexto(quando)}.` + (sobra ? ' ' + sobra : ''));
}

function monta() {
  montado = true;
  /* Escolhe 1 h, 6 h, "Daqui a…" (horas e minutos a contar de agora) ou "Às…" (um horário do relógio).
     São duas caixas separadas, para não confundir uma coisa com a outra (já aconteceu nos dois sentidos),
     e o botão largo diz quando o aviso vai tocar. */
  let escolha = 60;
  const minutos = () => {
    if (escolha !== 'daqui') return escolha;
    const h = Number($('lembH').value || 0), m = Number($('lembM').value || 0);
    if (!Number.isInteger(h) || !Number.isInteger(m) || h < 0 || m < 0 || h > 24 || m > 59) return NaN;
    return h * 60 + m;
  };
  const instante = () => {
    if (escolha === 'as') return proximaVez($('lembAs').value);
    const n = minutos();
    return n > 0 && n <= 24 * 60 ? Date.now() + n * 60000 : null;
  };
  const rotulo = () => {
    const q = instante();
    $('lembMarca').textContent = q ? `Marcar · toca ${quandoTexto(q)}` : 'Marcar';
  };
  for (const b of document.querySelectorAll('#lembAtalhos button')) {
    b.addEventListener('click', () => {
      escolha = b.dataset.min === 'daqui' || b.dataset.min === 'as' ? b.dataset.min : Number(b.dataset.min);
      for (const x of document.querySelectorAll('#lembAtalhos button')) x.setAttribute('aria-pressed', x === b ? 'true' : 'false');
      $('lembOutro').hidden = escolha !== 'daqui';
      $('lembHora').hidden = escolha !== 'as';
      if (escolha === 'daqui') $('lembH').focus();
      if (escolha === 'as') $('lembAs').focus();
      diz(''); rotulo();
    });
  }
  $('lembH').addEventListener('input', rotulo);
  $('lembM').addEventListener('input', rotulo);
  $('lembAs').addEventListener('input', rotulo);
  $('lembrete').addEventListener('toggle', rotulo);
  setInterval(rotulo, 15000);                        // o horário do botão acompanha o relógio
  rotulo();
  $('lembMarca').addEventListener('click', () => {
    if (escolha === 'as') {
      const q = proximaVez($('lembAs').value);
      if (!q) { diz('Escolha o horário do aviso.'); return; }
      marca({ quando: q });
      $('lembAs').value = ''; rotulo();
      return;
    }
    const n = minutos();
    if (!n || Number.isNaN(n)) { diz('Digite daqui a quanto tempo quer o aviso: horas, minutos, ou os dois.'); return; }
    if (n > 24 * 60) { diz('O lembrete vale para as próximas 24 horas.'); return; }
    marca({ emMin: n });
    $('lembH').value = ''; $('lembM').value = ''; rotulo();
  });
  $('lembAtiva').addEventListener('click', async () => {
    diz('');
    if (await ativa()) {
      diz('Avisos ligados neste aparelho. Agora deixe o aviso alto: siga os passos abaixo e toque em "Testar o aviso agora".');
      $('lembSom').open = true;                       // o passo a passo do som, logo depois de ativar
      atualizaLembrete();
    }
  });
  $('lembTesta').addEventListener('click', async () => {
    diz('Enviando o aviso de teste…');
    const r = await api('POST', 'api/lembretes/teste');
    if (!r.ok) { diz(r.dado.recado || 'Sem conexão agora. Tente de novo.'); return; }
    diz(r.dado.enviados ? 'Aviso de teste enviado: ele chega em alguns segundos. Se não ouvir o som, siga os passos abaixo.' : 'Este aparelho deixou de receber avisos. Toque em "Ativar avisos neste aparelho".');
    if (!r.dado.enviados) atualizaLembrete();
  });
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && montado && !$('lembrete').hidden) atualizaLembrete().catch(() => {});
});

/* Chamado sempre que a tela do ponto aparece, e quando a pessoa volta ao cAirtinhas. */
export async function atualizaLembrete() {
  const caixa = $('lembrete');
  if (!caixa || DIRETO) return;
  const r = await api('GET', 'api/lembretes');
  if (!r.ok) { caixa.hidden = true; document.body.style.paddingBottom = ''; return; }
  if (!montado) monta();
  // abriu o cAirtinhas com um aviso tocando: ele para de insistir
  for (const l of r.dado.lembretes.filter((x) => x.avisando)) {
    const f = await api('POST', 'api/lembretes/' + l.id + '/feito');
    if (f.ok) r.dado = f.dado;
  }
  const sub = await assinatura();
  aqui = false;
  if (sub && PODE && Notification.permission === 'granted') {
    // confirma no servidor: a assinatura pode ter sido trocada pelo navegador, ou ser de outra conta
    const g = await api('POST', 'api/lembretes/aparelho', sub.toJSON());
    aqui = g.ok;
    if (g.ok) r.dado = g.dado;
  }
  pinta(r.dado);
  caixa.hidden = false;
  document.body.style.paddingBottom = '72px';      // a barra fica colada no fundo: o fim da página não pode ficar atrás dela
}
