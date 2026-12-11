/* O jeito "GitHub Pages + Supabase": a página estática fala direto com o Supabase.
   Responde às mesmas rotas /api/ do servidor próprio, para o resto da tela não mudar.

   - Entrar: matrícula + senha no Supabase Auth (o e-mail interno é <matrícula>@cartinhas.invalid;
     nenhum e-mail é enviado).
   - Dados: funções cartinhas_* do banco, com regras de acesso por linha (RLS): cada conta só
     enxerga o próprio ponto.
   - Convite e senha nova: função de borda cartinhas-acesso (a única que usa a chave de serviço,
     que fica só no Supabase).
   A chave abaixo é a PUBLICÁVEL: foi feita para ficar no navegador. */

const URL_BASE = '__SUPABASE_URL__';
const CHAVE = '__SUPABASE_CHAVE__';
const DOMINIO = '@cartinhas.invalid';
const GUARDA = 'cartinhas.sb.sessao';

export const DIRETO = true;

const cab = (extra) => ({ apikey: CHAVE, 'content-type': 'application/json', ...extra });

async function http(url, op) {
  let res;
  try { res = await fetch(url, op); } catch (_) { return { status: 0, ok: false, dado: {} }; }
  let dado = null;
  try { dado = await res.json(); } catch (_) {}
  return { status: res.status, ok: res.ok, dado: dado == null ? {} : dado };
}

/* ---------- sessão ---------- */

let sessao = null;
try { sessao = JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (_) {}

function guarda(s) {
  sessao = s;
  try { if (s) localStorage.setItem(GUARDA, JSON.stringify(s)); else localStorage.removeItem(GUARDA); } catch (_) {}
}

const daResposta = (d) => ({ acesso: d.access_token, renova: d.refresh_token, ate: Date.now() + (d.expires_in || 3600) * 1000 });

/* Devolve o token vigente, renovando se estiver perto de vencer. null = sem sessão; 0 = sem sinal. */
async function token() {
  if (!sessao) return null;
  if (sessao.ate - Date.now() > 60000) return sessao.acesso;
  const r = await http(`${URL_BASE}/auth/v1/token?grant_type=refresh_token`, {
    method: 'POST', headers: cab(), body: JSON.stringify({ refresh_token: sessao.renova }),
  });
  if (r.status === 0) return 0;
  if (!r.ok) { guarda(null); return null; }
  guarda(daResposta(r.dado));
  return sessao.acesso;
}

const SEM_SESSAO = { status: 401, ok: false, dado: { erro: 'sessao', recado: 'Sua sessão acabou. Entre de novo.' } };
const SEM_REDE = { status: 0, ok: false, dado: {} };

async function rpc(nome, corpo, comSessao = true) {
  let t = null;
  if (comSessao) {
    t = await token();
    if (t === 0) return SEM_REDE;
    if (!t) return SEM_SESSAO;
  }
  const r = await http(`${URL_BASE}/rest/v1/rpc/${nome}`, {
    method: 'POST', headers: cab(t ? { authorization: 'Bearer ' + t } : {}), body: JSON.stringify(corpo || {}),
  });
  if (r.ok) return r;
  const e = r.dado || {};
  if (r.status === 401 || e.code === '28000' || e.code === 'PGRST303' || e.code === 'PGRST301') { guarda(null); return SEM_SESSAO; }
  if (r.status === 0) return r;
  return { status: e.code === '42501' ? 403 : 400, ok: false, dado: { erro: e.code || 'recusa', recado: e.message || 'Não consegui fazer isso agora.' } };
}

const acesso = (corpo) => http(`${URL_BASE}/functions/v1/cartinhas-acesso`, {
  method: 'POST', headers: cab(), body: JSON.stringify(corpo),
});

/* ---------- links e WhatsApp ---------- */

const baseSite = () => location.origin + new URL('.', document.baseURI).pathname.replace(/\/$/, '');

function whatsapp(link) {
  const texto = 'Oi! Fiz um convite para você usar o Cartinhas, que mostra o seu banco de horas a partir do ' +
    'Relatório Espelho de Ponto do SRP.\n\n' +
    `Abra este link, informe a sua matrícula e escolha uma senha: ${link}\n\n` +
    'O convite vale 48 horas.';
  return 'https://wa.me/?text=' + encodeURIComponent(texto);
}

function comLink(r) {
  if (!r.ok) return r;
  const d = r.dado;
  const link = `${baseSite()}/convite#${d.codigo}`;
  return { ...r, dado: { id: d.id, matricula: d.matricula, expiraEm: d.expiraEm, link, whatsapp: whatsapp(link) } };
}

/* ---------- as rotas ---------- */

export async function api(metodo, caminho, corpo) {
  let m;

  if (caminho === '/api/saude') {
    const r = await rpc('cartinhas_vagas', {}, false);
    return r.ok ? { ...r, dado: { ok: true, vagas: r.dado, versao: 'pages' } } : r;
  }

  if (caminho === '/api/eu') {
    if (!sessao) return { status: 200, ok: true, dado: { entrou: false } };
    const r = await rpc('cartinhas_eu');
    if (r.status === 0) return r;
    if (!r.ok || !r.dado || !r.dado.matricula) return { status: 200, ok: true, dado: { entrou: false } };
    return { status: 200, ok: true, dado: { entrou: true, conta: { matricula: r.dado.matricula, admin: !!r.dado.admin, email: '', nome: r.dado.nome } } };
  }

  if (caminho === '/api/entrar' && metodo === 'POST') {
    const mat = String((corpo && corpo.matricula) || '').trim();
    if (!/^[0-9]{8}$/.test(mat)) return { status: 400, ok: false, dado: { recado: 'A matrícula tem oito algarismos.' } };
    const r = await http(`${URL_BASE}/auth/v1/token?grant_type=password`, {
      method: 'POST', headers: cab(), body: JSON.stringify({ email: mat + DOMINIO, password: (corpo && corpo.senha) || '' }),
    });
    if (r.status === 0) return r;
    if (r.status === 429) return { status: 429, ok: false, dado: { recado: 'Muitas tentativas. Espere alguns minutos e tente de novo.' } };
    if (!r.ok) return { status: 401, ok: false, dado: { recado: 'Matrícula ou senha não conferem.' } };
    guarda(daResposta(r.dado));
    const eu = await rpc('cartinhas_eu');
    if (!eu.ok || !eu.dado || !eu.dado.matricula) {
      guarda(null);
      return { status: 403, ok: false, dado: { recado: 'Essa matrícula não tem acesso ao Cartinhas.' } };
    }
    return { status: 200, ok: true, dado: { entrou: true } };
  }

  if (caminho === '/api/sair') {
    const t = sessao && sessao.acesso;
    guarda(null);
    if (t) http(`${URL_BASE}/auth/v1/logout?scope=local`, { method: 'POST', headers: cab({ authorization: 'Bearer ' + t }) });
    return { status: 200, ok: true, dado: { entrou: false } };
  }

  /* convite e senha nova: a pessoa abre o link, e a conta nasce com a senha escolhida na hora */
  if ((m = /^\/api\/link\/(.+)$/.exec(caminho)) && metodo === 'GET') {
    const r = await acesso({ acao: 'validar', codigo: decodeURIComponent(m[1]) });
    if (!r.ok) return r.status === 0 ? r : { status: 410, ok: false, dado: { vale: false, erro: 'link_invalido' } };
    return { status: 200, ok: true, dado: { vale: true, tipo: r.dado.tipo === 'senha' ? 'recuperacao' : 'convite', matricula: r.dado.matricula } };
  }

  if (caminho === '/api/convite/abrir' && metodo === 'POST') {
    const r = await acesso({ acao: 'aceitar', codigo: corpo.token, matricula: corpo.matricula, senha: corpo.senha });
    return r.ok ? { status: 200, ok: true, dado: { pronto: true } } : { ...r, dado: { recado: r.dado.recado || 'Não consegui criar a conta agora.' } };
  }

  if (caminho === '/api/senha-nova' && metodo === 'POST') {
    // o mesmo endereço atende um código de convite: aí a conta é criada, em vez de trocar a senha
    const v = await acesso({ acao: 'validar', codigo: corpo.token });
    const convite = v.ok && v.dado.tipo === 'convite';
    const r = await acesso({ acao: convite ? 'aceitar' : 'senha', codigo: corpo.token, matricula: convite ? v.dado.matricula : undefined, senha: corpo.senha });
    return r.ok ? { status: 200, ok: true, dado: { pronto: true, matricula: r.dado.matricula } } : { ...r, dado: { recado: r.dado.recado || 'Esse link não vale mais.' } };
  }

  if (caminho === '/api/recuperar') return { status: 200, ok: true, dado: { pedido: true } };

  /* administração */
  if (caminho === '/api/usuarios') return rpc('cartinhas_contas');
  if (caminho === '/api/convites' && metodo === 'GET') return rpc('cartinhas_convites');
  if (caminho === '/api/convites' && metodo === 'POST') return comLink(await rpc('cartinhas_convidar', { p_matricula: String(corpo.matricula || '') }));
  if ((m = /^\/api\/convites\/(\d+)\/renovar$/.exec(caminho))) return comLink(await rpc('cartinhas_renovar', { p_id: Number(m[1]) }));
  if ((m = /^\/api\/convites\/(\d+)\/cancelar$/.exec(caminho))) return rpc('cartinhas_cancelar', { p_id: Number(m[1]) });
  if ((m = /^\/api\/contas\/([0-9a-f-]{36})\/link-senha$/.exec(caminho))) {
    const r = await rpc('cartinhas_link_senha', { p_user: m[1] });
    if (!r.ok) return r;
    const link = `${baseSite()}/senha-nova#${r.dado.codigo}`;
    const texto = `Oi! Aqui está o link para você escolher uma senha nova no Cartinhas (vale 60 minutos): ${link}`;
    return { ...r, dado: { matricula: r.dado.matricula, expiraEm: r.dado.expiraEm, link, whatsapp: 'https://wa.me/?text=' + encodeURIComponent(texto) } };
  }

  /* ponto */
  if (caminho === '/api/meses') return rpc('cartinhas_meses');
  if ((m = /^\/api\/mes\/(\d{4}-\d{2})$/.exec(caminho))) return rpc('cartinhas_ler_mes', { p_ym: m[1] });
  if (caminho === '/api/dias' && metodo === 'POST') {
    const r = await rpc('cartinhas_gravar', { p: corpo });
    if (!r.ok) return r;
    if (r.dado.erro) return { status: 409, ok: false, dado: r.dado };
    return { status: r.dado.conflitos && r.dado.conflitos.length ? 409 : 200, ok: !(r.dado.conflitos && r.dado.conflitos.length), dado: r.dado };
  }

  return { status: 404, ok: false, dado: { erro: 'nao_achei' } };
}
