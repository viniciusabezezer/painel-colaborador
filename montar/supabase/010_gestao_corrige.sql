-- A gestão também corrige cartões no Malu Gabaritos (pedido do coordenador, 12/12/2026).
-- Muda só quem pode gravar leituras, recuperações e fotos dos cartões. Provas,
-- seções, questões e gabaritos continuam com as regras do Montador (001 a 009).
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
                and exists (
                    select 1 from public.montador_secoes s
                    where s.prova_id = p_prova and s.responsavel = eu.id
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

-- Para voltar ao que era: a mesma função com "and eu.papel <> 'gestao'" antes do
-- bloco de condições e sem a linha "eu.papel = 'gestao' or".
