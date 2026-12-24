/* cAirtinhas no celular. As regras de calculo e a leitura do relatorio vem de regras.mjs,
   que e extraido do index.html do computador: aqui nao se reescreve regra nenhuma.

   O que e desta tela: falar com a API, guardar o que ainda nao foi enviado (por conta),
   desenhar o mes em cartoes e a conta inversa da hora de saida. */

import * as R from './regras.mjs';
import { horaDeSaida, parseAlvo } from './calculo.mjs';
import { criaFila } from './fila.mjs';
import { api, DIRETO } from './backend.mjs';
import { atualizaLembrete } from './lembrete.mjs';
import { ehComputador } from './ambiente.mjs';
import { MUDANCAS, chaveDaMudanca, VERSAO_APP } from './novidades.mjs';

/* Endereço-base da página: '' no servidor próprio, '/Cartinhas' no GitHub Pages. */
const BASE = new URL('.', document.baseURI).pathname.replace(/\/$/, '');
const ROTA = () => location.pathname.slice(BASE.length).replace(/\/+$/, '') || '/';
if (DIRETO) document.documentElement.classList.add('direto');   // sem e-mail: ver backend.mjs

/* No computador, o endereço principal abre o cAirtinhas completo (/computador), que é o de sempre:
   esta tela é a do celular. Vale para tela grande com mouse (conta a tela do aparelho, não a janela, que no
   aplicativo instalado pode ser estreita); celular e tablet ficam aqui. Quem quiser
   esta tela no computador abre /?celular. Os atalhos do ícone (?atalho=) e as outras rotas
   (/usuarios, /conta, /esqueci, /senha-nova, /convite) não mudam. Só no servidor próprio: nas Pages não há /computador. */
const EH_COMPUTADOR = !DIRETO && !/[?&](celular|atalho)\b/.test(location.search) &&
  ehComputador({ matchMedia: typeof matchMedia === 'function' ? matchMedia : null, screen });
const NO_COMPUTADOR = EH_COMPUTADOR && ROTA() === '/';
if (NO_COMPUTADOR) location.replace(BASE + '/computador');

/* ---------- atalhos ---------- */

const $ = (id) => document.getElementById(id);
const esc = R.esc;
const TELAS = ['telaCarrega', 'telaErro', 'telaEntrar', 'telaConvite', 'telaSenha', 'telaEsqueci', 'telaUsuarios', 'telaConta', 'telaApp'];

let eu = null;              // conta aberta nesta sessao
let cur = null;             // mes na tela (AAAA-MM)
let months = {};            // AAAA-MM -> {meta, dias}
let dias = [];              // dias do mes na tela
let enviando = false;
let conflitos = [];
let aberto = null;          // data do cartao expandido

/* ---------- API ---------- */

const recado = (r, padrao) => (r.dado && r.dado.recado) || padrao || 'Não consegui falar com o servidor.';

function avisa(id, texto, classe) {
  const e = $(id);
  if (!e) return;
  e.className = 'aviso' + (classe ? ' ' + classe : '');
  e.setAttribute('role', classe === 'ruim' ? 'alert' : 'status');   // leitor de tela anuncia sozinho
  e.innerHTML = texto || '';
}

/* ---------- fila por conta ---------- */
/* A pendencia fica amarrada a matricula: quem entrar depois neste aparelho nao ve nem
   envia a edicao de quem estava antes. A logica esta em fila.mjs, para os testes poderem
   exercita-la contra o servidor de verdade. */

const fila = criaFila({ storage: localStorage, api, aoMudar: pintaFila });

function pintaFila(itens) {
  const e = $('fila');
  const n = (itens || fila.itens()).length;
  if (!eu) { e.innerHTML = ''; return; }
  if (!n) {
    e.innerHTML = '';   // o aviso de sem sinal fica no topo (#sinal)
    return;
  }
  e.innerHTML = `<span>${n} ${n === 1 ? 'dia ainda não enviado' : 'dias ainda não enviados'}</span>` +
    `<button class="leve" id="btnEnviar" type="button">Enviar agora</button>`;
  $('btnEnviar').onclick = () => envia(true);
}

/* Enfileira um dia e tenta mandar. So some da fila quando o servidor confirma. */
function enfileira(dia) {
  fila.poe(paraEnvio(dia));
  envia();
}

async function envia(aMao) {
  if (enviando || !eu || !fila.conta()) return;
  if (!navigator.onLine && !aMao) return;
  enviando = true;
  try {
    const r = await fila.envia((ym) => (months[ym] && months[ym].meta ? { nome: months[ym].meta.nome } : undefined));
    for (const s of r.enviados) {
      const ym = s.d.slice(0, 7);
      const d = dias.find((x) => x.d === s.d);
      if (d) d.rev = s.rev;
      const m = months[ym] && months[ym].dias.find((x) => x.d === s.d);
      if (m) m.rev = s.rev;
    }
    if (r.conflitos.length) { conflitos = r.conflitos; pintaConflitos(); }
    if (r.erro && r.erro.tipo === 'sessao') return paraEntrar(r.erro.recado);
    if (r.erro) avisa('avisoConflito', esc(r.erro.recado), 'ruim');
    desenha();
  } finally {
    enviando = false;
  }
}

/* Os campos que o servidor guarda como "extra" (os que so o cAirtinhas do computador usa, como o
   ponto facultativo) vao de volta como vieram: editar o dia aqui nao pode apaga-los. */
const paraEnvio = ({ salvoEm, ...x }) => ({
  ...x,
  d: x.d, rev: x.rev || 0, marcas: x.marcas || '', srpMarcas: x.srpMarcas || '',
  tipo: x.tipo || 'util', tipoManual: !!x.tipoManual,
  abono: x.abono == null || x.abono === '' ? null : String(x.abono),
  obs: x.obs || '', carga: x.carga || null, srp: x.srp || null, futuro: !!x.futuro,
});

/* ---------- conflitos ---------- */

function pintaConflitos() {
  if (!conflitos.length) { avisa('avisoConflito', ''); return; }
  const linhas = conflitos.map((c, i) => {
    const meu = c.meu || {};
    const dele = c.dele || {};
    return `<div class="conflito" data-c="${i}">
      <h3>${esc(R.br(c.d))}: este dia mudou nos dois lugares</h3>
      <p>Enviei a sua edição depois que o dia já tinha mudado em outro aparelho. Não gravei nada
         por cima: escolha qual fica.</p>
      <div class="lado"><b>No servidor:</b> ${esc(dele.marcas || 'sem marcações')}
        ${dele.abono ? ' · abono ' + esc(dele.abono) : ''}${dele.obs ? ' · ' + esc(dele.obs) : ''}</div>
      <div class="lado"><b>Nesta tela:</b> ${esc(meu.marcas || 'sem marcações')}
        ${meu.abono ? ' · abono ' + esc(meu.abono) : ''}${meu.obs ? ' · ' + esc(meu.obs) : ''}</div>
      <div class="linha">
        <button type="button" data-fica="meu" data-i="${i}">Ficar com a minha</button>
        <button type="button" class="leve" data-fica="dele" data-i="${i}">Ficar com a do servidor</button>
      </div>
    </div>`;
  }).join('');
  avisa('avisoConflito', linhas);
  for (const b of $('avisoConflito').querySelectorAll('[data-fica]')) {
    b.onclick = () => resolve(Number(b.dataset.i), b.dataset.fica);
  }
}

function resolve(i, qual) {
  const c = conflitos[i];
  if (!c) return;
  const ym = c.d.slice(0, 7);
  if (qual === 'dele') {
    poeDia(ym, c.dele);
  } else {
    const meu = { ...c.meu, rev: c.dele ? c.dele.rev : 0 };
    poeDia(ym, meu);
    enfileira(meu);
  }
  conflitos.splice(i, 1);
  pintaConflitos();
  desenha();
}

function poeDia(ym, d) {
  if (!d) return;
  const m = months[ym];
  if (!m) return;
  const i = m.dias.findIndex((x) => x.d === d.d);
  if (i >= 0) m.dias[i] = { ...m.dias[i], ...d, futuro: false };
  else m.dias.push({ ...d });
  if (ym === cur) usaMes(cur, true);
}

/* ---------- telas ---------- */

function mostra(qual) {
  for (const t of TELAS) $(t).hidden = t !== qual;
  $('topo').hidden = !['telaApp', 'telaUsuarios', 'telaConta'].includes(qual);
  document.title = qual === 'telaApp' ? 'cAirtinhas' : 'cAirtinhas · ' + ({ telaUsuarios: 'Usuários', telaEntrar: 'Entrar', telaConvite: 'Convite', telaSenha: 'Senha', telaEsqueci: 'Esqueci minha senha', telaConta: 'Minha conta', telaErro: 'Sem conexão' }[qual] || 'abrindo');
  const m = $(qual); if (m) m.removeAttribute('aria-busy');
  $('rodape').hidden = false;
  $('btnUsuarios').hidden = true;                       // virou a aba "Usuários", ao lado de Ponto e Férias
  $('btnConta').hidden = DIRETO || qual === 'telaConta';
  $('areas').hidden = $('topo').hidden;
  if (qual === 'telaApp' && eu) atualizaLembrete().catch(() => {});
  const naU = qual === 'telaUsuarios', naC = qual === 'telaConta';
  $('abaUsuarios').hidden = !(eu && eu.admin);
  for (const [id, on] of [['abaPonto', !naU && !naC], ['abaUsuarios', naU]]) {
    $(id).className = on ? 'pri' : 'leve'; $(id).setAttribute('aria-pressed', on ? 'true' : 'false');
  }
}

function paraEntrar(porque) {
  eu = null;
  soltaGloboAdmin();
  fila.sai();
  mostra('telaEntrar');
  pintaFila();
  if (porque) avisa('avisoEntrar', esc(porque), 'ruim');
}

/* ---------- entrar ---------- */

$('formEntrar').addEventListener('submit', async (e) => {
  e.preventDefault();
  avisa('avisoEntrar', '');
  $('btnEntrar').disabled = true;
  const r = await api('POST', '/api/entrar', { matricula: $('mat').value.trim(), senha: $('senha').value });
  $('btnEntrar').disabled = false;
  if (!r.ok) return avisa('avisoEntrar', esc(recado(r)), 'ruim');
  $('senha').value = '';
  await comeca();
});

$('btnEsqueci').addEventListener('click', () => {
  if (DIRETO) return avisa('avisoEntrar', 'Peça ao administrador um link de senha nova. Ele gera o link no cAirtinhas e manda para você pelo WhatsApp.', 'bom');
  $('quemEsqueci').value = $('mat').value.trim();
  history.pushState({}, '', BASE + '/esqueci'); rota();
});

/* ---------- esqueci minha senha ---------- */

$('formEsqueci').addEventListener('submit', async (e) => {
  e.preventDefault();
  const q = $('quemEsqueci').value.trim();
  if (!/^[0-9]{8}$/.test(q) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(q)) {
    return avisa('avisoEsqueci', 'Digite a matrícula, com oito algarismos, ou o e-mail completo.', 'ruim');
  }
  $('btnMandaLink').disabled = true;
  const r = await api('POST', '/api/recuperar', { quem: q });
  $('btnMandaLink').disabled = false;
  if (!r.ok) return avisa('avisoEsqueci', esc(recado(r)), 'ruim');
  // a mesma frase exista a conta ou não: a tela não conta quem usa o cAirtinhas
  avisa('avisoEsqueci', 'Se esses dados estiverem cadastrados, o link chega no seu e-mail em alguns minutos. Ele vale 20 minutos. Olhe também a caixa de spam. São até 3 links por hora.', 'bom');
});
$('btnVoltaEntrar').addEventListener('click', () => {
  if (EH_COMPUTADOR) { location.href = BASE + '/computador'; return; }
  history.pushState({}, '', BASE + '/'); rota();
});
async function pintaAjuda() {
  const r = await api('GET', '/api/suporte');
  const n = r.ok && r.dado.whatsapp;
  $('ajudaZap').hidden = !n;
  if (!n) return;
  $('ajudaTexto').textContent = 'Fale com o administrador pelo WhatsApp: ele gera um link de senha nova para você.';
  $('ajudaZap').href = `https://wa.me/${n}?text=` + encodeURIComponent('Oi! Esqueci a senha do cAirtinhas e estou sem acesso ao e-mail cadastrado. Pode me mandar um link de senha nova? Minha matrícula é ');
}

/* ---------- minha conta ---------- */

$('btnConta').addEventListener('click', () => { history.pushState({}, '', BASE + '/conta'); rota(); });
$('btnVoltaConta').addEventListener('click', () => $('btnVoltaApp').click());

function pintaConta() {
  $('contaQuem').textContent = `Matrícula ${eu.matricula}${eu.nome ? ' · ' + eu.nome : ''}`;
  $('contaEmail').textContent = `E-mail: ${eu.email}. É para ele que vai o link se você esquecer a senha.`;
  $('formApagar').hidden = !!eu.admin;
  $('apagarAdmin').hidden = !eu.admin;
  $('apagarSenha').value = $('apagarConfirma').value = '';
  $('btnApagar').disabled = true;
  avisa('avisoApagar', ''); avisa('avisoBaixar', '');
}
$('btnBaixar').addEventListener('click', async () => {
  $('btnBaixar').disabled = true;
  const r = await api('GET', '/api/conta/dados');
  $('btnBaixar').disabled = false;
  if (r.status === 401) return paraEntrar();
  if (!r.ok) return avisa('avisoBaixar', esc(recado(r)), 'ruim');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(r.dado, null, 2)], { type: 'application/json' }));
  a.download = 'cairtinhas-meus-dados.json';
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  avisa('avisoBaixar', `Arquivo gerado com ${r.dado.dias.length} dia(s) de ponto. Procure em Downloads.` +
    (fila.conta() ? ` ${fila.conta()} dia(s) que você editou ainda não foram enviados e não estão no arquivo.` : ''), 'bom');
});
const podeApagar = () => { $('btnApagar').disabled = !($('apagarSenha').value && $('apagarConfirma').value.trim().toUpperCase() === 'EXCLUIR'); };
$('apagarSenha').addEventListener('input', podeApagar);
$('apagarConfirma').addEventListener('input', podeApagar);
$('formApagar').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('btnApagar').disabled = true;
  const r = await api('POST', '/api/conta/apagar', { senha: $('apagarSenha').value, confirma: $('apagarConfirma').value });
  $('apagarSenha').value = '';
  if (r.status === 401) return paraEntrar();
  if (!r.ok) return avisa('avisoApagar', esc(recado(r)), 'ruim');
  limpaAparelho(eu.matricula);
  months = {}; dias = []; cur = null; conflitos = [];
  history.replaceState({}, '', BASE + '/');
  paraEntrar();
  $('mat').value = '';
  avisa('avisoEntrar', 'Sua conta e seus dados foram removidos.', 'bom');
});

/* Apagada a conta, sai também o que este aparelho guardava dela: edições não enviadas, a calculadora e a
   cópia do cAirtinhas do computador (esta só se for da mesma matrícula). O tema fica. */
function limpaAparelho(matricula) {
  try {
    localStorage.removeItem('cartinhas.app.fila.' + matricula);
    localStorage.removeItem('cartinhas.app.calc');
    let dono = null;
    try { dono = (JSON.parse(localStorage.getItem('cartinhas.v4.servidor')) || {}).conta; } catch (_) {}
    if (dono === matricula) for (const k of Object.keys(localStorage)) if (/^cartinhas\.v[34]/.test(k) && !k.endsWith('.tema')) localStorage.removeItem(k);
  } catch (_) {}
}

$('btnSair').addEventListener('click', async () => {
  if (fila.conta() && !confirm(`Você tem ${fila.conta()} dia(s) ainda não enviados. Eles ficam guardados neste aparelho e voltam quando você entrar de novo. Sair assim mesmo?`)) return;
  await api('POST', '/api/sair');
  paraEntrar();
});

/* Férias: a programação de férias fica no cAirtinhas completo, que abre direto nessa área. Só no servidor próprio. */
$('btnFerias').hidden = DIRETO;
/* Abas no alto: Ponto | Férias | Usuários (esta só para o administrador). */
$('abaPonto').addEventListener('click', () => { if ($('telaApp').hidden) $('btnVoltaApp').click(); });
$('abaUsuarios').addEventListener('click', () => { if ($('telaUsuarios').hidden) $('btnUsuarios').click(); });
$('btnFerias').addEventListener('click', () => { location.href = BASE + '/computador?ferias#ferias'; });
$('btnUsuarios').addEventListener('click', () => { history.pushState({}, '', BASE + '/usuarios'); rota(); });
$('btnVoltaApp').addEventListener('click', () => {
  if (EH_COMPUTADOR) { location.href = BASE + '/computador'; return; }   // no computador, volta ao cAirtinhas completo
  history.pushState({}, '', BASE + '/'); rota();
});

/* ---------- convite ---------- */

$('formConvite').addEventListener('submit', async (e) => {
  e.preventDefault();
  avisa('avisoConvite', '');
  const token = location.hash.slice(1);
  if (DIRETO) {
    const mat = $('matConvite').value.trim(), senha = $('senhaConvite').value;
    if (senha !== $('senhaConvite2').value) return avisa('avisoConvite', 'As duas senhas estão diferentes.', 'ruim');
    $('btnConvite').disabled = true;
    const c = await api('POST', '/api/convite/abrir', { token, matricula: mat, senha });
    $('btnConvite').disabled = false;
    if (!c.ok) return avisa('avisoConvite', esc(recado(c)), 'ruim');
    const e = await api('POST', '/api/entrar', { matricula: mat, senha });
    $('senhaConvite').value = $('senhaConvite2').value = '';
    history.replaceState({}, '', BASE + '/');   // tira o código do convite do endereço
    if (!e.ok) return avisa('avisoConvite', 'Conta criada. Volte à tela de entrada e entre com a matrícula e a senha.', 'bom');
    return comeca();
  }
  const pedeEmail = !$('emailConviteBox').hidden;
  if (pedeEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test($('emailConvite').value.trim())) return avisa('avisoConvite', 'Informe o seu e-mail.', 'ruim');
  const r = await api('POST', '/api/convite/abrir', { token, matricula: $('matConvite').value.trim(), email: pedeEmail ? $('emailConvite').value.trim() : undefined });
  if (!r.ok) return avisa('avisoConvite', esc(recado(r)), 'ruim');
  avisa('avisoConvite',
    `Pronto. Enviei um e-mail para <b>${esc(r.dado.dica || '')}</b> com o link para você criar a sua senha. ` +
    `Abra o e-mail nesse aparelho mesmo e toque no link.`, 'bom');
});

/* ---------- senha nova ---------- */

$('formSenha').addEventListener('submit', async (e) => {
  e.preventDefault();
  avisa('avisoSenha', '');
  if ($('senha1').value !== $('senha2').value) return avisa('avisoSenha', 'As duas senhas estão diferentes.', 'ruim');
  const token = location.hash.slice(1);
  const pede = !$('caixaMatSenha').hidden, matDig = $('matSenha').value.trim();
  if (pede && !/^[0-9]{8}$/.test(matDig)) return avisa('avisoSenha', 'Informe a sua matrícula, com oito algarismos.', 'ruim');
  const r = await api('POST', '/api/senha-nova', { token, senha: $('senha1').value, matricula: pede ? matDig : undefined });
  if (!r.ok) return avisa('avisoSenha', esc(recado(r)), 'ruim');
  /* Senha salva: já entra com ela, para a pessoa não ter de digitar tudo de novo numa tela de entrada vazia.
     A página recarrega no endereço principal, que no computador leva ao cAirtinhas completo. */
  const mat = r.dado && r.dado.matricula;
  const e2 = !DIRETO && mat ? await api('POST', '/api/entrar', { matricula: mat, senha: $('senha1').value }) : null;
  $('senha1').value = $('senha2').value = '';
  if (e2 && e2.ok) { avisa('avisoSenha', 'Senha salva. Abrindo o cAirtinhas…', 'bom'); location.replace(BASE + '/'); return; }
  avisa('avisoSenha', 'Senha salva. Pode entrar com a sua matrícula e essa senha.', 'bom');
  setTimeout(() => { history.pushState({}, '', BASE + '/'); location.hash = ''; rota(); if (mat) $('mat').value = mat; }, 1200);
});

/* ---------- usuarios (administrador) ---------- */

$('formConvidar').addEventListener('submit', async (e) => {
  e.preventDefault();
  avisa('avisoConvidar', '');
  const cMat = DIRETO ? $('convMat').value.trim() : '', cEmail = $('convEmail').value.trim();
  const canal = (e.submitter && e.submitter.dataset.canal) || 'email';
  if (DIRETO ? !/^[0-9]{8}$/.test(cMat) : (canal !== 'whatsapp' && !cEmail)) {
    return avisa('avisoConvidar', DIRETO ? 'Informe a matrícula, com oito algarismos.'
      : 'Informe o e-mail de quem vai receber o convite.', 'ruim');
  }
  const r = await api('POST', '/api/convites', { matricula: cMat || undefined, email: DIRETO ? undefined : cEmail, canal: DIRETO ? undefined : canal, nome: DIRETO ? undefined : $('convNome').value.trim() });
  if (!r.ok) return avisa('avisoConvidar', esc(recado(r)), 'ruim');
  $('convMat').value = ''; $('convEmail').value = ''; $('convNome').value = '';
  const trocou = r.dado.trocados ? ` O convite anterior para ${esc(r.dado.nome)} foi cancelado: só este vale.` : '';
  if (r.dado.enviado) {
    avisa('avisoConvidar', `Convite enviado para <b>${esc(r.dado.email)}</b>. A pessoa abre o e-mail, toca no link, informa a matrícula e cria a senha. O convite vale 48 horas.` + trocou, 'bom');
    await carregaUsuarios();
    return;
  }
  avisa('avisoConvidar',
    (canal === 'email' && !r.dado.matricula ? 'Não consegui enviar o e-mail agora. ' : '') +
    `Convite criado${r.dado.nome || r.dado.matricula || r.dado.email ? ' para ' + esc(r.dado.nome || r.dado.matricula || r.dado.email) : ''}.${trocou} Agora é só mandar para a pessoa:` +
    `<div class="linha" style="margin-top:8px">` +
    `<a class="icone" style="line-height:40px;text-decoration:none" href="${esc(r.dado.whatsapp)}" target="_blank" rel="noopener">Compartilhar pelo WhatsApp</a>` +
    `<button type="button" class="leve" id="btnCopia">Copiar link</button></div>` +
    `<p class="mut" style="margin-top:8px">O convite vale 48 horas. ` +
    (DIRETO ? 'A pessoa abre o link, informa a matrícula e escolhe a própria senha.' : 'A pessoa abre o link, informa a matrícula e o e-mail dela, e cria a senha pelo e-mail que chega.') + `</p>`, 'bom');
  const copia = $('btnCopia');
  if (copia) copia.onclick = async () => {
    try { await navigator.clipboard.writeText(r.dado.link); copia.textContent = 'Link copiado'; }
    catch (_) { prompt('Copie o link do convite:', r.dado.link); }
  };
  await carregaUsuarios();
});

async function carregaUsuarios() {
  if (!DIRETO && !EH_COMPUTADOR) atualizaDeploy();   // botão de publicar: só no celular
  if (!DIRETO) pintaSuporte();
  const [c, u] = await Promise.all([api('GET', '/api/convites'), api('GET', '/api/usuarios')]);
  if (c.status === 401 || u.status === 401) return paraEntrar();
  if (c.status === 403) { $('listaConvites').innerHTML = '<p class="mut">Só o administrador vê os convites.</p>'; return; }
  const v = c.dado.vagas || {};
  $('vagas').textContent = `${v.ativas} conta(s) ativa(s) e ${v.reservadas} convite(s) aberto(s), de ${v.total} vagas. Livres: ${v.livres}.`;
  const conv = c.dado.convites || [];
  $('nConvites').textContent = `(${conv.length})`;
  $('btnCancelaTodos').hidden = conv.length < 2;
  $('btnCancelaTodos').onclick = async () => {
    if (!confirm(`Cancelar os ${conv.length} convites? Os links deixam de valer e as vagas voltam a ficar livres. As contas já criadas não mudam.`)) return;
    $('btnCancelaTodos').disabled = true;
    let falhou = 0;
    for (const x of conv) if (!(await api('POST', `/api/convites/${x.id}/cancelar`)).ok) falhou++;
    $('btnCancelaTodos').disabled = false;
    avisa('avisoConvidar', falhou ? `Não consegui cancelar ${falhou} convite(s). Tente de novo.` : 'Convites cancelados. As vagas estão livres.', falhou ? 'ruim' : 'bom');
    await carregaUsuarios();
  };
  $('listaConvites').innerHTML = conv.length ? conv.map((x) => `
    <div class="dia">
      <div class="cab"><span class="data">${esc(x.nome || x.matricula || x.email || 'sem nome')}</span>
        <span class="sem">${esc([x.nome && x.matricula, (x.nome || x.matricula) && x.email].filter(Boolean).join(' · '))}</span></div>
      <div class="nota">${DIRETO ? 'esperando a pessoa abrir o link' : x.estado === 'pendente' ? 'link mandado pelo WhatsApp · esperando a pessoa abrir' : !x.matricula ? 'convite enviado por e-mail' : 'e-mail de confirmação enviado'} ·
        vale até ${esc(new Date(x.expira_em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }))}</div>
      <div class="linha" style="margin-top:8px">
        <button type="button" class="leve" data-ren="${x.id}">Renovar</button>
        <button type="button" class="leve" data-can="${x.id}">Cancelar</button>
      </div>
    </div>`).join('') : '<p class="mut">Nenhum convite aberto.</p>';
  for (const b of $('listaConvites').querySelectorAll('[data-ren]')) {
    b.onclick = async () => {
      const r = await api('POST', `/api/convites/${b.dataset.ren}/renovar`);
      if (r.ok && r.dado.enviado) {
        avisa('avisoConvidar', 'Convite renovado e enviado de novo por e-mail. O link anterior deixou de valer.', 'bom');
      } else if (r.ok) {
        avisa('avisoConvidar', `Convite renovado. O link anterior, e o e-mail que já tinha sido enviado, deixaram de valer.` +
          `<div class="linha" style="margin-top:8px"><a class="icone" style="line-height:40px;text-decoration:none" href="${esc(r.dado.whatsapp)}" target="_blank" rel="noopener">Compartilhar pelo WhatsApp</a></div>`, 'bom');
      } else avisa('avisoConvidar', esc(recado(r)), 'ruim');
      await carregaUsuarios();
    };
  }
  for (const b of $('listaConvites').querySelectorAll('[data-can]')) {
    b.onclick = async () => {
      if (!confirm('Cancelar este convite? Os links deixam de valer e a vaga volta a ficar livre.')) return;
      await api('POST', `/api/convites/${b.dataset.can}/cancelar`);
      await carregaUsuarios();
    };
  }
  const contas = (u.dado.contas || []);
  $('listaContas').innerHTML = contas.map((x) => `
    <div class="dia">
      <div class="cab"><span class="data">${esc(x.matricula)}</span>
        <span class="sem">${esc(x.email)}</span>
        <span class="vale">${x.admin ? 'administrador' : ''}</span></div>
      <div class="nota">${x.ativa ? 'ativa' : 'ainda não ativada'} desde ${esc(new Date(x.criada_em).toLocaleDateString('pt-BR'))}</div>
      ${DIRETO || (x.ativa && !x.admin) ? `<div class="linha" style="margin-top:8px"><button type="button" class="leve" data-senha="${esc(x.id)}">Gerar link de senha nova</button></div>` : ''}
    </div>`).join('');
  for (const b of $('listaContas').querySelectorAll('[data-senha]')) {
    b.onclick = async () => {
      const r = await api('POST', `/api/contas/${b.dataset.senha}/link-senha`);
      if (!r.ok) return avisa('avisoConvidar', esc(recado(r)), 'ruim');
      avisa('avisoConvidar', `Link de senha nova para a matrícula ${esc(r.dado.matricula)}. Vale 60 minutos e só funciona uma vez.` +
        `<div class="linha" style="margin-top:8px"><a class="icone" style="line-height:40px;text-decoration:none" href="${esc(r.dado.whatsapp)}" target="_blank" rel="noopener">Compartilhar pelo WhatsApp</a>` +
        `<button type="button" class="leve" id="btnCopiaSenha">Copiar link</button></div>`, 'bom');
      const c = $('btnCopiaSenha');
      if (c) c.onclick = async () => { try { await navigator.clipboard.writeText(r.dado.link); c.textContent = 'Link copiado'; } catch (_) { prompt('Copie o link:', r.dado.link); } };
      scrollTo({ top: 0, behavior: 'smooth' });
    };
  }
}

/* WhatsApp de ajuda: o número que aparece em "Esqueci minha senha" */
const numeroLegivel = (n) => String(n || '').replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '$1 $2-$3');
async function pintaSuporte() {
  const r = await api('GET', '/api/suporte');
  if (!r.ok) return;
  $('cartaoSuporte').hidden = false;
  if (document.activeElement !== $('suporteNumero')) $('suporteNumero').value = numeroLegivel(r.dado.whatsapp);
}
$('formSuporte').addEventListener('submit', async (e) => {
  e.preventDefault();
  const r = await api('POST', '/api/suporte', { whatsapp: $('suporteNumero').value });
  if (!r.ok) return avisa('avisoSuporte', esc(recado(r)), 'ruim');
  $('suporteNumero').value = numeroLegivel(r.dado.whatsapp);
  avisa('avisoSuporte', r.dado.whatsapp ? 'Número salvo. Ele já aparece em “Esqueci minha senha”.' : 'Sem número: a tela pede para falar com quem convidou.', 'bom');
});

let timerDeploy;
async function atualizaDeploy() {
  const r = await api('GET', '/api/deploy');
  if (!r.ok) {
    if (!$('cartaoDeploy').hidden && $('btnDeploy').disabled) timerDeploy = setTimeout(atualizaDeploy, 3000);
    return;
  }
  if (!r.dado.disponivel) return;
  $('cartaoDeploy').hidden = false;
  $('estadoDeploy').textContent = r.dado.mensagem;
  $('btnDeploy').disabled = r.dado.estado === 'executando';
  clearTimeout(timerDeploy);
  if (r.dado.estado === 'executando') timerDeploy = setTimeout(atualizaDeploy, 3000);
}
$('btnDeploy').addEventListener('click', async () => {
  if (!confirm('Publicar a versão mais recente da ramificação principal do GitHub? O aplicativo ficará indisponível por alguns instantes.')) return;
  $('btnDeploy').disabled = true;
  $('estadoDeploy').textContent = 'Solicitando publicação...';
  const r = await api('POST', '/api/deploy');
  if (!r.ok) {
    $('estadoDeploy').textContent = r.dado.recado || 'Não foi possível iniciar a publicação. Verifique a conexão e tente novamente.';
    $('btnDeploy').disabled = false;
    return;
  }
  $('estadoDeploy').textContent = 'Publicação em andamento. A conexão pode cair por alguns instantes.';
  // O servidor reinicia durante a publicação; uma falha temporária da rede não é resultado final.
  let tentativas = 0;
  async function acompanha() {
    const s = await api('GET', '/api/deploy');
    if (s.ok && s.dado.estado !== 'executando') {
      $('estadoDeploy').textContent = s.dado.mensagem;
      $('btnDeploy').disabled = false;
    } else if (++tentativas < 120) timerDeploy = setTimeout(acompanha, 3000);
    else { $('estadoDeploy').textContent = 'Ainda não consegui conferir o resultado. Abra esta tela novamente em instantes.'; $('btnDeploy').disabled = false; }
  }
  timerDeploy = setTimeout(acompanha, 3000);
});

/* ---------- meses ---------- */

const ymDe = (d) => d.slice(0, 7);
const hojeYM = () => R.hoje().slice(0, 7);

/* Completa o mes com os dias que ainda nao vieram no relatorio, como a pagina do
   computador faz: fim de semana vira folga, feriado vira feriado. */
function completaMes(ym, lista) {
  const tem = new Set(lista.map((x) => x.d));
  const d = new Date(ym + '-01T12:00');
  const m = d.getMonth();
  const fora = [];
  for (; d.getMonth() === m; d.setDate(d.getDate() + 1)) {
    const s = R.iso(d);
    if (tem.has(s)) continue;
    const w = d.getDay();
    const n = R.mk(s, (w === 0 || w === 6) ? 'folga' : R.ehFeriado(s) ? 'feriado' : 'util', '');
    n.futuro = true;
    n.rev = 0;
    fora.push(n);
  }
  return lista.concat(fora).sort((a, b) => (a.d < b.d ? -1 : 1));
}

async function carregaMes(ym) {
  const r = await api('GET', '/api/mes/' + ym);
  if (r.status === 401) { paraEntrar(); return null; }
  if (!r.ok) return null;
  months[ym] = { meta: r.dado.meta || null, dias: r.dado.dias || [] };
  return months[ym];
}

function listaMeses() {
  const ks = new Set(Object.keys(months));
  const d = new Date(R.hoje() + 'T12:00');
  d.setDate(15);
  d.setMonth(d.getMonth() - 2);
  for (let i = 0; i < 3; i++) { ks.add(R.iso(d).slice(0, 7)); d.setMonth(d.getMonth() + 1); }
  if (cur) ks.add(cur);
  return [...ks].sort().reverse();
}

function pintaMeses() {
  const ks = listaMeses();
  $('mesSel').innerHTML = ks.map((k) => `<option value="${esc(k)}"${k === cur ? ' selected' : ''}>${esc(R.cap(R.nomeMes(k)))}</option>`).join('');
  $('mesTit').textContent = 'Dias de ' + R.nomeMes(cur);
}

function usaMes(ym, soRedesenha) {
  cur = ym;
  const m = months[ym] || { meta: null, dias: [] };
  months[ym] = m;
  dias = completaMes(ym, m.dias.map((x) => ({ ...x })));
  R.defineDias(dias);
  if (!soRedesenha) pintaMeses();
  desenha();
}

$('mesSel').addEventListener('change', async () => {
  const ym = $('mesSel').value;
  if (!months[ym]) await carregaMes(ym);
  usaMes(ym);
});

/* ---------- desenho do mes ---------- */

function desenha() {
  if (!eu) return;
  const T = R.totals(true, false, dias);
  pintaSaldo(T);
  pintaDias();
  pintaCalculo(T);
  pintaFila();
}

function pintaSaldo(T) {
  const s = T.saldo;
  $('saldo').className = 'saldo' + (s < 0 ? ' deve' : '');
  $('saldoLbl').textContent = 'Saldo de ' + R.nomeMes(cur);
  $('saldoBig').textContent = (s < 0 ? '−' : s > 0 ? '+' : '') + R.fmt(Math.abs(s)).replace('−', '');
  $('saldoVerd').textContent = s < 0 ? 'Você está devendo' : s > 0 ? 'Você está sobrando' : 'Está em dia';

  /* Dias uteis que ainda faltam, para dizer quanto da para trabalhar a menos ou a mais. */
  const faltam = dias.filter(R.faltaTrabalhar).length;
  const partes = [
    `<div><span>Crédito no mês</span><b>${esc(R.fmt(T.cred))}</b></div>`,
    `<div><span>Débito no mês</span><b>${esc(R.fmt(T.deb))}</b></div>`,
  ];
  if (T.irr) partes.push(`<div><span>Crédito irregular (fora do banco)</span><b>${esc(R.fmt(T.irr))}</b></div>`);
  if (faltam && cur === hojeYM()) {
    const porDia = Math.round(Math.abs(s) / faltam);
    partes.push(`<div><span>${faltam} dia(s) útil(eis) até o fim do mês</span><b>${s < 0 ? '+' : '−'}${esc(R.hm(porDia))} por dia</b></div>`);
  }
  $('saldoAlts').innerHTML = partes.join('');
}

function pintaDias() {
  const h = R.hoje();
  const ordem = [...dias].sort((a, b) => (a.d < b.d ? -1 : 1));   // do dia 1 ao último, como no computador
  $('dias').innerHTML = ordem.map((x) => {
    const r = R.calcDay(x);
    const vale = r.fora ? '' : r.cred ? `+${R.hm(r.cred)}` : r.deb ? `−${R.hm(r.deb)}` : r.extra ? `extra ${R.hm(r.extra)}` : '0:00';
    const classe = r.cred ? 'c' : r.deb ? 'd' : '';
    const naFila = fila.tem(x.d);
    return `<div class="dia ${esc(x.tipo)}${x.d === h ? ' hoje' : ''}${aberto === x.d ? ' aberto' : ''}" data-d="${esc(x.d)}">
      <div class="cab" role="button" tabindex="0" aria-expanded="${aberto === x.d}">
        <span class="data">${esc(x.d.slice(8))}/${esc(x.d.slice(5, 7))}</span>
        <span class="sem">${esc(R.WD[R.wd(x.d)])}${x.tipo !== 'util' ? ' · ' + esc({ folga: 'folga', feriado: 'feriado', ferias: 'férias' }[x.tipo]) : ''}</span>
        <span class="vale ${classe}">${esc(vale)}</span>
      </div>
      ${x.marcas || !(x.obs || (r.fora && x.d >= h)) ? `<div class="marcas">${esc(x.marcas || '—')}${r.odd ? ' <span class="nota">(marcação ímpar)</span>' : ''}</div>` : ''}
      ${x.obs ? `<div class="nota">${esc(x.obs)}</div>` : ''}
      ${r.fora && x.d >= h ? '<div class="nota">ainda não entra no saldo</div>' : ''}
      ${naFila ? '<div class="nota">editado aqui, ainda não enviado</div>' : ''}
      <div class="campos">
        <div><label>Marcações — um campo para cada hora</label>
          <div class="mk">${R.emCampos(x.marcas).map((v, k) => `<input data-m="${k}" value="${esc(v)}" inputmode="numeric" placeholder="--:--" aria-label="${esc(R.ROTM[k] || 'Batida ' + (k + 1))}" title="${esc(R.ROTM[k] || 'Batida ' + (k + 1))}">`).join('')}</div></div>
        <div class="grade2">
          <div><label>Abono</label><input data-f="abono" value="${esc(x.abono || '')}" placeholder="0:00"></div>
          <div><label>Tipo do dia</label><select data-f="tipo">${R.TIPOS.map((t) =>
            `<option value="${t}"${t === x.tipo ? ' selected' : ''}>${({ util: 'dia útil', folga: 'folga', feriado: 'feriado', ferias: 'férias' })[t]}</option>`).join('')}</select></div>
        </div>
        <div><label>Observação</label><input data-f="obs" value="${esc(x.obs || '')}"></div>
        <div class="nota">Trabalhado ${esc(R.hm(r.worked))} · jornada ${esc(R.hm(r.carga))}${x.srpMarcas && R.normM(x.srpMarcas) !== R.normM(x.marcas) ? ' · no SRP: ' + esc(x.srpMarcas) : ''}</div>
      </div>
    </div>`;
  }).join('');

  for (const el of $('dias').querySelectorAll('.dia')) {
    const alterna = () => {
      aberto = aberto === el.dataset.d ? null : el.dataset.d;
      pintaDias();
      const c = $('dias').querySelector(`[data-d="${aberto || el.dataset.d}"] .cab`);
      if (c) c.focus({ preventScroll: true });
    };
    const cab = el.querySelector('.cab');
    cab.onclick = alterna;
    cab.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); alterna(); } };
    for (const campo of el.querySelectorAll('[data-f]')) {
      campo.onchange = () => editaDia(el.dataset.d, campo.dataset.f, campo.value);
    }
    /* Um campo por hora: a linha de marcações é remontada na ordem dos campos. */
    const mk = el.querySelector('.mk');
    if (mk) for (const campo of mk.querySelectorAll('input[data-m]')) {
      campo.onchange = () => {
        const este = R.comDoisPontos(campo.value).trim();
        /* colar a linha inteira num campo só vale pela linha inteira, em vez de somar com o resto */
        const linha = este.split(/\s+/).filter(Boolean).length > 1 ? este
          : [...mk.querySelectorAll('input[data-m]')].map((c) => R.comDoisPontos(c.value).trim()).filter(Boolean).join(' ');
        editaDia(el.dataset.d, 'marcas', linha);
      };
    }
  }
}

function editaDia(data, campo, valor) {
  const x = dias.find((d) => d.d === data);
  if (!x) return;
  if (campo === 'marcas') valor = R.comDoisPontos(valor);
  if (campo === 'marcas' && R.marcInvalida(valor)) {
    avisa('avisoConflito', `Não entendi “${esc(valor)}”. Escreva cada hora como 08:00, ou sem os dois pontos: 0800.`, 'ruim');
    return;
  }
  avisa('avisoConflito', '');
  if (campo === 'tipo') { x.tipo = valor; x.tipoManual = true; }
  else x[campo] = valor;
  x.futuro = false;
  const m = months[cur];
  const i = m.dias.findIndex((d) => d.d === data);
  if (i >= 0) m.dias[i] = { ...m.dias[i], ...x };
  else m.dias.push({ ...x });
  enfileira(x);
  desenha();
}

/* ---------- calculo do dia ---------- */

const CAMPOS = ['cE1', 'cS1', 'cE2', 'cS2', 'cJ', 'cAlvo'];

/* As quatro batidas digitadas viram a mesma string de marcacoes que a tabela usa, com o
   mesmo tratamento de turno que passa da meia-noite. */
function marcasDigitadas() {
  return CAMPOS.slice(0, 4).map((id) => $(id).value.trim()).filter(Boolean).join(' ');
}

function diaSimulado(J) {
  const h = R.hoje();
  const arr = cur === hojeYM() ? dias : ((months[hojeYM()] && months[hojeYM()].dias) || []);
  const xh = arr.find((d) => d.d === h);
  return { ...(xh || { d: h, tipo: 'util', marcas: '', srpMarcas: '' }), carga: J, futuro: false };
}

function pintaCalculo(T) {
  const contrib = (r) => (r.fora ? 0 : r.cred - r.deb);
  const h = R.hoje();
  const arr = cur === hojeYM() ? dias : ((months[hojeYM()] && months[hojeYM()].dias) || []);
  const xh = arr.find((d) => d.d === h);
  const S = T.saldo - (xh ? contrib(R.calcDay(xh)) : 0);

  const v = (id) => R.toM($(id).value || '');
  let E1 = v('cE1'), S1 = v('cS1'), E2 = v('cE2'), S2 = v('cS2');
  const J = v('cJ') ?? 480;
  { let ant = E1, add = 0; const aj = (m) => { if (m == null) return m; if (ant != null && m + add < ant) add += 1440; ant = m + add; return m + add; }; S1 = aj(S1); E2 = aj(E2); S2 = aj(S2); }
  try { localStorage.setItem('cartinhas.app.calc', JSON.stringify(CAMPOS.map((i) => $(i).value))); } catch (_) {}

  const manha = (E1 != null && S1 != null) ? S1 - E1 : null;
  const tarde = (E2 != null && S2 != null) ? S2 - E2 : null;
  const semAlm = S1 == null && E2 == null;
  let total = null;
  if (semAlm && E1 != null && S2 != null) total = S2 - E1;
  else if (manha != null && tarde != null) total = manha + tarde;

  const sim = diaSimulado(J);
  let out = '';
  if (total != null) {
    const r = R.calcDay(sim, marcasDigitadas());
    const sal = r.cred - r.deb;
    $('calcDiaLbl').textContent = `Hoje, ${R.br(h)}: ${(sal < 0 ? '−' : '+')}${R.hm(sal)} no dia`;
    if (r.desc) out += `<p>O SRP desconta ${esc(R.hm(r.desc))} porque o intervalo foi menor que 1 h.</p>`;
    if (sim.tipo !== 'util') out += `<p>Hoje está como ${esc({ folga: 'fim de semana', feriado: 'feriado', ferias: 'férias' }[sim.tipo] || sim.tipo)}: as horas viram hora extra paga, fora do banco.</p>`;
    if (r.tol) out += `<p>${esc(R.hm(r.tol))} ${r.tol > 0 ? 'a mais' : 'a menos'} ficam na tolerância de 10 min e não entram no saldo.</p>`;
    if (r.extra && sim.tipo === 'util') out += `<p>${esc(R.hm(r.extra))} de hora extra autorizada: é paga e fica fora do banco.</p>`;
    if (r.abono) out += `<p>O abono de ${esc(R.hm(r.abono))} cobre ${r.deb ? 'parte do' : 'o'} débito do dia.</p>`;
    if (r.irr) out += `<p>Passou de +2:00: ${esc(R.hm(r.irr))} vira crédito irregular.</p>`;
    out += `<p>Com esse dia, o mês fica em <b>${esc(R.fmt(S + contrib(r), true))}</b>.</p>`;
  } else {
    $('calcDiaLbl').textContent = `Hoje é ${R.br(h)}. Digite a entrada e o almoço.`;
  }

  const alvo = parseAlvo($('cAlvo').value);
  if (S2 == null && E1 != null && alvo != null) {
    const q = horaDeSaida(E1, S1, E2, J, alvo, sim);
    if (q.saida != null) {
      const rs = R.calcDay(sim, [E1, S1, E2, q.saida].filter((m) => m != null).map(R.clock).join(' '));
      const efd = rs.cred - rs.deb;
      out = `<p><b style="font-size:20px">Pode ir embora às ${esc(R.clock(q.saida))}</b><br>` +
        `o dia fecha em ${esc((efd < 0 ? '−' : '+') + R.hm(efd))} · o mês fica em ${esc(R.fmt(S + contrib(rs), true))}</p>` +
        (q.semAlm && q.meta > J ? '<p>Sem almoço informado: como passa da jornada, já contei 1 h de intervalo.</p>' : '') +
        (q.bruto !== q.alvo ? `<p>Para o dia fechar em ${esc((q.alvo < 0 ? '−' : '+') + R.hm(q.alvo))} no banco, a conta pede ${esc(R.hm(Math.abs(q.bruto)))} ${q.bruto < 0 ? 'a menos' : 'a mais'} que a jornada, porque ${q.heA && q.alvo > 0 ? esc(R.hm(q.heA)) + ' de hora extra autorizada é paga à parte' : 'o abono de ' + esc(R.hm(q.abA)) + ' cobre parte do débito'}.</p>` : '') +
        out;
    } else {
      out = '<p>Informe a saída e a volta do almoço (ou deixe as duas em branco) para eu calcular a hora de saída.</p>' + out;
    }
  } else if (E1 == null) {
    out = '<p>Digite a entrada e o almoço. Com a saída em branco, eu digo a que horas você pode ir embora para o saldo que você escolher.</p>' + out;
  } else if (alvo == null && S2 == null) {
    out = '<p>Escreva o saldo desejado como +0:30, −1:00 ou 0:00.</p>' + out;
  }
  $('calcSaida').innerHTML = out;
}

for (const id of CAMPOS) {
  $(id).addEventListener('input', () => { if (eu) pintaCalculo(R.totals(true, false, dias)); });
}

/* 0800 vira 08:00 ao sair do campo; o teclado numérico do celular não tem os dois pontos. */
for (const id of CAMPOS.slice(0, 5)) {
  $(id).addEventListener('blur', () => { $(id).value = R.comDoisPontos($(id).value).trim(); });
}

$('btnHoje').addEventListener('click', () => {
  const x = dias.find((d) => d.d === R.hoje());
  const m = x ? R.parseList(x.marcas) : [];
  $('cJ').value = R.clock(x && x.carga ? x.carga : 480);
  const v = m.length === 2 ? [m[0], null, null, m[1]] : [m[0], m[1], m[2], m[3]];
  CAMPOS.slice(0, 4).forEach((id, k) => { $(id).value = v[k] != null ? R.clock(v[k]) : ''; });
  pintaCalculo(R.totals(true, false, dias));
});

/* ---------- importar o relatorio ---------- */

$('arq').addEventListener('change', async (e) => {
  const f = e.target.files && e.target.files[0];
  if (!f) return;
  avisa('avisoImp', 'Lendo o arquivo…');
  try {
    const texto = /\.txt$/i.test(f.name) || f.type === 'text/plain' ? await f.text() : await lePdf(f);
    await importa(texto);
  } catch (err) {
    avisa('avisoImp', 'Não consegui ler esse arquivo: ' + esc(err.message), 'ruim');
  }
  e.target.value = '';
});

async function lePdf(file) {
  const lib = await import('./vendor/pdf.min.mjs');
  lib.GlobalWorkerOptions.workerSrc = './vendor/pdf.worker.min.mjs';
  /* isEvalSupported:false: o PDF nao executa script na pagina (CVE-2024-4367) */
  const doc = await lib.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise;
  /* As linhas são montadas como no cAirtinhas do computador (index.html, readPdf): os pedaços de
     texto juntos por altura e, em cada linha, da esquerda para a direita. Na ordem em que o PDF
     guarda os pedaços, o valor vem antes do rótulo ("29/07/2013 Admissão:") e a data de admissão
     virava um dia de ponto. */
  const linhas = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const pag = await doc.getPage(p);
    const c = await pag.getTextContent();
    const porAltura = new Map();
    for (const it of c.items) {
      if (!it.str.trim()) continue;
      const y = Math.round(it.transform[5] / 3) * 3;
      if (!porAltura.has(y)) porAltura.set(y, []);
      porAltura.get(y).push([it.transform[4], it.str]);
    }
    [...porAltura.entries()].sort((a, b) => b[0] - a[0])
      .forEach(([, r]) => linhas.push(r.sort((a, b) => a[0] - b[0]).map((v) => v[1]).join(' ')));
  }
  return linhas.join('\n');
}

async function importa(texto) {
  const novos = R.parseReport(texto);
  if (!novos.length) {
    return avisa('avisoImp', 'Não encontrei nenhuma linha com data (dd/mm/aaaa) nesse arquivo. Use o PDF do Relatório Espelho de Ponto.', 'ruim');
  }
  const info = R.parseMeta(texto);
  /* Todos os meses que vieram no relatório, como no computador. Antes valia só o mês da primeira
     data: um relatório de dois meses perdia o segundo, e uma data solta no cabeçalho levava tudo
     para o mês errado. */
  const meses = [...new Set(novos.map((x) => ymDe(x.d)))].sort();
  let n = 0, confirmaTitular = false;
  const comConflito = [];
  for (const ym of meses) {
    if (!months[ym]) await carregaMes(ym);
    const antigos = (months[ym] && months[ym].dias) || [];
    const u = R.uneDias(antigos, novos, ym);
    const porData = new Map(antigos.map((x) => [x.d, x]));
    const paraMandar = u.days
      .filter((x) => u.vindos.has(x.d))
      .map((x) => ({ ...x, rev: (porData.get(x.d) || {}).rev || 0 }));

    const corpo = { ym, meta: info && info.nome ? { nome: info.nome.trim(), periodo: info.periodo } : undefined, dias: paraMandar.map(paraEnvio) };
    let r = await api('POST', '/api/dias', confirmaTitular ? { ...corpo, confirmaTitular: true } : corpo);

    if (r.status === 409 && r.dado.erro === 'titular_diferente') {
      const vai = confirm(`Este relatório está em nome de ${r.dado.doArquivo}, e esta conta é de ${r.dado.daConta}. ` +
        `Não importei nada, para não misturar o ponto de duas pessoas.\n\nImportar mesmo assim?`);
      if (!vai) return avisa('avisoImp', `Não importei nada: o relatório é de ${esc(r.dado.doArquivo)} e a conta é de ${esc(r.dado.daConta)}.`, 'ruim');
      confirmaTitular = true;
      r = await api('POST', '/api/dias', { ...corpo, confirmaTitular: true });
    }
    if (r.status === 401) return paraEntrar();
    if (!r.ok && r.status !== 409) return avisa('avisoImp', esc(recado(r)), 'ruim');

    await carregaMes(ym);
    n += (r.dado.salvos || []).length;
    for (const c of (r.dado.conflitos || [])) comConflito.push({ ...c, meu: paraMandar.find((x) => x.d === c.d) });
  }
  usaMes(meses[meses.length - 1]);
  if (comConflito.length) { conflitos = comConflito; pintaConflitos(); }
  avisa('avisoImp', `Importei ${n} dia(s) de ${esc(meses.map(R.nomeMes).join(' e '))}.` +
    (comConflito.length ? ` ${comConflito.length} dia(s) mudaram em outro aparelho e estão esperando você escolher.` : ''), 'bom');
}

/* ---------- virada do dia ---------- */

function conferiaDia() {
  // Sem conta aberta (tela de senha, convite ou entrada) não há mês para recarregar: buscar daria
  // 401 e jogaria a pessoa para a tela de entrada no meio da criação da senha.
  if (!eu) return false;
  const h = R.iso(new Date());
  if (h === R.hoje()) return false;
  R.defineHoje(h);
  if (cur !== h.slice(0, 7) && !months[h.slice(0, 7)]) carregaMes(h.slice(0, 7)).then(() => usaMes(h.slice(0, 7)));
  else desenha();
  return true;
}
window.addEventListener('focus', conferiaDia);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { conferiaDia(); envia(); } });
window.addEventListener('online', () => { pintaFila(); envia(); });
window.addEventListener('offline', pintaFila);

/* ---------- rotas ---------- */

async function rota() {
  const p = ROTA();
  if (p === '/convite') {
    mostra('telaConvite');
    if (!DIRETO) {
      const c = await api('GET', '/api/convite/' + encodeURIComponent(location.hash.slice(1)));
      $('emailConviteBox').hidden = !(c.ok && c.dado.pedeEmail);
      $('emailConvite').required = !$('emailConviteBox').hidden;
      if (c.ok && c.dado.pedeEmail) document.querySelector('#formConvite p.so-email').textContent = 'Informe a sua matrícula e o seu e-mail. Enviamos para esse e-mail o link para você criar a sua senha.';
      if (!c.ok) avisa('avisoConvite', 'Esse convite não vale mais. Peça um novo a quem convidou.', 'ruim');
    }
    return;
  }
  if (p === '/senha-nova') {
    const token = location.hash.slice(1);
    const r = await api('GET', '/api/link/' + encodeURIComponent(token));
    if (!r.ok) {
      mostra('telaSenha');
      $('formSenha').hidden = false;
      avisa('avisoSenha', 'Esse link não vale mais. Peça um novo convite a quem convidou, ou use “Esqueci minha senha” na tela de entrada.', 'ruim');
      return;
    }
    $('tituloSenha').textContent = r.dado.tipo === 'convite' ? 'Criar a sua senha' : 'Escolher uma senha nova';
    $('caixaMatSenha').hidden = !r.dado.pedeMatricula;
    $('recadoSenha').textContent = r.dado.pedeMatricula
      ? 'Informe a sua matrícula dos Correios e escolha a senha que você vai usar no cAirtinhas.'
      : r.dado.tipo === 'convite'
      ? `Conta da matrícula ${r.dado.matricula}. Escolha a senha que você vai usar no cAirtinhas.`
      : `Conta da matrícula ${r.dado.matricula}. Ao salvar, as sessões abertas em outros aparelhos pedem login de novo.`;
    $('matSenha').value = r.dado.matricula || '';
    mostra('telaSenha');
    return;
  }
  if (p === '/esqueci' && !DIRETO) { avisa('avisoEsqueci', ''); mostra('telaEsqueci'); await pintaAjuda(); return; }
  if (!eu) { const abriu = await comeca(true); if (!abriu) return; }
  if (p === '/conta' && !DIRETO) { pintaConta(); mostra('telaConta'); return; }
  if (p === '/usuarios' && eu.admin) { mostra('telaUsuarios'); await carregaUsuarios(); return; }
  mostra('telaApp');
}

window.addEventListener('popstate', rota);

/* ---------- globo do administrador ---------- */

/* O globo (modo Desenvolvimento) fica em TODAS as abas do administrador, não só em Férias. Aqui, na tela do celular
   (Ponto e Usuários), ele é carregado só para a conta de administrador e só na cópia do servidor: quem não é
   administrador não baixa nada. O servidor confere de novo a cada conversa; isto é só para o globo aparecer. */
let globoAdmin = null;
function carregaGloboAdmin() {
  if (DIRETO || !eu || !eu.admin || globoAdmin) return;
  globoAdmin = import(BASE + '/assistente.mjs')
    .then((m) => m.criaAssistente({ ponte: { ativo: () => false, marca: () => false }, base: BASE }).inicia())
    .catch(() => null);
}
function soltaGloboAdmin() {
  const g = globoAdmin; globoAdmin = null;
  if (g) g.then((ui) => { if (ui && ui.destroi) ui.destroi(); });
}

/* ---------- comeco ---------- */

async function comeca(silencioso) {
  const r = await api('GET', '/api/eu');
  if (r.status === 0 || r.status >= 500) { mostra('telaErro'); return false; }   // sem sinal não é sair da conta
  if (!r.dado.entrou) { if (!silencioso) paraEntrar(); else mostra('telaEntrar'); return false; }
  eu = r.dado.conta;
  carregaGloboAdmin();
  $('quem').textContent = `matrícula ${eu.matricula}${eu.nome ? ' · ' + eu.nome : ''}`;
  fila.entra(eu.matricula);
  R.defineHoje(R.iso(new Date()));
  const ym = hojeYM();
  await carregaMes(ym);
  const outros = await api('GET', '/api/meses');
  for (const m of (outros.dado.meses || [])) if (!months[m.ym]) months[m.ym] = { meta: m.meta, dias: [] };
  usaMes(ym);
  mostra('telaApp');
  pintaInstalar();
  try {
    const guardado = JSON.parse(localStorage.getItem('cartinhas.app.calc') || '[]');
    if (Array.isArray(guardado) && guardado.length === CAMPOS.length) {
      CAMPOS.forEach((id, i) => { $(id).value = guardado[i] || ''; });
    }
  } catch (_) {}
  if (!$('cJ').value) $('btnHoje').click();
  envia();
  aposAbrir();
  const atalho = new URLSearchParams(location.search).get('atalho');   // atalhos do ícone (manifesto)
  const alvo = atalho && $({ calculo: 'calculo', importar: 'importar' }[atalho] || '_');
  if (alvo) alvo.scrollIntoView({ block: 'start' });
  return true;
}

/* ---------- service worker e versão nova ---------- */

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register('sw.js').catch(() => {});
  // o SW novo assume sozinho; a pessoa escolhe quando recarregar, para não perder o que digitava
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha) $('novaVersao').hidden = false; });
}

/* ---------- versão e "O que mudou" ---------- */

const CH_VISTA = 'cartinhas.app.vista';
const lerVista = () => { try { return localStorage.getItem(CH_VISTA) || ''; } catch (_) { return ''; } };

for (const id of ['btnVersao', 'btnVersaoRodape']) {
  $(id).textContent = 'Versão ' + VERSAO_APP;
  $(id).addEventListener('click', () => abreMudou(true));
}

/* todas=true: aberta pelo toque na versão; mostra as últimas, mesmo as já vistas. */
function abreMudou(todas) {
  const vista = lerVista();
  const itens = MUDANCAS.slice(0, 5).map((m, i) => ({ ...m, chave: chaveDaMudanca(i) })).filter((m) => (todas || m.chave > vista) && (!m.soAdmin || (eu && eu.admin)));
  if (!itens.length) return;
  $('listaMudou').innerHTML = [...new Set(itens.map((m) => m.data))].map((d) =>
    `<section><h3>${esc(d.split('-').reverse().join('/'))}</h3><ul>` +
    itens.filter((m) => m.data === d).flatMap((m) => m.itens).map((t) => `<li>${esc(t)}</li>`).join('') +
    '</ul></section>').join('');
  $('oQueMudou').hidden = false;
  $('btnEntendi').focus({ preventScroll: true });
}
$('btnEntendi').addEventListener('click', () => {
  try { localStorage.setItem(CH_VISTA, chaveDaMudanca(0)); } catch (_) {}
  $('oQueMudou').hidden = true;
});

/* Ao abrir: quem acabou de tocar em Atualizar vê o que mudou. Quem abre pela primeira vez neste
   aparelho não vê nada: só fica anotado que já está na versão de cima. */
function aposAbrir() {
  if (!lerVista()) { try { localStorage.setItem(CH_VISTA, chaveDaMudanca(0)); } catch (_) {} return; }
  abreMudou(false);
}

/* Depois de uma publicação o app aberto continua com o código antigo: confere versao.json a cada
   5 minutos e ao voltar para o app. Só avisa; nunca atualiza sozinho (a pessoa perderia o que digitava). */
async function conferiVersao() {
  try {
    const r = await fetch('versao.json', { cache: 'no-store' });
    if (!r.ok) return;
    const { versao } = await r.json();
    if (versao && versao !== VERSAO_APP) $('novaVersao').hidden = false;
  } catch (_) { /* sem sinal: confere na próxima */ }
}
setInterval(conferiVersao, 5 * 60 * 1000);
/* Procurar atualização na hora, sem esperar os 5 minutos. */
$('btnProcura').addEventListener('click', async () => {
  $('avisoProcura').textContent = 'Procurando…';
  try {
    const r = await fetch('versao.json', { cache: 'no-store' });
    const { versao } = await r.json();
    if (versao && versao !== VERSAO_APP) { $('avisoProcura').textContent = 'Há uma versão nova: toque em Atualizar, no alto.'; $('novaVersao').hidden = false; }
    else $('avisoProcura').textContent = 'Você já está na versão mais recente.';
  } catch (_) { $('avisoProcura').textContent = 'Sem conexão agora. Tente de novo daqui a pouco.'; }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) conferiVersao(); });
conferiVersao();

/* Atualizar de verdade: o service worker guarda a casca no aparelho, e recarregar simples ainda abriria a velha. */
$('btnAtualizar').addEventListener('click', async () => {
  $('btnAtualizar').disabled = true;
  $('btnAtualizar').textContent = 'Atualizando…';
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (reg) await reg.update();
    for (const k of await caches.keys()) await caches.delete(k);
  } catch (_) {}
  location.reload();
});
$('btnFechaAviso').addEventListener('click', () => { $('novaVersao').hidden = true; });

/* ---------- instalar no celular ---------- */

const CH_INSTALAR = 'cartinhas.app.instalar';
let convite = null;                                   // evento do Chrome/Edge/Android
const jaInstalado = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream;

function pintaInstalar() {
  let dispensado = false;
  try { dispensado = localStorage.getItem(CH_INSTALAR) === 'nao'; } catch (_) {}
  const mostrar = !!eu && !jaInstalado() && !dispensado && (convite || ios);
  $('instalar').hidden = !mostrar;
  $('btnInstalar').hidden = !convite;
  if (ios && !convite) $('instalarTexto').textContent = 'Para instalar: toque em Compartilhar e depois em “Adicionar à Tela de Início”.';
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); convite = e; pintaInstalar(); });
window.addEventListener('appinstalled', () => { convite = null; pintaInstalar(); });
$('btnInstalar').addEventListener('click', async () => {
  if (!convite) return;
  convite.prompt();
  await convite.userChoice.catch(() => {});
  convite = null;
  pintaInstalar();
});
$('btnDepois').addEventListener('click', () => {
  try { localStorage.setItem(CH_INSTALAR, 'nao'); } catch (_) {}
  pintaInstalar();
});

/* ---------- sem sinal ---------- */

function pintaSinal() { $('sinal').hidden = navigator.onLine; }
window.addEventListener('online', pintaSinal);
window.addEventListener('offline', pintaSinal);
pintaSinal();
$('btnTentar').addEventListener('click', () => { mostra('telaCarrega'); rota(); });

api('GET', '/api/saude').then((r) => {
  $('versao').textContent = r.ok ? `${r.dado.vagas.ativas + (r.dado.vagas.reservadas || 0)} de ${r.dado.vagas.total} vagas ocupadas` : '';
});

rota();
