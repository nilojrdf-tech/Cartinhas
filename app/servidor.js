'use strict';
/* Servidor do cAirtinhas: Node.js puro, SQLite embutido, nenhuma dependencia de npm.
   Roda igual no computador (para testar) e no contentor do EasyPanel.

   Para subir aqui:   node servidor.js
   Para os testes:    cria({ arquivo: ':memory:', porta: 0 }) */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const banco = require('./lib/banco');
const contas = require('./lib/contas');
const ponto = require('./lib/ponto');
const correio = require('./lib/correio');
const lembretes = require('./lib/lembretes');
const feriasServico = require('./lib/ferias-servico');
const assistenteCusto = require('./lib/assistente-custo');
const { criaAssistente } = require('./lib/assistente');
const devLeitura = require('./lib/dev-leitura');
const devPedido = require('./lib/dev-pedido');
const empurra = require('./lib/empurra');
const { criaDeploy } = require('./lib/deploy');

const { Recusa } = contas;
const WEB = path.join(__dirname, 'web');
const ARQUIVO_GRANDE = 2 * 1024 * 1024;

const TIPOS_ARQUIVO = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.gz': 'application/gzip',
};

/* ---------- ajudantes de requisicao ---------- */

function decodifica(s) {
  try { return decodeURIComponent(s); } catch (_) { return s; }
}

function biscoitos(req) {
  const linha = req.headers.cookie || '';
  const fora = {};
  for (const p of linha.split(';')) {
    const i = p.indexOf('=');
    if (i < 0) continue;
    fora[p.slice(0, i).trim()] = decodifica(p.slice(i + 1).trim());
  }
  return fora;
}

function corpoJson(req, limite = 1024 * 1024) {
  return new Promise((ok, erro) => {
    let n = 0;
    const partes = [];
    req.on('data', (p) => {
      n += p.length;
      if (n > limite) { erro(new Recusa('grande', 'Envio grande demais.', 413)); req.destroy(); return; }
      partes.push(p);
    });
    req.on('end', () => {
      if (!partes.length) return ok({});
      try { ok(JSON.parse(Buffer.concat(partes).toString('utf8'))); }
      catch (_) { erro(new Recusa('json', 'Corpo da requisicao invalido.', 400)); }
    });
    req.on('error', erro);
  });
}

function deOnde(req) {
  // Atras do Traefik o endereco real vem no cabecalho; sem ele, usa o soquete.
  // O ultimo endereco da lista e o que o proxy mais proximo viu; o primeiro quem chama pode inventar.
  const f = String(req.headers['x-forwarded-for'] || '').split(',').pop().trim();
  return f || (req.socket && req.socket.remoteAddress) || '?';
}

/* ---------- servidor ---------- */

function cria(op = {}) {
  const cfg = {
    porta: op.porta != null ? op.porta : Number(process.env.CARTINHAS_PORTA || 8080),
    dados: op.dados || process.env.CARTINHAS_DADOS || path.join(__dirname, 'dados'),
    arquivo: op.arquivo || null,
    endereco: (op.endereco || process.env.CARTINHAS_ENDERECO || '').replace(/\/+$/, ''),
    adminMatricula: op.adminMatricula || process.env.CARTINHAS_ADMIN_MATRICULA || '',
    adminEmail: op.adminEmail || process.env.CARTINHAS_ADMIN_EMAIL || '',
    /* assistente de ferias: desligado ate CARTINHAS_IA_LIGADA=1 e a chave estar em /etc/cartinhas.env */
    iaLigada: op.iaLigada != null ? !!op.iaLigada : process.env.CARTINHAS_IA_LIGADA === '1',
    iaChave: op.iaChave || process.env.CARTINHAS_IA_CHAVE || '',
    iaModelo: op.iaModelo || process.env.CARTINHAS_IA_MODELO || 'gemini-3.8-live',
    iaVoz: op.iaVoz || process.env.CARTINHAS_IA_VOZ || 'Charon',
    /* a conversa por voz so abre com CARTINHAS_IA_VOZ_LIGADA=1 (a fase 5 se prova antes de ir para todos) */
    iaVozLigada: op.iaVozLigada != null ? !!op.iaVozLigada : process.env.CARTINHAS_IA_VOZ_LIGADA === '1',
    iaOrcamentoUsd: op.iaOrcamentoUsd != null ? op.iaOrcamentoUsd : Number(process.env.CARTINHAS_IA_ORCAMENTO_USD || 5),
    /* so os testes encurtam: quanto tempo sem nenhum sinal de conversa antes de encerrar (padrao 100 s) */
    iaInativoMs: op.iaInativoMs || 0,
    iaEndereco: op.iaEndereco || '',
    /* modo Desenvolvimento do globo (so o administrador): a chave do GitHub abre issues; sem ela, so "Copiar" */
    /* ajuda com as despesas de IA: a chave Pix (so no servidor, nunca no codigo publico) e a cotacao usada para mostrar o gasto em reais */
    pixChave: op.pixChave != null ? op.pixChave : (process.env.CARTINHAS_PIX_CHAVE || '').trim(),
    dolarReais: op.dolarReais != null ? op.dolarReais : (Number(process.env.CARTINHAS_DOLAR_REAIS) > 0 ? Number(process.env.CARTINHAS_DOLAR_REAIS) : 6),
    devLigado: op.devLigado != null ? !!op.devLigado : process.env.CARTINHAS_DEV_LIGADO === '1',
    devGithubToken: op.devGithubToken != null ? op.devGithubToken : (process.env.CARTINHAS_GITHUB_TOKEN || ''),
    devRepo: op.devRepo || process.env.CARTINHAS_GITHUB_REPO || 'nilojrdf-tech/Cartinhas',
    devGithubEndereco: op.devGithubEndereco || 'https://api.github.com',
  };
  const arquivo = cfg.arquivo || path.join(cfg.dados, 'cartinhas.sqlite');
  const db = banco.abre(arquivo);
  const deploy = criaDeploy({ ligado: op.deployLigado != null ? !!op.deployLigado : process.env.CARTINHAS_DEPLOY_LIGADO === '1', arquivo: op.deployArquivo, iniciar: op.deployIniciar });
  const feriasSrv = feriasServico.criaServico({ db, ...(op.agoraFerias ? { agora: op.agoraFerias } : {}) });
  /* matriculas e e-mails cadastrados: o filtro do modo Desenvolvimento os tira de erros e pedidos */
  const extrasPessoais = () => { try { return db.prepare('SELECT matricula, email FROM contas').all().flatMap((c) => [c.matricula, c.email]).filter(Boolean); } catch (_) { return []; } };
  const errosGuardados = op.guardaErros === false ? null : devLeitura.guardaErros();
  const leitura = devLeitura.criaLeitura({ raiz: op.devRaiz || path.resolve(__dirname, '..'), pastaDados: cfg.dados, erros: errosGuardados ? errosGuardados.lista : () => [], extrasPessoais });
  const assistente = criaAssistente({ db, cfg, ferias: feriasSrv, dev: { leitura, extrasPessoais } });

  const correioCfg = op.correio || {
    modo: process.env.CARTINHAS_EMAIL_MODO || 'arquivo',
    host: process.env.CARTINHAS_SMTP_HOST || '',
    porta: process.env.CARTINHAS_SMTP_PORTA || 587,
    usuario: process.env.CARTINHAS_SMTP_USUARIO || '',
    senha: process.env.CARTINHAS_SMTP_SENHA || '',
    remetente: process.env.CARTINHAS_REMETENTE || 'cartinhas@localhost',
    de: process.env.CARTINHAS_REMETENTE_NOME || `cAirtinhas <${process.env.CARTINHAS_REMETENTE || 'cartinhas@localhost'}>`,
    ehlo: process.env.CARTINHAS_SMTP_EHLO || 'cartinhas',
    pasta: path.join(cfg.dados, 'mensagens'),
  };
  const postal = op.postal || correio.criaCorreio(correioCfg);
  lembretes.prepara(db);

  // Conta inicial do administrador, se as variaveis disserem qual e.
  if (cfg.adminMatricula && cfg.adminEmail) {
    const ja = db.prepare('SELECT id FROM contas WHERE matricula = ?').get(cfg.adminMatricula);
    if (!ja) {
      try { contas.criaAdmin(db, cfg.adminMatricula, cfg.adminEmail); }
      catch (e) { console.error('Nao consegui criar a conta do administrador:', e.message); }
    }
  }

  const base = () => cfg.endereco || `http://localhost:${servidor.address() ? servidor.address().port : cfg.porta}`;
  const seguro = () => /^https:/i.test(cfg.endereco);

  function responde(res, codigo, dado, cab) {
    const corpo = Buffer.from(JSON.stringify(dado), 'utf8');
    res.writeHead(codigo, {
      'content-type': 'application/json; charset=utf-8',
      'content-length': corpo.length,
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      ...(cab || {}),
    });
    res.end(corpo);
  }

  /* Convite so com o e-mail: o link para criar a senha vai direto pelo e-mail. Devolve se foi enviado. */
  async function mandaConvite(c) {
    if (!c.tokenMail) return false;
    const t = correio.textos.confirmacao(base(), c.tokenMail);
    try { await postal.envia({ para: c.email, assunto: t.assunto, corpo: t.corpo }); return true; }
    catch (e) { console.error('Falha ao enviar convite:', e.message); return false; }
  }

  function poeSessao(res, token) {
    const p = ['cs=' + encodeURIComponent(token), 'Path=/', 'HttpOnly', 'SameSite=Lax',
      'Max-Age=' + Math.floor(contas.SESSAO_VALE / 1000)];
    if (seguro()) p.push('Secure');
    res.setHeader('set-cookie', p.join('; '));
  }

  function tiraSessao(res) {
    const p = ['cs=', 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
    if (seguro()) p.push('Secure');
    res.setHeader('set-cookie', p.join('; '));
  }

  function quem(req) {
    return contas.deSessao(db, biscoitos(req).cs);
  }

  function exigeConta(req) {
    const c = quem(req);
    if (!c) throw new Recusa('sem_sessao', 'Entre com sua matricula e senha.', 401);
    return c;
  }

  /* Um cabecalho proprio em toda escrita: um formulario de outro site nao consegue
     mandar cabecalho, entao nao consegue agir pela sessao de quem estiver logado. */
  function exigeCabecalho(req) {
    if (req.headers['x-cartinhas'] !== '1') {
      throw new Recusa('sem_cabecalho', 'Requisicao recusada.', 400);
    }
  }

  async function estatico(req, res, caminho) {
    let rel = caminho === '/' ? 'index.html' : caminho.replace(/^\/+/, '');
    // o cAirtinhas completo, o mesmo do computador, gravando nesta conta (montar-computador.cjs)
    if (rel.replace(/\/+$/, '') === 'computador') rel = 'computador.html';
    // telas do aplicativo: todas abrem a mesma pagina
    if (['entrar', 'senha-nova', 'convite', 'usuarios', 'mes', 'esqueci', 'conta'].includes(rel.split('/')[0])) rel = 'index.html';
    const alvo = path.join(WEB, rel);
    if (!alvo.startsWith(WEB + path.sep) && alvo !== path.join(WEB, 'index.html')) {
      return responde(res, 403, { erro: 'caminho' });
    }
    // arquivo grande (o modelo da chamada por voz, ~32 MB) vai em fluxo: ler tudo para a memória, a cada pedido,
    // estouraria o limite do serviço
    try {
      const st = await fs.promises.stat(alvo);
      if (st.isFile() && st.size > ARQUIVO_GRANDE) {
        res.writeHead(200, {
          'content-type': TIPOS_ARQUIVO[path.extname(alvo).toLowerCase()] || 'application/octet-stream',
          'content-length': st.size, 'cache-control': 'public, max-age=86400',
          'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex, nofollow',
        });
        if (req.method === 'HEAD') return res.end();
        const fluxo = fs.createReadStream(alvo);
        fluxo.on('error', () => res.destroy());
        res.on('close', () => fluxo.destroy());
        return void fluxo.pipe(res);
      }
    } catch (_) { /* nao existe: segue o caminho normal */ }
    let dado;
    try { dado = await fs.promises.readFile(alvo); }
    catch (_) {
      if (rel.startsWith('api/')) return responde(res, 404, { erro: 'nao_achei' });
      try { dado = await fs.promises.readFile(path.join(WEB, 'index.html')); rel = 'index.html'; }
      catch (__) { return responde(res, 404, { erro: 'nao_achei' }); }
    }
    const ext = path.extname(rel).toLowerCase();
    const cab = {
      'content-type': TIPOS_ARQUIVO[ext] || 'application/octet-stream',
      'content-length': dado.length,
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'x-robots-tag': 'noindex, nofollow',
    };
    if (ext === '.html') {
      cab['cache-control'] = 'no-cache';
      cab['permissions-policy'] = 'microphone=(self)';      // o microfone so para esta pagina (voz do assistente)
      cab['content-security-policy'] =
        "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; " +
        "style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' " + (cfg.endereco || 'http://' + (/^[A-Za-z0-9.:\[\]-]{1,100}$/.test(req.headers.host || '') ? req.headers.host : 'localhost')).replace(/^http/, 'ws') + "; " +
        "base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
    } else {
      cab['cache-control'] = 'public, max-age=300';
    }
    res.writeHead(200, cab);
    res.end(req.method === 'HEAD' ? undefined : dado);
  }

  async function roteia(req, res, url) {
    const p = url.pathname;
    const m = req.method;
    const GET = m === 'GET' || m === 'HEAD';

    if (p === '/api/saude') {
      const v = contas.contaVagas(db);
      return responde(res, 200, { ok: true, vagas: v, versao: 1 });
    }

    if (p === '/api/eu') {
      const c = quem(req);
      if (!c) return responde(res, 200, { entrou: false });
      const nome = db.prepare('SELECT nome FROM contas WHERE id = ?').get(c.id).nome;
      return responde(res, 200, {
        entrou: true,
        conta: { matricula: c.matricula, admin: c.admin, email: c.email, nome },
      });
    }

    if (p === '/api/entrar' && m === 'POST') {
      exigeCabecalho(req);
      const b = await corpoJson(req);
      const r = await contas.entra(db, b.matricula, b.senha, deOnde(req));
      poeSessao(res, r.token);
      return responde(res, 200, { entrou: true, conta: { matricula: r.conta.matricula, admin: r.conta.admin } });
    }

    if (p === '/api/sair' && m === 'POST') {
      exigeCabecalho(req);
      { const c = quem(req); if (c) assistente.fechaConta(c.id, 'saiu'); }
      contas.sai(db, biscoitos(req).cs);
      tiraSessao(res);
      return responde(res, 200, { entrou: false });
    }

    /* ----- convite ----- */

    if (p === '/api/convite/abrir' && m === 'POST') {
      exigeCabecalho(req);
      const b = await corpoJson(req);
      contas.freia(db, 'convite:' + deOnde(req), 20, 60 * 60 * 1000);
      const r = contas.pedeConfirmacao(db, b.token, b.matricula, b.email);
      const t = correio.textos.confirmacao(base(), r.tokenMail);
      await postal.envia({ para: r.email, assunto: t.assunto, corpo: t.corpo });
      // o e-mail nao volta inteiro para a tela: so o bastante para a pessoa se achar
      return responde(res, 200, { enviado: true, dica: disfarca(r.email) });
    }

    if (p.startsWith('/api/convite/') && GET) {
      const t = decodifica(p.slice('/api/convite/'.length));
      const c = contas.achaConvite(db, t);
      return responde(res, c ? 200 : 410, c ? { vale: true, pedeEmail: !c.email } : { vale: false, erro: 'convite_invalido' });
    }

    /* ----- senha ----- */

    if (p === '/api/recuperar' && m === 'POST') {
      exigeCabecalho(req);
      const b = await corpoJson(req);
      // sem esperar o envio: a demora do e-mail tambem contaria que a conta existe
      for (const r of contas.pedeNovaSenha(db, b.quem || b.matricula, deOnde(req))) {
        const t = correio.textos.recuperacao(base(), r.token, Math.round(contas.SENHA_LINK_VALE / 60000), r.conta.matricula);
        postal.envia({ para: r.conta.email, assunto: t.assunto, corpo: t.corpo })
          .catch((e) => console.error('Falha ao enviar recuperacao:', e.message));
      }
      // a resposta e igual exista a conta ou nao
      return responde(res, 200, { pedido: true });
    }

    /* WhatsApp de ajuda: aparece na tela "Esqueci minha senha", para quem perdeu o acesso ao e-mail */
    if (p === '/api/suporte' && GET) return responde(res, 200, { whatsapp: contas.suporte(db) });
    if (p === '/api/suporte' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 1024);
      return responde(res, 200, { whatsapp: contas.poeSuporte(db, eu, b.whatsapp) });
    }

    /* ----- a propria conta ----- */

    if (p === '/api/conta/dados' && GET) {
      const eu = exigeConta(req);
      return responde(res, 200, contas.meusDados(db, eu), { 'content-disposition': 'attachment; filename="cairtinhas-meus-dados.json"' });
    }

    if (p === '/api/conta/apagar' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 4096);
      await contas.confereApagar(db, eu, b.senha, b.confirma);
      assistente.fechaConta(eu.id, 'conta_apagada');   // antes: ao fechar, a conversa ainda grava o gasto dela
      contas.apagaConta(db, eu.id);
      testes.delete(eu.id);
      tiraSessao(res);
      return responde(res, 200, { apagada: true });
    }

    if (p.startsWith('/api/link/') && GET) {
      const t = decodifica(p.slice('/api/link/'.length));
      const conv = contas.achaConfirmacao(db, t);
      if (conv) return responde(res, 200, { vale: true, tipo: 'convite', matricula: conv.matricula, pedeMatricula: !conv.matricula });
      const lnk = contas.achaLinkSenha(db, t);
      if (lnk) {
        const c = db.prepare('SELECT matricula FROM contas WHERE id = ?').get(lnk.conta_id);
        return responde(res, 200, { vale: true, tipo: 'recuperacao', matricula: c.matricula });
      }
      return responde(res, 410, { vale: false, erro: 'link_invalido' });
    }

    if (p === '/api/senha-nova' && m === 'POST') {
      exigeCabecalho(req);
      const b = await corpoJson(req);
      let conta = null;
      if (contas.achaConfirmacao(db, b.token)) conta = await contas.ativa(db, b.token, b.senha, b.matricula);
      else if (contas.achaLinkSenha(db, b.token)) conta = await contas.trocaSenha(db, b.token, b.senha);
      else throw new Recusa('link_invalido', 'Esse link nao vale mais. Peca outro.', 410);
      return responde(res, 200, { pronto: true, matricula: conta.matricula });
    }

    /* ----- administracao ----- */

    if (p === '/api/deploy' && (GET || m === 'POST')) {
      const eu = exigeConta(req);
      if (!eu.admin || (cfg.adminMatricula && eu.matricula !== cfg.adminMatricula)) throw new Recusa('proibido', 'Somente o administrador pode publicar.', 403);
      if (m === 'POST') {
        exigeCabecalho(req);
        const resultado = await deploy.publica();
        return responde(res, resultado.http || 202, resultado);
      }
      return responde(res, 200, deploy.estado());
    }

    if (p === '/api/usuarios' && GET) {
      return responde(res, 200, contas.listaContas(db, exigeConta(req)));
    }

    if (p === '/api/convites' && GET) {
      return responde(res, 200, contas.listaConvites(db, exigeConta(req)));
    }

    if (p === '/api/convites' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req);
      const c = contas.convida(db, eu, b.matricula, b.email, b.canal, b.nome);
      return responde(res, 201, {
        id: c.id, matricula: c.matricula, email: c.email, nome: c.nome, trocados: c.trocados, expiraEm: c.expira_em, enviado: await mandaConvite(c),
        link: `${base()}/convite#${c.token}`,
        whatsapp: linkWhatsapp(base(), c.token, !c.email),
      });
    }

    let mm = /^\/api\/contas\/(\d+)\/link-senha$/.exec(p);
    if (mm && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const r = contas.linkSenhaDoAdmin(db, eu, Number(mm[1]));
      const link = `${base()}/senha-nova#${r.token}`;
      const t = correio.textos.linkDoAdmin(base());
      postal.envia({ para: r.conta.email, assunto: t.assunto, corpo: t.corpo })
        .catch((e) => console.error('Falha ao avisar do link de senha:', e.message));
      return responde(res, 200, { matricula: r.conta.matricula, link, expiraEm: r.expira_em,
        whatsapp: 'https://wa.me/?text=' + encodeURIComponent('Oi! Este e o link para voce criar uma senha nova no cAirtinhas: ' +
          link + '\n\nEle vale 1 hora e so funciona uma vez. Nao repasse para ninguem.') });
    }

    mm = /^\/api\/convites\/(\d+)\/(renovar|cancelar)$/.exec(p);
    if (mm && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const id = Number(mm[1]);
      if (mm[2] === 'cancelar') return responde(res, 200, contas.cancela(db, eu, id));
      const c = contas.renova(db, eu, id);
      return responde(res, 200, {
        id: c.id, matricula: c.matricula, expiraEm: c.expira_em, enviado: await mandaConvite(c),
        link: `${base()}/convite#${c.token}`,
        whatsapp: linkWhatsapp(base(), c.token, !c.email),
      });
    }

    if (p === '/api/teste-email' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      if (!eu.admin) throw new Recusa('sem_permissao', 'Somente o administrador manda o teste.', 403);
      const b = await corpoJson(req);
      if (b.para && !contas.emailOk(b.para)) throw new Recusa('email', 'E-mail invalido.');
      const t = correio.textos.teste(base());
      const r = await postal.envia({ para: b.para || eu.email, assunto: t.assunto, corpo: t.corpo });
      return responde(res, 200, { enviado: true, modo: r.modo, para: r.para });
    }

    /* ----- ponto ----- */

    if (p === '/api/meses' && GET) {
      const eu = exigeConta(req);
      return responde(res, 200, { meses: ponto.meses(db, eu.id) });
    }

    mm = /^\/api\/mes\/(\d{4}-\d{2})$/.exec(p);
    if (mm && GET) {
      const eu = exigeConta(req);
      return responde(res, 200, ponto.mes(db, eu.id, mm[1]));
    }

    if (p === '/api/dias' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 4 * 1024 * 1024);
      const r = ponto.grava(db, eu, b);
      return responde(res, r.conflitos.length ? 409 : 200, r);
    }

    /* ----- documentos da conta (hoje: a Programacao de Ferias do computador) ----- */

    mm = /^\/api\/doc\/([a-z]+)$/.exec(p);
    if (mm && GET) {
      const eu = exigeConta(req);
      return responde(res, 200, ponto.doc(db, eu.id, mm[1]));
    }
    if (mm && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 512 * 1024);
      const r = ponto.gravaDoc(db, eu, mm[1], b);
      return responde(res, r.conflito ? 409 : 200, r);
    }

    /* ----- ferias: simulacao com o mesmo motor da pagina (contrato ferias/1; nada aqui grava) ----- */

    mm = /^\/api\/ferias\/v1\/(situacao|propor|aceitar|buscar|validar)$/.exec(p);
    if (mm && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 4 * 1024);
      return responde(res, 200, await feriasSrv.executa(eu, mm[1], b));
    }

    /* ----- assistente de ferias: estado, consentimento e bilhete do WebSocket ----- */

    if (p === '/api/assistente' && GET) {
      const eu = exigeConta(req);
      return responde(res, 200, assistente.estado(eu.id, eu));
    }
    if (p === '/api/assistente/consentimento' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 1024);
      const r = assistenteCusto.aceita(db, eu.id, { versao: b.versao, texto: b.texto === true, voz: b.voz === true });
      if (r.erro) throw new Recusa(r.erro, r.recado, 400);
      return responde(res, 200, assistente.estado(eu.id, eu));
    }
    if (p === '/api/assistente/consentimento' && m === 'DELETE') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      assistenteCusto.revoga(db, eu.id);
      assistente.fechaConta(eu.id, 'revogou');
      return responde(res, 200, assistente.estado(eu.id, eu));
    }
    if (p === '/api/assistente/bilhete' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      if (!assistente.ligado()) throw new Recusa('desligado', 'O assistente está desligado.', 404);
      if (!assistenteCusto.consentimento(db, eu.id)) throw new Recusa('sem_consentimento', 'Aceite o aviso do assistente antes de conversar.', 403);
      const bilhete = assistente.bilhete(eu);
      if (!bilhete) throw new Recusa('ocupado', 'Muitos pedidos agora. Tente de novo.', 503);
      return responde(res, 200, { bilhete });
    }

    /* ----- modo Desenvolvimento do globo: o envio do pedido (so por um toque do administrador) ----- */

    if (p === '/api/dev/pedido' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      if (!eu.admin || !assistente.ligado() || !cfg.devLigado) throw new Recusa('sem_permissao', 'Somente o administrador envia pedidos.', 403);
      const b = await corpoJson(req, 64 * 1024);
      try {
        const r = await devPedido.criaIssue({ token: cfg.devGithubToken, repo: cfg.devRepo, titulo: b.titulo, corpo: b.corpo, extras: extrasPessoais(), fetch: op.fetchGithub || fetch, endereco: cfg.devGithubEndereco });
        try { banco.anota(db, eu.id, 'assistente.dev.enviado', String(r.numero)); } catch (_) { /* so registro */ }
        return responde(res, 200, r);
      } catch (e) {
        if (e.codigo) throw new Recusa(e.codigo, e.recado, e.status || 502);
        throw e;
      }
    }

    /* ----- lembrete para bater o ponto ----- */

    if (p === '/api/lembretes' && GET) {
      return responde(res, 200, lembretes.resumo(db, exigeConta(req)));
    }
    if (p === '/api/lembretes' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      return responde(res, 201, lembretes.cria(db, eu, await corpoJson(req, 4096)));
    }
    if (p === '/api/lembretes/aparelho' && (m === 'POST' || m === 'DELETE')) {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req, 8192);
      return responde(res, 200, m === 'POST' ? lembretes.guardaAparelho(db, eu, b) : lembretes.tiraAparelho(db, eu, b.endpoint));
    }
    if (p === '/api/lembretes/teste' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const ult = testes.get(eu.id) || 0;
      if (Date.now() - ult < 20000) throw new Recusa('teste_cedo', 'Espere alguns segundos para testar de novo.', 429);
      testes.set(eu.id, Date.now());
      return responde(res, 200, await lembretes.testa(db, eu, meios));
    }
    mm = /^\/api\/lembretes\/([A-Za-z0-9_-]{8,40})(\/adiar|\/feito)?$/.exec(p);
    if (mm && mm[2] && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      return responde(res, 200, mm[2] === '/feito' ? lembretes.conclui(db, eu, mm[1]) : lembretes.adia(db, eu, mm[1]));
    }
    if (mm && !mm[2] && m === 'DELETE') {
      exigeCabecalho(req);
      return responde(res, 200, lembretes.cancela(db, exigeConta(req), mm[1]));
    }

    if (p === '/api/feriados' && GET) {
      return responde(res, 200, { feriados: ponto.feriados(db) });
    }

    if (p === '/api/feriados' && m === 'POST') {
      exigeCabecalho(req);
      const eu = exigeConta(req);
      const b = await corpoJson(req);
      return responde(res, 200, ponto.poeFeriado(db, eu, b.data, b.nome, b.tipo));
    }

    if (p.startsWith('/api/')) return responde(res, 404, { erro: 'nao_achei' });

    if (p === '/robots.txt') {
      const txt = 'User-agent: *\nDisallow: /\n';
      res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'content-length': txt.length });
      return res.end(txt);
    }

    if (!GET) return responde(res, 405, { erro: 'metodo' });
    return estatico(req, res, p);
  }

  const servidor = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    roteia(req, res, url).catch((e) => {
      if (e instanceof Recusa) {
        return responde(res, e.http, { erro: e.codigo, recado: e.recado, ...(e.extra || {}) });
      }
      console.error('Erro em', req.method, url.pathname, '-', e && e.message);
      try { responde(res, 500, { erro: 'interno', recado: 'Deu problema aqui no servidor.' }); } catch (_) {}
    });
  });

  servidor.on('upgrade', (req, socket, cabeca) => {
    let url;
    try { url = new URL(req.url, 'http://x'); } catch (_) { socket.destroy(); return; }
    if (url.pathname !== '/api/assistente/ao-vivo') { socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n'); return; }
    const origem = cfg.endereco || `http://${req.headers.host}`;
    assistente.upgrade(req, socket, cabeca, quem(req), url.searchParams.get('b'), [origem]);
  });

  servidor.headersTimeout = 20000;
  servidor.requestTimeout = 60000;

  /* Lembretes: a cada 5 segundos, avisa o que venceu. Uma passada de cada vez. */
  const meios = {
    empurra: op.empurra || ((a, dado, ch, o) => empurra.envia(a, dado, ch, { ...o, contato: 'mailto:' + (cfg.adminEmail || correioCfg.remetente || 'cartinhas@localhost') })),
    email: async (conta, quando, fuso) => {
      const t = correio.textos.lembrete(base(), lembretes.hora(quando, fuso));
      await postal.envia({ para: conta.email, assunto: t.assunto, corpo: t.corpo });
    },
  };
  const testes = new Map();      // "Testar o aviso": no maximo um a cada 20 segundos por conta
  let passando = false;
  async function passaLembretes(agora) {
    if (passando) return 0;
    passando = true;
    try { return await lembretes.passada(db, meios, agora); }
    catch (e) { console.error('Erro nos lembretes:', e && e.message); return 0; }
    finally { passando = false; }
  }
  const relogio = setInterval(() => { passaLembretes(); }, 5 * 1000);
  relogio.unref();

  const limpeza = setInterval(() => { try { contas.varreVencidos(db); } catch (_) {} }, 10 * 60 * 1000);
  limpeza.unref();

  return {
    servidor, db, cfg, postal, passaLembretes, assistente,
    endereco: base,
    escuta: () => new Promise((ok) => servidor.listen(cfg.porta, () => ok(servidor.address().port))),
    fecha: () => new Promise((ok) => { assistente.fechaTudo(); if (errosGuardados) errosGuardados.solta(); feriasSrv.fecha(); clearInterval(limpeza); clearInterval(relogio); servidor.close(() => { try { db.close(); } catch (_) {} ok(); }); }),
  };
}

function disfarca(email) {
  const [a, b] = String(email).split('@');
  if (!b) return '***';
  const ini = a.slice(0, 1);
  return `${ini}${'*'.repeat(Math.max(2, a.length - 1))}@${b}`;
}

function linkWhatsapp(base, token, pedeEmail) {
  const texto =
    'Oi! Fiz um convite para voce usar o cAirtinhas, que mostra o seu banco de horas a partir do ' +
    'Relatorio Espelho de Ponto do SRP.\n\n' +
    `Abra este link e informe a sua matricula${pedeEmail ? ' e o seu e-mail' : ''}: ${base}/convite#${token}\n\n` +
    'Depois chega um e-mail para voce criar a sua senha. O convite vale 48 horas.';
  return 'https://wa.me/?text=' + encodeURIComponent(texto);
}

module.exports = { cria, disfarca, linkWhatsapp };

if (require.main === module) {
  const app = cria();
  app.escuta().then((porta) => {
    console.log(`cAirtinhas no ar na porta ${porta} · banco em ${app.cfg.arquivo || path.join(app.cfg.dados, 'cartinhas.sqlite')} · e-mail em modo ${app.postal.modo}`);
    if (!app.cfg.endereco) console.log('Aviso: CARTINHAS_ENDERECO nao definido; os links dos e-mails vao sair com localhost.');
  });
  for (const sinal of ['SIGINT', 'SIGTERM']) {
    process.on(sinal, () => { app.fecha().then(() => process.exit(0)); });
  }
}
