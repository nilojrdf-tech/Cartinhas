-- Cartinhas no Supabase: tabelas, regras de acesso (RLS) e funções.
-- Tudo com o prefixo cartinhas_ para conviver com outros apps no mesmo projeto.
-- Quem entra é um usuário do Supabase Auth cujo e-mail é <matrícula>@cartinhas.invalid
-- (nenhum e-mail é enviado). Sem linha em cartinhas_conta, o usuário não vê nem grava nada.

create table public.cartinhas_conta (
  user_id   uuid primary key references auth.users(id) on delete cascade,
  matricula text not null unique check (matricula ~ '^[0-9]{8}$'),
  nome      text,
  admin     boolean not null default false,
  criada_em timestamptz not null default now()
);

create table public.cartinhas_convite (
  id        bigint generated always as identity primary key,
  matricula text not null check (matricula ~ '^[0-9]{8}$'),
  tipo      text not null default 'convite' check (tipo in ('convite', 'senha')),
  admin     boolean not null default false,
  code_hash text not null unique,                 -- só o sha256 do código fica aqui
  estado    text not null default 'pendente' check (estado in ('pendente', 'usado', 'cancelado')),
  criado_em timestamptz not null default now(),
  expira_em timestamptz not null
);
create index cartinhas_convite_matricula on public.cartinhas_convite (matricula, estado);

create table public.cartinhas_dia (
  user_id     uuid not null references auth.users(id) on delete cascade,
  data        date not null,
  rev         integer not null default 1,
  marcas      text not null default '',
  srp_marcas  text not null default '',
  tipo        text not null default 'util',
  tipo_manual boolean not null default false,
  abono       text,
  obs         text not null default '',
  carga       integer,
  srp         jsonb,
  futuro      boolean not null default false,
  salvo_em    timestamptz not null default now(),
  primary key (user_id, data)
);

create table public.cartinhas_mes (
  user_id  uuid not null references auth.users(id) on delete cascade,
  ym       text not null check (ym ~ '^[0-9]{4}-[0-9]{2}$'),
  meta     jsonb,
  salvo_em timestamptz not null default now(),
  primary key (user_id, ym)
);

comment on table public.cartinhas_conta is 'Cartinhas: uma linha por pessoa com acesso (matrícula, titular, administrador).';
comment on table public.cartinhas_convite is 'Cartinhas: convites (vagas) e links de senha nova. Só o sha256 do código fica aqui.';
comment on table public.cartinhas_dia is 'Cartinhas: ponto por conta e por dia, com revisão por dia. Escrita só pela função cartinhas_gravar.';
comment on table public.cartinhas_mes is 'Cartinhas: dados do mês (titular e totais do SRP).';

alter table public.cartinhas_conta enable row level security;
alter table public.cartinhas_convite enable row level security;
alter table public.cartinhas_dia enable row level security;
alter table public.cartinhas_mes enable row level security;

revoke all on public.cartinhas_conta, public.cartinhas_convite, public.cartinhas_dia, public.cartinhas_mes from anon, authenticated;
grant select on public.cartinhas_conta, public.cartinhas_dia, public.cartinhas_mes to authenticated;

create policy cartinhas_conta_propria on public.cartinhas_conta for select to authenticated using (user_id = (select auth.uid()));
create policy cartinhas_dia_proprio   on public.cartinhas_dia   for select to authenticated using (user_id = (select auth.uid()));
create policy cartinhas_mes_proprio   on public.cartinhas_mes   for select to authenticated using (user_id = (select auth.uid()));
-- cartinhas_convite: sem política, ninguém lê pela API; só as funções abaixo mexem.

-- ---------- ajudantes (não expostos) ----------

create function public.cartinhas_hash(p text) returns text
language sql immutable set search_path = '' as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

create function public.cartinhas_dia_json(r public.cartinhas_dia) returns jsonb
language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'd', to_char(r.data, 'YYYY-MM-DD'), 'rev', r.rev, 'marcas', r.marcas, 'srpMarcas', r.srp_marcas,
    'tipo', r.tipo, 'tipoManual', r.tipo_manual, 'abono', r.abono, 'obs', r.obs, 'carga', r.carga,
    'srp', r.srp, 'futuro', r.futuro, 'salvoEm', (extract(epoch from r.salvo_em) * 1000)::bigint)
$$;

create function public.cartinhas_eh_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.cartinhas_conta where user_id = (select auth.uid()) and admin)
$$;

create function public.cartinhas_vagas() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'ativas', a.n, 'reservadas', r.n, 'total', 10, 'livres', 10 - a.n - r.n)
  from (select count(*)::int n from public.cartinhas_conta) a,
       (select count(*)::int n from public.cartinhas_convite
         where tipo = 'convite' and estado = 'pendente' and expira_em > now()) r
$$;

create function public.cartinhas_exige_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Sua sessão acabou. Entre de novo.' using errcode = '28000';
  end if;
  if not public.cartinhas_eh_admin() then
    raise exception 'Somente o administrador faz isso.' using errcode = '42501';
  end if;
end $$;

-- ---------- conta ----------

create function public.cartinhas_eu() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('matricula', matricula, 'admin', admin, 'nome', nome)
    from public.cartinhas_conta where user_id = (select auth.uid())
$$;

-- ---------- administração ----------

create function public.cartinhas_convidar(p_matricula text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_codigo text; v_id bigint; v_exp timestamptz := now() + interval '48 hours';
begin
  perform public.cartinhas_exige_admin();
  if p_matricula is null or p_matricula !~ '^[0-9]{8}$' then
    raise exception 'A matrícula tem oito algarismos.' using errcode = '22023';
  end if;
  if exists (select 1 from public.cartinhas_conta where matricula = p_matricula) then
    raise exception 'Essa matrícula já tem conta.' using errcode = '23505';
  end if;
  if exists (select 1 from public.cartinhas_convite where matricula = p_matricula and tipo = 'convite'
              and estado = 'pendente' and expira_em > now()) then
    raise exception 'Essa matrícula já tem um convite aberto. Renove ou cancele o que existe.' using errcode = '23505';
  end if;
  if (public.cartinhas_vagas() ->> 'livres')::int <= 0 then
    raise exception 'As 10 vagas estão ocupadas entre contas ativas e convites válidos.' using errcode = '53400';
  end if;
  v_codigo := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.cartinhas_convite (matricula, code_hash, expira_em)
    values (p_matricula, public.cartinhas_hash(v_codigo), v_exp) returning id into v_id;
  return jsonb_build_object('id', v_id, 'matricula', p_matricula, 'expiraEm', v_exp, 'codigo', v_codigo);
end $$;

create function public.cartinhas_renovar(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c public.cartinhas_convite; v_codigo text; v_exp timestamptz := now() + interval '48 hours';
begin
  perform public.cartinhas_exige_admin();
  select * into c from public.cartinhas_convite where id = p_id and tipo = 'convite' and estado = 'pendente' for update;
  if not found then raise exception 'Esse convite não existe mais.' using errcode = 'P0002'; end if;
  if c.expira_em <= now() and (public.cartinhas_vagas() ->> 'livres')::int <= 0 then
    raise exception 'As 10 vagas estão ocupadas entre contas ativas e convites válidos.' using errcode = '53400';
  end if;
  v_codigo := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update public.cartinhas_convite set code_hash = public.cartinhas_hash(v_codigo), expira_em = v_exp, criado_em = now()
   where id = p_id;
  return jsonb_build_object('id', p_id, 'matricula', c.matricula, 'expiraEm', v_exp, 'codigo', v_codigo);
end $$;

create function public.cartinhas_cancelar(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform public.cartinhas_exige_admin();
  update public.cartinhas_convite set estado = 'cancelado' where id = p_id and estado = 'pendente';
  return jsonb_build_object('cancelado', true);
end $$;

create function public.cartinhas_convites() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartinhas_exige_admin();
  return jsonb_build_object(
    'convites', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'matricula', matricula, 'email', '', 'estado', estado,
        'expira_em', (extract(epoch from expira_em) * 1000)::bigint) order by criado_em)
      from public.cartinhas_convite where tipo = 'convite' and estado = 'pendente' and expira_em > now()), '[]'),
    'vagas', public.cartinhas_vagas());
end $$;

create function public.cartinhas_contas() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.cartinhas_exige_admin();
  return jsonb_build_object(
    'contas', coalesce((select jsonb_agg(jsonb_build_object(
        'id', user_id, 'matricula', matricula, 'email', coalesce(nome, ''), 'admin', admin, 'ativa', true,
        'criada_em', (extract(epoch from criada_em) * 1000)::bigint) order by criada_em)
      from public.cartinhas_conta), '[]'),
    'vagas', public.cartinhas_vagas());
end $$;

create function public.cartinhas_link_senha(p_user uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_mat text; v_codigo text; v_exp timestamptz := now() + interval '60 minutes';
begin
  perform public.cartinhas_exige_admin();
  select matricula into v_mat from public.cartinhas_conta where user_id = p_user;
  if v_mat is null then raise exception 'Conta não encontrada.' using errcode = 'P0002'; end if;
  update public.cartinhas_convite set estado = 'cancelado'
   where matricula = v_mat and tipo = 'senha' and estado = 'pendente';
  v_codigo := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into public.cartinhas_convite (matricula, tipo, code_hash, expira_em)
    values (v_mat, 'senha', public.cartinhas_hash(v_codigo), v_exp);
  return jsonb_build_object('matricula', v_mat, 'expiraEm', v_exp, 'codigo', v_codigo);
end $$;

-- ---------- códigos (usados pela função de borda, com a chave de serviço) ----------

create function public.cartinhas_validar(p_codigo text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', id, 'tipo', tipo, 'matricula', matricula, 'admin', admin)
    from public.cartinhas_convite
   where code_hash = public.cartinhas_hash(p_codigo) and estado = 'pendente' and expira_em > now()
$$;

create function public.cartinhas_ativar(p_codigo text, p_matricula text, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.cartinhas_convite;
begin
  select * into c from public.cartinhas_convite
   where code_hash = public.cartinhas_hash(p_codigo) and tipo = 'convite' and estado = 'pendente' and expira_em > now()
   for update;
  if not found or c.matricula <> p_matricula then
    raise exception 'Convite inválido ou matrícula diferente da do convite.' using errcode = 'P0002';
  end if;
  if (select count(*) from public.cartinhas_conta) >= 10 then
    raise exception 'As vagas acabaram enquanto o convite estava aberto.' using errcode = '53400';
  end if;
  insert into public.cartinhas_conta (user_id, matricula, admin) values (p_user, c.matricula, c.admin);
  update public.cartinhas_convite set estado = 'usado' where id = c.id;
end $$;

create function public.cartinhas_consumir_senha(p_codigo text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare c public.cartinhas_convite; v_user uuid;
begin
  select * into c from public.cartinhas_convite
   where code_hash = public.cartinhas_hash(p_codigo) and tipo = 'senha' and estado = 'pendente' and expira_em > now()
   for update;
  if not found then raise exception 'Esse link não vale mais.' using errcode = 'P0002'; end if;
  select user_id into v_user from public.cartinhas_conta where matricula = c.matricula;
  update public.cartinhas_convite set estado = 'usado' where id = c.id;
  return v_user;
end $$;

-- ---------- ponto ----------

create function public.cartinhas_meses() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('meses', coalesce(jsonb_agg(jsonb_build_object(
      'ym', d.ym, 'dias', d.n, 'salvoEm', (extract(epoch from d.t) * 1000)::bigint, 'meta', m.meta) order by d.ym), '[]'))
  from (select to_char(data, 'YYYY-MM') ym, count(*)::int n, max(salvo_em) t
          from public.cartinhas_dia where user_id = (select auth.uid()) group by 1) d
  left join public.cartinhas_mes m on m.user_id = (select auth.uid()) and m.ym = d.ym
$$;

create function public.cartinhas_ler_mes(p_ym text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_ini date; v_meta jsonb;
begin
  if p_ym is null or p_ym !~ '^[0-9]{4}-[0-9]{2}$' then
    raise exception 'Mês inválido.' using errcode = '22023';
  end if;
  v_ini := (p_ym || '-01')::date;
  select meta into v_meta from public.cartinhas_mes where user_id = (select auth.uid()) and ym = p_ym;
  return jsonb_build_object('ym', p_ym, 'meta', v_meta, 'dias', coalesce((
    select jsonb_agg(public.cartinhas_dia_json(d) order by d.data) from public.cartinhas_dia d
     where d.user_id = (select auth.uid()) and d.data >= v_ini and d.data < v_ini + interval '1 month'), '[]'));
end $$;

-- Grava um lote de dias numa transação só. Revisão igual à do banco grava e sobe; revisão
-- atrasada vira conflito (nada daquele dia é gravado e volta a versão do servidor).
create function public.cartinhas_gravar(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  v_ym text := p ->> 'ym';
  v_dias jsonb := p -> 'dias';
  v_meta jsonb := case when jsonb_typeof(p -> 'meta') = 'object' then p -> 'meta' else null end;
  x jsonb; d date; v_rev int; v_atual int; atual public.cartinhas_dia;
  salvos jsonb := '[]'; conflitos jsonb := '[]';
  v_nome_rel text; v_nome_conta text; v_vistos text[] := '{}';
begin
  if uid is null then raise exception 'Sua sessão acabou. Entre de novo.' using errcode = '28000'; end if;
  select nome into v_nome_conta from public.cartinhas_conta where user_id = uid;
  if not found then raise exception 'Esta conta não tem acesso ao Cartinhas.' using errcode = '42501'; end if;
  if v_ym is not null and v_ym !~ '^[0-9]{4}-[0-9]{2}$' then raise exception 'Mês inválido.' using errcode = '22023'; end if;
  if jsonb_typeof(v_dias) is distinct from 'array' then raise exception 'Lista de dias ausente.' using errcode = '22023'; end if;
  if jsonb_array_length(v_dias) > 400 then raise exception 'Dias demais num envio só.' using errcode = '22023'; end if;

  -- valida tudo antes de gravar qualquer coisa
  for x in select * from jsonb_array_elements(v_dias) loop
    if jsonb_typeof(x) <> 'object' or coalesce(x ->> 'd', '') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception 'Dia inválido.' using errcode = '22023';
    end if;
    begin d := (x ->> 'd')::date; exception when others then
      raise exception 'Data inexistente: %', x ->> 'd' using errcode = '22023';
    end;
    if v_ym is not null and left(x ->> 'd', 7) <> v_ym then raise exception 'Há dias fora do mês informado.' using errcode = '22023'; end if;
    if (x ->> 'd') = any (v_vistos) then raise exception 'O dia % veio duas vezes no mesmo envio.', x ->> 'd' using errcode = '22023'; end if;
    v_vistos := v_vistos || (x ->> 'd');
    if coalesce(x ->> 'tipo', 'util') not in ('util', 'folga', 'feriado', 'ferias') then
      raise exception 'Tipo de dia desconhecido em %.', x ->> 'd' using errcode = '22023';
    end if;
    if coalesce(x ->> 'abono', '') <> '' and (x ->> 'abono') !~ '^(-?[0-9]{1,3}:[0-5][0-9]|-)$' then
      raise exception 'Abono inválido em %.', x ->> 'd' using errcode = '22023';
    end if;
    if coalesce(x ->> 'carga', '') <> '' and ((x ->> 'carga') !~ '^[0-9]{1,4}$' or (x ->> 'carga')::int > 1440) then
      raise exception 'Jornada inválida em %.', x ->> 'd' using errcode = '22023';
    end if;
    if coalesce(x ->> 'rev', '0') !~ '^[0-9]{1,9}$' then raise exception 'Revisão inválida em %.', x ->> 'd' using errcode = '22023'; end if;
    if length(coalesce(x ->> 'marcas', '')) > 120 or length(coalesce(x ->> 'srpMarcas', '')) > 120
       or length(coalesce(x ->> 'obs', '')) > 200 then
      raise exception 'Texto longo demais em %.', x ->> 'd' using errcode = '22023';
    end if;
    if jsonb_typeof(x -> 'srp') not in ('object', 'null') and x ? 'srp' then
      raise exception 'Totais do SRP inválidos em %.', x ->> 'd' using errcode = '22023';
    end if;
  end loop;

  -- o titular do relatório precisa bater com o da conta, antes de gravar qualquer dia
  v_nome_rel := btrim(coalesce(v_meta ->> 'nome', ''));
  if v_nome_rel <> '' then
    if v_nome_conta is null then
      update public.cartinhas_conta set nome = v_nome_rel where user_id = uid;
      v_nome_conta := v_nome_rel;
    elsif upper(btrim(v_nome_conta)) <> upper(v_nome_rel) and not coalesce((p ->> 'confirmaTitular')::boolean, false) then
      return jsonb_build_object('erro', 'titular_diferente', 'daConta', v_nome_conta, 'doArquivo', v_nome_rel,
        'recado', 'Este relatório está em nome de ' || v_nome_rel || ', e esta conta é de ' || v_nome_conta
          || '. Nada foi gravado, para não misturar o ponto de duas pessoas.');
    end if;
  end if;

  for x in select * from jsonb_array_elements(v_dias) loop
    d := (x ->> 'd')::date;
    v_rev := coalesce((x ->> 'rev')::int, 0);
    select * into atual from public.cartinhas_dia where user_id = uid and data = d for update;
    v_atual := case when found then atual.rev else 0 end;   -- fora do IF: o THEN do CASE confunde o PL/pgSQL
    if v_rev <> v_atual then
      conflitos := conflitos || jsonb_build_object('d', x ->> 'd', 'revEnviada', v_rev,
        'dele', case when atual.user_id is not null then public.cartinhas_dia_json(atual) else null end);
      continue;
    end if;
    v_rev := v_rev + 1;
    insert into public.cartinhas_dia (user_id, data, rev, marcas, srp_marcas, tipo, tipo_manual, abono, obs, carga, srp, futuro, salvo_em)
    values (uid, d, v_rev, coalesce(x ->> 'marcas', ''), coalesce(x ->> 'srpMarcas', ''), coalesce(x ->> 'tipo', 'util'),
      coalesce((x ->> 'tipoManual')::boolean, false), nullif(x ->> 'abono', ''), coalesce(x ->> 'obs', ''),
      nullif(x ->> 'carga', '')::int, case when jsonb_typeof(x -> 'srp') = 'object' then x -> 'srp' else null end,
      coalesce((x ->> 'futuro')::boolean, false), now())
    on conflict (user_id, data) do update set rev = excluded.rev, marcas = excluded.marcas,
      srp_marcas = excluded.srp_marcas, tipo = excluded.tipo, tipo_manual = excluded.tipo_manual,
      abono = excluded.abono, obs = excluded.obs, carga = excluded.carga, srp = excluded.srp,
      futuro = excluded.futuro, salvo_em = excluded.salvo_em;
    salvos := salvos || jsonb_build_object('d', x ->> 'd', 'rev', v_rev);
  end loop;

  if v_ym is not null then
    insert into public.cartinhas_mes (user_id, ym, meta, salvo_em) values (uid, v_ym, coalesce(v_meta, '{}'), now())
    on conflict (user_id, ym) do update set meta = coalesce(public.cartinhas_mes.meta, '{}') || coalesce(v_meta, '{}'), salvo_em = now();
  end if;
  return jsonb_build_object('salvos', salvos, 'conflitos', conflitos, 'titular', v_nome_conta);
end $$;

-- ---------- quem pode chamar o quê ----------
-- Só as funções do Cartinhas; as dos outros apps do projeto não são tocadas.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as assinatura from pg_proc p
            join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'cartinhas\_%' loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.assinatura);
  end loop;
end $$;

grant execute on function public.cartinhas_vagas() to anon, authenticated;
grant execute on function public.cartinhas_eu(), public.cartinhas_convidar(text), public.cartinhas_renovar(bigint),
  public.cartinhas_cancelar(bigint), public.cartinhas_convites(), public.cartinhas_contas(),
  public.cartinhas_link_senha(uuid), public.cartinhas_meses(), public.cartinhas_ler_mes(text),
  public.cartinhas_gravar(jsonb) to authenticated;
grant execute on function public.cartinhas_validar(text), public.cartinhas_ativar(text, text, uuid),
  public.cartinhas_consumir_senha(text) to service_role;
