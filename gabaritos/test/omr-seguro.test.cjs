/* O leitor nunca pode devolver uma letra errada como se fosse certa.
   Folhas sintéticas giradas, inclinadas, curvas e cortadas: ou lê certo, ou recusa.
   Rode com: node --test gabaritos/test/omr-seguro.test.cjs */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

const Gabarito = require(path.join(__dirname, '../../montar/js/gabarito.js'));
const OMR = require(path.join(__dirname, '../js/omr.js'));

const PXMM = 8;          // resolução da folha "impressa"
const MARGEM = 14;       // mm de papel em volta do cartão

/* A folha impressa: marcas, contorno das bolhas e as bolhas pintadas. */
function folha(geo, marcadas) {
    const W = Math.ceil((geo.largura + 2 * MARGEM) * PXMM);
    const H = Math.ceil((geo.altura_grade + 2 * MARGEM) * PXMM);
    const g = new Uint8Array(W * H).fill(245);
    function px(xmm, ymm) { return [(xmm + MARGEM) * PXMM, (ymm + MARGEM) * PXMM]; }
    function pinta(x, y, v) { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = Math.min(g[y * W + x], v); }
    geo.marcas_grade.forEach(function (m) {
        const [cx, cy] = px(m.cx, m.cy), h = geo.marca * PXMM / 2;
        for (let y = Math.floor(cy - h); y <= cy + h; y++) for (let x = Math.floor(cx - h); x <= cx + h; x++) pinta(x, y, 20);
    });
    geo.bolhas_questoes.forEach(function (b) {
        const [cx, cy] = px(b.cx, b.cy), r = geo.raio * PXMM;
        const cheia = marcadas.some(function (m) { return m.questao === b.questao && m.valor === b.valor; });
        for (let y = Math.floor(cy - r - 2); y <= cy + r + 2; y++) {
            for (let x = Math.floor(cx - r - 2); x <= cx + r + 2; x++) {
                const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
                if (cheia && d <= r * 0.92) pinta(x, y, 45);
                else if (Math.abs(d - r) < 0.6) pinta(x, y, 90);   // contorno da bolha
            }
        }
    });
    return { g: g, W: W, H: H };
}

/* A foto: cada pixel da foto busca o ponto da folha que caiu ali (mapa inverso). */
function foto(f, W, H, mapa) {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
            const p = mapa(x, y);
            let v = 50;   // mesa escura em volta
            const sx = Math.round(p[0]), sy = Math.round(p[1]);
            if (sx >= 0 && sy >= 0 && sx < f.W && sy < f.H) v = f.g[sy * f.W + sx];
            const i = (y * W + x) * 4;
            data[i] = data[i + 1] = data[i + 2] = v; data[i + 3] = 255;
        }
    }
    return { data: data, width: W, height: H };
}

/* Foto com o celular girado (graus), inclinado (persp) e o papel curvo (curva, em px da folha). */
function mapaDe(f, W, H, op) {
    const a = (op.graus || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a);
    const esc = (op.escala || 1) * Math.max(f.W / W, f.H / H) * 1.1;
    return function (x, y) {
        let u = x - W / 2, v = y - H / 2;
        const k = 1 + (op.persp || 0) * v / H;           // o lado de baixo fica mais perto da câmera
        u /= k; v /= k;
        let sx = (u * ca + v * sa) * esc + f.W / 2 + (op.dx || 0);
        let sy = (-u * sa + v * ca) * esc + f.H / 2 + (op.dy || 0);
        sx += (op.curva || 0) * Math.sin(Math.PI * sy / f.H);
        return [sx, sy];
    };
}

const GABARITO = { 1: 'C', 2: 'A', 3: 'E', 4: 'B', 5: 'D', 6: 'A', 7: 'C', 8: 'E', 9: 'B', 10: 'D' };

function preparar(extra) {
    const geo = Gabarito.geometria({ total: 10, alternativas: 5 });
    const marcadas = Object.keys(GABARITO).map(function (q) { return { questao: Number(q), valor: GABARITO[q] }; }).concat(extra || []);
    return { geo: geo, f: folha(geo, marcadas) };
}

function confere(lido, esperado) {
    return Object.keys(esperado).every(function (q) {
        const r = lido.respostas[q] || {};
        return r.valor === esperado[q];
    });
}

test('foto reta lê todas as respostas', () => {
    const { geo, f } = preparar();
    const img = foto(f, 700, 900, mapaDe(f, 700, 900, {}));
    const lido = OMR.ler(img, geo, { codigo: false });
    assert.equal(lido.ok, true);
    assert.ok(confere(lido, GABARITO));
});

test('celular girado e inclinado ainda lê certo', () => {
    const { geo, f } = preparar();
    [[-25, 0.15], [18, -0.12], [32, 0.08], [-8, 0.25]].forEach(function ([graus, persp]) {
        const img = foto(f, 760, 960, mapaDe(f, 760, 960, { graus: graus, persp: persp, escala: 1.25 }));
        const lido = OMR.ler(img, geo, { codigo: false });
        assert.equal(lido.ok, true, 'girado ' + graus + '°');
        assert.ok(confere(lido, GABARITO), 'girado ' + graus + '°');
    });
});

test('cartão cortado na foto é recusado e nunca lido pela metade', () => {
    const { geo, f } = preparar();
    // a foto pega só a parte de cima do cartão
    const img = foto(f, 700, 500, mapaDe(f, 700, 500, { dy: -f.H * 0.3, escala: 0.75 }));
    const lido = OMR.ler(img, geo, { codigo: false });
    assert.equal(lido.ok, false);
    assert.ok(lido.alertas.some(function (a) { return a.tipo === 'recusada' || a.tipo === 'ilegivel'; }));
    assert.deepEqual(lido.respostas, {});
});

test('em nenhuma de 60 fotos tortas, curvas ou cortadas sai uma letra errada', () => {
    const { geo, f } = preparar();
    let semente = 7;
    function sorte(a, b) { semente = (semente * 16807) % 2147483647; return a + (b - a) * (semente / 2147483647); }
    let certas = 0;
    for (let i = 0; i < 60; i++) {
        const op = {
            graus: sorte(-35, 35), persp: sorte(-0.3, 0.3), curva: sorte(-40, 40),
            escala: sorte(0.8, 1.6), dx: sorte(-150, 150), dy: sorte(-150, 150)
        };
        const img = foto(f, 640, 820, mapaDe(f, 640, 820, op));
        const lido = OMR.ler(img, geo, { codigo: false });
        if (!lido.ok) continue;
        assert.ok(confere(lido, GABARITO), 'leitura errada aceita: ' + JSON.stringify(op));
        certas++;
    }
    assert.ok(certas >= 10, 'quase todas recusadas: ' + certas);
});

test('dupla marcação fica dupla e não vira outra letra', () => {
    const { geo, f } = preparar([{ questao: 9, valor: 'D' }]);
    const img = foto(f, 760, 960, mapaDe(f, 760, 960, { graus: 12, persp: 0.1, escala: 1.25 }));
    const lido = OMR.ler(img, geo, { codigo: false });
    assert.equal(lido.ok, true);
    assert.equal(lido.respostas[9].status, 'dupla');
    assert.equal(lido.respostas[9].valor, 'BD');
});
