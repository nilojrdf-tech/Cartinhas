/* Lembrete para bater o ponto, na tela do celular.

   A pessoa escolhe "daqui a 1 h" (ou um horário) e o servidor avisa na hora, com o Cartinhas
   fechado. O aviso chega como notificação no aparelho; se o aparelho não puder receber
   (sem permissão, iPhone sem instalar), o lembrete é marcado do mesmo jeito e vai por e-mail. */

import { api, DIRETO } from './backend.mjs';

const $ = (id) => document.getElementById(id);
const hm = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

const PODE = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const IPHONE = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const INSTALADO = (typeof matchMedia === 'function' && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

let chave = null, aqui = false, montado = false;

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
      ? 'No iPhone, o aviso só chega com o Cartinhas instalado: no Safari, toque em Compartilhar e em "Adicionar à Tela de Início", e abra pelo ícone novo. Até lá, o lembrete vai por e-mail.'
      : 'Este navegador não recebe avisos. O lembrete vai por e-mail.');
    return false;
  }
  if (Notification.permission === 'denied') {
    diz('Os avisos do Cartinhas estão bloqueados neste aparelho. Libere nas configurações do navegador (Notificações). Até lá, o lembrete vai por e-mail.');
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
  const ul = $('lembLista');
  ul.textContent = '';
  for (const l of d.lembretes) {
    const li = document.createElement('li');
    li.className = 'linha';
    const t = document.createElement('span');
    t.textContent = `Aviso às ${hm(l.quando)}`;
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'leve'; b.textContent = 'Cancelar';
    b.addEventListener('click', async () => {
      const r = await api('DELETE', 'api/lembretes/' + l.id);
      if (r.ok) { pinta(r.dado); diz('Lembrete cancelado.'); } else { diz(r.dado.recado || 'Sem conexão agora.'); atualizaLembrete(); }
    });
    li.append(t, b);
    ul.append(li);
  }
  $('lembResumo').textContent = d.lembretes.length ? ' · aviso às ' + d.lembretes.map((l) => hm(l.quando)).join(', ') : '';
  $('lembSit').textContent = aqui
    ? 'Este aparelho recebe o aviso, mesmo com o Cartinhas fechado.'
    : 'Este aparelho ainda não recebe o aviso: sem isso, o lembrete vai por e-mail.';
  $('lembAtiva').hidden = aqui;
}

async function marca(pedido) {
  diz('');
  if (!aqui) await ativa();                       // pede a permissão no mesmo toque; se não der, segue por e-mail
  const sobra = $('lembAviso').textContent;
  try { pedido.fuso = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (_) {}
  const r = await api('POST', 'api/lembretes', pedido);
  if (!r.ok) { diz(r.dado.recado || 'Sem conexão agora. Tente de novo.'); return; }
  pinta(r.dado);
  const ult = r.dado.lembretes.map((x) => x.quando).filter((q) => pedido.quando ? q === pedido.quando : true).pop();
  diz(`Lembrete marcado para as ${hm(pedido.quando || ult)}.` + (sobra ? ' ' + sobra : ''));
}

function monta() {
  montado = true;
  for (const b of document.querySelectorAll('#lembAtalhos button')) {
    b.addEventListener('click', () => marca({ emMin: Number(b.dataset.min) }));
  }
  $('lembMarca').addEventListener('click', () => {
    const v = $('lembHora').value;
    if (!/^\d\d:\d\d$/.test(v)) { diz('Escolha o horário do aviso.'); return; }
    const q = new Date(); q.setHours(Number(v.slice(0, 2)), Number(v.slice(3)), 0, 0);
    if (q.getTime() <= Date.now()) q.setDate(q.getDate() + 1);      // horário que já passou hoje: é o de amanhã
    marca({ quando: q.getTime() });
  });
  $('lembAtiva').addEventListener('click', async () => { diz(''); if (await ativa()) { diz('Avisos ligados neste aparelho.'); atualizaLembrete(); } });
}

/* Chamado sempre que a tela do ponto aparece. */
export async function atualizaLembrete() {
  const caixa = $('lembrete');
  if (!caixa || DIRETO) return;
  const r = await api('GET', 'api/lembretes');
  if (!r.ok) { caixa.hidden = true; return; }
  if (!montado) monta();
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
}
