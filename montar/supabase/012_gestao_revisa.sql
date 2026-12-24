-- A gestão também corrige e revisa cartões no Malu Gabaritos.
-- A 010 não chegou a valer em produção: a regra de 15/12/2026
-- (corretor_professor_da_area) manteve "eu.papel <> 'gestao'", e toda revisão
-- feita pela gestão era recusada pelo banco (403). Esta junta as duas: gestão
-- e professor da área. Provas, questões e gabaritos seguem com as mesmas regras.
create or replace function montador_priv.corretor_pode_corrigir(p_prova uuid, p_turma text)
 returns boolean
 language sql
 stable security definer
 set search_path to ''
as $function$
    select exists (
        select 1
        from public.montador_perfis eu
        join public.montador_provas p on p.id = p_prova
        where eu.id = (select auth.uid())
          and eu.ativo
          and (
            eu.papel = 'gestao'
            or (eu.papel = 'pca' and eu.area = p.componente)
            or exists (
                select 1 from public.corretor_copias c
                where c.prova_id = p_prova
                  and c.professor_id = eu.id
                  and (p_turma is null or c.turma = p_turma)
            )
            or (
                eu.papel = 'professor'
                and (
                    eu.area = p.componente
                    or exists (
                        select 1 from public.montador_secoes s
                        where s.prova_id = p_prova and s.responsavel = eu.id
                    )
                )
                and (
                    p_turma is null
                    or not exists (
                        select 1 from public.corretor_copias c
                        where c.prova_id = p_prova and c.turma = p_turma and c.professor_id is not null
                    )
                )
            )
          )
    )
$function$;

-- Para voltar: a mesma função com "and eu.papel <> 'gestao'" depois de
-- "eu.ativo" e sem a linha "eu.papel = 'gestao' or".
