const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const A = require(path.join(__dirname, '..', 'js', 'acompanhar.js'));

const provas = [
    { id: 'lin1', componente: 'LIN', serie: '1', ano: '2026', bimestre: 'B4', alunos: [] },
    { id: 'mat1', componente: 'MAT', serie: '1', ano: '2026', bimestre: 'B4', alunos: [] },
    { id: 'lin2', componente: 'LIN', serie: '2', ano: '2026', bimestre: 'B4', alunos: [] },
    { id: 'red1', componente: 'RED', serie: '1', ano: '2026', bimestre: 'B1', alunos: [] }
];
const tamanhos = { '1A': 3, '1B': 2, '2A': 4 };
const leituras = [
    { id: 'a', provaId: 'lin1', turma: '1A', lista: 1, copiaId: '1A-01', alertas: [] },
    { id: 'b', provaId: 'lin1', turma: '1º A', lista: 2, copiaId: '1A-02', alertas: [{ campo: 'q3' }] },
    { id: 'b2', provaId: 'lin1', turma: '1A', lista: 2, copiaId: '1A-02', alertas: [] },
    { id: 'c', provaId: 'lin1', turma: '1B', lista: 1, copiaId: '1B-01', alertas: [] },
    { id: 'd', provaId: 'mat1', turma: '1A', lista: 1, copiaId: '1A-01', statusCodigo: 'ambiguo', alertas: [] },
    { id: 'e', provaId: 'lin2', turma: '2A', lista: 1, copiaId: 'AVULSA:2A-01', alertas: [] },
    { id: 'f', provaId: 'red1', turma: '1A', lista: 1, copiaId: '1A-01', alertas: [] }
];

test('o bimestre mais novo vem primeiro', function () {
    const ps = A.periodos(provas);
    assert.equal(ps[0].chave, '2026|4');
    assert.equal(ps[0].rotulo, '4º bimestre de 2026');
    assert.equal(ps[0].provas, 3);
});

test('cada prova ganha as turmas da sua série, com o total da lista oficial', function () {
    const cs = A.celulas({ provas, leituras, tamanhos, periodo: '2026|4' });
    const lin1A = cs.find(c => c.provaId === 'lin1' && c.turma === '1A');
    assert.deepEqual([lin1A.esperado, lin1A.corrigidas, lin1A.revisao, lin1A.faltam], [3, 1, 1, 1]);
    const mat1B = cs.find(c => c.provaId === 'mat1' && c.turma === '1B');
    assert.deepEqual([mat1B.esperado, mat1B.lidas, mat1B.faltam], [2, 0, 2]);
    assert.equal(cs.some(c => c.provaId === 'red1'), false, 'outro bimestre fica de fora');
    assert.equal(cs.some(c => c.provaId === 'lin1' && c.turma === '2A'), false, 'turma de outra série fica de fora');
});

test('a mesma folha lida duas vezes conta uma vez', function () {
    const cs = A.celulas({ provas, leituras, tamanhos, periodo: '2026|4' });
    const lin1A = cs.find(c => c.provaId === 'lin1' && c.turma === '1A');
    assert.equal(lin1A.lidas, 2);
});

test('soma por turma, série e área', function () {
    const cs = A.celulas({ provas, leituras, tamanhos, periodo: '2026|4' });
    const porArea = A.agrupar(cs, 'area');
    assert.deepEqual(porArea.map(g => g.chave), ['LIN', 'MAT']);
    const lin = porArea[0];
    assert.deepEqual([lin.esperado, lin.corrigidas, lin.revisao, lin.faltam], [9, 3, 1, 5]);
    const porSerie = A.agrupar(cs, 'serie');
    assert.deepEqual(porSerie.map(g => g.rotulo), ['1ª série', '2ª série']);
    const porTurma = A.agrupar(cs, 'turma');
    assert.deepEqual(porTurma.map(g => g.rotulo), ['1º A', '1º B', '2º A']);
    const geral = A.resumo(cs);
    assert.deepEqual([geral.esperado, geral.lidas, geral.faltam], [14, 5, 9]);
});

test('sem lista nem cópias, o total fica desconhecido e não inventa faltas', function () {
    const cs = A.celulas({ provas, leituras, tamanhos: {}, periodo: '2026|4' });
    const lin1A = cs.find(c => c.provaId === 'lin1' && c.turma === '1A');
    assert.equal(lin1A.esperado, null);
    assert.equal(lin1A.faltam, null);
    const g = A.agrupar(cs, 'area')[0];
    assert.equal(g.semTotal, 3);
    assert.equal(g.faltam, 0);
});

test('sem lista, vale o número de cópias impressas', function () {
    const comCopias = [{ id: 'x', componente: 'NAT', serie: '3', ano: '2026', bimestre: '4', alunos: [{ turma: '3º A' }, { turma: '3º A' }] }];
    const cs = A.celulas({ provas: comCopias, leituras: [], tamanhos: {} });
    assert.equal(cs[0].esperado, 2);
    assert.equal(cs[0].faltam, 2);
});

test('a grade turma × área deixa buraco onde não há prova', function () {
    const cs = A.celulas({ provas, leituras, tamanhos, periodo: '2026|4' });
    const g = A.grade(cs);
    assert.deepEqual(g.areas.map(a => a.chave), ['LIN', 'MAT']);
    const linha2A = g.linhas.find(l => l.turma === '2A');
    assert.equal(linha2A.celulas[1], null);
    assert.equal(A.pctCelula(linha2A.celulas[0]), 25);
});

test('o tamanho da turma ignora aluno inativo', function () {
    const t = A.tamanhosDaLista({ turmas: [{ turma: '1ºA', alunos: [{ nome: 'A' }, { nome: 'B', ativo: false }, { nome: '' }] }] });
    assert.deepEqual(t, { '1A': 1 });
});

test('áreas do período saem das provas, mesmo sem leituras nem listas', () => {
    const provas = [
        { id: 'a', componente: 'HUM', serie: '1', ano: 2026, bimestre: 'B4' },
        { id: 'b', componente: 'LIN', serie: '2', ano: 2026, bimestre: 'B4' },
        { id: 'c', componente: 'LIN', serie: '3', ano: 2026, bimestre: 'B4' },
        { id: 'd', componente: 'RED', serie: '1', ano: 2026, bimestre: 'B1' }
    ];
    const as = A.areasDoPeriodo(provas, '2026|4');
    assert.deepStrictEqual(as.map(a => a.chave), ['LIN', 'HUM']);
    assert.strictEqual(as[0].rotulo, 'Linguagens');
});
