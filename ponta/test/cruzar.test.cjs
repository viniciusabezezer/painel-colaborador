'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '../js/cruzar.js'));

const secoes = [{ id: 's2', ordem: 1, titulo: 'Parte 2' }, { id: 's1', ordem: 0, titulo: 'Parte 1' }];
const questoes = [
    { id: 'q3', secao_id: 's2', ordem: 0, dados: { tipo: 'objetiva', correta: 'C', enunciado: 'Terceira', alternativas: ['a', 'b', 'c', 'd', 'e'] } },
    { id: 'tb', secao_id: 's1', ordem: 0, dados: { tipo: 'texto', enunciado: 'Texto-base' } },
    { id: 'q1', secao_id: 's1', ordem: 1, dados: { tipo: 'objetiva', correta: 'A', enunciado: 'Primeira', alternativas: ['a', 'b', 'c', 'd', 'e'] } },
    { id: 'q2', secao_id: 's1', ordem: 2, dados: { tipo: 'discursiva', enunciado: 'Escreva' } }
];
const m = (valor, status) => ({ valor, status: status || 'marcada' });

test('numera como o cartão: seções e questões pela ordem, texto-base não conta', () => {
    const lista = P.questoesNumeradas(secoes, questoes);
    assert.deepEqual(lista.map((q) => [q.numero, q.id]), [[1, 'q1'], [2, 'q2'], [3, 'q3']]);
});

test('lê marcada, dupla, dúvida e branco', () => {
    assert.equal(P.marcaDe(m('B')), 'B');
    assert.equal(P.marcaDe(m('AB', 'dupla')), 'dupla');
    assert.equal(P.marcaDe(m('C', 'ambigua')), 'duvida');
    assert.equal(P.marcaDe({ valor: '', status: 'branca' }), 'branco');
    assert.equal(P.marcaDe(undefined), 'branco');
    assert.equal(P.marcaDe('D'), 'D');
});

test('conta cada alternativa por turma, com o gabarito certo e o distrator mais marcado', () => {
    const leituras = [
        { turma: '2A', lista: 1, nome: 'Ana', respostas: { 1: m('A'), 3: m('C') } },
        { turma: '2ª A', lista: 2, nome: 'Bia', respostas: { 1: m('B'), 3: m('B') } },
        { turma: '2B', lista: 1, nome: 'Caio', respostas: { 1: m('B'), 3: m('AB', 'dupla') } }
    ];
    const r = P.cruzar({ secoes, questoes, leituras });
    assert.deepEqual(r.turmas, ['2A', '2B']);
    assert.equal(r.lidos, 3);
    assert.equal(r.objetivas, 2);
    const q1 = r.itens[0];
    assert.equal(q1.gabarito, 'A');
    assert.equal(q1.geral.acertos, 1);
    assert.equal(q1.geral.B, 2);
    assert.equal(q1.distrator, 'B');
    assert.equal(q1.porTurma['2A'].alunos, 2, '"2A" e "2ª A" são a mesma turma');
    assert.deepEqual(q1.geral.quem.B.map((p) => p.nome), ['Bia', 'Caio']);
    const q2 = r.itens[1];
    assert.equal(q2.objetiva, false);
    assert.equal(q2.geral.alunos, 0);
    const q3 = r.itens[2];
    assert.equal(q3.geral.dupla, 1);
    assert.equal(q3.porTurma['2B'].dupla, 1);
});

test('filtra uma turma só', () => {
    const leituras = [
        { turma: '3A', lista: 1, respostas: { 1: m('A') } },
        { turma: '3B', lista: 1, respostas: { 1: m('E') } }
    ];
    const r = P.cruzar({ secoes, questoes, leituras, turma: '3º B' });
    assert.equal(r.lidos, 1);
    assert.deepEqual(r.turmas, ['3B']);
    assert.equal(r.itens[0].geral.E, 1);
});

test('separa melhores e piores e acusa questão que separa ao contrário', () => {
    const leituras = [];
    /* 5 alunos bons: acertam a 3 e erram a 1; 5 fracos: acertam a 1 e erram a 3 */
    for (let i = 0; i < 5; i++) leituras.push({ turma: '1A', lista: i + 1, respostas: { 1: m('B'), 3: m('C') } });
    for (let i = 0; i < 5; i++) leituras.push({ turma: '1A', lista: i + 6, respostas: { 1: m('A'), 3: m('D') } });
    /* um que acerta as duas, para os bons ficarem na frente */
    leituras.push({ turma: '1A', lista: 11, respostas: { 1: m('A'), 3: m('C') } });
    const r = P.cruzar({ secoes, questoes, leituras });
    assert.ok(r.itens[2].separa.indice > 0);
    assert.equal(r.itens[2].alerta, false);
    assert.ok(r.itens[0].separa.indice < 0);
    assert.equal(r.itens[0].alerta, true);
});

test('ordena pelas mais erradas e deixa a discursiva no fim', () => {
    const leituras = [
        { turma: '1A', lista: 1, respostas: { 1: m('A'), 3: m('A') } },
        { turma: '1A', lista: 2, respostas: { 1: m('A'), 3: m('C') } }
    ];
    const r = P.cruzar({ secoes, questoes, leituras });
    assert.deepEqual(P.ordenar(r.itens, 'erradas').map((i) => i.numero), [3, 1, 2]);
    assert.deepEqual(P.ordenar(r.itens, 'acertadas').map((i) => i.numero), [1, 3, 2]);
    assert.deepEqual(P.ordenar(r.itens, 'cartao').map((i) => i.numero), [1, 2, 3]);
});

test('não conta alternativa que a questão não tem no distrator', () => {
    const qs = [{ id: 'x', secao_id: 's1', ordem: 0, dados: { tipo: 'objetiva', correta: 'A', alternativas: ['a', 'b', 'c', 'd'] } }];
    const r = P.cruzar({ secoes: [{ id: 's1', ordem: 0 }], questoes: qs, leituras: [{ turma: '1A', lista: 1, respostas: { 1: m('E') } }] });
    assert.equal(r.itens[0].distrator, null);
});

test('acerto por habilidade junta as questões do mesmo código, das menos acertadas para as mais', () => {
    const itens = [
        { id: 'a', numero: 1, objetiva: true, geral: { acertos: 8, alunos: 10 } },
        { id: 'b', numero: 2, objetiva: true, geral: { acertos: 2, alunos: 10 } },
        { id: 'c', numero: 3, objetiva: true, geral: { acertos: 6, alunos: 10 } },
        { id: 'd', numero: 4, objetiva: false, geral: { acertos: 0, alunos: 0 } },
        { id: 'e', numero: 5, objetiva: true, geral: { acertos: 5, alunos: 10 } }
    ];
    const cls = { a: { bncc: 'X' }, b: { bncc: 'Y' }, c: { bncc: 'X' }, d: { bncc: 'X' }, e: { bncc: null } };
    const r = P.porHabilidade(itens, cls, 'bncc');
    assert.deepEqual(r.map((g) => [g.codigo, g.numeros, g.acertos, g.respostas]), [['Y', [2], 2, 10], ['X', [1, 3], 14, 20]]);
    assert.equal(r[1].proporcao, 0.7);
    assert.deepEqual(P.porHabilidade(itens, {}, 'descritor'), []);
});
