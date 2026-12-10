-- A lixeira não apaga de vez uma prova que já tem correção, e o que a correção
-- guarda passa a ser auditado.
--
-- Rode uma vez no projeto MapaDeAulas (yncpicdkrntvwfdxrvab), depois da 008.
-- É idempotente. Se a 005 (corretor) não estiver aplicada, só a parte da lixeira
-- vale; a auditoria das tabelas do corretor entra quando elas existirem
-- (rode este arquivo de novo depois da 005).
--
-- Por quê: as tabelas do Malu Gabaritos (corretor_copias, corretor_leituras,
-- corretor_recuperacoes, corretor_chave_ajustes, corretor_envios_presente) se
-- apagam em CASCATA com a prova. Sem este ajuste, "Apagar de vez as vencidas"
-- na Configuração destruiria também as notas já corrigidas e os códigos dos
-- alunos daquela prova, e nenhuma dessas linhas ia para a auditoria.
--
-- 1) montador_esvaziar_lixeira() pula toda prova que tenha qualquer linha em uma
--    dessas cinco tabelas. A prova continua na lixeira (fora da vista de todos,
--    restaurável) e é contada como "protegida". Para apagá-la de vez, a Gestão
--    precisa primeiro decidir o que fazer com a correção (restaurar a prova, ou
--    apagar as leituras de propósito, o que fica na auditoria).
-- 2) montador_lixeira() passa a informar quantas linhas de correção cada prova
--    tem e se ela está protegida.
-- 3) Todo DELETE nas cinco tabelas do corretor grava a linha antiga em
--    montador_auditoria, com quem apagou, quando, IP e aparelho.

-- ===================== quais provas têm correção =====================

create or replace function montador_priv.montador_correcoes_da_prova(p_prova uuid) returns bigint
language plpgsql stable security definer set search_path = '' as $$
declare
    t text;
    n bigint := 0;
    achou bigint;
begin
    foreach t in array array['corretor_copias', 'corretor_leituras', 'corretor_recuperacoes',
                             'corretor_chave_ajustes', 'corretor_envios_presente'] loop
        if to_regclass('public.' || t) is not null then
            execute format('select count(*) from public.%I where prova_id = $1', t) into achou using p_prova;
            n := n + achou;
        end if;
    end loop;
    return n;
end
$$;
revoke execute on function montador_priv.montador_correcoes_da_prova(uuid) from public, anon, authenticated;

-- ===================== a lixeira informa a proteção =====================

drop function if exists public.montador_lixeira();
create function public.montador_lixeira()
returns table (id uuid, titulo text, componente text, apagada_em timestamptz,
               apagada_por text, apaga_de_vez_em timestamptz, secoes bigint, questoes bigint,
               correcoes bigint)
language plpgsql stable security definer set search_path = '' as $$
begin
    if montador_priv.montador_papel() is distinct from 'gestao' then
        raise exception 'Só a Gestão vê a lixeira.';
    end if;
    return query
        select p.id, p.titulo, p.componente, p.apagada_em, pf.nome, p.apagada_em + interval '30 days',
               (select count(*) from public.montador_secoes s where s.prova_id = p.id),
               (select count(*) from public.montador_questoes q where q.prova_id = p.id),
               montador_priv.montador_correcoes_da_prova(p.id)
        from public.montador_provas p
        left join public.montador_perfis pf on pf.id = p.apagada_por
        where p.apagada_em is not null
        order by p.apagada_em desc;
end
$$;
revoke execute on function public.montador_lixeira() from public, anon;
grant execute on function public.montador_lixeira() to authenticated;

-- ===================== esvaziar protege quem tem correção =====================

drop function if exists public.montador_esvaziar_lixeira(integer);
create function public.montador_esvaziar_lixeira(p_dias integer default 30) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    apagadas integer := 0;
    protegidas integer := 0;
    p record;
begin
    if auth.uid() is not null and montador_priv.montador_papel() is distinct from 'gestao' then
        raise exception 'Só a Gestão esvazia a lixeira.';
    end if;
    if p_dias < 7 then raise exception 'O prazo mínimo da lixeira é de 7 dias.'; end if;
    perform set_config('montador.esvaziando', 'sim', true);  -- vale só nesta transação
    for p in
        select id from public.montador_provas
        where apagada_em is not null and apagada_em < now() - make_interval(days => p_dias)
    loop
        if montador_priv.montador_correcoes_da_prova(p.id) > 0 then
            protegidas := protegidas + 1;
        else
            delete from public.montador_provas where id = p.id;
            apagadas := apagadas + 1;
        end if;
    end loop;
    perform set_config('montador.esvaziando', '', true);
    perform montador_priv.montador_auditar('esvaziou', 'montador_provas', null, null,
        jsonb_build_object('provas_apagadas_de_vez', apagadas, 'provas_protegidas_por_correcao', protegidas, 'prazo_dias', p_dias));
    return jsonb_build_object('apagadas', apagadas, 'protegidas', protegidas);
end
$$;
revoke execute on function public.montador_esvaziar_lixeira(integer) from public, anon;
grant execute on function public.montador_esvaziar_lixeira(integer) to authenticated;

-- ===================== a correção também fica na auditoria =====================

do $$
declare t text;
begin
    foreach t in array array['corretor_copias', 'corretor_leituras', 'corretor_recuperacoes',
                             'corretor_chave_ajustes', 'corretor_envios_presente'] loop
        if to_regclass('public.' || t) is not null then
            execute format('drop trigger if exists montador_auditar_delete on public.%I', t);
            execute format('create trigger montador_auditar_delete after delete on public.%I
                            for each row execute function montador_priv.montador_auditar_delete()', t);
        end if;
    end loop;
end $$;
