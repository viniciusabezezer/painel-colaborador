const { test } = require('node:test');
const assert = require('node:assert/strict');
require('../js/acompanhar.js');
globalThis.MontarCodigo = { notaDaProva: o => ({ nota: o.total ? Math.round(o.acertos / o.total * 10) : null, acertos: o.acertos, total: o.total }) };
require('../js/analise.js');
require('../js/boletim.js');
const M = require('../js/alunos.js');

const prova = (id, componente, bimestre) => ({ id, componente, serie: '1', ano: '2026', bimestre, titulo: id, gabarito: { 1: 'A', 2: 'B' } });
const provas = [prova('mat4', 'MAT', 'B4'), prova('lin4', 'LIN', 'B4'), prova('lin3', 'LIN', 'B3')];
let n = 0;
const lei = (provaId, turma, lista, nome, certas, extra) => Object.assign({
    id: 'l' + (++n), provaId, turma, lista, nome, alertas: [], lidoEm: '2026-12-0' + (n % 9 + 1),
    respostas: { 1: { valor: certas > 0 ? 'A' : 'C', status: 'marcada' }, 2: { valor: certas > 1 ? 'B' : 'C', status: 'marcada' } }
}, extra);

test('acha sem acento, em qualquer ordem e por parte do nome', () => {
    const al = M.listar({ provas, leituras: [lei('lin4', '1A', 1, 'JOSÉ FICTÍCIO DE SOUZA', 2), lei('lin4', '1A', 2, 'MARIA JOSE INVENTADA', 1)] });
    assert.deepEqual(M.buscar(al, 'souza jose').map(a => a.lista), [1]);
    assert.deepEqual(M.buscar(al, 'mari').map(a => a.lista), [2]);
    assert.deepEqual(M.buscar(al, 'José').map(a => a.lista), [1, 2], 'nome que começa pelo termo vem primeiro');
    assert.deepEqual(M.buscar(al, '  '), []);
    assert.deepEqual(M.buscar(al, 'zzz'), []);
});

test('junta as provas de todos os bimestres e calcula a média sem as folhas em revisão', () => {
    const ls = [lei('lin3', '1º A', 7, 'ANA FICTICIA LIMA', 1), lei('lin4', '1A', 7, 'ANA FICTICIA LIMA', 2),
        lei('mat4', '1A', 7, 'ANA FICTICIA LIMA', 0, { alertas: [{ tipo: 'dupla' }] })];
    const al = M.listar({ provas, leituras: ls });
    assert.equal(al.length, 1);
    assert.equal(M.daLeitura(al, ls[2].id), al[0]);
    const f = M.ficha(al[0]);
    assert.deepEqual(f.periodos.map(p => p.rotulo), ['4º bimestre de 2026', '3º bimestre de 2026']);
    assert.deepEqual(f.periodos[0].provas.map(p => p.prova.id), ['lin4', 'mat4']);
    assert.deepEqual([f.resumo.lidas, f.resumo.revisao, f.resumo.media, f.resumo.maior, f.resumo.menor], [3, 1, 7.5, 10, 5]);
});

test('mostra a prova que a turma fez e o aluno não tem; outra turma não conta', () => {
    const al = M.listar({ provas, leituras: [lei('lin4', '1A', 1, 'ANA FICTICIA', 2), lei('mat4', '1A', 2, 'BRUNO FICTICIO', 2), lei('lin3', '1B', 1, 'CAIO FICTICIO', 2)] });
    assert.deepEqual(M.buscar(al, 'ana')[0].semCartao.map(p => p.id), ['mat4']);
});

test('mesmo número com nomes diferentes são duas pessoas; a lista não troca nome que veio na folha', () => {
    const al = M.listar({ provas, nomeDe: () => 'NOME DA LISTA', leituras: [lei('lin4', '1C', 43, 'PEDRO FICTICIO', 2), lei('mat4', '1C', 43, 'YAN FICTICIO', 1)] });
    assert.deepEqual(al.map(a => a.nome), ['PEDRO FICTICIO', 'YAN FICTICIO']);
});

test('folha sem nome usa o da lista; sem nenhum dos dois, fica fora da busca', () => {
    const ls = [lei('lin4', '1A', 7, 'Lista 07', 2)];
    assert.equal(M.listar({ provas, leituras: ls }).length, 0);
    assert.equal(M.listar({ provas, leituras: ls, nomeDe: () => 'ANA FICTICIA' })[0].nome, 'ANA FICTICIA');
});

test('ordena por nome, por leitura e por nota; sem nota fica no fim', () => {
    const v = [{ nome: 'Érica', lidoEm: '2026-12-02T10:00:00Z', nota: 5 }, { nome: 'Davi', lidoEm: '2026-12-03T10:00:00Z', nota: null },
        { nome: 'Fábio', lidoEm: '2026-12-01T10:00:00Z', nota: 9 }, { nome: 'Ana', lidoEm: null, nota: 5 }];
    const o = (k) => M.ordenar(v, k, (x) => x).map((x) => x.nome[0]).join('');
    assert.deepEqual([o('nome'), o(undefined), o('leitura'), o('maior'), o('menor')], ['ADÉF', 'ADÉF', 'FÉDA', 'FAÉD', 'AÉFD']);
});
