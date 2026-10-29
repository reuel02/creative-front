-- =============================================================================
-- Controle de acessos (admin / líder do Creative / líder de departamento /
-- voluntário), disponibilidade, múltiplos departamentos, cancelamento e RLS.
--
-- COMO APLICAR: Supabase → SQL Editor → cole TODO este arquivo → Run.
-- É idempotente (pode ser executado mais de uma vez).
--
-- ATENÇÃO: o bloco "RLS" remove as policies antigas das tabelas do schema
-- `creative` e recria as novas. Se você tinha policies personalizadas, anote-as
-- antes (select * from pg_policies where schemaname = 'creative').
--
-- Pressupõe que a sessão do banco está em UTC (padrão do Supabase) e que os
-- horários dos cultos são gravados como "hora local escrita em UTC" (como o app
-- já faz hoje: '2026-11-01T18:00:00' = 18:00 do horário de Brasília).
-- =============================================================================

-- ─── Tabelas novas / colunas novas ──────────────────────────────────────────

create table if not exists creative.perfis (
  user_id         uuid primary key references auth.users(id) on delete cascade,
  nome            text not null default '',
  email           text,
  role            text not null default 'voluntario'
                    check (role in ('admin','lider_creative','lider_departamento','voluntario')),
  perfil_completo boolean not null default false,
  criado_em       timestamptz not null default now()
);

alter table creative.voluntarios
  add column if not exists user_id uuid unique references auth.users(id) on delete set null;

alter table creative.escala_voluntarios
  add column if not exists lembrete_enviado boolean not null default false;

create table if not exists creative.voluntario_departamentos (
  voluntario_id   bigint not null references creative.voluntarios(id)   on delete cascade,
  departamento_id bigint not null references creative.departamentos(id) on delete cascade,
  primary key (voluntario_id, departamento_id)
);

create table if not exists creative.lider_departamentos (
  user_id         uuid   not null references auth.users(id)             on delete cascade,
  departamento_id bigint not null references creative.departamentos(id) on delete cascade,
  primary key (user_id, departamento_id)
);

-- Ausência de linha = DISPONÍVEL (padrão). Só gravamos quando há escolha.
create table if not exists creative.disponibilidades (
  voluntario_id  bigint  not null references creative.voluntarios(id) on delete cascade,
  culto_id       bigint  not null references creative.cultos(id)      on delete cascade,
  disponivel     boolean not null default true,
  atualizado_em  timestamptz not null default now(),
  primary key (voluntario_id, culto_id)
);

create table if not exists creative.cancelamentos (
  id             bigint generated always as identity primary key,
  escala_id      bigint,
  culto_id       bigint,
  departamento_id bigint,
  voluntario_id  bigint,
  cancelado_em   timestamptz not null default now()
);

create index if not exists idx_escalas_departamento   on creative.escalas(departamento_id);
create index if not exists idx_escalas_data_hora      on creative.escalas(data_hora);
create index if not exists idx_escalas_culto          on creative.escalas(culto_id);
create index if not exists idx_ev_escala              on creative.escala_voluntarios(escala_id);
create index if not exists idx_ev_voluntario          on creative.escala_voluntarios(voluntario_id);
create index if not exists idx_vd_departamento        on creative.voluntario_departamentos(departamento_id);
create index if not exists idx_disp_culto             on creative.disponibilidades(culto_id);

-- Voluntários já existentes mantêm o departamento atual na nova tabela N:N
insert into creative.voluntario_departamentos (voluntario_id, departamento_id)
select id, departamento_id from creative.voluntarios where departamento_id is not null
on conflict do nothing;

-- Máximo de 2 departamentos por voluntário
create or replace function creative.trg_max_dois_departamentos()
returns trigger language plpgsql as $$
begin
  if (select count(*) from creative.voluntario_departamentos
       where voluntario_id = new.voluntario_id) >= 2 then
    raise exception 'Um voluntário pode servir em no máximo 2 departamentos';
  end if;
  return new;
end $$;

drop trigger if exists max_dois_departamentos on creative.voluntario_departamentos;
create trigger max_dois_departamentos
  before insert on creative.voluntario_departamentos
  for each row execute function creative.trg_max_dois_departamentos();

-- ─── Funções auxiliares de permissão (SECURITY DEFINER evita recursão de RLS) ─

create or replace function creative.fn_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from creative.perfis where user_id = auth.uid()
$$;

create or replace function creative.fn_is_gestor() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(creative.fn_role() in ('admin','lider_creative'), false)
$$;

create or replace function creative.fn_is_lider() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(creative.fn_role() in ('admin','lider_creative','lider_departamento'), false)
$$;

create or replace function creative.fn_lidera(p_dept bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select creative.fn_is_gestor()
      or exists (select 1 from creative.lider_departamentos
                  where user_id = auth.uid() and departamento_id = p_dept)
$$;

create or replace function creative.fn_voluntario_id() returns bigint
language sql stable security definer set search_path = '' as $$
  select id from creative.voluntarios where user_id = auth.uid()
$$;

create or replace function creative.fn_lidera_escala(p_escala bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from creative.escalas e
                  where e.id = p_escala and creative.fn_lidera(e.departamento_id))
$$;

create or replace function creative.fn_lidera_voluntario(p_vol bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1
      from creative.voluntario_departamentos vd
      join creative.lider_departamentos ld on ld.departamento_id = vd.departamento_id
     where vd.voluntario_id = p_vol and ld.user_id = auth.uid())
$$;

create or replace function creative.fn_voluntario_na_escala(p_escala bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from creative.escala_voluntarios ev
                  where ev.escala_id = p_escala
                    and ev.voluntario_id = creative.fn_voluntario_id())
$$;

-- Hora "literal" (sem fuso) em texto ISO: '2026-11-01T18:00:00'
create or replace function creative.fn_literal(p_ts timestamptz) returns text
language sql immutable set search_path = '' as $$
  select to_char(p_ts at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS')
$$;

grant execute on all functions in schema creative to authenticated, service_role;

-- ─── Novo usuário → perfil automático (papel padrão: voluntário) ────────────

create or replace function creative.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into creative.perfis (user_id, nome, email)
  values (
    new.id,
    coalesce(
      new.raw_user_meta_data->>'nome',
      new.raw_user_meta_data->>'full_name',
      new.raw_user_meta_data->>'name',
      ''
    ),
    new.email
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created_creative on auth.users;
create trigger on_auth_user_created_creative
  after insert on auth.users
  for each row execute function creative.handle_new_user();

-- Usuários que já existiam no Supabase Auth entram com perfil_completo = false
-- para passarem pelo fluxo de primeiro acesso (/onboarding) ao logarem
insert into creative.perfis (user_id, nome, email, role, perfil_completo)
select u.id,
       coalesce(
         u.raw_user_meta_data->>'nome',
         u.raw_user_meta_data->>'full_name',
         u.raw_user_meta_data->>'name',
         ''
       ),
       u.email,
       'voluntario',
       false
  from auth.users u
on conflict (user_id) do nothing;

-- Só o administrador geral mexe no papel "admin"
create or replace function creative.trg_proteger_role() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.role is distinct from old.role then
    if (new.role = 'admin' or old.role = 'admin') and creative.fn_role() <> 'admin' then
      raise exception 'Somente o administrador geral pode alterar o papel de administrador';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists proteger_role on creative.perfis;
create trigger proteger_role before update on creative.perfis
  for each row execute function creative.trg_proteger_role();

-- ─── RPCs ────────────────────────────────────────────────────────────────────

-- Primeiro acesso do voluntário: nome + 1 ou 2 departamentos
create or replace function creative.fn_completar_perfil(p_nome text, p_departamentos bigint[])
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_vol  bigint;
  v_dept bigint;
  v_deps bigint[];
begin
  if v_uid is null then raise exception 'Não autenticado'; end if;
  if coalesce(trim(p_nome), '') = '' then raise exception 'Informe seu nome'; end if;

  select array(select distinct unnest(p_departamentos)) into v_deps;
  if v_deps is null or cardinality(v_deps) < 1 or cardinality(v_deps) > 2 then
    raise exception 'Selecione 1 ou 2 departamentos';
  end if;

  select id into v_vol from creative.voluntarios where user_id = v_uid;
  if v_vol is null then
    insert into creative.voluntarios (nome, cargo, departamento_id, ativo, user_id)
    values (trim(p_nome), 'Voluntário', v_deps[1], true, v_uid)
    returning id into v_vol;
  else
    update creative.voluntarios
       set nome = trim(p_nome), departamento_id = v_deps[1]
     where id = v_vol;
    delete from creative.voluntario_departamentos where voluntario_id = v_vol;
  end if;

  foreach v_dept in array v_deps loop
    insert into creative.voluntario_departamentos (voluntario_id, departamento_id)
    values (v_vol, v_dept);
  end loop;

  update creative.perfis set nome = trim(p_nome), perfil_completo = true where user_id = v_uid;
end $$;

-- Motivo pelo qual o voluntário NÃO pode cancelar (null = pode cancelar)
create or replace function creative.fn_motivo_bloqueio_cancelamento(p_escala bigint, p_vol bigint)
returns text language plpgsql stable security definer set search_path = '' as $$
declare
  v_data  timestamp;
  v_culto bigint;
  v_dept  bigint;
  v_tem_substituto boolean;
begin
  select (e.data_hora::timestamptz at time zone 'UTC'), e.culto_id, e.departamento_id
    into v_data, v_culto, v_dept
    from creative.escalas e where e.id = p_escala;

  if v_data is null then return 'Escala não encontrada'; end if;

  if v_data - (now() at time zone 'America/Sao_Paulo') < interval '3 days' then
    return 'Cancelamento só é permitido com 3 dias de antecedência';
  end if;

  select exists (
    select 1
      from creative.voluntario_departamentos vd
      join creative.voluntarios v on v.id = vd.voluntario_id
     where vd.departamento_id = v_dept
       and v.ativo
       and v.id <> p_vol
       and not exists (select 1 from creative.escala_voluntarios ev
                        where ev.escala_id = p_escala and ev.voluntario_id = v.id)
       and not exists (select 1 from creative.disponibilidades d
                        where d.voluntario_id = v.id and d.culto_id = v_culto and not d.disponivel)
       and not exists (select 1 from creative.escala_voluntarios ev2
                         join creative.escalas e2 on e2.id = ev2.escala_id
                        where ev2.voluntario_id = v.id
                          and v_culto is not null and e2.culto_id = v_culto)
  ) into v_tem_substituto;

  if not v_tem_substituto then
    return 'Não há outro voluntário disponível para substituir você';
  end if;
  return null;
end $$;

-- Escalas do voluntário logado
create or replace function creative.fn_minhas_escalas()
returns table (
  escala_id bigint, culto_id bigint, culto_nome text, data_hora text,
  departamento_id bigint, departamento_nome text,
  pode_cancelar boolean, motivo_bloqueio text
) language sql stable security definer set search_path = '' as $$
  select e.id, e.culto_id, coalesce(c.nome, 'Culto'), creative.fn_literal(e.data_hora::timestamptz),
         d.id, d.nome,
         m.motivo is null, m.motivo
    from creative.escala_voluntarios ev
    join creative.escalas e        on e.id = ev.escala_id
    join creative.departamentos d  on d.id = e.departamento_id
    left join creative.cultos c    on c.id = e.culto_id
    cross join lateral (
      select creative.fn_motivo_bloqueio_cancelamento(e.id, ev.voluntario_id) as motivo
    ) m
   where ev.voluntario_id = creative.fn_voluntario_id()
   order by e.data_hora desc
$$;

-- Cancelamento pelo próprio voluntário (3 dias de antecedência + substituto)
create or replace function creative.fn_cancelar_escala(p_escala bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_vol    bigint := creative.fn_voluntario_id();
  v_motivo text;
  v_culto  bigint;
  v_dept   bigint;
begin
  if v_vol is null then raise exception 'Voluntário não encontrado'; end if;
  if not exists (select 1 from creative.escala_voluntarios
                  where escala_id = p_escala and voluntario_id = v_vol) then
    raise exception 'Você não está nesta escala';
  end if;

  v_motivo := creative.fn_motivo_bloqueio_cancelamento(p_escala, v_vol);
  if v_motivo is not null then raise exception '%', v_motivo; end if;

  select culto_id, departamento_id into v_culto, v_dept from creative.escalas where id = p_escala;
  delete from creative.escala_voluntarios where escala_id = p_escala and voluntario_id = v_vol;
  insert into creative.cancelamentos (escala_id, culto_id, departamento_id, voluntario_id)
  values (p_escala, v_culto, v_dept, v_vol);
end $$;

-- Equipe(s) e líder(es) do voluntário logado
create or replace function creative.fn_minha_equipe()
returns table (departamento_id bigint, departamento_nome text, lideres jsonb, membros jsonb)
language sql stable security definer set search_path = '' as $$
  select d.id, d.nome,
    coalesce((select jsonb_agg(jsonb_build_object('nome', p.nome, 'email', p.email) order by p.nome)
                from creative.lider_departamentos ld
                join creative.perfis p on p.user_id = ld.user_id
               where ld.departamento_id = d.id), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'nome', v.nome) order by v.nome)
                from creative.voluntario_departamentos vd2
                join creative.voluntarios v on v.id = vd2.voluntario_id
               where vd2.departamento_id = d.id and v.ativo), '[]'::jsonb)
    from creative.voluntario_departamentos vd
    join creative.departamentos d on d.id = vd.departamento_id
   where vd.voluntario_id = creative.fn_voluntario_id()
   order by d.nome
$$;

-- Histórico de escalas (TODOS os departamentos) para o líder validar regras
create or replace function creative.fn_historico_voluntarios(p_voluntarios bigint[])
returns table (voluntario_id bigint, escala_id bigint, culto_id bigint,
               data_hora text, departamento_id bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not creative.fn_is_lider() then raise exception 'Sem permissão'; end if;
  return query
    select ev.voluntario_id, e.id, e.culto_id, creative.fn_literal(e.data_hora::timestamptz), e.departamento_id
      from creative.escala_voluntarios ev
      join creative.escalas e on e.id = ev.escala_id
     where ev.voluntario_id = any (p_voluntarios);
end $$;

grant execute on all functions in schema creative to authenticated, service_role;

-- ─── RLS ─────────────────────────────────────────────────────────────────────

do $$
declare r record;
begin
  for r in select schemaname, tablename, policyname from pg_policies
            where schemaname = 'creative'
              and tablename in ('perfis','departamentos','cultos','voluntarios','escalas',
                                'escala_voluntarios','voluntario_departamentos',
                                'lider_departamentos','disponibilidades','cancelamentos')
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;
end $$;

alter table creative.perfis                   enable row level security;
alter table creative.departamentos            enable row level security;
alter table creative.cultos                   enable row level security;
alter table creative.voluntarios              enable row level security;
alter table creative.escalas                  enable row level security;
alter table creative.escala_voluntarios       enable row level security;
alter table creative.voluntario_departamentos enable row level security;
alter table creative.lider_departamentos      enable row level security;
alter table creative.disponibilidades         enable row level security;
alter table creative.cancelamentos            enable row level security;

grant usage on schema creative to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema creative to authenticated, service_role;
grant usage, select on all sequences in schema creative to authenticated, service_role;

-- perfis
create policy perfis_select on creative.perfis for select to authenticated
  using (user_id = auth.uid() or creative.fn_is_gestor());
create policy perfis_update on creative.perfis for update to authenticated
  using (creative.fn_is_gestor()) with check (creative.fn_is_gestor());

-- departamentos / cultos: todos leem, só gestores escrevem
create policy departamentos_select on creative.departamentos for select to authenticated using (true);
create policy departamentos_write  on creative.departamentos for all to authenticated
  using (creative.fn_is_gestor()) with check (creative.fn_is_gestor());

create policy cultos_select on creative.cultos for select to authenticated using (true);
create policy cultos_write  on creative.cultos for all to authenticated
  using (creative.fn_is_gestor()) with check (creative.fn_is_gestor());

-- voluntarios (exclusão: apenas administrador geral)
create policy voluntarios_select on creative.voluntarios for select to authenticated
  using (creative.fn_is_gestor() or user_id = auth.uid() or creative.fn_lidera_voluntario(id));
create policy voluntarios_insert on creative.voluntarios for insert to authenticated
  with check (creative.fn_is_gestor());
create policy voluntarios_update on creative.voluntarios for update to authenticated
  using (creative.fn_is_gestor() or user_id = auth.uid())
  with check (creative.fn_is_gestor() or user_id = auth.uid());
create policy voluntarios_delete on creative.voluntarios for delete to authenticated
  using (creative.fn_role() = 'admin');

-- voluntario_departamentos
create policy vd_select on creative.voluntario_departamentos for select to authenticated
  using (creative.fn_is_gestor()
         or voluntario_id = creative.fn_voluntario_id()
         or creative.fn_lidera(departamento_id));
create policy vd_write on creative.voluntario_departamentos for all to authenticated
  using (creative.fn_is_gestor()) with check (creative.fn_is_gestor());

-- lider_departamentos
create policy ld_select on creative.lider_departamentos for select to authenticated
  using (user_id = auth.uid() or creative.fn_is_gestor());
create policy ld_write on creative.lider_departamentos for all to authenticated
  using (creative.fn_is_gestor()) with check (creative.fn_is_gestor());

-- escalas: líder do departamento gerencia; voluntário vê as suas
create policy escalas_select on creative.escalas for select to authenticated
  using (creative.fn_lidera(departamento_id) or creative.fn_voluntario_na_escala(id));
create policy escalas_insert on creative.escalas for insert to authenticated
  with check (creative.fn_lidera(departamento_id));
create policy escalas_update on creative.escalas for update to authenticated
  using (creative.fn_lidera(departamento_id)) with check (creative.fn_lidera(departamento_id));
create policy escalas_delete on creative.escalas for delete to authenticated
  using (creative.fn_lidera(departamento_id));

create policy ev_select on creative.escala_voluntarios for select to authenticated
  using (voluntario_id = creative.fn_voluntario_id() or creative.fn_lidera_escala(escala_id));
create policy ev_write on creative.escala_voluntarios for all to authenticated
  using (creative.fn_lidera_escala(escala_id)) with check (creative.fn_lidera_escala(escala_id));

-- disponibilidades: o voluntário gerencia as próprias; líderes leem
create policy disp_select on creative.disponibilidades for select to authenticated
  using (voluntario_id = creative.fn_voluntario_id() or creative.fn_is_lider());
create policy disp_write on creative.disponibilidades for all to authenticated
  using (voluntario_id = creative.fn_voluntario_id())
  with check (voluntario_id = creative.fn_voluntario_id());

create policy canc_select on creative.cancelamentos for select to authenticated
  using (creative.fn_is_lider());

-- Recarrega o cache da API
notify pgrst, 'reload schema';

-- =============================================================================
-- DEPOIS DE RODAR: defina o administrador geral (troque o e-mail) e, se quiser,
-- os líderes de departamento (pela tela "Usuários" do sistema).
--
--   update creative.perfis
--      set role = 'admin', perfil_completo = true
--    where email = 'seu-email@exemplo.com';
-- =============================================================================

