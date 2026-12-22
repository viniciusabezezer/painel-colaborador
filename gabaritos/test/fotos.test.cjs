/* Limpeza das fotos vencidas: em lotes, e só desmarca o que saiu mesmo. */
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');

const pedidos = { remove: [], update: [] };
let responder;
globalThis.MONTADOR_NUVEM = { url: 'http://falso', chave: 'x' };
globalThis.supabase = {
    createClient: () => ({
        storage: { from: () => ({ remove: async (nomes) => { pedidos.remove.push(nomes); return responder(nomes); } }) },
        from: () => ({
            update: (campos) => ({
                in: (_, ids) => ({ lt: async (coluna) => { pedidos.update.push({ campos, ids, coluna }); return { error: null }; } })
            })
        })
    })
};
require('../js/nuvem.js');
const { limparFotosVencidas } = globalThis.MaluNuvem;

const todas = (nomes) => ({ data: nomes.map((name) => ({ name })), error: null });
const leitura = (i, dias) => ({ id: 'l' + i, imagemPath: 'p/l' + i + '.jpg', imagemExpira: new Date(Date.now() + dias * 864e5).toISOString() });
const varias = (n) => Array.from({ length: n }, (_, i) => leitura(i, -1));
test.beforeEach(() => { pedidos.remove = []; pedidos.update = []; responder = todas; });

test('250 vencidas saem em 3 pedidos e ficam desmarcadas', async () => {
    const ls = varias(250);
    assert.equal(await limparFotosVencidas(ls), 250);
    assert.deepEqual(pedidos.remove.map((n) => n.length), [100, 100, 50]);
    assert.ok(ls.every((l) => l.imagemPath === null && l.imagemExpira === null));
    assert.deepEqual(pedidos.update[0].campos, { imagem_path: null, imagem_expira_em: null });
    assert.equal(pedidos.update[0].coluna, 'imagem_expira_em');
});

test('foto no prazo não é tocada', async () => {
    const ls = [leitura(1, 1)];
    assert.equal(await limparFotosVencidas(ls), 0);
    assert.equal(pedidos.remove.length, 0);
    assert.ok(ls[0].imagemPath);
});

test('sem permissão (lista vazia, sem erro) nada é desmarcado', async () => {
    responder = () => ({ data: [], error: null });
    const ls = varias(3);
    assert.equal(await limparFotosVencidas(ls), 0);
    assert.equal(pedidos.update.length, 0);
    assert.ok(ls.every((l) => l.imagemPath));
});

test('só desmarca as que o servidor confirmou', async () => {
    responder = (nomes) => todas(nomes.slice(0, 1));
    const ls = varias(3);
    assert.equal(await limparFotosVencidas(ls), 1);
    assert.deepEqual(pedidos.update[0].ids, ['l0']);
    assert.ok(ls[1].imagemPath);
});

test('leitura refeita durante a limpeza não perde a foto nova', async () => {
    const ls = varias(150);
    let atuais = ls.slice();
    responder = (nomes) => { atuais = atuais.filter((l) => l.id !== 'l120'); return todas(nomes); };
    await limparFotosVencidas(ls, (l) => atuais.includes(l));
    assert.ok(!pedidos.remove[1].includes('p/l120.jpg'));
    assert.equal(pedidos.remove[1].length, 49);
});
