const test = require('node:test');
const assert = require('node:assert');
global.window = global;
global.supabase = { createClient: () => null };
require('../js/nuvem.js');
const N = global.MaluNuvem;

function falsoBanco(total, falhaEm) {
    const pedidos = [];
    return {
        pedidos,
        montar() {
            const q = {
                order() { return q; },
                range(de, ate) {
                    pedidos.push([de, ate]);
                    if (falhaEm === de) return Promise.resolve({ data: null, error: { message: 'caiu' } });
                    const linhas = [];
                    for (let i = de; i <= Math.min(ate, total - 1); i++) linhas.push({ id: i });
                    return Promise.resolve({ data: linhas, error: null });
                }
            };
            return q;
        }
    };
}

test('traz todas as linhas além de 1000', async () => {
    const b = falsoBanco(1201);
    const r = await N.todasAsLinhas(() => b.montar());
    assert.strictEqual(r.data.length, 1201);
    assert.deepStrictEqual(b.pedidos, [[0, 999], [1000, 1999]]);
});

test('exatamente 1000 linhas pede mais uma página e para', async () => {
    const b = falsoBanco(1000);
    const r = await N.todasAsLinhas(() => b.montar());
    assert.strictEqual(r.data.length, 1000);
    assert.strictEqual(b.pedidos.length, 2);
});

test('falha no meio devolve erro, não metade dos dados', async () => {
    const b = falsoBanco(2500, 1000);
    const r = await N.todasAsLinhas(() => b.montar());
    assert.ok(r.error);
    assert.strictEqual(r.data, null);
});
