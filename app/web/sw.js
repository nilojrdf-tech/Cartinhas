/* Service worker do cAirtinhas.

   Guarda so a casca do aplicativo (pagina, codigo, leitor de PDF), para abrir rapido e
   funcionar sem sinal. Dado de ponto NUNCA e guardado aqui: toda chamada a /api/ vai
   direto para a rede e, sem rede, falha — e a tela trata disso guardando a edicao na fila
   da conta. Assim nenhum saldo antigo aparece como se fosse o de agora, e nada do ponto de
   uma pessoa fica no cache para a proxima que usar o aparelho. */

const CASCA = 'cartinhas-casca-19';
/* O reconhecedor da chamada "Oi, Cartinhas" (~38 MB) NÃO entra na casca: só é guardado se a pessoa ligar a
   opção, na primeira vez que usar, e depois abre do próprio aparelho (cache primeiro, sem baixar de novo). */
const CASCA_VOSK = 'cartinhas-vosk-1';
const ARQUIVOS = [
  '/', '/index.html', '/app.mjs', '/regras.mjs', '/fila.mjs', '/calculo.mjs', '/backend.mjs', '/novidades.mjs', '/lembrete.mjs', '/ambiente.mjs', '/tema.js', '/logo.svg', '/icone-192.png', '/icone-512.png', '/cairtinhas-logo.svg', '/cairtinhas-icone-192.png', '/cairtinhas-icone-512.png', '/cairtinhas-selo-96.png', '/icone-180.png', '/icone-maskable-512.png',
  '/manifest.webmanifest', '/vendor/pdf.min.mjs', '/vendor/pdf.worker.min.mjs',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CASCA).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CASCA && k !== CASCA_VOSK).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.startsWith('/api/')) return;              // ponto nunca sai do cache
  if (url.pathname.endsWith('/versao.json')) return;         // a conferência de versão sempre vai à rede
  if (e.request.method !== 'GET') return;

  if (url.pathname.startsWith('/vendor/vosk/')) {
    e.respondWith((async () => {
      const c = await caches.open(CASCA_VOSK);
      const guardado = await c.match(e.request);
      if (guardado) return guardado;
      const res = await fetch(e.request);
      if (res && res.ok) c.put(e.request, res.clone());
      return res;
    })());
    return;
  }

  e.respondWith((async () => {
    // rede primeiro, para o aparelho pegar a versao nova assim que houver sinal
    try {
      const res = await fetch(e.request);
      if (res && res.ok) {
        const c = await caches.open(CASCA);
        c.put(e.request, res.clone());
      }
      return res;
    } catch (_) {
      const guardado = await caches.match(e.request);
      if (guardado) return guardado;
      const casca = await caches.match('/index.html');
      if (casca) return casca;
      return new Response('Sem conexão.', { status: 503, headers: { 'content-type': 'text/plain; charset=utf-8' } });
    }
  })());
});

/* ---------- lembrete para bater o ponto ----------

   Todo aviso que chega vira notificação na tela (o iPhone corta a assinatura de quem recebe
   aviso e não mostra nada). O texto não traz dado de ponto: só a hora combinada. */

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let p = {};
    try { p = e.data ? e.data.json() : {}; } catch (_) {}
    if (p.t === 'teste') {
      await self.registration.showNotification('cAirtinhas — teste do aviso', {
        body: 'Assim o lembrete vai chegar. Se ouviu o som e viu este aviso na tela, está tudo certo.',
        icon: '/cairtinhas-icone-192.png', badge: '/cairtinhas-selo-96.png', tag: 'cartinhas-teste', renotify: true, vibrate: [500, 200, 500],
      });
      return;
    }
    const eh = p.t === 'lembrete' && typeof p.id === 'string' && /^[A-Za-z0-9_-]{8,40}$/.test(p.id);
    // a hora e escrita no relogio deste aparelho
    if (eh && Number.isFinite(p.quando)) { try { p.hora = new Date(p.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); } catch (_) {} }
    const atrasado = eh && Number.isFinite(p.vence) && Date.now() > p.vence;
    const op = {
      body: !eh ? 'Abra o cAirtinhas para conferir.'
        : atrasado ? 'Este lembrete chegou atrasado. Confira o seu ponto.'
        : (p.hora ? `Lembrete das ${p.hora}: ` : '') + 'hora de bater o ponto no SRP.' + (p.n > 1 ? ` (${p.n}º aviso)` : ''),
      icon: '/cairtinhas-icone-192.png',
      badge: '/cairtinhas-selo-96.png',
      tag: eh ? 'lembrete-' + p.id : 'cartinhas',
      renotify: true,
      requireInteraction: eh && !atrasado,
      vibrate: [500, 200, 500, 200, 500],
      data: { id: eh ? p.id : null },
    };
    if (eh && !atrasado) op.actions = [{ action: 'adiar', title: 'Adiar 10 min' }, { action: 'feito', title: 'Já bati' }];
    await self.registration.showNotification('cAirtinhas — bater o ponto', op);
  })());
});

self.addEventListener('notificationclick', (e) => {
  const id = e.notification.data && e.notification.data.id;
  e.notification.close();
  e.waitUntil((async () => {
    // "Ja bati" e "Adiar" respondem ao servidor, que para de insistir
    if ((e.action === 'adiar' || e.action === 'feito') && id) {
      try {
        const r = await fetch('/api/lembretes/' + id + '/' + e.action, { method: 'POST', headers: { 'x-cartinhas': '1' }, credentials: 'same-origin' });
        if (r.ok) return;
      } catch (_) {}
    }
    // toque no aviso (ou adiar que não deu certo): abre o cAirtinhas
    const abertas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of abertas) { try { await c.focus(); return; } catch (_) {} }
    await self.clients.openWindow('/');
  })());
});
