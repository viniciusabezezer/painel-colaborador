/* Apaga as fotos vencidas pela API do Storage (o banco não deixa apagar
   direto) e desmarca só as que o servidor confirma ter apagado. */
const LOTE = 100;

export async function limparFotos(db) {
    const { data, error } = await db.rpc('corretor_fotos_vencidas');
    if (error) throw new Error(error.message);
    const nomes = (data || []).map((f) => f.nome);
    let apagadas = 0;
    for (let i = 0; i < nomes.length; i += LOTE) {
        const r = await db.storage.from('corretor-cartoes').remove(nomes.slice(i, i + LOTE));
        if (r.error) throw new Error(r.error.message);
        const sairam = (r.data || []).map((o) => o.name);
        if (!sairam.length) continue;
        apagadas += sairam.length;
        const u = await db.from('corretor_leituras')
            .update({ imagem_path: null, imagem_expira_em: null })
            .in('imagem_path', sairam)
            .lt('imagem_expira_em', new Date().toISOString());
        if (u.error) throw new Error(u.error.message);
    }
    return { vencidas: nomes.length, apagadas };
}
