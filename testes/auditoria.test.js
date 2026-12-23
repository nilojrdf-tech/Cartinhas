// Auditoria de testes do Cartinhas — roda a página real num navegador simulado (jsdom)
// Uso: node auditoria.test.js <caminho do index.html> [AAAA-MM-DD de "hoje"]
const {JSDOM}=require(process.env.JSDOM||'jsdom');const fs=require('fs');
const ARQ=process.argv[2];const HOJE=process.argv[3]||'2026-11-25';
const DECL=/(?:const|let) todayISO=iso\(new Date\(\)\);(?:\/\*[^*]*\*\/)?/;
const BASE=(()=>{const t=fs.readFileSync(ARQ,'utf8').replace(/<script src=[^>]+><\/script>/g,'');
  if(!DECL.test(t))throw new Error('não achei a declaração de todayISO em '+ARQ);
  return t.replace(DECL,`let todayISO='${HOJE}';`)})();
const JANELAS=[];
function abre(hoje,antes){const html=hoje?BASE.replace(`let todayISO='${HOJE}';`,`let todayISO='${hoje}';`):BASE,observadores=[];
  const erros=[];const dom=new JSDOM(html,{runScripts:'dangerously',url:'https://teste.local/',pretendToBeVisual:true,beforeParse(win){
    win.localStorage.clear();win.scrollTo=()=>{};win.addEventListener('error',e=>erros.push(e.message));
    win.MutationObserver=class extends win.MutationObserver{constructor(callback){super(callback);observadores.push(this)}};
    const dialogo=win.HTMLDialogElement.prototype;
    if(!dialogo.showModal)dialogo.showModal=function(){this.open=true};
    if(!dialogo.close)dialogo.close=function(){this.open=false;this.dispatchEvent(new win.Event('close'))};
    if(antes)antes(win)}});const w=dom.window;JANELAS.push(()=>{observadores.forEach(o=>o.disconnect());w.close()});
  const d=w.document;const T=id=>(d.getElementById(id)||{textContent:''}).textContent.replace(/\s+/g,' ').trim();
  const api={w,d,erros,T,
    importa(txt){w.cartinhasTeste.importaTexto(txt)},
    est(){return JSON.parse(w.localStorage.getItem('cartinhas.v4')||'{}')},
    mes(ym){const s=d.getElementById('mesSel');s.value=ym;s.dispatchEvent(new w.Event('change'))},
    linha(dd){return [...d.querySelectorAll('#tb tr')].find(tr=>tr.querySelector('td')&&tr.querySelector('td').textContent.startsWith(dd))},
    /* A coluna de marcações tem um campo por hora: o caso digita a linha inteira e aqui ela
       é espalhada pelos campos, do mesmo jeito que a tela espalha ao desenhar. */
    marcas(dd,val){const cs=[...api.linha(dd).querySelectorAll('input[data-m]')];
      const t=String(val).trim()?String(val).trim().split(/\s+/):[];
      const v=t;
      cs.forEach((c,k)=>{c.value=v[k]||''});
      if(v.length>cs.length)cs[cs.length-1].value=v.slice(cs.length-1).join(' ');
      cs[0].dispatchEvent(new w.Event('change',{bubbles:true}))},
    campos(dd){return [...api.linha(dd).querySelectorAll('input[data-m]')].map(c=>c.value)},
    /* digita em UM campo de hora, como a pessoa faz */
    digita(dd,k,val){const c=[...api.linha(dd).querySelectorAll('input[data-m]')][k];
      c.value=val;c.dispatchEvent(new w.Event('change',{bubbles:true}))},
    invalido(dd){return [...api.linha(dd).querySelectorAll('input[data-m]')].some(c=>c.classList.contains('inv'))},
    edita(dd,campo,val){if(campo==='marcas')return api.marcas(dd,val);
      const tr=api.linha(dd);const i=tr.querySelector(`[data-f=${campo}]`);i.value=val;i.dispatchEvent(new w.Event('change',{bubbles:true}))},
    cel(dd){const tr=api.linha(dd);if(!tr)return null;const c=tr.querySelectorAll('td');return {trab:c[3].textContent.trim(),abono:c[4].querySelector('input')?c[4].querySelector('input').value:'',cred:c[5].textContent.trim(),deb:c[6].textContent.trim(),tipo:tr.querySelector('select').value,classe:tr.className}},
    saldo(){return T('bigLbl')+' | '+T('big')},
    calc(v){for(const [k,x] of Object.entries(v)){const e=d.getElementById(k);e.value=x;e.dispatchEvent(new w.Event('input'))}return T('hoje')}};
  return api}
const R=[],CASOS=[];
function caso(grupo,nome,fn){CASOS.push({id:CASOS.length+1,grupo,nome,fn})}
const casoA=caso;
/* Um arquivo de dados de verdade, em memória, com a mesma interface que a página usa.
   Assim a suíte exercita conecta/gravaArq em vez de procurar mensagens no código. */
function fakeArq(texto){let conteudo=texto||'',mtime=1000,gravacoes=0;
  return {get conteudo(){return conteudo},get gravacoes(){return gravacoes},
    queryPermission:async()=>'granted',requestPermission:async()=>'granted',
    getFile:async()=>({lastModified:mtime,text:async()=>conteudo}),
    createWritable:async()=>({write:async t=>{conteudo=t;mtime+=1;gravacoes+=1},close:async()=>{}})}}
const leuDoArq=h=>{try{return JSON.parse(h.conteudo)}catch(e){return null}};
const diasDoArq=(h,ym)=>{const o=leuDoArq(h);
  return ((o&&o.months&&o.months[ym]&&o.months[ym].days)||[]).filter(x=>x.marcas&&String(x.marcas).trim()).map(x=>x.d)};
const dia=(d,m,y=2026)=>`${String(d).padStart(2,'0')}/${String(m).padStart(2,'0')}/${y}`;
const L=(d,m,marks,carga='08:00',occ='Inter Jornada;',y=2026)=>`${dia(d,m,y)} ${marks} ${carga} ${occ}`.replace(/\s+/g,' ');

// ---------- LEITURA DO RELATÓRIO ----------
caso('Leitura do relatório','Relatório de 2 páginas com cabeçalho repetido no meio dos dias',()=>{const p=abre();
  p.importa([L(3,11,'08:00 12:00 13:00 17:00'),'Página 1 de 2','RELATÓRIO ESPELHO DE PONTO','25/11/2026 14:02:38','Competência: Período: 01/11/2026 à 30/11/2026','Data Marcações','Ocorrências',L(4,11,'08:00 12:00 13:00 18:00')].join('\n'));
  const a=p.cel('03/11'),b=p.cel('04/11');return {ok:a.trab==='08:00'&&b.trab==='09:00'&&b.cred==='01:00',obs:`03/11 ${a.trab}, 04/11 ${b.trab} crédito ${b.cred}`}});
caso('Leitura do relatório','Período que atravessa dois meses (21/10 a 20/11)',()=>{const p=abre();
  p.importa([L(30,10,'08:00 12:00 13:00 17:00'),L(31,10,'',"",'Folga;'),L(3,11,'08:00 12:00 13:00 18:00')].join('\n'));
  const e=p.est();const out=e.months&&e.months['2026-10'],nov=e.months&&e.months['2026-11'];
  const temNov=nov&&nov.days.some(x=>x.d==='2026-11-03'&&x.marcas);
  return {ok:!!temNov,obs:temNov?'os dois meses recebem seus dias':'os dias de novembro foram descartados (só o mês da primeira data é importado)'}});
caso('Leitura do relatório','Texto copiado da tela do SRP (não do PDF)',()=>{const p=abre();
  const antes=JSON.stringify(p.cel('03/11'));
  p.importa('03/11/2026 Ter 10:53 16:58 10:53 16:58 06:05 01:55\n04/11/2026 Qua 09:46 15:47 09:46 15:47 06:01 01:59');
  const m=p.T('msg');const depois=JSON.stringify(p.cel('03/11'));
  /* o certo é o texto ser recusado: o dia tem de ficar exatamente como estava, com ou sem dados antes */
  return {ok:/tela do SRP/.test(m)&&depois===antes,obs:'aviso: '+m.slice(0,58)+' · 03/11 inalterado: '+(depois===antes)}});
caso('Leitura do relatório','Três pares de batidas (dois intervalos)',()=>{const p=abre();
  p.importa(L(3,11,'08:00 10:00 10:15 12:00 13:00 17:00'));const a=p.cel('03/11');
  return {ok:a.trab==='07:45'&&a.deb==='00:15',obs:`trabalhadas ${a.trab}, débito ${a.deb}`}});
caso('Leitura do relatório','"Ponto facultativo" sem carga no relatório',()=>{const p=abre();
  p.importa(dia(28,10)+' Ponto Facultativo;');const e=p.est();const x=e.months['2026-10'].days.find(z=>z.d==='2026-10-28');p.mes('2026-10');const c=p.cel('28/10');
  return {ok:!c.deb,obs:`tipo lido: ${x.tipo}; débito: ${c.deb||'nenhum'}`}});
caso('Leitura do relatório','Afastamento/licença sem "Total" no relatório',()=>{const p=abre();
  p.importa(dia(10,11)+' 08:00 Afastamento: Licença Médica;');const c=p.cel('10/11');
  return {ok:!c.deb,obs:`débito: ${c.deb||'nenhum'} · abono: ${c.abono||'nenhum'}`}});
caso('Leitura do relatório','Carga de 6h (jornada reduzida)',()=>{const p=abre();
  p.importa(L(3,11,'08:00 14:00','06:00'));const c=p.cel('03/11');return {ok:!c.deb&&!c.cred,obs:`trab ${c.trab}, crédito ${c.cred||'-'}, débito ${c.deb||'-'}`}});
caso('Leitura do relatório','Dia útil inteiro sem batida e sem ocorrência (falta)',()=>{const p=abre();
  p.importa(dia(3,11)+' 08:00 Falta 08:00;');const c=p.cel('03/11');return {ok:c.deb==='08:00',obs:`débito ${c.deb}`}});
caso('Leitura do relatório','Hora extra autorizada em dia útil ("Extras 01:00")',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 18:00','08:00','Extras 01:00; HE autorizada;'));const c=p.cel('03/11');
  return {ok:!c.cred,aviso:true,obs:`crédito no banco: ${c.cred||'nenhum'} (HE autorizada é paga e fica fora do banco)`}});
caso('Leitura do relatório','Relatório de outra pessoa importado por engano',()=>{const p=abre();
  p.importa('Empregado: FULANO DE TAL CEI:\n'+L(3,11,'08:00 12:00 13:00 17:00'));p.importa('Empregado: BELTRANO CEI:\n'+L(4,11,'08:00 12:00 13:00 17:00'));
  const m=p.T('msg');return {ok:/BELTRANO/.test(m)&&/FULANO/.test(m),aviso:true,obs:'aviso: '+m.slice(m.indexOf('Atenção'))}});
caso('Leitura do relatório','Importar de novo um relatório mais antigo depois de corrigir um dia',()=>{const p=abre();
  p.importa(L(6,11,'10:36 13:50 19:00'));p.edita('06/11','marcas','10:36 13:50 19:00 23:10');p.importa(L(6,11,'10:36 13:50 19:00'));const c=p.cel('06/11');
  return {ok:c.trab==='07:24',obs:`após reimportar: trabalhadas ${c.trab} (correção ${c.trab==='07:24'?'mantida':'perdida'})`}});
caso('Leitura do relatório','SRP aprova a cartinha (batidas mudam no relatório)',()=>{const p=abre();
  p.importa(L(6,11,'10:36 13:50 19:00'));p.edita('06/11','marcas','10:36 13:50 19:00 23:10');p.importa(L(6,11,'10:36 13:50 19:00 23:00'));const c=p.cel('06/11');
  return {ok:c.trab==='07:14',obs:`passa a valer o SRP: trabalhadas ${c.trab}`}});

// ---------- CÁLCULO ----------
const umDia=(marks,carga)=>{const p=abre();p.importa(L(3,11,marks,carga));return p.cel('03/11')};
caso('Cálculo','Tolerância: +10 min não conta',()=>{const c=umDia('08:00 12:00 13:00 17:10');return {ok:!c.cred,obs:`crédito ${c.cred||'nenhum'}`}});
caso('Cálculo','Tolerância: +11 min conta inteiro',()=>{const c=umDia('08:00 12:00 13:00 17:11');return {ok:c.cred==='00:11',obs:`crédito ${c.cred}`}});
caso('Cálculo','Tolerância: −10 min não conta',()=>{const c=umDia('08:00 12:00 13:00 16:50');return {ok:!c.deb,obs:`débito ${c.deb||'nenhum'}`}});
caso('Cálculo','Crédito exatamente +2:00',()=>{const c=umDia('08:00 12:00 13:00 19:00');return {ok:c.cred==='02:00',obs:`crédito ${c.cred}`}});
caso('Cálculo','Crédito +2:30 → 2:00 no banco e 0:30 irregular',()=>{const c=umDia('08:00 12:00 13:00 19:30');return {ok:c.cred==='02:00',obs:`crédito ${c.cred}`}});
caso('Cálculo','Intervalo de 59 min com jornada acima de 8h (desconta 1 min)',()=>{const c=umDia('08:00 12:00 12:59 18:00');return {ok:c.trab==='09:00',obs:`trabalhadas ${c.trab}`}});
caso('Cálculo','Só duas batidas, 7h31 seguidas (como 14/12): desconta a 1 h do almoço que faltou, 6h31 e débito de 1h29; com 6h01 (como 04/12) não desconta',()=>{const a=umDia('12:32 20:03'),b=umDia('11:05 17:06');return {ok:a.trab==='06:31'&&a.deb==='01:29'&&b.trab==='06:01'&&b.deb==='01:59',obs:`7h31 → ${a.trab} débito ${a.deb} · 6h01 → ${b.trab} débito ${b.deb}`}});
caso('Cálculo','Sem intervalo, 9h seguidas (desconta 1h)',()=>{const c=umDia('08:00 17:00');return {ok:c.trab==='08:00',obs:`trabalhadas ${c.trab}`}});
caso('Cálculo','Turno noturno 22:00–06:00 com carga 07:15',()=>{const c=umDia('22:00 02:00 03:00 06:15','07:15');return {ok:c.trab==='07:15'&&!c.deb,obs:`trabalhadas ${c.trab}`}});
caso('Cálculo','Batidas fora de ordem digitadas na tabela (17:00 antes de 08:00)',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));p.edita('03/11','marcas','13:00 17:00 08:00 12:00');const c=p.cel('03/11');
  return {ok:c.trab==='08:00',obs:`trabalhadas ${c.trab} (o sistema entende a batida menor como do dia seguinte)`}});
caso('Cálculo','Hora inválida digitada ("25:00", "10:3o")',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));p.edita('03/11','marcas','08:00 12:00 13:00 25:00');const c=p.cel('03/11');
  const inv=p.invalido('03/11');return {ok:inv&&c.trab!=='16:00',aviso:true,obs:`campo em vermelho: ${inv}; trabalhadas ${c.trab||'(ignora a hora inválida)'}`}});
caso('Cálculo','Trabalho em sábado (folga) — fora do banco',()=>{const p=abre();p.importa(dia(7,11)+' 08:00 12:00 Folga;');const c=p.cel('07/11');
  return {ok:!c.cred,obs:`crédito ${c.cred||'nenhum'}, trabalhadas ${c.trab}`}});

// ---------- ABONO ----------
caso('Abono','"30min" digitado no abono',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 16:30'));p.edita('03/11','abono','30min');const c=p.cel('03/11');
  return {ok:c.abono==='0:30',obs:`virou "${c.abono}"`}});
caso('Abono','"1:30" e "4h" digitados',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 15:30'));p.edita('03/11','abono','1:30');const a=p.cel('03/11');p.edita('03/11','abono','4h');const b=p.cel('03/11');
  return {ok:a.abono==='1:30'&&b.abono==='4:00',obs:`"1:30"→${a.abono} · "4h"→${b.abono}`}});
caso('Abono','Abono maior que o débito não vira crédito',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 16:00'));p.edita('03/11','abono','4:00');const c=p.cel('03/11');
  return {ok:!c.cred&&!c.deb,obs:`crédito ${c.cred||'-'}, débito ${c.deb||'-'}`}});
caso('Abono','Abono em dia sem nenhuma batida (dia inteiro abonado)',()=>{const p=abre();p.importa(dia(3,11)+' 08:00 Falta 08:00;');p.edita('03/11','abono','8:00');const c=p.cel('03/11');
  return {ok:!c.deb,obs:`débito ${c.deb||'nenhum'}`}});
caso('Planejamento','Dia que ainda não aconteceu, com as batidas completas digitadas, conta no saldo; dia apagado e batida solta não contam',()=>{
  const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));
  const antes=p.T('big');
  p.edita('26/11','marcas','08:00 13:00 14:00 19:00');p.edita('27/11','marcas','08:00 13:00 14:00 19:00');
  const dia=p.cel('26/11'),saldo=p.T('big'),rot=p.T('bigLbl');
  p.edita('27/11','marcas','');                                   // apagou o plano de um dia: ele volta para fora do saldo
  const sem=p.T('big');
  p.edita('28/11','marcas','08:00');                              // uma batida solta num dia futuro não conta
  const solta=p.T('big');
  const ok=dia.cred==='02:00'&&saldo==='+4h00'&&sem==='+2h00'&&solta===sem&&/planejado/.test(rot)&&antes==='0h00';
  return {ok,obs:`antes ${antes} · com 2 dias planejados ${saldo} (crédito do dia 26: ${dia.cred}) · ${rot} · um dia apagado ${sem} · batida solta ${solta}`}});
caso('Abono','Dia futuro com abono do dia inteiro fica fora do saldo e dos dias úteis que faltam; abono de parte do dia continua contando; dia planejado também sai',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));
  const n=()=>Number(linhaAlts(p,'Dias úteis que faltam no mês')),antes=n(),saldo=p.T('big');p.edita('27/11','abono','8:00');const inteiro=n(),deb=p.cel('27/11').deb,igual=p.T('big')===saldo;
  p.edita('27/11','abono','4:00');const parte=n();p.edita('27/11','abono','');const volta=n();p.edita('27/11','marcas','08:00 12:00 13:00 17:00');const plano=n();
  return {ok:antes>1&&inteiro===antes-1&&!deb&&igual&&parte===antes&&volta===antes&&plano===antes-1,obs:`faltam ${antes} · com abono 8:00 ${inteiro} · 4:00 ${parte} · sem abono ${volta} · planejado ${plano} · saldo igual: ${igual}`}});

// ---------- DATAS E MESES ----------
caso('Datas e meses','Virada de ano: dezembro → janeiro',()=>{const p=abre('2027-01-05');const ops=[...p.d.querySelectorAll('#mesSel option')].map(o=>o.value);
  return {ok:ops.includes('2027-01')&&ops.includes('2026-12'),obs:'meses: '+ops.join(', ')}});
caso('Datas e meses','1º de janeiro marcado como feriado',()=>{const p=abre('2027-01-05');const c=p.cel('01/01');return {ok:c&&c.tipo==='feriado',obs:'01/01: '+(c?c.tipo:'?')}});
caso('Datas e meses','Ano bissexto (fevereiro/2028 com 29 dias)',()=>{const p=abre('2028-02-10');const ok=!!p.cel('29/02');return {ok,obs:ok?'29/02 aparece':'29/02 não aparece'}});
caso('Datas e meses','Carnaval (ponto facultativo) não marcado',()=>{const p=abre('2027-02-08');const c=p.cel('09/02');
  const nota=/[Pp]onto facultativo/.test(p.d.querySelector('.note:not(.aviso)').textContent);return {ok:nota,aviso:true,obs:`09/02/2027 aparece como "${c?c.tipo:'?'}"; a tela orienta mudar o Tipo para Feriado: ${nota}`}});
caso('Datas e meses','Corpus Christi (ponto facultativo) não marcado',()=>{const p=abre('2027-05-20');const c=p.cel('27/05');
  const nota=/[Pp]onto facultativo/.test(p.d.querySelector('.note:not(.aviso)').textContent);return {ok:nota,aviso:true,obs:`27/05/2027 aparece como "${c?c.tipo:'?'}"; orientação na tela: ${nota}`}});
caso('Datas e meses','Hoje com entrada em aberto não conta; hoje fechado conta',()=>{const p=abre();p.importa(L(25,11,'08:00 12:00 13:00'));const a=p.cel('25/11');p.edita('25/11','marcas','08:00 12:00 13:00 17:00');const b=p.cel('25/11');
  return {ok:!a.deb&&b.trab==='08:00',obs:`aberto: débito ${a.deb||'nenhum'} · fechado: trabalhadas ${b.trab}`}});
caso('Datas e meses','Abrir o sistema num mês sem dados',()=>{const p=abre('2027-03-10');return {ok:/Sem dados/.test(p.T('prev'))&&!p.erros.length,obs:p.T('prev').slice(0,60)}});

// ---------- CÁLCULO DO DIA ----------
caso('Cálculo do dia','Saída para saldo +0:00 com almoço',()=>{const p=abre();const t=p.calc({cE1:'08:10',cS1:'12:00',cE2:'13:00',cS2:'',cAlvo:'+0:00'});return {ok:/17:10/.test(t),obs:t.slice(0,60)}});
caso('Cálculo do dia','Saldo desejado acima de +2:00 é limitado a +2:00',()=>{const p=abre();const t=p.calc({cE1:'08:00',cS1:'12:00',cE2:'13:00',cS2:'',cAlvo:'+3:00'});return {ok:/19:00/.test(t),obs:t.slice(0,60)}});
caso('Cálculo do dia','Turno noturno no cálculo (entrada 22:00)',()=>{const p=abre();const t=p.calc({cE1:'22:00',cS1:'02:00',cE2:'03:00',cS2:'',cJ:'07:15',cAlvo:'+0:00'});return {ok:/06:15/.test(t),obs:t.slice(0,60)}});
caso('Cálculo do dia','Saldo digitado com vírgula ou só número ("1,5", "30")',()=>{const p=abre();const t=p.calc({cE1:'08:00',cS1:'12:00',cE2:'13:00',cS2:'',cAlvo:'30'});
  return {ok:/17:30/.test(t),obs:'"30" lido como 30 min: '+t.slice(0,50)}});

// ---------- DADOS E SEGURANÇA ----------
caso('Dados','Texto com código na observação não é executado',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));p.edita('03/11','obs','<img src=x onerror=alert(1)>');
  return {ok:!p.d.querySelector('#tb img'),obs:'observação exibida como texto'}});
caso('Dados','Apagar tudo e desfazer',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));const b=p.d.getElementById('btnClear');b.click();b.click();const vazio=!p.cel('03/11')||!p.cel('03/11').trab;p.d.getElementById('btnUndo').click();const volta=p.cel('03/11').trab==='08:00';
  return {ok:vazio&&volta&&!p.erros.length,obs:`apagou: ${vazio}, desfez: ${volta}, erros: ${p.erros.length}`}});
caso('Dados','Não existe botão × para apagar um dia da tabela (o dia só some com Apagar tudo); reimportar não duplica',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));const antes=!!p.linha('03/11').querySelector('button[data-del]');p.importa(L(3,11,'08:00 12:00 13:00 17:00'));
  return {ok:!antes&&!!p.cel('03/11')&&p.d.querySelectorAll('#tb tr').length===[...p.d.querySelectorAll('#tb tr')].filter(tr=>tr.querySelector('td')).length,obs:'sem botão de apagar dia: '+!antes}});
casoA('Dados','Dois navegadores gravando dias diferentes no mesmo arquivo',async()=>{
  const h=fakeArq('');const a=abre(),b=abre();
  await a.w.cartinhasTeste.conecta(h,true);          // A adota o arquivo vazio
  await b.w.cartinhasTeste.conecta(h,true);          // B lê o que A gravou
  a.importa(L(3,11,'08:00 12:00 13:00 18:00'));
  b.importa(L(4,11,'08:00 12:00 13:00 18:00'));
  await a.w.cartinhasTeste.gravaArq();
  await b.w.cartinhasTeste.gravaArq();
  const dias=diasDoArq(h,'2026-11');
  return {ok:dias.includes('2026-11-03')&&dias.includes('2026-11-04'),
    obs:`no arquivo ficaram: ${dias.join(', ')||'nenhum'} · B avisou: ${b.T('nuvem').slice(0,56)}`}});
caso('Dados','Firefox / navegador sem acesso a arquivo',()=>{const p=abre();const t=p.T('nuvem');
  /* as duas redações avisam: a limpa manda usar Chrome ou Edge, a pessoal diz que ficou só neste navegador */
  return {ok:/Chrome ou o Edge/.test(t)||/s[óo] neste navegador/.test(t),aviso:true,obs:'aviso na tela: '+t.slice(0,80)}});

caso('Abono','Formatos "1h30", "1,5" e "45min"',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 15:00'));const v=[];for(const x of ['1h30','1,5','45min']){p.edita('03/11','abono',x);v.push(p.cel('03/11').abono)}
  return {ok:v.join(' ')==='1:30 1:30 0:45',obs:v.join(' · ')}});
caso('Leitura do relatório','Abono de dia inteiro aparece como 8:00 na coluna',()=>{const p=abre();p.importa(dia(10,11)+' 08:00 Afastamento: Licença Médica;');const c=p.cel('10/11');return {ok:c.abono==='08:00',obs:'coluna Abono: '+c.abono}});
caso('Leitura do relatório','Tipo trocado à mão continua depois de reimportar',()=>{const p=abre();p.importa(L(3,11,'',''));p.edita('03/11','tipo','feriado');p.importa(L(3,11,'',''));const c=p.cel('03/11');return {ok:c.tipo==='feriado',obs:'tipo: '+c.tipo}});

// ---------- CORREÇÕES DA AUDITORIA DE 25/11/2026 ----------
caso('Leitura do relatório','Relatório parcial não apaga os dias já importados',()=>{const p=abre();
  p.importa([L(3,11,'08:00 12:00 13:00 18:00'),L(4,11,'08:00 12:00 13:00 17:00')].join('\n'));
  p.edita('03/11','marcas','08:00 12:00 13:00 19:00');p.edita('03/11','obs','cartinha assinada');p.edita('03/11','abono','1:00');p.edita('03/11','tipo','folga');
  p.importa(L(4,11,'08:00 12:00 13:00 17:30'));
  const d3=(p.est().months['2026-11'].days.find(z=>z.d==='2026-11-03'))||{};const c4=p.cel('04/11');
  const ok=d3.marcas==='08:00 12:00 13:00 19:00'&&d3.obs==='cartinha assinada'&&d3.abono==='1:00'&&d3.tipo==='folga'&&!!d3.tipoManual&&!!c4&&c4.trab==='08:30';
  return {ok,obs:`03/11 continua com batidas "${d3.marcas||'—'}", obs "${d3.obs||'—'}", abono "${d3.abono||'—'}", tipo ${d3.tipo} (à mão: ${!!d3.tipoManual}) · 04/11 atualizado para ${c4?c4.trab:'—'}`}});
caso('Dados','Leitor de PDF em versão sem a falha CVE-2024-4367 e com eval desligado',()=>{
  const bruto=fs.readFileSync(ARQ,'utf8');const MIN=[4,2,67];const num=v=>v[0]*1e6+v[1]*1e3+v[2];
  const achadas=[...bruto.matchAll(/pdf\.js\/(\d+)\.(\d+)\.(\d+)\//g),...bruto.matchAll(/data-pdfjs-versao="(\d+)\.(\d+)\.(\d+)"/g)].map(m=>[+m[1],+m[2],+m[3]]);
  const vs=[...new Set(achadas.map(v=>v.join('.')))];
  const velhas=vs.filter(v=>num(v.split('.').map(Number))<num(MIN));
  const semEval=/getDocument\(\{[^}]*isEvalSupported:\s*false/.test(bruto);
  return {ok:vs.length>0&&!velhas.length&&semEval,
    obs:`pdf.js ${vs.join(', ')||'não encontrado'}${velhas.length?' — abaixo da versão corrigida '+MIN.join('.')+': '+velhas.join(', '):''} · isEvalSupported:false ${semEval?'presente':'AUSENTE'}`}});

// ---------- ACHADOS 2, 4, 5, 6, 7 e 8 DA AUDITORIA DE 25/11/2026 ----------
// Saldo do mês em minutos, com sinal (o número na tela vem sem sinal, o sinal está no rótulo).
const saldoMin=p=>{const m=/(\d+)h(\d{2})/.exec(p.T('big'));if(!m)return null;
  const v=+m[1]*60+ +m[2];return /negativo/.test(p.T('bigLbl'))?-v:v};
const mesMin=t=>{const m=/mês fica em ([+−-]?)(\d+)h(\d{2})/.exec(t);
  return m?(m[1]==='−'||m[1]==='-'?-1:1)*(+m[2]*60+ +m[3]):null};
const zero=t=>/^[+−-]?0?0:00$/.test(String(t).trim());
const fmtMin=v=>v==null?'—':(v<0?'−':'+')+Math.floor(Math.abs(v)/60)+'h'+String(Math.abs(v)%60).padStart(2,'0');
// Simular um dia que já está fechado com as mesmas batidas não pode mudar o total do mês:
// se mudar, o dia está entrando duas vezes (ou com regra diferente da tabela).
const simulaMesmoDia=(p,marcas)=>{const [E1,S1,E2,S2]=marcas.split(/\s+/);
  const r=p.calc(S1?{cE1:E1,cS1:S1,cE2:E2,cS2:S2,cAlvo:'+0:00'}:{cE1:E1,cS1:'',cE2:'',cS2:S2,cAlvo:'+0:00'});
  return {r,mes:mesMin(r),antes:saldoMin(p),dia:p.T('cSal')}};

caso('Cálculo do dia','Hoje não é somado duas vezes no saldo do mês',()=>{const p=abre();
  p.importa(L(25,11,'08:00 12:00 13:00 18:00'));
  const s=simulaMesmoDia(p,'08:00 12:00 13:00 18:00');
  return {ok:s.mes!=null&&s.mes===s.antes&&/^\+01:00$/.test(s.dia),
    obs:`mês hoje ${fmtMin(s.antes)} · simulando o mesmo dia fechado: ${fmtMin(s.mes)} (dia ${s.dia})`}});
caso('Cálculo do dia','Tolerância de 10 min vale igual na tabela e no Cálculo do dia',()=>{const p=abre();
  p.importa(L(25,11,'08:00 12:00 13:00 17:05'));
  const c=p.cel('25/11');const s=simulaMesmoDia(p,'08:00 12:00 13:00 17:05');
  return {ok:!c.cred&&!c.deb&&zero(s.dia)&&s.mes===s.antes,
    obs:`tabela: crédito ${c.cred||'-'} débito ${c.deb||'-'} · calculadora: dia ${s.dia}, mês ${fmtMin(s.antes)} → ${fmtMin(s.mes)}`}});
caso('Cálculo do dia','Hora extra autorizada não entra no saldo do Cálculo do dia',()=>{const p=abre();
  p.importa(L(25,11,'08:00 12:00 13:00 18:00','08:00','Extras 01:00; HE autorizada;'));
  const s=simulaMesmoDia(p,'08:00 12:00 13:00 18:00');
  return {ok:zero(s.dia)&&s.mes===s.antes&&/autorizada/.test(s.r),
    obs:`dia ${s.dia}, mês ${fmtMin(s.antes)} → ${fmtMin(s.mes)} · aviso de HE autorizada: ${/autorizada/.test(s.r)}`}});
caso('Cálculo do dia','Abono do dia entra no Cálculo do dia',()=>{const p=abre();
  p.importa(L(25,11,'08:00 12:00 13:00 16:00'));
  p.edita('25/11','abono','1:00');
  const s=simulaMesmoDia(p,'08:00 12:00 13:00 16:00');
  return {ok:zero(s.dia)&&s.mes===s.antes&&/abono/i.test(s.r),
    obs:`1 h de débito abonada — dia ${s.dia}, mês ${fmtMin(s.antes)} → ${fmtMin(s.mes)} · aviso de abono: ${/abono/i.test(s.r)}`}});
caso('Dados','Releitura por mudança de versão mantém abono e tipo trocado à mão',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 16:00'));
  p.edita('03/11','abono','1:00');p.edita('03/11','tipo','feriado');p.edita('03/11','obs','guardar isso');
  p.w.cartinhasTeste.estado().months['2026-11'].meta.pv=0;  // finge relatório lido por versão antiga
  p.w.cartinhasTeste.relerMeses();
  const d=p.w.cartinhasTeste.estado().months['2026-11'].days.find(x=>x.d==='2026-11-03')||{};
  return {ok:d.abono==='1:00'&&d.tipo==='feriado'&&!!d.tipoManual&&d.obs==='guardar isso',
    obs:`depois de reler: abono "${d.abono||'—'}", tipo ${d.tipo} (à mão: ${!!d.tipoManual}), obs "${d.obs||'—'}"`}});
caso('Dados','Arquivo de dados fora do formato é recusado sem mexer na tela',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 17:00'));
  const antes=p.saldo();const V=p.w.cartinhasTeste.validaArq;
  const ruins=[{},{months:{}},{months:{'2026-11':{}}},{months:{'2026-13':{days:[]}}},
    {months:{'2026-11':{days:[{d:'2026-11-03',tipo:'inventado'}]}}},
    {months:{'2026-11':{days:[{d:'2026-12-03'}]}}},
    {months:{'2026-11':{days:[{d:'2026-11-03',obs:{}}]}}}];
  const recusados=ruins.filter(o=>typeof V(o)==='string').length;
  const voltou=p.w.cartinhasTeste.aplicaArq({months:{'2026-11':{}}});
  const bom=V({months:{'2026-11':{days:[{d:'2026-11-03',marcas:'08:00 12:00',tipo:'util'}],meta:null}}});
  return {ok:recusados===ruins.length&&voltou===false&&p.saldo()===antes&&bom===null&&/fora do formato/.test(p.T('nuvem')),
    obs:`${recusados} de ${ruins.length} arquivos ruins recusados · arquivo bom aceito: ${bom===null} · saldo intacto: ${p.saldo()===antes} · aviso na tela: ${/fora do formato/.test(p.T('nuvem'))}`}});
caso('Datas e meses','Virada da meia-noite com a página aberta',()=>{
  const z=n=>String(n).padStart(2,'0');
  const isoD=d=>`${d.getFullYear()}-${z(d.getMonth()+1)}-${z(d.getDate())}`;
  const agora=new Date();const ontem=new Date(agora.getFullYear(),agora.getMonth(),agora.getDate()-1);
  const p=abre(isoD(ontem));                 // a página abriu "ontem" e ficou aberta
  const antes=p.w.cartinhasTeste.hoje();
  const mudou=p.w.cartinhasTeste.conferiaDia();
  const depois=p.w.cartinhasTeste.hoje();
  return {ok:antes===isoD(ontem)&&mudou===true&&depois===isoD(agora),
    obs:`abriu em ${antes} e passou para ${depois} sem recarregar (mudou: ${mudou})`}});
casoA('Dados','Duas janelas no mesmo dia: nada se perde calado',async()=>{
  const h=fakeArq('');const a=abre(),b=abre();
  await a.w.cartinhasTeste.conecta(h,true);
  await b.w.cartinhasTeste.conecta(h,true);
  a.importa(L(3,11,'08:00 12:00 13:00 18:00'));
  await a.w.cartinhasTeste.gravaArq();               // A grava 9 h no dia 03
  b.importa(L(3,11,'08:00 12:00 13:00 17:00'));      // B mexe no MESMO dia
  await b.w.cartinhasTeste.gravaArq();
  const o=leuDoArq(h);
  const d=((o&&o.months&&o.months['2026-11'].days)||[]).find(x=>x.d==='2026-11-03')||{};
  const copia=b.w.localStorage.getItem('cartinhas.v4.conflito');
  const nuvem=b.T('nuvem');
  /* o arquivo fica com UMA versão (a dele), a desta janela fica guardada e a tela oferece voltar */
  const umaSo=d.marcas==='08:00 12:00 13:00 18:00';
  const avisou=/mesmo dia foi alterado/.test(nuvem)&&/usar só os meus/.test(nuvem);
  return {ok:umaSo&&!!copia&&avisou,
    obs:`no arquivo ficou "${d.marcas||'—'}" (a versão do arquivo) · cópia desta janela guardada: ${!!copia} · avisou e ofereceu voltar: ${avisou}`}});

// ---------- REAUDITORIA DE 25/11/2026 ----------
casoA('Dados','Arquivo de outro programa não é sobrescrito',async()=>{
  const p=abre();const original='{"outroApp":"ROTA","registros":[{"id":1,"rota":"A-12"}]}';const h=fakeArq(original);
  await p.w.cartinhasTeste.conecta(h,true);
  return {ok:h.conteudo===original&&h.gravacoes===0&&/não é do cAirtinhas/.test(p.T('nuvem')),
    obs:`conteúdo intacto: ${h.conteudo===original} · gravações no arquivo: ${h.gravacoes} · aviso: ${p.T('nuvem').slice(0,58)}`}});
casoA('Dados','Arquivo vazio é adotado e recebe os dados',async()=>{
  const p=abre();const h=fakeArq('');
  await p.w.cartinhasTeste.conecta(h,true);
  const o=leuDoArq(h);const n=o&&o.months?Object.keys(o.months).length:0;
  return {ok:n>0&&p.T('nuvem')==='',
    obs:`gravou ${n} mês(es) no arquivo · ${p.T('nuvem').slice(0,40)}`}});
caso('Cálculo do dia','"Usar batidas de hoje" leva a jornada do dia (6 h)',()=>{const p=abre();
  p.importa(L(25,11,'08:00 14:00','06:00'));
  const c=p.cel('25/11');
  p.d.getElementById('cHoje').click();
  const j=p.d.getElementById('cJ').value;const dia=p.T('cSal');
  return {ok:!c.cred&&!c.deb&&j==='06:00'&&zero(dia),
    obs:`tabela: trab ${c.trab}, crédito ${c.cred||'-'} débito ${c.deb||'-'} · calculadora: jornada ${j}, dia ${dia}`}});
caso('Cálculo do dia','Hora de saída para +1h num dia com hora extra autorizada',()=>{const p=abre();
  p.importa(L(25,11,'08:00 12:00 13:00 18:00','08:00','Extras 01:00; HE autorizada;'));
  const r=p.calc({cE1:'08:00',cS1:'12:00',cE2:'13:00',cS2:'',cJ:'08:00',cAlvo:'+1:00'});
  const hs=/Pode ir embora às(\d{2}:\d{2})/.exec(r);const fe=/dia fecha em ([+−-]?\d{1,2}:\d{2})/.exec(r);
  return {ok:!!hs&&hs[1]==='19:00'&&!!fe&&/^\+?0?1:00$/.test(fe[1].replace('+','')),
    obs:`sugeriu sair ${hs?hs[1]:'—'} e o dia fecha em ${fe?fe[1]:'—'} (a HE autorizada de 1 h é paga à parte)`}});
caso('Leitura do relatório','Relatório de outra pessoa não é gravado sem confirmação',()=>{const p=abre();
  p.importa('Empregado: FULANO DE TAL CEI:\n'+L(3,11,'08:00 12:00 13:00 17:00'));
  const marcas04=()=>((p.est().months['2026-11'].days.find(x=>x.d==='2026-11-04')||{}).marcas||'');
  const antes=marcas04();                           // a versão pessoal já traz 04/11 de exemplo
  p.importa('Empregado: BELTRANO CEI:\n'+L(4,11,'08:00 12:00 13:00 19:00'));
  const nome=(p.est().months['2026-11'].meta&&p.est().months['2026-11'].meta.nome)||'';
  const b=p.d.getElementById('btnOutro');
  const barrou=marcas04()===antes&&/FULANO/.test(nome)&&!!b;
  if(b)b.click();                                   // "Importar mesmo assim"
  const depois=marcas04();
  return {ok:barrou&&depois==='08:00 12:00 13:00 19:00',
    obs:`sem confirmar: 04/11 seguiu "${antes||'vazio'}" e o mês em nome de ${nome||'—'} · depois de "Importar mesmo assim": "${depois||'vazio'}"`}});

// ---------- HORA DIGITADA (um campo por hora) ----------
const comQuatro=()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 17:00'));return p};

caso('Hora digitada','"1832" no campo da saída vira 18:32',()=>{const p=comQuatro();
  p.digita('03/11',3,'1832');const c=p.cel('03/11');
  return {ok:p.campos('03/11').join('|')==='08:00|12:00|13:00|18:32'&&c.trab==='09:32',
    obs:`campos: ${p.campos('03/11').filter(Boolean).join(' ')} · trabalhadas ${c.trab}`}});

caso('Hora digitada','"8" vira 08:00 e "932" vira 09:32',()=>{const p=comQuatro();
  p.digita('03/11',0,'8');p.digita('03/11',1,'932');
  const v=p.campos('03/11');
  return {ok:v[0]==='08:00'&&v[1]==='09:32',obs:`ficou ${v.filter(Boolean).join(' ')}`}});

caso('Hora digitada','Abono "0032" vira 0:32',()=>{const p=comQuatro();
  p.edita('03/11','abono','0032');
  return {ok:p.cel('03/11').abono==='0:32',obs:`campo de abono: ${p.cel('03/11').abono}`}});

caso('Hora digitada','Cada hora em seu campo: duas batidas (6 h corridas) ficam em entrada e saída para o almoço; digitar a saída do dia em S2 a acrescenta no fim',()=>{const p=abre();
  p.importa(L(25,11,'13:07 17:38'));const v=p.campos('25/11');
  p.digita('25/11',3,'1900');
  const d=(p.est().months['2026-11'].days.find(x=>x.d==='2026-11-25')||{}).marcas;
  return {ok:v.join('|')==='13:07|17:38||'&&d==='13:07 17:38 19:00'&&p.campos('25/11').join('|')==='13:07|17:38||19:00',
    obs:`campos ao abrir: "${v.join('|')}" · depois de digitar a saída em S2: "${d}", campos "${p.campos('25/11').join('|')}"`}});

caso('Hora digitada','Linha inteira colada num campo só se reparte',()=>{const p=abre();
  p.importa(L(3,11,'08:00'));p.digita('03/11',0,'0932135214521700');
  const d=(p.est().months['2026-11'].days.find(x=>x.d==='2026-11-03')||{}).marcas;
  p.digita('03/11',0,'09:32 13:52');
  const e=(p.est().months['2026-11'].days.find(x=>x.d==='2026-11-03')||{}).marcas;
  return {ok:d==='09:32 13:52 14:52 17:00'&&e==='09:32 13:52',
    obs:`emendado: "${d}" · com espaço: "${e}"`}});

caso('Hora digitada','Hora pela metade não desaparece calada ("07:0")',()=>{const p=comQuatro();
  p.digita('03/11',0,'07:0');const c=p.cel('03/11');
  return {ok:p.invalido('03/11')&&c.trab!=='08:00',
    obs:`campo em vermelho: ${p.invalido('03/11')} · trabalhadas ${c.trab||'—'} (não conta a hora pela metade)`}});

caso('Hora digitada','Hora impossível no campo ("2532") é acusada',()=>{const p=comQuatro();
  p.digita('03/11',3,'2532');
  return {ok:p.invalido('03/11'),obs:`campos: ${p.campos('03/11').filter(Boolean).join(' ')} · em vermelho: ${p.invalido('03/11')}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fase 1: regras puras (PLANO-FERIAS.md) ----------
const FR=(()=>{let f=null;return ()=>f||(f=abre().w.cartinhasTeste.ferias)})();

caso('Férias — ciclos','Nenhum dia sem período aquisitivo nem em dois: quatro admissões, doze ciclos cada (seção 6.1)',()=>{const f=FR();const furos=[];
  for(const adm of ['2026-03-01','2024-02-29','2025-01-31','2020-03-15'])for(let n=1;n<=12;n++){const a=f.fCiclo(adm,n),b=f.fCiclo(adm,n+1);
    if(f.fSoma(a.coFim,1)!==b.coIni)furos.push(`${adm} período aquisitivo ${n}: concessivo acaba ${a.coFim}, o seguinte começa ${b.coIni}`);
    if(f.fSoma(a.aqFim,1)!==b.aqIni)furos.push(`${adm} período aquisitivo ${n}: aquisitivo acaba ${a.aqFim}, o seguinte começa ${b.aqIni}`);
    if(a.coIni!==f.fSoma(a.aqFim,1))furos.push(`${adm} período aquisitivo ${n}: concessivo não emenda no aquisitivo`)}
  return {ok:!furos.length,obs:furos.length?furos.slice(0,2).join(' · '):'48 ciclos contínuos (o caso de 01/03/2026 era o que quebrava na versão 3 do plano)'}});

caso('Férias — ciclos','Admissão em 15/03/2020 produz a tabela do levantamento',()=>{const f=FR();const c=n=>f.fCiclo('2020-03-15',n);
  const t=[c(1),c(2),c(7)].map(x=>`${x.aqIni}→${x.aqFim} / ${x.coIni}→${x.coFim}`);
  const ok=t[0]==='2020-03-15→2021-03-14 / 2021-03-15→2022-03-14'&&t[1]==='2021-03-15→2022-03-14 / 2022-03-15→2023-03-14'&&t[2]==='2026-03-15→2027-03-14 / 2027-03-15→2028-03-14';
  return {ok,obs:t.join(' · ')}});

caso('Férias — ciclos','29/02: o aniversário vira 01/03 nos anos que não são bissextos',()=>{const f=FR();const c1=f.fCiclo('2024-02-29',1),c4=f.fCiclo('2024-02-29',4);
  const ok=c1.aqFim==='2025-02-28'&&c4.aqIni==='2027-03-01'&&c4.aqFim==='2028-02-28'&&c4.coIni==='2028-02-29';
  return {ok,obs:`1º aquisitivo até ${c1.aqFim}; 4º de ${c4.aqIni} a ${c4.aqFim}, concessivo a partir de ${c4.coIni}`}});

caso('Férias — ciclos','31/01: o período aquisitivo fecha em 30/01, sem escorregar de mês',()=>{const f=FR();const c=f.fCiclo('2025-01-31',1);
  return {ok:c.aqFim==='2026-01-30'&&c.coIni==='2026-01-31'&&c.coFim==='2027-01-30',obs:`aquisitivo até ${c.aqFim}; concessivo ${c.coIni} a ${c.coFim}`}});

caso('Férias — ciclos','Aquisitivo ajustado: o período aquisitivo interrompido sai e o vão aparece com as datas',()=>{const f=FR();
  const r=f.fCiclos('2020-03-15','2026-09-01','2026-11-25');
  const aq=r.emAquisitivo,co=r.emConcessivo[0];
  const ok=!!r.emenda&&r.emenda.tipo==='vao'&&r.emenda.de==='2027-03-15'&&r.emenda.ate==='2027-08-31'
    &&aq&&aq.ajustado&&aq.aqIni==='2026-09-01'&&co&&co.coIni==='2026-03-15'&&!r.lista.some(c=>c.aqIni==='2026-03-15');
  return {ok,obs:`emenda: ${r.emenda?r.emenda.tipo+' de '+r.emenda.de+' a '+r.emenda.ate:'nenhuma'} · aquisitivo em curso ${aq&&aq.aqIni} · concessivo em curso ${co&&co.coIni}`}});

caso('Férias — fracionamento','As sete combinações permitidas da tabela dos Correios passam',()=>{const f=FR();
  const L=[[30],[15,15],[14,16],[20,10],[14,8,8],[15,10,5],[20,5,5]];const ruins=L.filter(d=>!f.fCombinacao(d,true).ok);
  return {ok:!ruins.length,obs:ruins.length?'recusou '+ruins.map(d=>d.join('+')).join(', '):'30 · 15+15 · 14+16 · 20+10 · 14+8+8 · 15+10+5 · 20+5+5'}});

caso('Férias — fracionamento','As três combinações proibidas são recusadas, pela regra do fracionamento',()=>{const f=FR();
  const L=[[10,10,10],[12,12,6],[13,12,5]];const r=L.map(d=>f.fCombinacao(d,true));
  return {ok:r.every(x=>!x.ok&&x.regra==='R2f'),obs:r.map((x,i)=>L[i].join('+')+': '+(x.ok?'ACEITA':x.motivo)).join(' · ')}});

caso('Férias — fracionamento','Bloco único curto: 12 dias de uma vez, sem concordância',()=>{const f=FR();
  return {ok:f.fCombinacao([12],false).ok&&f.fCompletavel([],12,false),obs:'12 dias de uma vez é combinação válida, e não exige o período de 14'}});

caso('Férias — fracionamento','Saldo de 18 não fraciona; 19 é o mínimo (14 + 5)',()=>{const f=FR();let alguma=null;
  for(let a=1;a<18;a++)if(f.fCombinacao([a,18-a],true).ok)alguma=a+'+'+(18-a);
  for(let a=1;a<18;a++)for(let b=1;a+b<18;b++)if(f.fCombinacao([a,b,18-a-b],true).ok)alguma=[a,b,18-a-b].join('+');
  return {ok:!alguma&&!f.fPodeFracionar(18)&&f.fPodeFracionar(19)&&f.fCompletavel([],18,true),obs:alguma?'aceitou '+alguma:'nenhuma divisão de 18 passa; 18 de uma vez passa'}});

caso('Férias — fracionamento','Começar pelo bloco de 5: com 25 restando e concordância, fecha; sem concordância, não',()=>{const f=FR();
  const com=f.fCompletavel([5],25,true),sem=f.fCompletavel([5],25,false);
  return {ok:com&&!sem,obs:`com concordância: ${com?'completável (5+25)':'não'} · sem: ${sem?'COMPLETÁVEL':'não'}`}});

caso('Férias — fracionamento','Abono de 10: os 20 que sobram fecham em 20, 14+6 ou 15+5, nunca em três',()=>{const f=FR();
  const bons=[[20],[14,6],[15,5]].every(d=>f.fCombinacao(d,true).ok);const dez=f.fCombinacao([10,10],true).ok;let trio=null;
  for(let a=1;a<20;a++)for(let b=1;a+b<20;b++)if(f.fCombinacao([a,b,20-a-b],true).ok)trio=[a,b,20-a-b].join('+');
  return {ok:bons&&!dez&&!trio,obs:`20, 14+6, 15+5: ${bons?'aceitos':'RECUSADOS'} · 10+10: ${dez?'ACEITO':'recusado'} · trio: ${trio||'nenhum'}`}});

caso('Férias — saldo','Saldo provisório enquanto há período na fila; ao confirmar, 20 e firme (o direito é calculado, não presumido)',()=>{const f=FR();const c=f.fCiclo('2020-03-15',6);
  const a=f.fSaldo(c,{direitoInformado:false,abonoInformado:true,periodos:[]},{fila:1},'2026-11-25');
  const b=f.fSaldo(c,{direitoInformado:false,abonoInformado:true,periodos:[{ini:'2026-07-01',fim:'2026-07-10',estado:'usufruido'}]},{fila:0},'2026-11-25');
  const k=f.fSaldo(c,{direitoInformado:true,abonoInformado:true,periodos:[{ini:'2026-07-01',fim:'2026-07-10',estado:'usufruido'}]},{fila:0},'2026-11-25');
  const ok=a.livre===30&&a.provisorio&&a.motivos.length===1&&b.livre===20&&!b.provisorio&&k.livre===20&&!k.provisorio&&a.direito===30;
  return {ok,obs:`antes: ${a.livre} (${a.motivos.join('; ')}) · confirmado: ${b.livre}, ${b.provisorio?'provisório':'firme'} · com o antigo "informado": ${k.livre}, ${k.provisorio?'provisório':'firme'}`}});

caso('Férias — saldo','Planejado e aprovado não aparecem como consumido',()=>{const f=FR();const c=f.fCiclo('2020-03-15',6);
  const s=f.fSaldo(c,{direitoInformado:true,abonoInformado:true,abono:10,periodos:[{ini:'2027-01-04',fim:'2027-01-17',estado:'planejado'},{ini:'2026-12-01',fim:'2026-12-05',estado:'aprovado'}]},null,'2026-11-25');
  return {ok:s.consumido===10&&s.comprometido===5&&s.pretendido===14&&s.livre===1,obs:`consumido ${s.consumido} (só o abono) · comprometido ${s.comprometido} · pretendido ${s.pretendido} · livre ${s.livre}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fase 2: área, gravação e cópias (PLANO-FERIAS.md) ----------
const KF='cartinhas.v4.ferias';
const espera=ms=>new Promise(r=>setTimeout(r,ms));
const canonT=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,c)=>(o[c]=v[c],o),{}):v);
/* abre a área e informa a admissão, como a pessoa faz */
function comPlano(p,adm){p.w.cartinhasTeste.fer.abre();p.d.getElementById('fAdm').value=adm||'2020-03-15';p.d.getElementById('fAdmOk').click();return p.w.cartinhasTeste.fer.estado()}
const muda=(p,ciclo,campo,v)=>{const s=p.d.querySelector(`[data-ciclo="${ciclo}"] [data-fc="${campo}"]`);if(s.type==='checkbox')s.checked=v;else s.value=v;s.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
const arqBase=extra=>JSON.stringify({app:'Cartinhas',versao:1,cur:'2026-11',months:{'2026-11':{days:[{d:'2026-11-03',marcas:'08:00 12:00 13:00 17:00',srpMarcas:'08:00 12:00 13:00 17:00',tipo:'util',obs:''}],meta:null}},...extra});
/* o que uma versão antiga faz: regrava só com os campos que conhece */
async function versaoAntigaGrava(h,mexe){const o=JSON.parse(h.conteudo);delete o.ferias;o.versao=1;if(mexe)mexe(o);const w=await h.createWritable();await w.write(JSON.stringify(o,null,1));await w.close();return o}

caso('Férias — área','O cabeçalho alterna entre Ponto e Férias sem mexer no banco de horas',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 18:00'));const s0=p.saldo(),m0=JSON.stringify(p.w.cartinhasTeste.estado().months);
  p.d.getElementById('btnFerias').click();
  const abriu=p.w.cartinhasTeste.fer.modo()&&p.w.location.hash==='#ferias'&&!p.d.getElementById('secFerias').hidden&&p.d.getElementById('btnFerias').getAttribute('aria-pressed')==='true';
  p.d.getElementById('btnPonto').click();
  const voltou=!p.w.cartinhasTeste.fer.modo()&&/^#mes-/.test(p.w.location.hash)&&p.d.getElementById('secFerias').hidden;
  const igual=p.saldo()===s0&&JSON.stringify(p.w.cartinhasTeste.estado().months)===m0;
  return {ok:abriu&&voltou&&igual,obs:`abriu em #ferias: ${abriu} · voltou ao mês: ${voltou} · saldo e meses iguais: ${igual} (${s0})`}});

caso('Férias — área','Pergunta só a admissão e mostra os dois períodos aquisitivos, com o saldo provisório',()=>{const p=abre();
  p.w.cartinhasTeste.fer.abre();const pediu=!!p.d.getElementById('fAdm');
  const f=comPlano(p,'2020-03-15');const t=p.T('ferias');
  const ok=pediu&&f&&f.admissao==='2020-03-15'&&f.rev===1&&/Período aquisitivo 2025\/2026/.test(t)&&/Período aquisitivo 2026\/2027/.test(t)&&/calculado/.test(t)&&/Saldo provisório/.test(t)&&!!p.w.localStorage.getItem(KF);
  return {ok,obs:`pediu a admissão: ${pediu} · ciclos na tela: ${(t.match(/Período aquisitivo \d{4}\/\d{4}/g)||[]).join(', ')} · cópia no navegador: ${!!p.w.localStorage.getItem(KF)}`}});

caso('Férias — área','Data de admissão no futuro ou inválida é recusada com explicação',()=>{const p=abre();p.w.cartinhasTeste.fer.abre();
  p.d.getElementById('fAdm').value='2027-01-10';p.d.getElementById('fAdmOk').click();
  return {ok:!p.w.cartinhasTeste.fer.estado()&&/não esteja no futuro/.test(p.T('ferias')),obs:'admissão em 10/01/2027 com hoje em 25/11/2026: '+(p.w.cartinhasTeste.fer.estado()?'ACEITA':'recusada')}});

casoA('Férias — arquivo','Sem plano, o arquivo de dados continua exatamente no formato de antes',async()=>{const p=abre();const h=fakeArq('');
  await p.w.cartinhasTeste.conecta(h,true);await p.w.cartinhasTeste.gravaArq();const o=JSON.parse(h.conteudo);
  return {ok:o.versao===1&&!('ferias' in o),obs:`versão ${o.versao}, campo ferias: ${'ferias' in o?'PRESENTE':'ausente'}`}});

casoA('Férias — arquivo','Com plano, ele vai para o arquivo, e o arquivo sobe para a versão 2',async()=>{const p=abre();const h=fakeArq('');
  await p.w.cartinhasTeste.conecta(h,true);comPlano(p);await p.w.cartinhasTeste.gravaArq();const o=JSON.parse(h.conteudo);
  return {ok:o.versao===2&&o.ferias&&o.ferias.admissao==='2020-03-15',obs:`versão ${o.versao} · admissão no arquivo: ${o.ferias&&o.ferias.admissao}`}});

casoA('Férias — arquivo','Campo de topo que esta versão não conhece continua no arquivo depois de gravar',async()=>{const p=abre();
  const h=fakeArq(arqBase({recursoFuturo:{x:1}}));await p.w.cartinhasTeste.conecta(h,true);
  p.edita('03/11','obs','mudei');await p.w.cartinhasTeste.gravaArq();const o=JSON.parse(h.conteudo);
  return {ok:!!(o.recursoFuturo&&o.recursoFuturo.x===1)&&o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs==='mudei',obs:`recursoFuturo depois de gravar: ${JSON.stringify(o.recursoFuturo)}`}});

casoA('Férias — arquivo','Arquivo de versão mais nova não é sobrescrito: avisa e pede para atualizar',async()=>{const p=abre();
  const h=fakeArq(arqBase({versao:3}));await p.w.cartinhasTeste.conecta(h,true);p.edita('03/11','obs','tentativa');await espera(700);
  return {ok:h.gravacoes===0&&/versão mais nova/.test(p.T('nuvem')),obs:`gravações: ${h.gravacoes} · aviso: ${p.T('nuvem').slice(0,90)}`}});

casoA('Férias — arquivo','Plano fora do formato recusa o arquivo inteiro, sem mexer na tela',async()=>{const ruins=[
    {admissao:'2020-03-15',ciclos:{'2025-03-15':{direito:45,periodos:[]}}},
    {admissao:'2020-03-15',ciclos:{'2025-03-15':{direito:30,periodos:[{ini:'2026-07-10',fim:'2026-07-01',estado:'planejado'}]}}},
    {admissao:'2020-03-15',ciclos:{'2025-03-15':{direito:30,periodos:[{ini:'2026-07-01',fim:'2026-07-10',estado:'sonhado'}]}}},
    {admissao:'2020-03-15',ciclos:{'2025-03-15':{direito:30,abono:12,periodos:[]}}}];
  const res=[];for(const f of ruins){const p=abre();p.importa(L(4,11,'08:00 12:00 13:00 17:00'));const s0=p.saldo();
    const h=fakeArq(arqBase({versao:2,ferias:f}));await p.w.cartinhasTeste.conecta(h,true);
    res.push({ok:h.gravacoes===0&&p.saldo()===s0&&!p.w.cartinhasTeste.fer.estado()&&/fora do formato/.test(p.T('nuvem')),msg:p.T('nuvem').replace(/^.*\((.*)\).*$/,'$1')})}
  return {ok:res.every(r=>r.ok),obs:res.map(r=>(r.ok?'recusado: ':'ACEITO: ')+r.msg).join(' · ')}});

casoA('Férias — arquivo','Versão antiga apagou o plano (mesmo navegador): ele volta, e o ponto gravado por ela fica',async()=>{
  const A=abre();A.importa(L(3,11,'08:00 12:00 13:00 17:00'));const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);
  comPlano(A);await A.w.cartinhasTeste.gravaArq();
  const velho=await versaoAntigaGrava(h,o=>{o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs='feito na versão antiga'});
  const B=abre();B.w.localStorage.setItem(KF,A.w.localStorage.getItem(KF));
  await B.w.cartinhasTeste.conecta(h,true);const of=B.w.cartinhasTeste.fer.oferta();
  B.w.cartinhasTeste.fer.abre();B.d.querySelector('[data-fres="0"]').click();await B.w.cartinhasTeste.gravaArq();
  const o=JSON.parse(h.conteudo);const mesIgual=canonT(o.months['2026-11'])===canonT(velho.months['2026-11']);
  return {ok:!!of&&of.opcoes.length===1&&!!o.ferias&&o.ferias.admissao==='2020-03-15'&&mesIgual,
    obs:`ofereceu: ${!!of} · plano de volta no arquivo: ${!!o.ferias} · novembro igual ao que a versão antiga gravou: ${mesIgual}`}});

casoA('Férias — arquivo','Versão antiga apagou o plano (outro navegador): ele volta pela cópia salva fora do navegador',async()=>{
  const A=abre();const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);comPlano(A);await A.w.cartinhasTeste.gravaArq();
  const copia=fakeArq('');A.w.showSaveFilePicker=async()=>copia;A.d.getElementById('fCopia').click();await espera(30);
  const so=JSON.parse(copia.conteudo||'{}');
  await versaoAntigaGrava(h,o=>{o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs='ponto da versão antiga'});
  const C=abre();await C.w.cartinhasTeste.conecta(h,true);const semOferta=!C.w.cartinhasTeste.fer.oferta();
  C.w.showOpenFilePicker=async()=>[copia];C.w.cartinhasTeste.fer.abre();C.d.getElementById('fAbreCopia').click();await espera(30);
  const of=C.w.cartinhasTeste.fer.oferta();C.d.querySelector('[data-fres="0"]').click();await C.w.cartinhasTeste.gravaArq();
  const o=JSON.parse(h.conteudo);
  return {ok:so.tipo==='copia-ferias'&&!('months' in so)&&semOferta&&!!of&&!!o.ferias&&o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs==='ponto da versão antiga',
    obs:`cópia só com o plano: ${so.tipo==='copia-ferias'&&!('months' in so)} · navegador novo sem oferta: ${semOferta} · restaurado pela cópia: ${!!o.ferias} · ponto da versão antiga mantido: ${o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs}`}});

casoA('Férias — arquivo','Cópia do navegador mais velha que o arquivo não é oferecida, e passa a acompanhar o arquivo',async()=>{
  const A=abre();const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);comPlano(A);
  muda(A,'2025-03-15','concorda',true);muda(A,'2025-03-15','abono','0');await A.w.cartinhasTeste.gravaArq();
  const velha=JSON.parse(A.w.localStorage.getItem(KF));velha.rev=1;velha.ciclos={};
  const B=abre();B.w.localStorage.setItem(KF,JSON.stringify(velha));await B.w.cartinhasTeste.conecta(h,true);
  const revArq=JSON.parse(h.conteudo).ferias.rev,revNav=JSON.parse(B.w.localStorage.getItem(KF)).rev;
  return {ok:!B.w.cartinhasTeste.fer.oferta()&&revNav===revArq,obs:`oferta: ${B.w.cartinhasTeste.fer.oferta()?'FEITA':'nenhuma'} · cópia do navegador agora na revisão ${revNav} (arquivo: ${revArq})`}});

casoA('Férias — arquivo','Duas cópias com mudanças diferentes: mostra as duas e pede decisão',async()=>{
  const A=abre();const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);comPlano(A);await A.w.cartinhasTeste.gravaArq();
  const nav=JSON.parse(A.w.localStorage.getItem(KF));nav.rev=4;nav.unidade={sei:'',gestor:'versão do navegador'};
  const ext=JSON.parse(JSON.stringify(nav));ext.unidade={sei:'',gestor:'versão da cópia'};
  await versaoAntigaGrava(h);
  const B=abre();B.w.localStorage.setItem(KF,JSON.stringify(nav));await B.w.cartinhasTeste.conecta(h,true);
  B.w.cartinhasTeste.fer.avaliaCopia(ext,'Cópia salva em arquivo');const of=B.w.cartinhasTeste.fer.oferta();
  return {ok:!!of&&of.opcoes.length===2&&/duas cópias/.test(of.motivo),obs:of?`${of.opcoes.length} opções: ${of.opcoes.map(o=>o.nome).join(' / ')} — ${of.motivo}`:'nenhuma oferta'}});

casoA('Férias — arquivo','Duas janelas mudando o plano: fica o do arquivo, e a outra avisa e guarda o seu',async()=>{
  const A=abre();const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);comPlano(A);await A.w.cartinhasTeste.gravaArq();
  const B=abre();await B.w.cartinhasTeste.conecta(h,true);B.w.cartinhasTeste.fer.abre();
  muda(A,'2025-03-15','concorda',true);await A.w.cartinhasTeste.gravaArq();
  muda(B,'2025-03-15','abono','10');await B.w.cartinhasTeste.gravaArq();
  const o=JSON.parse(h.conteudo),y=o.ferias.ciclos['2025-03-15']||{};
  return {ok:y.concordaFracionar===true&&!y.abonoInformado&&/plano de férias foi alterado nos dois/.test(B.T('nuvem')),
    obs:`no arquivo: concordância ${y.concordaFracionar}, abono ${y.abonoInformado?y.abono:'não informado'} · B avisou: ${B.T('nuvem').slice(0,110)}`}});

casoA('Férias — arquivo','Só uma janela mudou o plano: a mudança dela vale, junto com o ponto da outra',async()=>{
  const A=abre();A.importa(L(3,11,'08:00 12:00 13:00 17:00'));const h=fakeArq('');await A.w.cartinhasTeste.conecta(h,true);comPlano(A);await A.w.cartinhasTeste.gravaArq();
  const B=abre();await B.w.cartinhasTeste.conecta(h,true);B.w.cartinhasTeste.fer.abre();
  A.edita('03/11','obs','ponto de A');await A.w.cartinhasTeste.gravaArq();
  muda(B,'2025-03-15','concorda',true);await B.w.cartinhasTeste.gravaArq();
  const o=JSON.parse(h.conteudo);const y=o.ferias.ciclos['2025-03-15']||{};const obs=o.months['2026-11'].days.find(x=>x.d==='2026-11-03').obs;
  return {ok:y.concordaFracionar===true&&obs==='ponto de A',obs:`concordância de B no arquivo: ${y.concordaFracionar} · observação de A no arquivo: ${obs}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fases 3 e 4: calendário, configuração e histórico (PLANO-FERIAS.md) ----------
const SEGSEX={diasTrabalhados:[1,2,3,4,5],dsr:0};
/* outubro/2026 com férias de 05 a 09 e de 13 a 16, fim de semana e o feriado de 12/10 no meio */
const relFeriasOut=()=>[5,6,7,8,9].map(d=>dia(d,10)+' Férias;').concat([dia(10,10)+' Folga;',dia(11,10)+' Folga;',dia(12,10)+' 08:00 Feriado;'],[13,14,15,16].map(d=>dia(d,10)+' Férias;')).join('\n');
/* n faltas de dia inteiro (dia útil sem batida, "Falta 08:00"), de 05/01/2026 em diante, sem fim de semana nem 01/01 */
const faltasSRP=n=>{const L2=[];for(let d=new Date('2026-01-05T12:00');L2.length<n;d.setDate(d.getDate()+1)){const w=d.getDay();if(w===0||w===6)continue;
  L2.push(`${String(d.getDate()).padStart(2,'0')}/${String(d.getMonth()+1).padStart(2,'0')}/2026 08:00 Falta 08:00;`)}return L2.join('\n')};
/* venda de dias gravada antes da regra de um terço (valor antigo, "a confirmar"): entra direto no plano */
const poeAbono=(p,k,n)=>{const f=p.w.cartinhasTeste.fer.estado();f.ciclos[k]=f.ciclos[k]||{periodos:[]};f.ciclos[k].abono=n;f.ciclos[k].abonoInformado=true;p.w.cartinhasTeste.fer.render()};
const clica=(p,sel)=>{const b=p.d.querySelector(sel);if(!b)throw new Error('não achei '+sel);b.click()};
const cicloDe=(p,k)=>(p.w.cartinhasTeste.fer.estado().ciclos[k]||{periodos:[]});
/* põe um período no plano direto no estado (a marcação pelo gráfico chega na fase 5) */
function poePeriodo(p,k,per){const f=p.w.cartinhasTeste.fer.estado();if(!f.ciclos[k])f.ciclos[k]={direito:30,abono:0,periodos:[]};f.ciclos[k].periodos.push({id:'t'+Math.random().toString(36).slice(2,7),origem:'digitado',confirmado:true,...per});p.w.cartinhasTeste.fer.render()}

caso('Férias — calendário','Dispensa conta como dia livre, mas não é feriado: não gera vedação legal',()=>{const p=abre();
  const c=p.w.cartinhasTeste.fer.contexto(SEGSEX,{'2026-12-31':'Dispensa: abono para todos'});
  const ok=c.livre('2026-12-31')&&!c.baseLegal('2026-12-31')&&c.tipo('2026-12-31')==='dispensa'&&c.baseLegal('2026-12-25');
  return {ok,obs:`31/12: livre ${c.livre('2026-12-31')}, base de vedação legal ${c.baseLegal('2026-12-31')}, tipo ${c.tipo('2026-12-31')} · 25/12: base legal ${c.baseLegal('2026-12-25')}`}});

caso('Férias — calendário','Feriado de outra lotação não vale: 30/11 só para quem está no DF',()=>{const p=abre();
  const df=p.w.cartinhasTeste.fer.contexto({...SEGSEX,uf:'DF'}),sp=p.w.cartinhasTeste.fer.contexto({...SEGSEX,uf:'SP'});
  const ok=df.cal.feriadoDaLotacao('2026-11-30')&&!sp.cal.feriadoDaLotacao('2026-11-30')&&df.cal.feriadoDaLotacao('2026-11-20')&&sp.cal.feriadoDaLotacao('2026-11-20');
  return {ok,obs:`30/11 no DF: ${df.cal.feriadoDaLotacao('2026-11-30')} · em SP: ${sp.cal.feriadoDaLotacao('2026-11-30')} · 20/11 nos dois: ${df.cal.feriadoDaLotacao('2026-11-20')&&sp.cal.feriadoDaLotacao('2026-11-20')}`}});

caso('Férias — calendário','Carnaval e Corpus Christi de 2027 são ponto facultativo; só contam como livres se a pessoa disser',()=>{const p=abre();
  const n=p.w.cartinhasTeste.fer.contexto(SEGSEX),s=p.w.cartinhasTeste.fer.contexto({...SEGSEX,facultativosLivres:true});
  const datas=['2027-02-08','2027-02-09','2027-05-27'];
  const ok=datas.every(d=>n.cal.facultativo(d)&&!n.livre(d)&&s.livre(d))&&!n.cal.facultativo('2027-02-10');
  return {ok,obs:datas.map(d=>`${d.slice(8)}/${d.slice(5,7)}: facultativo ${n.cal.facultativo(d)}, livre ${n.livre(d)}→${s.livre(d)}`).join(' · ')}});

caso('Férias — calendário','Jornada de segunda a sábado: o sábado deixa de ser livre',()=>{const p=abre();
  const a=p.w.cartinhasTeste.fer.contexto(SEGSEX),b=p.w.cartinhasTeste.fer.contexto({diasTrabalhados:[1,2,3,4,5,6],dsr:0});
  return {ok:a.livre('2026-11-28')&&!b.livre('2026-11-28')&&b.livre('2026-11-29'),obs:`sábado 28/11: ${a.livre('2026-11-28')?'livre':'útil'} → ${b.livre('2026-11-28')?'livre':'útil'}; domingo segue livre`}});

caso('Férias — calendário','Feriado local acrescentado na tela entra no calendário, e repete todo ano',()=>{const p=abre();comPlano(p);
  p.d.getElementById('fLocData').value='2026-06-13';p.d.getElementById('fLocNome').value='Santo Antônio';clica(p,'#fLocAdd');
  const c=p.w.cartinhasTeste.fer.contexto();
  return {ok:c.cal.feriadoDaLotacao('2026-06-13')&&c.cal.feriadoDaLotacao('2027-06-13')&&/Santo Antônio/.test(p.T('ferias')),obs:`13/06/2026: ${c.cal.feriadoDaLotacao('2026-06-13')} · 13/06/2027: ${c.cal.feriadoDaLotacao('2027-06-13')}`}});

caso('Férias — histórico','Férias do relatório viram um período só, com fim de semana e feriado no meio, e já entram no saldo sozinhas',()=>{const p=abre();
  p.importa(relFeriasOut());comPlano(p);const fila=p.w.cartinhasTeste.fer.fila();const t=p.T('ferias');
  const y=cicloDe(p,'2025-03-15').periodos;
  const ok=fila.length===0&&y.length===1&&y[0].ini==='2026-10-05'&&y[0].fim==='2026-10-16'&&y[0].estado==='usufruido'&&y[0].origem==='relatorio'&&y[0].auto===true&&!/ainda não foi confirmado/.test(t)&&/Conferi os relatórios e já contei como férias tiradas: 05\/10\/2026 a 16\/10\/2026/.test(t);
  return {ok,obs:y.map(h=>`${h.ini} a ${h.fim} (${h.estado}, ${h.origem}, auto ${h.auto})`).join(' · ')||'nenhum período'}});

caso('Férias — histórico','O relatório põe o período no período aquisitivo e tira 12 dias do saldo sozinho; reimportar não muda nada',()=>{const p=abre();
  p.importa(relFeriasOut());comPlano(p);
  const y=cicloDe(p,'2025-03-15'),livre1=/Livre para planejar\s*18/.test(p.T('ferias'));
  p.importa(relFeriasOut());p.w.cartinhasTeste.fer.render();
  const y2=cicloDe(p,'2025-03-15');
  const ok=y.periodos.length===1&&y.periodos[0].estado==='usufruido'&&y.periodos[0].confirmado&&y.periodos[0].auto&&livre1&&p.w.cartinhasTeste.fer.fila().length===0&&y2.periodos.length===1;
  return {ok,obs:`períodos no período aquisitivo: ${y.periodos.length} · saldo livre 18: ${livre1} · depois de reimportar: fila ${p.w.cartinhasTeste.fer.fila().length}, períodos ${y2.periodos.length}`}});

caso('Férias — histórico','Quando as férias do relatório não cabem no saldo do período sugerido, ficam esperando e a pessoa escolhe outro',()=>{const p=abre();
  comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2026-01-05',fim:'2026-01-24',estado:'usufruido'});p.importa(relFeriasOut());p.w.cartinhasTeste.fer.render();
  const ficou=V(p).fila().length===1&&cicloDe(p,'2025-03-15').periodos.length===1;           // 20 dias já tirados: 12 não cabem, a pessoa decide
  const s=p.d.querySelector('[data-fila="0"] [data-ff-ciclo]');s.value='2024-03-15';clica(p,'[data-fila="0"] [data-ff="confirma"]');
  return {ok:ficou&&cicloDe(p,'2024-03-15').periodos.length===1&&cicloDe(p,'2025-03-15').periodos.length===1,obs:`ficou na fila por não caber: ${ficou} · no 2024/2025: ${cicloDe(p,'2024-03-15').periodos.length} · no sugerido: ${cicloDe(p,'2025-03-15').periodos.length}`}});

caso('Férias — histórico','Relatório igual a um período aprovado promove o período, sem criar outro',()=>{const p=abre();comPlano(p);
  poePeriodo(p,'2025-03-15',{ini:'2026-10-05',fim:'2026-10-16',estado:'aprovado'});p.importa(relFeriasOut());p.w.cartinhasTeste.fer.render();
  const ofereceu=/É o mesmo período que estava aprovado/.test(p.T('ferias'));clica(p,'[data-fila="0"] [data-ff="promove"]');
  const y=cicloDe(p,'2025-03-15');
  return {ok:ofereceu&&y.periodos.length===1&&y.periodos[0].estado==='usufruido'&&y.periodos[0].origem==='relatorio',obs:`ofereceu promover: ${ofereceu} · períodos: ${y.periodos.length}, ${y.periodos[0]&&y.periodos[0].estado}`}});

caso('Férias — histórico','Relatório que coincide em parte pergunta qual vale, e não ajusta sozinho',()=>{const p=abre();comPlano(p);
  poePeriodo(p,'2025-03-15',{ini:'2026-10-05',fim:'2026-10-17',estado:'planejado'});p.importa(relFeriasOut());p.w.cartinhasTeste.fer.render();
  const antes=JSON.stringify(cicloDe(p,'2025-03-15').periodos);const perguntou=/Coincide em parte/.test(p.T('ferias'));
  clica(p,'[data-fila="0"] [data-ff="vale-relatorio"]');const y=cicloDe(p,'2025-03-15').periodos[0];
  return {ok:perguntou&&/2026-10-17/.test(antes)&&y.fim==='2026-10-16'&&y.estado==='usufruido',obs:`perguntou: ${perguntou} · antes de escolher: até ${JSON.parse(antes)[0].fim} · depois: até ${y.fim}, ${y.estado}`}});

caso('Férias — histórico','Mudar a admissão com períodos registrados: nada se move sem confirmação; cancelar devolve tudo',()=>{const p=abre();
  p.importa(relFeriasOut());comPlano(p);
  const muda=()=>{clica(p,'#fAdmMuda');p.d.getElementById('fAdm').value='2020-06-01';clica(p,'#fAdmOk')};
  muda();const painel=/Conferir antes de mudar a data/.test(p.T('ferias')),igual=p.w.cartinhasTeste.fer.estado().admissao==='2020-03-15';
  clica(p,'#fRbCancela');const cancelou=p.w.cartinhasTeste.fer.estado().admissao==='2020-03-15'&&cicloDe(p,'2025-03-15').periodos.length===1;
  muda();clica(p,'#fRbOk');const f=p.w.cartinhasTeste.fer.estado();
  const ok=painel&&igual&&cancelou&&f.admissao==='2020-06-01'&&(f.ciclos['2025-06-01']||{periodos:[]}).periodos.length===1&&!f.ciclos['2025-03-15'];
  return {ok,obs:`painel: ${painel} · sem mudança antes de confirmar: ${igual} · cancelar devolveu: ${cancelou} · depois de confirmar: admissão ${f.admissao}, período no período aquisitivo ${Object.keys(f.ciclos).join(',')}`}});

caso('Férias — histórico','Histórico irregular (10 + 10) avisa e segue com o saldo certo',()=>{const p=abre();comPlano(p);
  poePeriodo(p,'2025-03-15',{ini:'2026-04-06',fim:'2026-04-15',estado:'usufruido'});poePeriodo(p,'2025-03-15',{ini:'2026-07-06',fim:'2026-07-15',estado:'usufruido'});
  const t=p.T('ferias');
  return {ok:/não fecha com as regras de fracionamento/.test(t)&&/Livre para planejar\s*10/.test(t),obs:`aviso: ${/não fecha/.test(t)} · livre 10: ${/Livre para planejar\s*10/.test(t)}`}});

caso('Férias — histórico','Acrescentar férias já tiradas, e recusar dias que já estão em outro período',()=>{const p=abre();comPlano(p);
  clica(p,'#fAba-historico');
  const add=(a,b)=>{clica(p,'#fUsAbrir');p.d.getElementById('fUsIni').value=a;p.d.getElementById('fUsFim').value=b;clica(p,'#fUsAdd')};
  add('2026-04-06','2026-04-15');const um=cicloDe(p,'2025-03-15').periodos.length;
  add('2026-04-10','2026-04-20');const recusou=/já estão em outro período/.test(p.T('ferias'))&&cicloDe(p,'2025-03-15').periodos.length===1;
  return {ok:um===1&&recusou&&cicloDe(p,'2025-03-15').periodos[0].origem==='digitado',obs:`acrescentou: ${um} · sobreposto recusado: ${recusou}`}});

caso('Férias — histórico','Apagar período aprovado pede o segundo clique',()=>{const p=abre();comPlano(p);
  poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:'aprovado'});
  clica(p,'[data-pid] [data-pa="apagar"]');const pediu=/Confirmar: apagar/.test(p.T('ferias'))&&cicloDe(p,'2025-03-15').periodos.length===1;
  clica(p,'[data-pid] [data-pa="apagar"]');
  return {ok:pediu&&cicloDe(p,'2025-03-15').periodos.length===0,obs:`pediu confirmação: ${pediu} · apagou no segundo clique: ${cicloDe(p,'2025-03-15').periodos.length===0}`}});

caso('Férias — saldo','Meses sem relatório deixam o saldo provisório, até a pessoa dizer que conferiu',()=>{const p=abre();comPlano(p);
  const antes=/faltam os relatórios de \d+ meses/.test(p.T('ferias'));
  const ch=p.d.querySelector('[data-ciclo="2025-03-15"] [data-fc="historico"]');ch.checked=true;ch.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  const card=p.d.querySelector('[data-ciclo="2025-03-15"]').textContent;
  return {ok:antes&&!/faltam os relatórios/.test(card),obs:`antes: ${antes?'faltam relatórios':'—'} · depois de conferir: ${/faltam os relatórios/.test(card)?'AINDA FALTA':'pendência resolvida'}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fases 5 e 6: marcar no mês e validar (PLANO-FERIAS.md) ----------
function vaiMes(p,ym){const at=()=>p.d.querySelector('#fMesCard .f-mes [data-d]').dataset.d.slice(0,7);for(let i=0;i<30&&at()!==ym;i++){const b=p.d.getElementById(at()<ym?'fMesProx':'fMesAnt');if(!b||b.disabled)break;b.click()}}
function marca(p,a,b){vaiMes(p,a.slice(0,7));clica(p,`#fMesCard [data-d="${a}"]`);vaiMes(p,b.slice(0,7));clica(p,`#fMesCard [data-d="${b}"]`)}
const painel=p=>{const e=p.d.querySelector('#fMesCard .fnat');return e?{cls:e.className,txt:e.textContent.replace(/\s+/g,' ').trim()}:{cls:'',txt:''}};
const V=p=>p.w.cartinhasTeste.fer;
const concorda=p=>{const c=p.d.querySelector('[data-ciclo="2025-03-15"] [data-fc="concorda"]');c.checked=true;c.dispatchEvent(new p.w.Event('change',{bubbles:true}))};

caso('Férias — marcação','Marcar 30 dias de uma vez: útil fica rosa, fim de semana fica com a cor dele puxada para o rosa, e o banco de horas não muda',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 18:00'));const s0=p.saldo(),m0=JSON.stringify(p.w.cartinhasTeste.estado().months);
  comPlano(p);marca(p,'2027-01-04','2027-02-02');const y=cicloDe(p,'2025-03-15');vaiMes(p,'2027-01');
  const cl=d=>p.d.querySelector(`[data-d="${d}"]`).className,pr=p.d.querySelector('[data-d="2027-01-05"]').getAttribute('aria-pressed');
  const cores=/\butil\b.*p-planejado/.test(cl('2027-01-05'))&&/\bfolga\b.*p-planejado/.test(cl('2027-01-09'))&&/\bferiado\b/.test(cl('2027-01-01'))&&!/p-/.test(cl('2027-01-01'));
  V(p).fecha();const igual=p.saldo()===s0&&JSON.stringify(p.w.cartinhasTeste.estado().months)===m0;
  const ok=y.periodos.length===1&&y.periodos[0].estado==='planejado'&&y.periodos[0].ini==='2027-01-04'&&y.periodos[0].fim==='2027-02-02'&&cores&&pr==='true'&&igual;
  return {ok,obs:`período: ${y.periodos.map(x=>x.ini+' a '+x.fim+' '+x.estado).join(', ')} · cores certas: ${cores} · aria-pressed: ${pr} · banco de horas e meses iguais: ${igual}`}});

caso('Férias — validação','Dia de início, padrão (CLT e MANPES 19/1/8, item 3.3.3.1): segunda a quinta passam; sexta e sábado são proibição legal; domingo, regra interna',()=>{const p=abre();comPlano(p);
  const r=['2027-01-04','2027-01-05','2027-01-06','2027-01-07','2027-01-08','2027-01-09','2027-01-10'].map(d=>V(p).inicio(d));
  const esp=[[true],[true],[true],[true],[false,'R1a','legal'],[false,'R1a','legal'],[false,'R1c','interna']];
  const ok=r.every((x,i)=>x.ok===esp[i][0]&&(x.ok||(x.regra===esp[i][1]&&x.natureza===esp[i][2])));
  return {ok,obs:r.map((x,i)=>['seg','ter','qua','qui','sex','sáb','dom'][i]+': '+(x.ok?'passa':x.regra+' '+x.natureza)).join(' · ')}});

caso('Férias — validação','Segunda a quarta, escolhida de propósito no seletor: a quinta volta a ser bloqueada (regra interna), e a sexta continua proibida por lei',()=>{const p=abre();comPlano(p);
  const s=p.d.getElementById('fLeitura');s.value='estrita';s.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  const qui=V(p).inicio('2027-01-07'),sex=V(p).inicio('2027-01-08');
  return {ok:!qui.ok&&qui.regra==='R1b'&&!sex.ok&&sex.natureza==='legal',obs:`quinta: ${qui.ok?'PASSA':qui.regra+' '+qui.natureza} · sexta: ${sex.ok?'PASSA':sex.regra+' '+sex.natureza}`}});
caso('Férias — validação','Plano antigo que gravou "segunda a quarta" só por ser o padrão de então passa a seguir segunda a quinta, sem regravar o arquivo; a escolha feita no seletor continua valendo',()=>{const p=abre();comPlano(p);
  const f=p.w.cartinhasTeste.fer.estado();f.config.leituraInicio='estrita';delete f.config.leituraInicioEscolhida;V(p).render();const antigo=V(p).inicio('2027-01-07').ok,cfg=f.config.leituraInicio;
  f.config.leituraInicioEscolhida=true;V(p).render();const escolhido=V(p).inicio('2027-01-07').ok;
  return {ok:antigo&&cfg==='estrita'&&!escolhido,obs:`quinta no plano antigo: ${antigo?'passa':'bloqueada'} (configuração gravada intacta: ${cfg}) · com a escolha feita no seletor: ${escolhido?'passa':'bloqueada'}`}});
caso('Férias — validação','Lista de verificação do Copilot (seg a sex, repouso no domingo, UF DF): feriado e os dois dias antes bloqueados; 30/11 do DF e os dois dias antes; Carnaval e Corpus Christi sem bloqueio; virada do ano olha o feriado de 1º de janeiro',()=>{
  const p=abre('2026-12-07');comPlano(p);const s=p.d.getElementById('fUf');s.value='DF';s.dispatchEvent(new p.w.Event('change',{bubbles:true}));const ok=d=>V(p).inicio(d).ok;
  const casos=[['2027-09-06',false,'véspera da Independência (seg)'],['2027-09-07',false,'Independência (ter)'],['2027-09-08',true,'dia seguinte (qua)'],['2027-11-29',false,'1 dia antes de 30/11 no DF (seg)'],['2027-11-30',false,'Dia do Evangélico no DF (ter)'],
    ['2027-02-08',true,'Carnaval (seg)'],['2027-02-09',true,'Carnaval (ter)'],['2027-05-27',true,'Corpus Christi (qui)'],['2027-12-30',false,'quinta 2 dias antes de 01/01/2028'],['2027-12-29',true,'quarta 29/12/2027'],['2027-03-24',false,'2 dias antes da Sexta-feira Santa'],['2027-03-22',true,'segunda 22/03']];
  const erros=casos.filter(([d,e])=>ok(d)!==e);
  return {ok:!erros.length,obs:erros.length?'diferem: '+erros.map(([d,e,n])=>`${n} ${d} esperava ${e?'pode':'não'}`).join('; '):casos.length+' datas conferidas'}});

caso('Férias — validação','Véspera e antevéspera de feriado: proibição legal, dizendo qual feriado',()=>{const p=abre();comPlano(p);
  const a=V(p).inicio('2026-12-23'),b=V(p).inicio('2026-12-24');
  return {ok:!a.ok&&!b.ok&&a.natureza==='legal'&&b.natureza==='legal'&&/25\/12\/2026/.test(a.msg),obs:`23/12: ${a.msg} · 24/12: ${b.regra} ${b.natureza}`}});

caso('Férias — validação','Recusa aparece no mês com a natureza, e nada é marcado',()=>{const p=abre();comPlano(p);marca(p,'2027-01-08','2027-02-06');
  const pa=painel(p);
  return {ok:/fnat-legal/.test(pa.cls)&&/Proibição legal/.test(pa.txt)&&/não foi marcado/.test(pa.txt)&&cicloDe(p,'2025-03-15').periodos.length===0,obs:pa.txt.slice(0,140)}});

caso('Férias — validação','Prazo do período aquisitivo (R4) e saldo: período que passa do concessivo, ou que pede mais dias que o saldo, é recusado',()=>{const p=abre();comPlano(p);
  const a=V(p).valida('2027-03-01','2027-03-30').recusa||{},b=V(p).valida('2027-01-04','2027-02-03').recusa||{};
  return {ok:a.regra==='R4'&&a.natureza==='legal'&&b.regra==='saldo',obs:`01/03 a 30/03: ${a.regra} — ${a.msg} · 31 dias: ${b.regra} — ${b.msg}`}});

caso('Férias — validação','Dividir sem concordância é recusado (R11); com ela, 14 dias passam',()=>{const p=abre();comPlano(p);
  const a=V(p).valida('2027-01-04','2027-01-17');concorda(p);const b=V(p).valida('2027-01-04','2027-01-17');
  return {ok:a.recusa&&a.recusa.regra==='R11'&&b.ok,obs:`sem concordância: ${a.recusa?a.recusa.regra:'PASSOU'} · com: ${b.ok?'passa':b.recusa.regra}`}});

caso('Férias — validação','Mínimos: 4 dias recusado; 15 marcados e depois 12 deixariam 3, e é recusado (R2c)',()=>{const p=abre();comPlano(p);concorda(p);
  const a=V(p).valida('2027-01-04','2027-01-07');marca(p,'2027-01-04','2027-01-18');const b=V(p).valida('2027-02-22','2027-03-05');
  return {ok:a.recusa&&a.recusa.regra==='R2f'&&b.recusa&&b.recusa.regra==='R2c'&&/menos que o mínimo de 5/.test(b.recusa.msg),obs:`4 dias: ${a.recusa&&a.recusa.msg} · 15 + 12: ${b.recusa&&b.recusa.msg}`}});

caso('Férias — validação','Intervalo de 20 dias inteiros (R3, item 2.2.1): bloco até 13/01 — 02/02 (19 dias) recusado como regra interna; 03/02 (20 dias) passa',()=>{const p=abre();comPlano(p);concorda(p);
  marca(p,'2027-01-04','2027-01-13');const a=V(p).valida('2027-02-02','2027-02-21'),b=V(p).valida('2027-02-03','2027-02-22');
  return {ok:a.recusa&&a.recusa.regra==='R3'&&a.recusa.natureza==='interna'&&/20 dias inteiros/.test(a.recusa.msg)&&/a partir de 03\/02\/2027/.test(a.recusa.msg)&&b.ok,obs:`02/02: ${a.recusa&&a.recusa.msg} · 03/02: ${b.ok?'passa':b.recusa.msg}`}});

caso('Férias — validação','Intervalo de 20 dias também depois de um bloco usufruído: até 13/01 usufruído, 02/02 recusado e 03/02 passa',()=>{const p=abre('2027-01-20');comPlano(p);concorda(p);
  cicloDe(p,'2025-03-15').periodos.push({id:'usu1',ini:'2027-01-04',fim:'2027-01-13',estado:'usufruido',origem:'digitado',confirmado:true});
  const a=V(p).valida('2027-02-02','2027-02-21'),b=V(p).valida('2027-02-03','2027-02-22');
  return {ok:a.recusa&&a.recusa.regra==='R3'&&b.ok,obs:`02/02: ${a.recusa?a.recusa.regra:'passou'} · 03/02: ${b.ok?'passa':b.recusa.regra+' '+b.recusa.msg}`}});

caso('Férias — validação','O que sobra precisa caber nas datas (R2c): 14 dias no meio de um prazo curto, sem lugar para os 16 restantes, é recusado',()=>{const p=abre('2027-01-20');comPlano(p);concorda(p);
  const a=V(p).valida('2027-02-01','2027-02-14');
  return {ok:!!(a.recusa&&a.recusa.regra==='R2c'&&/não há datas/.test(a.recusa.msg)),obs:a.recusa?a.recusa.msg:'PASSOU'}});

caso('Férias — validação','Antecedência menor que 40 dias marca mesmo assim, com aviso',()=>{const p=abre();comPlano(p);marca(p,'2026-12-14','2027-01-12');
  const pa=painel(p),y=cicloDe(p,'2025-03-15');
  return {ok:y.periodos.length===1&&/fnat-ok/.test(pa.cls)&&/Faltam 19 dias/.test(pa.txt)&&/Aviso/.test(pa.txt),obs:`marcou: ${y.periodos.length} · painel: ${pa.txt.slice(0,120)}`}});

caso('Férias — marcação','Clicar num período planejado mostra as duas medidas e deixa desmarcar',()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-02-02');
  vaiMes(p,'2027-01');clica(p,'#fMesCard [data-d="2027-01-20"]');const pa=painel(p);clica(p,'[data-desmarca]');
  return {ok:/Descanso seguido/.test(pa.txt)&&/Dias úteis poupados/.test(pa.txt)&&cicloDe(p,'2025-03-15').periodos.length===0,obs:pa.txt.slice(0,150)}});

caso('Férias — marcação','O início fica guardado ao trocar de mês, e Esc cancela',()=>{const p=abre();comPlano(p);clica(p,'#fAba-planejar');
  vaiMes(p,'2026-12');clica(p,'#fMesCard [data-d="2026-12-14"]');vaiMes(p,'2027-01');const guardou=/Início em 14\/12\/2026/.test(p.T('fMesCard'));
  p.d.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));const cancelou=!/Início em/.test(p.T('fMesCard'));
  return {ok:guardou&&cancelou,obs:`guardou o início em janeiro: ${guardou} · Esc cancelou: ${cancelou}`}});

caso('Férias — medidas','Descanso seguido conta as bordas que não se pagam: 29/03 a 27/04/2027 dá 33 dias fora e 21 úteis poupados',()=>{const p=abre();comPlano(p);
  /* depois da Sexta-feira Santa (26/03) e do fim de semana; o Tiradentes (21/04) fica dentro e gasta um dia corrido */
  const a=V(p).avalia('2027-03-29',30);
  return {ok:a.antes===3&&a.depois===0&&a.uteis===21&&a.descanso===33,obs:`antes ${a.antes} (Sexta-feira Santa, sábado e domingo) · depois ${a.depois} · úteis ${a.uteis} (o 21/04 não conta) · descanso ${a.descanso}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fases 7 e 8: dicas e melhor combinação (PLANO-FERIAS.md) ----------
const brT=s=>s.slice(8)+'/'+s.slice(5,7)+'/'+s.slice(0,4);
/* força bruta independente da página: todas as combinações de 1 a 3 períodos que fecham o saldo,
   com o descanso contado pela união dos intervalos [início − borda, fim + borda] */
function forcaBruta(p,cfg,de,ate,resto){const f=FR(),ctx=V(p).contexto(cfg),P={...f.FERIAS_PARAM,...cfg};
  const borda=(d,passo)=>{let n=0,x=f.fSoma(d,passo);while(n<60&&ctx.livre(x)){n++;x=f.fSoma(x,passo)}return n};
  const inis=[];for(let d=de;d<=ate;d=f.fSoma(d,1))if(V(p).inicioCtx(d,ctx).ok)inis.push(d);
  const cands=[];for(const s of inis)for(let L=Math.min(P.minDemais,resto);L<=resto;L++){const e=f.fSoma(s,L-1);if(e>ate)continue;
    cands.push({ini:s,fim:e,L,lo:f.fSoma(s,-borda(s,-1)),hi:f.fSoma(e,borda(e,1))})}
  const uniao=ps=>{const iv=ps.map(x=>[x.lo,x.hi]).sort((a,b)=>a[0]<b[0]?-1:1);let tot=0,cl=null,ch=null;
    for(const [a,b] of iv){if(ch&&a<=f.fSoma(ch,1)){if(b>ch)ch=b}else{if(cl)tot+=f.fDias(cl,ch)+1;cl=a;ch=b}}if(cl)tot+=f.fDias(cl,ch)+1;return tot};
  const cabe=(a,b)=>a.fim<b.ini?f.fDias(a.fim,b.ini)-1>=P.intervaloMinDias:f.fDias(b.fim,a.ini)-1>=P.intervaloMinDias;
  let best=-1;const tenta=ps=>{if(ps.reduce((s,x)=>s+x.L,0)!==resto)return;if(!f.fCombinacao(ps.map(x=>x.L),true).ok)return;
    if(ps.length>1&&ps.some(x=>x.L<P.minDemais))return;const u=uniao(ps);if(u>best)best=u};
  for(let i=0;i<cands.length;i++){const a=cands[i];if(a.L===resto)tenta([a]);if(a.L>=resto)continue;
    for(let j=0;j<cands.length;j++){const b=cands[j];if(b.ini<=a.fim||!cabe(a,b)||a.L+b.L>resto)continue;
      if(a.L+b.L===resto){tenta([a,b]);continue}
      for(let k=0;k<cands.length;k++){const c=cands[k];if(c.ini<=b.fim||!cabe(b,c)||!cabe(a,c))continue;tenta([a,b,c])}}}
  return best}
const SEM_INTERVALO={diasTrabalhados:[1,2,3,4,5],dsr:0,leituraInicio:'estrita',intervaloMinDias:0};

caso('Férias — dicas','Janeiro, 30 dias de uma vez: a melhor começa em 04/01, logo depois do feriado e do fim de semana',()=>{const p=abre();comPlano(p);
  const r=V(p).dicas('2027-01');const o=(r.opcoes||[])[0]||{};const inis=(r.opcoes||[]).map(x=>x.ini);
  /* a medida em si é conferida no caso das bordas; aqui, que a melhor é 04/01 e que a dica usa a mesma conta da página */
  return {ok:o.ini==='2027-01-04'&&o.descanso===V(p).avalia('2027-01-04',30).descanso&&o.uteis===22&&new Set(inis).size===inis.length&&inis.length===3,
    obs:(r.opcoes||[]).map(x=>`${brT(x.ini)}: ${x.descanso} fora, ${x.uteis} úteis`).join(' · ')}});

caso('Férias — dicas','A lista mês a mês e o cartão de cada mês dão sempre a mesma dica',()=>{const p=abre();comPlano(p);
  const linhas=[...p.d.querySelectorAll('#fDicas tr[data-mes]')].map(t=>({ym:t.dataset.mes,ini:t.dataset.ini||null}));const dif=[];
  for(const l of linhas){if(l.ini)clica(p,`[data-vai="${l.ym}"]`);else vaiMes(p,l.ym);/* mês sem opção não tem "Ver no mês" */
    const op=p.d.querySelector('#fMesCard [data-op="0"]'),motivo=p.d.querySelector('#fMesCard .fdica .fsem');
    const ini=op?op.textContent.match(/(\d{2}\/\d{2}\/\d{4})/)[1]:null;if((l.ini?brT(l.ini):null)!==ini)dif.push(`${l.ym}: lista ${l.ini} × cartão ${ini}`);
    if(!l.ini&&!motivo)dif.push(`${l.ym}: sem opção na lista e sem motivo no cartão`)}
  return {ok:linhas.length>=4&&!dif.length,obs:dif.length?dif.join(' · '):`${linhas.length} meses conferidos, todos iguais`}});

caso('Férias — dicas','Mês que não cabe aparece na lista com o motivo da regra que barrou',()=>{const p=abre();comPlano(p);concorda(p);
  marca(p,'2027-02-01','2027-02-14');const jan=p.d.querySelector('#fDicas tr[data-mes="2027-01"]'),dez=p.d.querySelector('#fDicas tr[data-mes="2026-12"]');
  return {ok:!!jan&&jan.classList.contains('fsem')&&/precisa terminar até 11\/01\/2027/.test(jan.textContent)&&!!dez&&!dez.classList.contains('fsem'),
    obs:`janeiro: ${jan&&jan.textContent.replace(/\s+/g,' ').trim().slice(0,150)} · dezembro com opção: ${dez&&!dez.classList.contains('fsem')}`}});

caso('Férias — dicas','O cartão compara o que a pessoa marcou com a dica, sem julgar',()=>{const p=abre();comPlano(p);marca(p,'2027-01-05','2027-02-03');
  vaiMes(p,'2027-01');const c=p.d.querySelector('#fMesCard .fcomp');const t=c?c.textContent:'';
  return {ok:/Você marcou 05\/01\/2027 a 03\/02\/2027: 30 dias seguidos fora/.test(t)&&new RegExp('começando em 04/01/2027, seriam '+V(p).avalia('2027-01-04',30).descanso+' ').test(t)&&/Quem decide é você/.test(t),obs:t.slice(0,170)||'sem comparação'}});

caso('Férias — dicas','"Marcar" da dica cria o mesmo período que marcar clicando, pela mesma validação',()=>{const a=abre();comPlano(a);vaiMes(a,'2027-01');clica(a,'#fMesCard [data-marcasug="0"]');
  const b=abre();comPlano(b);marca(b,'2027-01-04','2027-02-02');
  const pa=cicloDe(a,'2025-03-15').periodos[0]||{},pb=cicloDe(b,'2025-03-15').periodos[0]||{};const sem=x=>JSON.stringify({...x,id:0});
  return {ok:!!pa.ini&&sem(pa)===sem(pb),obs:`pela dica: ${pa.ini} a ${pa.fim} (${pa.estado}) · pelo clique: ${pb.ini} a ${pb.fim} (${pb.estado})`}});

caso('Férias — dicas','As duas estratégias ordenam cada uma pelo seu critério, e a mesma entrada dá a mesma lista',()=>{const p=abre();comPlano(p);
  const d=V(p).dicas('2026-12',30,'descanso').opcoes,a=V(p).dicas('2026-12',30,'aproveitamento').opcoes,d2=V(p).dicas('2026-12',30,'descanso').opcoes;
  const ordD=d.every((x,i)=>!i||d[i-1].descanso>=x.descanso),ordA=a.every((x,i)=>!i||d.length&&a[i-1].uteis/a[i-1].dias>=x.uteis/x.dias);
  return {ok:d.length===3&&a.length===3&&ordD&&ordA&&JSON.stringify(d)===JSON.stringify(d2),
    obs:`descanso: ${d.map(x=>brT(x.ini).slice(0,5)+' '+x.descanso).join(', ')} · aproveitamento: ${a.map(x=>brT(x.ini).slice(0,5)+' '+x.uteis+'/'+x.dias).join(', ')}`}});

caso('Férias — combinação','Melhor combinação igual à força bruta (intervalo zero, saldo 24, prazo curto)',()=>{const p=abre('2027-01-25');comPlano(p);
  const r=V(p).melhor(SEM_INTERVALO,{resto:24,concorda:true,todos:[],durs:[]}),fb=forcaBruta(p,SEM_INTERVALO,'2027-01-26','2027-03-14',24);
  return {ok:!r.vazio&&r.descanso===fb,obs:`programação dinâmica: ${r.descanso} (${(r.periodos||[]).map(x=>brT(x.ini).slice(0,5)+'–'+brT(x.fim).slice(0,5)).join(', ')}) · força bruta: ${fb}`}});

caso('Férias — combinação','Melhor combinação igual à força bruta quando os períodos ficam colados (saldo 10, três semanas)',()=>{const p=abre('2027-02-22');comPlano(p);
  const r=V(p).melhor(SEM_INTERVALO,{resto:10,concorda:true,todos:[],durs:[]}),fb=forcaBruta(p,SEM_INTERVALO,'2027-02-23','2027-03-14',10);
  return {ok:!r.vazio&&r.descanso===fb,obs:`programação dinâmica: ${r.descanso} (${(r.periodos||[]).map(x=>brT(x.ini).slice(0,5)+'–'+brT(x.fim).slice(0,5)).join(', ')}) · força bruta: ${fb}`}});

caso('Férias — combinação','"Marcar estas" põe a melhor combinação no plano, e ela passa nas mesmas regras',()=>{const p=abre();comPlano(p);concorda(p);
  clica(p,'#fMelhor');const prop=[...p.d.querySelectorAll('#fMelhorRes p b')].map(b=>b.textContent).filter(t=>/ a /.test(t));clica(p,'#fMarcaMelhor');
  const ps=cicloDe(p,'2025-03-15').periodos.map(x=>brT(x.ini)+' a '+brT(x.fim));
  return {ok:prop.length>=1&&prop.length===ps.length&&prop.every(t=>ps.includes(t)),obs:`proposta: ${prop.join(' + ')} · marcado: ${ps.join(' + ')}`}});

caso('Férias — desempenho','Dicas de todos os meses e a melhor combinação, com divisão permitida, em menos de 100 ms',()=>{const p=abre();comPlano(p);concorda(p);
  const t0=Date.now();for(const ym of ['2026-11','2026-12','2027-01','2027-02','2027-03'])V(p).dicas(ym,14);V(p).melhor();const ms=Date.now()-t0;
  return {ok:ms<100,obs:`${ms} ms`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — fases 9 e 10: avisos e lançar na tabela (PLANO-FERIAS.md) ----------
const aprova=(p,k)=>clica(p,`[data-ciclo="${k||'2025-03-15'}"] [data-pid] [data-pa="aprovar"]`);
const diaP=(p,d)=>(p.w.cartinhasTeste.estado().months[d.slice(0,7)]||{days:[]}).days.find(x=>x.d===d)||null;
const linhaPer=p=>{const e=p.d.querySelector('[data-ciclo="2025-03-15"] [data-pid]');return e?e.textContent.replace(/\s+/g,' '):''};
function lancaDezJan(p){comPlano(p);marca(p,'2026-12-14','2027-01-12');aprova(p);clica(p,'[data-pa="lancar"]')}

caso('Férias — avisos','Abono: o cartão do período aquisitivo em aquisição diz até quando registrar a intenção, sem cravar o canal',()=>{const p=abre();comPlano(p);
  const t=p.d.querySelector('[data-ciclo="2026-03-15"]').textContent;
  return {ok:/canal indicado pela Gestão de Pessoas \(informado como e-Benefício; confira\) até 27\/02\/2027/.test(t),obs:(t.match(/Abono:[^.]*\.[^.]*\./)||['sem aviso'])[0]}});

caso('Férias — avisos','Prazo correndo: a menos de 90 dias do fim do concessivo, com saldo sem data, avisa da dobra',()=>{const p=abre('2027-01-20');comPlano(p);
  const t=p.d.querySelector('[data-ciclo="2025-03-15"]').textContent;
  return {ok:/faltam 30 dias sem data, e o prazo termina em 14\/03\/2027/.test(t)&&/paga em dobro/.test(t),obs:(t.match(/Prazo correndo:[^.]*\./)||['sem aviso'])[0]}});

caso('Férias — avisos','Cada período diz o seu prazo: programar com 40 dias, e o aviso de férias com 30 depois de aprovado',()=>{const p=abre();comPlano(p);
  marca(p,'2027-01-04','2027-02-02');const a=linhaPer(p);aprova(p);const b=linhaPer(p);
  return {ok:/programar até 25\/11\/2026/.test(a)&&/aviso de férias até 05\/12\/2026/.test(b),obs:`planejado: ${(a.match(/programar até [\d/]+/)||['—'])[0]} · aprovado: ${(b.match(/aviso de férias até [\d/]+/)||['—'])[0]}`}});

caso('Férias — lançar','Aprovar não muda o banco de horas',()=>{const p=abre();p.importa(L(3,11,'08:00 12:00 13:00 18:00'));const s0=p.saldo();
  comPlano(p);marca(p,'2027-01-04','2027-02-02');aprova(p);V(p).fecha();
  return {ok:p.saldo()===s0&&cicloDe(p,'2025-03-15').periodos[0].estado==='aprovado',obs:`saldo antes ${s0} · depois de aprovar ${p.saldo()}`}});

caso('Férias — lançar','Pré-visualizar não grava nem cria mês; lançar põe só os dias úteis como férias, sem tipoManual',()=>{const p=abre();
  comPlano(p);marca(p,'2027-01-04','2027-02-02');aprova(p);clica(p,'[data-pa="lancar"]');
  const painel=!!p.d.getElementById('fLancaPainel'),semMes=!p.w.cartinhasTeste.estado().months['2027-01']&&!p.w.cartinhasTeste.estado().months['2027-02'];
  const linhas=p.d.querySelectorAll('#fLancaPainel tbody tr').length;clica(p,'#fLancaOk');
  const ds=['2027-01','2027-02'].flatMap(ym=>(p.w.cartinhasTeste.estado().months[ym]||{days:[]}).days).filter(x=>x.lancFerias);
  const per=cicloDe(p,'2025-03-15').periodos[0];
  const ok=painel&&semMes&&linhas===22&&ds.length===22&&ds.every(x=>x.tipo==='ferias'&&!x.tipoManual)&&diaP(p,'2027-01-09').tipo==='folga'&&diaP(p,'2027-01-01').tipo==='feriado'&&per.lancado&&per.lancados.length===22;
  return {ok,obs:`painel: ${painel} · janeiro e fevereiro só criados ao lançar: ${semMes} · dias na pré-visualização: ${linhas} · lançados: ${ds.length}, sem tipoManual: ${ds.every(x=>!x.tipoManual)} · 09/01: ${diaP(p,'2027-01-09').tipo} · 01/01, fora do período: ${diaP(p,'2027-01-01').tipo}`}});

caso('Férias — lançar','Dia com batidas fica fora por padrão; incluído, o saldo muda exatamente pelo valor mostrado',()=>{const p=abre('2027-01-06');
  p.importa(L(4,1,'08:00 12:00 13:00 18:00','08:00','Inter Jornada;',2027));const s0=p.saldo();
  comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-02-02',estado:'aprovado'});clica(p,'[data-pa="lancar"]');
  const cx=p.d.querySelector('#fLancaPainel [data-lpula="0"]'),fora=!cx.checked,txt0=p.T('fLancaPainel');
  cx.checked=true;cx.dispatchEvent(new p.w.Event('change',{bubbles:true}));const txt1=p.T('fLancaPainel');
  clica(p,'#fLancaOk');V(p).fecha();const s1=p.saldo();
  const ok=fora&&/tem batidas/.test(txt0)&&/Janeiro de 2027: fica igual \(\+1h00\)/.test(txt0)&&/vai de \+1h00 para 0h00/.test(txt1)&&/1h00/.test(s0)&&/Saldo zerado/.test(s1)&&diaP(p,'2027-01-04').tipo==='ferias';
  return {ok,obs:`04/01 fora por padrão: ${fora} · antes de incluir: ${(txt0.match(/Janeiro de 2027: [^.·]*/)||[''])[0]} · incluído: ${(txt1.match(/Janeiro de 2027: [^.·]*/)||[''])[0]} · saldo ${s0} → ${s1}`}});

caso('Férias — lançar','Reimportar depois de lançar: o relatório prevalece, as batidas ficam, e o conflito aparece na área',()=>{const p=abre('2027-01-06');
  comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-02-02',estado:'aprovado'});clica(p,'[data-pa="lancar"]');clica(p,'#fLancaOk');
  const antes=diaP(p,'2027-01-05').tipo;p.importa(L(5,1,'08:00 12:00 13:00 17:00','08:00','Inter Jornada;',2027));V(p).render();
  const x=diaP(p,'2027-01-05'),t=linhaPer(p);
  return {ok:antes==='ferias'&&x.tipo==='util'&&x.marcas==='08:00 12:00 13:00 17:00'&&/O relatório trouxe 05\/01\/2027 como dia trabalhado/.test(t),
    obs:`05/01 lançado: ${antes} → depois do relatório: ${x.tipo} (${x.marcas}) · aviso na área: ${/O relatório trouxe/.test(t)}`}});

caso('Férias — lançar','A importação descarta a marca de lançamento do dia: o lançamento depende disso, e este caso quebra se mudar',()=>{const p=abre('2027-01-06');
  comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-02-02',estado:'aprovado'});clica(p,'[data-pa="lancar"]');clica(p,'#fLancaOk');
  const tinha=!!diaP(p,'2027-01-05').lancFerias;p.importa(L(5,1,'08:00 12:00 13:00 17:00','08:00','Inter Jornada;',2027));
  return {ok:tinha&&!('lancFerias' in diaP(p,'2027-01-05')),obs:`marca antes da importação: ${tinha} · depois: ${'lancFerias' in diaP(p,'2027-01-05')?'CONTINUA':'descartada'}`}});

caso('Férias — lançar','Desfazer: os dias intactos voltam; o editado depois não volta calado, e a edição fica',()=>{const p=abre();lancaDezJan(p);clica(p,'#fLancaOk');
  diaP(p,'2026-12-15').obs='mudei depois';clica(p,'[data-pa="desfazlanc"]');
  const painel=/15\/12\/2026/.test(p.T('fDesfazPainel')),intacto=diaP(p,'2026-12-14'),editado=diaP(p,'2026-12-15');
  const parcial=intacto.tipo==='util'&&!intacto.lancFerias&&editado.tipo==='ferias'&&!!editado.lancFerias;
  clica(p,'#fDesfazManter');const fim=diaP(p,'2026-12-15'),per=cicloDe(p,'2025-03-15').periodos[0];
  return {ok:painel&&parcial&&fim.tipo==='ferias'&&!fim.lancFerias&&fim.obs==='mudei depois'&&!per.lancado,
    obs:`painel com 15/12: ${painel} · 14/12 voltou a ${intacto.tipo}, 15/12 esperou: ${editado.tipo} · depois de "manter": ${fim.tipo}, edição "${fim.obs}", período lançado: ${per.lancado}`}});

caso('Férias — lançar','"Voltar o tipo" devolve o dia útil e mantém a edição feita depois',()=>{const p=abre();lancaDezJan(p);clica(p,'#fLancaOk');
  diaP(p,'2026-12-15').obs='mudei depois';clica(p,'[data-pa="desfazlanc"]');clica(p,'#fDesfazVoltar');const x=diaP(p,'2026-12-15');
  return {ok:x.tipo==='util'&&x.obs==='mudei depois'&&!x.lancFerias,obs:`15/12: ${x.tipo}, "${x.obs}"`}});

caso('Férias — lançar','Período lançado não volta a planejado nem é apagado sem desfazer o lançamento antes',()=>{const p=abre();lancaDezJan(p);clica(p,'#fLancaOk');
  const temVoltar=!!p.d.querySelector('[data-pa="desaprovar"]'),temDesfazer=!!p.d.querySelector('[data-pa="desfazlanc"]');
  return {ok:!temVoltar&&temDesfazer&&cicloDe(p,'2025-03-15').periodos[0].estado==='aprovado',obs:`botão "voltar a planejado": ${temVoltar?'APARECE':'escondido'} · "desfazer o lançamento": ${temDesfazer}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — plano mestre: prazo, lembretes, opções e e-mail (PLANO-MESTRE-CARTINHAS.md) ----------
const KFL='cartinhas.v4.ferias.lembretes';
const campoCiclo=(p,k,attr,nome,v)=>{const e=p.d.querySelector(`[data-ciclo="${k}"] [${attr}="${nome}"]`);if(!e)throw new Error(`não achei ${attr}=${nome} no período aquisitivo ${k}`);e.value=v;e.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
const faixa=p=>p.T('fFaixa')+' '+p.T('fFaixaDet');
const radioEm=(p,k,v)=>{const r=p.d.querySelector(`#fEmail input[data-fe="${k}"][value="${v}"]`);if(!r)throw new Error('não achei a opção '+k+'='+v);r.checked=true;r.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
const selEm=(p,k,v)=>{const s=p.d.querySelector(`#fEmail [data-fe="${k}"]`);if(!s)throw new Error('não achei '+k);s.value=v;s.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
const corpo=p=>{const t=p.d.getElementById('fEmCorpo');return t?t.value:''};
/* admissão em 01/01: o concessivo em curso em 2026 vai de 01/01 a 31/12/2026, como no exemplo do plano */
const comJan=(p)=>comPlano(p,'2021-01-01');

caso('Férias — prazo','Exemplo do plano: 30 dias pendentes, concessivo até 31/12 — último início 02/12, prazo 23/10',()=>{const p=abre('2026-09-01');comJan(p);const t=faixa(p);
  return {ok:/Pelo cenário estimado, você tem 52 dias para marcar suas férias/.test(t)&&/até 23\/10\/2026/.test(t)&&/02\/12\/2026/.test(t),obs:t.slice(0,240)}});

caso('Férias — prazo','Se 02/12 for vedado, o prazo sai do início válido anterior (26/11, quinta, que agora pode) e vira 17/10',()=>{const p=abre('2026-09-01');comJan(p);
  p.d.getElementById('fLocData').value='2026-12-02';p.d.getElementById('fLocNome').value='feriado de teste';clica(p,'#fLocAdd');const t=faixa(p);
  return {ok:/26\/11\/2026/.test(t)&&/até 17\/10\/2026/.test(t)&&/46 dias/.test(t),obs:t.slice(0,240)}});

caso('Férias — prazo','A faixa muda o texto com 1 dia, no dia do prazo e depois dele, e nunca mostra número negativo',()=>{
  const t=d=>{const p=abre(d);comJan(p);return {f:faixa(p),c:p.T('ferias')}};
  const a=t('2026-10-22'),b=t('2026-10-23'),c=t('2026-10-24');
  const ok=/você tem 1 dia para marcar/.test(a.f)&&/Hoje é o último dia para solicitar a programação no prazo ordinário/.test(b.f)
    &&/O prazo ordinário passou. Ainda há férias a regularizar/.test(c.f)&&/Prazo para solicitar passou/.test(c.c)&&![a.f,b.f,c.f].some(x=>/-\d+ dias|−\d+ dias/.test(x));
  return {ok,obs:[a.f,b.f,c.f].map(x=>x.slice(16,90)).join(' | ')}});

caso('Férias — prazo','Concessivo encerrado com saldo registrado: a faixa e o card falam de regularização',()=>{const p=abre('2027-01-10');comJan(p);
  const f=p.w.cartinhasTeste.fer.estado();f.ciclos['2025-01-01']={direito:30,direitoInformado:true,abono:0,abonoInformado:true,periodos:[]};V(p).render();
  return {ok:/Seu período concessivo terminou com férias pendentes/.test(faixa(p))&&/Férias pendentes de regularização/.test(p.T('ferias')),obs:faixa(p).slice(0,120)}});

caso('Férias — prazo','Rascunho planejado não encerra o aviso; aprovado, a faixa diz que as férias estão programadas',()=>{const p=abre('2026-09-01');comJan(p);
  marca(p,'2026-12-02','2026-12-31');const a=faixa(p);clica(p,'[data-ciclo="2025-01-01"] [data-pid] [data-pa="aprovar"]');const b=faixa(p);
  return {ok:/você tem 52 dias/.test(a)&&/Suas férias deste período aquisitivo estão programadas/.test(b),obs:`planejado: ${a.slice(16,80)} · aprovado: ${b.slice(16,80)}`}});

caso('Férias — prazo','A faixa continua no topo da área ao trocar de mês e ao abrir as opções',()=>{const p=abre('2026-09-01');comJan(p);
  clica(p,'#fMesProx');p.d.querySelector('[data-opc]').open=true;const f=p.d.getElementById('fFaixa');
  const css=[...p.d.querySelectorAll('style')].map(s=>s.textContent).join('');
  return {ok:!!f&&p.d.getElementById('ferias').querySelector('.ffaixa')===f&&/\.ffaixa\{position:sticky;top:0/.test(css),obs:`faixa presente: ${!!f} · fixa no topo ao rolar: ${/\.ffaixa\{position:sticky/.test(css)}`}});

caso('Férias — lembretes','Antes da janela final, um lembrete por mês: aparece na primeira abertura e não repete ao reabrir',()=>{
  const a=abre('2026-09-01');comJan(a);const viu=/Lembrete/.test(a.T('ferias'));
  const b=abre('2026-09-15');b.w.localStorage.setItem(KFL,a.w.localStorage.getItem(KFL));comJan(b);const repetiu=/Lembrete/.test(b.T('ferias'));
  const c=abre('2026-10-01');c.w.localStorage.setItem(KFL,a.w.localStorage.getItem(KFL));comJan(c);const outubro=/Lembrete/.test(c.T('ferias'));
  return {ok:viu&&!repetiu&&outubro,obs:`setembro, primeira vez: ${viu} · setembro de novo: ${repetiu} · outubro: ${outubro}`}});

caso('Férias — lembretes','Na janela final, marcos de 5 em 5 dias; quem ficou sem abrir vê só o de agora, com a contagem de agora',()=>{
  const a=abre('2026-09-01');comJan(a);const reg=a.w.localStorage.getItem(KFL);
  const b=abre('2026-10-11');b.w.localStorage.setItem(KFL,reg);comJan(b);const t=b.T('ferias'),cards=(t.match(/Lembrete/g)||[]).length;
  const c=abre('2026-10-12');c.w.localStorage.setItem(KFL,b.w.localStorage.getItem(KFL));comJan(c);const mesmo=/Lembrete/.test(c.T('ferias'));
  const d=abre('2026-10-13');d.w.localStorage.setItem(KFL,c.w.localStorage.getItem(KFL));comJan(d);const dez=/Faltam 10 dias para o prazo/.test(d.T('ferias'));
  return {ok:cards===1&&/Faltam 12 dias para o prazo/.test(t)&&!mesmo&&dez,obs:`11/10: ${cards} lembrete, ${(t.match(/Faltam \d+ dias para o prazo/)||['—'])[0]} · 12/10 (mesmo marco): ${mesmo?'REPETIU':'não repetiu'} · 13/10 (marco de 10): ${dez}`}});

caso('Férias — prazo','Programação automática conhecida: escolha em 20/05, automática em 21/05; em 10/05, 10 dias e o card com a data',()=>{const p=abre('2026-05-10');comJan(p);
  campoCiclo(p,'2025-01-01','data-fd','dataEscolha','2026-05-20');campoCiclo(p,'2025-01-01','data-fd','fonteDatas','e-mail do gestor');campoCiclo(p,'2025-01-01','data-fd','dataAutomatica','2026-05-21');
  const f=faixa(p),t=p.T('ferias');
  return {ok:/^Período aquisitivo 2025\/2026\s*Você tem 10 dias para marcar suas férias/.test(f)&&/antes da programação automática prevista no Populis, em 21\/05\/2026 \(e-mail do gestor\)/.test(t),obs:f.slice(0,110)+' · '+((t.match(/Você tem 10 dias para marcar suas férias antes[^.]*\./)||['sem card'])[0])}});

caso('Férias — prazo','Programação automática desconhecida: a faixa mostra a fonte e a incerteza, sem anunciar data automática',()=>{const p=abre('2026-09-01');comJan(p);const t=p.T('ferias');
  return {ok:/ainda a confirmar no MANPES/.test(t)&&/Se o Populis tiver um prazo para escolher ou uma programação automática prevista, informe/.test(t)&&!/Programação automática chegando/.test(t),obs:(faixa(p).match(/Prazo recomendado[^]*?MANPES\./)||['—'])[0]}});

caso('Férias — opções','Opções explicadas na tela, com o exemplo do abono seguindo o direito do período aquisitivo, sem mudar o banco de horas',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 18:00'));const s0=p.saldo();comPlano(p);
  const t30=p.d.querySelector('[data-ciclo="2025-03-15"] [data-opc]').textContent;
  p.importa(faltasSRP(6));const s1=p.saldo();V(p).abre();campoCiclo(p,'2025-03-15','data-fo','adiantamento.escolha','sim');campoCiclo(p,'2025-03-15','data-fo','adiantamento.parcelas','3');
  const t24=p.d.querySelector('[data-ciclo="2025-03-15"] [data-opc]').textContent;V(p).fecha();
  const ok=/descansar 20 dias e receber pelos outros 10/.test(t30)&&/descansar 16 dias e receber pelos outros 8/.test(t24)&&/A regra relatada permite até cinco parcelas/.test(t24)&&/Constituição/.test(t24)&&p.saldo()===s1
    &&(cicloDe(p,'2025-03-15').opcoes||{}).adiantamento.parcelas===3;
  return {ok,obs:`30 dias: ${/descansar 20 dias/.test(t30)} · 24 dias: ${/descansar 16 dias e receber pelos outros 8/.test(t24)} · banco de horas igual: ${p.saldo()===s1}`}});

caso('Férias — opções','13º nas férias vale para um período só em cada ano do 13º',()=>{const p=abre();comPlano(p,'2020-07-01');
  poePeriodo(p,'2025-07-01',{ini:'2027-01-04',fim:'2027-01-17',estado:'planejado'});poePeriodo(p,'2026-07-01',{ini:'2027-08-02',fim:'2027-08-15',estado:'planejado'});
  const idA=cicloDe(p,'2025-07-01').periodos[0].id,idB=cicloDe(p,'2026-07-01').periodos[0].id;
  campoCiclo(p,'2025-07-01','data-fo','decimo.escolha','ferias');campoCiclo(p,'2025-07-01','data-fo','decimo.periodo',idA);
  campoCiclo(p,'2026-07-01','data-fo','decimo.escolha','ferias');campoCiclo(p,'2026-07-01','data-fo','decimo.periodo',idB);
  const a=cicloDe(p,'2025-07-01').opcoes.decimo,b=(cicloDe(p,'2026-07-01').opcoes||{}).decimo||{};
  return {ok:a.ano===2027&&a.periodo===idA&&!b.periodo&&/Só dá para pedir em um período por ano do 13º/.test(p.T('ferias')),obs:`período aquisitivo 2025/2026: 13º em ${a.ano} · período aquisitivo 2026/2027: ${b.periodo?'ACEITOU outro período':'recusado'}`}});

caso('Férias — opções','Apagar o período ligado ao 13º pede revisão da escolha, sem mudar nada sozinho',()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-02-02');
  const id=cicloDe(p,'2025-03-15').periodos[0].id;campoCiclo(p,'2025-03-15','data-fo','decimo.escolha','ferias');campoCiclo(p,'2025-03-15','data-fo','decimo.periodo',id);
  clica(p,'[data-ciclo="2025-03-15"] [data-pid] [data-pa="apagar"]');const d=cicloDe(p,'2025-03-15').opcoes.decimo;
  return {ok:/O período ligado ao 13º nas férias foi apagado: revise/.test(p.T('ferias'))&&d.escolha==='ferias',obs:`aviso: ${/foi apagado: revise/.test(p.T('ferias'))} · escolha mantida até a pessoa revisar: ${d.escolha}`}});

caso('Férias — e-mail','"Preparar e-mail para o chefe" monta o rascunho com os blocos, os dias, o abono e o período do 13º',()=>{const p=abre();comPlano(p);
  campoCiclo(p,'2025-03-15','data-fc','abono','10');concorda(p);marca(p,'2027-01-04','2027-01-17');marca(p,'2027-02-17','2027-02-22');
  const antes=JSON.stringify(cicloDe(p,'2025-03-15').periodos.map(x=>x.estado));
  clica(p,'#fAba-pedido');const titulo=/Como você quer marcar suas férias\?/.test(p.T('fEmail'));
  const idF=cicloDe(p,'2025-03-15').periodos.find(x=>x.ini==='2027-02-17').id;
  radioEm(p,'decimo','sim');selEm(p,'decimoPer',idF);radioEm(p,'adiant','sim');selEm(p,'parcelas','3');clica(p,'[data-fx="gerar"]');const c=corpo(p);
  const ok=titulo&&/04\/01\/2027 a 17\/01\/2027 \(14 dias corridos\)/.test(c)&&/17\/02\/2027 a 22\/02\/2027 \(6 dias corridos\)/.test(c)&&/No total, 20 dias corridos/.test(c)
    &&/conversão de 10 dias em abono pecuniário/.test(c)&&/13º salário junto das férias de 17\/02\/2027 a 22\/02\/2027/.test(c)&&/devolução em 3 parcelas/.test(c)
    &&JSON.stringify(cicloDe(p,'2025-03-15').periodos.map(x=>x.estado))===antes;
  return {ok,obs:c.replace(/\n+/g,' ⏎ ').slice(0,330)}});

caso('Férias — e-mail','"Não solicitar antecipações" desliga o 13º e o adiantamento, limpa as parcelas e preserva o abono',()=>{const p=abre();comPlano(p);
  campoCiclo(p,'2025-03-15','data-fc','abono','10');marca(p,'2027-01-04','2027-01-23');clica(p,'#fAba-pedido');
  radioEm(p,'decimo','sim');radioEm(p,'adiant','sim');selEm(p,'parcelas','4');clica(p,'[data-fx="nao-antecipa-email"]');clica(p,'[data-fx="gerar"]');const c=corpo(p);
  const ok=/não solicito a antecipação da primeira parcela do 13º nas férias nem o adiantamento de férias/.test(c)&&/conversão de 10 dias em abono/.test(c)&&!/parcelas/.test(c)
    &&/- 04\/01\/2027 a 23\/01\/2027 \(20 dias corridos\)/.test(c)&&/1\. PERÍODO DE FÉRIAS/.test(c);
  return {ok,obs:c.replace(/\n+/g,' ⏎ ').slice(0,300)}});

caso('Férias — e-mail','O que está "a decidir" não vira pedido: vira pedido de orientação, ou some do texto',()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-02-02');
  clica(p,'#fAba-pedido');clica(p,'[data-fx="gerar"]');const a=corpo(p);
  const ch=p.d.querySelector('#fEmail [data-fe="orientar"]');ch.checked=false;ch.dispatchEvent(new p.w.Event('change',{bubbles:true}));clica(p,'[data-fx="gerar"]');const b=corpo(p);
  const ok=/orientação sobre a venda de dias \(abono\), a antecipação do 13º nas férias e o adiantamento de férias antes de decidir/.test(a)&&!/orientação sobre/.test(b)&&!/solicito a antecipação|solicitar o adiantamento|conversão de/.test(a+b);
  return {ok,obs:`com orientação: ${(a.match(/Gostaria também[^.]*\./)||['—'])[0]} · sem: ${/orientação sobre/.test(b)?'AINDA PEDE':'só as datas'}`}});

caso('Férias — e-mail','Sem período escolhido, o rascunho pede orientação, com texto e assunto próprios',()=>{const p=abre();comPlano(p);clica(p,'#fAba-pedido');clica(p,'[data-fx="gerar"]');
  const c=corpo(p),a=p.d.getElementById('fEmAssunto').value;
  return {ok:a==='Orientação para programação de férias'&&/Gostaria de orientação para programar minhas férias do período aquisitivo 2025\/2026: há 30 dias a programar/.test(c)&&/conferência do meu saldo/.test(c),obs:a+' · '+c.replace(/\n+/g,' ⏎ ').slice(0,200)}});

casoA('Férias — e-mail','"Copiar e-mail" copia assunto e texto, do jeito que a pessoa editou',async()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-02-02');
  let copiado='';Object.defineProperty(p.w.navigator,'clipboard',{value:{writeText:async t=>{copiado=t}},configurable:true});
  clica(p,'#fAba-pedido');clica(p,'[data-fx="gerar"]');const t=p.d.getElementById('fEmCorpo');t.value=t.value.replace('[Nome]','Fulano');t.dispatchEvent(new p.w.Event('input',{bubbles:true}));
  clica(p,'[data-fx="copiar"]');await espera(20);
  return {ok:/^Assunto: Solicitação de programação de férias\n\nOlá,/.test(copiado)&&/Fulano$/.test(copiado)&&/Copiado/.test(p.T('fEmCopiado')),obs:copiado.replace(/\n+/g,' ⏎ ').slice(0,160)}});

casoA('Férias — arquivo','Datas do Populis e opções vão para o arquivo e voltam; opção fora do formato recusa o arquivo',async()=>{const A=abre();const h=fakeArq('');
  await A.w.cartinhasTeste.conecta(h,true);comPlano(A);campoCiclo(A,'2025-03-15','data-fd','dataEscolha','2026-12-20');campoCiclo(A,'2025-03-15','data-fo','adiantamento.escolha','sim');
  await A.w.cartinhasTeste.gravaArq();const B=abre();await B.w.cartinhasTeste.conecta(h,true);const y=B.w.cartinhasTeste.fer.estado().ciclos['2025-03-15'];
  const o=JSON.parse(h.conteudo);o.ferias.ciclos['2025-03-15'].opcoes.adiantamento.parcelas=9;const C=abre();const h2=fakeArq(JSON.stringify(o));await C.w.cartinhasTeste.conecta(h2,true);
  return {ok:y.dataEscolha==='2026-12-20'&&y.opcoes.adiantamento.escolha==='sim'&&h2.gravacoes===0&&/fora do formato/.test(C.T('nuvem')),
    obs:`voltou: prazo ${y.dataEscolha}, adiantamento ${y.opcoes.adiantamento.escolha} · 9 parcelas: ${h2.gravacoes?'GRAVOU':'recusado'} (${C.T('nuvem').replace(/^.*\((.*)\).*$/,'$1')})`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — auditoria de 04/12/2026: rascunho desatualizado e virada do dia ----------
/* relógio da janela: a página pergunta "que dia é hoje?" com new Date(); aqui ele passa a responder o dia pedido */
const relogio=(p,dia)=>{const D0=p.w.__D0||(p.w.__D0=p.w.Date),fixo=new D0(dia+'T09:00:00').getTime();
  p.w.Date=class extends D0{constructor(...a){if(a.length)super(...a);else super(fixo)}static now(){return fixo}}};
const volta=(p,dia)=>{relogio(p,dia);p.w.dispatchEvent(new p.w.Event('focus'))};   /* a pessoa volta para a janela num dia novo */
const okLembrete=p=>{const b=p.d.querySelector('[data-fx="lembrete-ok"]');if(b)b.click();return !!b};
const btnCopiar=p=>p.d.querySelector('[data-fx="copiar"]');

casoA('Férias — e-mail','Mudou a escolha depois de gerar: a tela avisa, a cópia fica bloqueada e "Gerar de novo" atualiza o texto',async()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-01-23');
  let copiado='';Object.defineProperty(p.w.navigator,'clipboard',{value:{writeText:async t=>{copiado=t}},configurable:true});
  clica(p,'#fAba-pedido');radioEm(p,'adiant','sim');selEm(p,'parcelas','4');clica(p,'[data-fx="gerar"]');
  const fresco=!p.d.getElementById('fEmVelho')&&!btnCopiar(p).disabled&&/devolução em 4 parcelas/.test(corpo(p));
  clica(p,'[data-fx="nao-antecipa-email"]');const aviso=p.T('fEmVelho'),bloq=btnCopiar(p).disabled;
  btnCopiar(p).disabled=false;clica(p,'[data-fx="copiar"]');await espera(20);const recusou=copiado===''&&/gere de novo antes de copiar/.test(p.T('fEmCopiado'));
  clica(p,'[data-fx="gerar"]');const novo=corpo(p);clica(p,'[data-fx="copiar"]');await espera(20);
  const ok=fresco&&/ainda segue as escolhas antigas/.test(aviso)&&bloq&&recusou&&!/adiantamento de férias, com devolução/.test(novo)&&/nem o adiantamento de férias/.test(novo)
    &&!p.d.getElementById('fEmVelho')&&/nem o adiantamento/.test(copiado);
  return {ok,obs:`logo após gerar: sem aviso ${fresco} · depois de mudar: aviso ${!!aviso}, cópia bloqueada ${bloq}, clique forçado recusado ${recusou} · gerado de novo e copiado: ${/nem o adiantamento/.test(copiado)}`}});

caso('Férias — e-mail','Texto editado e escolha mudada: a edição fica até a pessoa decidir; "Manter o meu texto" libera a cópia, "Gerar de novo" substitui',()=>{const p=abre();comPlano(p);marca(p,'2027-01-04','2027-01-23');
  clica(p,'#fAba-pedido');radioEm(p,'adiant','sim');clica(p,'[data-fx="gerar"]');
  const t=p.d.getElementById('fEmCorpo');t.value=t.value.replace('[Nome]','Fulano');t.dispatchEvent(new p.w.Event('input',{bubbles:true}));
  const editadoSemMudar=!p.d.getElementById('fEmVelho')&&!btnCopiar(p).disabled;
  radioEm(p,'adiant','nao');const aviso=p.T('fEmVelho'),manteve=/Fulano/.test(corpo(p)),bloq=btnCopiar(p).disabled,rot=(p.d.querySelector('[data-fx="gerar"]')||{}).textContent||'';
  clica(p,'[data-fx="manter"]');const liberou=!btnCopiar(p).disabled&&!p.d.getElementById('fEmVelho')&&/Fulano/.test(corpo(p));
  radioEm(p,'decimo','nao');const deNovo=!!p.d.getElementById('fEmVelho');clica(p,'[data-fx="gerar"]');const subst=!/Fulano/.test(corpo(p))&&/\[Nome\]/.test(corpo(p))&&!btnCopiar(p).disabled;
  const ok=editadoSemMudar&&/com a sua edição/.test(aviso)&&manteve&&bloq&&/substitui a sua edição/.test(rot)&&liberou&&deNovo&&subst;
  return {ok,obs:`só editar: ${editadoSemMudar?'sem aviso':'AVISOU'} · editar e mudar: edição mantida ${manteve}, cópia bloqueada ${bloq}, botão "${rot}" · manter: ${liberou} · nova mudança avisa: ${deNovo} · gerar de novo substitui: ${subst}`}});

caso('Férias — lembretes','Aba aberta na virada do mês: a faixa conta de novo e o lembrete do mês novo aparece, sem recarregar',()=>{const p=abre('2026-08-31');comJan(p);
  const a=faixa(p);okLembrete(p);volta(p,'2026-09-01');const b=faixa(p),t=p.T('ferias');
  const ok=/você tem 53 dias/.test(a)&&/você tem 52 dias/.test(b)&&/Lembrete/.test(t)&&p.w.cartinhasTeste.hoje()==='2026-09-01';
  return {ok,obs:`31/08: ${(a.match(/você tem \d+ dias/)||['—'])[0]} · voltou em 01/09: ${(b.match(/você tem \d+ dias/)||['—'])[0]}, lembrete de setembro: ${/Lembrete/.test(t)}`}});

caso('Férias — lembretes','Aba aberta dia após dia: entra na janela de 30 dias, avisa de 5 em 5, no dia do prazo, e não repete o mesmo marco',()=>{const p=abre('2026-09-22');comJan(p);okLembrete(p);
  const L=[];const dia=d=>{volta(p,d);const t=p.T('ferias');L.push([d,(t.match(/Faltam \d+ dias?/)||t.match(/Hoje é o último dia para solicitar a programação, em/)||['—'])[0],/Lembrete/.test(t)]);okLembrete(p)};
  ['2026-09-23','2026-09-24','2026-09-28','2026-10-02','2026-10-03','2026-10-23'].forEach(dia);
  const r=Object.fromEntries(L.map(([d,,v])=>[d,v]));
  const q=abre('2026-10-23');q.w.localStorage.setItem(KFL,p.w.localStorage.getItem(KFL));comJan(q);const reabriu=/Lembrete/.test(q.T('ferias'));
  const ok=r['2026-09-23']&&!r['2026-09-24']&&r['2026-09-28']&&!r['2026-10-02']&&r['2026-10-03']&&r['2026-10-23']&&!reabriu
    &&/Faltam 30 dias/.test(L[0][1])&&/Faltam 25 dias/.test(L[2][1])&&/Faltam 20 dias/.test(L[4][1])&&/Hoje é o último dia para solicitar a programação, em/.test(L[5][1]);
  return {ok,obs:L.map(([d,x,v])=>`${d.slice(8)}/${d.slice(5,7)}: ${v?x:'—'}`).join(' · ')+` · reabrir em 23/10: ${reabriu?'REPETIU':'não repetiu'}`}});

// ---------- PROGRAMAÇÃO DE FÉRIAS — comunicado de 04/12/2026 (COMUNICADO-AO-CLAUDE-FERIAS.md) ----------
/* abre outra página com o mesmo conteúdo de arquivo (meses + plano de férias), como quem reabre ou restaura */
const reabre=(p,hoje)=>{const q=abre(hoje),e=p.w.cartinhasTeste.estado();
  const ok=q.w.cartinhasTeste.aplicaArq(JSON.parse(JSON.stringify({app:'Cartinhas',versao:2,cur:e.cur,months:e.months,ferias:V(p).estado()||undefined})));return {q,ok}};
caso('Férias — validação','Dia de início pela CLT com o repouso real: quinta passa; quinta antes de feriado não; repouso na segunda veda sábado e domingo; começar no feriado ou no repouso depende da regra interna',()=>{const p=abre();comPlano(p);
  const I=(d,cfg)=>V(p).inicioCtx(d,V(p).contexto({...SEGSEX,leituraInicio:'clt',...cfg}));const seg={dsr:1,diasTrabalhados:[2,3,4,5,6]};
  const r={qui:I('2027-03-04'),quiFeriado:I('2027-12-23'),sabSeg:I('2027-03-06',seg),domSeg:I('2027-03-07',seg),quiSeg:I('2027-03-04',seg),
    feriadoLigada:I('2027-04-21'),feriadoDesligada:I('2027-04-21',{inicioNoProprioDia:false}),dsrLigada:I('2027-03-07'),dsrDesligada:I('2027-03-07',{inicioNoProprioDia:false}),
    quiEstrita:V(p).inicioCtx('2027-03-04',V(p).contexto({...SEGSEX,leituraInicio:'estrita'}))};
  const esp={qui:true,quiFeriado:'R1a',sabSeg:'R1a',domSeg:'R1a',quiSeg:true,feriadoLigada:'R1c',feriadoDesligada:true,dsrLigada:'R1c',dsrDesligada:true,quiEstrita:'R1b'};
  const ok=Object.keys(esp).every(k=>esp[k]===true?r[k].ok:!r[k].ok&&r[k].regra===esp[k]);
  return {ok,obs:Object.keys(esp).map(k=>`${k}: ${r[k].ok?'passa':r[k].regra}`).join(' · ')}});

caso('Férias — validação','Venda de dias confirmada limita a 2 períodos: o teto recusa o 3º (regra interna), a conta que não fecha é outro motivo, sem venda 3 cabem, e a intenção só avisa',()=>{
  const a=abre();comPlano(a);concorda(a);marca(a,'2026-12-07','2026-12-20');marca(a,'2027-01-11','2027-01-18');const a3=V(a).valida('2027-02-08','2027-02-15');
  const b=abre();comPlano(b);concorda(b);poeAbono(b,'2025-03-15',4);marca(b,'2026-12-07','2026-12-20');
  const b6=V(b).valida('2027-01-11','2027-01-16'),b12=V(b).valida('2027-01-11','2027-01-22'),cartao=/até 2 períodos/.test(b.d.querySelector('[data-ciclo="2025-03-15"]').textContent);
  const c=abre();comPlano(c);concorda(c);poeAbono(c,'2025-03-15',4);
  poePeriodo(c,'2025-03-15',{ini:'2026-12-07',fim:'2026-12-20',estado:'planejado'});poePeriodo(c,'2025-03-15',{ini:'2027-01-11',fim:'2027-01-16',estado:'planejado'});const c3=V(c).valida('2027-02-08','2027-02-13');
  const d=abre();comPlano(d);concorda(d);campoCiclo(d,'2025-03-15','data-fo','abono.estado','pretendo');marca(d,'2026-12-07','2026-12-20');const d2=V(d).valida('2027-01-11','2027-01-18');
  const ok=a3.ok&&b6.recusa&&b6.recusa.regra==='R2c'&&/já são 2 períodos/.test(b6.recusa.msg)&&b12.ok&&cartao&&c3.recusa&&c3.recusa.regra==='R2f'&&c3.recusa.natureza==='interna'&&/Com venda de dias, o máximo é 2/.test(c3.recusa.msg)
    &&d2.ok&&d2.avisos.some(x=>/Se a venda se confirmar/.test(x.msg));
  return {ok,obs:`sem venda, 3º: ${a3.ok?'passa':a3.recusa.regra} · com venda, 14+6: ${b6.recusa?b6.recusa.regra+' ('+b6.recusa.msg.slice(-45)+')':'PASSOU'} · 14+12: ${b12.ok?'passa':b12.recusa.regra} · teto no 3º: ${c3.recusa?c3.recusa.regra+' '+c3.recusa.natureza:'PASSOU'} · só intenção: ${d2.ok?'passa com aviso '+d2.avisos.some(x=>/Se a venda/.test(x.msg)):d2.recusa.regra}`}});

caso('Férias — prazo','Três períodos confirmados e 6 dias pendentes: a faixa mostra o risco de o saldo não caber, em vez de contar prazo',()=>{const p=abre();comPlano(p);concorda(p);
  for(const [ini,fim] of [['2026-12-07','2026-12-20'],['2027-01-11','2027-01-15'],['2027-02-08','2027-02-12']])poePeriodo(p,'2025-03-15',{ini,fim,estado:'aprovado'});
  const f=faixa(p),t=p.T('ferias');
  return {ok:/Risco de vencer com saldo/.test(t)&&!/você tem \d+ dias? para marcar/i.test(f),obs:f.slice(0,200)}});

caso('Férias — prazo','30 dias pendentes em 10/12, concessivo até 31/12 e prazo de escolha em 20/12: o risco aparece mesmo com a escolha aberta',()=>{const p=abre('2026-12-10');comJan(p);
  campoCiclo(p,'2025-01-01','data-fd','dataEscolha','2026-12-20');const t=p.T('ferias'),f=faixa(p);
  return {ok:/Risco de vencer com saldo/.test(t)&&!/você tem \d+ dias? para marcar/i.test(f),obs:f.slice(0,200)}});

caso('Férias — prazo','Aprovado de 02 a 31/12 e admissão corrigida para o período aquisitivo terminar em 14/12: o período fica, com aviso, e os 17 dias de fora não contam; igual depois de restaurar',()=>{const p=abre('2026-09-01');comJan(p);
  marca(p,'2026-12-02','2026-12-31');aprova(p,'2025-01-01');const antes=faixa(p);
  clica(p,'#fAdmMuda');p.d.getElementById('fAdm').value='2020-12-15';clica(p,'#fAdmOk');const conf=p.T('ferias');clica(p,'#fRbOk');
  const f=V(p).estado(),k=Object.keys(f.ciclos).find(x=>(f.ciclos[x].periodos||[]).some(y=>y.ini==='2026-12-02'));
  const card=k?p.d.querySelector(`[data-ciclo="${k}"]`).textContent:'',depois=faixa(p);
  const {q,ok:aceitou}=reabre(p,'2026-09-01');V(q).abre();
  const card2=k?(q.d.querySelector(`[data-ciclo="${k}"]`)||{textContent:''}).textContent:'',depois2=faixa(q);
  const ok=/programadas/.test(antes)&&/17 dias fora do período concessivo proposto/.test(conf)&&k==='2024-12-15'&&/17 dias fora deste período concessivo/.test(card)&&!/programadas/.test(depois)
    &&aceitou!==false&&/17 dias fora deste período concessivo/.test(card2)&&!/programadas/.test(depois2);
  return {ok,obs:`antes: ${antes.slice(16,70)} · conferência: ${/17 dias fora/.test(conf)} · período aquisitivo: ${k} · cartão avisa: ${/17 dias fora/.test(card)} · faixa depois: ${depois.slice(16,80)} · restaurado: ${/17 dias fora/.test(card2)}, ${depois2.slice(16,60)}`}});

caso('Férias — histórico','Relatório novo muda um período já confirmado (05–16/10 vira 05–19/10): a divergência aparece, nada duplica, o registrado vale até decidir, e a troca confere os outros períodos',()=>{
  const rel19=()=>relFeriasOut()+'\n'+[dia(17,10)+' Folga;',dia(18,10)+' Folga;',dia(19,10)+' Férias;'].join('\n');
  const p=abre();p.importa(relFeriasOut());comPlano(p);p.importa(rel19());V(p).render();
  const fila=V(p).fila(),t=p.T('ferias'),y0=JSON.stringify(cicloDe(p,'2025-03-15').periodos.map(x=>[x.ini,x.fim,x.estado]));
  clica(p,'[data-fila="0"] [data-ff="vale-relatorio"]');const y=cicloDe(p,'2025-03-15').periodos;
  const q=abre();q.importa(relFeriasOut());comPlano(q);poePeriodo(q,'2024-03-15',{ini:'2026-10-19',fim:'2026-10-19',estado:'usufruido'});q.importa(rel19());V(q).render();
  clica(q,'[data-fila="0"] [data-ff="vale-relatorio"]');const yq=cicloDe(q,'2025-03-15').periodos[0],recusou=/bate em outro período/.test(q.T('ferias'));
  const ok=fila.length===1&&fila[0].fim==='2026-10-19'&&/O relatório mudou um período já confirmado/.test(t)&&y0==='[["2026-10-05","2026-10-16","usufruido"]]'
    &&y.length===1&&y[0].fim==='2026-10-19'&&V(p).fila().length===0&&recusou&&yq.fim==='2026-10-16';
  return {ok,obs:`fila: ${fila.map(h=>h.ini+' a '+h.fim).join(', ')} · aviso: ${/O relatório mudou/.test(t)} · antes de decidir: ${y0} · depois: ${y.map(x=>x.ini+' a '+x.fim).join(', ')} · com outro período em 19/10: ${recusou?'recusado':'TROCOU'}, ficou até ${yq.fim}`}});

caso('Férias — lançar','A prévia ficou velha (04/01 ganhou batidas noutra janela): lançar mostra a prévia nova, mantém as escolhas dos outros dias e espera nova confirmação',()=>{const p=abre();comPlano(p);
  const ds=[];for(let i=1;i<=31;i++){const d='2027-01-'+String(i).padStart(2,'0'),w=new Date(d+'T12:00').getDay();ds.push({d,tipo:w===0||w===6?'folga':'util',marcas:'',srpMarcas:''})}
  p.w.cartinhasTeste.estado().months['2027-01']={days:ds,meta:null};
  poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:'aprovado'});clica(p,'[data-pa="lancar"]');
  const cb=p.d.querySelector('[data-lpula="1"]');cb.checked=false;cb.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  diaP(p,'2027-01-04').marcas='08:00 12:00';clica(p,'#fLancaOk');
  const segurou=!!p.d.getElementById('fLancaPainel')&&/mudou desde a prévia/.test(p.T('ferias'))&&diaP(p,'2027-01-06').tipo==='util'&&!cicloDe(p,'2025-03-15').periodos[0].lancado;
  const novo=/tem batidas/.test(p.T('fLancaPainel')),manteve=!p.d.querySelector('[data-lpula="1"]').checked;
  clica(p,'#fLancaOk');const lanc=['04','05','06','07','08','11','12','13','14','15'].map(n=>diaP(p,'2027-01-'+n).tipo);
  const q=abre();comPlano(q);poePeriodo(q,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:'aprovado'});clica(q,'[data-pa="lancar"]');
  cicloDe(q,'2025-03-15').periodos[0].estado='planejado';clica(q,'#fLancaOk');const parou=/não está mais aprovado/.test(q.T('ferias'))&&!q.w.cartinhasTeste.estado().months['2027-01'];
  const ok=segurou&&novo&&manteve&&lanc.join()==='util,util,ferias,ferias,ferias,ferias,ferias,ferias,ferias,ferias'&&parou;
  return {ok,obs:`primeiro clique segurou: ${segurou} · prévia nova com batidas: ${novo} · escolha de 05/01 mantida: ${manteve} · depois de confirmar: ${lanc.join(' ')} · período desaprovado antes de lançar: ${parou?'nada lançado':'LANÇOU'}`}});

caso('Férias — opções','13º nas férias, um período por ano em qualquer período aquisitivo: outro período aquisitivo no mesmo ano é recusado; outro ano passa; apagar ou mudar de ano libera',()=>{
  const prep=()=>{const p=abre();comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:'planejado'});
    const ida=cicloDe(p,'2025-03-15').periodos[0].id;campoCiclo(p,'2025-03-15','data-fo','decimo.escolha','ferias');campoCiclo(p,'2025-03-15','data-fo','decimo.periodo',ida);return p};
  const tenta=(p,ini,fim)=>{poePeriodo(p,'2026-03-15',{ini,fim,estado:'planejado'});const id=cicloDe(p,'2026-03-15').periodos.slice(-1)[0].id;
    campoCiclo(p,'2026-03-15','data-fo','decimo.escolha','ferias');campoCiclo(p,'2026-03-15','data-fo','decimo.periodo',id);return (cicloDe(p,'2026-03-15').opcoes||{}).decimo||{}};
  const a=prep(),ra=tenta(a,'2027-08-02','2027-08-15'),avisou=/já escolheu receber o 13º de 2027/.test(a.T('ferias')),manteveA=cicloDe(a,'2025-03-15').opcoes.decimo.periodo===cicloDe(a,'2025-03-15').periodos[0].id;
  const b=prep(),rb=tenta(b,'2028-01-10','2028-01-23');
  const c=prep();cicloDe(c,'2025-03-15').periodos.splice(0,1);V(c).render();const rc=tenta(c,'2027-08-02','2027-08-15');
  const d=prep();Object.assign(cicloDe(d,'2025-03-15').periodos[0],{ini:'2026-12-14',fim:'2026-12-27'});V(d).render();const rd=tenta(d,'2027-08-02','2027-08-15');
  const ok=!ra.periodo&&avisou&&manteveA&&!!rb.periodo&&!!rc.periodo&&!!rd.periodo;
  return {ok,obs:`mesmo ano: ${ra.periodo?'ACEITOU':'recusado'}, aviso ${avisou}, o primeiro fica ${manteveA} · 2028: ${rb.periodo?'aceito':'RECUSADO'} · primeiro apagado: ${rc.periodo?'aceito':'RECUSADO'} · primeiro mudou para 2026: ${rd.periodo?'aceito':'RECUSADO'}`}});

caso('Férias — e-mail','O e-mail usa a mesma conferência do 13º: outro período aquisitivo no mesmo ano é recusado e o pedido anterior fica; sem período escolhido, pede orientação e não grava',()=>{
  const p=abre();comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:'planejado'});const ida=cicloDe(p,'2025-03-15').periodos[0].id;
  campoCiclo(p,'2025-03-15','data-fo','decimo.escolha','ferias');campoCiclo(p,'2025-03-15','data-fo','decimo.periodo',ida);
  poePeriodo(p,'2026-03-15',{ini:'2027-08-02','fim':'2027-08-15',estado:'planejado'});const idb=cicloDe(p,'2026-03-15').periodos[0].id;
  const s=p.d.getElementById('fFoco');if(s){s.value='2026-03-15';s.dispatchEvent(new p.w.Event('change',{bubbles:true}))}
  clica(p,'#fAba-pedido');const doB=/16\/08\/2027|02\/08\/2027/.test(p.T('fEmail'));
  radioEm(p,'decimo','sim');selEm(p,'decimoPer',idb);clica(p,'[data-fx="gerar"]');
  const recusou=/já escolheu receber o 13º de 2027/.test(p.T('fEmErro'))&&!p.d.getElementById('fEmCorpo')&&!((cicloDe(p,'2026-03-15').opcoes||{}).decimo||{}).periodo&&cicloDe(p,'2025-03-15').opcoes.decimo.periodo===ida;
  const q=abre();comPlano(q);marca(q,'2027-01-04','2027-02-02');clica(q,'#fAba-pedido');radioEm(q,'decimo','sim');clica(q,'[data-fx="gerar"]');
  const cq=corpo(q),dq=((cicloDe(q,'2025-03-15').opcoes||{}).decimo||{}).escolha,est=cicloDe(q,'2025-03-15').periodos[0].estado;
  const ok=doB&&recusou&&/Gostaria de orientação para receber a primeira parcela do 13º salário junto das férias: ainda não escolhi em qual período/.test(cq)&&dq!=='ferias'&&est==='planejado';
  return {ok,obs:`e-mail do período aquisitivo 2026/2027: ${doB} · mesmo ano: ${recusou?'recusado, o anterior fica':'NÃO RECUSOU'} · sem período: ${(cq.match(/Gostaria de orientação para receber[^.]*\./)||['—'])[0]} · gravou 13º nas férias: ${dq==='ferias'} · período continua ${est}`}});

caso('Férias — lembretes','No mesmo dia, informar a data de escolha gera o lembrete do prazo novo; o "Ok, vi" de um não cala o outro, nem repete o mesmo',()=>{const p=abre('2026-10-11');comJan(p);
  const a=/Lembrete/.test(p.T('ferias'));okLembrete(p);campoCiclo(p,'2025-01-01','data-fd','dataEscolha','2026-10-20');const t=p.T('ferias');okLembrete(p);V(p).render();const rep=/Lembrete/.test(p.T('ferias'));
  return {ok:a&&/Faltam 9 dias para o prazo de solicitar a programação, em 20\/10\/2026/.test(t)&&!rep,obs:`estimado: ${a} · prazo informado: ${(t.match(/Faltam \d+ dias[^.]*/)||['—'])[0]} · depois do "Ok, vi": ${rep?'REPETIU':'não repete'}`}});

caso('Férias — validação','Período de outro período aquisitivo nas mesmas datas bloqueia a marcação (R10), esteja planejado, aprovado ou usufruído',()=>{
  const r=['planejado','aprovado','usufruido'].map(e=>{const p=abre();comPlano(p);concorda(p);poePeriodo(p,'2026-03-15',{ini:'2027-01-04',fim:'2027-01-17',estado:e});const v=V(p).valida('2027-01-11','2027-01-24');return [e,v.recusa?v.recusa.regra:'passou']});
  return {ok:r.every(x=>x[1]==='R10'),obs:r.map(x=>x.join(': ')).join(' · ')}});

caso('Férias — dicas','Melhor combinação: dois blocos que dividem o mesmo fim de semana contam sábado e domingo uma vez só',()=>{const p=abre();comPlano(p);
  const r=V(p).melhor({...SEGSEX,intervaloMinDias:0,minMaior:5},{resto:10,concorda:true,durs:[],todos:[{ini:'2026-11-26',fim:'2027-01-17'},{ini:'2027-02-01',fim:'2027-03-14'}]});
  const ps=(r.periodos||[]).map(x=>x.ini+' a '+x.fim).sort();
  return {ok:ps.join()==='2027-01-18 a 2027-01-22,2027-01-25 a 2027-01-29'&&r.descanso===16,obs:`${ps.join(' + ')} · descanso ${r.descanso} (soma ingênua daria 18)`}});

// ---------- complemento do comunicado de 04/12/2026: ponto facultativo, 13º de bloco desmarcado, prévia fora do prazo ----------
const relFac=()=>[dia(2,11)+' 08:00 Feriado;',dia(3,11)+' 08:00 12:00 13:00 17:00 08:00;',dia(18,11)+' 08:00 Ponto facultativo;'].join('\n');
const selTipo=(p,dd)=>{const s=p.linha(dd).querySelector('[data-f="tipo"]');return s.options[s.selectedIndex].textContent};

caso('Ponto facultativo','Ponto facultativo do SRP ao lado de um feriado: os dois sem carga e sem débito, cada um com a sua categoria, que continua depois de salvar e reabrir',()=>{const p=abre();p.importa(relFac());
  const fer=diaP(p,'2026-11-02'),fac=diaP(p,'2026-11-18'),t=[selTipo(p,'02'),selTipo(p,'18')],deb=[p.cel('02').deb,p.cel('18').deb];
  const salvo=p.est().months['2026-11'].days.find(x=>x.d==='2026-11-18'),{q,ok:aceitou}=reabre(p);const fq=diaP(q,'2026-11-18'),tq=aceitou!==false?selTipo(q,'18'):'—';
  const ok=fer.tipo==='feriado'&&!fer.fac&&fac.tipo==='feriado'&&fac.fac===true&&t.join()==='Feriado,Ponto facultativo'&&!deb[0]&&!deb[1]&&salvo.fac===true&&aceitou!==false&&fq&&fq.fac===true&&tq==='Ponto facultativo'&&q.saldo()===p.saldo();
  return {ok,obs:`02/11: ${t[0]} · 18/11: ${t[1]} · débito: "${deb[0]}" e "${deb[1]}" · gravado com a categoria: ${salvo.fac===true} · reaberto: ${tq}, saldo igual: ${q.saldo()===p.saldo()}`}});

caso('Ponto facultativo','Reimportar atualiza o que veio do SRP e respeita o tipo trocado à mão; arquivo antigo só é reclassificado quando guarda o relatório',()=>{const p=abre();p.importa(relFac());
  p.edita('18','tipo','feriado');const aMao=diaP(p,'2026-11-18');const m1=aMao.tipo==='feriado'&&!aMao.fac&&aMao.tipoManual;p.importa(relFac());const dep=diaP(p,'2026-11-18'),ficou=dep.tipo==='feriado'&&!dep.fac;
  p.edita('03','tipo','facultativo');p.importa(relFac());const man=diaP(p,'2026-11-03'),manFac=man.tipo==='feriado'&&man.fac===true&&selTipo(p,'03')==='Ponto facultativo';
  /* arquivo antigo: o dia veio como feriado, sem a categoria; com o relatório guardado, a releitura identifica */
  const a=abre();a.importa(relFac());const ma=a.w.cartinhasTeste.estado().months['2026-11'];delete diaP(a,'2026-11-18').fac;ma.meta.pv=3;a.w.cartinhasTeste.relerMeses();const relido=diaP(a,'2026-11-18').fac===true&&!diaP(a,'2026-11-02').fac;
  /* sem relatório guardado não há evidência: fica como está */
  const b=abre();b.importa(relFac());const mb=b.w.cartinhasTeste.estado().months['2026-11'];delete diaP(b,'2026-11-18').fac;delete mb.meta.raw;mb.meta.pv=3;b.w.cartinhasTeste.relerMeses();const semEv=!diaP(b,'2026-11-18').fac&&diaP(b,'2026-11-18').tipo==='feriado';
  return {ok:m1&&ficou&&manFac&&relido&&semEv,obs:`trocado à mão para Feriado e reimportado: ${ficou?'continua Feriado':'VOLTOU'} · marcado à mão como facultativo e reimportado: ${manFac?'continua':'PERDEU'} · arquivo antigo com relatório: ${relido?'reclassificado':'NÃO'} · sem relatório: ${semEv?'fica como estava':'MUDOU'}`}});

caso('Ponto facultativo','Na aba de férias: o facultativo do relatório não vira feriado para a regra de início, não parte um período já confirmado e não é tocado pelo lançamento',()=>{
  const rel=[16,17].map(d=>dia(d,11)+' Férias;').concat(dia(18,11)+' 08:00 Ponto facultativo;',[19,20].map(d=>dia(d,11)+' Férias;')).join('\n');
  const p=abre();p.importa(rel);comPlano(p);const f0=cicloDe(p,'2025-03-15').periodos.map(h=>h.ini+' a '+h.fim).join();
  const m=p.w.cartinhasTeste.estado().months['2026-11'];delete diaP(p,'2026-11-18').fac;m.meta.pv=3;p.w.cartinhasTeste.relerMeses();V(p).render();
  const per=cicloDe(p,'2025-03-15').periodos.map(x=>x.ini+' a '+x.fim).join(),fila=V(p).fila().length,c=V(p).contexto();
  const q=abre();q.importa(relFac());comPlano(q);const ini=V(q).inicio('2026-11-16'),ehFer=V(q).contexto().cal.feriadoDaLotacao('2026-11-18'),real=V(q).contexto().cal.feriadoDaLotacao('2026-11-02');
  poePeriodo(q,'2025-03-15',{ini:'2026-11-26',fim:'2026-12-09',estado:'aprovado'});q.w.cartinhasTeste.estado().months['2026-11'].days.find(x=>x.d==='2026-11-27').fac=true;q.w.cartinhasTeste.estado().months['2026-11'].days.find(x=>x.d==='2026-11-27').tipo='feriado';
  clica(q,'[data-pa="lancar"]');const naPrevia=/27\/11\/2026/.test(q.T('fLancaPainel'));clica(q,'#fLancaOk');const d27=diaP(q,'2026-11-27'),d26=diaP(q,'2026-11-26');
  const ok=f0==='2026-11-16 a 2026-11-20'&&per==='2026-11-16 a 2026-11-20'&&fila===0&&ini.ok&&!ehFer&&real&&!naPrevia&&d27.tipo==='feriado'&&d27.fac===true&&!d27.lancFerias&&d26.tipo==='ferias';
  return {ok,obs:`histórico: ${f0} · depois da reclassificação: ${per}, fila ${fila} · início 2 dias antes do facultativo: ${ini.ok?'passa':ini.regra} · facultativo é feriado para férias: ${ehFer} (o feriado real: ${real}) · lançamento: 27/11 ${naPrevia?'ENTROU NA PRÉVIA':'fora da prévia'}, continua ${d27.tipo}${d27.fac?' facultativo':''}; 26/11 virou ${d26.tipo}`}});

caso('Férias — e-mail','13º de um bloco desmarcado: o texto pede orientação e nada novo é gravado; a preferência válida que já existia fica',()=>{
  const des=p=>{const cb=p.d.querySelector('#fEmail [data-fe="sel"]');cb.checked=false;cb.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
  const a=abre();comPlano(a);marca(a,'2027-01-04','2027-02-02');const ida=cicloDe(a,'2025-03-15').periodos[0].id;
  clica(a,'#fAba-pedido');radioEm(a,'decimo','sim');selEm(a,'decimoPer',ida);des(a);clica(a,'[data-fx="gerar"]');
  const ca=corpo(a),da=(cicloDe(a,'2025-03-15').opcoes||{}).decimo||{};
  const b=abre();comPlano(b);marca(b,'2027-01-04','2027-02-02');const idb=cicloDe(b,'2025-03-15').periodos[0].id;
  campoCiclo(b,'2025-03-15','data-fo','decimo.escolha','ferias');campoCiclo(b,'2025-03-15','data-fo','decimo.periodo',idb);
  clica(b,'#fAba-pedido');des(b);clica(b,'[data-fx="gerar"]');const cb2=corpo(b),db=cicloDe(b,'2025-03-15').opcoes.decimo;
  const ok=/Gostaria de orientação para receber a primeira parcela do 13º/.test(ca)&&!da.periodo&&da.escolha!=='ferias'
    &&/Gostaria de orientação para receber a primeira parcela do 13º/.test(cb2)&&db.escolha==='ferias'&&db.periodo===idb;
  return {ok,obs:`sem preferência anterior: texto pede orientação ${/orientação para receber/.test(ca)}, gravou vínculo: ${!!da.periodo||da.escolha==='ferias'} · com preferência anterior: ${db.escolha==='ferias'&&db.periodo===idb?'preservada':'ALTERADA'}`}});

caso('Férias — lançar','Aprovado de 12 a 16/03 num período aquisitivo que acaba em 14/03: a prévia mostra os 2 dias fora do prazo desmarcados, e eles só vão se a pessoa marcar; igual depois de restaurar',()=>{
  const prep=()=>{const p=abre();comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-03-12',fim:'2027-03-16',estado:'aprovado'});return p};
  const p=prep(),lista=/2 dias fora deste período concessivo/.test(p.d.querySelector('[data-ciclo="2025-03-15"]').textContent);clica(p,'[data-pa="lancar"]');
  const aviso=/2 dias úteis fora do período concessivo/.test(p.T('fLancaFora')),cbs=[...p.d.querySelectorAll('#fLancaPainel [data-lpula]')].map(c=>c.checked).join(),linhas=(p.T('fLancaPainel').match(/fora do período concessivo/g)||[]).length;
  clica(p,'#fLancaOk');const r=['12','15','16'].map(n=>diaP(p,'2027-03-'+n).tipo).join();
  const q=prep();clica(q,'[data-pa="lancar"]');const c15=q.d.querySelector('#fLancaPainel [data-lpula="1"]');c15.checked=true;c15.dispatchEvent(new q.w.Event('change',{bubbles:true}));clica(q,'#fLancaOk');
  const rq=['12','15','16'].map(n=>diaP(q,'2027-03-'+n).tipo).join();
  const {q:z,ok:aceitou}=reabre(prep());V(z).abre();clica(z,'[data-pa="lancar"]');const cz=[...z.d.querySelectorAll('#fLancaPainel [data-lpula]')].map(c=>c.checked).join();
  const ok=lista&&aviso&&cbs==='true,false,false'&&linhas>=3&&r==='ferias,util,util'&&rq==='ferias,ferias,util'&&aceitou!==false&&cz==='true,false,false';
  return {ok,obs:`lista avisa: ${lista} · prévia avisa: ${aviso} · marcados: ${cbs} · sem mexer: ${r} · marcando 15/03 de propósito: ${rq} · depois de restaurar: ${cz}`}});

caso('Férias — lançar','Depois de corrigir a admissão (ciclo passa a acabar em 14/12), a prévia de 02 a 31/12 traz desmarcados os dias de 15 a 31/12, e as batidas ficam como estão',()=>{const p=abre('2026-09-01');comJan(p);
  marca(p,'2026-12-02','2026-12-31');aprova(p,'2025-01-01');clica(p,'#fAdmMuda');p.d.getElementById('fAdm').value='2020-12-15';clica(p,'#fAdmOk');clica(p,'#fRbOk');
  clica(p,'[data-pa="lancar"]');const L=[...p.d.querySelectorAll('#fLancaPainel tbody tr')].map(tr=>[tr.textContent.slice(0,10),tr.querySelector('[data-lpula]').checked,/fora do período concessivo/.test(tr.textContent)]);
  const dentro=L.filter(x=>x[0].slice(0,5)<='14/12'),fora=L.filter(x=>x[0].slice(0,5)>'14/12');clica(p,'#fLancaOk');
  const ok=dentro.length>0&&dentro.every(x=>x[1]&&!x[2])&&fora.length>0&&fora.every(x=>!x[1]&&x[2])&&diaP(p,'2026-12-14').tipo==='ferias'&&diaP(p,'2026-12-15').tipo==='util'&&!diaP(p,'2026-12-15').lancFerias;
  return {ok,obs:`dentro do prazo: ${dentro.length} dias marcados · fora: ${fora.length} dias desmarcados, com aviso · depois de lançar: 14/12 ${diaP(p,'2026-12-14').tipo}, 15/12 ${diaP(p,'2026-12-15').tipo}`}});

// ---------- REAUDITORIA DE 04/12/2026 (AUDITORIA-CARTINHAS-2026-12-04-ENTREGA.md) ----------
const cartao=(p,k)=>[...p.d.querySelectorAll(`[data-ciclo="${k}"]`)].map(x=>x.textContent).join(' ').replace(/\s+/g,' ');
caso('Férias — histórico','Arquivo com o mesmo período usufruído duas vezes (05 a 19/10): é aceito sem apagar nada, os 15 dias contam uma vez, a faixa não dá o período aquisitivo por coberto e o período aquisitivo pede revisão; apagar o repetido resolve',()=>{const p=abre();comPlano(p);const K='2025-03-15';
  for(let i=0;i<2;i++)poePeriodo(p,K,{ini:'2026-10-05',fim:'2026-10-19',estado:'usufruido'});
  const {q,ok:aceitou}=reabre(p);V(q).abre();
  const t=cartao(q,K),fx=q.T('fFaixa'),tudo=q.T('ferias');
  const a={n:cicloDe(q,K).periodos.length,usu:/Usufruído\s*15(?!\d)/.test(t),aviso:/Períodos sobrepostos:/.test(t)&&/têm 15 dias em comum/.test(t)&&/Nada foi apagado/.test(t),
    prov:/Saldo provisório/.test(t)&&/se sobrepõem/.test(t),coberto:/estão programadas/.test(fx),card:/Períodos sobrepostos no histórico/.test(tudo)&&/cruzam no período aquisitivo 2025\/2026/.test(tudo)};
  clica(q,`[data-ciclo="${K}"] [data-pa="apagar"]`);clica(q,`[data-ciclo="${K}"] [data-pa="apagar"]`);
  const t2=cartao(q,K),b={n:cicloDe(q,K).periodos.length,usu:/Usufruído\s*15(?!\d)/.test(t2),aviso:/Períodos sobrepostos/.test(q.T('ferias')),prov:/se sobrepõem/.test(t2)};
  const ok=aceitou===true&&a.n===2&&a.usu&&a.aviso&&a.prov&&!a.coberto&&a.card&&b.n===1&&b.usu&&!b.aviso&&!b.prov;
  return {ok,obs:`arquivo aceito: ${aceitou===true} · registros guardados: ${a.n} · usufruído 15 (não 30): ${a.usu} · aviso no período aquisitivo: ${a.aviso} · saldo provisório: ${a.prov} · faixa diz "programadas": ${a.coberto} · cartão no topo: ${a.card} · depois de apagar o repetido: ${b.n} registro, usufruído 15: ${b.usu}, aviso: ${b.aviso}`}});

caso('Férias — histórico','Os mesmos dias usufruídos em dois períodos aquisitivos (05 a 19/10): os dois períodos aquisitivos aparecem pedindo a decisão, dizem com qual período aquisitivo coincidem e ficam com o saldo provisório; apagar um resolve',()=>{const p=abre();comPlano(p);const A='2025-03-15',B='2024-03-15';
  poePeriodo(p,A,{ini:'2026-10-05',fim:'2026-10-19',estado:'usufruido'});poePeriodo(p,B,{ini:'2026-10-05',fim:'2026-10-19',estado:'usufruido'});
  const {q,ok:aceitou}=reabre(p);V(q).abre();const ta=cartao(q,A),tb=cartao(q,B);
  const a={entre:q.d.querySelectorAll('[data-sobre="entre"]').length,nomeA:/registrado no período aquisitivo 2024\/2025/.test(ta),nomeB:/registrado no período aquisitivo 2025\/2026/.test(tb),
    doisCiclos:/contando nos dois períodos aquisitivos/.test(ta)&&/de qual período aquisitivo esses dias são/.test(ta),prov:/se sobrepõem/.test(ta)&&/se sobrepõem/.test(tb),coberto:/estão programadas/.test(q.T('fFaixa'))};
  clica(q,`[data-ciclo="${B}"] [data-pa="apagar"]`);clica(q,`[data-ciclo="${B}"] [data-pa="apagar"]`);
  const b={a:cicloDe(q,A).periodos.length,b:cicloDe(q,B).periodos.length,aviso:/Períodos sobrepostos/.test(q.T('ferias'))};
  const ok=aceitou===true&&a.entre===2&&a.nomeA&&a.nomeB&&a.doisCiclos&&a.prov&&!a.coberto&&b.a===1&&b.b===0&&!b.aviso;
  return {ok,obs:`avisos (um em cada período aquisitivo): ${a.entre} · cada um nomeia o outro período aquisitivo: ${a.nomeA&&a.nomeB} · pede a decisão: ${a.doisCiclos} · saldo provisório nos dois: ${a.prov} · depois de apagar o do período aquisitivo 2024/2025: ficou ${b.a} no 2025/2026, aviso: ${b.aviso}`}});

caso('Férias — histórico','Aprovado e usufruído nas mesmas datas, ou períodos que se cruzam em parte: cada dia conta uma vez no saldo e nos dias pendentes',()=>{
  const p=abre();comPlano(p);const K='2025-03-15';
  poePeriodo(p,K,{ini:'2026-10-05',fim:'2026-10-19',estado:'usufruido'});poePeriodo(p,K,{ini:'2026-10-05',fim:'2026-10-19',estado:'aprovado'});
  const {q}=reabre(p);V(q).abre();const t=cartao(q,K),fx=q.T('fFaixa');
  const mesmo=/Usufruído\s*15(?!\d)/.test(t)&&/Aprovado\s*0(?!\d)/.test(t)&&!/estão programadas/.test(fx);
  const r=abre();comPlano(r);poePeriodo(r,K,{ini:'2026-10-05',fim:'2026-10-19',estado:'usufruido'});poePeriodo(r,K,{ini:'2026-10-12',fim:'2026-10-25',estado:'usufruido'});
  const s=reabre(r).q;V(s).abre();const t2=cartao(s,K);
  const parte=/Usufruído\s*21(?!\d)/.test(t2)&&/têm 8 dias em comum/.test(t2);
  return {ok:mesmo&&parte,obs:`aprovado sobre usufruído: usufruído 15, aprovado 0, faixa não dá por coberto: ${mesmo} · 05–19/10 com 12–25/10: 21 dias distintos (não 29), 8 em comum: ${parte}`}});

caso('Férias — prazos','Datas do Populis fora de ordem (escolha em 05/12, automática em 30/11, hoje 25/11): os dois eventos aparecem separados, sem prometer 10 dias "antes da programação automática", e a contagem usa a mais próxima; em ordem, a frase volta e diz a origem',()=>{
  const p=abre('2026-11-25');comPlano(p);const K='2025-03-15',fd=(n,v)=>campoCiclo(p,K,'data-fd',n,v);
  fd('dataEscolha','2026-12-05');fd('dataAutomatica','2026-11-30');
  const t=p.T('ferias'),fx=p.T('fFaixa');
  const conflito=/Datas do Populis não fecham/.test(t)&&/05\/12\/2026 \(daqui a 10 dias\)/.test(t)&&/30\/11\/2026 \(daqui a 5 dias\)/.test(t)&&!!p.d.querySelector('[data-datas="conflito"]');
  const semPromessa=!/para marcar suas férias antes da programação automática/.test(t)&&!/Você tem 10 dias/.test(fx);
  const proxima=/faltam 5 dias para a mais próxima/.test(fx);
  fd('dataAutomatica','2026-11-20');const t2=p.T('ferias');
  const passada=/Datas do Populis não fecham/.test(t2)&&/20\/11\/2026 \(já passou\)/.test(t2)&&/Confira se o Populis programou/.test(t2)&&/Você tem 10 dias para marcar/.test(p.T('fFaixa'));
  fd('dataEscolha','2026-11-28');fd('dataAutomatica','2026-11-30');const t3=p.T('ferias');
  const emOrdem=!/não fecham/.test(t3)&&!p.d.querySelector('[data-datas="conflito"]')&&/Você tem 3 dias para marcar suas férias antes da programação automática que você informou para 30\/11\/2026, sem dizer a origem/.test(t3);
  fd('fonteDatas','e-mail do gestor');
  const comFonte=/antes da programação automática prevista no Populis, em 30\/11\/2026 \(e-mail do gestor\)/.test(p.T('ferias'));
  const ok=conflito&&semPromessa&&proxima&&passada&&emOrdem&&comFonte;
  return {ok,obs:`cartão com os dois eventos (10 e 5 dias): ${conflito} · sem a promessa de 10 dias: ${semPromessa} · faixa: ${fx} · automática já passada (20/11): ${passada} · em ordem (28/11 e 30/11), sem origem: ${emOrdem} · com origem: ${comFonte}`}});

caso('Ponto facultativo','A nota da tabela ensina a escolher o tipo Ponto facultativo, como o seletor, e não mais Feriado',()=>{const p=abre();const t=p.d.body.textContent.replace(/\s+/g,' ');
  const nova=/se não houve expediente, mude o Tipo do dia para Ponto facultativo/.test(t),velha=/mude o Tipo do dia para Feriado/.test(t);
  return {ok:nova&&!velha,obs:`nota manda escolher Ponto facultativo: ${nova} · ainda manda Feriado: ${velha}`}});

// ---------- ARQUIVO DE DADOS: dois botões e a pergunta antes de trocar (04/12/2026) ----------
/* página com as janelas do Windows simuladas: a de escolher ("Abrir") devolve `abrir`; a de salvar devolve `salvar` */
const abreSel=(abrir,salvar,hoje)=>abre(hoje,win=>{win.__abriu=0;win.showOpenFilePicker=async()=>{win.__abriu++;return [abrir]};
  win.showSaveFilePicker=async o=>{win.__salvou=o&&o.suggestedName;return salvar}});
const diaTela=(p,d)=>((p.w.cartinhasTeste.estado().months[d.slice(0,7)]||{days:[]}).days.find(x=>x.d===d)||{});
const diaNoArq=(h,d)=>{const o=leuDoArq(h);return ((o&&o.months&&o.months[d.slice(0,7)]&&o.months[d.slice(0,7)].days)||[]).find(x=>x.d===d)||{}};
const clicaArq=async(p,id)=>{const b=p.d.getElementById(id);if(!b)throw new Error('não achei '+id);b.click();await espera(30)};
const M9='09:00 12:00 13:00 18:00',M8='08:00 12:00 13:00 17:00';
/* começa com a tela sem dados: a edição pessoal abre com um exemplo de novembro */
const limpaTela=p=>{clica(p,'#btnClear');clica(p,'#btnClear')};

casoA('Dados','Sem arquivo, a tela oferece os dois caminhos: "Criar um arquivo novo" abre a janela de salvar com o nome sugerido e grava os dados da tela; "Usar o arquivo que já tenho" abre a de escolher',async()=>{
  const novo=fakeArq(''),p=abreSel(fakeArq(''),novo);await espera(30);p.importa(L(3,11,M9));
  const t=p.T('nuvem'),dois=/Seus dados estão só neste navegador/.test(t)&&!!p.d.getElementById('btnArqUsar')&&!!p.d.getElementById('btnArqNovo')&&!/Conectar|Guardar num arquivo/.test(t);
  await clicaArq(p,'btnArqNovo');await espera(30);const gravou=diaNoArq(novo,'2026-11-03').marcas===M9&&p.T('nuvem')==='';
  const q=abreSel(fakeArq(''),fakeArq(''));await espera(30);await clicaArq(q,'btnArqUsar');
  const ok=dois&&p.w.__salvou==='cartinhas-dados.json'&&gravou&&q.w.__abriu===1;
  return {ok,obs:`aviso com os dois botões: ${dois} · nome sugerido na janela de salvar: ${p.w.__salvou} · arquivo novo recebeu a tela: ${gravou} · "Usar o arquivo que já tenho" abriu a janela de escolher: ${q.w.__abriu===1}`}});

casoA('Dados','Arquivo escolhido com dados diferentes dos da tela: pergunta antes de trocar, mostra os dois lados e nada muda até a resposta; "Usar os do arquivo" troca e guarda os da tela, com volta',async()=>{
  const h=fakeArq(arqBase({salvoEm:'2026-11-25T18:29:00.000Z'})),p=abreSel(h,null);await espera(30);limpaTela(p);p.importa(L(3,11,M9));
  await clicaArq(p,'btnArqUsar');const t=p.T('nuvem');
  const perguntou=/tem dados diferentes dos que estão na tela/.test(t)&&/No arquivo: novembro de 2026 \(1 dia com batidas\), gravado em 25\/11\/2026/.test(t)&&/Na tela: novembro de 2026 \(1 dia com batidas\)/.test(t);
  await espera(700);const intacto=h.gravacoes===0&&diaTela(p,'2026-11-03').marcas===M9;
  await clicaArq(p,'btnArqDoArq');const trocou=diaTela(p,'2026-11-03').marcas===M8&&!!p.d.getElementById('btnMeu');
  await clicaArq(p,'btnMeu');await espera(700);const voltou=diaTela(p,'2026-11-03').marcas===M9&&diaNoArq(h,'2026-11-03').marcas===M9;
  const ok=perguntou&&intacto&&trocou&&voltou;
  return {ok,obs:`perguntou mostrando os dois lados: ${perguntou} · antes da resposta, arquivo e tela intactos: ${intacto} · "Usar os do arquivo": tela com 08:00, botão de volta: ${trocou} · "voltar para os da tela": tela e arquivo com 09:00: ${voltou}`}});

casoA('Dados','Na mesma pergunta, "Gravar os da tela no arquivo" grava e guarda o que havia no arquivo, com volta; "Cancelar" não liga o arquivo nem grava nada nele',async()=>{
  const h=fakeArq(arqBase()),p=abreSel(h,null);await espera(30);limpaTela(p);p.importa(L(3,11,M9));
  await clicaArq(p,'btnArqUsar');await clicaArq(p,'btnArqDaTela');await espera(30);
  const gravou=diaNoArq(h,'2026-11-03').marcas===M9&&!!p.d.getElementById('btnArqVolta')&&diaTela(p,'2026-11-03').marcas===M9;
  await clicaArq(p,'btnArqVolta');await espera(700);const voltou=diaTela(p,'2026-11-03').marcas===M8&&diaNoArq(h,'2026-11-03').marcas===M8;
  const g=fakeArq(arqBase()),q=abreSel(g,null);await espera(30);limpaTela(q);q.importa(L(3,11,M9));
  await clicaArq(q,'btnArqUsar');await clicaArq(q,'btnArqCancela');q.edita('04/11','obs','depois do cancelar');await espera(700);
  const cancelou=g.gravacoes===0&&diaTela(q,'2026-11-03').marcas===M9&&/Nada foi trocado/.test(q.T('nuvem'))&&!!q.d.getElementById('btnArqUsar');
  const ok=gravou&&voltou&&cancelou;
  return {ok,obs:`"Gravar os da tela": arquivo com 09:00 e botão de volta: ${gravou} · "voltar para os do arquivo": tela e arquivo com 08:00: ${voltou} · "Cancelar": nenhuma gravação no arquivo, tela intacta, os dois botões de volta: ${cancelou}`}});

casoA('Dados','Sem o que perder, não pergunta: tela sem batidas, ou com os mesmos dados do arquivo, passa a usar o arquivo direto',async()=>{
  const h=fakeArq(arqBase()),p=abreSel(h,null);await espera(30);limpaTela(p);await clicaArq(p,'btnArqUsar');
  const vazia=diaTela(p,'2026-11-03').marcas===M8&&p.T('nuvem')===''&&!p.d.getElementById('btnArqDoArq');
  const g=fakeArq(arqBase()),q=abreSel(g,null);await espera(30);limpaTela(q);q.importa(L(3,11,M8));await clicaArq(q,'btnArqUsar');
  const igual=q.T('nuvem')===''&&!q.d.getElementById('btnArqDoArq');
  return {ok:vazia&&igual,obs:`tela vazia: usou o arquivo sem perguntar: ${vazia} · tela igual ao arquivo: sem pergunta: ${igual}`}});

caso('Férias — e-mail','Datas do Populis que não batem (escolha 05/12, automática 30/11): o rascunho não chama nenhuma delas de prazo para solicitar e pede ao gestor que confirme as duas, cada uma com o seu nome',()=>{
  const p=abre('2026-11-25');comPlano(p);const fd=(n,v)=>campoCiclo(p,'2025-03-15','data-fd',n,v);
  fd('dataEscolha','2026-12-05');fd('dataAutomatica','2026-11-30');clica(p,'#fAba-pedido');clica(p,'[data-fx="gerar"]');const a=corpo(p);
  const semPrazo=!/prazo para solicitar a programação vai até/.test(a),pede=/o prazo informado para escolher as férias, em 05\/12\/2026, e a programação automática prevista, em 30\/11\/2026\. Poderia confirmar essas datas\?/.test(a);
  fd('dataAutomatica','2026-12-10');clica(p,'[data-fx="gerar"]');const b=corpo(p);
  const emOrdem=/pelo que me informaram o prazo para solicitar a programação vai até 05\/12\/2026/.test(b)&&!/Poderia confirmar essas datas/.test(b);
  return {ok:semPrazo&&pede&&emOrdem,obs:`sem "prazo para solicitar" com as datas em conflito: ${semPrazo} · pede a confirmação das duas: ${pede} · com as datas em ordem, o prazo informado volta: ${emOrdem}`}});

caso('Painel mensal','Selecionar um dia revela o saldo e leva à linha da tabela',()=>{const p=abre();
  p.importa(L(3,11,'08:00 12:00 13:00 15:00'));
  const b=p.d.querySelector('#bars button[data-d="2026-11-03"]');b.click();
  const detalhe=p.T('diaGraficoNome')==='03/11/2026'&&p.T('diaGraficoSaldo').includes('−2h00')&&b.getAttribute('aria-pressed')==='true';
  p.d.getElementById('btnDiaTabela').click();
  const tabela=p.d.activeElement===p.linha('03/11').querySelector('select');
  p.d.getElementById('btnImportar').click();
  const importar=p.d.activeElement===p.d.getElementById('importar');
  return {ok:detalhe&&tabela&&importar,obs:'detalhe '+detalhe+' · foco na tabela '+tabela+' · foco na importação '+importar}});

caso('Férias — interface','O prazo fica visível nas três visões e os controles aparecem na seção correspondente',()=>{const p=abre();comPlano(p);
  const visivel=id=>{const e=p.d.getElementById(id);return !!e&&!e.closest('[hidden]')};
  clica(p,'#fAba-planejar');const inicial=visivel('fMesCard')&&visivel('fFaixa')&&!visivel('fUsAbrir')&&!visivel('fCopia');
  clica(p,'#fAba-historico');const historico=visivel('fUsAbrir')&&visivel('fFaixa')&&!visivel('fMesCard')&&!visivel('fCopia');
  clica(p,'#fAba-config');const config=visivel('fCopia')&&visivel('fAbreCopia')&&visivel('fFaixa')&&!visivel('fUsAbrir')&&!visivel('fMesCard');
  const ciclo=p.d.getElementById('fFoco');ciclo.selectedIndex=1;ciclo.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  const selecao=p.d.querySelector('#fPainel-config [data-ciclo]:not([hidden])')?.dataset.ciclo===ciclo.value;
  return {ok:inicial&&historico&&config&&selecao,obs:`planejar ${inicial} · histórico ${historico} · configurações ${config} · período aquisitivo ${selecao}`}});

caso('Férias — interface','Preparar e-mail na linha leva ao Pedido à chefia, com só aquele período marcado no e-mail',()=>{const p=abre();comPlano(p);const k='2025-03-15';
  poePeriodo(p,k,{id:'pedido-a',ini:'2027-01-04',fim:'2027-01-17',estado:'planejado'});
  poePeriodo(p,k,{id:'pedido-b',ini:'2027-02-08',fim:'2027-02-23',estado:'planejado'});
  const ciclo=p.d.getElementById('fFoco');ciclo.value=k;ciclo.dispatchEvent(new p.w.Event('change',{bubbles:true}));clica(p,'#fAba-historico');
  clica(p,'[data-pid="pedido-b"] [data-fx="email-periodo"]');
  const marcado=[...p.d.querySelectorAll('#fEmail [data-fe="sel"]:checked')].map(x=>x.value).join(',');
  const naAba=!p.d.getElementById('fPainel-pedido').hidden&&p.d.getElementById('fAba-pedido').getAttribute('aria-pressed')==='true'&&!!p.d.getElementById('fEmail').closest('#fPainel-pedido');
  const semJanela=!p.d.getElementById('fDialogo').open;
  return {ok:naAba&&marcado==='pedido-b'&&semJanela,obs:`aba Pedido à chefia: ${naAba} · selecionado ${marcado} · sem janela: ${semJanela}`}});

caso('Férias — interface','Histórico manual mantém as datas no erro e volta ao histórico ao gravar',()=>{const p=abre();comPlano(p);
  clica(p,'#fAba-historico');clica(p,'#fUsAbrir');
  const campo=(id,v)=>{p.d.getElementById(id).value=v};
  campo('fUsIni','2026-04-06');clica(p,'#fUsAdd');
  const d=p.d.getElementById('fDialogo');
  const erro=d.open&&d.textContent.includes('Informe as duas datas')&&p.d.getElementById('fUsIni').value==='2026-04-06';
  campo('fUsFim','2026-04-15');clica(p,'#fUsAdd');
  const salvou=!d.open&&!p.d.getElementById('fPainel-historico').hidden&&p.T('fPainel-historico').includes('06/04/2026 a 15/04/2026');
  return {ok:erro&&salvou,obs:`preservou o formulário ${erro} · gravou no histórico ${salvou}`}});

// ---------- RELATÓRIO DE DEZEMBRO (04/12/2026): legenda do afastamento e cor do atestado ----------
/* como o PDF de dezembro sai: três dias de afastamento médico, o dia de hoje com uma batida e, no fim, a legenda */
const relDez=()=>[dia(1,12)+' 08:00 Afastamento: Abono Médico (até 15 dias); Total 08:00;',dia(2,12)+' 08:00 Afastamento: Abono Médico (até 15 dias); Total 08:00;',
  dia(3,12)+' 08:00 Afastamento: Abono Médico (até 15 dias); Total 08:00;',dia(4,12)+' 11:05 08:00 Falta 08:00; Inter Jornada 161:27; Marcação ímpar;00000000; ;',
  'SITUACAO 121:Abono Médico (até 15 dias);','Geral Débito Crédito'].join('\n');
const linhaClasse=(p,dd)=>{const tr=p.linha(dd);return tr?tr.className:''};
caso('Leitura do relatório','A legenda "SITUACAO 121:Abono Médico" no fim do relatório não vira abono do último dia: com 11:05 a 17:05 (6 h corridas), o dia fecha com 2 h de débito',()=>{
  const p=abre('2026-12-04');p.importa(relDez());const d4=diaP(p,'2026-12-04'),d1=diaP(p,'2026-12-01');
  const semAbono=!(d4.srp&&d4.srp.abono)&&p.cel('04/12').abono==='',afast=d1.srp&&d1.srp.abono&&p.cel('01/12').abono==='08:00'&&p.cel('01/12').deb==='';
  p.marcas('04/12','11:05 17:05');const c=p.cel('04/12');
  const ok=semAbono&&afast&&c.trab==='06:00'&&c.abono===''&&/^0?2:00$/.test(c.deb);
  return {ok,obs:`04/12 sem abono do SRP: ${semAbono} · 01 a 03/12 com o abono do afastamento: ${!!afast} · 04/12 com 11:05 e 17:05: trabalhadas ${c.trab}, abono "${c.abono}", débito ${c.deb||'—'}`}});
caso('Leitura do relatório','Mês guardado com a leitura antiga (abono da legenda no último dia) é relido sozinho: o abono indevido sai e as batidas digitadas ficam',()=>{
  const p=abre('2026-12-04');p.importa(relDez());p.marcas('04/12','11:05 17:05');const m=p.w.cartinhasTeste.estado().months['2026-12'];
  diaP(p,'2026-12-04').srp.abono=-1;m.meta.pv=4;p.w.cartinhasTeste.relerMeses();const d=diaP(p,'2026-12-04');
  const ok=!d.srp.abono&&String(d.marcas).trim().split(/s+/).join(" ")==='11:05 17:05';
  return {ok,obs:`abono do SRP depois de reler: ${d.srp.abono||0} · batidas: ${d.marcas}`}});
caso('Ponto','Afastamento médico aparece em laranja, como no SRP: o que vem do relatório e o abono digitado com observação de atestado; dia comum e abono de outra natureza ficam sem cor',()=>{
  const p=abre('2026-12-04');p.importa(relDez());
  const rel=['01/12','02/12','03/12'].every(dd=>/\bafast\b/.test(linhaClasse(p,dd))),hoje=!/\bafast\b/.test(linhaClasse(p,'04/12'));
  const q=abre();q.importa(L(3,11,'08:00 12:00 13:00 17:00')+'\n'+L(4,11,''));q.edita('04/11','abono','8:00');q.edita('04/11','obs','atestado');q.edita('03/11','abono','1:00');q.edita('03/11','obs','consulta');
  const digitado=/\bafast\b/.test(linhaClasse(q,'04/11')),outro=!/\bafast\b/.test(linhaClasse(q,'03/11'));
  const titulo=q.w.getComputedStyle(q.d.getElementById('mesTit')).textAlign==='center';
  return {ok:rel&&hoje&&digitado&&outro&&titulo,obs:`01 a 03/12 do relatório em laranja: ${rel} · 04/12 sem cor: ${hoje} · abono digitado com "atestado": ${digitado} · abono com "consulta": sem cor ${outro} · título do mês centralizado: ${titulo}`}});

// ---------- AUDITORIA GERAL DE 04/12/2026: lista de meses, concordância à vista, busca da Ajuda, laranja e calculadora ----------
caso('Férias — lançar','Lançar num mês que ainda não existe faz o mês aparecer na caixa "Mês", sem sobrar a opção "Começar" desse mês',()=>{const p=abre('2026-12-04');
  comPlano(p);poePeriodo(p,'2025-03-15',{ini:'2027-01-04',fim:'2027-01-23',estado:'aprovado'});clica(p,'[data-pa="lancar"]');clica(p,'#fLancaOk');
  const vals=[...p.d.getElementById('mesSel').options].map(o=>o.value),lancados=diaP(p,'2027-01-05').tipo==='ferias';
  return {ok:lancados&&vals.includes('2027-01')&&!vals.includes('+2027-01'),obs:`05/01/2027 lançado como férias: ${lancados} · opções da caixa Mês: ${vals.join(', ')}`}});
caso('Férias — interface','Marcação recusada por falta da concordância: o aviso diz onde está o campo e a seção "Direito, abono e fracionamento" abre sozinha',()=>{const p=abre('2026-12-04');comPlano(p);
  const det=()=>p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo]:not([hidden]) details[data-fdet^="direito-"]');
  const antes=det().open;marca(p,'2027-01-11','2027-01-30');const t=p.T('fMesCard');
  const aviso=/Marque a concordância em "Direito, abono e fracionamento"/.test(t),abriu=det().open,campo=!!det().querySelector('[data-fc="concorda"]');
  const fechaNaMao=(det().open=false,V(p).render(),!det().open);
  return {ok:!antes&&aviso&&abriu&&campo&&fechaNaMao,obs:`seção fechada antes: ${!antes} · aviso cita a seção: ${aviso} · seção aberta depois: ${abriu} · campo da concordância dentro dela: ${campo} · fechada à mão, continua fechada: ${fechaNaMao}`}});
caso('Ponto','Laranja do afastamento médico tem contraste de texto de pelo menos 4,5:1 nos dois temas, e a calculadora tem a regra de tela estreita',()=>{const p=abre();
  const css=[...p.d.querySelectorAll('style')].map(s=>s.textContent).join('\n');
  const par=(re)=>{const m=re.exec(css);return m?[m[1],m[2]]:null};
  const fundo=par(/tr\.afast td\{background:light-dark\((#[0-9a-f]{6}),(#[0-9a-f]{6})\)/i),tinta=par(/--rowink:light-dark\((#[0-9a-f]{6}),(#[0-9a-f]{6})\)/i);
  const lum=h=>{const c=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.03928?v/12.92:((v+.055)/1.055)**2.4);return .2126*c[0]+.7152*c[1]+.0722*c[2]};
  const razao=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
  const claro=fundo&&tinta?razao(fundo[0],tinta[0]):0,escuro=fundo&&tinta?razao(fundo[1],tinta[1]):0;
  const calc=/@media\(max-width:600px\)\{\.pcard\{padding:14px 12px\}\.calc th,\.calc td\{padding:3px 2px\}/.test(css);
  return {ok:claro>=4.5&&escuro>=4.5&&calc,obs:`contraste no tema claro ${claro.toFixed(1)}:1 · no tema escuro ${escuro.toFixed(1)}:1 · regra da calculadora para tela estreita: ${calc}`}});

const ARQ_DADOS='Como conectar o arquivo de dados?',ABONO_DIA='Como preencher o abono de um dia?',VENDER='O que é vender dias de férias?';
// ---------- VERSÃO DO PROGRAMA E JANELA CHEIA (04/12/2026) ----------
caso('Versão','O número da versão aparece no rodapé, no formato MAIOR.MENOR.CORREÇÃO, e é o mesmo do topo do histórico em VERSOES.md',()=>{const p=abre();
  const rod=p.T('versaoTxt'),m=/^cAirtinhas (\d+\.\d+\.\d+) · (\d{2}\/\d{2}\/\d{4})/.exec(rod);
  const noCodigo=(/const VERSAO='(\d+\.\d+\.\d+)',VERSAO_DATA='(\d{4})-(\d{2})-(\d{2})';/.exec(BASE)||[]);
  const igual=!!m&&noCodigo[1]===m[1]&&`${noCodigo[4]}/${noCodigo[3]}/${noCodigo[2]}`===m[2];
  /* o histórico fica ao lado da página publicada; a versão pessoal não tem o arquivo, e aí só a página é conferida */
  const arq=require('path').join(require('path').dirname(require('path').resolve(ARQ)),'VERSOES.md');let hist='sem VERSOES.md ao lado',bate=true;
  if(fs.existsSync(arq)){const t=/^### (\d+\.\d+\.\d+) — (\d{2}\/\d{2}\/\d{4})/m.exec(fs.readFileSync(arq,'utf8'));hist=t?t[1]+' de '+t[2]:'sem versão no topo';bate=!!t&&!!m&&t[1]===m[1]&&t[2]===m[2]}
  return {ok:igual&&bate,obs:`rodapé: "${rod}" · topo do histórico: ${hist}`}});
caso('Versão','Aberto em janela própria, o Cartinhas pede a tela inteira uma vez por janela; numa aba comum não pede nada',()=>{
  const prepara=(modo,pedidos)=>win=>{win.matchMedia=q=>({matches:q.includes('standalone')?modo==='janela':false,addEventListener(){},removeEventListener(){},addListener(){},removeListener(){}});
    Object.defineProperty(win.screen,'availWidth',{value:1920,configurable:true});Object.defineProperty(win.screen,'availHeight',{value:1032,configurable:true});
    win.moveTo=(x,y)=>pedidos.push('moveTo '+x+','+y);win.resizeTo=(w,h)=>pedidos.push('resizeTo '+w+'x'+h)};
  const janela=[],aba=[];const p=abre(undefined,prepara('janela',janela));abre(undefined,prepara('aba',aba));
  const marcou=p.w.sessionStorage.getItem('cartinhas.v3.cheia')==='1';
  return {ok:janela.join(' · ')==='moveTo 0,0 · resizeTo 1920x1032'&&!aba.length&&marcou,obs:`em janela própria: ${janela.join(' · ')||'nada'} · em aba comum: ${aba.join(' · ')||'nada'} · marcado para não repetir: ${marcou}`}});
const retratoDados=p=>JSON.stringify([Object.entries(p.w.localStorage).sort(),p.w.cartinhasTeste.estado().months,p.w.cartinhasTeste.fer.estado()]);
// ---------- AJUSTES DE 04/12/2026: relatórios do período aquisitivo e períodos menores que o saldo ----------
caso('Importar','A importação é só pelo PDF: não há caixa para colar texto nem botão "Ler texto colado"; "Apagar tudo" continua',()=>{const p=abre();
  const caixa=!!p.d.querySelector('#importar ~ .imp textarea'),botao=[...p.d.querySelectorAll('button')].some(b=>/Ler texto colado/.test(b.textContent));
  const pdf=!!p.d.getElementById('drop')&&!!p.d.getElementById('file'),apagar=!!p.d.getElementById('btnClear');
  return {ok:!caixa&&!botao&&pdf&&apagar,obs:`caixa de texto: ${caixa} · botão de texto: ${botao} · caixa do PDF: ${pdf} · Apagar tudo: ${apagar}`}});
const mesesRel=p=>[...p.d.querySelectorAll('[data-fimporta]')].map(b=>b.dataset.fimporta);
const pedidosNoSel=p=>[...p.d.getElementById('mesSel').options].filter(o=>/falta o relatório/.test(o.text)).map(o=>o.value);
caso('Férias — relatórios','Logo depois da admissão, pede os relatórios do SRP do mês seguinte ao da admissão até o mês passado (admissão em julho, hoje em dezembro: agosto a novembro), e os meses aparecem na caixa "Mês"',()=>{const p=abre('2026-12-04');comPlano(p,'2019-07-10');
  const rel=mesesRel(p),sel=pedidosNoSel(p),esperado='2026-08,2026-09,2026-10,2026-11';
  const aviso=/Importe os relatórios do SRP dos meses anteriores/.test(p.T('ferias'));
  return {ok:aviso&&rel.join()===esperado&&sel.slice().sort().join()===esperado,obs:`aviso: ${aviso} · pedidos: ${rel.join(', ')} · na caixa Mês: ${sel.join(', ')}`}});
caso('Férias — relatórios','Conta pelo MÊS da admissão, não pelo ano: admissão em outubro, hoje em março, pede novembro, dezembro, janeiro e fevereiro',()=>{const p=abre('2027-03-10');comPlano(p,'2015-10-05');
  const rel=mesesRel(p),esperado='2026-11,2026-12,2027-01,2027-02';
  return {ok:rel.join()===esperado,obs:`pedidos: ${rel.join(', ')}`}});
caso('Férias — relatórios','O botão do mês pedido leva ao ponto, no mês certo, com a importação à vista; mês com dias lançados sai da lista',()=>{const p=abre('2026-12-04');comPlano(p,'2019-07-10');
  clica(p,'[data-fimporta="2026-09"]');const foi=!V(p).modo()&&p.d.getElementById('mesSel').value==='2026-09'&&p.d.activeElement===p.d.getElementById('importar');
  p.marcas('03/09','08:00 12:00 13:00 17:00');V(p).abre();const depois=mesesRel(p);
  return {ok:foi&&!depois.includes('2026-09')&&depois.length===3,obs:`foi ao ponto em setembro com foco na importação: ${foi} · pedidos depois: ${depois.join(', ')}`}});
caso('Férias — marcação','Marcar 20 dias sem concordância nem venda: em vez de só recusar, oferece dividir ou vender 10 dias, e cada botão marca o período',()=>{
  const p=abre('2026-12-04');comPlano(p);marca(p,'2027-01-11','2027-01-30');
  const bts=[...p.d.querySelectorAll('[data-fajuste]')].map(b=>b.textContent);
  clica(p,'[data-fajuste="1"]');const c1=cicloDe(p,'2025-03-15'),vendeu=c1.abono===10&&c1.periodos.some(x=>x.ini==='2027-01-11'&&x.fim==='2027-01-30');
  const q=abre('2026-12-04');comPlano(q);marca(q,'2027-01-11','2027-01-25');
  const bq=[...q.d.querySelectorAll('[data-fajuste]')].map(b=>b.textContent);clica(q,'[data-fajuste="0"]');
  const c2=cicloDe(q,'2025-03-15'),dividiu=c2.concordaFracionar===true&&c2.periodos.some(x=>x.ini==='2027-01-11'&&x.fim==='2027-01-25');
  return {ok:bts.length===2&&/dividir/.test(bts[0])&&/vender 10/.test(bts[1])&&vendeu&&bq.length===1&&dividiu,obs:`20 dias: ${bts.join(' | ')} · vendeu e marcou: ${vendeu} · 15 dias: ${bq.join(' | ')} · dividiu e marcou: ${dividiu}`}});

// ---------- CRÉDITO QUE O SRP NÃO DEU (07/12/2026): dia sem a marca de crédito em mês com a compensação lançada ----------
/* outubro fictício, já com a compensação lançada: um dia creditado com "Créd. CH", um débito, um dia com hora a mais
   sem marca nenhuma, um marcado EXCEDENTE NAO AUTORIZADO e um creditado só com COMP. MENSAL CRED; no fim, a legenda */
const relComp=()=>[L(5,10,'08:00 12:00 13:00 19:00','08:00','Inter Jornada 13:00; Créd. CH 02:00; COMP. MENSAL CRED; Assinado;'),
  L(6,10,'12:00 18:00','08:00','Lançamento: COMP. MENSAL DEB; Inter Jornada 17:00; Assinado;'),
  L(7,10,'08:00 12:00 13:00 18:30','08:00','Inter Jornada 14:00; Assinado;'),
  L(8,10,'08:00 12:00 13:00 18:00','08:00','Inter Jornada 13:30; Crédito irregular 01:00; EXCEDENTE NAO AUTORIZADO; Assinado;'),
  L(9,10,'08:00 12:00 13:00 17:40','08:00','Inter Jornada 14:00; COMP. MENSAL CRED; Assinado;'),
  '500:COMP. MENSAL DEB; 501:COMP. MENSAL CRED; 601:EXCEDENTE NAO AUTORIZADO;','Geral Débito Crédito'].join('\n');
const linhaAlts=(p,rot)=>{const d=[...p.d.querySelectorAll('#alts div')].find(x=>x.querySelector('span').textContent===rot);return d?d.querySelector('b').textContent:''};
const semCredTag=(p,dd)=>{const tr=p.linha(dd);return !!tr&&[...tr.querySelectorAll('.tag')].some(t=>t.textContent==='sem crédito')};
caso('Crédito do SRP','Mês com a compensação lançada: a hora a mais conta no banco mesmo no dia que o SRP deixou sem crédito (sem marca, ou EXCEDENTE NAO AUTORIZADO); não existe etiqueta "sem crédito"',()=>{
  const p=abre('2026-12-07');p.importa(relComp());p.mes('2026-10');
  const c5=p.cel('05/10').cred,c7=p.cel('07/10').cred,c8=p.cel('08/10').cred,c9=p.cel('09/10').cred,d6=p.cel('06/10').deb;
  const cred=linhaAlts(p,'Créditos'),deb=linhaAlts(p,'Débitos'),saldo=p.T('big');
  const tags=!semCredTag(p,'07/10')&&!semCredTag(p,'08/10')&&!p.d.body.textContent.includes('sem crédito no SRP');
  const ok=/^0?2:00$/.test(c5)&&c7==='01:30'&&c8==='01:00'&&/^0?0:40$/.test(c9)&&/^0?2:00$/.test(d6)&&cred==='5h10'&&deb==='2h00'&&saldo==='+3h10'&&tags;
  return {ok,obs:`05/10 crédito ${c5} · 07/10 "${c7}" · 08/10 "${c8}" · 09/10 ${c9} · 06/10 débito ${d6} · créditos ${cred} · débitos ${deb} · saldo ${saldo} · sem etiqueta: ${tags}`}});
caso('Crédito do SRP','Mês em andamento: a hora a mais conta como crédito, inclusive no dia marcado EXCEDENTE NAO AUTORIZADO, sem etiqueta',()=>{
  const p=abre('2026-12-07');p.importa([L(5,10,'08:00 12:00 13:00 19:00','08:00','Inter Jornada 13:00;'),L(6,10,'12:00 18:00','08:00','Inter Jornada 17:00;'),
    L(7,10,'08:00 12:00 13:00 18:00','08:00','Inter Jornada 14:00; Crédito irregular 01:00; EXCEDENTE NAO AUTORIZADO;')].join('\n'));p.mes('2026-10');
  const c5=p.cel('05/10').cred,c7=p.cel('07/10').cred,saldo=p.T('big');
  const ok=/^0?2:00$/.test(c5)&&!semCredTag(p,'05/10')&&c7==='01:00'&&!semCredTag(p,'07/10')&&saldo==='+1h00';
  return {ok,obs:`05/10 crédito ${c5} (sem etiqueta: ${!semCredTag(p,'05/10')}) · 07/10 "${c7}" com etiqueta: ${semCredTag(p,'07/10')} · saldo ${saldo}`}});
caso('Crédito do SRP','Mês guardado com a leitura antiga é relido sozinho: o crédito do dia que o SRP não creditou continua no saldo, e a batida corrigida à mão fica',()=>{
  const p=abre('2026-12-07');p.importa(relComp());p.mes('2026-10');p.marcas('06/10','12:00 18:30');
  const m=p.w.cartinhasTeste.estado().months['2026-10'];for(const x of m.days)if(x.srp)delete x.srp.semCred;m.meta.pv=5;
  p.w.cartinhasTeste.relerMeses();const d7=diaP(p,'2026-10-07'),d6=diaP(p,'2026-10-06');p.mes('2026-10');
  const ok=!!(d7.srp&&d7.srp.semCred)&&String(d6.marcas).split(' ').filter(Boolean).join(' ')==='12:00 18:30'&&p.cel('07/10').cred==='01:30'&&p.T('big')==='+3h40';
  return {ok,obs:`07/10 sem crédito depois de reler: ${!!(d7.srp&&d7.srp.semCred)} · batida digitada em 06/10: ${d6.marcas} · saldo ${p.T('big')}`}});
caso('Crédito do SRP','Diferença de até 2 min no dia que o SRP creditou (ele conta os segundos) fica com o valor do SRP; batida corrigida à mão ou diferença maior seguem a conta daqui',()=>{
  const p=abre('2026-12-23');p.importa([L(1,12,'09:27 12:55 13:54 20:05','08:00','Créd. CH 01:39; COMP. MENSAL CRED;'),L(2,12,'07:59 13:42 14:41 19:01','08:00','Crédito irregular 00:03; Créd. CH 02:00; COMP. MENSAL CRED;'),
    L(3,12,'08:00 12:00 13:00 18:00','08:00','Créd. CH 00:30; COMP. MENSAL CRED;')].join('\n'));p.mes('2026-12');
  const a=p.cel('01/12').cred,irr=linhaAlts(p,'Crédito irregular (não conta)'),longe=p.cel('03/12').cred;p.marcas('01/12','09:27 12:55 13:54 20:00');const mao=p.cel('01/12').cred;
  return {ok:a==='01:39'&&irr==='0h03'&&longe==='01:00'&&mao==='01:33',obs:`SRP 01:39 → ${a} · irregular ${irr} · diferença de 30 min não é aceita: ${longe} · corrigida à mão: ${mao}`}});
caso('Crédito do SRP','Dia digitado à mão: a hora a mais conta como crédito até 2 h',()=>{
  const p=abre('2026-12-07');p.importa(relComp());p.mes('2026-10');const antes=p.T('big');
  p.marcas('13/10','08:00 12:00 13:00 18:00');const c=p.cel('13/10').cred;
  return {ok:/^0?1:00$/.test(c)&&!semCredTag(p,'13/10')&&p.T('big')==='+4h10',obs:`saldo antes ${antes} · 13/10 digitado: crédito ${c}, sem etiqueta: ${!semCredTag(p,'13/10')} · saldo ${p.T('big')}`}});

// ---------- MARCAR DIGITANDO A QUANTIDADE (07/12/2026): primeiro dia + quantidade de dias, pelas mesmas regras ----------
/* digitar e sair do campo, como a pessoa faz: a saída de "Primeiro dia" leva o calendário ao mês dele */
const digita=(p,id,v)=>{const i=p.d.getElementById(id);i.value=v;i.dispatchEvent(new p.w.Event('input',{bubbles:true}));i.dispatchEvent(new p.w.FocusEvent('focusout',{bubbles:true}))};
const periodosPlano=p=>Object.values(p.w.cartinhasTeste.fer.estado().ciclos).flatMap(c=>c.periodos||[]).map(x=>x.ini+'..'+x.fim+':'+x.estado);
caso('Férias — marcação','Marcar digitando: com o primeiro dia e a quantidade (5, 14, 30), o Cartinhas mostra e destaca o último dia; marcar passa pelas mesmas regras do calendário',()=>{
  const p=abre('2026-12-07');comPlano(p);
  digita(p,'fDigIni','2027-01-11');digita(p,'fDigDias','5');const fim5=p.T('fDigFim'),pint5=p.d.querySelectorAll('#fMesCard .fdig').length,mesJan=!!p.d.querySelector('#fMesCard [data-d="2027-01-11"]');
  clica(p,'#fDigMarcar');const pede=[...p.d.querySelectorAll('[data-fajuste]')].map(b=>b.textContent),nada=periodosPlano(p).length===0;
  clica(p,'[data-fajuste="0"]');const cinco=periodosPlano(p).includes('2027-01-11..2027-01-15:planejado')&&p.d.getElementById('fDigIni').value===''&&p.d.getElementById('fDigDias').value==='';
  digita(p,'fDigIni','2027-03-01');digita(p,'fDigDias','14');const fim12=p.T('fDigFim');clica(p,'#fDigMarcar');const doze=periodosPlano(p).includes('2027-03-01..2027-03-14:planejado');
  const q=abre('2026-12-07');comPlano(q);digita(q,'fDigIni','2027-02-01');digita(q,'fDigDias','30');clica(q,'#fDigMarcar');const trinta=periodosPlano(q).includes('2027-02-01..2027-03-02:planejado');
  const limpo=q.d.getElementById('fDigIni').value===''&&q.d.getElementById('fDigDias').value==='';
  const ok=/De segunda-feira, 11\/01\/2027, a sexta-feira, 15\/01\/2027: 5 dias corridos/.test(fim5)&&pint5===5&&mesJan&&nada&&pede.length>=1&&/dividir/.test(pede[0])&&cinco
    &&/14\/03\/2027/.test(fim12)&&doze&&trinta&&limpo;
  return {ok,obs:`5 dias: "${fim5.slice(0,48)}…", ${pint5} dias destacados, calendário em janeiro ${mesJan} · sem concordância, nada marcado e oferece: ${pede.join(' | ')} · com a concordância, marcou e limpou os campos: ${cinco} · 14 dias depois dos 5: ${doze} · 30 dias: ${trinta}, campos limpos depois: ${limpo}`}});
caso('Férias — marcação','Marcar digitando: quantidade 0, 31 ou não numérica e primeiro dia que já passou desligam o botão e explicam; digitar não grava nada até clicar em Marcar estes dias',()=>{
  const p=abre('2026-12-07');comPlano(p);const antes=retratoDados(p);
  const caso2=(ini,n)=>{digita(p,'fDigIni',ini);digita(p,'fDigDias',n);return [p.d.getElementById('fDigMarcar').disabled,p.T('fDigFim')]};
  const zero=caso2('2027-01-11','0'),mais=caso2('2027-01-11','31'),letra=caso2('2027-01-11','cinco'),passou=caso2('2026-12-01','5'),vazio=caso2('','');
  const valido=caso2('2027-01-11','10');const igual=retratoDados(p)===antes;
  const ok=zero[0]&&/de 1 a 30/.test(zero[1])&&mais[0]&&/de 1 a 30/.test(mais[1])&&letra[0]&&passou[0]&&/já passou/.test(passou[1])&&vazio[0]&&!valido[0]&&/10 dias corridos/.test(valido[1])&&igual;
  return {ok,obs:`0: ${zero[1]} · 31: ${mais[1]} · "cinco": desligado ${letra[0]} · dia passado: ${passou[1]} · vazio: desligado ${vazio[0]} · 10 dias: ligado ${!valido[0]} · nada gravado ao digitar: ${igual}`}});
caso('Férias — marcação','Marcar digitando: enquanto a data é digitada (ano parcial como 0002), a tela não se redesenha nem perde o campo; o calendário só muda de mês na saída do campo',()=>{
  const p=abre('2026-12-07');comPlano(p);const i0=p.d.getElementById('fDigIni');i0.value='0002-02-15';i0.dispatchEvent(new p.w.Event('input',{bubbles:true}));
  const mesmo=p.d.getElementById('fDigIni')===i0;i0.value='2027-02-15';i0.dispatchEvent(new p.w.Event('input',{bubbles:true}));const ainda=p.d.getElementById('fDigIni')===i0&&!p.d.querySelector('#fMesCard [data-d="2027-02-15"]');
  i0.dispatchEvent(new p.w.FocusEvent('focusout',{bubbles:true,relatedTarget:p.d.getElementById('fDigDias')}));const foi=!!p.d.querySelector('#fMesCard [data-d="2027-02-15"]'),foco=p.d.activeElement&&p.d.activeElement.id;
  return {ok:mesmo&&ainda&&foi&&foco==='fDigDias'&&p.d.getElementById('fDigIni').value==='2027-02-15',obs:`campo mantido durante o ano parcial: ${mesmo} · ainda sem trocar de mês: ${ainda} · na saída foi a fevereiro: ${foi} · foco seguiu para: ${foco}`}});
caso('Férias — marcação','Marcar digitando pelo teclado e pelo calendário: o clique no primeiro dia preenche "Primeiro dia"; Enter na quantidade marca; os rótulos dos campos existem',()=>{
  const p=abre('2026-12-07');comPlano(p);vaiMes(p,'2027-02');clica(p,'#fMesCard [data-d="2027-02-01"]');const pre=p.d.getElementById('fDigIni').value;
  digita(p,'fDigDias','30');p.d.getElementById('fDigDias').dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
  const marcou=periodosPlano(p).includes('2027-02-01..2027-03-02:planejado');
  const rot=[...p.d.querySelectorAll('.f-digita label')].map(l=>l.firstChild.textContent.trim()).join('|'),viva=p.d.getElementById('fDigFim').getAttribute('aria-live');
  return {ok:pre==='2027-02-01'&&marcou&&rot==='Quantidade de dias'&&p.d.getElementById('fDigIni').type==='hidden'&&viva==='polite',obs:`clique preencheu: ${pre} · Enter marcou 30 dias: ${marcou} · rótulos: ${rot} · último dia anunciado: ${viva}`}});

// ---------- BATIDA NO CAMPO EM QUE FOI DIGITADA (07/12/2026): a saída para o almoço não pula para a Saída ----------
caso('Ponto','Digitando campo a campo, cada batida fica onde foi digitada: entrada e depois a saída para o almoço (12:31) não pulam para Saída; com a volta e a saída, o dia fecha como antes (intervalo de 59 min desconta 1 min)',()=>{
  const p=abre('2026-11-25');p.importa(L(3,11,'08:00 12:00 13:00 17:00')+'\n'+L(4,11,''));
  p.digita('04/11',0,'08:02');const a=p.campos('04/11').join('|');
  p.digita('04/11',1,'1231');const b=p.campos('04/11').join('|'),tb=p.cel('04/11').trab;
  p.digita('04/11',2,'13:30');const c=p.campos('04/11').join('|');
  p.digita('04/11',3,'17:35');const d=p.campos('04/11').join('|'),fim=p.cel('04/11');
  const ok=a==='08:02|||'&&b==='08:02|12:31||'&&tb==='04:29'&&c==='08:02|12:31|13:30|'&&d==='08:02|12:31|13:30|17:35'&&fim.trab==='08:33'&&/^0?0:33$/.test(fim.cred);
  return {ok,obs:`entrada: ${a} · com 12:31: ${b} (trabalhadas ${tb}) · com a volta: ${c} · completo: ${d}, trabalhadas ${fim.trab}, crédito ${fim.cred}`}});
caso('Ponto','Posição digitada vale para qualquer campo: só entrada e Saída fica em Saída (9 h sem almoço contam 8 h, como antes); saída digitada antes da volta fica em Saída; apagar um campo não faz os outros andarem',()=>{
  const p=abre('2026-11-25');p.importa(L(4,11,'')+'\n'+L(5,11,'')+'\n'+L(6,11,''));
  p.digita('04/11',0,'08:00');p.digita('04/11',3,'17:00');const ab=p.campos('04/11').join('|'),tab=p.cel('04/11').trab;
  p.digita('05/11',0,'08:00');p.digita('05/11',1,'12:00');p.digita('05/11',3,'18:00');const ac=p.campos('05/11').join('|');
  p.digita('06/11',0,'08:00');p.digita('06/11',1,'12:00');p.digita('06/11',2,'13:00');p.digita('06/11',3,'17:00');p.digita('06/11',1,'');
  const ad=p.campos('06/11').join('|');
  const ok=ab==='08:00|||17:00'&&tab==='08:00'&&ac==='08:00|12:00||18:00'&&ad==='08:00||13:00|17:00';
  return {ok,obs:`entrada e saída: ${ab} (${tab}) · saída antes da volta: ${ac} · apagou a saída do almoço: ${ad}`}});
caso('Ponto','Dia de 6 horas corridas vindo do relatório, com duas batidas, aparece em Entrada e Saída para o almoço (E1 e S1); dia de quatro batidas ocupa os quatro campos; a conta não muda',()=>{
  const p=abre('2026-11-25');p.importa(L(3,11,'13:00 19:00')+'\n'+L(4,11,'08:00 12:00 13:00 17:00'));
  const seis=p.campos('03/11').join('|'),quatro=p.campos('04/11').join('|'),c=p.cel('03/11');
  return {ok:seis==='13:00|19:00||'&&quatro==='08:00|12:00|13:00|17:00'&&c.trab==='06:00'&&/^0?2:00$/.test(c.deb),obs:`6 h corridas: ${seis} (trabalhadas ${c.trab}, débito ${c.deb}) · quatro batidas: ${quatro}`}});
caso('Ponto','A posição digitada sobrevive a recarregar a página e a reimportar o mesmo relatório; "voltar" às batidas do SRP volta à arrumação de sempre; dados antigos, sem posição, aparecem como antes',()=>{
  const rel=L(3,11,'08:00 12:00 13:00 17:00')+'\n'+L(4,11,'08:00 17:00');const p=abre('2026-11-25');p.importa(rel);
  const antigo=p.campos('04/11').join('|');
  p.digita('04/11',3,'');p.digita('04/11',1,'12:31');const dig=p.campos('04/11').join('|');
  const salvo=p.w.localStorage.getItem('cartinhas.v4');const q=abre('2026-11-25',w=>w.localStorage.setItem('cartinhas.v4',salvo));const recarregado=q.campos('04/11').join('|');
  q.importa(rel);const reimportado=q.campos('04/11').join('|');
  q.linha('04/11').querySelector('button[data-undo]').click();const voltou=q.campos('04/11').join('|');
  const ok=antigo==='08:00|17:00||'&&dig==='08:00|12:31||'&&recarregado===dig&&reimportado===dig&&voltou==='08:00|17:00||';
  return {ok,obs:`do relatório: ${antigo} · digitado: ${dig} · recarregado: ${recarregado} · reimportado: ${reimportado} · voltar ao SRP: ${voltou}`}});
caso('Ponto','"Usar batidas de hoje" na calculadora põe cada batida no mesmo campo da tabela: entrada e saída para o almoço ficam em entrada e saída almoço',()=>{
  const p=abre('2026-11-25');p.importa(L(25,11,''));p.digita('25/11',0,'08:00');p.digita('25/11',1,'12:31');
  p.d.getElementById('cUsa')?.click()||[...p.d.querySelectorAll('button')].find(b=>b.textContent==='Usar batidas de hoje').click();
  const v=['cE1','cS1','cE2','cS2'].map(id=>p.d.getElementById(id).value).join('|');
  return {ok:v==='08:00|12:31||',obs:`calculadora: ${v}`}});

caso('Ponto','Digitando pelo teclado: depois de sair com Tab, Enter ou Shift+Tab, o cursor fica no campo escolhido mesmo com a tabela redesenhada, e a hora seguinte entra no campo certo',async()=>{
  const p=abre('2026-11-25');p.importa(L(4,11,''));const campo=k=>[...p.linha('04/11').querySelectorAll('input[data-m]')][k];
  const sai=(k,v,tecla,shift)=>{const c=campo(k);c.focus();c.value=v;c.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:tecla,shiftKey:!!shift,bubbles:true,cancelable:true}));
    if(tecla==='Tab')c.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
  const espera=()=>new Promise(r=>setTimeout(r,5)),rot=()=>p.d.activeElement&&p.d.activeElement.getAttribute('aria-label');
  sai(0,'0802','Tab');await espera();const f1=rot();
  sai(1,'1231','Enter');await espera();const f2=rot();
  sai(2,'1330','Tab',true);await espera();const f3=rot();const vals=p.campos('04/11').join('|');
  const ok=f1==='Saída para o almoço de 04/11/2026'&&f2==='Volta do almoço de 04/11/2026'&&f3==='Saída para o almoço de 04/11/2026'&&vals==='08:02|12:31|13:30|';
  return {ok,obs:`depois do Tab: ${f1} · depois do Enter: ${f2} · depois do Shift+Tab: ${f3} · campos: ${vals}`}});

caso('Ponto','Tab ou Enter depois da Saída vai para o Abono, sem parar no botão "voltar" (que desfaz as correções do dia); Shift+Tab a partir do Abono ainda alcança o "voltar"',async()=>{
  const p=abre('2026-11-25');p.importa(L(4,11,'08:00 12:00 13:00 17:00'));const campo=k=>[...p.linha('04/11').querySelectorAll('input[data-m]')][k];
  const espera=()=>new Promise(r=>setTimeout(r,5));const c=campo(3);c.focus();c.value='1735';
  c.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Tab',bubbles:true,cancelable:true}));c.dispatchEvent(new p.w.Event('change',{bubbles:true}));await espera();
  const a=p.d.activeElement,noAbono=!!a&&a.matches('input.ab');const temVoltar=!!p.linha('04/11').querySelector('button[data-undo]');
  const ab=p.linha('04/11').querySelector('input.ab'),cs=[...p.d.querySelectorAll('#tb input,#tb select,#tb button')],antes=cs[cs.indexOf(ab)-1];
  return {ok:noAbono&&temVoltar&&!!antes&&antes.matches('button[data-undo]')&&p.campos('04/11').join('|')==='08:00|12:00|13:00|17:35',obs:`foco depois do Tab: ${a&&(a.getAttribute('aria-label')||a.textContent)} · botão voltar na linha: ${temVoltar} · antes do Abono vem: ${antes&&antes.textContent}`}});

caso('Férias — marcação','Marcar digitando: os dias digitados ficam destacados e a dica do mês sai de cena enquanto eles valem; limpando a quantidade, a dica volta',()=>{
  const p=abre('2026-12-07');comPlano(p);digita(p,'fDigIni','2027-01-11');const antes=p.d.querySelectorAll('#fMesCard .fsug').length;
  digita(p,'fDigDias','5');const dig=[...p.d.querySelectorAll('#fMesCard .fdig')].map(b=>b.dataset.d.slice(8)).join(','),sug=p.d.querySelectorAll('#fMesCard .fsug').length;
  digita(p,'fDigDias','');const volta=p.d.querySelectorAll('#fMesCard .fsug').length;
  return {ok:dig==='11,12,13,14,15'&&sug===0&&volta===antes,obs:`dica antes: ${antes} dias · digitados: ${dig} · dica com os dígitos: ${sug} · dica depois de limpar: ${volta}`}});

// ---------- MELHORES DATAS PELA QUANTIDADE (07/12/2026): sem primeiro dia, o Cartinhas procura as datas ----------
const fDiasT=x=>Math.round((new Date(x.fim+'T12:00')-new Date(x.ini+'T12:00'))/864e5)+1;
const entDig=(p,id,v)=>{const i=p.d.getElementById(id);i.value=v;i.dispatchEvent(new p.w.Event('input',{bubbles:true}))};
const planoDig=p=>Object.values(p.w.cartinhasTeste.fer.estado().ciclos).flatMap(c=>c.periodos||[]).map(x=>x.ini+'..'+x.fim+':'+x.estado);
caso('Férias — melhores datas','Só a quantidade (30), sem primeiro dia: aparece a melhor data de cada mês do período aquisitivo, uma marcada como "a melhor"; Marcar grava aquele período pelas regras de sempre e limpa os campos',()=>{
  const p=abre('2026-12-07');comPlano(p);entDig(p,'fDigDias','30');
  const linhas=[...p.d.querySelectorAll('#fDigSug tr[data-mes]')],melhor=linhas.filter(r=>/a melhor/.test(r.textContent));
  const txt=p.T('fDigFim'),b=melhor[0]&&melhor[0].querySelector('[data-marcadig]'),alvo=b&&b.dataset.marcadig.split('|').slice(0,2).join('..');b&&b.click();
  const marcou=!!alvo&&planoDig(p).includes(alvo+':planejado'),limpo=p.d.getElementById('fDigDias').value==='';
  return {ok:/Estas são as melhores datas para 30 dias/.test(txt)&&linhas.length>=3&&melhor.length===1&&marcou&&limpo,obs:`${linhas.length} meses com data · a melhor: ${alvo} · marcou: ${marcou} · campos limpos: ${limpo}`}});
caso('Férias — melhores datas','Quantidade menor que o saldo (6), sem concordância: a lista aparece direto, avisando que marcar divide as férias; Marcar registra a concordância e grava os 6 dias; nada é gravado antes',()=>{
  const p=abre('2026-12-07');comPlano(p);const antes=retratoDados(p);entDig(p,'fDigDias','6');const nota=p.T('fDigSug'),linhas=[...p.d.querySelectorAll('#fDigSug tr[data-mes]')];
  const igual=retratoDados(p)===antes,semConc=!cicloDe(p,'2025-03-15').concordaFracionar;
  const b=linhas[0]&&linhas[0].querySelector('[data-marcadig]'),alvo=b&&b.dataset.marcadig.split('|').slice(0,2).join('..');b&&b.click();
  const c=cicloDe(p,'2025-03-15');
  const ok=/ao clicar em Marcar, você concorda em dividir/.test(nota)&&linhas.length>=3&&igual&&semConc&&!!alvo&&c.concordaFracionar===true&&planoDig(p).includes(alvo+':planejado');
  return {ok,obs:`${linhas.length} meses na lista · nada gravado antes: ${igual} · marcou ${alvo} · concordância registrada: ${c.concordaFracionar}`}});
caso('Férias — melhores datas','Quantidade maior que os dias livres avisa quantos há e não deixa marcar, com ou sem primeiro dia; com direito de 12 dias, 20 dias é demais',()=>{
  const p=abre('2026-12-07');comPlano(p);clica(p,'[data-fdividir]')||0;entDig(p,'fDigIni','2027-01-11');entDig(p,'fDigDias','5');clica(p,'#fDigMarcar');
  entDig(p,'fDigIni','');entDig(p,'fDigDias','26');const sem=p.T('fDigFim'),lista=p.d.querySelectorAll('#fDigSug tr').length;
  entDig(p,'fDigIni','2027-03-01');const com=p.T('fDigFim'),desl=p.d.getElementById('fDigMarcar').disabled;
  const q=abre('2026-12-07');q.importa(faltasSRP(24));comPlano(q);entDig(q,'fDigDias','20');const doze=q.T('fDigFim');
  const ok=/você tem 25 dias livres para planejar: 26 é mais do que isso/.test(sem)&&lista===0&&/25 dias livres/.test(com)&&desl&&/você tem 12 dias livres para planejar: 20 é mais/.test(doze);
  return {ok,obs:`sem primeiro dia: ${sem} · com primeiro dia: botão desligado ${desl} · direito 12: ${doze}`}});
caso('Férias — melhores datas','Digitar a quantidade e ver as melhores datas não grava nada: o navegador, os meses e o plano ficam iguais até clicar em Marcar',()=>{
  const p=abre('2026-12-07');comPlano(p);const antes=retratoDados(p);let gravou=0;const ls=p.w.localStorage.setItem.bind(p.w.localStorage);p.w.localStorage.setItem=(k,v)=>{gravou++;return ls(k,v)};
  for(const n of ['30','12','5','40','']){entDig(p,'fDigDias',n)}p.w.localStorage.setItem=ls;const igual=retratoDados(p)===antes;
  return {ok:igual&&gravou===0,obs:`dados iguais: ${igual} · gravações: ${gravou}`}});

caso('Férias — calendário','O calendário mostra dois meses lado a lado, o mês e o seguinte, e o cartão do período aquisitivo fica na aba Meus períodos, fora de Planejar; as setas andam um mês',()=>{
  const p=abre('2026-12-07');comPlano(p);const ms=()=>[...p.d.querySelectorAll('#fMesCard .f-mes h4')].map(h=>h.textContent).join(' | ');
  const a=ms(),cal=p.d.getElementById('fMesCard'),ciclo=p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo]');
  const depois=!!ciclo&&!p.d.querySelector('#fPainel-planejar [data-ciclo]')&&!cal.contains(ciclo);
  clica(p,'#fMesProx');const b=ms();
  return {ok:a==='Dezembro de 2026 | Janeiro de 2027'&&b==='Janeiro de 2027 | Fevereiro de 2027'&&depois,obs:`ao abrir: ${a} · depois da seta: ${b} · período aquisitivo abaixo do calendário: ${depois}`}});

caso('Férias — direito','O direito é calculado pelas faltas de dia inteiro no período aquisitivo (CLT, art. 130): 0 → 30, 6 → 24, 15 → 18, 24 → 12; não há mais seletor; o "informado" antigo gravado no plano não vale',()=>{
  const dir=n=>{const p=abre('2026-12-07');if(n)p.importa(faltasSRP(n));comPlano(p);const c=p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo="2025-03-15"]');
    return {d:(c&&c.querySelector('.fnums b')||{textContent:''}).textContent,sel:!!p.d.querySelector('[data-fc="direito"]'),txt:(c&&c.querySelector('.fdireito')||{textContent:''}).textContent,p}};
  const a=dir(0),b=dir(6),c=dir(15),d=dir(24);
  const x=dir(0);const f=x.p.w.cartinhasTeste.fer.estado();f.ciclos['2025-03-15']={direito:12,direitoInformado:true,abono:0,abonoInformado:false,periodos:[]};V(x.p).render();
  const antigo=(x.p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo="2025-03-15"] .fnums b')||{textContent:''}).textContent;
  const ok=a.d==='30'&&b.d==='24'&&c.d==='18'&&d.d==='12'&&!a.sel&&/Nenhuma falta de dia inteiro/.test(a.txt)&&/6 faltas de dia inteiro/.test(b.txt)&&antigo==='30';
  return {ok,obs:`sem faltas: ${a.d} · 6: ${b.d} · 15: ${c.d} · 24: ${d.d} · seletor na tela: ${a.sel} · plano antigo com 12 "informado": ${antigo}`}});
caso('Férias — direito','Só conta falta de dia inteiro sem justificativa: dia com batidas, abono do SRP, abono digitado e dia fora do período aquisitivo não reduzem o direito',()=>{
  const p=abre('2026-12-07');const linhas=faltasSRP(5).split('\n');
  linhas.push(L(19,1,'08:00 12:00','08:00','Falta 04:00;'),L(20,1,'','08:00','Lançamento: ABONO CHEFIA; Falta 08:00; Total 08:00;'),L(21,1,'','08:00','Falta 08:00;'),L(10,3,'','08:00','Falta 08:00;',2025),L(22,1,'','08:00','Falta 08:00;'));
  p.importa(linhas.join('\n'));p.mes('2026-01');p.edita('22/01','abono','8:00');comPlano(p);
  const s=p.w.cartinhasTeste.fer.estado()&&(p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo="2025-03-15"] .fdireito')||{textContent:''}).textContent;
  return {ok:/6 faltas de dia inteiro/.test(s)&&/Direito: 24 dias/.test(s),obs:s.slice(0,160)}});

caso('Férias — melhores datas','Com 6 digitado, a "Dica para o mês" embaixo do calendário também é para 6 dias (não fica nos 30 do saldo inteiro) e muda a cada tecla; Marcar da dica grava os 6 dias e a concordância; limpando, volta aos 30',()=>{
  const p=abre('2026-12-07');comPlano(p);const tit=()=>(p.d.querySelector('#fDicaMesBox h4')||{textContent:''}).textContent,ops=()=>[...p.d.querySelectorAll('#fDicaMesBox .fop')].map(o=>o.textContent.replace(/\s+/g,' '));
  const antes=tit();entDig(p,'fDigDias','6');const seis=tit(),o6=ops();entDig(p,'fDigDias','14');const quatorze=tit();entDig(p,'fDigDias','');const volta=tit();
  entDig(p,'fDigDias','6');const b=p.d.querySelector('#fDicaMesBox [data-marcasug="0"]');b&&b.click();const c=cicloDe(p,'2025-03-15'),per=(c.periodos||[])[0];
  const ok=/30 dias/.test(antes)&&/— 6 dias/.test(seis)&&o6.length>=1&&o6.every(x=>/· 6 dias ·/.test(x))&&/— 14 dias/.test(quatorze)&&/30 dias/.test(volta)&&!!per&&fDiasT(per)===6&&c.concordaFracionar===true;
  return {ok,obs:`antes: ${antes} · com 6: ${seis} (${o6.length} opções) · com 14: ${quatorze} · limpo: ${volta} · marcou: ${per&&per.ini+' a '+per.fim} · concordância: ${c.concordaFracionar}`}});

caso('Férias — melhores datas','Com 6 digitado, a tabela "Dicas mês a mês" também usa 6 dias, mesmo sem a concordância, e avisa de onde veio o número; limpando o campo, volta ao saldo inteiro',()=>{
  const p=abre('2026-12-07');comPlano(p);const per=()=>[...p.d.querySelectorAll('#fDicas tr[data-ini]')].map(r=>{const m=/(\d{2})\/(\d{2})\/(\d{4}) a (\d{2})\/(\d{2})\/(\d{4})/.exec(r.textContent);return fDiasT({ini:m[3]+'-'+m[2]+'-'+m[1],fim:m[6]+'-'+m[5]+'-'+m[4]})});
  const antes=per();entDig(p,'fDigDias','6');const seis=per(),nota=p.T('fDicas'),sel=p.d.getElementById('fDicaDur').value;entDig(p,'fDigDias','');const volta=per();
  const ok=antes.length>=1&&antes.every(x=>x===30)&&seis.length>=3&&seis.every(x=>x===6)&&/Usando os 6 dias que você digitou/.test(nota)&&sel==='6'&&volta.every(x=>x===30);
  return {ok,obs:`antes: ${antes.join(',')} dias · com 6: ${seis.join(',')} · seletor: ${sel} · limpo: ${volta.join(',')}`}});

caso('Férias — melhores datas','Estudando com a quantidade digitada (7): clicar em vários dias do calendário só troca o início e destaca os 7 dias; não marca nada, não entra no modo "último dia" e não apaga a quantidade; dia vedado diz o motivo',()=>{
  const p=abre('2026-12-07');comPlano(p);entDig(p,'fDigDias','7');const dica=()=>p.d.querySelector('#fMesCard > p.msg').textContent.replace(/\s+/g,' ');
  vaiMes(p,'2027-01');clica(p,'#fMesCard [data-d="2027-01-11"]');const a=dica(),da=[...p.d.querySelectorAll('#fMesCard .fdig')].map(b=>b.dataset.d.slice(5)).join(',');
  clica(p,'#fMesCard [data-d="2027-01-13"]');const b=dica(),q1=p.d.getElementById('fDigDias').value,ini1=p.d.getElementById('fDigIni').value;
  clica(p,'#fMesCard [data-d="2027-01-15"]');const c=dica(),botao=!!p.d.getElementById('fDigMarcar2');
  clica(p,'#fMesCard [data-d="2027-01-18"]');const q2=p.d.getElementById('fDigDias').value,tit=(p.d.querySelector('#fDicaMesBox h4')||{textContent:''}).textContent;
  const ok=/Estudando 11\/01\/2027 a 17\/01\/2027, 7 dias\. Pode ser marcado/.test(a)&&da==='01-11,01-12,01-13,01-14,01-15,01-16,01-17'&&/Estudando 13\/01\/2027 a 19\/01\/2027/.test(b)&&q1==='7'&&ini1==='2027-01-13'
    &&/Não dá para marcar/.test(c)&&!botao&&q2==='7'&&/— 7 dias/.test(tit)&&planoDig(p).length===0&&!/Agora clique no último dia/.test(a+b+c);
  return {ok,obs:`1º clique: ${a.slice(0,60)}… · 2º: ${b.slice(0,45)}… · sexta 15/01: ${c.slice(0,70)}… · quantidade depois de 4 cliques: "${q2}" · dica: ${tit} · períodos marcados: ${planoDig(p).length}`}});
caso('Férias — melhores datas','Sem quantidade digitada, o calendário continua nos dois cliques (primeiro e último dia); marcar por dois cliques não apaga uma quantidade digitada depois',()=>{
  const p=abre('2026-12-07');comPlano(p);vaiMes(p,'2027-02');clica(p,'#fMesCard [data-d="2027-02-01"]');const modo=/Agora clique no último dia/.test(p.T('fMesCard'));
  vaiMes(p,'2027-03');clica(p,'#fMesCard [data-d="2027-03-02"]');const marcou=planoDig(p).includes('2027-02-01..2027-03-02:planejado');
  return {ok:modo&&marcou,obs:`modo dois cliques: ${modo} · marcou 30 dias: ${marcou}`}});

caso('Férias — período concessivo','O seletor mostra o período concessivo com as datas e o aquisitivo; o calendário e as setas ficam só nos meses desse período; período quitado sai da escolha; a tela não usa "ciclo"',()=>{
  const p=abre('2026-12-07');comPlano(p,'2013-07-31');const f=p.w.cartinhasTeste.fer.estado();
  f.ciclos['2025-07-31']={direito:30,direitoInformado:false,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:true,periodos:[{id:'x1',ini:'2026-09-21',fim:'2026-10-20',estado:'usufruido',origem:'digitado',confirmado:true}]};V(p).render();
  const ops=[...p.d.querySelectorAll('#fFoco option')].map(o=>o.textContent),rot=p.d.querySelector('label.fcampo:has(#fFoco)').firstChild.textContent;
  const card=p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo]:not([hidden])'),h3=card.querySelector('h3').textContent,sub=card.querySelector('p.msg').textContent;
  const meses=()=>[...p.d.querySelectorAll('#fMesCard .f-mes h4')].map(h=>h.textContent).join(' | ');const ini=meses(),voltar=p.d.getElementById('fMesAnt').disabled;
  let fim='';for(let i=0;i<20&&!p.d.getElementById('fMesProx').disabled;i++){clica(p,'#fMesProx');fim=meses()}
  entDig(p,'fDigDias','7');const lista=[...p.d.querySelectorAll('#fDigSug tr[data-mes]')].map(r=>r.dataset.mes),texto=p.T('ferias');
  const ok=rot==='Período concessivo'&&ops.length===1&&ops[0]==='31/07/2027 a 30/07/2028 · aquisitivo 2026/2027'&&h3==='Período concessivo: 31/07/2027 a 30/07/2028'
    &&/Referente ao Período aquisitivo 2026\/2027, de 31\/07\/2026 a 30\/07\/2027, que ainda está correndo, com 30 dias de direito/.test(sub)
    &&ini==='Julho de 2027 | Agosto de 2027'&&voltar&&fim==='Julho de 2028'&&lista.length>=11&&lista.every(m=>m>='2027-07'&&m<='2028-07')&&!/\bciclo\b|\bgozo\b/i.test(texto);
  return {ok,obs:`seletor "${rot}": ${ops.join(' || ')} · cartão: ${h3} · calendário de ${ini} até ${fim} · lista de ${lista[0]} a ${lista[lista.length-1]} · "ciclo" ou "gozo" na tela: ${/\bciclo\b|\bgozo\b/i.test(texto)}`}});
caso('Férias — período concessivo','Depois de marcar todos os dias, a tela continua no período concessivo marcado (não pula para o seguinte) e o período marcado segue à vista',()=>{
  const p=abre('2026-12-07');comPlano(p);const antes=p.d.getElementById('fFoco').value;entDig(p,'fDigIni','2027-02-01');entDig(p,'fDigDias','30');clica(p,'#fDigMarcar');
  const depois=p.d.getElementById('fFoco').value,dia=!!p.d.querySelector('#fMesCard [data-d="2027-02-10"].p-planejado');
  return {ok:antes===depois&&dia,obs:`período aberto antes: ${antes} · depois de marcar 30 dias: ${depois} · dia marcado visível: ${dia}`}});
caso('Férias — abono','Venda de dias só de um terço do direito: o seletor oferece nenhum ou 10 dias; marcar 20 oferece vender 10; marcar 25 não oferece vender 5',()=>{
  const p=abre('2026-12-07');comPlano(p);const ops=[...p.d.querySelectorAll('#fPainel-historico .f-ciclos [data-ciclo]:not([hidden]) select[data-fc="abono"] option')].map(o=>o.textContent).join(' | ');
  marca(p,'2027-01-11','2027-01-30');const b20=[...p.d.querySelectorAll('[data-fajuste]')].map(b=>b.textContent);
  const q=abre('2026-12-07');comPlano(q);marca(q,'2027-01-11','2027-02-04');const b25=[...q.d.querySelectorAll('[data-fajuste]')].map(b=>b.textContent);
  const ok=ops==='não informado | nenhum | 10 dias (um terço do direito)'&&b20.some(t=>/vender 10/.test(t))&&!b25.some(t=>/vender/.test(t))&&b25.some(t=>/dividir/.test(t));
  return {ok,obs:`seletor: ${ops} · 20 dias: ${b20.join(' / ')} · 25 dias: ${b25.join(' / ')}`}});

caso('Férias — e-mail','O e-mail para o chefe abre para o período que está na tela e já traz as escolhas de Opções e direitos (vender, 13º nas férias, adiantamento), mesmo com outro período já quitado',()=>{
  const p=abre('2026-12-07');comPlano(p,'2013-07-31');const f=p.w.cartinhasTeste.fer.estado();
  f.ciclos['2025-07-31']={direito:30,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:true,periodos:[{id:'x1',ini:'2026-09-21',fim:'2026-10-20',estado:'usufruido',origem:'digitado',confirmado:true}]};V(p).render();
  const k=p.d.querySelector('#fPainel-historico .f-ciclos [data-ciclo]:not([hidden])').dataset.ciclo;
  campoCiclo(p,k,'data-fo','abono.estado','pretendo');campoCiclo(p,k,'data-fo','decimo.escolha','ferias');campoCiclo(p,k,'data-fo','adiantamento.escolha','sim');
  clica(p,'#fAba-pedido');
  const E=p.w.cartinhasTeste.fer.email?p.w.cartinhasTeste.fer.email():null,marc=n=>{const r=[...p.d.querySelectorAll(`#fEmail input[data-fe="${n}"]`)].find(x=>x.checked);return r?r.value:''};
  const ab=marc('abono'),de=marc('decimo'),ad=marc('adiant');
  return {ok:k==='2026-07-31'&&ab==='sim'&&de==='sim'&&ad==='sim',obs:`período na tela: ${k} · no e-mail: vender ${ab} · 13º nas férias ${de} · adiantamento ${ad}`}});

caso('Férias — calendário','O título do calendário mostra só o mês da esquerda, com largura fixa, para as setas ficarem no mesmo lugar ao passar os meses',()=>{
  const p=abre('2026-12-07');comPlano(p);const tit=()=>p.d.querySelector('#fMesCard .fmesnav b').textContent;const a=tit();clica(p,'#fMesProx');const b=tit();
  const css=/.fmesnav b{[^}]*width:190px;flex:none[^}]*white-space:nowrap/.test(BASE);
  return {ok:a==='Dezembro de 2026'&&b==='Janeiro de 2027'&&css,obs:`título: ${a} → ${b} · largura fixa no estilo: ${css}`}});

caso('Férias — e-mail','O e-mail sai em blocos numerados, como a tela: 1. período (com aquisitivo e concessivo), 2. o que estou pedindo (um item por linha, com SIM, NÃO ou A DECIDIR), 3. o que peço confirmar',()=>{
  const p=abre('2026-12-07');comPlano(p);concorda(p);marca(p,'2027-01-11','2027-01-18');clica(p,'#fAba-pedido');
  radioEm(p,'abono','sim');radioEm(p,'decimo','nao');radioEm(p,'adiant','sim');selEm(p,'parcelas','1');clica(p,'[data-fx="gerar"]');const c=corpo(p),L=c.split('\n');
  const i1=L.indexOf('1. PERÍODO DE FÉRIAS'),i2=L.indexOf('2. O QUE ESTOU PEDINDO'),i3=L.indexOf('3. O QUE PEÇO CONFIRMAR');
  const ok=L[0]==='Olá,'&&i1>0&&i2>i1&&i3>i2&&L[i1+1]==='- 11/01/2027 a 18/01/2027 (8 dias corridos)'&&/^Período aquisitivo: 15\/03\/2025 a 14\/03\/2026\. Período concessivo: 15\/03\/2026 a 14\/03\/2027\.$/.test(L[i2-2])
    &&/^- Abono pecuniário \(venda de dias\): SIM\. Solicito a conversão de 10 dias/.test(L[i2+1])&&/^- 13º nas férias: NÃO\./.test(L[i2+2])&&/^- Adiantamento de férias: SIM, com devolução em 1 parcela, conforme a regra aplicável\.$/.test(L[i2+3])
    &&/^- A disponibilidade das datas/.test(L[i3+1])&&L[L.length-1]==='[Nome]'&&!/\bciclo\b/i.test(c);
  return {ok,obs:`blocos nas linhas ${i1}, ${i2}, ${i3} · período: ${L[i1+1]} · pedidos: ${L.slice(i2+1,i2+4).map(x=>x.slice(0,34)).join(' / ')}`}});

caso('Férias — histórico','O Histórico mostra também as programações (planejado), com Apagar em cada uma; apagar por lá tira o período do plano',()=>{
  const p=abre('2026-12-07');comPlano(p);concorda(p);marca(p,'2027-01-11','2027-01-18');marca(p,'2027-02-08','2027-02-21');
  const linhas=()=>[...p.d.querySelectorAll('#fPainel-historico tr[data-pid]')].map(r=>r.textContent.replace(/\s+/g,' ').slice(0,40));const antes=linhas();
  const r=p.d.querySelector('#fPainel-historico tr[data-pid]');r.querySelector('[data-pa="apagar"]').click();
  const depois=linhas(),plano=planoDig(p);
  return {ok:antes.length===2&&antes.every(x=>/planejado/.test(x))&&depois.length===1&&plano.length===1&&plano[0].startsWith('2027-02-08'),obs:`antes: ${antes.join(' | ')} · depois de apagar a primeira: ${depois.join(' | ')}`}});
caso('Férias — histórico','"Limpar as programações" pede confirmação e apaga só os planejados: o período aprovado fica; Cancelar não apaga nada',()=>{
  const p=abre('2026-12-07');comPlano(p);concorda(p);marca(p,'2027-01-11','2027-01-18');marca(p,'2027-02-08','2027-02-21');
  poePeriodo(p,'2025-03-15',{ini:'2026-12-14',fim:'2026-12-18',estado:'aprovado'});V(p).render();
  const bt=()=>p.d.querySelector('#fPainel-historico [data-flimpa]');bt().click();const pede=bt().textContent,n1=planoDig(p).length;
  p.d.querySelector('#fPainel-historico [data-flimpa-nao]').click();const n2=planoDig(p).length,voltou=bt().textContent;
  bt().click();bt().click();const fim=planoDig(p),some=!p.d.querySelector('#fPainel-historico [data-flimpa]');
  const ok=/Confirmar: apagar 2 programações/.test(pede)&&n1===3&&n2===3&&voltou==='Limpar as programações'&&fim.length===1&&/aprovado/.test(fim[0])&&some;
  return {ok,obs:`pedido de confirmação: ${pede} · depois de cancelar: ${n2} períodos · depois de limpar: ${fim.join(', ')} · botão some sem programações: ${some}`}});

// ---------- DICA DE OURO (07/12/2026): todos os cenários, o que rende mais dias fora por dia de férias ----------
const respOuro=(p,v,dv)=>{for(const [g,val] of [['v',v],['d',dv]]){const r=val&&p.d.querySelector(`#fOuro input[data-ouro${g}="${val}"]`);if(r){r.checked=true;r.dispatchEvent(new p.w.Event('change',{bubbles:true}))}}};
const ouro=p=>[...p.d.querySelectorAll('#fOuro tr[data-cen]')].map(r=>{const c=r.querySelectorAll('td');return {rot:c[0].textContent.replace(/\s+/g,' ').trim(),dias:+c[2].textContent,fora:+c[3].textContent,rende:+c[4].textContent.replace(',','.')}});
caso('Férias — Dica de Ouro','O card aparece na aba Planejar, fechado; calcular não grava nada e mostra os cenários de 1, 2 e 3 períodos, do que mais rende ao que menos rende; o ouro é o de mais dias fora por dia de férias',()=>{
  const p=abre('2026-12-07');comPlano(p);const fechado=!!p.d.getElementById('fOuroCalc')&&p.d.getElementById('fOuroCalc').disabled&&!p.d.querySelector('#fOuro tr[data-cen]');const antes=retratoDados(p);
  respOuro(p,'tanto','tanto');clica(p,'#fOuroCalc');const L=ouro(p),igual=retratoDados(p)===antes,topo=p.T('fOuro');
  const ordem=L.every((x,i)=>!i||L[i-1].rende>=x.rende),conta=L.every(x=>x.dias===30&&x.fora>x.dias&&Math.abs(x.rende-x.fora/x.dias)<0.006);
  const ok=fechado&&igual&&L.length>=2&&ordem&&conta&&/ouro/.test(L[0].rot)&&new RegExp(L[0].fora+' dias fora usando 30 dias de férias').test(topo)&&L.some(x=>/de uma vez/.test(x.rot))&&L.some(x=>/em [23] períodos/.test(x.rot));
  return {ok,obs:L.map(x=>`${x.rot}: ${x.fora} fora (${x.rende})`).join(' · ')+` · nada gravado ao calcular: ${igual}`}});
caso('Férias — Dica de Ouro','Com o período aquisitivo ainda correndo, entram os cenários "Vendendo 10 dias" (20 dias de férias, no máximo 2 períodos); marcar um deles registra a venda, a concordância e os períodos, que somam 20 dias',()=>{
  const p=abre('2026-12-07');comPlano(p,'2013-07-31');const f=p.w.cartinhasTeste.fer.estado();
  f.ciclos['2025-07-31']={direito:30,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:true,periodos:[{id:'x1',ini:'2026-09-21',fim:'2026-10-20',estado:'usufruido',origem:'digitado',confirmado:true}]};V(p).render();
  respOuro(p,'tanto','tanto');clica(p,'#fOuroCalc');const L=ouro(p),iv=L.findIndex(x=>/Vendendo 10 dias · em 2 períodos/.test(x.rot)),vend=L.filter(x=>/Vendendo/.test(x.rot));
  if(iv<0)return {ok:false,obs:'sem o cenário de venda em 2 períodos: '+L.map(x=>x.rot).join(' | ')};
  clica(p,`#fOuro [data-ouro="${iv}"]`);const c=cicloDe(p,'2026-07-31'),soma=(c.periodos||[]).reduce((a,x)=>a+fDiasT(x),0);
  const ok=vend.length>=1&&vend.every(x=>x.dias===20&&!/em 3 períodos/.test(x.rot))&&L.some(x=>/Sem vender dias · em 3 períodos/.test(x.rot))&&c.abono===10&&c.abonoInformado===true&&c.concordaFracionar===true&&(c.periodos||[]).length===2&&soma===20;
  return {ok,obs:`cenários: ${L.map(x=>x.rot.replace(' ouro','')+' '+x.fora).join(' | ')} · marcado: venda ${c.abono}, concordância ${c.concordaFracionar}, ${(c.periodos||[]).length} períodos somando ${soma} dias`}});
caso('Férias — Dica de Ouro','Marcar a dica de ouro cria os períodos pelas regras de sempre e zera os dias livres; depois o card diz que não há mais dias a planejar',()=>{
  const p=abre('2026-12-07');comPlano(p);respOuro(p,'tanto','tanto');clica(p,'#fOuroCalc');const L=ouro(p);clica(p,'#fOuro [data-ouro="0"]');
  const c=cicloDe(p,'2025-03-15'),soma=(c.periodos||[]).reduce((a,x)=>a+fDiasT(x),0),depois=p.T('fOuro');
  return {ok:soma===30&&(c.periodos||[]).every(x=>x.estado==='planejado')&&/Não há dias livres para planejar/.test(depois),obs:`ouro: ${L[0].rot} · marcados ${(c.periodos||[]).length} períodos somando ${soma} dias · card depois: ${depois.slice(0,70)}`}});

caso('Férias — Dica de Ouro','Duas perguntas na ordem: 1. vai vender dias, 2. como tirar os dias que sobram; só calcula com as duas respondidas; vender limita a 2 períodos; cada resposta muda o ouro; responder não grava nada',()=>{
  const p=abre('2026-12-07');comPlano(p,'2013-07-31');const f=p.w.cartinhasTeste.fer.estado();
  f.ciclos['2025-07-31']={direito:30,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:true,periodos:[{id:'x1',ini:'2026-09-21',fim:'2026-10-20',estado:'usufruido',origem:'digitado',confirmado:true}]};V(p).render();
  const antes=retratoDados(p),leg=()=>[...p.d.querySelectorAll('#fOuro legend')].map(l=>l.textContent),ops=g=>[...p.d.querySelectorAll(`#fOuro input[name="ouro-${g}"]`)].map(r=>r.parentElement.textContent.trim());
  const l0=leg(),v0=ops('v'),travado=p.d.getElementById('fOuroCalc').disabled;
  respOuro(p,'sim','');const l1=leg(),d1=ops('d'),ainda=p.d.getElementById('fOuroCalc').disabled;
  respOuro(p,'','2');const pronto=!p.d.getElementById('fOuroCalc').disabled;clica(p,'#fOuroCalc');const venda2=ouro(p),topoV=p.T('fOuro');
  respOuro(p,'nao','');const d2=ops('d');respOuro(p,'','3');const sem3=ouro(p),topoS=p.T('fOuro');
  respOuro(p,'tanto','tanto');const todos=ouro(p),igual=retratoDados(p)===antes;
  const ok=/^1\. Vai vender dias/.test(l0[0])&&/^2\. Como quer tirar/.test(l0[1])&&v0.length===3&&/vender 10 e tirar 20/.test(v0[1])&&travado&&ainda&&/os 20 dias/.test(l1[1])&&d1.length===3&&!d1.some(x=>/3 períodos/.test(x))&&pronto
    &&/20 dias de férias/.test(topoV)&&/Vendendo 10 dias · em 2 períodos/.test(topoV)&&d2.some(x=>/3 períodos/.test(x))&&/30 dias de férias/.test(topoS)&&/Sem vender dias · em 3 períodos/.test(topoS)&&todos.length===5&&igual;
  return {ok,obs:`perguntas: ${l0.join(' | ')} · sem respostas: botão desligado ${travado} · com venda: ${d1.join(' / ')} · venda+2: ${(/a dica de ouro[^.]*/.exec(topoV)||[''])[0].slice(0,60)} · sem venda+3: ${(/a dica de ouro[^.]*/.exec(topoS)||[''])[0].slice(0,60)} · tanto faz: ${todos.length} cenários · nada gravado: ${igual}`}});
caso('Férias — Dica de Ouro','O card lê o que já está marcado: com 8 dias planejados, a venda sai da conta (sobrariam 12, sem período de 14) e não há "em 3 períodos"; com 24 planejados, os 6 que faltam só cabem de uma vez e o botão já vem ligado',()=>{
  const p=abre('2026-12-07');comPlano(p,'2013-07-31');const f=p.w.cartinhasTeste.fer.estado(),ops=g=>[...p.d.querySelectorAll(`#fOuro input[name="ouro-${g}"]`)].map(r=>r.parentElement.textContent.trim());
  f.ciclos['2025-07-31']={direito:30,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:true,periodos:[{id:'x1',ini:'2026-09-21',fim:'2026-10-20',estado:'usufruido',origem:'digitado',confirmado:true}]};
  const poe=(ini,fim)=>{f.ciclos['2026-07-31']={direito:30,abono:0,abonoInformado:false,concordaFracionar:true,historicoConfirmado:true,periodos:[{id:'y1',ini,fim,estado:'planejado',origem:'digitado',confirmado:true}]};V(p).render()};
  poe('2027-08-30','2027-09-06');const t8=p.T('fOuro'),v8=ops('v'),d8=ops('d');
  poe('2027-08-30','2027-09-22');const t24=p.T('fOuro'),d24=ops('d'),ligado=!p.d.getElementById('fOuroCalc').disabled;clica(p,'#fOuroCalc');const topo=p.T('fOuro');
  const ok=/Você tem 22 dias a tirar/.test(t8)&&/8 planejados/.test(t8)&&v8.length===0&&/vender 10 dias deixaria 12/.test(t8)&&/apague antes a programação/.test(t8)&&d8.length===3&&!d8.some(x=>/3 períodos/.test(x))
    &&/Você tem 6 dias a tirar/.test(t24)&&/24 planejados/.test(t24)&&d24.length===1&&/De uma vez/.test(d24[0])&&ligado&&/usando 6 dias de férias/.test(topo);
  return {ok,obs:`8 planejados: ${(/Você tem[^.]*\.[^.]*\./.exec(t8)||[''])[0]} venda: ${v8.length} opções; divisão: ${d8.join(' / ')} · 24 planejados: ${(/Você tem[^.]*\./.exec(t24)||[''])[0]} divisão: ${d24.join(' / ')}; botão ligado: ${ligado}; ${(/a dica de ouro[^.]*/.exec(topo)||[''])[0].slice(0,70)}`}});

caso('Ajuda guardada','A Ajuda foi recortada da página: não há botão, janela, catálogo nem código dela; o recorte fica guardado em guardado/ajuda, ao lado da página publicada',()=>{const p=abre('2026-12-07');
  const naTela=['btnAjuda','ajudaPainel','ajudaCatalogo','ajudaBusca'].filter(id=>p.d.getElementById(id)),noCodigo=(BASE.match(/btnAjuda|ajudaPainel|ajudaCatalogo|buscaAjuda|mostraAjuda|\.ajuda-/g)||[]).length,ponte='ajuda' in p.w.cartinhasTeste;
  /* a pasta do recorte fica ao lado da página publicada; a versão pessoal não tem a pasta, e aí só a página é conferida */
  const pasta=require('path').join(require('path').dirname(require('path').resolve(ARQ)),'guardado','ajuda');let guard='sem a pasta guardado/ajuda ao lado',tem=true;
  if(fs.existsSync(require('path').join(require('path').dirname(require('path').resolve(ARQ)),'VERSOES.md'))){const faltam=['LEIA-ME.md','ajuda.js','ajuda.html','ajuda.css','ajuda-catalogo.json','ajuda.test.js','montar-ajuda.cjs'].filter(f=>!fs.existsSync(require('path').join(pasta,f)));tem=!faltam.length;guard=tem?'7 arquivos em guardado/ajuda':'faltam: '+faltam.join(', ')}
  return {ok:!naTela.length&&noCodigo===0&&!ponte&&tem,obs:`na tela: ${naTela.join(', ')||'nada'} · sobras do código da Ajuda na página: ${noCodigo} · recorte: ${guard}`}});

caso('Férias — layout','Topo fixo e quatro abas na ordem do caminho (Comparar datas, Planejar, Pedido à chefia, Meus períodos); Configurações e cópia é botão no topo; cada bloco antigo continua na tela, no lugar novo',()=>{
  const p=abre('2026-12-07');comPlano(p);const vis=id=>{const e=p.d.getElementById(id);return !!e&&!e.closest('[hidden]')},em=(sel,aba)=>{const e=p.d.querySelector(sel);return !!e&&!!e.closest('#fPainel-'+aba)};
  const abas=[...p.d.querySelectorAll('.f-abas button')].map(b=>b.textContent.replace(/\s*\d+$/,'').trim()),cfg=p.d.querySelector('.f-topo #fAba-config'),resumo=p.T('fResumo');
  const lugares={'Escolha as datas':em('#fMarcar','planejar'),'quantidade':em('#fDigDias','planejar'),'calendário':em('#fMesCard','planejar'),'Dica de Ouro':em('#fOuro','comparar'),'dicas mês a mês':em('#fDicas','comparar'),'melhor combinação':em('#fMelhor','comparar'),
    'cartão do período':em('.f-ciclos [data-ciclo]','historico'),'venda e divisão':em('.f-ciclos select[data-fc="abono"]','historico')&&em('.f-ciclos input[data-fc="concorda"]','historico'),'histórico':em('#fUsAbrir','historico'),
    'opções e direitos':em('[data-opc]','pedido'),'e-mail':!!p.d.querySelector('#fPainel-pedido #fEmail'),'cópia':em('#fCopia','config'),'prazo no topo, antes das abas':!!p.d.getElementById('fFaixa')&&!p.d.getElementById('fFaixa').closest('.f-painel')&&!!(p.d.getElementById('fFaixa').compareDocumentPosition(p.d.querySelector('.f-abas'))&p.w.Node.DOCUMENT_POSITION_FOLLOWING)};
  const faltam=Object.entries(lugares).filter(([,v])=>!v).map(([k])=>k);
  clica(p,'.f-resumo [data-faba="historico"]');const saldo=vis('fUsAbrir')&&!vis('fMesCard');clica(p,'#fAba-comparar');const comp=vis('fOuro')&&!vis('fMesCard');clica(p,'#fAba-pedido');const ped=vis('fPainel-pedido')&&!vis('fOuro');
  const ok=abas.join('|')==='Comparar datas|Planejar|Pedido à chefia|Meus períodos'&&!!cfg&&/\d+ dias? livres?/.test(resumo)&&/planejados/.test(resumo)&&!faltam.length&&saldo&&comp&&ped;
  return {ok,obs:`abas: ${abas.join(' | ')} · configurações no topo: ${!!cfg} · resumo: ${resumo.slice(0,70)} · fora do lugar: ${faltam.join(', ')||'nada'} · Ver saldo completo abre Meus períodos: ${saldo} · Comparar: ${comp} · Pedido: ${ped}`}});
caso('Férias — layout','Marcar pela Dica de Ouro em Comparar datas volta a Planejar, com o calendário e a confirmação à vista',()=>{
  const p=abre('2026-12-07');comPlano(p);clica(p,'#fAba-comparar');respOuro(p,'','tanto');clica(p,'#fOuroCalc');clica(p,'#fOuro [data-ouro="0"]');
  const vis=id=>{const e=p.d.getElementById(id);return !!e&&!e.closest('[hidden]')},conf=p.d.querySelector('#fPainel-planejar .fnat-ok');
  return {ok:vis('fMesCard')&&!vis('fOuro')&&!!conf&&planoDig(p).length>0,obs:`calendário à vista: ${vis('fMesCard')} · confirmação: ${conf?conf.textContent.replace(/\s+/g,' ').slice(0,60):'nenhuma'} · períodos marcados: ${planoDig(p).length}`}});

caso('Férias — layout','Com as férias do período programadas, sai a faixa verde: o aviso vira uma linha no resumo; as abas ficam em destaque',()=>{const p=abre();comPlano(p);const K='2025-03-15';
  const antes=!!p.d.querySelector('#ferias .ffaixa');
  poePeriodo(p,K,{ini:'2026-04-01',fim:'2026-04-30',estado:'aprovado'});const {q}=reabre(p);V(q).abre();
  const f=q.d.getElementById('fFaixa'),semFaixa=!q.d.querySelector('#ferias .ffaixa'),linha=!!f&&!!f.closest('.f-resumo')&&/estão programadas/.test(f.textContent);
  const css=[...q.d.querySelectorAll('style')].map(x=>x.textContent).join('');const abas=css.includes(".f-abas button[aria-pressed=true]{background:var(--bb);color:#fff");
  return {ok:antes&&semFaixa&&linha&&abas,obs:`faixa com dias a marcar: ${antes} · sem faixa com tudo programado: ${semFaixa} · linha no resumo: ${linha} (${f?f.textContent.trim().slice(0,70):'—'}) · aba ativa destacada: ${abas}`}});

caso('Férias — layout','Abre em Comparar datas; a faixa não tem mais o botão do e-mail; o e-mail fica em Pedido à chefia e recebe os períodos marcados, antes e depois de mexer nele (o período novo entra marcado e a escolha feita fica)',()=>{
  const p=abre();comPlano(p);const k='2025-03-15';const ciclo=p.d.getElementById('fFoco');ciclo.value=k;ciclo.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  const abre1=p.d.getElementById('fAba-comparar').getAttribute('aria-pressed')==='true'&&!p.d.getElementById('fPainel-comparar').hidden;
  const semBotao=!p.d.querySelector('#fFaixaDet [data-fx="email"]');
  clica(p,'#fAba-planejar');marca(p,'2027-01-04','2027-02-02');clica(p,'#fAba-pedido');
  const sel=()=>[...p.d.querySelectorAll('#fEmail [data-fe="sel"]:checked')].length;const um=sel();
  radioEm(p,'adiant','sim');poePeriodo(p,k,{id:'novo',ini:'2027-02-08',fim:'2027-02-12',estado:'planejado'});
  const dois=sel(),manteve=!!p.d.querySelector('#fEmail input[data-fe="adiant"][value="sim"]:checked');
  return {ok:abre1&&semBotao&&um===1&&dois===2&&manteve,obs:`abre em Comparar datas: ${abre1} · faixa sem botão de e-mail: ${semBotao} · no e-mail: ${um} período, depois ${dois} · escolha mantida: ${manteve}`}});

// ---------- AUDITORIA DE 08/12/2026 (3.1.1) ----------
caso('Férias — auditoria 3.1.1','Quantidade inválida (31, 0, 2.5) não vira marcação: clicar no calendário ou dar Enter não grava nada e diz como corrigir; com o campo vazio, marca pelo primeiro e último dia; com 5, o clique é só estudo',()=>{
  const p=abre();comPlano(p);clica(p,'#fAba-planejar');const res=[];
  for(const v of ['31','0','2.5']){digita(p,'fDigDias',v);marca(p,'2027-01-04','2027-02-02');const i=p.d.getElementById('fDigDias');
    i.dispatchEvent(new p.w.KeyboardEvent('keydown',{key:'Enter',bubbles:true}));res.push({v,n:periodosPlano(p).length,msg:/Nada foi marcado: a quantidade de dias vai de 1 a 30/.test(p.T('ferias'))||/A quantidade vai de 1 a 30 dias, em número inteiro/.test(p.T('ferias'))})}
  const livre=/30 dias? livres?|30 livres/.test(p.T('ferias'));
  digita(p,'fDigDias','5');marca(p,'2027-01-04','2027-02-02');const estudo=periodosPlano(p).length;
  digita(p,'fDigDias','');marca(p,'2027-01-04','2027-02-02');const vazio=periodosPlano(p).includes('2027-01-04..2027-02-02:planejado');
  const ok=res.every(x=>x.n===0&&x.msg)&&estudo===0&&vazio;
  return {ok,obs:res.map(x=>x.v+': '+x.n+' períodos, aviso '+x.msg).join(' · ')+' · com 5: '+estudo+' marcados · campo vazio: marcou '+vazio}});
caso('Férias — auditoria 3.1.1','"Não solicitar antecipações" como primeira ação vale: 13º e adiantamento em NÃO no resumo e no rascunho, também depois de trocar de aba, e o abono fica',()=>{
  const p=abre();comPlano(p);campoCiclo(p,'2025-03-15','data-fc','abono','10');const k=p.d.getElementById('fFoco');k.value='2025-03-15';k.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  clica(p,'#fAba-planejar');marca(p,'2027-01-04','2027-01-23');clica(p,'#fAba-pedido');clica(p,'[data-fx="nao-antecipa-email"]');
  clica(p,'#fAba-planejar');clica(p,'#fAba-pedido');
  const r=k2=>!!p.d.querySelector('#fEmail input[data-fe="'+k2+'"][value="nao"]:checked'),res=p.T('fEmail');
  clica(p,'[data-fx="gerar"]');const c=corpo(p);
  const ok=r('decimo')&&r('adiant')&&/13º nas férias: não quero/.test(res)&&/adiantamento: não quero/.test(res)&&/não solicito a antecipação da primeira parcela do 13º nas férias nem o adiantamento de férias/.test(c)&&/conversão de 10 dias em abono/.test(c)&&!/A DECIDIR/.test(c);
  return {ok,obs:'13º não: '+r('decimo')+' · adiantamento não: '+r('adiant')+' · rascunho: '+((c.match(/- 13º[^\n]*/)||['—'])[0]).slice(0,90)}});
caso('Férias — auditoria 3.1.1','O e-mail oferece a mesma venda que o plano: com direito de 30, só 10 dias; um valor antigo registrado aparece "a confirmar" e o rascunho pede a confirmação',()=>{
  const p=abre();comPlano(p);const k=p.d.getElementById('fFoco');k.value='2025-03-15';k.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  clica(p,'#fAba-pedido');radioEm(p,'abono','sim');const ops=()=>[...p.d.querySelectorAll('#fEmail [data-fe="abonoDias"] option')].map(o=>o.value);const o1=ops();
  clica(p,'[data-fx="gerar"]');const c1=corpo(p);
  const q=abre();comPlano(q);poeAbono(q,'2025-03-15',12);const kq=q.d.getElementById('fFoco');kq.value='2025-03-15';kq.dispatchEvent(new q.w.Event('change',{bubbles:true}));
  clica(q,'#fAba-pedido');const o2=[...q.d.querySelectorAll('#fEmail [data-fe="abonoDias"] option')].map(o=>o.textContent);clica(q,'[data-fx="gerar"]');const c2=corpo(q);
  const ok=o1.join()==='10'&&/conversão de 10 dias em abono/.test(c1)&&o2.length===2&&/10 dias \(um terço do direito\)/.test(o2[0])&&/12 dias \(a confirmar\)/.test(o2[1])&&/venda de 12 dias, diferente de um terço do direito \(10 dias\): peço que me confirme/.test(c2);
  return {ok,obs:'opções com direito 30: '+o1.join('/')+' · com 12 registrados: '+o2.join(' / ')+' · rascunho: '+((c2.match(/- Abono[^\n]*/)||['—'])[0]).slice(0,110)}});
caso('Férias — auditoria 3.1.1','Rascunho editado fica guardado por período aquisitivo: trocar o período concessivo e voltar recupera o texto, e ele não aparece no outro',()=>{
  const p=abre();comPlano(p);const k=p.d.getElementById('fFoco'),troca=v=>{const x=p.d.getElementById('fFoco');x.value=v;x.dispatchEvent(new p.w.Event('change',{bubbles:true}))};
  troca('2025-03-15');clica(p,'#fAba-pedido');radioEm(p,'adiant','sim');clica(p,'[data-fx="gerar"]');
  const t=p.d.getElementById('fEmCorpo');t.value='TEXTO DE TESTE DA AUDITORIA';t.dispatchEvent(new p.w.Event('input',{bubbles:true}));
  troca('2026-03-15');const outro=p.T('fEmail'),vazou=/TEXTO DE TESTE/.test(outro)||/TEXTO DE TESTE/.test(corpo(p));
  troca('2025-03-15');const volta=corpo(p),esc=!!p.d.querySelector('#fEmail input[data-fe="adiant"][value="sim"]:checked');
  const ok=!vazou&&volta==='TEXTO DE TESTE DA AUDITORIA'&&esc&&!!p.d.querySelector('[data-fx="email-fecha"]');
  return {ok,obs:'no outro período: '+(vazou?'VAZOU':'não aparece')+' · de volta: '+(volta||'(vazio)').slice(0,40)+' · escolha do adiantamento mantida: '+esc}});
caso('Férias — auditoria 3.1.1','Com 10 dias já vendidos, a Dica de Ouro diz "10 dias já vendidos · sem venda adicional" no destaque e na tabela, com os 20 dias que sobram; sem venda, continua "Sem vender dias"',()=>{
  const p=abre('2026-12-07');comPlano(p);poeAbono(p,'2025-03-15',10);const k=p.d.getElementById('fFoco');k.value='2025-03-15';k.dispatchEvent(new p.w.Event('change',{bubbles:true}));
  respOuro(p,'','tanto');clica(p,'#fOuroCalc');const L=ouro(p),topo=p.T('fOuro');
  const ok=L.length>=1&&L.every(x=>/^10 dias já vendidos · sem venda adicional/.test(x.rot)&&x.dias===20)&&/10 dias já vendidos · sem venda adicional/.test(topo)&&!/Sem vender dias/.test(topo)&&/usando 20 dias de férias/.test(topo);
  return {ok,obs:L.map(x=>x.rot.replace(' ouro','')+' ('+x.dias+')').join(' | ')}});

// ---------- SAÍDA ----------
(async()=>{
for(const {id,grupo,nome,fn} of CASOS){
  let r;
  try{r=await fn()}catch(e){r={ok:false,obs:'ERRO: '+e.message}}
  R.push({id,grupo,nome,...r});
  /* Deixa os callbacks do caso terminarem e libera o documento e seus relógios. */
  await new Promise(setImmediate);
  for(const fecha of JANELAS.splice(0))fecha();
}
const fal=R.filter(r=>!r.ok&&!r.aviso),av=R.filter(r=>!r.ok&&r.aviso),ok=R.filter(r=>r.ok);
for(const r of R)console.log(`${r.ok?'PASSOU ':r.aviso?'ATENÇÃO':'FALHOU '} #${String(r.id).padStart(2,'0')} [${r.grupo}] ${r.nome} — ${r.obs}`);
console.log(`\nTotal: ${R.length} · passou ${ok.length} · falhou ${fal.length} · atenção ${av.length}`);
fs.writeFileSync(require('path').join(__dirname,'resultado.json'),JSON.stringify(R,null,1));
if(fal.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
