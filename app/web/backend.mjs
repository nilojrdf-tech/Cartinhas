/* O jeito "servidor próprio" de falar com os dados: chamadas a /api/ no mesmo endereço.
   Na publicação do GitHub Pages este arquivo é trocado por pages/backend.mjs (Supabase),
   que responde às mesmas rotas, e o resto da tela não percebe a diferença. */

export const DIRETO = false;   // true = sem e-mail: a conta é criada na hora, com a senha, pelo link do convite

export async function api(metodo, caminho, corpo) {
  const op = { method: metodo, headers: { 'x-cartinhas': '1' } };
  if (corpo !== undefined) {
    op.headers['content-type'] = 'application/json';
    op.body = JSON.stringify(corpo);
  }
  let res;
  try { res = await fetch(caminho, op); }
  catch (_) { return { status: 0, ok: false, dado: {} }; }   // sem sinal: quem chamou decide o que mostrar
  let dado = null;
  try { dado = await res.json(); } catch (_) {}
  return { status: res.status, ok: res.ok, dado: dado || {} };
}
