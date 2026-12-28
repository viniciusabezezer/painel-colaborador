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

    var MATRIZ = {
        'SPAECE-LP:D02': { id: 'SPAECE-LP:D02', matriz: 'SPAECE-LP', codigo: 'D02', codigo_novo: 'HLP023', topico: 'I. Procedimentos de leitura', texto: 'Inferir informação em texto verbal.' },
        'SPAECE-LP:D05': { id: 'SPAECE-LP:D05', matriz: 'SPAECE-LP', codigo: 'D05', codigo_novo: 'HLP028', topico: 'I. Procedimentos de leitura', texto: 'Identificar o tema ou assunto de um texto.' },
        'SPAECE-LP:D10': { id: 'SPAECE-LP:D10', matriz: 'SPAECE-LP', codigo: 'D10', codigo_novo: 'HLP016', topico: 'II. Implicações do suporte, do gênero e/ou do enunciador na compreensão do texto', texto: 'Identificar o propósito comunicativo em diferentes gêneros.' },
        'SPAECE-LP:D23': { id: 'SPAECE-LP:D23', matriz: 'SPAECE-LP', codigo: 'D23', codigo_novo: 'HLP044', topico: 'VI. Variação linguística', texto: 'Identificar os níveis de linguagem e/ou as marcas linguísticas que evidenciam locutor e/ou interlocutor.' },
        'BNCC:EM13LP01': { id: 'BNCC:EM13LP01', matriz: 'BNCC', codigo: 'EM13LP01', topico: 'Linguagens e suas Tecnologias · Língua Portuguesa', texto: 'Relacionar o texto, tanto na produção como na leitura/escuta, com suas condições de produção e seu contexto sócio-histórico de circulação.' },
        'BNCC:EM13LP10': { id: 'BNCC:EM13LP10', matriz: 'BNCC', codigo: 'EM13LP10', topico: 'Linguagens e suas Tecnologias · Língua Portuguesa', texto: 'Analisar o fenômeno da variação linguística, em seus diferentes níveis.' },
        'BNCC:EM13LGG102': { id: 'BNCC:EM13LGG102', matriz: 'BNCC', codigo: 'EM13LGG102', topico: 'Linguagens e suas Tecnologias', texto: 'Analisar visões de mundo, conflitos de interesse, preconceitos e ideologias presentes nos discursos veiculados nas diferentes mídias.' }
    };
    var CLASSES = [['SPAECE-LP:D05', 'BNCC:EM13LP01'], ['SPAECE-LP:D02', 'BNCC:EM13LGG102'], ['SPAECE-LP:D23', 'BNCC:EM13LP10'], [null, null], ['SPAECE-LP:D10', 'BNCC:EM13LP01']];

    function sorteio(semente) {
        var x = semente;
        return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    }

    function montar(provaId, serie, turmas, semente, bimestre) {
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
        var classificacoes = {};
        CLASSES.forEach(function (c, i) {
            if (!c[0] && !c[1]) return;
            var id = provaId + '-q' + (i + 1);
            classificacoes[id] = { questao_id: id, numero: i + 1, descritor: c[0], bncc: c[1], justificativa: 'Exemplo da demonstração.', situacao: 'sugerida', sugestao: { descritor: c[0], bncc: c[1] } };
        });
        return {
            matriz: MATRIZ, classificacoes: classificacoes,
            prova: { id: provaId, titulo: 'Avaliação Bimestral de Linguagens (demonstração)', componente: 'LIN', componenteNome: 'Linguagens', serie: serie, bimestre: bimestre || '4', ano: 2026 },
            secoes: secoes, questoes: questoes, leituras: leituras
        };
    }

    var BANCO = {
        'demo-2': montar('demo-2', '2', ['2A', '2B'], 7),
        'demo-2b': montar('demo-2b', '2', ['2A', '2B'], 23, '3'),
        'demo-3': montar('demo-3', '3', ['3A', '3B'], 11)
    };

    /* um aluno que faltou, para a ficha mostrar uma prova sem cartão */
    BANCO['demo-2b'].leituras.shift();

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
        alunos: async function () {
            var linhas = [];
            Object.keys(BANCO).forEach(function (id) {
                BANCO[id].leituras.forEach(function (l) { linhas.push({ id: l.id, prova_id: id, ano: 2026, turma: l.turma, lista: l.lista, nome: l.nome }); });
            });
            return global.MaluPonta.listarAlunos(linhas);
        },
        aluno: async function (a) {
            var feitas = a.leituras.map(function (l) {
                var b = BANCO[l.prova_id];
                var leitura = b.leituras.filter(function (x) { return x.id === l.id; })[0];
                return { prova: b.prova, secoes: b.secoes, questoes: b.questoes, respostas: leitura.respostas, lidoEm: '2026-12-01T10:00:00' };
            });
            return { feitas: feitas, semCartao: a.semCartao.map(function (id) { return BANCO[id].prova; }) };
        },
        prova: async function (id) {
            if (!BANCO[id]) throw new Error('Prova não encontrada.');
            return BANCO[id];
        },
        salvarClassificacao: async function (questaoId, valores) {
            var id = questaoId.split('-q')[0];
            var c = BANCO[id].classificacoes[questaoId];
            Object.assign(c, { descritor: valores.descritor || null, bncc: valores.bncc || null, situacao: valores.situacao });
            return c;
        },
        imagem: async function () { return ''; }
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
