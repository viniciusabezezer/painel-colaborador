-- Mapas de salas do Randomizador, lidos pelo Identificador de Provas.
--
-- JÁ APLICADO em produção (projeto MapaDeAulas, yncpicdkrntvwfdxrvab) em
-- 30/11/2026. Pode rodar de novo sem estrago: cria só o que falta.
--
-- O Randomizador de Salas grava aqui o sorteio (botão "Salvar para o
-- Identificador"); o Identificador, em "Imprimir por sala", traz o mais
-- recente. O jsonb `mapa` é o mesmo contrato do arquivo .json
-- (formato malu-mapa-salas, versão 1), lido por provas/js/mapa.js.
--
-- O mapa tem nome, turma e número dos alunos: só a Gestão ativa lê, grava e
-- apaga. Ninguém altera um mapa salvo; sorteio novo é linha nova.
-- Não mexe em nenhuma outra tabela.

create table if not exists public.mapas_salas (
    id uuid primary key default gen_random_uuid(),
    avaliacao text not null default '',
    periodo jsonb,
    mapa jsonb not null,
    criado_por uuid default auth.uid() references public.montador_perfis (id) on delete set null,
    criado_em timestamptz not null default now(),
    constraint mapas_salas_formato check (
        mapa ->> 'formato' = 'malu-mapa-salas'
        and jsonb_typeof(mapa -> 'salas') = 'array'
    )
);
create index if not exists mapas_salas_recentes on public.mapas_salas (criado_em desc);

alter table public.mapas_salas enable row level security;

drop policy if exists "gestao le mapas" on public.mapas_salas;
drop policy if exists "gestao grava mapas" on public.mapas_salas;
drop policy if exists "gestao apaga mapas" on public.mapas_salas;

create policy "gestao le mapas" on public.mapas_salas for select to authenticated
    using (montador_priv.montador_papel() = 'gestao');
-- quem grava fica registrado como autor; não dá para gravar em nome de outra pessoa
create policy "gestao grava mapas" on public.mapas_salas for insert to authenticated
    with check (montador_priv.montador_papel() = 'gestao' and criado_por = (select auth.uid()));
create policy "gestao apaga mapas" on public.mapas_salas for delete to authenticated
    using (montador_priv.montador_papel() = 'gestao');

revoke all on public.mapas_salas from anon;
revoke all on public.mapas_salas from authenticated;
grant select, insert, delete on public.mapas_salas to authenticated;
