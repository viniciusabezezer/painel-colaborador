'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const P = require(path.join(__dirname, '../js/cruzar.js'));

const l = (id, prova_id, turma, nome) => ({ id, prova_id, turma, lista: 1, nome });

test('junta as provas do mesmo aluno e ignora cartão sem nome', () => {
    const r = P.listarAlunos([
        l('b', 'p2', '2ª A', 'Maria  da Silva'),
        l('a', 'p1', '2A', 'MARIA DA SILVA'),
        l('c', 'p1', '2B', 'MARIA DA SILVA'),
        l('d', 'p1', '2A', '')
    ]);
    assert.deepEqual(r.map((x) => [x.nome, x.turma, x.leituras.length, x.id]), [
        ['MARIA DA SILVA', '2A', 2, 'a'],
        ['MARIA DA SILVA', '2B', 1, 'c']
    ]);
});

test('busca por pedaços do nome, sem ligar para acento, maiúscula ou ordem', () => {
    const alunos = P.listarAlunos([l('a', 'p', '2A', 'JOÃO PEDRO LIMA'), l('b', 'p', '2A', 'ANA JOANA')]);
    const nomes = (t) => P.buscarAlunos(alunos, t).map((x) => x.nome);
    assert.deepEqual(nomes('joao'), ['JOÃO PEDRO LIMA']);
    assert.deepEqual(nomes('lim  joã'), ['JOÃO PEDRO LIMA']);
    assert.deepEqual(nomes('joa'), ['ANA JOANA', 'JOÃO PEDRO LIMA']);
    assert.deepEqual(nomes('  '), []);
    assert.deepEqual(nomes('zz'), []);
});

test('boletim: o que o aluno marcou em cada questão e quantas acertou', () => {
    const secoes = [{ id: 's', ordem: 0 }];
    const questoes = [
        { id: 'q1', secao_id: 's', ordem: 0, dados: { correta: 'A' } },
        { id: 'q2', secao_id: 's', ordem: 1, dados: { tipo: 'discursiva' } },
        { id: 'q3', secao_id: 's', ordem: 2, dados: { correta: 'C' } }
    ];
    const b = P.boletim(secoes, questoes, { 1: { valor: 'A', status: 'marcada' }, 3: { valor: 'B', status: 'marcada' } });
    assert.equal(b.acertos, 1);
    assert.equal(b.objetivas, 2);
    assert.deepEqual(b.itens.map((i) => [i.numero, i.marca, i.gabarito, i.certo]), [[1, 'A', 'A', true], [3, 'B', 'C', false]]);
});

test('todasAsLinhas lê além do corte de 1000 linhas do banco', async () => {
    const banco = Array.from({ length: 2345 }, (_, i) => ({ id: i }));
    const montar = () => ({ order: () => ({ range: async (de, ate) => ({ data: banco.slice(de, Math.min(ate + 1, de + 1000)), error: null }) }) });
    const r = await P.todasAsLinhas(montar);
    assert.equal(r.data.length, 2345);
    assert.equal(r.error, null);
});

test('todasAsLinhas devolve o erro, sem entregar lista pela metade', async () => {
    const montar = () => ({ order: () => ({ range: async (de) => de ? { data: null, error: 'caiu' } : { data: Array(1000).fill({}), error: null } }) });
    assert.deepEqual(await P.todasAsLinhas(montar), { data: null, error: 'caiu' });
});

test('nome cortado pelo QR é o mesmo aluno; número repetido com outro nome não é', () => {
    const c = (id, prova_id, lista, nome) => ({ id, prova_id, ano: 2026, turma: '1C', lista, nome });
    const r = P.listarAlunos([
        c('a', 'p1', 43, 'YAN FICTICIO DOS SAN'), c('b', 'p2', 43, 'Yan Fictício dos Santos'),
        c('c', 'p1', 43, 'PEDRO FICTICIO DOS SANTOS'), c('d', 'p3', 9, 'Lista 09')
    ]);
    assert.deepEqual(r.map((x) => [x.nome, x.leituras.length, x.semCartao]), [
        ['PEDRO FICTICIO DOS SANTOS', 1, ['p2', 'p3']],
        ['YAN FICTÍCIO DOS SANTOS', 2, ['p3']]
    ]);
});

test('prova relida conta uma vez, com a leitura mais nova; homônimos ficam separados', () => {
    const c = (id, lista, lidoEm) => ({ id, prova_id: 'p1', ano: 2026, turma: '1C', lista, nome: 'ANA MARIA SILVA', lidoEm });
    const r = P.listarAlunos([c('nova', 1, '2026-12-02'), c('velha', 1, '2026-12-01'), c('outra', 2, '2026-12-01')]);
    assert.deepEqual(r.map((x) => x.leituras.map((l) => l.id)), [['nova'], ['outra']]);
});

test('prova em revisão conta como feita, mas não entra na média', () => {
    assert.equal(P.emRevisao({ respostas: { 1: { valor: 'AB', status: 'dupla' } } }), true);
    assert.equal(P.emRevisao({ respostas: { 1: { valor: 'A', status: 'marcada' } }, alertas: [] }), false);
    assert.deepEqual(P.resumoAluno([{ parte: 0.5 }, { parte: 1 }, { parte: 0, revisao: true }]), { provas: 3, revisao: 1, media: 0.75, maior: 1, menor: 0.5 });
});

test('ordena por nome, por leitura e por nota; sem nota fica no fim', () => {
    const v = [{ nome: 'Érica', lidoEm: '2026-12-02T10:00:00Z', nota: 5 }, { nome: 'Davi', lidoEm: '2026-12-03T10:00:00Z', nota: null },
        { nome: 'Fábio', lidoEm: '2026-12-01T10:00:00Z', nota: 9 }, { nome: 'Ana', lidoEm: null, nota: 5 }];
    const o = (k) => P.ordenarPor(v, k, (x) => x).map((x) => x.nome[0]).join('');
    assert.deepEqual([o('nome'), o(undefined), o('leitura'), o('maior'), o('menor')], ['ADÉF', 'ADÉF', 'FÉDA', 'FAÉD', 'AÉFD']);
});
