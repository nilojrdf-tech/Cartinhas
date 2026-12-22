/* GERADO por app/montar-ferias.cjs a partir de index.html. NAO EDITAR A MAO:
   a proxima montagem apaga qualquer mudanca feita aqui. Para mudar uma regra de ferias, mude o
   trecho marcado com FERIAS-MOTOR no index.html e rode "node montar-ferias.cjs" de novo.

   O motor e o mesmo codigo que a pagina executa. Aqui ele vive dentro de criaMotor(ctx), que cria
   um motor por pedido e por conta: nada fica guardado entre chamadas. So o servidor usa este arquivo. */

export const VERSAO_MOTOR = '14b8e075ca9b';

/* ---- ajudantes puros (fora da fabrica) ---- */
/* index.html:403 */
const toM=t=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(t).trim());return m&&+m[1]<24&&+m[2]<60?+m[1]*60+ +m[2]:null};

/* index.html:406 */
const dur=t=>{t=String(t||'').trim().toLowerCase().replace(/\s/g,'').replace(/^[+]/,'');if(!t)return null;let m;
  if(m=/^(\d{1,3}):(\d{2})$/.exec(t))return +m[1]*60+ +m[2];
  if(m=/^(\d{1,2})h(\d{1,2})?(?:m|min)?$/.exec(t))return +m[1]*60+(+m[2]||0);
  if(m=/^(\d{1,3})(?:m|min)$/.exec(t))return +m[1];
  if(m=/^(\d{1,2})[,.](\d{1,2})$/.exec(t))return Math.round(parseFloat(m[1]+'.'+m[2])*60);
  if((m=/^(\d{2})(\d{2})$/.exec(t))&&+m[2]<60)return +m[1]*60+ +m[2];
  if(m=/^(\d{1,3})$/.exec(t))return +m[1]<=12?+m[1]*60:+m[1];
  return null};

/* index.html:418 */
const comDoisPontos=s=>String(s??'').replace(/(?<![:\d])\d+(?![:\d])/g,d=>
  d.length<=2?d.padStart(2,'0')+':00':
  d.length===3?'0'+d[0]+':'+d.slice(1):
  d.length%4?d:
  d.match(/\d{4}/g).map(p=>p.slice(0,2)+':'+p.slice(2)).join(' '));

/* index.html:425 */
const parseList=s=>(comDoisPontos(s).match(/\d{1,2}:\d{2}/g)||[]).map(toM).filter(v=>v!=null);

/* index.html:442 */
const iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');

/* index.html:444 */
const br=s=>s.slice(8)+'/'+s.slice(5,7)+'/'+s.slice(0,4);

/* index.html:448 */
function pascoa(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da,12)}

/* index.html:449 */
function sextaSanta(y){const p=pascoa(y);p.setDate(p.getDate()-2);return iso(p)}

/* index.html:459 */
const nomeMes=ym=>new Date(ym+'-15T12:00').toLocaleDateString('pt-BR',{month:'long',year:'numeric'});

/* index.html:2058 */
const EST_OP=[['decidir','a decidir'],['pretendo','pretendo solicitar'],['solicitado','solicitação informada'],['confirmado','confirmação informada']];

/* index.html:2059 */
const ESCOLHA_DECIMO=['decidir','ferias','fora'],ESCOLHA_ADIANT=['decidir','sim','nao'];

/* index.html:2069 */
function validaOpcoes(o){if(typeof o!=='object'||Array.isArray(o)||!o)return 'opções fora do formato';
  const est=x=>x==null||EST_OP.some(e=>e[0]===x);
  if(o.abono&&(!est(o.abono.estado)||(o.abono.dias!=null&&!Number.isInteger(o.abono.dias))))return 'opção de abono fora do formato';
  if(o.decimo&&(!ESCOLHA_DECIMO.includes(o.decimo.escolha||'decidir')||!est(o.decimo.estado)||(o.decimo.ano!=null&&!Number.isInteger(o.decimo.ano))||(o.decimo.periodo!=null&&typeof o.decimo.periodo!=='string')))return 'opção do 13º fora do formato';
  const ad=o.adiantamento;
  if(ad&&(!ESCOLHA_ADIANT.includes(ad.escolha||'decidir')||!est(ad.estado)||(ad.parcelas!=null&&!(Number.isInteger(ad.parcelas)&&ad.parcelas>=1&&ad.parcelas<=5))||(ad.periodo!=null&&typeof ad.periodo!=='string')))return 'opção de adiantamento fora do formato';
  return null}

/* ctx = { ferias, months, cur, days, hoje, dispensas }
     ferias    o plano de ferias da conta (o documento "ferias"); nunca e alterado pelo motor
     months    os meses do ponto da conta ({ 'AAAA-MM': { days, meta } }); o motor le as faltas deles
     hoje      'AAAA-MM-DD', a data de hoje que vale para este pedido (America/Sao_Paulo)
     dispensas { 'AAAA-MM-DD': texto }, dias de dispensa da conta (opcional) */
export function criaMotor(ctx) {
  ctx = ctx || {};
  let ferias = ctx.ferias == null ? null : ctx.ferias;
  let months = ctx.months || {};
  let cur = ctx.cur || null;
  let days = ctx.days || [];
  let todayISO = ctx.hoje;
  const DISP = { ...(ctx.dispensas || {}) };
  if (typeof todayISO !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(todayISO)) throw new Error('ctx.hoje precisa ser AAAA-MM-DD');

  /* index.html:1496 */
  const mesAnt=ym=>fSoma(ym+'-15',-31).slice(0,7);

  /* index.html:909-1039 */
  const FERIAS_PARAM={
    /* configurável: da pessoa (a área grava a escolha dela em ferias.config) */
    diasTrabalhados:[1,2,3,4,5],      /* 0 = domingo … 6 = sábado */
    dsr:0,                            /* dia do repouso semanal remunerado */
    leituraInicio:'clt',              /* 'clt' (padrão: CLT art. 134 §3º e MANPES 19/1/8, item 3.3.3.1) | 'estrita' (opcional, segunda a quarta) */
    /* legal: CLT */
    maxPeriodos:3,                    /* art. 134 §1º */
    minMaior:14,                      /* art. 134 §1º, só no fracionamento */
    minDemais:5,                      /* art. 134 §1º, só no fracionamento */
    fracionarExigeConcordancia:true,  /* art. 134 §1º */
    diasAntesVedados:2,               /* art. 134 §3º */
    abonoFracao:1/3,                  /* art. 143 */
    /* norma interna: MANPES 19/1/8 */
    inicioNoProprioDia:true,          /* R1c: não começar no feriado ou no DSR — A CONFIRMAR */
    facultativoVedaInicio:false,      /* ponto facultativo conta para R1a? — A CONFIRMAR */
    intervaloMinDias:20,              /* MANPES 19/1, Anexo 08, item 2.2.1 (vigência 10/09/2026), pelo cotejo do Copilot — A CONFIRMAR no original.
                                         Conta dias inteiros entre um período e outro: fim em 13/01 libera o próximo a partir de 03/02 */
    maxPeriodosComAbono:2,            /* com venda de dias, até dois períodos (MANPES, pelo cotejo do Copilot) — A CONFIRMAR */
    intervaloEntreCiclos:true,        /* o intervalo vale entre períodos aquisitivos diferentes? — A CONFIRMAR */
    antecedenciaDias:40,              /* programar ou alterar */
    avisoDias:30,                     /* aviso de férias */
    abonoPrazoDias:15                 /* intenção de abono: 15 dias antes do fim do aquisitivo (comunicado de 31/07/2026) */
  };
  const FERIAS_DIREITOS=[30,24,18,12,0];
  /* Datas como número de dia, sem Date: a busca soma e compara dias dezenas de milhares de vezes.
     Conversão do calendário civil (algoritmo de Howard Hinnant), só com inteiros: não há fuso
     horário nem horário de verão no caminho. */
  const fNum=s=>{let y=+s.slice(0,4);const m=+s.slice(5,7),d=+s.slice(8,10);if(m<=2)y--;
    const era=Math.floor(y/400),yoe=y-era*400,doy=Math.floor((153*(m>2?m-3:m+9)+2)/5)+d-1;
    return era*146097+yoe*365+Math.floor(yoe/4)-Math.floor(yoe/100)+doy-719468};
  const fDataNum=z=>{z+=719468;const era=Math.floor(z/146097),doe=z-era*146097;
    const yoe=Math.floor((doe-Math.floor(doe/1460)+Math.floor(doe/36524)-Math.floor(doe/146096))/365);
    const doy=doe-(365*yoe+Math.floor(yoe/4)-Math.floor(yoe/100)),mp=Math.floor((5*doy+2)/153);
    const d=doy-Math.floor((153*mp+2)/5)+1,m=mp<10?mp+3:mp-9,y=yoe+era*400+(m<=2?1:0);
    return y+'-'+(m<10?'0':'')+m+'-'+(d<10?'0':'')+d};
  const fSoma=(s,n)=>fDataNum(fNum(s)+n);
  const fDias=(a,b)=>fNum(b)-fNum(a);  /* de a até b */
  const fWd=s=>((fNum(s)%7)+11)%7;     /* 0 = domingo; o dia 0 da conta, 01/01/1970, foi uma quinta */
  const nomeMesF=(()=>{const m=new Map();return ym=>{let v=m.get(ym);if(!v){v=nomeMes(ym);m.set(ym,v)}return v}})();
  const fDur=p=>fDias(p.ini,p.fim)+1;                                                /* dias corridos, inclusive */
  const fBissexto=y=>(y%4===0&&y%100!==0)||y%400===0;
  /* Aniversário k de uma data-base. Para 29/02, em ano que não é bissexto, o aniversário é
     01/03 — convenção da seção 6.1, que mantém os períodos aquisitivos contínuos. */
  const fAniv=(base,k)=>{const y=+base.slice(0,4)+k,md=base.slice(5);return md==='02-29'&&!fBissexto(y)?y+'-03-01':y+'-'+md};
  /* Ciclo n (1, 2, …) de uma data-base. Tudo sai da mesma sequência de aniversários, então todo
     fim é a véspera de um início: nenhum dia sem período aquisitivo, nenhum dia em dois (seção 6.1). */
  const fCiclo=(base,n)=>({n,base,chave:fAniv(base,n-1),aqIni:fAniv(base,n-1),aqFim:fSoma(fAniv(base,n),-1),
    coIni:fAniv(base,n),coFim:fSoma(fAniv(base,n+1),-1)});
  /* Os ciclos até um pouco depois de hoje. Com aquisitivo ajustado à mão (seção 6.2): ficam os
     ciclos da admissão cujo aquisitivo terminou antes do ajuste; o período aquisitivo que foi interrompido sai,
     e os seguintes contam do ajuste. A emenda entre os dois — vão ou sobreposição dos concessivos —
     é devolvida para a tela mostrar com as datas. Nada é "consertado". */
  function fCiclos(adm,ajuste,hoje){
    const lista=[];let emenda=null;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(adm||''))return {lista,emConcessivo:null,emAquisitivo:null,emenda};
    for(let n=1;n<200;n++){const c=fCiclo(adm,n);if(ajuste&&c.aqFim>=ajuste)break;lista.push(c);if(c.aqIni>hoje)break}
    if(ajuste){const ult=lista[lista.length-1];const ini=lista.length;
      for(let n=1;n<200;n++){const c={...fCiclo(ajuste,n),ajustado:true};lista.push(c);if(c.aqIni>hoje)break}
      const prox=lista[ini];
      if(ult&&prox){const entre=fDias(ult.coFim,prox.coIni)-1;
        if(entre>0)emenda={tipo:'vao',de:fSoma(ult.coFim,1),ate:fSoma(prox.coIni,-1)};
        else if(entre<0)emenda={tipo:'sobreposicao',de:prox.coIni,ate:ult.coFim}}}
    return {lista,emenda,
      emConcessivo:lista.filter(c=>c.coIni<=hoje&&hoje<=c.coFim),
      emAquisitivo:lista.find(c=>c.aqIni<=hoje&&hoje<=c.aqFim)||null};
  }
  /* Dias por estado, cada dia UMA vez. A tela não deixa criar períodos que se cruzam, mas um arquivo restaurado
     ou editado pode trazer o mesmo período duas vezes: somar as durações contaria os mesmos dias em dobro e
     daria o período aquisitivo por coberto. Na ordem usufruído, aprovado, planejado, o dia fica com o primeiro estado. */
  function fDiasPorEstado(per){const r={usufruido:0,aprovado:0,planejado:0};let cruza=false;
    for(let i=0;i<per.length&&!cruza;i++)for(let j=i+1;j<per.length;j++)if(per[i].ini<=per[j].fim&&per[j].ini<=per[i].fim){cruza=true;break}
    if(!cruza){for(const p of per)if(p.estado in r)r[p.estado]+=fDur(p);return r}
    const visto=new Set();
    for(const e of ['usufruido','aprovado','planejado'])for(const p of per)if(p.estado===e)for(let x=fNum(p.ini),b=fNum(p.fim);x<=b;x++)if(!visto.has(x)){visto.add(x);r[e]++}
    return r}
  /* Tira da lista o período que está inteiro dentro de outro (o repetido): para contar blocos, vale um só. */
  const semRepetidos=ps=>ps.filter((p,i)=>!ps.some((q,j)=>j!==i&&q.ini<=p.ini&&p.fim<=q.fim&&(q.ini<p.ini||p.fim<q.fim||j<i)));
  /* Saldo de um ciclo (seção 7.1). d = os dados do ciclo no arquivo; pend = o que ainda pode
     mudar o saldo. O saldo é provisório enquanto houver qualquer pendência, e diz qual. */
  /* Faltas do período aquisitivo que contam para o direito (CLT, art. 130): dia útil inteiro sem nenhuma batida, com falta no
     relatório do SRP e sem abono nem afastamento. Atraso, saída antecipada e dia com batidas não contam. Até ontem. */
  const faltaDiaInteiro=x=>{if(!x||x.tipo!=='util'||x.futuro||!x.srp)return false;const f=toM(x.srp.falta||'');
    if(f==null||f<(x.carga||480))return false;if(parseList(x.srpMarcas||'').length||parseList(x.marcas||'').length)return false;
    if(x.srp.abono||x.srp.afast)return false;if(x.abono!=null&&String(x.abono).trim()!==''&&(dur(x.abono)||0)>0)return false;return true};
  function fFaltasCiclo(c){if(!c||!c.aqIni)return {faltas:0,dias:[]};const k='faltas:'+c.chave;if(fMemo[k])return fMemo[k];
    const ate=c.aqFim<todayISO?c.aqFim:fSoma(todayISO,-1),vistos=new Set(),dias=[];
    for(const ym of Object.keys(months).concat(cur?[cur]:[])){if(vistos.has(ym)||ym<c.aqIni.slice(0,7)||ym>ate.slice(0,7))continue;vistos.add(ym);
      for(const x of (ym===cur?days:(months[ym]&&months[ym].days)||[]))if(x.d>=c.aqIni&&x.d<=ate&&faltaDiaInteiro(x))dias.push(x.d)}
    return fMemo[k]={faltas:dias.length,dias:dias.sort(),ate}}
  /* CLT, art. 130: até 5 faltas, 30 dias; 6 a 14, 24; 15 a 23, 18; 24 a 32, 12; acima de 32, sem direito */
  const direitoPorFaltas=f=>f<=5?30:f<=14?24:f<=23?18:f<=32?12:0;
  function fSaldo(c,d,pend,hoje){
    d=d||{};const per=Array.isArray(d.periodos)?d.periodos:[];
    const fc=fFaltasCiclo(c),direito=direitoPorFaltas(fc.faltas),abono=Math.min(d.abono||0,Math.floor(direito*FERIAS_PARAM.abonoFracao+1e-9));
    const {usufruido,aprovado,planejado}=fDiasPorEstado(per);
    const motivos=[];
    if(pend&&pend.fila)motivos.push(pend.fila>1?pend.fila+' períodos achados no histórico ainda não foram confirmados':'um período achado no histórico ainda não foi confirmado');
    if(pend&&pend.repetidos)motivos.push('há períodos registrados que se sobrepõem, a conferir no Populis');
    if(pend&&pend.semRelatorio&&pend.semRelatorio.length){const s=pend.semRelatorio;
      motivos.push(s.length<=2?'falta o relatório de '+s.map(nomeMes).join(' e '):'faltam os relatórios de '+s.length+' meses, de '+nomeMesF(s[0])+' a '+nomeMesF(s[s.length-1]))}
    if(!d.abonoInformado&&c&&hoje&&hoje<=fSoma(c.aqFim,-FERIAS_PARAM.abonoPrazoDias))motivos.push('o abono ainda não foi informado');
    return {direito,faltas:fc.faltas,diasFalta:fc.dias,abono,usufruido,aprovado,planejado,consumido:usufruido+abono,comprometido:aprovado,pretendido:planejado,
      livre:direito-usufruido-abono-aprovado-planejado,provisorio:motivos.length>0,motivos};
  }
  /* Combinação final (R2, R2f, R11): o saldo inteiro de uma vez, de qualquer tamanho; ou até três
     períodos, um com pelo menos 14 dias e os demais com pelo menos 5, com a concordância. */
  function fCombinacao(durs,concorda,max){
    const P=FERIAS_PARAM;max=max||P.maxPeriodos;
    if(durs.length<=1)return {ok:true};
    if(P.fracionarExigeConcordancia&&!concorda)return {ok:false,regra:'R11'};
    if(durs.length>max)return {ok:false,regra:'R2f',motivo:'mais de '+max+' períodos'};
    if(Math.max(...durs)<P.minMaior)return {ok:false,regra:'R2f',motivo:'nenhum período chega a '+P.minMaior+' dias'};
    if(Math.min(...durs)<P.minDemais)return {ok:false,regra:'R2f',motivo:'há período com menos de '+P.minDemais+' dias'};
    return {ok:true}}
  /* R2c, camada aritmética (seção 8.4): com os períodos que o ciclo já tem (durs) e os dias que
     ainda faltam distribuir (resto), existe divisão que feche numa combinação válida? */
  function fCompletavel(durs,resto,concorda,max){
    if(resto<0)return false;max=max||FERIAS_PARAM.maxPeriodos;
    if(resto===0)return fCombinacao(durs,concorda,max).ok;
    const vagas=max-durs.length;
    if(vagas>=1&&fCombinacao(durs.concat(resto),concorda,max).ok)return true;
    if(vagas>=2)for(let a=1;a<resto;a++)if(fCombinacao(durs.concat(a,resto-a),concorda,max).ok)return true;
    if(vagas>=3)for(let a=1;a<resto;a++)for(let b=1;a+b<resto;b++)if(fCombinacao(durs.concat(a,b,resto-a-b),concorda,max).ok)return true;
    return false}
  /* Fracionar exige saldo de pelo menos 19 dias (14 + 5). Abaixo disso, só de uma vez. */
  const fPodeFracionar=saldo=>saldo>=FERIAS_PARAM.minMaior+FERIAS_PARAM.minDemais;
  /* Máximo de períodos do período aquisitivo: com venda de dias confirmada ("Dias vendidos"), cai para dois. A intenção
     de vender não muda a conta: só gera aviso, porque a venda ainda pode não acontecer. */
  const fMaxPer=(d,P)=>d&&d.abono>0?Math.min(P.maxPeriodos,P.maxPeriodosComAbono||P.maxPeriodos):P.maxPeriodos;
  const fIntencaoAbono=d=>!(d&&d.abono>0)&&!!(d&&d.opcoes&&d.opcoes.abono&&d.opcoes.abono.estado==='pretendo');
  const FERIAS_REGRAS={FERIAS_PARAM,FERIAS_DIREITOS,fSoma,fDias,fDur,fAniv,fCiclo,fCiclos,fSaldo,fCombinacao,fCompletavel,fPodeFracionar,fMaxPer};

  /* index.html:1059-1059 */
  const ESTADOS_FER=['planejado','aprovado','usufruido'],ORIGENS_FER=['relatorio','digitado'];

  /* index.html:1063-1110 */
  /* JSON com as chaves em ordem: dois planos iguais dão o mesmo texto, qualquer que seja a ordem */
  const canonJ=x=>JSON.stringify(x,(k,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.keys(v).sort().reduce((o,c)=>(o[c]=v[c],o),{}):v);
  const dataOk=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&iso(new Date(s+'T12:00'))===s;
  const feriasNovo=adm=>({rev:0,alteradoEm:'',admissao:adm,aquisitivoIni:null,
    config:{diasTrabalhados:[1,2,3,4,5],dsr:0,leituraInicio:'clt',estrategia:'descanso',uf:'',feriadosLocais:[]},
    ciclos:{},aConfirmar:[],unidade:{sei:'',gestor:''}});
  const cicloNovo=()=>({direito:30,direitoInformado:false,abono:0,abonoInformado:false,concordaFracionar:false,historicoConfirmado:false,periodos:[]});

  function validaPeriodoFer(p){
    if(!p||typeof p!=='object'||Array.isArray(p))return 'período fora do formato';
    if(!dataOk(p.ini)||!dataOk(p.fim)||p.ini>p.fim)return 'período com datas inválidas';
    if(!ESTADOS_FER.includes(p.estado))return 'estado de período desconhecido: '+String(p.estado);
    if(p.origem!=null&&!ORIGENS_FER.includes(p.origem))return 'origem de período desconhecida: '+String(p.origem);
    if(p.id!=null&&typeof p.id!=='string')return 'período com identificador inválido';
    if(p.lancados!=null&&(!Array.isArray(p.lancados)||p.lancados.some(d=>!dataOk(d))))return 'datas lançadas fora do formato';
    return null}
  /* Confere o campo `ferias` inteiro antes de aceitar o arquivo, como validaArq faz com o ponto. */
  function validaFerias(f){
    if(!f||typeof f!=='object'||Array.isArray(f))return 'o plano de férias não é um objeto';
    if(f.admissao&&!dataOk(f.admissao))return 'data de admissão inválida';
    if(f.aquisitivoIni!=null&&!dataOk(f.aquisitivoIni))return 'início do aquisitivo inválido';
    if(f.rev!=null&&!Number.isInteger(f.rev))return 'revisão do plano fora do formato';
    const c=f.config;
    if(c!=null&&(typeof c!=='object'||Array.isArray(c)))return 'configuração das férias fora do formato';
    if(c&&c.diasTrabalhados!=null&&(!Array.isArray(c.diasTrabalhados)||c.diasTrabalhados.some(x=>!Number.isInteger(x)||x<0||x>6)))return 'jornada das férias fora do formato';
    if(c&&c.dsr!=null&&!(Number.isInteger(c.dsr)&&c.dsr>=0&&c.dsr<=6))return 'repouso semanal fora do formato';
    if(c&&c.leituraInicio!=null&&!['estrita','clt'].includes(c.leituraInicio))return 'leitura da regra de início desconhecida';
    if(c&&c.feriadosLocais!=null&&!Array.isArray(c.feriadosLocais))return 'feriados locais fora do formato';
    if(c&&Array.isArray(c.feriadosLocais)&&c.feriadosLocais.some(x=>!x||typeof x!=='object'||!(/^\d{2}-\d{2}$/.test(x.data)||dataOk(x.data))))return 'feriado local com data inválida';
    if(c&&c.uf!=null&&c.uf!==''&&!UFS.includes(c.uf))return 'UF da lotação desconhecida: '+String(c.uf);
    if(f.ciclos==null||typeof f.ciclos!=='object'||Array.isArray(f.ciclos))return 'períodos aquisitivos fora do formato';
    for(const k of Object.keys(f.ciclos)){const y=f.ciclos[k];
      if(!dataOk(k))return 'período aquisitivo com chave inválida: '+k;
      if(!y||typeof y!=='object'||Array.isArray(y))return 'período aquisitivo '+k+' fora do formato';
      const dir=y.direito!=null?y.direito:30;
      if(!FERIAS_DIREITOS.includes(dir))return 'direito fora do esperado no período aquisitivo '+k+': '+String(y.direito);
      const ab=y.abono||0;if(!Number.isInteger(ab)||ab<0||ab>Math.floor(dir*FERIAS_PARAM.abonoFracao+1e-9))return 'abono fora do esperado no período aquisitivo '+k;
      if(y.periodos!=null&&!Array.isArray(y.periodos))return 'períodos fora do formato no período aquisitivo '+k;
      for(const p of y.periodos||[]){const e=validaPeriodoFer(p);if(e)return e+' no período aquisitivo '+k}
      for(const x of ['dataEscolha','dataAutomatica'])if(y[x]!=null&&y[x]!==''&&!dataOk(y[x]))return 'data do Populis inválida no período aquisitivo '+k;
      if(y.fonteDatas!=null&&typeof y.fonteDatas!=='string')return 'origem das datas fora do formato no período aquisitivo '+k;
      if(y.opcoes!=null){const e=validaOpcoes(y.opcoes);if(e)return e+' no período aquisitivo '+k}}
    if(f.aConfirmar!=null&&!Array.isArray(f.aConfirmar))return 'fila de férias a confirmar fora do formato';
    for(const p of f.aConfirmar||[])if(!p||!dataOk(p.ini)||!dataOk(p.fim)||p.ini>p.fim)return 'período a confirmar fora do formato';
    if(f.descartados!=null&&(!Array.isArray(f.descartados)||f.descartados.some(p=>!p||!dataOk(p.ini)||!dataOk(p.fim))))return 'lista de períodos descartados fora do formato';
    const u=f.unidade;
    if(u!=null&&(typeof u!=='object'||['sei','gestor'].some(x=>u[x]!=null&&typeof u[x]!=='string')))return 'dados da unidade fora do formato';
    return null}

  /* index.html:1146-1170 */
  const dadosCiclo=(c,criar)=>{if(!ferias)return cicloNovo();
    if(!ferias.ciclos[c.chave]){if(!criar)return cicloNovo();ferias.ciclos[c.chave]=cicloNovo()}
    return ferias.ciclos[c.chave]};
  const ciclosAgora=()=>ferias&&ferias.admissao?(fMemo.cs||(fMemo.cs=fCiclos(ferias.admissao,ferias.aquisitivoIni,todayISO))):null;
  const proxMes=ym=>fSoma(ym+'-15',31).slice(0,7);
  /* O que ainda pode mudar o saldo de um ciclo: fila a confirmar e meses já passados do
     concessivo sem relatório — a não ser que a pessoa diga que conferiu (seção 7.1). */
  function pendencias(c){const k='pend:'+c.chave;return fMemo[k]||(fMemo[k]=pendencias0(c))}
  function pendencias0(c){
    const d=dadosCiclo(c,false);
    const fila=fFila().filter(p=>p.sugestao===c.chave||(!p.sugestao&&p.ini<=c.coFim&&p.fim>=c.coIni)).length;
    return {fila,semRelatorio:mesesSemRelatorio(c,d),repetidos:sobrepostosDo(c).length}}
  /* Os meses que o cAirtinhas precisa ver para saber se houve férias no ciclo, e quantos dias: do mês
     seguinte ao do aniversário da admissão (início do concessivo) até o mês anterior ao atual. Conta o
     MÊS da admissão, não o ano em que a pessoa entrou. Admissão em julho, hoje em dezembro: agosto a
     novembro. Admissão em outubro, hoje em março: novembro a fevereiro. */
  function mesesExigidos(c){const ms=[],hoje=todayISO.slice(0,7),fimC=c.coFim.slice(0,7),antes=mesAnt(hoje),ate=antes<fimC?antes:fimC;
    for(let ym=proxMes(c.coIni.slice(0,7));ym<=ate;ym=proxMes(ym))ms.push(ym);return ms}
  const temRelatorio=ym=>{const m=months[ym];return !!(m&&Array.isArray(m.days)&&m.days.some(x=>!x.futuro))};
  /* Dos meses exigidos, os que ainda não têm relatório — a não ser que a pessoa diga que conferiu. */
  function mesesSemRelatorio(c,d){d=d||dadosCiclo(c,false);return d.historicoConfirmado?[]:mesesExigidos(c).filter(ym=>!temRelatorio(ym))}
  /* Para o seletor de Mês do ponto: os meses que a área de férias está pedindo. Roda também antes
     de a área existir (no começo da página), por isso o try. */
  function mesesPedidosFerias(){try{const cs=ferias&&ferias.admissao?fCiclos(ferias.admissao,ferias.aquisitivoIni,todayISO):null;if(!cs)return [];
    const s=new Set();for(const c of cs.emConcessivo)for(const ym of mesesSemRelatorio(c))s.add(ym);return [...s].sort()}catch(e){return []}}

  /* index.html:1220-1292 */
  /* Feriados nacionais de data fixa. O 30/11 NÃO está aqui: é lei do DF (seção 8.5). */
  const FER_NACIONAIS=new Set(['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25']);
  const FER_UF={DF:{'11-30':'Dia do Evangélico (lei do DF)'}};
  const UFS=['AC','AL','AP','AM','BA','CE','DF','ES','GO','MA','MT','MS','MG','PA','PB','PR','PE','PI','RJ','RN','RS','RO','RR','SC','SP','SE','TO'];
  const NOMES_DIA=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
  let fMemo={};  /* contas repetidas dentro de um mesmo desenho da área; zerada a cada mudança */
  /* Os parâmetros valendo: os da norma, com o que é da pessoa (ferias.config) por cima. */
  function fParam(){const c=(ferias&&ferias.config)||{},P={...FERIAS_PARAM};
    if(Array.isArray(c.diasTrabalhados)&&c.diasTrabalhados.length)P.diasTrabalhados=c.diasTrabalhados;
    if(Number.isInteger(c.dsr))P.dsr=c.dsr;
    /* "segunda a quarta" só vale se a pessoa escolheu no seletor; planos antigos a guardaram só por ser o padrão de então */
    if(c.leituraInicio==='clt'||(c.leituraInicio&&c.leituraInicioEscolhida))P.leituraInicio=c.leituraInicio;return P}
  /* Calendário de férias com a origem de cada dia. Não usa ehFeriado(): ela junta feriado com
     dispensa, o que está certo para o ponto (nos dois não há carga) e errado aqui — dispensa não
     sustenta a vedação legal do art. 134 §3º. */
  function fCalendario(cfg,disp){cfg=cfg||{};disp=disp||DISP;
    const uf=FER_UF[cfg.uf]||{},locais=new Map((cfg.feriadosLocais||[]).map(x=>[x.data,x.nome||'feriado local']));
    /* a Páscoa de cada ano, uma vez só: dela saem a Sexta-feira Santa e os facultativos móveis */
    const anos=new Map(),ano=y=>{let a=anos.get(y);if(!a){const p=iso(pascoa(y));a={sexta:sextaSanta(y),pascoa:p};anos.set(y,a)}return a};
    const nacional=d=>FER_NACIONAIS.has(d.slice(5))||d===ano(+d.slice(0,4)).sexta;
    const local=d=>!!uf[d.slice(5)]||locais.has(d)||locais.has(d.slice(5));
    /* pontos facultativos que mudam de data: Carnaval (segunda e terça) e Corpus Christi */
    const facultativo=d=>{const e=fDias(ano(+d.slice(0,4)).pascoa,d);return e===-48||e===-47||e===60};
    const nome=d=>nacional(d)?'feriado nacional':uf[d.slice(5)]?uf[d.slice(5)]:locais.has(d)?locais.get(d):locais.has(d.slice(5))?locais.get(d.slice(5))
      :disp[d]?String(disp[d]):facultativo(d)?'ponto facultativo':'';
    return {nacional,local,feriadoDaLotacao:d=>nacional(d)||local(d),dispensa:d=>!!disp[d],facultativo,nome}}
  /* Tudo o que a conta de férias precisa saber de um dia, num objeto só (seções 8.3 e 8.5). */
  function fContexto(cfgTeste,dispTeste){
    const cfg=cfgTeste||(ferias&&ferias.config)||{},P=cfgTeste?{...FERIAS_PARAM,...cfgTeste}:fParam(),cal=fCalendario(cfg,dispTeste);
    const naoTrabalha=d=>!P.diasTrabalhados.includes(fWd(d)),ehDSR=d=>fWd(d)===P.dsr;
    const factLivre=d=>cal.facultativo(d)&&!!cfg.facultativosLivres;
    const livre=d=>naoTrabalha(d)||cal.feriadoDaLotacao(d)||cal.dispensa(d)||factLivre(d);
    /* base de cada vedação de início; dispensa não entra em nenhuma */
    const baseLegal=d=>cal.feriadoDaLotacao(d)||ehDSR(d)||(P.facultativoVedaInicio&&cal.facultativo(d));
    const baseEstrita=d=>baseLegal(d)||naoTrabalha(d);
    const tipo=d=>cal.feriadoDaLotacao(d)?'feriado':cal.dispensa(d)?'dispensa':factLivre(d)?'facultativo':naoTrabalha(d)?'folga':'util';
    /* cada resposta por dia é guardada: a busca pergunta o mesmo dia muitas vezes */
    const guarda=f=>{const m=new Map();return d=>{let v=m.get(d);if(v===undefined){v=f(d);m.set(d,v)}return v}};
    return {P,cal,cfg,naoTrabalha,ehDSR,livre:guarda(livre),baseLegal:guarda(baseLegal),baseEstrita:guarda(baseEstrita),tipo:guarda(tipo),ini0:new Map()}}

  /* ---- histórico: férias que o relatório trouxe, juntadas em períodos (seção 7.3) ---- */
  const novoIdFer=()=>Math.random().toString(36).slice(2,9);
  const sobrepoe=(a,b)=>a.ini<=b.fim&&b.ini<=a.fim;
  function todosPeriodos(){const r=[];if(!ferias)return r;
    for(const k of Object.keys(ferias.ciclos))for(const p of ferias.ciclos[k].periodos||[])r.push({...p,chave:k});return r}
  /* Pares de períodos registrados que se cruzam, no mesmo ciclo ou entre ciclos. Nada é apagado sozinho: o
     registro fica como veio, para a pessoa conferir no Populis, e o período aquisitivo fica pedindo revisão. */
  function fSobrepostos(){if(fMemo.sobre)return fMemo.sobre;const ps=todosPeriodos(),r=[];
    for(let i=0;i<ps.length;i++)for(let j=i+1;j<ps.length;j++)if(sobrepoe(ps[i],ps[j])){const a=ps[i],b=ps[j];
      r.push({a,b,dias:fDias(a.ini>b.ini?a.ini:b.ini,a.fim<b.fim?a.fim:b.fim)+1})}
    return fMemo.sobre=r}
  const sobrepostosDo=c=>fSobrepostos().filter(x=>x.a.chave===c.chave||x.b.chave===c.chave);
  /* Dias de férias já passados, juntados em períodos. Fim de semana ou feriado no meio de dias de
     férias não quebra o período: férias correm em dias corridos. */
  function fHistorico(){
    const tab=new Map();for(const k of Object.keys(months))for(const x of (months[k].days||[]))tab.set(x.d,x);
    const fer=[...tab.values()].filter(x=>x.tipo==='ferias'&&!x.futuro&&x.d<=todayISO).sort((a,b)=>a.d<b.d?-1:1);
    const out=[];
    for(const x of fer){const ult=out[out.length-1];let junta=false;
      if(ult){junta=true;for(let d=fSoma(ult.fim,1);d<x.d;d=fSoma(d,1)){const y=tab.get(d);if(!y||(y.tipo!=='folga'&&y.tipo!=='feriado')){junta=false;break}}}
      const origem=x.srp&&!x.tipoManual?'relatorio':'digitado';
      if(junta){ult.fim=x.d;if(origem==='digitado')ult.origem='digitado'}else out.push({ini:x.d,fim:x.d,origem})}
    return out}
  /* A fila "a confirmar": o que o histórico achou e ainda não foi associado nem descartado. */
  function fFila(){if(!ferias)return [];return fMemo.fila||(fMemo.fila=fFila0())}
  function fFila0(){
    const ps=todosPeriodos(),desc=ferias.descartados||[],cs=ciclosAgora();
    /* coincidência exata com usufruído confirmado sai da fila; coincidência em parte (o relatório mudou o
       intervalo) fica, para a pessoa decidir qual vale — nada é trocado nem duplicado sozinho */
    return fHistorico().filter(h=>!ps.some(p=>p.ini===h.ini&&p.fim===h.fim&&p.estado==='usufruido')&&!desc.some(x=>x.ini===h.ini&&x.fim===h.fim))
      .map(h=>{const sug=cs&&cs.lista.find(c=>c.coIni<=h.ini&&h.ini<=c.coFim);
        const mesmo=ps.find(p=>p.estado!=='usufruido'&&p.ini===h.ini&&p.fim===h.fim),parcial=!mesmo&&(ps.find(p=>p.estado==='usufruido'&&sobrepoe(p,h))||ps.find(p=>p.estado!=='usufruido'&&sobrepoe(p,h)));
        return {...h,sugestao:sug?sug.chave:null,mesmo:mesmo||null,parcial:parcial||null}})}

  /* index.html:1300-1378 */
  /* Dia de início: R1a (legal), R1c e R1b (normas internas a confirmar), separadas de propósito,
     cada uma com a sua natureza e o seu porquê (seções 8.2 e 8.3). */
  function fInicio(d,ctx){if(!ctx.ini0)return fInicio0(d,ctx);let r=ctx.ini0.get(d);if(!r){r=fInicio0(d,ctx);ctx.ini0.set(d,r)}return r}
  function fInicio0(d,ctx){const P=ctx.P,ks=[1,2].slice(0,P.diasAntesVedados),s=k=>k>1?'s':'';
    for(const k of ks){const x=fSoma(d,k);
      if(ctx.ehDSR(x))return {ok:false,regra:'R1a',natureza:'legal',msg:`Proibido pela CLT (art. 134 §3º): ${NOMES_DIA[fWd(d)]} fica a ${k} dia${s(k)} do repouso semanal (${NOMES_DIA[P.dsr]}).`};
      if(ctx.cal.feriadoDaLotacao(x)||(P.facultativoVedaInicio&&ctx.cal.facultativo(x)))return {ok:false,regra:'R1a',natureza:'legal',msg:`Proibido pela CLT (art. 134 §3º): fica a ${k} dia${s(k)} do feriado de ${br(x)} (${ctx.cal.nome(x)}).`}}
    if(P.inicioNoProprioDia&&ctx.baseLegal(d))return {ok:false,regra:'R1c',natureza:'interna',msg:`Regra dos Correios (a confirmar no MANPES): não começar férias ${ctx.ehDSR(d)?'no dia do repouso semanal':'em feriado ('+ctx.cal.nome(d)+')'}.`};
    if(P.leituraInicio==='estrita'){
      if(ctx.naoTrabalha(d))return {ok:false,regra:'R1b',natureza:'interna',msg:`Regra da tabela dos Correios (a confirmar no MANPES): não começar férias em dia que você não trabalha (${NOMES_DIA[fWd(d)]}).`};
      for(const k of ks){const x=fSoma(d,k);if(ctx.baseEstrita(x))return {ok:false,regra:'R1b',natureza:'interna',
        msg:`Restrição da tabela de férias dos Correios (a confirmar no MANPES): ${NOMES_DIA[fWd(d)]} fica a ${k} dia${s(k)} de ${NOMES_DIA[fWd(x)]}, que você não trabalha. Pela CLT, sozinha, seria permitida. Se a sua unidade aceita, mude o dia de início em "Sua jornada e o seu calendário".`}}}
    return {ok:true}}
  /* R3, contada como no plano (8.2): entre o último dia de um período e o primeiro do seguinte
     precisam existir N dias corridos inteiros. Fim em 10/07: o seguinte só a partir de 10/08. */
  function fIntervalo(novo,outros,P){if(!P.intervaloMinDias)return null;
    for(const p of outros){if(sobrepoe(p,novo))continue;const antes=p.fim<novo.ini;
      const entre=antes?fDias(p.fim,novo.ini)-1:fDias(novo.fim,p.ini)-1;if(entre>=P.intervaloMinDias)continue;
      return {regra:'R3',natureza:'interna',msg:`Regra interna dos Correios (MANPES, item 2.2.1, a confirmar no original): ${P.intervaloMinDias} dias inteiros entre um período e outro. `
        +(antes?`O anterior termina em ${br(p.fim)}; o próximo, só a partir de ${br(fSoma(p.fim,P.intervaloMinDias+1))}.`
               :`O seguinte começa em ${br(p.ini)}; este precisa terminar até ${br(fSoma(p.ini,-P.intervaloMinDias-1))}.`)}}
    return null}
  function motivoNaoFecha(durs,resto,P){const vagas=P.maxPeriodos-durs.length;
    if(vagas<=0)return `já são ${P.maxPeriodos} períodos, o máximo`;
    if(Math.max(...durs)<P.minMaior&&resto<P.minMaior)return `ainda falta um período de ${P.minMaior} dias, e só sobram ${resto}`;
    if(resto<P.minDemais)return `${resto} dias é menos que o mínimo de ${P.minDemais} para um período`;
    return `a divisão que sobra não respeita os mínimos de ${P.minMaior} e ${P.minDemais} dias`}
  /* R2c, camada das datas (8.4): existe pelo menos UMA colocação real do que sobra, no prazo do
     período aquisitivo, respeitando dia de início, sobreposição e intervalo? Não procura a melhor: basta uma. */
  function fCabeNasDatas(c,todos,durs,resto,ctx){
    const P=ctx.P,amanha=fSoma(todayISO,1),de=amanha>c.coIni?amanha:c.coIni,ate=c.coFim,maxP=fMaxPer(dadosCiclo(c,false),P),vagas=maxP-durs.length;
    const splits=[];if(vagas>=1&&fCombinacao(durs.concat(resto),true,maxP).ok)splits.push([resto]);
    if(vagas>=2)for(let a=1;a+a<=resto;a++)if(fCombinacao(durs.concat(a,resto-a),true,maxP).ok)splits.push([resto-a,a]);
    const N=fDias(de,ate)+1;if(!splits.length||N<=0)return false;
    /* tudo em número de dia a partir do primeiro dia possível: a busca não monta texto de data */
    const inicios=[];for(let i=0,d=de;i<N;i++,d=fSoma(d,1))if(fInicio(d,ctx).ok)inicios.push(i);
    const gap=P.intervaloMinDias,ocup0=todos.map(p=>({a:fDias(de,p.ini),b:fDias(de,p.fim),w:p.chave===c.chave||P.intervaloEntreCiclos}));
    const cabe=(s,L,ocup)=>{const e=s+L-1;if(e>=N)return null;
      for(const o of ocup){if(s<=o.b&&o.a<=e)return null;if(o.w&&gap&&(o.b<s?s-o.b-1:o.a-e-1)<gap)return null}
      return {a:s,b:e,w:true}};
    const coloca=(sp,i,ocup)=>{if(i===sp.length)return true;for(const x of inicios){const n=cabe(x,sp[i],ocup);if(n&&coloca(sp,i+1,ocup.concat(n)))return true}return false};
    return splits.some(sp=>coloca(sp,0,ocup0))}
  /* O ciclo de um período: aquele em cujo prazo (concessivo) ele começa. Se dois prazos se
     sobrepõem (aquisitivo ajustado), o mais antigo que ainda tem saldo. */
  function fCicloDaData(ini,cs){const cand=cs.lista.filter(c=>c.coIni<=ini&&ini<=c.coFim);
    return cand.find(c=>fSaldo(c,dadosCiclo(c,false),null,todayISO).livre>0)||cand[0]||null}
  /* Validação na ordem da seção 9: para na primeira recusa, para a mensagem ser a causa real. */
  function fValida(ini,fim,ctx,ignorarId,semDatas){
    const cs=ciclosAgora(),P=ctx.P,novo={ini,fim},dur=fDur(novo),avisos=[],c=fCicloDaData(ini,cs);
    const recusa=(regra,natureza,msg)=>({recusa:{regra,natureza,msg},ciclo:c});
    if(ini<=todayISO)return recusa('passado','logica','Essa data já passou. As férias já tiradas vêm dos relatórios que você importa; se faltar alguma, use "Acrescentar à mão" em Meus períodos.');
    if(!c){const prox=cs.lista.find(x=>x.coIni>ini);return recusa('R4','legal','Essa data não cai em nenhum período concessivo.'+(prox?' O próximo prazo começa em '+br(prox.coIni)+'.':''))}
    if(fim>c.coFim)return recusa('R4','legal',`Esse período passa do prazo para tirar as férias do ${nomeCiclo(c).toLowerCase()}, que termina em ${br(c.coFim)}.`);
    const todosC=todosPeriodos(),todos=todosC.filter(p=>p.id!==ignorarId),choca=todos.find(p=>sobrepoe(p,novo));
    if(choca)return recusa('R10','logica',`Esses dias já estão em outro período: ${br(choca.ini)} a ${br(choca.fim)} (${ESTADO_TXT[choca.estado]}).`);
    /* ignorarId: comparar um período marcado com o que a dica daria no lugar dele (seção 13.5) */
    const d=dadosCiclo(c,false),s=fSaldo(c,d,pendencias(c),todayISO),ign=ignorarId&&todosC.find(p=>p.id===ignorarId),livre=s.livre+(ign&&ign.chave===c.chave?fDur(ign):0);
    if(dur>livre)return recusa('saldo','legal',`Sobram ${Math.max(0,livre)} dias livres no ${nomeCiclo(c).toLowerCase()}; esse período pede ${dur}.`);
    const i0=fInicio(ini,ctx);if(!i0.ok)return recusa(i0.regra,i0.natureza,i0.msg);
    const doCiclo=(d.periodos||[]).filter(p=>p.id!==ignorarId),durs=doCiclo.map(fDur),resto=livre-dur;
    const unico=!doCiclo.length&&resto===0;   /* o saldo inteiro de uma vez (R2): não precisa de concordância nem de mínimos */
    if(!unico){
      if(P.fracionarExigeConcordancia&&!d.concordaFracionar)return recusa('R11','legal',`Você marcou ${dur} ${dur>1?'dias':'dia'}, e o saldo livre do ${nomeCiclo(c).toLowerCase()} é de ${livre}. Para tirar menos que o saldo inteiro, é preciso dividir as férias, com a sua concordância (CLT, art. 134 §1º), ou informar os dias que vai vender (abono). Marque a concordância em "Direito, abono e fracionamento", no cartão do período em Meus períodos, ou informe ali os dias vendidos.`);
      const maxP=fMaxPer(d,P);
      if(doCiclo.length+1>maxP)return recusa('R2f',maxP<P.maxPeriodos?'interna':'legal',maxP<P.maxPeriodos?`Com venda de dias, o máximo é ${maxP} períodos (MANPES, a confirmar no original), e este período aquisitivo já tem ${doCiclo.length}.`:`Você já tem ${P.maxPeriodos} períodos neste período aquisitivo, o máximo.`);
      if(dur<P.minDemais)return recusa('R2f','legal',`Período de menos de ${P.minDemais} dias só é possível se for o saldo inteiro de uma vez.`);
      if(!fCompletavel(durs.concat(dur),resto,true,maxP))return recusa('R2c','legal',`Com esse período sobram ${resto} dias, e eles não fecham em nenhuma divisão permitida: ${motivoNaoFecha(durs.concat(dur),resto,{...P,maxPeriodos:maxP})}.`);
      if(fIntencaoAbono(d)&&doCiclo.length+1+(resto>0?1:0)>P.maxPeriodosComAbono)avisos.push({regra:'R2f',natureza:'aviso',msg:`Você pretende vender dias. Se a venda se confirmar, o máximo cai para ${P.maxPeriodosComAbono} períodos (MANPES, a confirmar): esta divisão vale como simulação.`})}
    const iv=fIntervalo(novo,todos.filter(p=>p.chave===c.chave||P.intervaloEntreCiclos),P);if(iv)return recusa(iv.regra,iv.natureza,iv.msg);
    if(!semDatas&&!unico&&resto>0&&!fCabeNasDatas(c,todos.concat({...novo,chave:c.chave}),durs.concat(dur),resto,ctx))
      return recusa('R2c','legal',`Com esse período sobram ${resto} dias, mas não há datas neste período concessivo onde eles caibam — respeitando o dia de início${P.intervaloMinDias?', o intervalo de '+P.intervaloMinDias+' dias':''} e o fim do prazo, em ${br(c.coFim)}.`);
    const falta=fDias(todayISO,ini);
    if(falta<P.antecedenciaDias)avisos.push({regra:'R8',natureza:'aviso',msg:`Faltam ${falta} dias para essa data: menos que os ${P.antecedenciaDias} da programação ordinária. Dá para pedir, mas é tratamento excepcional.`});
    if(s.provisorio)avisos.push({regra:'saldo',natureza:'aviso',msg:'O saldo deste período aquisitivo é provisório ('+s.motivos.join('; ')+'): esta marcação vale como simulação.'});
    return {ok:true,ciclo:c,avisos,dur,unico,resto}}
  /* As duas medidas (seção 4): dias úteis poupados e descanso seguido, com as bordas */
  function fBorda(d,passo,ctx){let n=0,x=fSoma(d,passo);while(n<60&&ctx.livre(x)){n++;x=fSoma(x,passo)}return n}
  function fAvalia(ini,dias,ctx){const fim=fSoma(ini,dias-1);let uteis=0;for(let d=ini;d<=fim;d=fSoma(d,1))if(!ctx.livre(d))uteis++;
    const antes=fBorda(ini,-1,ctx),depois=fBorda(fim,1,ctx);return {ini,fim,dias,uteis,antes,depois,descanso:antes+dias+depois}}

  /* index.html:1629-1687 */
  function fMelhorCombinacao(c,ctx,op){op=op||{};if(!c)return {vazio:true,motivo:'Sem período aquisitivo para programar.'};
    const P=ctx.P,d=dadosCiclo(c,false),durs=(op.durs||(d.periodos||[]).map(fDur));
    const resto=op.resto!=null?op.resto:fSaldo(c,d,null,todayISO).livre;if(resto<=0)return {vazio:true,motivo:'Não há saldo para distribuir neste período aquisitivo.'};
    const concorda=op.concorda!=null?op.concorda:(d.concordaFracionar||!P.fracionarExigeConcordancia);
    const maxP=op.max||fMaxPer(d,P),vagas=maxP-durs.length;if(vagas<=0)return {vazio:true,motivo:'Este período aquisitivo já tem '+maxP+' períodos'+(maxP<P.maxPeriodos?', o máximo com venda de dias.':'.')};
    const todos=op.todos||todosPeriodos(),pesa=p=>p.chave===c.chave||P.intervaloEntreCiclos;
    const amanha=fSoma(todayISO,1),de=amanha>c.coIni?amanha:c.coIni,ate=c.coFim;if(de>ate)return {vazio:true,motivo:'Este período concessivo já acabou.'};
    /* a janela em índices de dia, com 62 dias de folga dos dois lados para as bordas */
    const base=fSoma(de,-62),N=fDias(base,ate)+63,dia=i=>fSoma(base,i);
    const liv=new Uint8Array(N);for(let i=0;i<N;i++)liv[i]=ctx.livre(dia(i))?1:0;
    const antes=new Int16Array(N),depois=new Int16Array(N),util=new Int32Array(N+1);
    for(let i=1;i<N;i++)antes[i]=liv[i-1]?antes[i-1]+1:0;
    for(let i=N-2;i>=0;i--)depois[i]=liv[i+1]?depois[i+1]+1:0;
    for(let i=0;i<N;i++)util[i+1]=util[i]+(liv[i]?0:1);
    let maxRun=0;for(let i=0;i<N;i++)if(antes[i]>maxRun)maxRun=antes[i];
    const i0=fDias(base,de),i1=fDias(base,ate);
    /* op.janela = {de,ate,modo,lm,minFora}: busca com janela (seção 3.2 do plano). O período PRINCIPAL tem exatamente lm dias, nenhum
       outro período novo passa de lm, e o primeiro de lm dias na ordem das datas é o principal e precisa estar na janela. op.exato:
       usa os períodos todos (nenhuma vaga sobra). Sem nenhum dos dois, a conta é a de sempre. */
    const jan=op.janela||null,SS=jan?2:1;
    const Ls=[];if(concorda)for(let L=P.minDemais;L<=resto&&(!jan||L<=jan.lm);L++)Ls.push(L);
    if(!durs.length&&!Ls.includes(resto)&&(!jan||resto<=jan.lm))Ls.push(resto);                 /* o saldo inteiro de uma vez */
    const pesados=todos.filter(pesa),grupos=[],cands=[];
    for(let si=i0;si<=i1;si++){const ds=dia(si);if(!fInicio(ds,ctx).ok)continue;const g={s:si,cands:[]};
      for(const L of Ls){const e=si+L-1;if(e>i1)continue;const n={ini:ds,fim:dia(e)};
        if(todos.some(p=>sobrepoe(p,n))||fIntervalo(n,pesados,P))continue;
        const cn={L,s:si,e,lo:si-antes[si],hi:e+depois[e],desc:antes[si]+L+depois[e],uteis:util[e+1]-util[si],g:grupos.length,id:cands.length};
        if(jan&&L===jan.lm)cn.w=ds>=jan.de&&(jan.modo==='caber'?n.fim<=jan.ate:ds<=jan.ate)&&cn.desc>=(jan.minFora||0);
        g.cands.push(cn);cands.push(cn)}
      if(g.cands.length)grupos.push(g)}
    if(!grupos.length)return {vazio:true,motivo:'Não há datas neste período concessivo onde o saldo caiba, com as regras de início e de intervalo.'};
    if(jan&&!cands.some(x=>x.w))return {vazio:true,motivo:'Não há data na janela pedida onde o período principal caiba, com as regras de início e de intervalo.'};
    const G=grupos.length,R=resto+1,K=vagas+1,ST=R*K*2*SS,at=(r,k,h,s)=>((r*K+k)*2+h)*SS+(s||0),NEG=-1e9,gap=P.intervaloMinDias;
    const prim=x=>{let lo=0,hi=G;while(lo<hi){const m=(lo+hi)>>1;if(grupos[m].s<x)lo=m+1;else hi=m}return lo};
    const BEST=new Float64Array((G+1)*ST).fill(NEG),BARG=new Int32Array((G+1)*ST).fill(-1);
    const T=new Float64Array((G+1)*ST).fill(NEG),TARG=new Int32Array((G+1)*ST).fill(-1);
    const W=new Float64Array(cands.length*ST).fill(NEG),WNX=new Int32Array(cands.length*ST).fill(-1);
    const valido=k=>durs.length+(vagas-k)<=1;   /* um período só: bloco único, sem exigir o de 14 */
    for(let gi=G-1;gi>=0;gi--){
      for(const cn of grupos[gi].cands){
        const nx=prim(cn.e+gap+1),far=Math.max(nx,prim(cn.hi+maxRun+1));
        for(let r=0;r<R;r++)for(let k=0;k<K;k++)for(let h=0;h<2;h++)for(let s=0;s<SS;s++){const w=cn.id*ST+at(r,k,h,s);
          if(r===0){if((valido(k)||h)&&(!op.exato||k===0)&&(!jan||s===1)){W[w]=cn.desc;WNX[w]=-1}continue}
          if(k===0)continue;let best=NEG,arg=-1;
          for(let g2=nx;g2<far;g2++){const b=g2*ST+at(r,k,h,s),v=BEST[b];if(v<=NEG/2)continue;
            const ov=Math.max(0,cn.hi-cands[BARG[b]].lo+1);if(v-ov>best){best=v-ov;arg=BARG[b]}}
          const tf=far*ST+at(r,k,h,s);if(T[tf]>best){best=T[tf];arg=TARG[tf]}
          if(arg>=0&&best>NEG/2){W[w]=cn.desc+best;WNX[w]=arg}}}
      for(let r=1;r<R;r++)for(let k=1;k<K;k++)for(let h=0;h<2;h++)for(let s=0;s<SS;s++){const b=gi*ST+at(r,k,h,s);
        for(const cn of grupos[gi].cands){if(cn.L>r)continue;
          const lm=jan&&cn.L===jan.lm;if(lm&&!s&&!cn.w)continue;   /* o primeiro de lm dias é o principal: tem de estar na janela */
          const v=W[cn.id*ST+at(r-cn.L,k-1,h||cn.L>=P.minMaior?1:0,jan?(lm?1:s):0)];if(v>BEST[b]){BEST[b]=v;BARG[b]=cn.id}}
        const nt=(gi+1)*ST+at(r,k,h,s);T[b]=BEST[b];TARG[b]=BARG[b];if(T[nt]>T[b]){T[b]=T[nt];TARG[b]=TARG[nt]}}}
    const h0=durs.some(x=>x>=P.minMaior)?1:0,raiz=at(resto,vagas,h0,0),total=T[raiz];
    if(total<=NEG/2)return {vazio:true,motivo:'Não há combinação que feche o saldo neste período aquisitivo, com as regras de início, de intervalo e de fracionamento.'};
    const ps=[];let i=TARG[raiz],r=resto,k=vagas,h=h0;
    let sj=0;
    while(i>=0){const cn=cands[i];ps.push({ini:dia(cn.s),fim:dia(cn.e),descanso:cn.desc,uteis:cn.uteis});r-=cn.L;k--;h=h||cn.L>=P.minMaior?1:0;if(jan&&cn.L===jan.lm)sj=1;i=WNX[cn.id*ST+at(r,k,h,sj)]}
    return {periodos:ps,descanso:total,uteis:ps.reduce((a,p)=>a+p.uteis,0),dias:resto}}

  /* index.html:1692-1752 */
  function fDicaOuro(c,ctx){
    const P=ctx.P,d=dadosCiclo(c,false),s=fSaldo(c,d,null,todayISO),durs=(d.periodos||[]).map(fDur),cen=[];
    if(s.livre<=0)return {vazio:true,motivo:'Não há dias livres para planejar neste período aquisitivo.'};
    const roda=(venda,resto,maxTot)=>{const vistos=new Set();
      for(let k=durs.length+1;k<=maxTot;k++){const r=fMelhorCombinacao(c,ctx,{resto,concorda:true,max:k,durs});if(r.vazio)continue;
        const ch=r.periodos.map(p=>p.ini+p.fim).join('|');if(vistos.has(ch))continue;vistos.add(ch);
        cen.push({venda,dias:resto,n:r.periodos.length,periodos:r.periodos,fora:r.descanso,uteis:r.uteis,ganho:r.descanso-resto,rende:r.descanso/resto})}};
    const maxAb=Math.floor(s.direito*P.abonoFracao+1e-9),jaVende=d.abono>0;
    roda(0,s.livre,fMaxPer(d,P));
    /* vender um terço (CLT, art. 143): só entra se ainda não há venda informada, se sobra o que tirar e se o prazo do pedido não passou */
    const prazoVenda=fSoma(c.aqFim,-P.abonoPrazoDias),podeVender=!jaVende&&maxAb>0&&s.livre-maxAb>0&&todayISO<=prazoVenda;
    if(podeVender)roda(maxAb,s.livre-maxAb,Math.min(P.maxPeriodos,P.maxPeriodosComAbono||P.maxPeriodos));
    if(!cen.length)return {vazio:true,motivo:'Não há combinação que feche os dias neste período concessivo, com as regras de início, de intervalo e de fracionamento.'};
    /* a dica de ouro: mais dias fora por dia de férias; no empate, mais dias fora */
    cen.sort((a,b)=>b.rende-a.rende||b.fora-a.fora||a.n-b.n);
    return {cenarios:cen,livre:s.livre,jaVende:jaVende?d.abono:0,semVenda:jaVende?'':!podeVender?(todayISO>prazoVenda?'o prazo para pedir a venda de dias deste período aquisitivo terminou em '+br(prazoVenda):''):cen.some(x=>x.venda)?'':'com os períodos já registrados, vender dias não fecha nas regras de fracionamento'}}
  const fOuroRot=(x,ja)=>(x.venda?`Vendendo ${x.venda} dias`:ja?`${ja} dias já vendidos · sem venda adicional`:'Sem vender dias')+' · '+(x.n===1?'de uma vez':`em ${x.n} períodos`);
  const fOuroNum=v=>v.toFixed(2).replace('.',',');
  /* o que dá para escolher, sem rodar o motor: venda possível ou não, e quantos períodos ainda cabem */
  function fOuroBase(c){const P=fParam(),d=dadosCiclo(c,false),s=fSaldo(c,d,null,todayISO),durs=(d.periodos||[]).map(fDur),tinha=durs.length,maxAb=Math.floor(s.direito*P.abonoFracao+1e-9),prazo=fSoma(c.aqFim,-P.abonoPrazoDias);
    const maxComTot=Math.min(P.maxPeriodos,P.maxPeriodosComAbono||P.maxPeriodos);
    /* a venda só entra se ainda cabe: não há venda informada, o prazo não passou, sobram dias e, com o que já está
       registrado, o resto ainda fecha nas regras (um período de pelo menos 14 dias, no máximo 2 períodos com venda) */
    const venda=d.abono>0?{ja:d.abono}:maxAb<=0||s.livre-maxAb<=0?{nao:'não sobrariam dias para tirar depois da venda'}:todayISO>prazo?{nao:'o prazo para pedir a venda terminou em '+br(prazo)}
      :!fCompletavel(durs,s.livre-maxAb,true,maxComTot)?{nao:(tinha?'com '+(tinha===1?'o período já registrado':'os períodos já registrados')+', ':'')+'vender '+maxAb+' dias deixaria '+(s.livre-maxAb)+' para tirar, e isso não fecha nas regras (um período de pelo menos '+P.minMaior+' dias e no máximo '+maxComTot+' períodos com venda)'+(s.planejado&&fCompletavel((d.periodos||[]).filter(p=>p.estado!=='planejado').map(fDur),s.livre+s.planejado-maxAb,true,maxComTot)?'. Se a ideia é vender, apague antes a programação, na aba Histórico, e volte aqui':'')}:{pode:maxAb};
    /* em quantos períodos novos ainda dá para tirar os dias, pela conta das regras e com o que já está registrado */
    const cabe=(resto,max)=>[1,2,3].filter(n=>fOuroCabe(durs,resto,n,max));
    return {P,s,livre:s.livre,tinha,maxAb,maxComTot,venda,nSem:cabe(s.livre,fMaxPer(d,P)),nCom:venda.pode?cabe(s.livre-maxAb,maxComTot):[]}}
  /* dá para tirar "resto" dias em exatamente n períodos novos, somados aos que já existem (durs)? */
  function fOuroCabe(durs,resto,n,max){if(resto<n||durs.length+n>max)return false;const ok=p=>fCombinacao(durs.concat(p),true,max).ok;
    if(n===1)return ok([resto]);
    if(n===2){for(let a=1;a*2<=resto;a++)if(ok([a,resto-a]))return true;return false}
    for(let a=1;a<resto;a++)for(let b=a;a+b<resto;b++)if(ok([a,b,resto-a-b]))return true;
    return false}
  /* Busca com janela (seção 3.2 do plano). Preferências: janela {de,ate,modo:'comecar'|'caber'}, minGozo e minFora (dias, do período
     PRINCIPAL), vender 'nao'|'maximo'|'tanto_faz', periodos 1|2|3 (ou nada). O período principal é o de mais dias de gozo (no empate, o
     que começa mais cedo); a janela e os mínimos valem para ele, os outros ficam livres. Devolve até 3 opções, uma por (venda, número de
     períodos), ordenadas como a Dica de Ouro: mais dias fora por dia de férias. Nunca relaxa a preferência: sem resposta, diz o motivo. */
  function buscaComJanela(c,ctx,pref){
    pref=pref||{};const P=ctx.P,d=dadosCiclo(c,false),s=fSaldo(c,d,null,todayISO),durs=(d.periodos||[]).map(fDur);
    if(s.livre<=0)return {vazio:true,codigo:'SEM_SALDO',motivo:'Não há dias livres para planejar neste período aquisitivo.'};
    const jn=pref.janela||{},de=jn.de||'0000-01-01',ate=jn.ate||'9999-12-31',modo=jn.modo==='caber'?'caber':'comecar';
    const maxAb=Math.floor(s.direito*P.abonoFracao+1e-9),jaVende=d.abono>0,prazoVenda=fSoma(c.aqFim,-P.abonoPrazoDias);
    const podeVender=!jaVende&&maxAb>0&&s.livre-maxAb>0&&todayISO<=prazoVenda,vend=pref.vender||'tanto_faz',cen=[],lista=[];
    if(vend!=='maximo')lista.push({venda:0,resto:s.livre,maxTot:fMaxPer(d,P)});
    if(vend!=='nao'&&podeVender)lista.push({venda:maxAb,resto:s.livre-maxAb,maxTot:Math.min(P.maxPeriodos,P.maxPeriodosComAbono||P.maxPeriodos)});
    if(!lista.length)return {vazio:true,codigo:'VENDA_IMPOSSIVEL',motivo:jaVende?'Já há dias vendidos neste período aquisitivo.':todayISO>prazoVenda?'O prazo para pedir a venda de dias terminou em '+br(prazoVenda)+'.':'Vender dias não cabe neste período aquisitivo.'};
    for(const {venda,resto,maxTot} of lista)for(const n of (pref.periodos?[pref.periodos]:[1,2,3])){
      if(durs.length+n>maxTot||!fOuroCabe(durs,resto,n,maxTot))continue;
      /* o período principal é o maior dos novos: de resto/n até o que sobra quando os outros têm o mínimo */
      const lms=n===1?[resto]:[];if(n>1)for(let L=Math.ceil(resto/n);L<=resto-(n-1)*P.minDemais;L++)lms.push(L);
      let melhor=null;
      for(const lm of lms){if(lm<(pref.minGozo||0))continue;
        const r=fMelhorCombinacao(c,ctx,{resto,concorda:true,max:durs.length+n,durs,exato:true,janela:{de,ate,modo,lm,minFora:pref.minFora||0}});
        if(!r.vazio&&(!melhor||r.descanso>melhor.descanso))melhor=r}
      if(!melhor)continue;
      const longos=melhor.periodos.map(p=>fDur(p)),mx=Math.max(...longos),prin=longos.indexOf(mx);
      cen.push({venda,dias:resto,n:melhor.periodos.length,periodos:melhor.periodos.map((p,i)=>({...p,principal:i===prin})),fora:melhor.descanso,uteis:melhor.uteis,ganho:melhor.descanso-resto,rende:melhor.descanso/resto})}
    if(!cen.length)return {vazio:true,codigo:'NADA_NA_JANELA',motivo:'Não há combinação que respeite o que foi pedido, com as regras de início, de intervalo e de fracionamento.'};
    cen.sort((a,b)=>b.rende-a.rende||b.fora-a.fora||a.n-b.n||(a.periodos[0].ini<b.periodos[0].ini?-1:1));
    return {opcoes:cen.slice(0,3),livre:s.livre,podeVender}}

  /* index.html:1840-1843 */
  function prazoPeriodo(p){const P=fParam(),h=todayISO;
    if(p.estado==='planejado'){const lim=fSoma(p.ini,-P.antecedenciaDias);return lim>=h?`programar até ${br(lim)}`:`a menos de ${P.antecedenciaDias} dias: pedido excepcional`}
    if(p.estado==='aprovado'&&p.ini>h){const lim=fSoma(p.ini,-P.avisoDias);return `aviso de férias até ${br(lim)}`}
    return ''}

  return {
    FERIAS_PARAM,
    FERIAS_DIREITOS,
    fNum,
    fDataNum,
    fSoma,
    fDias,
    fWd,
    fDur,
    fCiclos,
    fSaldo,
    fFaltasCiclo,
    fCombinacao,
    validaFerias,
    validaPeriodoFer,
    dadosCiclo,
    ciclosAgora,
    pendencias,
    fParam,
    fCalendario,
    fContexto,
    fFila,
    fInicio,
    fAvalia,
    fMelhorCombinacao,
    fDicaOuro,
    fOuroBase,
    fOuroCabe,
    buscaComJanela,
    prazoPeriodo,
    cicloNovo,
    hoje: () => todayISO,
  };
}
