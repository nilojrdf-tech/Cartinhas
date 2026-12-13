'use strict';
/* Envio de notificacao ao aparelho (Web Push), so com o que o Node ja traz.

   Nao ha algoritmo de criptografia escrito aqui: so a montagem dos protocolos
   - RFC 8292 (VAPID): quem envia se identifica com um JWT assinado em ES256;
   - RFC 8291 + RFC 8188 (aes128gcm): o texto vai cifrado para a chave do aparelho.
   A chave VAPID e do servidor e dura para sempre; a chave da cifra e nova a cada envio.

   O endereco de envio vem do navegador de quem usa. Para o servidor nao ser levado a
   chamar um endereco qualquer, so se aceita HTTPS nos servicos de notificacao conhecidos. */

const crypto = require('node:crypto');

const b64 = (buf) => Buffer.from(buf).toString('base64url');
const de64 = (s) => Buffer.from(String(s), 'base64url');

const SERVICOS = [
  /^fcm\.googleapis\.com$/,                    // Chrome e Edge no Android e no computador
  /^android\.googleapis\.com$/,
  /(^|\.)push\.apple\.com$/,                   // Safari e iPhone
  /(^|\.)notify\.windows\.com$/,               // Edge no Windows
  /(^|\.)push\.services\.mozilla\.com$/,       // Firefox
];

function enderecoValido(endpoint) {
  let u;
  try { u = new URL(String(endpoint)); } catch (_) { return false; }
  if (u.protocol !== 'https:' || u.username || u.password || (u.port && u.port !== '443')) return false;
  if (String(endpoint).length > 2000) return false;
  return SERVICOS.some((re) => re.test(u.hostname));
}

/* A assinatura que o navegador entrega: endereco, chave publica (65 bytes) e segredo (16 bytes). */
function assinaturaValida(a) {
  if (!a || !enderecoValido(a.endpoint) || !a.keys) return false;
  let p, s;
  try { p = de64(a.keys.p256dh); s = de64(a.keys.auth); } catch (_) { return false; }
  if (p.length !== 65 || p[0] !== 4 || s.length !== 16) return false;
  try { const e = crypto.createECDH('prime256v1'); e.generateKeys(); e.computeSecret(p); } catch (_) { return false; }   // ponto fora da curva
  return true;
}

function geraChaves() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const j = publicKey.export({ format: 'jwk' });
  return {
    publica: b64(Buffer.concat([Buffer.from([4]), de64(j.x), de64(j.y)])),
    privadaPem: privateKey.export({ type: 'pkcs8', format: 'pem' }),
  };
}

function cabecalhoVapid(endpoint, chaves, contato, agora = Date.now()) {
  const cab = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const corpo = b64(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(agora / 1000) + 3600, sub: contato }));
  const ass = crypto.sign('sha256', Buffer.from(`${cab}.${corpo}`), { key: chaves.privadaPem, dsaEncoding: 'ieee-p1363' });
  return `vapid t=${cab}.${corpo}.${b64(ass)}, k=${chaves.publica}`;
}

function cifra(texto, p256dh, auth) {
  const doAparelho = de64(p256dh);
  const segredo = de64(auth);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const minha = ecdh.getPublicKey();
  const comum = ecdh.computeSecret(doAparelho);
  const sal = crypto.randomBytes(16);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', comum, segredo,
    Buffer.concat([Buffer.from('WebPush: info\0'), doAparelho, minha]), 32));
  const chave = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: nonce\0'), 12));
  const c = crypto.createCipheriv('aes-128-gcm', chave, nonce);
  const cifrado = Buffer.concat([c.update(Buffer.concat([Buffer.from(texto, 'utf8'), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const tam = Buffer.alloc(4); tam.writeUInt32BE(4096, 0);
  return Buffer.concat([sal, tam, Buffer.from([minha.length]), minha, cifrado]);
}

/* Devolve { ok, status }. Nunca lanca: falha de rede vem como status 0. */
async function envia(assinatura, dado, chaves, op = {}) {
  if (!assinaturaValida(assinatura)) return { ok: false, status: 400 };
  const texto = JSON.stringify(dado);
  if (Buffer.byteLength(texto) > 3000) return { ok: false, status: 413 };
  const corpo = cifra(texto, assinatura.keys.p256dh, assinatura.keys.auth);
  try {
    const res = await fetch(assinatura.endpoint, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(op.espera || 10000),
      headers: {
        'content-type': 'application/octet-stream',
        'content-encoding': 'aes128gcm',
        ttl: String(Math.max(0, Math.floor(op.ttl == null ? 900 : op.ttl))),
        urgency: 'high',
        ...(op.topico && /^[A-Za-z0-9_-]{1,32}$/.test(op.topico) ? { topic: op.topico } : {}),   // o aviso novo toma o lugar do antigo na fila
        authorization: cabecalhoVapid(assinatura.endpoint, chaves, op.contato || 'mailto:cartinhas@localhost'),
      },
      body: corpo,
    });
    return { ok: res.ok, status: res.status };
  } catch (_) { return { ok: false, status: 0 }; }
}

module.exports = { envia, cifra, cabecalhoVapid, geraChaves, assinaturaValida, enderecoValido };
