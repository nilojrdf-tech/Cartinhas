'use strict';
/* Esqueci minha senha (por matricula, por e-mail e com a ajuda do administrador) e apagar a propria conta.
   Sobe o servidor de verdade, com banco em memoria e e-mail de teste. Os dados sao inventados.

   Rodar:  node testes/conta.test.js */

const assert = require('node:assert');
const { cria } = require('../servidor');
const custo = require('../lib/assistente-custo');

const ADMIN = { matricula: '12345678', email: 'admin@exemplo.test' };
const ANA = { matricula: '00000123', email: 'ana@exemplo.test', senha: 'senha-da-ana-1' };
const BIA = { matricula: '00000456', email: 'bia@exemplo.test', senha: 'senha-da-bia-1' };
const FORA = [];
let id = 0, ruins = 0;

async function caso(nome, fn) {
  const n = ++id;
  let r;
  const c = await sobe();
  try { r = await fn(c); } catch (e) { r = { ok: false, obs: 'ERRO: ' + e.message }; }
  finally { await c.app.fecha(); }
  if (!r.ok) ruins++;
  FORA.push(`${r.ok ? 'PASSOU' : 'FALHOU'}  #${String(n).padStart(2, '0')} ${nome} — ${r.obs}`);
}

async function sobe() {
  const enviadas = [];
  const app = cria({ arquivo: ':memory:', porta: 0, adminMatricula: ADMIN.matricula, adminEmail: ADMIN.email,
    postal: { modo: 'teste', enviadas, async envia(m) { if (c.falhaEmail) throw new Error('fora do ar'); enviadas.push(m); return { para: m.para }; } } });
  const base = `http://127.0.0.1:${await app.escuta()}`;
  const c = {
    app, enviadas, db: app.db, falhaEmail: false,
    aparelho(ip) {
      let biscoito = '';
      const vai = async (metodo, caminho, corpo) => {
        const h = { 'x-cartinhas': '1' };
        if (biscoito) h.cookie = biscoito;
        if (ip) h['x-forwarded-for'] = ip;
        if (corpo !== undefined) h['content-type'] = 'application/json';
        const res = await fetch(base + caminho, { method: metodo, headers: h, body: corpo === undefined ? undefined : JSON.stringify(corpo) });
        for (const s of res.headers.getSetCookie()) biscoito = /Max-Age=0/.test(s) ? '' : s.split(';')[0];
        return { status: res.status, dado: await res.json().catch(() => null), cab: res.headers };
      };
      return { get: (p) => vai('GET', p), post: (p, b) => vai('POST', p, b || {}), temBiscoito: () => !!biscoito };
    },
    para: (email) => enviadas.filter((m) => m.para === email),
    link(email) { const m = this.para(email).map((x) => /senha-nova#([\w-]+)/.exec(x.corpo)).filter(Boolean).pop(); return m && m[1]; },
    conta(p) {       // conta pronta, direto no banco, com a senha posta pelo caminho de verdade
      const t = Date.now();
      const i = c.db.prepare('INSERT INTO contas (matricula, email, admin, ativa, criada_em) VALUES (?,?,0,1,?)').run(p.matricula, p.email, t);
      return Number(i.lastInsertRowid);
    },
    async entra(p, ip) {
      const a = c.aparelho(ip);
      const { sal, hash } = await require('../lib/contas').guardaSenha(p.senha);
      c.db.prepare('UPDATE contas SET senha_hash = ?, senha_sal = ? WHERE matricula = ?').run(hash, sal, p.matricula);
      const r = await a.post('/api/entrar', { matricula: p.matricula, senha: p.senha });
      assert.equal(r.status, 200, 'nao entrou');
      return a;
    },
  };
  return c;
}
const adm = (c) => c.entra({ ...ADMIN, senha: 'senha-do-admin-1' });
const dia = (d) => ({ d, rev: 0, marcas: '08:00 12:00 13:00 17:00', srpMarcas: '', tipo: 'util' });

(async () => {
  await caso('Pelo e-mail cadastrado, em qualquer caixa, o link chega e troca a senha', async (c) => {
    c.conta(ANA); const velho = await c.entra(ANA);
    const p = c.aparelho();
    const r = await p.post('/api/recuperar', { quem: '  ANA@exemplo.test ' });
    const t = await p.post('/api/senha-nova', { token: c.link(ANA.email), senha: 'outra-senha-2' });
    const e = await p.post('/api/entrar', { matricula: ANA.matricula, senha: 'outra-senha-2' });
    const v = await velho.get('/api/meses');
    return { ok: r.status === 200 && t.status === 200 && e.status === 200 && v.status === 401 && c.para(ANA.email)[0].corpo.includes(ANA.matricula),
      obs: `trocar ${t.status}, entrar ${e.status}, aparelho antigo ${v.status}` };
  });

  await caso('O mesmo e-mail em duas contas recebe um link para cada uma', async (c) => {
    c.conta(ANA); c.conta({ ...BIA, email: ANA.email });
    await c.aparelho().post('/api/recuperar', { quem: ANA.email });
    const ms = c.para(ANA.email).map((m) => m.corpo);
    return { ok: ms.length === 2 && ms.some((x) => x.includes(ANA.matricula)) && ms.some((x) => x.includes(BIA.matricula)), obs: `${ms.length} e-mails` };
  });

  await caso('Existindo ou não, a resposta é igual, até depois do limite da conta', async (c) => {
    c.conta(ANA);
    const respostas = [];
    for (const [quem, ip] of [[ANA.matricula, '10.0.0.1'], ['55555555', '10.0.0.2'], [ANA.email, '10.0.0.3'], ['nao@exemplo.test', '10.0.0.4'], ['lixo', '10.0.0.5']]) {
      for (let i = 0; i < 5; i++) { const r = await c.aparelho(ip).post('/api/recuperar', { quem }); respostas.push(r.status + JSON.stringify(r.dado)); }
    }
    return { ok: new Set(respostas).size === 1 && c.para(ANA.email).length === 3, obs: `${new Set(respostas).size} resposta diferente em ${respostas.length} pedidos · ${c.para(ANA.email).length} e-mails (limite 3 por hora)` };
  });

  await caso('Passar do limite não estraga o último link que chegou', async (c) => {
    c.conta(ANA); const p = c.aparelho();
    for (let i = 0; i < 5; i++) await p.post('/api/recuperar', { quem: ANA.matricula });
    const r = await p.post('/api/senha-nova', { token: c.link(ANA.email), senha: 'outra-senha-2' });
    return { ok: r.status === 200, obs: `o terceiro link trocou a senha: ${r.status}` };
  });

  await caso('O mesmo endereço de internet é travado depois de 10 pedidos', async (c) => {
    const p = c.aparelho('10.0.0.9'); const s = [];
    for (let i = 0; i < 11; i++) s.push((await p.post('/api/recuperar', { quem: '5555555' + (i % 10) })).status);
    return { ok: s.slice(0, 10).every((x) => x === 200) && s[10] === 429, obs: s.join(' ') };
  });

  await caso('E-mail fora do ar não muda a resposta nem derruba o servidor', async (c) => {
    c.conta(ANA); c.falhaEmail = true;
    const erro = console.error; console.error = () => {};
    const r = await c.aparelho().post('/api/recuperar', { quem: ANA.matricula });
    await new Promise((ok) => setTimeout(ok, 20)); console.error = erro;
    const s = await c.aparelho().get('/api/saude');
    return { ok: r.status === 200 && r.dado.pedido === true && s.status === 200, obs: `pedido ${r.status}, servidor ${s.status}` };
  });

  await caso('Só o administrador gera o link pelo WhatsApp; a dona é avisada e o link vale uma vez', async (c) => {
    const i = c.conta(ANA); c.conta(BIA);
    const a = await adm(c), b = await c.entra(BIA);
    const nao = await b.post(`/api/contas/${i}/link-senha`), semConta = await c.aparelho().post(`/api/contas/${i}/link-senha`);
    const r = await a.post(`/api/contas/${i}/link-senha`);
    const tok = r.dado.link.split('#')[1], p = c.aparelho();
    const t1 = await p.post('/api/senha-nova', { token: tok, senha: 'outra-senha-2' });
    const t2 = await p.post('/api/senha-nova', { token: tok, senha: 'outra-senha-3' });
    const aviso = c.para(ANA.email)[0];
    const min = Math.round((r.dado.expiraEm - Date.now()) / 60000);
    return { ok: nao.status === 403 && semConta.status === 401 && r.status === 200 && r.dado.whatsapp.includes(encodeURIComponent(tok)) && t1.status === 200 && t2.status === 410 && aviso && !aviso.corpo.includes(tok) && min === 60,
      obs: `comum ${nao.status}, sem entrar ${semConta.status}, usar ${t1.status}, reusar ${t2.status}, vale ${min} min` };
  });

  await caso('WhatsApp de ajuda: só o administrador muda, aceita com DDD, recusa errado e tira', async (c) => {
    c.conta(ANA); const a = await adm(c), b = await c.entra(ANA), p = c.aparelho();
    const antes = await p.get('/api/suporte'), nao = await b.post('/api/suporte', { whatsapp: '61999990000' });
    await a.post('/api/suporte', { whatsapp: '(61) 99999-0000' });
    const posto = await p.get('/api/suporte'), ruim = await a.post('/api/suporte', { whatsapp: '9999' });
    const segue = await p.get('/api/suporte');
    await a.post('/api/suporte', { whatsapp: '' });
    const tirou = await p.get('/api/suporte');
    return { ok: antes.dado.whatsapp === null && nao.status === 403 && posto.dado.whatsapp === '5561999990000' && ruim.status === 400 && segue.dado.whatsapp === '5561999990000' && tirou.dado.whatsapp === null,
      obs: `comum ${nao.status}, salvo ${posto.dado.whatsapp}, errado ${ruim.status}, depois de tirar ${tirou.dado.whatsapp}` };
  });

  await caso('Apagar pede a senha certa e a palavra EXCLUIR; senão, nada muda', async (c) => {
    c.conta(ANA); const p = await c.entra(ANA);
    const s1 = await p.post('/api/conta/apagar', { senha: 'errada-errada', confirma: 'EXCLUIR' });
    const s2 = await p.post('/api/conta/apagar', { senha: ANA.senha, confirma: 'sim' });
    const s3 = await c.aparelho().post('/api/conta/apagar', { senha: ANA.senha, confirma: 'EXCLUIR' });
    const eu = await p.get('/api/eu');
    let trava = 0; for (let i = 0; i < 8 && !trava; i++) if ((await p.post('/api/conta/apagar', { senha: 'errada-' + i, confirma: 'EXCLUIR' })).status === 429) trava = i + 2;
    return { ok: s1.status === 403 && s2.status === 400 && s3.status === 401 && eu.dado.entrou && trava > 0, obs: `senha errada ${s1.status}, sem a palavra ${s2.status}, sem entrar ${s3.status}, trava na tentativa ${trava}` };
  });

  await caso('O administrador não consegue apagar a própria conta', async (c) => {
    const a = await adm(c);
    const r = await a.post('/api/conta/apagar', { senha: 'senha-do-admin-1', confirma: 'EXCLUIR' });
    return { ok: r.status === 403 && (await a.get('/api/eu')).dado.entrou, obs: `resposta ${r.status}` };
  });

  await caso('Apagar tira tudo da pessoa, em toda tabela, e não toca nos dados dos outros', async (c) => {
    const i = c.conta(ANA), j = c.conta(BIA), db = c.db;
    const p = await c.entra(ANA), outro = await c.entra(ANA), b = await c.entra(BIA);
    for (const x of [p, b]) {
      await x.post('/api/dias', { ym: '2026-11', dias: [dia('2026-11-03')], meta: { nome: 'Pessoa Inventada' } });
      await x.post('/api/doc/ferias', { rev: 0, valor: { ciclos: [] } });
      await x.post('/api/lembretes', { minutos: 60, fuso: 'America/Sao_Paulo' });
    }
    await p.post('/api/recuperar', { quem: ANA.matricula });
    // uma linha da Ana em cada tabela com conta_id, mesmo nas que nenhuma tela encheu aqui
    const tabs = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map((x) => x.name);
    const comConta = tabs.filter((t) => db.prepare(`PRAGMA table_info(${t})`).all().some((k) => k.name === 'conta_id'));
    const conta = (t, n) => db.prepare(`SELECT COUNT(*) n FROM ${t} WHERE conta_id = ?`).get(n).n;
    for (const t of comConta) for (const n of [i, j]) if (!conta(t, n)) {
      const cols = db.prepare(`PRAGMA table_info(${t})`).all().filter((k) => k.name === 'conta_id' || (k.notnull && k.dflt_value == null && !(k.pk && k.name === 'id')));
      db.prepare(`INSERT INTO ${t} (${cols.map((k) => k.name)}) VALUES (${cols.map(() => '?')})`).run(...cols.map((k) => k.name === 'conta_id' ? n : /INT/.test(k.type) ? 1 : `x${n}`));
    }
    db.prepare("INSERT INTO registro (quando, quem, o_que, detalhe) VALUES (1, 1, 'convite.criado', ?), (1, 1, 'convite.criado', ?)").run(ANA.matricula, ANA.email);
    const cheias = comConta.every((t) => conta(t, i) && conta(t, j));
    const bAntes = JSON.stringify(comConta.map((t) => db.prepare(`SELECT * FROM ${t} WHERE conta_id = ?`).all(j)));
    const r = await p.post('/api/conta/apagar', { senha: ANA.senha, confirma: 'excluir' });
    const sobra = comConta.filter((t) => conta(t, i));
    const tudo = JSON.stringify(tabs.map((t) => db.prepare(`SELECT * FROM ${t}`).all()));
    const bDepois = JSON.stringify(comConta.map((t) => db.prepare(`SELECT * FROM ${t} WHERE conta_id = ?`).all(j)));
    const e = await c.aparelho().post('/api/entrar', { matricula: ANA.matricula, senha: ANA.senha });
    const ok = cheias && r.status === 200 && !p.temBiscoito() && !sobra.length && !tudo.includes(ANA.matricula) && !tudo.includes(ANA.email) &&
      bAntes === bDepois && (await outro.get('/api/meses')).status === 401 && (await b.get('/api/mes/2026-11')).dado.dias.length === 1 && e.status === 401;
    return { ok, obs: `${comConta.length} tabelas conferidas, sobrou em: ${sobra.join(', ') || 'nenhuma'} · matrícula ou e-mail ainda no banco: ${tudo.includes(ANA.matricula) || tudo.includes(ANA.email)} · entrar de novo ${e.status}` };
  });

  await caso('Apagar libera a vaga, não reaproveita o número da conta e deixa a pessoa ser convidada de novo', async (c) => {
    const a = await adm(c); const i = c.conta(ANA); const p = await c.entra(ANA);
    const antes = (await p.get('/api/saude')).dado.vagas.livres;
    await p.post('/api/conta/apagar', { senha: ANA.senha, confirma: 'EXCLUIR' });
    const depois = (await a.get('/api/saude')).dado.vagas.livres;
    const conv = await a.post('/api/convites', { matricula: ANA.matricula, email: ANA.email });
    const n = c.aparelho();
    await n.post('/api/convite/abrir', { token: conv.dado.link.split('#')[1], matricula: ANA.matricula });
    const at = await n.post('/api/senha-nova', { token: c.link(ANA.email), senha: 'senha-de-volta-1' });
    const novo = c.db.prepare('SELECT id FROM contas WHERE matricula = ?').get(ANA.matricula);
    return { ok: depois === antes + 1 && conv.status === 201 && at.status === 200 && novo.id > i, obs: `vagas ${antes} → ${depois} · número ${i} → ${novo && novo.id}` };
  });

  await caso('O gasto com a IA continua contando no limite do mês, sem dono', async (c) => {
    const i = c.conta(ANA); const p = await c.entra(ANA), t = Date.now();
    c.db.prepare('INSERT INTO assistente_reservas (conta_id, aberta_em, reservado_micro_usd, fechado_micro_usd) VALUES (?,?,?,?)').run(i, t, 900, 700);
    const antes = custo.gastoDoMes(c.db, t);
    await p.post('/api/conta/apagar', { senha: ANA.senha, confirma: 'EXCLUIR' });
    const l = c.db.prepare('SELECT conta_id FROM assistente_reservas').all();
    return { ok: antes === 700 && custo.gastoDoMes(c.db, t) === 700 && l.length === 1 && l[0].conta_id === 0, obs: `gasto ${antes} → ${custo.gastoDoMes(c.db, t)}` };
  });

  await caso('Baixar meus dados traz só o que é da pessoa, sem senha nem sessão', async (c) => {
    c.conta(ANA); c.conta(BIA); const p = await c.entra(ANA), b = await c.entra(BIA);
    await p.post('/api/dias', { ym: '2026-11', dias: [{ ...dia('2026-11-03'), obs: 'da ana' }] });
    await b.post('/api/dias', { ym: '2026-11', dias: [{ ...dia('2026-11-04'), obs: 'da bia' }] });
    await p.post('/api/doc/ferias', { rev: 0, valor: { ciclos: [] } });
    const r = await p.get('/api/conta/dados'), t = JSON.stringify(r.dado), fora = await c.aparelho().get('/api/conta/dados');
    return { ok: r.status === 200 && r.dado.dias.length === 1 && r.dado.dias[0].obs === 'da ana' && r.dado.documentos.length === 1 && !t.includes('da bia') && !/hash|senha|sal"|conta_id/.test(t) && /attachment/.test(r.cab.get('content-disposition')) && fora.status === 401,
      obs: `${r.dado.dias.length} dia, ${r.dado.documentos.length} documento, sem entrar ${fora.status}` };
  });

  await caso('Convidar de novo a mesma pessoa troca o convite, sem empilhar nem ocupar outra vaga', async (c) => {
    const a = await adm(c), manda = (nome) => a.post('/api/convites', { canal: 'whatsapp', nome });
    const r1 = await manda('José Inventado'); await manda('Outra Pessoa');
    const r2 = await manda('  josé   INVENTADO ');
    const l = (await a.get('/api/convites')).dado, abre = async (r) => (await c.aparelho().get('/api/convite/' + r.dado.link.split('#')[1])).status;
    const velho = await abre(r1), novo = await abre(r2);
    await manda(''); await manda('');
    const semNome = (await a.get('/api/convites')).dado.convites.length;
    return { ok: r2.dado.trocados === 1 && l.convites.length === 2 && l.vagas.reservadas === 2 && velho === 410 && novo === 200 && semNome === 4,
      obs: `${l.convites.length} na lista, link velho ${velho}, novo ${novo}; sem nome não troca (${semNome})` };
  });

  await caso('Quando a pessoa cria a conta, os outros convites dela somem da lista; os de outros ficam', async (c) => {
    const a = await adm(c), manda = (nome) => a.post('/api/convites', { canal: 'whatsapp', nome });
    const abre = (r, p) => c.aparelho().post('/api/convite/abrir', { token: r.dado.link.split('#')[1], matricula: p.matricula, email: p.email });
    await a.post('/api/convites', { email: ANA.email });
    const r = await manda('Ana'); await abre(r, ANA); await abre(await manda('Bia'), BIA);
    const antes = (await a.get('/api/convites')).dado.convites.length;
    const at = await c.aparelho().post('/api/senha-nova', { token: c.link(ANA.email), senha: ANA.senha });
    const l = (await a.get('/api/convites')).dado.convites;
    return { ok: antes === 3 && at.status === 200 && l.length === 1 && l[0].nome === 'Bia', obs: `${antes} → ${l.length}, ficou ${l.map((x) => x.nome)}` };
  });

  console.log(FORA.join('\n'));
  console.log(`\nTotal: ${id} · passou ${id - ruins} · falhou ${ruins}`);
  process.exit(ruins ? 1 : 0);
})();
