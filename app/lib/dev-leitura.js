'use strict';
/* Modo Desenvolvimento do globo (só o administrador): as ferramentas de LEITURA que o modelo usa para
   analisar um erro. Nenhuma delas grava, roda comando ou mexe no banco.

   - Só arquivos de texto do projeto publicado (a pasta onde o servidor roda), por uma lista fechada de
     extensões; pastas de dados, de terceiros, ocultas (.git, .env…) e de material solto ficam de fora.
   - O caminho pedido pelo modelo é conferido contra essa lista: "..", caminho absoluto e arquivo fora dela
     são recusados, então não há como ler o banco, o /etc/cartinhas.env ou a chave do GitHub.
   - Busca literal (sem expressão regular vinda do modelo), com limite de resultados e de linhas.
   - As linhas de erro vêm da memória do próprio servidor (as últimas mensagens de console.error), passam pelo
     filtro de dados pessoais e nunca trazem o banco. */

const fs = require('node:fs');
const path = require('node:path');

const EXTENSOES = new Set(['.js', '.mjs', '.cjs', '.html', '.css', '.md', '.json', '.txt', '.sh', '.service', '.yml', '.yaml', '.sql', '.webmanifest']);
const PASTAS_FORA = new Set(['node_modules', 'dados', 'vendor', 'materiais', 'auditoria', 'publico', 'mensagens', 'graphify-out', 'tmp']);
const NOME_PROIBIDO = /(^|[._-])(env|segredo|secret|credencia|senha|token)s?([._-]|$)|\.(pem|key|p12|sqlite|db)$/i;
const MAX_ARQUIVO = 3 * 1024 * 1024;
const MAX_LINHAS = 120;
const MAX_RESULTADOS = 30;
const MAX_LINHA = 200;

/* ---------- filtro de dados pessoais (vale para os registros de erro e para o pedido) ---------- */
function limpaPessoal(texto, extras = []) {
  let t = String(texto == null ? '' : texto);
  for (const x of extras) if (x && String(x).length >= 4) t = t.split(String(x)).join('[conta]');
  return t
    .replace(/\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{20,}|sk-[A-Za-z0-9_-]{20,}|xox[abp]-[A-Za-z0-9-]{10,})\b/g, '[chave]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{10,}/gi, 'Bearer [chave]')
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[e-mail]')
    .replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[documento]')
    .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g, '[ip]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[código]')
    .replace(/\b[A-Za-z0-9+/_-]{40,}={0,2}/g, '[código]')
    .replace(/(?<!commit )\b\d{5,}\b/g, '[número]');            // o commit (só dígitos às vezes) não é dado pessoal
}

function criaLeitura({ raiz, pastaDados, manual = 'MANUAL-CARTINHAS.md', erros = () => [], extrasPessoais = () => [], agora = () => Date.now() }) {
  const base = path.resolve(raiz);
  const dados = pastaDados ? path.resolve(pastaDados) : null;
  let cache = null;

  /* a lista do que pode ser lido, relativa à raiz e com "/" (refeita a cada minuto) */
  function arquivos() {
    if (cache && agora() - cache.em < 60 * 1000) return cache.lista;
    const lista = [];
    const anda = (dir, rel) => {
      let itens; try { itens = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
      for (const it of itens) {
        const abs = path.join(dir, it.name), r = rel ? rel + '/' + it.name : it.name;
        if (it.name.startsWith('.')) continue;
        if (it.isDirectory()) { if (!PASTAS_FORA.has(it.name) && abs !== dados) anda(abs, r); continue; }
        if (!it.isFile() || NOME_PROIBIDO.test(it.name) || !EXTENSOES.has(path.extname(it.name).toLowerCase())) continue;
        try { if (fs.statSync(abs).size > MAX_ARQUIVO) continue; } catch (_) { continue; }
        lista.push(r);
        if (lista.length > 3000) return;
      }
    };
    anda(base, '');
    lista.sort();
    cache = { em: agora(), lista, conjunto: new Set(lista) };
    return lista;
  }
  const permitido = (rel) => { arquivos(); return cache.conjunto.has(rel); };
  const normaliza = (rel) => String(rel || '').trim().replace(/\\/g, '/').replace(/^\.?\/+/, '');
  const linhasDe = (rel) => fs.readFileSync(path.join(base, rel), 'utf8').split(/\r?\n/);
  const corta = (s, onde = 0) => {
    if (s.length <= MAX_LINHA) return s;
    const ini = Math.max(0, Math.min(onde - 60, s.length - MAX_LINHA));
    return (ini ? '…' : '') + s.slice(ini, ini + MAX_LINHA) + (ini + MAX_LINHA < s.length ? '…' : '');
  };

  function buscar({ termo, pasta } = {}) {
    termo = String(termo || '').trim();
    if (termo.length < 2 || termo.length > 80) return { erro: 'termo', frase: 'Busque um termo de 2 a 80 letras.' };
    const p = normaliza(pasta).replace(/\/+$/, '');
    const alvo = termo.toLowerCase();
    const achados = [];
    let total = 0;
    for (const rel of arquivos()) {
      if (p && rel !== p && !rel.startsWith(p + '/')) continue;
      let ls; try { ls = linhasDe(rel); } catch (_) { continue; }
      for (let i = 0; i < ls.length; i++) {
        const k = ls[i].toLowerCase().indexOf(alvo);
        if (k < 0) continue;
        total++;
        if (achados.length < MAX_RESULTADOS) achados.push(`${rel}:${i + 1}: ${corta(ls[i].trim(), k)}`);
      }
    }
    return { termo, resultados: achados, total, cortado: total > achados.length ? `mostrando ${achados.length} de ${total}; refine o termo ou a pasta` : undefined };
  }

  function ler({ arquivo, de, ate } = {}) {
    const rel = normaliza(arquivo);
    if (!rel || rel.includes('..') || path.isAbsolute(String(arquivo || '')) || !permitido(rel)) return { erro: 'arquivo', frase: 'Esse arquivo não está entre os que posso ler. Use listar_arquivos ou buscar_no_codigo.' };
    const ls = linhasDe(rel);
    let a = Math.max(1, parseInt(de, 10) || 1);
    let b = parseInt(ate, 10) || a + MAX_LINHAS - 1;
    if (a > ls.length) return { erro: 'linha', frase: `O arquivo tem ${ls.length} linhas.`, linhas: ls.length };
    b = Math.min(ls.length, Math.max(a, b), a + MAX_LINHAS - 1);
    const trecho = [];
    for (let i = a; i <= b; i++) trecho.push(`${i}: ${corta(ls[i - 1])}`);
    return { arquivo: rel, de: a, ate: b, linhas: ls.length, trecho: trecho.join('\n') };
  }

  function listar({ pasta } = {}) {
    const p = normaliza(pasta).replace(/\/+$/, '');
    if (p.includes('..')) return { erro: 'pasta', frase: 'Pasta inválida.' };
    const dentro = arquivos().filter((r) => !p || r.startsWith(p + '/'));
    const itens = new Set();
    for (const r of dentro) { const resto = p ? r.slice(p.length + 1) : r; const i = resto.indexOf('/'); itens.add(i < 0 ? resto : resto.slice(0, i + 1)); }
    const lista = [...itens].sort().slice(0, 200);
    if (!lista.length) return { erro: 'pasta', frase: 'Não achei essa pasta.' };
    return { pasta: p || '.', itens: lista };
  }

  function consultarManual({ termo } = {}) {
    termo = String(termo || '').trim().toLowerCase();
    if (termo.length < 2) return { erro: 'termo', frase: 'Diga o assunto que quer no manual.' };
    let txt; try { txt = fs.readFileSync(path.join(base, manual), 'utf8'); } catch (_) { return { erro: 'manual', frase: 'Não achei o manual.' }; }
    const secoes = txt.split(/\n(?=#{2,3} )/);
    const achadas = secoes.filter((s) => s.toLowerCase().includes(termo)).slice(0, 3).map((s) => s.length > 3000 ? s.slice(0, 3000) + '…' : s);
    return achadas.length ? { secoes: achadas } : { secoes: [], frase: 'O manual não fala disso.' };
  }

  function errosRecentes({ horas } = {}) {
    const h = Math.min(72, Math.max(1, parseInt(horas, 10) || 24));
    const desde = agora() - h * 3600 * 1000;
    const extras = extrasPessoais();
    const lista = erros().filter((x) => x.em >= desde).slice(-40)
      .map((x) => `${new Date(x.em).toISOString().slice(0, 19).replace('T', ' ')} ${limpaPessoal(x.texto, extras).slice(0, 400)}`);
    return { horas: h, linhas: lista, frase: lista.length ? undefined : `Nenhum erro registrado nas últimas ${h} horas desde que o servidor ligou.` };
  }

  function versaoPublicada() {
    const r = {};
    try { r.app = JSON.parse(fs.readFileSync(path.join(base, 'app', 'web', 'versao.json'), 'utf8')).versao; } catch (_) { /* sem versão */ }
    try {
      const head = fs.readFileSync(path.join(base, '.git', 'HEAD'), 'utf8').trim();
      const ref = head.startsWith('ref: ') ? head.slice(5) : null;
      let id = ref ? null : head;
      if (ref) { try { id = fs.readFileSync(path.join(base, '.git', ref), 'utf8').trim(); } catch (_) {
        const packed = fs.readFileSync(path.join(base, '.git', 'packed-refs'), 'utf8').split('\n').find((l) => l.endsWith(' ' + ref));
        id = packed ? packed.split(' ')[0] : null; } }
      if (id) r.commit = id.slice(0, 7);
    } catch (_) { /* sem git */ }
    return r;
  }

  return { arquivos, buscar, ler, listar, consultarManual, errosRecentes, versaoPublicada };
}

/* Guarda as últimas mensagens de erro do servidor (console.error) em memória, para o modo Desenvolvimento.
   Não grava em disco; some quando o servidor reinicia. */
function guardaErros({ max = 200, agora = () => Date.now(), consola = console } = {}) {
  const lista = [];
  const original = consola.error;
  consola.error = (...a) => {
    try {
      const t = a.map((x) => (x instanceof Error ? (x.stack || x.message) : typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
      lista.push({ em: agora(), texto: t.slice(0, 2000) });
      if (lista.length > max) lista.splice(0, lista.length - max);
    } catch (_) { /* nunca atrapalha o log */ }
    original.apply(consola, a);
  };
  return { lista: () => lista.slice(), solta: () => { consola.error = original; } };
}

module.exports = { criaLeitura, guardaErros, limpaPessoal, MAX_LINHAS, MAX_RESULTADOS };
