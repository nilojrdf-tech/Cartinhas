'use strict';
/* Lembrete para bater o ponto: a pessoa pede "me avise daqui a tanto tempo" e, na hora,
   o servidor manda uma notificacao aos aparelhos dela. Se nenhum aparelho receber (sem
   permissao, assinatura vencida, servico fora), o aviso vai por e-mail.

   Tudo fica no banco, entao reiniciar o servidor nao perde lembrete. Horarios sempre em
   milissegundos desde 1970 (UTC): "daqui a 6 h" nao depende de fuso nem de horario de verao. */

const crypto = require('node:crypto');
const { Recusa } = require('./contas');
const empurra = require('./empurra');

const MIN = 60 * 1000;
const MAX_ADIANTE = 24 * 60 * MIN;     // lembrete para no maximo 24 h a frente
const VALIDADE = 15 * MIN;             // passou disso sem conseguir avisar: nao avisa mais (seria fora de hora)
const MAX_ABERTOS = 5;
const MAX_APARELHOS = 6;
const MAX_TENTATIVAS = 3;
const MAX_AVISOS = 60;                 // o aviso insiste de minuto em minuto ate a pessoa responder; a trava e 1 hora, para um celular esquecido nao tocar a noite toda
const ENTRE_AVISOS = MIN;

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS ajustes (
  chave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS aparelhos (
  id        INTEGER PRIMARY KEY,
  conta_id  INTEGER NOT NULL,
  endpoint  TEXT NOT NULL UNIQUE,
  p256dh    TEXT NOT NULL,
  auth      TEXT NOT NULL,
  criado_em INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_aparelhos_conta ON aparelhos(conta_id);
CREATE TABLE IF NOT EXISTS lembretes (
  id         INTEGER PRIMARY KEY,
  conta_id   INTEGER NOT NULL,
  codigo     TEXT NOT NULL UNIQUE,     -- o que vai na notificacao; nao e adivinhavel
  dispara_em INTEGER NOT NULL,
  fuso       TEXT,                     -- fuso do aparelho que marcou, para o e-mail dizer a hora certa de quem pediu
  estado     TEXT NOT NULL,            -- pendente | enviando | enviado | por_email | cancelado | expirado | falhou
  tentativas INTEGER NOT NULL DEFAULT 0,
  criado_em  INTEGER NOT NULL,
  feito_em   INTEGER
);
CREATE INDEX IF NOT EXISTS ix_lembretes_estado ON lembretes(estado, dispara_em);
`;

function prepara(db) {
  db.exec(ESQUEMA);
  if (!db.prepare('PRAGMA table_info(lembretes)').all().some((c) => c.name === 'fuso')) db.exec('ALTER TABLE lembretes ADD COLUMN fuso TEXT');
  const cols = db.prepare('PRAGMA table_info(lembretes)').all().map((c) => c.name);
  if (!cols.includes('avisos')) db.exec('ALTER TABLE lembretes ADD COLUMN avisos INTEGER NOT NULL DEFAULT 0');     // quantas vezes ja avisou
  if (!cols.includes('avisa_em')) db.exec('ALTER TABLE lembretes ADD COLUMN avisa_em INTEGER');                 // quando insiste de novo
  // ficou no meio de um envio quando o servidor parou: volta para a fila
  db.prepare("UPDATE lembretes SET estado = 'pendente' WHERE estado = 'enviando'").run();
}

/* O par de chaves do servidor e criado sozinho, na primeira vez, e guardado no banco. */
function chaves(db) {
  const le = (k) => { const r = db.prepare('SELECT valor FROM ajustes WHERE chave = ?').get(k); return r && r.valor; };
  let publica = le('aviso_publica'), privadaPem = le('aviso_privada');
  if (!publica || !privadaPem) {
    ({ publica, privadaPem } = empurra.geraChaves());
    const poe = db.prepare('INSERT OR REPLACE INTO ajustes (chave, valor) VALUES (?,?)');
    poe.run('aviso_publica', publica); poe.run('aviso_privada', privadaPem);
  }
  return { publica, privadaPem };
}

/* O Brasil tem mais de um fuso: a hora do aviso e a do aparelho de quem marcou. */
function fusoValido(f) {
  if (typeof f !== 'string' || f.length > 60) return null;
  try { new Intl.DateTimeFormat('pt-BR', { timeZone: f }); return f; } catch (_) { return null; }
}
function hora(ms, fuso) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: fusoValido(fuso) || 'America/Sao_Paulo', hour: '2-digit', minute: '2-digit' }).format(new Date(ms));
}

function lista(db, conta) {
  return db.prepare("SELECT codigo, dispara_em, avisos FROM lembretes WHERE conta_id = ? AND estado IN ('pendente','enviando') ORDER BY dispara_em")
    .all(conta.id).map((x) => ({ id: x.codigo, quando: x.dispara_em, avisando: x.avisos > 0 }));
}

function resumo(db, conta) {
  const n = db.prepare('SELECT COUNT(*) AS n FROM aparelhos WHERE conta_id = ?').get(conta.id).n;
  return { chave: chaves(db).publica, aparelhos: n, lembretes: lista(db, conta), agora: Date.now() };
}

function guardaAparelho(db, conta, a) {
  if (!empurra.assinaturaValida(a)) throw new Recusa('aparelho_invalido', 'Este navegador não entregou um endereço de aviso que o cAirtinhas aceite.', 400);
  const ja = db.prepare('SELECT id, conta_id FROM aparelhos WHERE endpoint = ?').get(a.endpoint);
  if (ja) {
    // o mesmo aparelho, agora com outra conta aberta: os avisos passam a ser dela
    db.prepare('UPDATE aparelhos SET conta_id = ?, p256dh = ?, auth = ? WHERE id = ?').run(conta.id, a.keys.p256dh, a.keys.auth, ja.id);
  } else {
    db.prepare('INSERT INTO aparelhos (conta_id, endpoint, p256dh, auth, criado_em) VALUES (?,?,?,?,?)')
      .run(conta.id, a.endpoint, a.keys.p256dh, a.keys.auth, Date.now());
    // passou do limite: sai o mais antigo
    const sobra = db.prepare('SELECT id FROM aparelhos WHERE conta_id = ? ORDER BY criado_em DESC, id DESC LIMIT -1 OFFSET ?').all(conta.id, MAX_APARELHOS);
    for (const s of sobra) db.prepare('DELETE FROM aparelhos WHERE id = ?').run(s.id);
  }
  return resumo(db, conta);
}

function tiraAparelho(db, conta, endpoint) {
  db.prepare('DELETE FROM aparelhos WHERE conta_id = ? AND endpoint = ?').run(conta.id, String(endpoint || ''));
  return resumo(db, conta);
}

/* pedido: { emMin } (daqui a tantos minutos) ou { quando } (instante em ms). */
function cria(db, conta, pedido, agora = Date.now()) {
  const p = pedido || {};
  let quando;
  if (p.emMin != null) {
    const n = Number(p.emMin);
    if (!Number.isInteger(n) || n < 1) throw new Recusa('lembrete_invalido', 'Escolha daqui a quanto tempo quer o aviso.', 400);
    quando = agora + n * MIN;
  } else {
    quando = Number(p.quando);
    if (!Number.isFinite(quando)) throw new Recusa('lembrete_invalido', 'Escolha o horário do aviso.', 400);
  }
  if (quando < agora + 30 * 1000) throw new Recusa('lembrete_passado', 'Esse horário já passou. Escolha um horário à frente.', 400);
  if (quando > agora + MAX_ADIANTE) throw new Recusa('lembrete_longe', 'O lembrete vale para as próximas 24 horas.', 400);
  const abertos = db.prepare("SELECT COUNT(*) AS n FROM lembretes WHERE conta_id = ? AND estado IN ('pendente','enviando')").get(conta.id).n;
  if (abertos >= MAX_ABERTOS) throw new Recusa('lembrete_cheio', `Você já tem ${MAX_ABERTOS} lembretes marcados. Cancele um para marcar outro.`, 409);
  db.prepare("INSERT INTO lembretes (conta_id, codigo, dispara_em, fuso, estado, criado_em) VALUES (?,?,?,?,'pendente',?)")
    .run(conta.id, crypto.randomBytes(12).toString('base64url'), Math.round(quando), fusoValido(p.fuso), agora);
  return resumo(db, conta);
}

function cancela(db, conta, codigo) {
  const r = db.prepare("UPDATE lembretes SET estado = 'cancelado', feito_em = ? WHERE conta_id = ? AND codigo = ? AND estado IN ('pendente','enviando')")
    .run(Date.now(), conta.id, String(codigo));
  if (!r.changes) throw new Recusa('lembrete_nao_achei', 'Esse lembrete não existe mais.', 404);
  return resumo(db, conta);
}

/* "Ja bati", ou a pessoa abriu o cAirtinhas: o aviso para de insistir. Nao reclama se ja tinha parado. */
function conclui(db, conta, codigo) {
  db.prepare("UPDATE lembretes SET estado = 'enviado', feito_em = ? WHERE conta_id = ? AND codigo = ? AND estado IN ('pendente','enviando') AND avisos > 0")
    .run(Date.now(), conta.id, String(codigo));
  return resumo(db, conta);
}

/* "Adiar 10 min", pelo botao da notificacao: vale para um lembrete da propria conta, ja avisado ou nao. */
function adia(db, conta, codigo, minutos = 10, agora = Date.now()) {
  const l = db.prepare("SELECT id FROM lembretes WHERE conta_id = ? AND codigo = ? AND estado <> 'cancelado'").get(conta.id, String(codigo));   // cancelado nao volta por um toque atrasado em "Adiar"
  if (!l) throw new Recusa('lembrete_nao_achei', 'Esse lembrete não existe mais.', 404);
  db.prepare("UPDATE lembretes SET estado = 'pendente', dispara_em = ?, tentativas = 0, avisos = 0, avisa_em = NULL, feito_em = NULL WHERE id = ?")
    .run(agora + minutos * MIN, l.id);
  return resumo(db, conta);
}

/* "Testar o aviso": manda agora, a todos os aparelhos da conta, um aviso que nao e lembrete.
   Serve para a pessoa ouvir o som e ajustar o celular. Devolve quantos aparelhos receberam. */
async function testa(db, conta, meios) {
  const aparelhos = db.prepare('SELECT * FROM aparelhos WHERE conta_id = ?').all(conta.id);
  const ch = chaves(db);
  let n = 0;
  for (const a of aparelhos) {
    let r;
    try { r = await meios.empurra({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, { t: 'teste' }, ch, { ttl: 60 }); }
    catch (_) { r = { ok: false, status: 0 }; }
    if (r.ok) n++;
    else if (r.status === 404 || r.status === 410) db.prepare('DELETE FROM aparelhos WHERE id = ?').run(a.id);
  }
  return { ...resumo(db, conta), enviados: n };
}

/* Uma passada: avisa o que venceu. `meios` = { empurra(assinatura, dado, chaves, op), email(conta, quandoMs) }. */
async function passada(db, meios, agora = Date.now()) {
  const vencidos = db.prepare("SELECT * FROM lembretes WHERE estado = 'pendente' AND COALESCE(avisa_em, dispara_em) <= ? ORDER BY dispara_em LIMIT 20").all(agora);
  const fim = (id, estado) => db.prepare('UPDATE lembretes SET estado = ?, feito_em = ? WHERE id = ?').run(estado, Date.now(), id);
  let feitos = 0;
  for (const l of vencidos) {
    if (!l.avisos && agora - l.dispara_em > VALIDADE) { fim(l.id, 'expirado'); continue; }      // so o primeiro aviso perde a validade; a insistencia segue ate a trava
    const conta = db.prepare('SELECT id, matricula, email, ativa FROM contas WHERE id = ?').get(l.conta_id);
    if (!conta || !conta.ativa) { fim(l.id, 'cancelado'); continue; }
    db.prepare("UPDATE lembretes SET estado = 'enviando', tentativas = tentativas + 1 WHERE id = ?").run(l.id);
    const ch = chaves(db);
    const aparelhos = db.prepare('SELECT * FROM aparelhos WHERE conta_id = ?').all(conta.id);
    const dado = { t: 'lembrete', n: l.avisos + 1, id: l.codigo, quando: l.dispara_em, hora: hora(l.dispara_em, l.fuso), vence: (l.avisos ? agora : l.dispara_em) + VALIDADE };
    let chegou = false, tentarDeNovo = false;
    for (const a of aparelhos) {
      let r;
      try {
        r = await meios.empurra({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, dado, ch,
          { // repeticao: vale 1 minuto e substitui a anterior que ainda estiver na fila do servico (celular sem sinal nao recebe uma pilha de avisos)
            ttl: l.avisos ? 60 : Math.max(60, Math.floor((l.dispara_em + VALIDADE - agora) / 1000)), topico: l.codigo });
      } catch (_) { r = { ok: false, status: 0 }; }
      if (!r.ok) console.error(`Lembrete: o servico de aviso respondeu ${r.status} (aparelho ${a.id}).`);   // sem endereco nem chave no registro
      if (r.ok) chegou = true;
      else if (r.status === 404 || r.status === 410) db.prepare('DELETE FROM aparelhos WHERE id = ?').run(a.id);   // assinatura que nao vale mais
      else if (r.status === 0 || r.status === 408 || r.status === 429 || r.status >= 500) tentarDeNovo = true;
    }
    // cancelado ou adiado enquanto o envio acontecia: nao mexe mais
    const atual = db.prepare('SELECT estado, tentativas, avisos FROM lembretes WHERE id = ?').get(l.id);
    if (!atual || atual.estado !== 'enviando') continue;
    feitos++;
    if (chegou) {
      // insiste daqui a um minuto, ate o limite; quem responde (Ja bati, Adiar, abrir o cAirtinhas) interrompe
      if (atual.avisos + 1 >= MAX_AVISOS) { db.prepare('UPDATE lembretes SET avisos = avisos + 1 WHERE id = ?').run(l.id); fim(l.id, 'enviado'); }
      else db.prepare("UPDATE lembretes SET estado = 'pendente', avisos = avisos + 1, tentativas = 0, avisa_em = ? WHERE id = ?").run(agora + ENTRE_AVISOS, l.id);
      continue;
    }
    if (atual.avisos > 0) { fim(l.id, 'enviado'); continue; }     // ja avisou ao menos uma vez: a insistencia que falha nao vira e-mail
    if (tentarDeNovo && atual.tentativas < MAX_TENTATIVAS) {
      db.prepare("UPDATE lembretes SET estado = 'pendente' WHERE id = ?").run(l.id);
      continue;
    }
    // nenhum aparelho recebeu: vai por e-mail
    let foi = false;
    try { await meios.email(conta, l.dispara_em, l.fuso); foi = true; } catch (e) { console.error('Falha ao enviar lembrete por e-mail:', e.message); }
    fim(l.id, foi ? 'por_email' : 'falhou');
  }
  // lembrete resolvido ha mais de 7 dias nao serve para nada
  db.prepare("DELETE FROM lembretes WHERE estado NOT IN ('pendente','enviando') AND feito_em < ?").run(agora - 7 * 24 * 60 * MIN);
  return feitos;
}

module.exports = { prepara, chaves, resumo, lista, guardaAparelho, tiraAparelho, cria, cancela, conclui, adia, passada, testa, MAX_AVISOS, hora, VALIDADE, MAX_ABERTOS };
