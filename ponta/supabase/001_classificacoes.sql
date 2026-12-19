-- Malu na Ponta do Lápis: matrizes de referência e classificação das questões.
-- Aplicada no Supabase em 19/12/2026 (migração "ponta_classificacoes").
-- Só acrescenta; não altera tabelas existentes.
--
-- Dados de ponta_matriz:
--   SPAECE-LP e SPAECE-MT: matrizes de referência SPAECE 2022, 3º ano do EM (CAEd/SEDUC-CE)
--     https://avaliacaoemonitoramentoceara.caeddigital.net/resources/arquivos/matrizes/2022/LP/SPAECE2022LP3EM.pdf
--     https://avaliacaoemonitoramentoceara.caeddigital.net/resources/arquivos/matrizes/2022/MT/SPAECE2022MT3EM.pdf
--   BNCC: 183 habilidades do Ensino Médio, do pacote @bncc/dados 0.7.0 (dados-2026.08),
--     exportadas da planilha oficial do MEC; arquivo ensino-medio.json conferido pelo sha256
--     febcb29cf1df94eb72344d26375d623e558c39264c6dcb9c37253e6c730311a4.

create table public.ponta_matriz (
    id text primary key,               -- ex.: 'SPAECE-LP:D01', 'BNCC:EM13LP01'
    matriz text not null,              -- 'SPAECE-LP', 'SPAECE-MT', 'BNCC'
    codigo text not null,              -- 'D01', 'EM13LP01'
    codigo_novo text,                  -- 'HLP021' (SPAECE)
    topico text,                       -- tópico da matriz ou área da BNCC
    texto text not null,
    fonte text not null
);
alter table public.ponta_matriz enable row level security;
create policy "ver matriz" on public.ponta_matriz for select to authenticated using (true);
grant select on public.ponta_matriz to authenticated;

create table public.ponta_classificacoes (
    questao_id text primary key,
    prova_id uuid not null,
    numero integer not null,
    descritor text references public.ponta_matriz(id),   -- SPAECE (LP ou MT), quando couber
    bncc text references public.ponta_matriz(id),        -- habilidade da BNCC
    justificativa text,
    situacao text not null default 'sugerida' check (situacao in ('sugerida', 'confirmada', 'trocada')),
    sugestao jsonb not null,           -- cópia fixa da sugestão original
    historico jsonb not null default '[]'::jsonb,  -- valores anteriores, nunca apagados
    atualizada_por uuid,
    atualizada_em timestamptz not null default now(),
    criada_em timestamptz not null default now()
);
create index ponta_classificacoes_prova on public.ponta_classificacoes (prova_id);
alter table public.ponta_classificacoes enable row level security;
create policy "ver classificacoes" on public.ponta_classificacoes for select to authenticated
    using (montador_priv.montador_pode_ver(prova_id));
create policy "confirmar classificacoes" on public.ponta_classificacoes for update to authenticated
    using (montador_priv.montador_pode_ver(prova_id))
    with check (montador_priv.montador_pode_ver(prova_id));
grant select, update (descritor, bncc, justificativa, situacao) on public.ponta_classificacoes to authenticated;

create function montador_priv.ponta_guardar_historico() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
    new.questao_id := old.questao_id;
    new.prova_id := old.prova_id;
    new.numero := old.numero;
    new.sugestao := old.sugestao;
    new.criada_em := old.criada_em;
    new.historico := old.historico || jsonb_build_array(jsonb_build_object(
        'descritor', old.descritor, 'bncc', old.bncc, 'justificativa', old.justificativa,
        'situacao', old.situacao, 'por', old.atualizada_por, 'em', old.atualizada_em));
    new.atualizada_por := (select auth.uid());
    new.atualizada_em := now();
    return new;
end $$;
create trigger ponta_classificacoes_historico before update on public.ponta_classificacoes
    for each row execute function montador_priv.ponta_guardar_historico();
