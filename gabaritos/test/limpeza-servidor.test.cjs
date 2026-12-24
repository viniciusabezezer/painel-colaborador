/* A limpeza das fotos no servidor (Edge Function gabaritos-limpar-fotos). */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const fonte = readFileSync(join(__dirname, '../../montar/supabase/functions/gabaritos-limpar-fotos/limpar.js'), 'utf8');
const carregar = () => import('data:text/javascript,' + encodeURIComponent(fonte));

function banco(n, remover) {
    const vistos = { remove: [], update: [] };
    return {
        vistos,
        rpc: async () => ({ data: Array.from({ length: n }, (_, i) => ({ nome: 'p/' + i + '.jpg' })), error: null }),
        storage: { from: () => ({ remove: async (nomes) => { vistos.remove.push(nomes); return remover(nomes); } }) },
        from: () => ({ update: () => ({ in: (_, nomes) => ({ lt: async (coluna) => { vistos.update.push([nomes, coluna]); return { error: null }; } }) }) })
    };
}
const todas = (nomes) => ({ data: nomes.map((name) => ({ name })), error: null });

test('250 vencidas saem em lotes de 100', async () => {
    const db = banco(250, todas);
    assert.deepEqual(await (await carregar()).limparFotos(db), { vencidas: 250, apagadas: 250 });
    assert.deepEqual(db.vistos.remove.map((l) => l.length), [100, 100, 50]);
    assert.equal(db.vistos.update[0][1], 'imagem_expira_em');
});

test('só desmarca as que saíram mesmo', async () => {
    const db = banco(3, (nomes) => todas(nomes.slice(0, 1)));
    assert.deepEqual(await (await carregar()).limparFotos(db), { vencidas: 3, apagadas: 1 });
    assert.deepEqual(db.vistos.update[0][0], ['p/0.jpg']);
});

test('erro do Storage interrompe e não desmarca nada', async () => {
    const db = banco(3, () => ({ data: null, error: { message: 'x' } }));
    await assert.rejects((await carregar()).limparFotos(db));
    assert.equal(db.vistos.update.length, 0);
});
