const { test } = require('node:test');
const assert = require('node:assert/strict');
const A = require('../js/acompanhar.js');
globalThis.MontarCodigo = { notaDaProva: o => ({ nota: o.total ? Math.round(o.acertos / o.total * 10) : null }) };
require('../js/analise.js');
const B = require('../js/boletim.js');

const gab = { 1: 'A', 2: 'B' };
const prova = (id, componente, serie, extra) => Object.assign({ id, componente, serie, ano: '2026', bimestre: 'B4', titulo: id, gabarito: gab }, extra);
const provas = [prova('mat1', 'MAT', '1'), prova('lin1', 'LIN', '1'), prova('lin2', 'LIN', '2'), prova('velha', 'LIN', '1', { bimestre: 'B3' })];
let n = 0;
const lei = (provaId, turma, lista, nome, certas, extra) => Object.assign({
    id: 'l' + (++n), provaId, turma, lista, nome, alertas: [], lidoEm: '2026-12-0' + (n % 9 + 1),
    respostas: { 1: { valor: certas > 0 ? 'A' : 'C', status: 'marcada' }, 2: { valor: certas > 1 ? 'B' : 'C', status: 'marcada' } }
}, extra);

test('junta as áreas do mesmo aluno, com nome cortado e turma escrita de outro jeito', () => {
    const s = B.montar({ provas, periodo: '2026|4', leituras: [
        lei('lin1', '1A', 7, 'JOSE FICTICIO DE SOUZA', 2),
        lei('mat1', '1º A', 7, 'José Fictício de Souza Ribeiro', 1),
        lei('velha', '1A', 7, 'JOSE FICTICIO DE SOUZA', 0)
    ] });
    assert.equal(s.length, 1);
    assert.deepEqual(s[0].areas.map(a => a.rotulo), ['Linguagens', 'Matemática']);
    const al = s[0].turmas[0].alunos;
    assert.equal(al.length, 1);
    assert.equal(al[0].nome, 'José Fictício de Souza Ribeiro');
    assert.deepEqual([al[0].notas.lin1.nota, al[0].notas.mat1.nota, al[0].notas.velha], [10, 5, undefined]);
});

test('número repetido na turma não mistura dois alunos', () => {
    const al = B.juntarAlunos([
        lei('lin1', '1C', 43, 'PEDRO FICTICIO DOS SANTOS', 2),
        lei('mat1', '1C', 43, 'YAN FICTICIO DOS SANTOS', 1),
        lei('lin1', '1C', 43, 'YAN FICTICIO DOS SANTOS', 0)
    ]);
    assert.deepEqual(al.map(a => Object.keys(a.folhas).length).sort(), [1, 2]);
});

test('número trocado entre provas: junta pelo nome completo, não pelo começo', () => {
    const al = B.juntarAlunos([
        lei('lin1', '1C', 45, 'ANA MARIA SILVA COSTA', 2),
        lei('mat1', '1C', 46, 'ANA MARIA SILVA COSTA', 1),
        lei('mat1', '1C', 12, 'ANA MARIA SILVA ROCHA', 1)
    ]);
    assert.equal(al.length, 2);
});

test('homônimos com folhas da mesma prova são duas pessoas', () => {
    const al = B.juntarAlunos([lei('lin1', '1C', 1, 'ANA MARIA SILVA', 2), lei('lin1', '1C', 2, 'ANA MARIA SILVA', 1)]);
    assert.equal(al.length, 2);
});

test('folha em revisão fica marcada e fora da média', () => {
    const s = B.montar({ provas, periodo: '2026|4', leituras: [
        lei('lin2', '2A', 1, 'UM FICTICIO', 2),
        lei('lin2', '2A', 2, 'DOIS FICTICIO', 0, { alertas: [{ tipo: 'dupla', campo: 'q1' }] })
    ] });
    assert.deepEqual(s[0].turmas[0].medias.lin2, { n: 1, media: 10, seis: 1 });
    assert.equal(s[0].turmas[0].alunos[1].notas.lin2.revisao, true);
});

test('recorta por série, turma e aluno', () => {
    const s = B.montar({ provas, periodo: '2026|4', leituras: [
        lei('lin1', '1A', 1, 'UM FICTICIO', 2), lei('lin1', '1B', 1, 'DOIS FICTICIO', 2), lei('lin1', '1B', 2, 'TRES FICTICIO', 2), lei('lin2', '2A', 1, 'QUATRO FICTICIO', 2)
    ] });
    assert.equal(B.recortar(s, {}).length, 2);
    assert.equal(B.recortar(s, { serie: '1' })[0].turmas.length, 2);
    const t = B.recortar(s, { turma: '1B' })[0].turmas;
    assert.equal(t.length, 1);
    assert.equal(B.recortar(s, { turma: '1B', aluno: t[0].alunos[1].chave })[0].turmas[0].alunos[0].nome, 'TRES FICTICIO');
});

test('no andamento, dois alunos com o mesmo número contam duas folhas', () => {
    const cs = A.celulas({ provas, periodo: '2026|4', leituras: [
        lei('lin1', '1C', 43, 'PEDRO FICTICIO', 2), lei('lin1', '1C', 43, 'YAN FICTICIO', 1, { alertas: [{ tipo: 'numero' }] }), lei('lin1', '1C', 43, 'PEDRO FICTICIO', 1)
    ] });
    const c = cs.find(x => x.provaId === 'lin1' && x.turma === '1C');
    assert.deepEqual([c.corrigidas, c.revisao], [1, 1]);
});

test('prova sem gabarito não vira nota zero', () => {
    const s = B.montar({ provas: [prova('red1', 'RED', '1', { gabarito: {} })], periodo: '2026|4', leituras: [lei('red1', '1A', 1, 'UM FICTICIO', 2)] });
    assert.equal(s[0].turmas[0].alunos[0].notas.red1.nota, null);
    assert.equal(s[0].medias.red1.n, 0);
});

test('o card diz em que faixa da régua os acertos caíram', () => {
    const real = require('../../montar/js/codigo.js');
    const antes = globalThis.MontarCodigo;
    globalThis.MontarCodigo = real;
    try {
        const g30 = {}; for (let q = 1; q <= 30; q++) g30[q] = 'A';
        const p = prova('m30', 'MAT', '1', { gabarito: g30 });
        const com = certas => {
            const respostas = {}; for (let q = 1; q <= 30; q++) respostas[q] = { valor: q <= certas ? 'A' : 'B', status: 'marcada' };
            return B.montar({ provas: [p], periodo: '2026|4', leituras: [lei('m30', '1A', 1, 'UM FICTICIO', 0, { respostas })] })[0].turmas[0].alunos[0].notas.m30;
        };
        assert.deepEqual([com(18).nota, B.textoFaixa(com(18))], [8, 'régua 18 a 21']);
        assert.deepEqual([com(17).nota, B.textoFaixa(com(17))], [7, 'régua 14 a 17']);
        assert.deepEqual([com(0).nota, B.textoFaixa(com(0))], [0, 'nenhum acerto']);
        assert.equal(B.textoFaixa({ total: 10, faixa: [18, 21] }), 'régua 18 a 21 de 30');
    } finally { globalThis.MontarCodigo = antes; }
});
