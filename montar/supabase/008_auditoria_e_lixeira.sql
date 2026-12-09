-- Auditoria permanente de apagamentos e lixeira para as provas da área.
--
-- Rode uma vez no projeto MapaDeAulas (yncpicdkrntvwfdxrvab), depois das
-- migrações 001 a 007. Precisa da 003 (montador_pode_ver_prova).
-- É seguro rodar de novo (idempotente).
--
-- Por quê: até aqui, apagar uma prova (ou uma seção, ou uma questão) era um
-- DELETE definitivo e sem registro. Só dava para saber, pelos contadores do
-- Postgres, que 16 provas da área já tinham sido apagadas, nunca por quem.
--
-- O que muda:
-- 1) montador_auditoria: tabela só de inclusão. Todo DELETE em provas, seções,
--    questões, comentários e perfis grava quem fez (usuário, nome, papel), quando,
--    IP e aparelho e uma CÓPIA COMPLETA da linha apagada. Os gatilhos recusam
--    UPDATE, DELETE e TRUNCATE na própria tabela. Só a Gestão lê.
-- 2) Lixeira: apagar uma prova da área NÃO apaga mais. A prova sai da vista de
--    todos (some das listas, como antes) e fica na lixeira por 30 dias, com
--    seções, questões e comentários intactos. A Gestão restaura com
--    montador_restaurar_prova(id). Só montador_esvaziar_lixeira() apaga de
--    verdade, e só o que passou do prazo. A tela atual continua funcionando
--    sem nenhuma mudança.
-- 3) Questões e seções apagadas continuam apagando de fato (é a edição normal e
--    a tela já tem "Desfazer"), mas agora cada uma fica guardada na auditoria
--    e pode ser reposta por montador_restaurar_questao(id_da_auditoria).

-- ===================== a auditoria =====================

create table if not exists public.montador_auditoria (
    id bigint generated always as identity primary key,
    quando timestamptz not null default now(),
    acao text not null,                 -- apagou | lixeira | restaurou | esvaziou
    tabela text not null,
    registro_id text,
    prova_id uuid,
    usuario uuid,                       -- auth.uid(); nulo = SQL Editor / chave de serviço
    usuario_nome text,
    usuario_papel text,
    ip text,
    aparelho text,
    anterior jsonb                      -- a linha como estava antes
);
create index if not exists montador_auditoria_quando on public.montador_auditoria (quando desc);
create index if not exists montador_auditoria_prova on public.montador_auditoria (prova_id);

alter table public.montador_auditoria enable row level security;
drop policy if exists "gestao le auditoria" on public.montador_auditoria;
create policy "gestao le auditoria" on public.montador_auditoria for select to authenticated
    using (montador_priv.montador_papel() = 'gestao');
revoke all on public.montador_auditoria from public, anon, authenticated;
grant select on public.montador_auditoria to authenticated;

-- imutável: nem a API nem um engano de SQL mexem no que já foi gravado
create or replace function montador_priv.montador_auditoria_imutavel() returns trigger
language plpgsql set search_path = '' as $$
begin
    raise exception 'A auditoria do Montador não pode ser alterada nem apagada.';
end
$$;
drop trigger if exists montador_auditoria_sem_alterar on public.montador_auditoria;
create trigger montador_auditoria_sem_alterar before update or delete on public.montador_auditoria
    for each row execute function montador_priv.montador_auditoria_imutavel();
drop trigger if exists montador_auditoria_sem_truncar on public.montador_auditoria;
create trigger montador_auditoria_sem_truncar before truncate on public.montador_auditoria
    for each statement execute function montador_priv.montador_auditoria_imutavel();

-- grava uma linha de auditoria (usado pelos gatilhos e pelas funções abaixo)
create or replace function montador_priv.montador_auditar(
    p_acao text, p_tabela text, p_registro text, p_prova uuid, p_anterior jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
    cab jsonb;
    perfil record;
begin
    begin
        cab := coalesce(nullif(current_setting('request.headers', true), ''), '{}')::jsonb;
    exception when others then
        cab := '{}'::jsonb;
    end;
    select nome, papel into perfil from public.montador_perfis where id = auth.uid();
    insert into public.montador_auditoria
        (acao, tabela, registro_id, prova_id, usuario, usuario_nome, usuario_papel, ip, aparelho, anterior)
    values (p_acao, p_tabela, p_registro, p_prova, auth.uid(), perfil.nome, perfil.papel,
            split_part(coalesce(cab ->> 'x-forwarded-for', cab ->> 'cf-connecting-ip', ''), ',', 1),
            left(coalesce(cab ->> 'user-agent', ''), 300), p_anterior);
end
$$;

-- gatilho genérico: DELETE em qualquer tabela montador_* grava a linha antiga
create or replace function montador_priv.montador_auditar_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
    linha jsonb := to_jsonb(old);
    prova uuid;
begin
    if tg_table_name = 'montador_provas' then
        prova := old.id;
    elsif tg_table_name <> 'montador_perfis' then
        prova := (linha ->> 'prova_id')::uuid;
    end if;
    perform montador_priv.montador_auditar('apagou', tg_table_name, linha ->> 'id', prova, linha);
    return old;
end
$$;

do $$
declare t text;
begin
    foreach t in array array['montador_provas', 'montador_secoes', 'montador_questoes',
                             'montador_comentarios', 'montador_perfis'] loop
        execute format('drop trigger if exists montador_auditar_delete on public.%I', t);
        execute format('create trigger montador_auditar_delete after delete on public.%I
                        for each row execute function montador_priv.montador_auditar_delete()', t);
    end loop;
end $$;

-- ===================== a lixeira das provas =====================

alter table public.montador_provas add column if not exists apagada_em timestamptz;
alter table public.montador_provas add column if not exists apagada_por uuid;

-- quem está na lixeira não aparece para ninguém (a Gestão usa montador_lixeira())
-- (mantém a regra da migração 003, que lê a área da própria linha, e só soma o filtro)
alter policy "ver provas" on public.montador_provas
    using (apagada_em is null and montador_priv.montador_pode_ver_prova(id, componente));

-- DELETE vira "mandar para a lixeira". Só passa o DELETE de verdade quando vem
-- de montador_esvaziar_lixeira (que liga a chave abaixo só dentro da função).
create or replace function montador_priv.montador_prova_para_lixeira() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
    if coalesce(current_setting('montador.esvaziando', true), '') = 'sim' then
        return old;
    end if;
    if old.apagada_em is null then
        update public.montador_provas set apagada_em = now(), apagada_por = auth.uid() where id = old.id;
        perform montador_priv.montador_auditar('lixeira', 'montador_provas', old.id::text, old.id,
            to_jsonb(old) - 'dados' || jsonb_build_object('titulo', old.titulo));
    end if;
    return null;  -- cancela o DELETE
end
$$;
drop trigger if exists montador_prova_lixeira on public.montador_provas;
create trigger montador_prova_lixeira before delete on public.montador_provas
    for each row execute function montador_priv.montador_prova_para_lixeira();

-- o que está na lixeira (só Gestão)
create or replace function public.montador_lixeira()
returns table (id uuid, titulo text, componente text, apagada_em timestamptz,
               apagada_por text, apaga_de_vez_em timestamptz, secoes bigint, questoes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
    if montador_priv.montador_papel() is distinct from 'gestao' then
        raise exception 'Só a Gestão vê a lixeira.';
    end if;
    return query
        select p.id, p.titulo, p.componente, p.apagada_em, pf.nome, p.apagada_em + interval '30 days',
               (select count(*) from public.montador_secoes s where s.prova_id = p.id),
               (select count(*) from public.montador_questoes q where q.prova_id = p.id)
        from public.montador_provas p
        left join public.montador_perfis pf on pf.id = p.apagada_por
        where p.apagada_em is not null
        order by p.apagada_em desc;
end
$$;

create or replace function public.montador_restaurar_prova(p_prova uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
    if montador_priv.montador_papel() is distinct from 'gestao' then
        raise exception 'Só a Gestão restaura provas.';
    end if;
    update public.montador_provas set apagada_em = null, apagada_por = null
        where id = p_prova and apagada_em is not null;
    if not found then raise exception 'Prova não está na lixeira.'; end if;
    perform montador_priv.montador_auditar('restaurou', 'montador_provas', p_prova::text, p_prova, null);
end
$$;

-- apaga de verdade só o que passou do prazo (mínimo 7 dias). Só a Gestão, ou o
-- SQL Editor / chave de serviço. Não está agendada: rode quando quiser limpar.
create or replace function public.montador_esvaziar_lixeira(p_dias integer default 30) returns integer
language plpgsql security definer set search_path = '' as $$
declare
    n integer;
begin
    if auth.uid() is not null and montador_priv.montador_papel() is distinct from 'gestao' then
        raise exception 'Só a Gestão esvazia a lixeira.';
    end if;
    if p_dias < 7 then raise exception 'O prazo mínimo da lixeira é de 7 dias.'; end if;
    perform set_config('montador.esvaziando', 'sim', true);  -- vale só nesta transação
    delete from public.montador_provas where apagada_em is not null
        and apagada_em < now() - make_interval(days => p_dias);
    get diagnostics n = row_count;
    perform set_config('montador.esvaziando', '', true);
    perform montador_priv.montador_auditar('esvaziou', 'montador_provas', null, null,
        jsonb_build_object('provas_apagadas_de_vez', n, 'prazo_dias', p_dias));
    return n;
end
$$;

-- ===================== repor questão apagada =====================

create or replace function public.montador_restaurar_questao(p_auditoria bigint) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
    a record;
    q public.montador_questoes;
begin
    select * into a from public.montador_auditoria where id = p_auditoria and tabela = 'montador_questoes';
    if not found then raise exception 'Registro de auditoria de questão não encontrado.'; end if;
    if not montador_priv.montador_coordena(a.prova_id) then
        raise exception 'Só a Gestão ou o PCA da área repõem questões.';
    end if;
    q := jsonb_populate_record(null::public.montador_questoes, a.anterior);
    if not exists (select 1 from public.montador_secoes where id = q.secao_id) then
        raise exception 'A seção desta questão também foi apagada; reponha a seção primeiro.';
    end if;
    insert into public.montador_questoes select (jsonb_populate_record(null::public.montador_questoes, a.anterior)).* on conflict (id) do nothing;
    perform montador_priv.montador_auditar('restaurou', 'montador_questoes', q.id::text, q.prova_id, null);
    return q.id;
end
$$;

-- ===================== permissões das funções =====================

revoke execute on function public.montador_lixeira(), public.montador_restaurar_prova(uuid),
    public.montador_esvaziar_lixeira(integer), public.montador_restaurar_questao(bigint) from public, anon;
grant execute on function public.montador_lixeira(), public.montador_restaurar_prova(uuid),
    public.montador_esvaziar_lixeira(integer), public.montador_restaurar_questao(bigint) to authenticated;
revoke execute on function montador_priv.montador_auditar(text, text, text, uuid, jsonb),
    montador_priv.montador_auditar_delete(), montador_priv.montador_prova_para_lixeira(),
    montador_priv.montador_auditoria_imutavel() from public, anon, authenticated;

-- ===================== como consultar (Gestão, no SQL Editor) =====================
--
--   -- últimos apagamentos, de quem, quando e de onde
--   select quando, acao, tabela, usuario_nome, usuario_papel, ip, aparelho,
--          anterior ->> 'titulo' as titulo
--   from montador_auditoria order by quando desc limit 100;
--
--   -- o que está na lixeira / devolver uma prova
--   select * from montador_lixeira();
--   select montador_restaurar_prova('<id da prova>');
