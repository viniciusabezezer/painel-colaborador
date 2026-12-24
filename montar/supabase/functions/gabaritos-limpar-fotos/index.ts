// Limpeza das fotos dos cartões do Malu Gabaritos, chamada pelo pg_cron de
// hora em hora (011_limpeza_fotos.sql). Publicada sem verificação de JWT: não
// recebe nada de quem chama e só alcança fotos que já passaram do prazo.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { limparFotos } from './limpar.js';

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false }
});

Deno.serve(async (req: Request) => {
    if (req.method !== 'POST') return new Response(null, { status: 405 });
    try {
        const r = await limparFotos(db);
        console.log('fotos vencidas', r);
        return Response.json(r);
    } catch (e) {
        console.error('limpeza falhou', e);
        return Response.json({ erro: 'A limpeza falhou.' }, { status: 500 });
    }
});
