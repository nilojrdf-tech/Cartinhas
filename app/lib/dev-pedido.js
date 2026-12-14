'use strict';
/* Modo Desenvolvimento: monta o pedido (para o Claude) e, só por um toque do administrador na tela, abre a
   issue no GitHub. O modelo NUNCA envia: ele só rascunha; quem manda é a rota POST /api/dev/pedido.

   O repositório é público: título e corpo passam pelo filtro de dados pessoais antes de sair. A chave do
   GitHub (fine-grained, só "Issues" deste repositório) fica em /etc/cartinhas.env e nunca vai à tela nem ao
   modelo. */

const { limpaPessoal } = require('./dev-leitura');

const ETIQUETA = 'pedido-do-globo';
const MAX_TITULO = 120;
const MAX_CORPO = 20000;
const CAMPOS = ['aconteceu', 'passos', 'esperado', 'achados', 'causa', 'testes', 'prompt'];

const texto = (v, max) => String(v == null ? '' : v).replace(/\r/g, '').trim().slice(0, max);

function linhaDeContexto(c = {}) {
  const p = [];
  if (c.versaoAparelho) p.push(`versão no aparelho ${c.versaoAparelho}`);
  if (c.versaoServidor) p.push(`publicada ${c.versaoServidor}`);
  if (c.commit) p.push(`commit ${c.commit}`);
  if (c.aba) p.push(`aba ${c.aba}`);
  if (c.sistema) p.push(c.sistema);
  if (c.navegador) p.push(c.navegador);
  if (c.instalado != null) p.push(c.instalado ? 'app instalado' : 'no navegador');
  if (c.tela) p.push(`tela ${c.tela}`);
  return p.join(' · ') || 'não informado';
}

/* Do rascunho do modelo + contexto do aparelho, o título e o corpo em Markdown. */
function monta(r = {}, contexto = {}, extras = []) {
  const t = (k, max = 4000) => limpaPessoal(texto(r[k], max), extras);
  const certeza = r.certeza === 'confirmado' ? 'CONFIRMADO' : 'HIPÓTESE';
  const sec = (titulo, corpo) => (corpo ? `## ${titulo}\n${corpo}\n` : '');
  const corpo = [
    sec('O que aconteceu', t('aconteceu')),
    sec('Passos para reproduzir', t('passos')),
    sec('O que era esperado', t('esperado')),
    sec('Contexto', limpaPessoal(linhaDeContexto(contexto), extras)),
    sec(`O que o assistente encontrou (${certeza})`, t('achados')),
    sec('Causa provável', t('causa')),
    sec('Testes que deveriam cobrir', t('testes')),
    sec('Prompt para o Claude', t('prompt', 8000)),
    '---\n_Rascunhado pelo modo Desenvolvimento do globo e revisado antes do envio. A análise do assistente pode estar errada: confira no código antes de mudar._',
  ].filter(Boolean).join('\n');
  const titulo = limpaPessoal(texto(r.titulo, MAX_TITULO), extras) || 'Pedido do globo';
  return { titulo: titulo.startsWith('[globo]') ? titulo : `[globo] ${titulo}`, corpo: corpo.slice(0, MAX_CORPO) };
}

/* Abre a issue. Devolve { numero, url, venceEm? } ou lança { codigo, recado, status }. */
async function criaIssue({ token, repo, titulo, corpo, extras = [], fetch: $f = fetch, endereco = 'https://api.github.com' }) {
  const erro = (codigo, recado, status = 502) => Object.assign(new Error(recado), { codigo, recado, status });
  if (!token) throw erro('sem_chave', 'O envio ao GitHub ainda não foi configurado. Use Copiar.', 503);
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '')) throw erro('repo', 'Repositório do GitHub inválido na configuração.', 500);
  const t = limpaPessoal(texto(titulo, MAX_TITULO), extras);
  const c = limpaPessoal(texto(corpo, MAX_CORPO), extras);
  if (!t || !c) throw erro('vazio', 'Escreva o título e o pedido antes de enviar.', 400);
  let r;
  try {
    r = await $f(`${endereco}/repos/${repo}/issues`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'cartinhas-servidor', 'content-type': 'application/json' },
      body: JSON.stringify({ title: t, body: c, labels: [ETIQUETA] }),
    });
  } catch (_) { throw erro('rede', 'Não consegui falar com o GitHub agora. Tente de novo ou use Copiar.'); }
  if (r.status === 401) throw erro('chave_recusada', 'O GitHub recusou a chave: ela venceu ou foi apagada. Crie uma nova e troque no servidor. Enquanto isso, use Copiar.');
  if (r.status === 403 || r.status === 404) throw erro('sem_permissao', 'A chave do GitHub não tem permissão para abrir issues neste repositório. Use Copiar.');
  if (!r.ok) throw erro('github', `O GitHub não aceitou o pedido (${r.status}). Tente de novo ou use Copiar.`);
  const j = await r.json();
  const vence = r.headers && r.headers.get && r.headers.get('github-authentication-token-expiration');
  return { numero: j.number, url: j.html_url, venceEm: vence || undefined };
}

module.exports = { monta, criaIssue, linhaDeContexto, ETIQUETA, CAMPOS };
