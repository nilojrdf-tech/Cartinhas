'use strict';
/* Contas, convites, senhas e sessoes do Cartinhas.
   Regras que vieram do plano mestre:
   - matricula dos Correios: exatamente oito algarismos, zeros iniciais preservados;
   - no maximo DEZ vagas, contando contas ativas mais convites ainda validos;
   - cada matricula ocupa no maximo uma vaga;
   - so o administrador convida;
   - o convite (WhatsApp) nao cria senha: ele so autoriza o envio da confirmacao ao e-mail
     informado pelo administrador. A senha so pode ser definida pelo link que chega nesse e-mail;
   - cancelar, expirar ou renovar invalida os dois links e libera ou remaneja a vaga. */

const crypto = require('node:crypto');
const { emTransacao, anota } = require('./banco');

const VAGAS = 10;
const CONVITE_VALE = 48 * 60 * 60 * 1000;   // 48 horas
const SENHA_LINK_VALE = 20 * 60 * 1000;     // 20 minutos
const SENHA_LINK_ADMIN_VALE = 60 * 60 * 1000;   // 1 hora: o administrador ainda vai mandar pelo WhatsApp
const PEDIDOS_POR_HORA = 3;                 // links de senha por conta
const SESSAO_VALE = 30 * 24 * 60 * 60 * 1000;
const SENHA_MIN = 8;

class Recusa extends Error {
  constructor(codigo, recado, http) {
    super(recado);
    this.codigo = codigo;
    this.recado = recado;
    this.http = http || 400;
  }
}

/* ---------- utilidades ---------- */

const agora = () => Date.now();

function matriculaOk(m) {
  return typeof m === 'string' && /^[0-9]{8}$/.test(m);
}

function emailOk(e) {
  return typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e.trim()) && e.length <= 160;
}

function geraToken() {
  return crypto.randomBytes(32).toString('base64url');
}

function hashToken(t) {
  return crypto.createHash('sha256').update(String(t)).digest('hex');
}

function iguais(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function guardaSenha(senha) {
  return new Promise((ok, erro) => {
    const sal = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(senha, sal, 64, { N: 16384, r: 8, p: 1 }, (e, dk) => {
      if (e) return erro(e);
      ok({ sal, hash: dk.toString('hex') });
    });
  });
}

function confereSenha(senha, sal, hash) {
  return new Promise((ok) => {
    if (!sal || !hash) return ok(false);
    crypto.scrypt(senha, sal, 64, { N: 16384, r: 8, p: 1 }, (e, dk) => {
      if (e) return ok(false);
      ok(iguais(dk.toString('hex'), hash));
    });
  });
}

/* ---------- vagas ---------- */

function contaVagas(db) {
  const ativas = db.prepare('SELECT COUNT(*) n FROM contas WHERE ativa = 1').get().n;
  const reservadas = db.prepare(
    `SELECT COUNT(*) n FROM convites WHERE estado IN ('pendente','confirmando') AND expira_em > ?`
  ).get(agora()).n;
  return { ativas, reservadas, usadas: ativas + reservadas, total: VAGAS, livres: VAGAS - ativas - reservadas };
}

/* Convites vencidos nao seguram vaga: marcar antes de contar deixa o numero honesto. */
function varreVencidos(db) {
  const n = db.prepare(
    `UPDATE convites SET estado = 'cancelado' WHERE estado IN ('pendente','confirmando') AND expira_em <= ?`
  ).run(agora()).changes;
  db.prepare('DELETE FROM sessoes WHERE expira_em <= ?').run(agora());
  db.prepare('DELETE FROM tentativas WHERE ate <= ?').run(agora());
  return n;
}

/* O SQLite reaproveita o numero da ultima linha apagada. Conta nova nunca pode herdar o numero de uma
   conta apagada, senao algo que ainda estivesse a caminho da antiga cairia na nova. */
function proximoId(db) {
  const maior = db.prepare('SELECT COALESCE(MAX(id), 0) n FROM contas').get().n;
  const guardado = Number(leAjuste(db, 'ultima_conta')) || 0;
  return Math.max(maior, guardado) + 1;
}

function leAjuste(db, chave) {
  const r = db.prepare('SELECT valor FROM ajustes WHERE chave = ?').get(chave);
  return r ? r.valor : null;
}
function poeAjuste(db, chave, valor) {
  if (valor == null || valor === '') db.prepare('DELETE FROM ajustes WHERE chave = ?').run(chave);
  else db.prepare('INSERT OR REPLACE INTO ajustes (chave, valor) VALUES (?,?)').run(chave, String(valor));
}

/* ---------- conta inicial (administrador) ---------- */

/* Habilita a conta do administrador. Sem senha ainda: ele define a dele pelo mesmo caminho de
   recuperacao, pelo e-mail confirmado, para nao existir senha inicial em arquivo nenhum. */
function criaAdmin(db, matricula, email) {
  if (!matriculaOk(matricula)) throw new Recusa('matricula', 'A matricula precisa ter exatamente oito algarismos.');
  if (!emailOk(email)) throw new Recusa('email', 'E-mail invalido.');
  return emTransacao(db, () => {
    const ja = db.prepare('SELECT id FROM contas WHERE matricula = ?').get(matricula);
    if (ja) throw new Recusa('existe', 'Essa matricula ja tem conta.');
    const info = db.prepare(
      'INSERT INTO contas (id, matricula, email, admin, ativa, criada_em) VALUES (?,?,?,1,1,?)'
    ).run(proximoId(db), matricula, email.trim(), agora());
    const id = Number(info.lastInsertRowid);
    anota(db, id, 'admin.criado', matricula);
    return { id, matricula, email: email.trim(), admin: true };
  });
}

/* ---------- convites ---------- */

/* Cancela convites ainda abertos, por uma condicao. Devolve quantos eram. */
function fechaAbertos(db, onde, ...valores) {
  return db.prepare(`UPDATE convites SET estado = 'cancelado', conv_hash = 'cancelado:' || id, mail_hash = NULL
    WHERE estado IN ('pendente','confirmando') AND ${onde}`).run(...valores).changes;
}

function convida(db, quem, matricula, email, canal, nome) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador pode convidar.', 403);
  /* Convite so com o e-mail: a matricula fica em branco e a propria pessoa informa ao criar a senha.
     O link ja vai pelo e-mail (quem abre prova que o e-mail e dela), sem a etapa do WhatsApp. */
  const semMat = matricula === undefined;   // so vale nao mandar o campo: "" e null continuam recusados
  if (!semMat && !matriculaOk(matricula)) throw new Recusa('matricula', 'A matricula precisa ter exatamente oito algarismos.');
  /* Pelo WhatsApp o administrador so manda o link, sem precisar do e-mail: a pessoa informa a matricula e o
     proprio e-mail ao abrir, e a senha so se cria pelo link que chega nesse e-mail. Pelo e-mail, o link vai direto. */
  const zap = canal === 'whatsapp';
  if (zap && (email === undefined || email === null || String(email).trim() === '')) email = '';
  else if (!emailOk(email)) throw new Recusa('email', 'Informe o e-mail individual de quem vai receber o convite.');
  if (semMat) matricula = '';
  nome = typeof nome === 'string' ? nome.trim().replace(/\s+/g, ' ').slice(0, 40) : '';

  return emTransacao(db, () => {
    varreVencidos(db);
    /* mandar de novo para a mesma pessoa troca o convite, em vez de empilhar outro e segurar mais uma vaga */
    const igual = nome.toLocaleLowerCase('pt-BR');
    let trocados = 0;
    if (igual) for (const c of db.prepare("SELECT id, nome FROM convites WHERE nome IS NOT NULL AND estado IN ('pendente','confirmando')").all()) {
      if (c.nome.toLocaleLowerCase('pt-BR') === igual) trocados += fechaAbertos(db, 'id = ?', c.id);
    }
    if (semMat && !email.trim()) {
      // convite pelo WhatsApp sem matricula nem e-mail: nada a repetir, cada link ocupa a sua vaga
    } else if (semMat) {
      const aberto = db.prepare(
        `SELECT id FROM convites WHERE matricula = '' AND lower(email) = lower(?) AND estado IN ('pendente','confirmando') AND expira_em > ?`
      ).get(email.trim(), agora());
      if (aberto) throw new Recusa('ja_convidado', 'Ja existe um convite valido para esse e-mail. Cancele ou renove o que esta pendente.');
    } else {
      const conta = db.prepare('SELECT id, ativa FROM contas WHERE matricula = ?').get(matricula);
      if (conta && conta.ativa) throw new Recusa('ja_tem_conta', 'Essa matricula ja tem conta ativa.');
      const aberto = db.prepare(
        `SELECT id FROM convites WHERE matricula = ? AND estado IN ('pendente','confirmando') AND expira_em > ?`
      ).get(matricula, agora());
      if (aberto) throw new Recusa('ja_convidado', 'Ja existe um convite valido para essa matricula. Cancele ou renove o que esta pendente.');
    }

    const v = contaVagas(db);
    if (v.livres <= 0) throw new Recusa('sem_vaga', `As ${VAGAS} vagas estao ocupadas entre contas ativas e convites validos.`);

    const token = geraToken();
    const tokenMail = semMat && !zap ? geraToken() : null;
    const t = agora();
    const info = db.prepare(
      `INSERT INTO convites (matricula, email, conv_hash, mail_hash, estado, criado_em, expira_em, confirmado_em, canal, nome)
       VALUES (?,?,?,?,?,?,?,?,?,?)`
    ).run(matricula, email.trim(), hashToken(token), tokenMail ? hashToken(tokenMail) : null,
      tokenMail ? 'confirmando' : 'pendente', t, t + CONVITE_VALE, tokenMail ? t : null, zap ? 'whatsapp' : 'email', nome || null);
    anota(db, quem.id, 'convite.criado', matricula || email.trim());
    return { id: Number(info.lastInsertRowid), matricula, email: email.trim(), nome, trocados, token, tokenMail, expira_em: t + CONVITE_VALE };
  });
}

/* Renovar: invalida os links anteriores (inclusive o de confirmacao por e-mail)
   e mantem UMA unica reserva para a mesma matricula. */
function renova(db, quem, id) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador pode renovar convites.', 403);
  return emTransacao(db, () => {
    const c = db.prepare('SELECT * FROM convites WHERE id = ?').get(id);
    if (!c) throw new Recusa('nao_achei', 'Convite nao encontrado.', 404);
    if (c.estado === 'usado') throw new Recusa('usado', 'Esse convite ja foi usado.');
    // Convite cancelado ou vencido nao segura vaga: renovar volta a pedir uma, e nao pode
    // deixar dois convites validos para a mesma matricula.
    const zap = c.canal === 'whatsapp';
    const outro = zap || (!c.matricula && !c.email) ? null : c.matricula
      ? db.prepare(
        `SELECT id FROM convites WHERE matricula = ? AND id <> ? AND estado IN ('pendente','confirmando') AND expira_em > ?`
      ).get(c.matricula, id, agora())
      : db.prepare(
        `SELECT id FROM convites WHERE matricula = '' AND lower(email) = lower(?) AND id <> ? AND estado IN ('pendente','confirmando') AND expira_em > ?`
      ).get(c.email, id, agora());
    if (outro) throw new Recusa('ja_convidado', c.matricula ? 'Ja existe outro convite valido para essa matricula.' : 'Ja existe outro convite valido para esse e-mail.');
    const seguravaVaga = (c.estado === 'pendente' || c.estado === 'confirmando') && c.expira_em > agora();
    if (!seguravaVaga && contaVagas(db).livres <= 0) {
      throw new Recusa('sem_vaga', `As ${VAGAS} vagas estao ocupadas entre contas ativas e convites validos.`);
    }
    const token = geraToken();
    const tokenMail = c.matricula || c.canal === 'whatsapp' ? null : geraToken();   // convite so com e-mail: o link novo vai de novo pelo e-mail
    const t = agora();
    db.prepare(
      `UPDATE convites SET conv_hash = ?, mail_hash = ?, estado = ?,
        criado_em = ?, expira_em = ?, confirmado_em = ? WHERE id = ?`
    ).run(hashToken(token), tokenMail ? hashToken(tokenMail) : null, tokenMail ? 'confirmando' : 'pendente',
      t, t + CONVITE_VALE, tokenMail ? t : null, id);
    // pelo WhatsApp, o link novo comeca do zero: quem abrir informa de novo a matricula e o e-mail
    if (zap) db.prepare("UPDATE convites SET matricula = '', email = '' WHERE id = ?").run(id);
    anota(db, quem.id, 'convite.renovado', c.matricula || c.email || 'whatsapp');
    return { id, matricula: zap ? '' : c.matricula, email: zap ? '' : c.email, token, tokenMail, expira_em: t + CONVITE_VALE };
  });
}

function cancela(db, quem, id) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador pode cancelar convites.', 403);
  return emTransacao(db, () => {
    const c = db.prepare('SELECT * FROM convites WHERE id = ?').get(id);
    if (!c) throw new Recusa('nao_achei', 'Convite nao encontrado.', 404);
    if (c.estado === 'usado') throw new Recusa('usado', 'Esse convite ja foi usado.');
    db.prepare(`UPDATE convites SET estado = 'cancelado', conv_hash = ?, mail_hash = NULL WHERE id = ?`)
      .run('cancelado:' + id, id);
    anota(db, quem.id, 'convite.cancelado', c.matricula);
    return { id, matricula: c.matricula };
  });
}

function listaConvites(db, quem) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador ve os convites.', 403);
  varreVencidos(db);
  const linhas = db.prepare(
    `SELECT id, matricula, email, nome, estado, canal, criado_em, expira_em, confirmado_em FROM convites
      WHERE estado IN ('pendente','confirmando') ORDER BY criado_em DESC`
  ).all();
  return { convites: linhas, vagas: contaVagas(db) };
}

function achaConvite(db, token) {
  if (!token) return null;
  const c = db.prepare(`SELECT * FROM convites WHERE conv_hash = ?`).get(hashToken(token));
  if (!c) return null;
  if (c.estado !== 'pendente' && c.estado !== 'confirmando') return null;
  if (c.expira_em <= agora()) return null;
  return c;
}

/* Passo 2: quem recebeu o link informa a matricula. Batendo, o sistema manda a confirmacao
   para o e-mail que o administrador cadastrou. Quem encaminhou o WhatsApp para a conversa errada
   nao consegue passar daqui. No convite pelo WhatsApp sem e-mail, a propria pessoa informa o
   e-mail aqui, e a senha so se cria pelo link que chega nele. */
function pedeConfirmacao(db, token, matricula, email) {
  return emTransacao(db, () => {
    const c = achaConvite(db, token);
    if (!c) throw new Recusa('convite_invalido', 'Esse convite nao vale mais. Peca um novo a quem convidou.', 410);
    if (!c.matricula) {
      // convite so com e-mail aberto pelo link compartilhado: a pessoa informa a matricula agora
      matriculaLivre(db, matricula, c.id);
      db.prepare('UPDATE convites SET matricula = ? WHERE id = ?').run(matricula, c.id);
      c.matricula = matricula;
    } else if (!matriculaOk(matricula) || c.matricula !== matricula) {
      anota(db, null, 'convite.matricula_errada', c.matricula);
      throw new Recusa('matricula_nao_confere', 'A matricula nao confere com a do convite.');
    }
    if (!c.email) {
      // convite pelo WhatsApp sem e-mail: a pessoa informa o proprio, e a confirmacao vai para ele
      if (!emailOk(email)) throw new Recusa('email', 'Informe o seu e-mail: e por ele que voce cria e recupera a senha.');
      db.prepare('UPDATE convites SET email = ? WHERE id = ?').run(String(email).trim(), c.id);
      c.email = String(email).trim();
    }
    const tokenMail = geraToken();
    db.prepare(
      `UPDATE convites SET mail_hash = ?, estado = 'confirmando', confirmado_em = ? WHERE id = ?`
    ).run(hashToken(tokenMail), agora(), c.id);
    anota(db, null, 'convite.confirmacao_enviada', c.matricula);
    return { id: c.id, matricula: c.matricula, email: c.email, tokenMail };
  });
}

/* Matricula informada pela propria pessoa (convite so com e-mail): precisa ser valida, sem conta
   ativa e sem outro convite aberto. */
function matriculaLivre(db, matricula, idConvite) {
  if (!matriculaOk(matricula)) throw new Recusa('matricula', 'Informe a sua matricula, com exatamente oito algarismos.');
  const conta = db.prepare('SELECT id, ativa FROM contas WHERE matricula = ?').get(matricula);
  if (conta && conta.ativa) throw new Recusa('ja_tem_conta', 'Essa matricula ja tem conta ativa. Use "Esqueci minha senha" na tela de entrada.');
  const outro = db.prepare(
    `SELECT id FROM convites WHERE matricula = ? AND id <> ? AND estado IN ('pendente','confirmando') AND expira_em > ?`
  ).get(matricula, idConvite, agora());
  if (outro) throw new Recusa('ja_convidado', 'Ja existe outro convite valido para essa matricula.');
}

function achaConfirmacao(db, tokenMail) {
  if (!tokenMail) return null;
  const c = db.prepare(`SELECT * FROM convites WHERE mail_hash = ?`).get(hashToken(tokenMail));
  if (!c || c.estado !== 'confirmando' || c.expira_em <= agora()) return null;
  return c;
}

/* Passo 3: o titular define a primeira senha pelo link do e-mail. Conferir de novo a
   validade, criar a conta e consumir os dois links numa operacao so. */
async function ativa(db, tokenMail, senha, matricula) {
  if (typeof senha !== 'string' || senha.length < SENHA_MIN) {
    throw new Recusa('senha_curta', `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`);
  }
  const previa = achaConfirmacao(db, tokenMail);
  if (!previa) throw new Recusa('link_invalido', 'Esse link de confirmacao nao vale mais.', 410);
  if (!previa.matricula) matriculaLivre(db, matricula, previa.id);   // recusa antes de gastar tempo com a senha
  const { sal, hash } = await guardaSenha(senha);

  return emTransacao(db, () => {
    const c = achaConfirmacao(db, tokenMail);       // de novo, agora com o banco travado
    if (!c) throw new Recusa('link_invalido', 'Esse link de confirmacao nao vale mais.', 410);
    const t = agora();
    if (!c.matricula) {
      matriculaLivre(db, matricula, c.id);
      db.prepare('UPDATE convites SET matricula = ? WHERE id = ?').run(matricula, c.id);
      c.matricula = matricula;
    }
    let conta = db.prepare('SELECT * FROM contas WHERE matricula = ?').get(c.matricula);
    if (conta && conta.ativa) throw new Recusa('ja_tem_conta', 'Essa matricula ja tem conta ativa.');
    if (!conta) {
      // Este convite ja segura uma das vagas desde que foi criado, entao ativar nao
      // precisa de vaga nova: a reserva vira conta. A conferencia abaixo e so para o
      // caso de o limite ter sido reduzido com contas ativas acima dele.
      if (contaVagas(db).ativas >= VAGAS) {
        throw new Recusa('sem_vaga', 'As vagas acabaram enquanto o convite estava aberto.');
      }
      const info = db.prepare(
        'INSERT INTO contas (id, matricula, email, senha_hash, senha_sal, admin, ativa, criada_em, senha_em) VALUES (?,?,?,?,?,?,1,?,?)'
      ).run(proximoId(db), c.matricula, c.email, hash, sal, c.admin ? 1 : 0, t, t);
      conta = { id: Number(info.lastInsertRowid), matricula: c.matricula, email: c.email, admin: c.admin ? 1 : 0 };
    } else {
      db.prepare('UPDATE contas SET senha_hash = ?, senha_sal = ?, email = ?, ativa = 1, senha_em = ? WHERE id = ?')
        .run(hash, sal, c.email, t, conta.id);
    }
    db.prepare(
      `UPDATE convites SET estado = 'usado', usado_em = ?, conta_id = ?, conv_hash = ?, mail_hash = NULL WHERE id = ?`
    ).run(t, conta.id, 'usado:' + c.id, c.id);
    // a pessoa ja entrou: outro convite aberto para ela so ocuparia vaga e a lista
    fechaAbertos(db, '(matricula = ? OR lower(email) = lower(?))', c.matricula, c.email);
    anota(db, conta.id, 'conta.ativada', c.matricula);
    return { id: conta.id, matricula: conta.matricula, admin: !!conta.admin };
  });
}

/* ---------- limite de tentativas ---------- */

function freia(db, chave, limite, janela) {
  const t = agora();
  const r = db.prepare('SELECT n, ate FROM tentativas WHERE chave = ?').get(chave);
  if (!r || r.ate <= t) {
    db.prepare('INSERT INTO tentativas (chave, n, ate) VALUES (?,1,?) ON CONFLICT(chave) DO UPDATE SET n = 1, ate = excluded.ate')
      .run(chave, t + janela);
    return;
  }
  if (r.n >= limite) {
    const faltam = Math.ceil((r.ate - t) / 1000);
    throw new Recusa('muitas_tentativas', `Tentativas demais. Tente de novo em ${faltam} segundos.`, 429);
  }
  db.prepare('UPDATE tentativas SET n = n + 1 WHERE chave = ?').run(chave);
}

function liberaFreio(db, chave) {
  db.prepare('DELETE FROM tentativas WHERE chave = ?').run(chave);
}

/* ---------- entrar e sair ---------- */

async function entra(db, matricula, senha, deOnde) {
  freia(db, 'login:' + (deOnde || '?'), 20, 10 * 60 * 1000);
  if (matriculaOk(matricula)) freia(db, 'login-m:' + matricula, 10, 10 * 60 * 1000);
  const generico = new Recusa('credenciais', 'Matricula ou senha incorreta.', 401);
  if (!matriculaOk(matricula) || typeof senha !== 'string' || !senha) throw generico;

  const c = db.prepare('SELECT * FROM contas WHERE matricula = ?').get(matricula);
  // mesmo sem conta, gastar o tempo do scrypt: a resposta nao revela quem existe
  const ok = await confereSenha(senha, c ? c.senha_sal : 'x'.repeat(32), c ? c.senha_hash : crypto.randomBytes(64).toString('hex'));
  if (!c || !c.ativa || !ok) throw generico;

  liberaFreio(db, 'login-m:' + matricula);
  const token = geraToken();
  const t = agora();
  db.prepare('INSERT INTO sessoes (conta_id, tok_hash, criada_em, expira_em, vista_em) VALUES (?,?,?,?,?)')
    .run(c.id, hashToken(token), t, t + SESSAO_VALE, t);
  anota(db, c.id, 'sessao.abriu', null);
  return { token, conta: { id: c.id, matricula: c.matricula, admin: !!c.admin, email: c.email } };
}

function deSessao(db, token) {
  if (!token) return null;
  const s = db.prepare('SELECT * FROM sessoes WHERE tok_hash = ?').get(hashToken(token));
  if (!s || s.expira_em <= agora()) return null;
  const c = db.prepare('SELECT * FROM contas WHERE id = ?').get(s.conta_id);
  if (!c || !c.ativa) return null;
  db.prepare('UPDATE sessoes SET vista_em = ? WHERE id = ?').run(agora(), s.id);
  return { id: c.id, matricula: c.matricula, admin: !!c.admin, email: c.email, sessao: s.id };
}

function sai(db, token) {
  if (!token) return false;
  const n = db.prepare('DELETE FROM sessoes WHERE tok_hash = ?').run(hashToken(token)).changes;
  return n > 0;
}

/* ---------- esqueci minha senha ---------- */

/* Link novo para uma conta; os anteriores, ainda nao usados, deixam de valer. */
function novoLinkSenha(db, c, vale) {
  const token = geraToken();
  const t = agora();
  db.prepare('UPDATE senha_links SET usado_em = ? WHERE conta_id = ? AND usado_em IS NULL').run(t, c.id);
  db.prepare('INSERT INTO senha_links (conta_id, tok_hash, criado_em, expira_em) VALUES (?,?,?,?)')
    .run(c.id, hashToken(token), t, t + vale);
  return { conta: { id: c.id, matricula: c.matricula, email: c.email }, token, expira_em: t + vale };
}

/* Aceita a matricula ou o e-mail cadastrado. O mesmo e-mail pode estar em mais de uma conta: sai um link
   para cada. A resposta da tela e sempre a mesma, exista a conta ou nao; por isso, passar do limite da
   CONTA nao pode virar erro (isso contaria que ela existe): so nao sai e-mail novo, e o ultimo link que
   chegou continua valendo. */
function pedeNovaSenha(db, quem, deOnde) {
  freia(db, 'recup:' + (deOnde || '?'), 10, 60 * 60 * 1000);
  const q = typeof quem === 'string' ? quem.trim() : '';
  const contas = matriculaOk(q) ? db.prepare('SELECT * FROM contas WHERE matricula = ? AND ativa = 1').all(q)
    : emailOk(q) ? db.prepare('SELECT * FROM contas WHERE lower(email) = lower(?) AND ativa = 1').all(q) : [];
  const saem = [];
  for (const c of contas) {
    try { freia(db, 'recup-m:' + c.matricula, PEDIDOS_POR_HORA, 60 * 60 * 1000); }
    catch (e) { if (e instanceof Recusa) continue; throw e; }
    saem.push(novoLinkSenha(db, c, SENHA_LINK_VALE));
    anota(db, c.id, 'senha.link_pedido', null);
  }
  return saem;
}

/* Saida de emergencia: quem perdeu o acesso ao e-mail fala com o administrador, que gera o link e manda
   pelo WhatsApp. O administrador nunca ve nem escolhe a senha de ninguem. */
function linkSenhaDoAdmin(db, quem, id) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador pode gerar o link.', 403);
  const c = db.prepare('SELECT * FROM contas WHERE id = ? AND ativa = 1').get(id);
  if (!c) throw new Recusa('nao_achei', 'Conta nao encontrada.', 404);
  const r = novoLinkSenha(db, c, SENHA_LINK_ADMIN_VALE);
  anota(db, quem.id, 'senha.link_do_admin', c.matricula);
  return r;
}

/* ---------- WhatsApp de ajuda ---------- */

const suporte = (db) => leAjuste(db, 'suporte_whatsapp');

/* Guarda so algarismos, com o 55 na frente, que e o formato do wa.me. Vazio tira o numero. */
function poeSuporte(db, quem, numero) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador muda o WhatsApp de ajuda.', 403);
  let n = String(numero == null ? '' : numero).replace(/\D/g, '');
  if (n.length === 10 || n.length === 11) n = '55' + n;
  if (n && !/^55[1-9]\d{9,10}$/.test(n)) throw new Recusa('numero', 'Informe o numero com o DDD, por exemplo 61 99999-0000.');
  poeAjuste(db, 'suporte_whatsapp', n);
  anota(db, quem.id, n ? 'suporte.mudou' : 'suporte.tirou', null);
  return n || null;
}

function achaLinkSenha(db, token) {
  if (!token) return null;
  const l = db.prepare('SELECT * FROM senha_links WHERE tok_hash = ?').get(hashToken(token));
  if (!l || l.usado_em || l.expira_em <= agora()) return null;
  return l;
}

/* Trocar a senha derruba os links e as sessoes anteriores: um aparelho ja aberto
   em outro lugar passa a pedir login de novo. */
async function trocaSenha(db, token, senha) {
  if (typeof senha !== 'string' || senha.length < SENHA_MIN) {
    throw new Recusa('senha_curta', `A senha precisa ter pelo menos ${SENHA_MIN} caracteres.`);
  }
  if (!achaLinkSenha(db, token)) throw new Recusa('link_invalido', 'Esse link nao vale mais. Peca outro.', 410);
  const { sal, hash } = await guardaSenha(senha);
  return emTransacao(db, () => {
    const l = achaLinkSenha(db, token);
    if (!l) throw new Recusa('link_invalido', 'Esse link nao vale mais. Peca outro.', 410);
    const t = agora();
    db.prepare('UPDATE contas SET senha_hash = ?, senha_sal = ?, senha_em = ?, ativa = 1 WHERE id = ?')
      .run(hash, sal, t, l.conta_id);
    db.prepare('UPDATE senha_links SET usado_em = ? WHERE conta_id = ? AND usado_em IS NULL').run(t, l.conta_id);
    db.prepare('DELETE FROM sessoes WHERE conta_id = ?').run(l.conta_id);
    liberaFreio(db, 'login-m:' + (db.prepare('SELECT matricula FROM contas WHERE id = ?').get(l.conta_id) || {}).matricula);
    anota(db, l.conta_id, 'senha.trocada', null);
    const c = db.prepare('SELECT id, matricula, admin FROM contas WHERE id = ?').get(l.conta_id);
    return { id: c.id, matricula: c.matricula, admin: !!c.admin };
  });
}

/* ---------- a propria conta: levar os dados e apagar ---------- */

const lido = (t) => { if (t == null) return null; try { return JSON.parse(t); } catch (_) { return t; } };

/* Tudo o que a pessoa guardou, em um arquivo so. Senha, sessoes e links ficam de fora. */
function meusDados(db, conta) {
  const c = db.prepare('SELECT matricula, email, nome, criada_em FROM contas WHERE id = ?').get(conta.id);
  const linhas = (sql) => db.prepare(sql).all(conta.id).map(({ conta_id, ...x }) => x);
  return {
    app: 'cAirtinhas', arquivo: 'meus-dados', gerado_em: new Date().toISOString(),
    conta: { matricula: c.matricula, email: c.email, nome: c.nome, criada_em: new Date(c.criada_em).toISOString() },
    dias: linhas('SELECT * FROM dias WHERE conta_id = ? ORDER BY data').map((x) => ({ ...x, srp: lido(x.srp), extra: lido(x.extra) })),
    meses: linhas('SELECT * FROM meses WHERE conta_id = ? ORDER BY ym').map((x) => ({ ...x, meta: lido(x.meta) })),
    documentos: linhas('SELECT * FROM documentos WHERE conta_id = ? ORDER BY chave').map((x) => ({ ...x, valor: lido(x.valor) })),
    lembretes: linhas('SELECT conta_id, dispara_em, estado, criado_em FROM lembretes WHERE conta_id = ? ORDER BY criado_em'),
  };
}

/* Confere tudo antes de apagar: senha certa, a palavra escrita e nao ser o administrador. */
async function confereApagar(db, conta, senha, confirma) {
  if (conta.admin) throw new Recusa('admin', 'A conta do administrador nao pode ser apagada por aqui: sem ela, ninguem convida nem ajuda os outros.', 403);
  if (String(confirma || '').trim().toUpperCase() !== 'EXCLUIR') throw new Recusa('confirma', 'Escreva EXCLUIR para confirmar.');
  freia(db, 'apagar:' + conta.id, 5, 10 * 60 * 1000);
  const c = db.prepare('SELECT senha_sal, senha_hash FROM contas WHERE id = ?').get(conta.id);
  if (!c || typeof senha !== 'string' || !(await confereSenha(senha, c.senha_sal, c.senha_hash))) {
    throw new Recusa('credenciais', 'Senha incorreta. Nada foi apagado.', 403);
  }
}

/* Apaga a conta e tudo o que e dela, de uma vez: ou sai tudo, ou nao sai nada.
   As tabelas sao procuradas no proprio banco (as que tem conta_id), para uma tabela criada amanha nao
   ficar esquecida. Do gasto com a IA fica so o valor, sem dono: ele conta no limite do mes de todos. */
function apagaConta(db, id) {
  return emTransacao(db, () => {
    const c = db.prepare('SELECT * FROM contas WHERE id = ?').get(id);
    if (!c) throw new Recusa('nao_achei', 'Conta nao encontrada.', 404);
    if (c.admin) throw new Recusa('admin', 'A conta do administrador nao pode ser apagada por aqui.', 403);
    db.prepare('UPDATE assistente_reservas SET conta_id = 0 WHERE conta_id = ?').run(id);
    const tabelas = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((t) => t.name)
      .filter((t) => db.prepare(`PRAGMA table_info("${t}")`).all().some((k) => k.name === 'conta_id'));
    for (const t of tabelas) db.prepare(`DELETE FROM "${t}" WHERE conta_id = ?`).run(id);
    // convites antigos com a matricula, ou so com o e-mail, desta pessoa
    db.prepare(`DELETE FROM convites WHERE matricula = ? OR (matricula = '' AND lower(email) = lower(?) AND estado IN ('usado','cancelado'))`)
      .run(c.matricula, c.email);
    // o registro do que aconteceu fica, sem dizer de quem era
    db.prepare('DELETE FROM registro WHERE quem = ?').run(id);
    db.prepare('UPDATE registro SET detalhe = NULL WHERE detalhe = ? OR lower(detalhe) = lower(?)').run(c.matricula, c.email);
    for (const k of ['login-m:' + c.matricula, 'recup-m:' + c.matricula, 'apagar:' + id]) liberaFreio(db, k);
    poeAjuste(db, 'ultima_conta', Math.max(id, proximoId(db) - 1));
    db.prepare('DELETE FROM contas WHERE id = ?').run(id);
    anota(db, null, 'conta.apagada', null);
    return true;
  });
}

function listaContas(db, quem) {
  if (!quem || !quem.admin) throw new Recusa('sem_permissao', 'Somente o administrador ve os usuarios.', 403);
  const contas = db.prepare(
    'SELECT id, matricula, email, admin, ativa, criada_em FROM contas ORDER BY criada_em'
  ).all();
  return { contas, vagas: contaVagas(db) };
}

module.exports = {
  VAGAS, CONVITE_VALE, SENHA_LINK_VALE, SENHA_LINK_ADMIN_VALE, PEDIDOS_POR_HORA, SESSAO_VALE, SENHA_MIN, Recusa,
  matriculaOk, emailOk, geraToken, hashToken, guardaSenha, confereSenha,
  contaVagas, varreVencidos, criaAdmin,
  convida, renova, cancela, listaConvites, achaConvite, pedeConfirmacao, achaConfirmacao, ativa,
  entra, deSessao, sai, pedeNovaSenha, achaLinkSenha, trocaSenha, listaContas,
  linkSenhaDoAdmin, suporte, poeSuporte, meusDados, confereApagar, apagaConta,
  freia, liberaFreio,
};
