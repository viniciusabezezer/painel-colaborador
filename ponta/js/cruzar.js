/* Malu na Ponta do Lápis · cruzamento das respostas com as questões.

   Junta o que o Montador guarda (enunciado, alternativas, gabarito) com o que
   o Malu Gabaritos leu de cada cartão. Só lê: não grava nada em lugar nenhum.

   O número da questão no cartão é contado como no Gabaritos: seções pela
   ordem, questões pela ordem, e "texto" (texto-base sem pergunta) não conta.
   Discursiva conta no número, mas não tem leitura de alternativa. */
(function (global) {
    'use strict';

    var LETRAS = ['A', 'B', 'C', 'D', 'E'];

    /* Lista das questões na ordem do cartão: [{ numero, tipo, dados, secao }] */
    function questoesNumeradas(secoes, questoes) {
        var lista = [];
        var n = 0;
        (secoes || []).slice().sort(function (a, b) { return a.ordem - b.ordem; }).forEach(function (s) {
            (questoes || []).filter(function (q) { return q.secao_id === s.id; })
                .sort(function (a, b) { return a.ordem - b.ordem; })
                .forEach(function (q) {
                    var dados = q.dados || {};
                    var tipo = dados.tipo || 'objetiva';
                    if (tipo === 'texto') return;
                    n++;
                    lista.push({ numero: n, id: q.id, tipo: tipo, dados: dados, secao: s });
                });
        });
        return lista;
    }

    /* Resposta de uma questão num cartão: 'A'..'E', 'branco', 'dupla' ou 'duvida'. */
    function marcaDe(r) {
        if (r == null || r === '') return 'branco';
        var valor = typeof r === 'object' ? r.valor : r;
        var status = typeof r === 'object' ? r.status : (valor ? 'marcada' : 'branca');
        if (status === 'dupla') return 'dupla';
        if (status === 'ambigua') return 'duvida';
        if (status === 'marcada' && LETRAS.indexOf(valor) !== -1) return valor;
        return 'branco';
    }

    function contagemVazia() {
        return { alunos: 0, acertos: 0, A: 0, B: 0, C: 0, D: 0, E: 0, branco: 0, dupla: 0, duvida: 0, quem: { A: [], B: [], C: [], D: [], E: [], branco: [], dupla: [], duvida: [] } };
    }

    function chaveTurma(turma) {
        var t = String(turma || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        var m = t.match(/^([123])(?:ANO|SERIE)?([A-F])$/);
        return m ? m[1] + m[2] : (String(turma || '').trim() || 'Sem turma');
    }

    function porcento(parte, todo) { return todo ? parte / todo : 0; }

    /* Quem foi melhor e quem foi pior na prova (27% de cada ponta) e quanto
       cada grupo acertou a questão. Diferença alta: a questão separa bem. */
    function grupos(pontos) {
        var ordenado = pontos.slice().sort(function (a, b) { return b.total - a.total; });
        var k = Math.max(1, Math.round(ordenado.length * 0.27));
        if (ordenado.length < 6) return null;
        return { melhores: ordenado.slice(0, k), piores: ordenado.slice(-k) };
    }

    function rotuloDificuldade(p) {
        if (p >= 0.8) return 'fácil';
        if (p >= 0.5) return 'média';
        if (p >= 0.3) return 'difícil';
        return 'muito difícil';
    }

    /* entrada: { secoes, questoes, leituras, turma? } -> análise da prova.
       turma (opcional) filtra as leituras de uma turma só. */
    function cruzar(entrada) {
        var questoes = questoesNumeradas(entrada.secoes, entrada.questoes);
        var filtro = entrada.turma ? chaveTurma(entrada.turma) : '';
        var leituras = (entrada.leituras || []).filter(function (l) { return !filtro || chaveTurma(l.turma) === filtro; });
        var objetivas = questoes.filter(function (q) { return q.tipo !== 'discursiva' && LETRAS.indexOf(q.dados.correta) !== -1; });

        /* acertos de cada aluno na prova inteira (para separar melhores e piores) */
        var pontos = leituras.map(function (l) {
            var total = 0;
            objetivas.forEach(function (q) { if (marcaDe((l.respostas || {})[q.numero]) === q.dados.correta) total++; });
            return { leitura: l, total: total };
        });
        var g = grupos(pontos);

        var turmasVistas = {};
        leituras.forEach(function (l) { var k = chaveTurma(l.turma); turmasVistas[k] = true; });
        var turmas = Object.keys(turmasVistas).sort(function (a, b) { return a.localeCompare(b, 'pt-BR', { numeric: true }); });

        var itens = questoes.map(function (q) {
            var objetiva = objetivas.indexOf(q) !== -1;
            var geral = contagemVazia();
            var porTurma = {};
            turmas.forEach(function (t) { porTurma[t] = contagemVazia(); });
            if (objetiva) {
                leituras.forEach(function (l) {
                    var m = marcaDe((l.respostas || {})[q.numero]);
                    var t = porTurma[chaveTurma(l.turma)];
                    var pessoa = { nome: l.nome || ('Nº ' + l.lista), lista: l.lista, turma: chaveTurma(l.turma) };
                    [geral, t].forEach(function (c) {
                        c.alunos++;
                        c[m]++;
                        c.quem[m].push(pessoa);
                        if (m === q.dados.correta) c.acertos++;
                    });
                });
            }
            var distrator = null;
            if (objetiva) {
                var nAlt = (q.dados.alternativas || []).length || LETRAS.length;
                LETRAS.forEach(function (L, i) {
                    if (L === q.dados.correta || i >= nAlt) return;
                    if (geral[L] > 0 && (!distrator || geral[L] > geral[distrator])) distrator = L;
                });
            }
            var separa = null;
            if (objetiva && g) {
                var acertouMelhor = g.melhores.filter(function (p) { return marcaDe((p.leitura.respostas || {})[q.numero]) === q.dados.correta; }).length;
                var acertouPior = g.piores.filter(function (p) { return marcaDe((p.leitura.respostas || {})[q.numero]) === q.dados.correta; }).length;
                separa = {
                    melhores: porcento(acertouMelhor, g.melhores.length),
                    piores: porcento(acertouPior, g.piores.length)
                };
                separa.indice = Math.round((separa.melhores - separa.piores) * 100) / 100;
            }
            var proporcao = objetiva ? porcento(geral.acertos, geral.alunos) : null;
            return {
                numero: q.numero,
                id: q.id,
                tipo: q.tipo,
                objetiva: objetiva,
                secao: q.secao ? (q.secao.titulo || '') : '',
                enunciado: q.dados.enunciado || '',
                fonte: q.dados.fonte || '',
                imagens: q.dados.imagens || [],
                alternativas: q.dados.alternativas || [],
                altImagens: q.dados.altImagens || [],
                gabarito: objetiva ? q.dados.correta : null,
                geral: geral,
                porTurma: porTurma,
                proporcao: proporcao,
                dificuldade: objetiva && geral.alunos ? rotuloDificuldade(proporcao) : '',
                distrator: distrator,
                separa: separa,
                /* quem foi bem na prova errou mais esta questão: vale conferir a chave */
                alerta: !!(separa && separa.indice < 0)
            };
        });

        var totais = pontos.map(function (p) { return p.total; });
        var media = totais.length ? totais.reduce(function (s, n) { return s + n; }, 0) / totais.length : null;
        return {
            itens: itens,
            turmas: turmas,
            lidos: leituras.length,
            objetivas: objetivas.length,
            mediaAcertos: media
        };
    }

    /* Ordens da lista: do cartão, mais erradas primeiro, mais acertadas primeiro. */
    function ordenar(itens, como) {
        var lista = itens.slice();
        if (como === 'erradas' || como === 'acertadas') {
            var sinal = como === 'erradas' ? 1 : -1;
            lista.sort(function (a, b) {
                if (!a.objetiva || a.proporcao == null) return 1;
                if (!b.objetiva || b.proporcao == null) return -1;
                return sinal * (a.proporcao - b.proporcao) || a.numero - b.numero;
            });
        }
        return lista;
    }

    /* Acerto por descritor ou habilidade. classificacoes: { questao_id: { descritor, bncc } };
       campo: 'descritor' ou 'bncc'. Junta as questões objetivas de cada código e soma
       acertos e respostas; questão sem código fica de fora. */
    function porHabilidade(itens, classificacoes, campo) {
        var grupos = {};
        var ordem = [];
        (itens || []).forEach(function (i) {
            var c = (classificacoes || {})[i.id];
            var codigo = c && c[campo];
            if (!codigo || !i.objetiva) return;
            var g = grupos[codigo];
            if (!g) { g = grupos[codigo] = { codigo: codigo, numeros: [], acertos: 0, respostas: 0 }; ordem.push(codigo); }
            g.numeros.push(i.numero);
            g.acertos += i.geral.acertos;
            g.respostas += i.geral.alunos;
        });
        return ordem.map(function (k) {
            var g = grupos[k];
            g.proporcao = g.respostas ? g.acertos / g.respostas : null;
            return g;
        }).sort(function (a, b) {
            if (a.proporcao == null || b.proporcao == null) return (a.proporcao == null) - (b.proporcao == null) || a.numeros[0] - b.numeros[0];
            return a.proporcao - b.proporcao || a.numeros[0] - b.numeros[0];
        });
    }

    var api = {
        LETRAS: LETRAS,
        porHabilidade: porHabilidade,
        questoesNumeradas: questoesNumeradas,
        marcaDe: marcaDe,
        chaveTurma: chaveTurma,
        cruzar: cruzar,
        ordenar: ordenar,
        rotuloDificuldade: rotuloDificuldade
    };
    global.MaluPonta = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
