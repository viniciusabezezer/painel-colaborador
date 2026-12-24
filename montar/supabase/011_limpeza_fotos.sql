-- A limpeza diária da 005 falhava sempre: o Supabase não deixa apagar de
-- storage.objects por SQL. Agora o pg_cron chama, de hora em hora, a Edge
-- Function gabaritos-limpar-fotos, que apaga pela API do Storage.
-- Publique a função antes de aplicar esta migração.

create or replace function public.corretor_fotos_vencidas() returns table (nome text)
language sql stable security definer set search_path = '' as $$
    select o.name
    from storage.objects o
    left join public.corretor_leituras l on l.imagem_path = o.name
    where o.bucket_id = 'corretor-cartoes'
      and (
        l.imagem_expira_em < now()
        -- arquivo que nenhuma leitura aponta: vale a data do próprio arquivo
        or (l.id is null and o.updated_at < now() - interval '3 days')
      )
    limit 1000
$$;

revoke all on function public.corretor_fotos_vencidas() from public, anon, authenticated;
grant execute on function public.corretor_fotos_vencidas() to service_role;

-- com o mesmo nome, cron.schedule troca o agendamento antigo
select cron.schedule('corretor-limpar-fotos', '17 * * * *', $$
    select net.http_post(
        url := 'https://yncpicdkrntvwfdxrvab.supabase.co/functions/v1/gabaritos-limpar-fotos',
        body := '{}'::jsonb,
        timeout_milliseconds := 60000)
$$);

drop function if exists montador_priv.corretor_limpar_fotos();
