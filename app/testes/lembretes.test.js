'use strict';
/* Testes do lembrete para bater o ponto.

   Prova tres coisas: (1) a notificacao sai cifrada do jeito que o aparelho sabe abrir
   (o teste faz o papel do aparelho e decifra, seguindo a RFC 8291); (2) o agendador avisa
   na hora, tenta de novo, limpa assinatura vencida, cai para o e-mail e nao avisa fora de
   hora; (3) pelas rotas, uma conta nao enxerga nem mexe no lembrete de outra.

   Rodar:  node testes/lembretes.test.js
*/

const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const banco = require('../lib/banco');
const contas = require('../lib/contas');
const lembretes = require('../lib/lembretes');
const empurra = require('../lib/empurra');
const { cria } = require('../servidor');

const R = [];
const CASOS = [];
function caso(nome, fn) { CASOS.push({ id: CASOS.length + 1, nome, fn }); }
const MIN = 60 * 1000;

/* Um "aparelho" de mentira: o par de chaves e o segredo que o navegador criaria. */
function aparelho(n = 1) {
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = crypto.randomBytes(16);
  return {
    ecdh, auth,
    assinatura: {
      endpoint: 'https://fcm.googleapis.com/fcm/send/teste-' + n + '-' + crypto.randomBytes(6).toString('hex'),
      keys: { p256dh: ecdh.getPublicKey().toString('base64url'), auth: auth.toString('base64url') },
    },
  };
}

/* O lado do aparelho da RFC 8291: abre o que o servidor cifrou. */
function decifra(corpo, ap) {
  const sal = corpo.subarray(0, 16);
  const rs = corpo.readUInt32BE(16);
  const n = corpo[20];
  const doServidor = corpo.subarray(21, 21 + n);
  const resto = corpo.subarray(21 + n);
  const comum = ap.ecdh.computeSecret(doServidor);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', comum, ap.auth,
    Buffer.concat([Buffer.from('WebPush: info\0'), ap.ecdh.getPublicKey(), doServidor]), 32));
  const chave = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, sal, Buffer.from('Content-Encoding: nonce\0'), 12));
  const d = crypto.createDecipheriv('aes-128-gcm', chave, nonce);
  d.setAuthTag(resto.subarray(resto.length - 16));
  const claro = Buffer.concat([d.update(resto.subarray(0, resto.length - 16)), d.final()]);
  return { rs, n, texto: claro.subarray(0, claro.length - 1).toString('utf8'), fim: claro[claro.length - 1] };
}

function bancoNovo() {
  const db = banco.abre(':memory:');
  lembretes.prepara(db);
  const a = contas.criaAdmin(db, '12345678', 'admin@exemplo.test');
  db.prepare('UPDATE contas SET ativa = 1 WHERE id = ?').run(a.id);
  db.prepare('INSERT INTO contas (matricula, email, admin, ativa, criada_em) VALUES (?,?,0,1,?)').run('00000123', 'marcos@exemplo.test', Date.now());
  const conta = (m) => db.prepare('SELECT id, matricula, email FROM contas WHERE matricula = ?').get(m);
  return { db, a: conta('12345678'), b: conta('00000123') };
}

/* Meios de aviso de mentira: anotam o que foi pedido e respondem o que o teste mandar. */
function meiosFalsos(resposta) {
  const m = { empurrados: [], emails: [] };
  m.empurra = async (ass, dado, ch, op) => { m.empurrados.push({ ass, dado, op }); return typeof resposta === 'function' ? resposta(ass) : resposta; };
  m.email = async (conta, quando, fuso) => { m.emails.push({ para: conta.email, quando, hora: lembretes.hora(quando, fuso) }); };
  return m;
}
const estado = (db) => db.prepare('SELECT estado, tentativas FROM lembretes ORDER BY id').all();

/* ---------- 1. a cifra ---------- */

caso('O aviso sai cifrado e o aparelho consegue abrir (RFC 8291, aes128gcm)', () => {
  const ap = aparelho();
  const msg = JSON.stringify({ t: 'lembrete', id: 'abcdefgh1234', hora: '14:05', acento: 'São' });
  const corpo = empurra.cifra(msg, ap.assinatura.keys.p256dh, ap.assinatura.keys.auth);
  const d = decifra(corpo, ap);
  const outro = empurra.cifra(msg, ap.assinatura.keys.p256dh, ap.assinatura.keys.auth);
  return {
    ok: d.texto === msg && d.fim === 2 && d.rs === 4096 && d.n === 65 && !corpo.equals(outro) && !corpo.includes(Buffer.from('lembrete')),
    obs: `abriu igual · marca de fim ${d.fim} · registro ${d.rs} · chave de ${d.n} bytes · dois envios iguais saem diferentes`,
  };
});

caso('Outro aparelho não consegue abrir o aviso', () => {
  const ap = aparelho(), intruso = aparelho();
  const corpo = empurra.cifra('{"t":"lembrete"}', ap.assinatura.keys.p256dh, ap.assinatura.keys.auth);
  let abriu = true;
  try { decifra(corpo, intruso); } catch (_) { abriu = false; }
  return { ok: !abriu, obs: 'com a chave de outro aparelho a abertura falha' };
});

caso('A identificação do servidor (VAPID) é um JWT ES256 que confere com a chave pública', () => {
  const ch = empurra.geraChaves();
  const cab = empurra.cabecalhoVapid('https://fcm.googleapis.com/fcm/send/x', ch, 'mailto:a@exemplo.test');
  const m = /^vapid t=([\w-]+)\.([\w-]+)\.([\w-]+), k=([\w-]+)$/.exec(cab);
  if (!m) return { ok: false, obs: 'formato inesperado: ' + cab.slice(0, 40) };
  const corpo = JSON.parse(Buffer.from(m[2], 'base64url'));
  const pub = Buffer.from(m[4], 'base64url');
  const chave = crypto.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
  const confere = crypto.verify('sha256', Buffer.from(`${m[1]}.${m[2]}`), { key: chave, dsaEncoding: 'ieee-p1363' }, Buffer.from(m[3], 'base64url'));
  const prazo = corpo.exp - Date.now() / 1000;
  return {
    ok: confere && corpo.aud === 'https://fcm.googleapis.com' && corpo.sub === 'mailto:a@exemplo.test' && prazo > 0 && prazo <= 24 * 3600 && pub.length === 65,
    obs: `assinatura confere · destino ${corpo.aud} · vale ${Math.round(prazo / 60)} min`,
  };
});

caso('Endereço de aviso fora dos serviços conhecidos é recusado (o servidor não chama endereço qualquer)', () => {
  const ap = aparelho();
  const ruins = ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://127.0.0.1/x', 'https://exemplo.test/x',
    'https://fcm.googleapis.com.exemplo.test/x', 'https://fcm.googleapis.com:8443/x', 'https://u:s@fcm.googleapis.com/x', 'nada'];
  const passou = ruins.filter((e) => empurra.assinaturaValida({ ...ap.assinatura, endpoint: e }));
  const bons = ['https://fcm.googleapis.com/fcm/send/a', 'https://web.push.apple.com/a', 'https://wns2-by3p.notify.windows.com/w/?token=a', 'https://updates.push.services.mozilla.com/wpush/v2/a']
    .filter((e) => !empurra.assinaturaValida({ ...ap.assinatura, endpoint: e }));
  const chaveRuim = empurra.assinaturaValida({ ...ap.assinatura, keys: { p256dh: Buffer.alloc(65, 4).toString('base64url'), auth: ap.assinatura.keys.auth } });
  return { ok: !passou.length && !bons.length && !chaveRuim, obs: `${ruins.length} endereços ruins recusados · 4 serviços aceitos · chave fora da curva recusada` };
});

/* ---------- 2. o agendador ---------- */

caso('Lembrete vencido é avisado no aparelho e sai da fila; o que ainda não venceu fica', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 60 }, t0);
  lembretes.cria(db, a, { emMin: 360 }, t0);
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 30 * MIN);
  const antes = m.empurrados.length;
  await lembretes.passada(db, m, t0 + 60 * MIN + 1000);
  const e = estado(db);
  const d = m.empurrados[0] && m.empurrados[0].dado;
  return {
    ok: antes === 0 && m.empurrados.length === 1 && e[0].estado === 'pendente' && db.prepare('SELECT avisos FROM lembretes ORDER BY id').get().avisos === 1 && e[1].estado === 'pendente' &&
        d.t === 'lembrete' && /^\d\d:\d\d$/.test(d.hora) && !m.emails.length && lembretes.lista(db, a).length === 2,
    obs: `antes da hora: nada · na hora: 1 aviso (${d && d.hora}) · o de 6 h continua marcado`,
  };
});

caso('Assinatura que o serviço diz que não existe mais (410) é apagada, e o aviso vai por e-mail', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  const m = meiosFalsos({ ok: false, status: 410 });
  await lembretes.passada(db, m, t0 + 6 * MIN);
  const n = db.prepare('SELECT COUNT(*) AS n FROM aparelhos').get().n;
  return { ok: n === 0 && m.emails.length === 1 && m.emails[0].para === 'admin@exemplo.test' && estado(db)[0].estado === 'por_email',
    obs: `aparelhos guardados: ${n} · e-mails: ${m.emails.length} para ${m.emails[0] && m.emails[0].para}` };
});

caso('Serviço fora do ar: tenta três vezes e só então manda o e-mail', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  const m = meiosFalsos({ ok: false, status: 503 });
  const passos = [];
  for (let i = 0; i < 4; i++) { await lembretes.passada(db, m, t0 + 5 * MIN + (i + 1) * 15000); passos.push(estado(db)[0].estado + '/' + m.emails.length); }
  const n = db.prepare('SELECT COUNT(*) AS n FROM aparelhos').get().n;
  return { ok: passos.join(' ') === 'pendente/0 pendente/0 por_email/1 por_email/1' && m.empurrados.length === 3 && n === 1,
    obs: passos.join(' → ') + ` · ${m.empurrados.length} tentativas · a assinatura fica guardada` };
});

caso('Sem aparelho com aviso ligado, o lembrete vai direto por e-mail', async () => {
  const { db, b } = bancoNovo();
  const t0 = Date.now();
  lembretes.cria(db, b, { emMin: 1 }, t0);
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 2 * MIN);
  return { ok: m.empurrados.length === 0 && m.emails.length === 1 && m.emails[0].para === 'marcos@exemplo.test' && estado(db)[0].estado === 'por_email',
    obs: `e-mail para ${m.emails[0] && m.emails[0].para}` };
});

caso('Servidor parado por mais de 15 minutos: o lembrete não é avisado fora de hora', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  lembretes.cria(db, a, { emMin: 30 }, t0);
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 40 * MIN);
  const e = estado(db).map((x) => x.estado).join(',');
  return { ok: e === 'expirado,pendente' && m.empurrados.length === 1 && !m.emails.length, obs: `35 min de atraso: expirado · 10 min de atraso: avisado (${e})` };
});

caso('Servidor reiniciado no meio de um envio: o lembrete volta para a fila', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  db.prepare("UPDATE lembretes SET estado = 'enviando'").run();
  lembretes.prepara(db);
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 6 * MIN);
  return { ok: db.prepare('SELECT avisos FROM lembretes').get().avisos === 1 && m.empurrados.length === 1, obs: 'depois de religar, o aviso sai' };
});

caso('Cancelado não avisa; adiado avisa de novo 10 minutos depois', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  const c1 = lembretes.cria(db, a, { emMin: 5 }, t0).lembretes[0].id;
  lembretes.cancela(db, a, c1);
  const c2 = lembretes.cria(db, a, { emMin: 10 }, t0).lembretes[0].id;
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 11 * MIN);
  lembretes.adia(db, a, c2, 10, t0 + 11 * MIN);
  await lembretes.passada(db, m, t0 + 15 * MIN);
  const meio = m.empurrados.length;
  await lembretes.passada(db, m, t0 + 21 * MIN + 1000);
  return { ok: meio === 1 && m.empurrados.length === 2 && m.empurrados.every((x) => x.dado.id === c2), obs: 'cancelado: 0 avisos · adiado: 1 aviso na hora e outro 10 min depois' };
});

caso('Horário que já passou, mais de 24 h à frente e sexto lembrete são recusados', () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  const tenta = (p) => { try { lembretes.cria(db, a, p, t0); return 'aceitou'; } catch (e) { return e.codigo; } };
  const r = [tenta({ quando: t0 - MIN }), tenta({ emMin: 0 }), tenta({ emMin: 1.5 }), tenta({ emMin: 25 * 60 }), tenta({}), tenta({ quando: 'x' })];
  for (let i = 0; i < lembretes.MAX_ABERTOS; i++) lembretes.cria(db, a, { emMin: 10 + i }, t0);
  r.push(tenta({ emMin: 60 }));
  return { ok: !r.includes('aceitou') && r[6] === 'lembrete_cheio', obs: r.join(' · ') };
});

caso('A hora do aviso é a do fuso de quem marcou (Manaus, Rio Branco, Brasília), e fuso inventado não quebra', async () => {
  const { db, b } = bancoNovo();
  const t0 = Date.UTC(2026, 11, 14, 15, 0, 0);            // 12:00 em Brasília
  for (const f of ['America/Manaus', 'America/Rio_Branco', 'America/Sao_Paulo', 'Lugar/Nenhum']) lembretes.cria(db, b, { emMin: 60, fuso: f }, t0);
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 61 * MIN);
  const h = m.emails.map((e) => e.hora).join(' ');
  return { ok: h === '12:00 11:00 13:00 13:00', obs: 'o mesmo instante sai como ' + h + ' (Manaus, Rio Branco, Brasília, fuso inválido → Brasília)' };
});

caso('O aviso insiste a cada minuto até a trava de 1 hora, e então para sozinho', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  const m = meiosFalsos({ ok: true, status: 201 });
  const quando = [];
  for (let s = 0; s <= 70 * 60; s += 15) {                 // 70 minutos de relogio, de 15 em 15 segundos
    const antes = m.empurrados.length;
    await lembretes.passada(db, m, t0 + 5 * MIN + s * 1000);
    if (m.empurrados.length > antes) quando.push(s);
  }
  const ns = m.empurrados.map((x) => x.dado.n).join(',');
  const deMinutoEmMinuto = quando.every((s, i) => s === i * 60);
  const repete = m.empurrados[7];
  return { ok: quando.length === 60 && deMinutoEmMinuto && ns === Array.from({ length: 60 }, (_, i) => i + 1).join(',') && estado(db)[0].estado === 'enviado' && !m.emails.length && !lembretes.lista(db, a).length &&
        repete.op.ttl === 60 && typeof repete.op.topico === 'string' && repete.dado.vence > t0 + 12 * MIN,
    obs: `${quando.length} avisos, um por minuto, do minuto 0 ao ${quando[quando.length - 1] / 60} · depois disso, silêncio · cada repetição vale 1 min e substitui a anterior na fila` };
});

caso('"Já bati" (ou abrir o Cartinhas) para a insistência; "Adiar" para e recomeça 10 minutos depois', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  const c1 = lembretes.cria(db, a, { emMin: 5 }, t0).lembretes[0].id;
  const m = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m, t0 + 5 * MIN);
  await lembretes.passada(db, m, t0 + 6 * MIN);
  const tocando = lembretes.lista(db, a)[0].avisando;
  lembretes.conclui(db, a, c1);
  lembretes.conclui(db, a, c1);                               // tocar duas vezes nao da erro
  for (let i = 7; i <= 12; i++) await lembretes.passada(db, m, t0 + i * MIN);
  const depoisDoJaBati = m.empurrados.length;
  const c2 = lembretes.cria(db, a, { emMin: 20 }, t0).lembretes[0].id;
  lembretes.conclui(db, a, c2);                               // ainda nao tocou: "feito" nao apaga lembrete futuro
  const futuroFica = lembretes.lista(db, a).length === 1;
  await lembretes.passada(db, m, t0 + 20 * MIN);
  lembretes.adia(db, a, c2, 10, t0 + 20 * MIN + 5000);
  for (let s = 15; s <= 9 * 60; s += 15) await lembretes.passada(db, m, t0 + 20 * MIN + s * 1000);
  const durantePausa = m.empurrados.length;
  await lembretes.passada(db, m, t0 + 30 * MIN + 6000);
  const ult = m.empurrados[m.empurrados.length - 1].dado;
  return { ok: tocando && depoisDoJaBati === 2 && futuroFica && durantePausa === 3 && m.empurrados.length === 4 && ult.n === 1 && ult.id === c2,
    obs: '2 avisos, "Já bati", e mais nenhum em 6 min · lembrete futuro não é apagado · adiado: silêncio por 10 min e recomeça do 1º aviso' };
});

caso('Aviso que só falha na repetição não vira e-mail; cancelar no meio para a insistência', async () => {
  const { db, a } = bancoNovo();
  const t0 = Date.now();
  lembretes.guardaAparelho(db, a, aparelho().assinatura);
  lembretes.cria(db, a, { emMin: 5 }, t0);
  let n = 0;
  const m = meiosFalsos(() => (++n === 1 ? { ok: true, status: 201 } : { ok: false, status: 503 }));
  for (let i = 5; i <= 9; i++) await lembretes.passada(db, m, t0 + i * MIN);
  const semEmail = m.emails.length === 0 && estado(db)[0].estado === 'enviado';
  const c = lembretes.cria(db, a, { emMin: 20 }, t0).lembretes[0].id;
  const m2 = meiosFalsos({ ok: true, status: 201 });
  await lembretes.passada(db, m2, t0 + 20 * MIN);
  lembretes.cancela(db, a, c);
  let adiouCancelado = 'aceitou';
  try { lembretes.adia(db, a, c, 10, t0 + 20 * MIN); } catch (e) { adiouCancelado = e.codigo; }
  for (let i = 21; i <= 35; i++) await lembretes.passada(db, m2, t0 + i * MIN);
  return { ok: semEmail && m2.empurrados.length === 1 && adiouCancelado === 'lembrete_nao_achei', obs: 'repetição que falha: sem e-mail · cancelado depois do 1º aviso: não toca mais' };
});

/* ---------- 3. as rotas ---------- */

caso('Tela, "Às…": o horário vale para hoje se ainda vem, senão amanhã; horário inválido não marca', async () => {
  // o módulo da tela só precisa de janela e documento para carregar; a conta não usa nenhum dos dois
  const antes = { window: globalThis.window, document: globalThis.document };
  globalThis.window = globalThis; globalThis.document = { getElementById: () => null, addEventListener() {} };
  try {
    const { proximaVez } = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '..', 'web', 'lembrete.mjs')).href);
    const agora = new Date(2026, 11, 14, 12, 40, 25).getTime();          // 14/12/2026 12:40:25, no relógio do aparelho
    const em = (hhmm) => { const q = proximaVez(hhmm, agora); return q && new Date(q); };
    const tarde = em('14:34'), cedo = em('00:03'), ja = em('12:40'), quase = em('12:41');
    const ok = tarde.getDate() === 14 && tarde.getHours() === 14 && tarde.getMinutes() === 34 &&
      cedo.getDate() === 15 && cedo.getHours() === 0 && cedo.getMinutes() === 3 &&
      ja.getDate() === 15 && quase.getDate() === 14 && quase.getMinutes() === 41 &&
      proximaVez('', agora) === null && proximaVez('25:00', agora) === null && proximaVez('14:3', agora) === null &&
      (tarde.getTime() - agora) / 60000 < 24 * 60 && (ja.getTime() - agora) / 60000 <= 24 * 60;
    return { ok, obs: `14:34 → ${tarde.toLocaleString('pt-BR')} · 00:03 → ${cedo.toLocaleString('pt-BR')} · 12:40 (já passou) → ${ja.toLocaleString('pt-BR')}` };
  } finally { globalThis.window = antes.window; globalThis.document = antes.document; }
});

caso('Computador ou celular: conta o mouse e a tela do aparelho, não a largura da janela', async () => {
  const { ehComputador } = await import(require('node:url').pathToFileURL(require('node:path').join(__dirname, '..', 'web', 'ambiente.mjs')).href);
  const mm = (fino) => (q) => ({ matches: /pointer: fine/.test(q) ? fino : false });
  const pc = ehComputador({ matchMedia: mm(true), screen: { width: 1920, height: 1080 } });          // janela estreita não entra na conta
  const notebook = ehComputador({ matchMedia: mm(true), screen: { width: 1366, height: 768 } });
  const celular = ehComputador({ matchMedia: mm(false), screen: { width: 412, height: 915 } });
  const tablet = ehComputador({ matchMedia: mm(false), screen: { width: 1280, height: 800 } });      // dedo, não mouse
  const telaPequenaComMouse = ehComputador({ matchMedia: mm(true), screen: { width: 800, height: 600 } });
  const semApi = ehComputador({});
  return { ok: pc && notebook && !celular && !tablet && !telaPequenaComMouse && !semApi,
    obs: `PC ${pc} · notebook ${notebook} · celular ${celular} · tablet ${tablet} · tela 800 com mouse ${telaPequenaComMouse} · sem API ${semApi}` };
});

caso('Pelas rotas: precisa estar logado, e uma conta não vê nem mexe no lembrete de outra', async () => {
  const pasta = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'cartinhas-lemb-'));
  const enviados = [];
  const app = cria({ porta: 0, dados: pasta, adminMatricula: '12345678', adminEmail: 'admin@exemplo.test', correio: { modo: 'arquivo', pasta: path.join(pasta, 'mensagens') },
    empurra: async (ass, dado) => { enviados.push(dado); return { ok: true, status: 201 }; } });
  const porta = await app.escuta();
  try {
    const mk = (mat, email) => {
      let c = app.db.prepare('SELECT id FROM contas WHERE matricula = ?').get(mat);
      if (!c) { app.db.prepare('INSERT INTO contas (matricula, email, admin, ativa, criada_em) VALUES (?,?,0,1,?)').run(mat, email, Date.now()); c = app.db.prepare('SELECT id FROM contas WHERE matricula = ?').get(mat); }
      app.db.prepare('UPDATE contas SET ativa = 1 WHERE id = ?').run(c.id);
      const tok = crypto.randomBytes(24).toString('base64url');
      app.db.prepare('INSERT INTO sessoes (conta_id, tok_hash, criada_em, expira_em) VALUES (?,?,?,?)')
        .run(c.id, crypto.createHash('sha256').update(tok).digest('hex'), Date.now(), Date.now() + 3600e3);
      return tok;
    };
    const A = mk('12345678', 'admin@exemplo.test'), B = mk('00000123', 'marcos@exemplo.test');
    const pede = async (tok, metodo, caminho, corpo, semCab) => {
      const h = {}; if (tok) h.cookie = 'cs=' + tok; if (!semCab) h['x-cartinhas'] = '1';
      if (corpo) h['content-type'] = 'application/json';
      const r = await fetch(`http://127.0.0.1:${porta}${caminho}`, { method: metodo, headers: h, body: corpo ? JSON.stringify(corpo) : undefined });
      let d = {}; try { d = await r.json(); } catch (_) {}
      return { s: r.status, d };
    };
    const semLogin = (await pede(null, 'GET', '/api/lembretes')).s;
    if ((await pede(A, 'GET', '/api/lembretes')).s !== 200) return { ok: false, obs: 'a sessão de teste não entrou: o teste precisa acompanhar o jeito de guardar a sessão' };
    const semCab = (await pede(A, 'POST', '/api/lembretes', { emMin: 60 }, true)).s;
    const ap = (await pede(A, 'POST', '/api/lembretes/aparelho', aparelho().assinatura));
    const apRuim = (await pede(A, 'POST', '/api/lembretes/aparelho', { endpoint: 'https://exemplo.test/x', keys: { p256dh: 'a', auth: 'b' } })).s;
    const criado = await pede(A, 'POST', '/api/lembretes', { emMin: 1 });
    const id = criado.d.lembretes[0].id;
    const vistoPorB = (await pede(B, 'GET', '/api/lembretes')).d;
    const bCancela = (await pede(B, 'DELETE', '/api/lembretes/' + id)).s;
    const bAdia = (await pede(B, 'POST', '/api/lembretes/' + id + '/adiar')).s;
    const feitos = await app.passaLembretes(Date.now() + 2 * MIN);
    const bFeito = (await pede(B, 'POST', '/api/lembretes/' + id + '/feito'));
    const aindaToca = (await pede(A, 'GET', '/api/lembretes')).d.lembretes.some((x) => x.id === id && x.avisando);
    const aAdia = (await pede(A, 'POST', '/api/lembretes/' + id + '/adiar'));
    const aCancela = (await pede(A, 'DELETE', '/api/lembretes/' + id)).s;
    const antesTeste = enviados.length;
    const t1 = await pede(A, 'POST', '/api/lembretes/teste');
    const t2 = (await pede(A, 'POST', '/api/lembretes/teste')).s;
    const tB = await pede(B, 'POST', '/api/lembretes/teste');
    const testeOk = t1.s === 200 && t1.d.enviados === 1 && enviados.length === antesTeste + 1 && enviados[enviados.length - 1].t === 'teste' && t2 === 429 && tB.s === 200 && tB.d.enviados === 0;
    const chave = Buffer.from(criado.d.chave, 'base64url');
    const guardaPrivada = JSON.stringify(criado.d).includes('PRIVATE');
    return {
      ok: semLogin === 401 && semCab === 400 && ap.s === 200 && ap.d.aparelhos === 1 && apRuim === 400 && criado.s === 201 &&
          vistoPorB.lembretes.length === 0 && vistoPorB.aparelhos === 0 && bCancela === 404 && bAdia === 404 && bFeito.s === 200 && aindaToca &&
          feitos === 1 && antesTeste === 1 && enviados[0].id === id && aAdia.s === 200 && aAdia.d.lembretes.length === 1 && aCancela === 200 &&
          chave.length === 65 && !guardaPrivada && testeOk,
      obs: `sem login ${semLogin} · sem cabeçalho ${semCab} · aparelho ruim ${apRuim} · outra conta vê 0, cancelar ${bCancela}, adiar ${bAdia} · avisado ${antesTeste} · dono adia ${aAdia.s} e cancela ${aCancela} · teste do aviso: 1 enviado, repetido logo ${t2}, outra conta 0 aparelhos`,
    };
  } finally {
    await app.fecha();
    try { fs.rmSync(pasta, { recursive: true, force: true }); } catch (_) {}
  }
});

/* ---------- saida ---------- */

(async () => {
  for (const c of CASOS) {
    let r;
    try { r = (await c.fn()) || { ok: true, obs: '' }; }
    catch (e) { r = { ok: false, obs: 'ERRO: ' + e.message }; }
    R.push({ id: c.id, nome: c.nome, ...r });
  }
  const fal = R.filter((x) => !x.ok);
  for (const x of R) console.log(`${x.ok ? 'PASSOU ' : 'FALHOU '} #${String(x.id).padStart(2, '0')} ${x.nome} — ${x.obs}`);
  console.log(`\nTotal: ${R.length} · passou ${R.length - fal.length} · falhou ${fal.length}`);
  fs.writeFileSync(path.join(__dirname, 'resultado-lembretes.json'), JSON.stringify(R, null, 1));
  if (fal.length) process.exitCode = 1;
  setTimeout(() => process.exit(process.exitCode || 0), 50);
})();
