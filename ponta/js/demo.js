/* Malu na Ponta do Lápis · demonstração (abre com ?demo).
   Dados inventados, para conhecer as telas sem entrar com uma conta.
   Nada aqui fala com o banco. */
(function (global) {
    'use strict';

    var QUESTOES = [
        { e: 'Leia o trecho:\n"O pequeno príncipe chegou / montado em seu cavalo preto."\nO verso destaca, principalmente:', a: ['a velocidade do cavalo.', 'a identidade e a cor do personagem.', 'a tristeza do narrador.', 'o lugar de onde o príncipe veio.', 'a rima com o verso seguinte.'], c: 'B', p: [0.05, 0.78, 0.06, 0.08, 0.03] },
        { e: 'No poema, o estranhamento de "alguém" com a cor do príncipe evidencia:', a: ['a preferência por histórias modernas.', 'a padronização dos contos clássicos, que apagou protagonistas negros.', 'um erro no enredo.', 'o desconhecimento de reinos distantes.', 'a rejeição às histórias tradicionais.'], c: 'B', p: [0.12, 0.55, 0.08, 0.1, 0.15] },
        { e: 'Em "tem tanta gente pretinha", o uso de "tem" no lugar de "há" e o diminutivo mostram:', a: ['um erro grave de gramática.', 'marcas de linguagem coloquial e afetiva.', 'linguagem técnica.', 'gíria de uma profissão.', 'expressões arcaicas.'], c: 'B', p: [0.38, 0.4, 0.07, 0.05, 0.1] },
        { e: 'Assinale a alternativa em que a vírgula foi usada para separar o vocativo:', a: ['Maria, venha cá.', 'Comprei pão, leite e café.', 'Ele chegou, mas não falou.', 'Em Fortaleza, faz calor.', 'Quando cheguei, todos saíram.'], c: 'A', p: [0.3, 0.2, 0.15, 0.25, 0.1] },
        { e: 'O gênero textual "notícia" tem como principal objetivo:', a: ['convencer o leitor de uma opinião.', 'informar sobre um fato recente.', 'ensinar a fazer algo.', 'contar uma história inventada.', 'divertir com uma piada.'], c: 'B', p: [0.1, 0.84, 0.03, 0.02, 0.01] },
        { e: 'Escreva um parágrafo sobre a mensagem do poema.', discursiva: true }
    ];

    function sorteio(semente) {
        var x = semente;
        return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    }

    function montar(provaId, serie, turmas, semente) {
        var rnd = sorteio(semente);
        var secoes = [{ id: provaId + '-s1', ordem: 0, titulo: 'Linguagens' }];
        var questoes = QUESTOES.map(function (q, i) {
            return {
                id: provaId + '-q' + (i + 1), secao_id: secoes[0].id, ordem: i,
                dados: q.discursiva ? { tipo: 'discursiva', enunciado: q.e } :
                    { tipo: 'objetiva', enunciado: q.e, alternativas: q.a, correta: q.c, imagens: [], altImagens: [], fonte: i === 0 ? 'Marcelo Serralva' : '' }
            };
        });
        var leituras = [];
        turmas.forEach(function (t, ti) {
            for (var n = 1; n <= 22; n++) {
                var resp = {};
                var forca = rnd() * 0.5 + (ti === 0 ? 0.1 : -0.05);
                QUESTOES.forEach(function (q, i) {
                    if (q.discursiva) return;
                    var r = rnd();
                    if (r < 0.03) { resp[i + 1] = { valor: '', status: 'branca' }; return; }
                    if (rnd() < forca) { resp[i + 1] = { valor: q.c, status: 'marcada' }; return; }
                    var acc = 0, roll = rnd(), letra = 'A';
                    for (var k = 0; k < 5; k++) { acc += q.p[k]; if (roll <= acc) { letra = 'ABCDE'[k]; break; } }
                    resp[i + 1] = { valor: letra, status: 'marcada' };
                });
                leituras.push({ id: provaId + t + n, turma: t, lista: n, nome: 'ALUNO ' + String(n).padStart(2, '0') + ' DO ' + t, respostas: resp });
            }
        });
        return {
            prova: { id: provaId, titulo: 'Avaliação Bimestral de Linguagens (demonstração)', componente: 'LIN', componenteNome: 'Linguagens', serie: serie, bimestre: '4', ano: 2026 },
            secoes: secoes, questoes: questoes, leituras: leituras
        };
    }

    var BANCO = {
        'demo-2': montar('demo-2', '2', ['2A', '2B'], 7),
        'demo-3': montar('demo-3', '3', ['3A', '3B'], 11)
    };

    global.PontaDemo = {
        disponivel: function () { return true; },
        sessao: async function () { return { demo: true }; },
        entrar: async function () {},
        sair: async function () {},
        perfil: async function () { return { nome: 'Demonstração', primeiro: 'Demonstração', papel: 'gestao' }; },
        provas: async function () {
            return Object.keys(BANCO).map(function (id) {
                var b = BANCO[id];
                var turmas = {};
                b.leituras.forEach(function (l) { turmas[l.turma] = (turmas[l.turma] || 0) + 1; });
                return Object.assign({}, b.prova, { lidos: b.leituras.length, turmas: turmas });
            });
        },
        prova: async function (id) {
            if (!BANCO[id]) throw new Error('Prova não encontrada.');
            return BANCO[id];
        },
        imagem: async function () { return ''; }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
