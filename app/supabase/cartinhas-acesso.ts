// Cartinhas: criar conta por convite e trocar senha por link do administrador.
// Roda com a chave de serviço (só aqui dentro); o navegador nunca a vê.
// Publicada no Supabase como a função "cartinhas-acesso" (sem verificação de JWT: quem chama
// ainda não tem conta; a prova é o código do convite, de 256 bits, guardado só como sha256).
import { createClient } from 'npm:@supabase/supabase-js@2';

const ORIGENS = ['https://eldestinos.github.io', 'http://localhost:8099', 'http://localhost:8096'];
const DOMINIO = '@cartinhas.invalid';

const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function cors(req: Request) {
  const o = req.headers.get('origin') ?? '';
  return {
    'access-control-allow-origin': ORIGENS.includes(o) ? o : ORIGENS[0],
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-allow-methods': 'POST, OPTIONS',
    vary: 'origin',
  };
}

function resp(req: Request, status: number, corpo: unknown) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cors(req), 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}
const erro = (req: Request, status: number, recado: string) => resp(req, status, { erro: 'recusa', recado });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  if (req.method !== 'POST') return erro(req, 405, 'Método não permitido.');
  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return erro(req, 400, 'Pedido inválido.'); }
  const codigo = typeof b.codigo === 'string' ? b.codigo : '';
  if (!/^[0-9a-f]{64}$/.test(codigo)) return erro(req, 410, 'Esse link não vale mais. Peça outro ao administrador.');

  const { data: vale } = await sb.rpc('cartinhas_validar', { p_codigo: codigo });
  if (!vale) return erro(req, 410, 'Esse link não vale mais. Peça outro ao administrador.');

  if (b.acao === 'validar') return resp(req, 200, { vale: true, tipo: vale.tipo, matricula: vale.matricula });

  const senha = typeof b.senha === 'string' ? b.senha : '';
  if (senha.length < 8 || senha.length > 200) return erro(req, 400, 'A senha precisa ter pelo menos 8 caracteres.');

  if (b.acao === 'aceitar') {
    if (vale.tipo !== 'convite') return erro(req, 410, 'Esse link não vale mais.');
    if (b.matricula !== vale.matricula) return erro(req, 400, 'A matrícula não confere com a do convite.');
    const { data: novo, error: e1 } = await sb.auth.admin.createUser({
      email: vale.matricula + DOMINIO, password: senha, email_confirm: true,
    });
    if (e1 || !novo?.user) return erro(req, 409, 'Não consegui criar a conta. Se ela já existe, peça um link de senha nova.');
    const { error: e2 } = await sb.rpc('cartinhas_ativar', {
      p_codigo: codigo, p_matricula: vale.matricula, p_user: novo.user.id,
    });
    if (e2) {
      await sb.auth.admin.deleteUser(novo.user.id);
      return erro(req, 409, e2.message);
    }
    return resp(req, 200, { pronto: true, matricula: vale.matricula });
  }

  if (b.acao === 'senha') {
    if (vale.tipo !== 'senha') return erro(req, 410, 'Esse link não vale mais.');
    const { data: uid, error: e3 } = await sb.rpc('cartinhas_consumir_senha', { p_codigo: codigo });
    if (e3 || !uid) return erro(req, 410, 'Esse link não vale mais.');
    const { error: e4 } = await sb.auth.admin.updateUserById(uid, { password: senha });
    if (e4) return erro(req, 500, 'Não consegui salvar a senha. Peça um link novo.');
    return resp(req, 200, { pronto: true, matricula: vale.matricula });
  }
  return erro(req, 400, 'Pedido inválido.');
});
