/* Busca de alunos e a ficha com todas as provas de cada um. Não fala com a
   rede: usa as leituras que a conta já carregou. */
(function (global) {
    'use strict';

    var A = global.MaluAcompanhar || (typeof require === 'function' ? require('./acompanhar.js') : null);
    var N = global.MaluAnalise || (typeof require === 'function' ? require('./analise.js') : null);
    var B = global.MaluBoletim || (typeof require === 'function' ? require('./boletim.js') : null);

    function simples(t) {
        return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    }

    function semNome(nome) { return !String(nome || '').trim() || /^\s*lista\s*\d*\s*$/i.test(nome); }

    /* op: { provas, leituras, nomeDe(prova, leitura) }. O número da lista só
       identifica alguém dentro da turma e do ano. nomeDe só é usado quando a
       folha não trouxe nome: na lista há números repetidos, então ele nunca
       troca um nome que já existe. */
    function listar(op) {
        var provas = {};
        (op.provas || []).forEach(function (p) { provas[p.id] = p; });
        var grupos = {};
        (op.leituras || []).forEach(function (l) {
            var p = provas[l.provaId];
            if (!p) return;
            var turma = A.turmaCurta(l.turma);
            var k = String(p.ano || '') + '|' + turma;
            var g = grupos[k] = grupos[k] || { ano: String(p.ano || ''), turma: turma, leituras: [] };
            var nome = semNome(l.nome) && op.nomeDe ? op.nomeDe(p, l) : l.nome;
            g.leituras.push(nome === l.nome ? l : Object.assign({}, l, { nome: nome }));
        });
        var saida = [];
        Object.keys(grupos).forEach(function (k) {
            var g = grupos[k];
            var lidas = {};
            g.leituras.forEach(function (l) { lidas[l.provaId] = true; });
            B.juntarAlunos(g.leituras).forEach(function (a) {
                if (semNome(a.nome)) return;
                var ids = Object.keys(a.folhas);
                var nome = String(a.nome).replace(/^\s*\d+\s*-\s*/, '').trim();
                saida.push({
                    nome: nome, busca: simples(nome), ano: g.ano, turma: g.turma, rotuloTurma: A.rotuloTurma(g.turma), lista: a.lista,
                    ids: ids.map(function (id) { return a.folhas[id].id; }),
                    folhas: ids.map(function (id) { return { prova: provas[id], leitura: a.folhas[id] }; }),
                    /* provas que a turma já fez e em que não há cartão deste aluno */
                    semCartao: Object.keys(lidas).filter(function (id) { return !a.folhas[id]; }).map(function (id) { return provas[id]; })
                });
            });
        });
        return saida.sort(function (a, b) {
            return a.busca.localeCompare(b.busca) || b.ano.localeCompare(a.ano) || a.turma.localeCompare(b.turma) || (Number(a.lista) || 0) - (Number(b.lista) || 0);
        });
    }

    /* Todas as palavras digitadas precisam aparecer, em qualquer ordem e sem
       acento. Quem tem nome começando pelo que foi digitado vem primeiro. */
    function buscar(alunos, termo) {
        var t = simples(termo);
        if (!t) return [];
        var partes = t.split(' ');
        var achados = alunos.filter(function (a) { return partes.every(function (p) { return a.busca.indexOf(p) !== -1; }); });
        var comeca = function (a) { return a.busca.indexOf(t) === 0; };
        return achados.filter(comeca).concat(achados.filter(function (a) { return !comeca(a); }));
    }

    function daLeitura(alunos, id) {
        return alunos.filter(function (a) { return a.ids.indexOf(id) !== -1; })[0] || null;
    }

    function resumir(provas) {
        var notas = provas.filter(function (x) { return !x.revisao && x.nota.nota != null; }).map(function (x) { return x.nota.nota; });
        return {
            lidas: provas.length,
            revisao: provas.filter(function (x) { return x.revisao; }).length,
            media: notas.length ? notas.reduce(function (s, n) { return s + n; }, 0) / notas.length : null,
            maior: notas.length ? Math.max.apply(null, notas) : null,
            menor: notas.length ? Math.min.apply(null, notas) : null,
            seis: notas.filter(function (n) { return n >= 6; }).length,
            comNota: notas.length
        };
    }

    /* As provas do aluno por bimestre, do mais novo para o mais velho. Folha
       em revisão não entra na média: a nota ainda pode mudar. */
    function ficha(aluno) {
        var feitas = aluno.folhas.map(function (f) {
            var c = N.acertosDe(f.leitura.respostas || {}, f.prova.gabarito || {});
            return { prova: f.prova, leitura: f.leitura, nota: c.total ? N.notaLeitura(f.leitura, f.prova) : { nota: null, acertos: 0, total: 0 }, revisao: B.emRevisao(f.leitura) };
        });
        var todas = aluno.folhas.map(function (f) { return f.prova; }).concat(aluno.semCartao);
        var ordem = A.areasDoPeriodo(todas).map(function (a) { return a.chave; });
        function porArea(p, q) { return ordem.indexOf(p.componente) - ordem.indexOf(q.componente) || String(p.titulo).localeCompare(String(q.titulo)); }
        return {
            resumo: resumir(feitas),
            periodos: A.periodos(todas).map(function (per) {
                var dele = feitas.filter(function (x) { return A.chavePeriodo(x.prova) === per.chave; });
                return {
                    rotulo: per.rotulo,
                    resumo: resumir(dele),
                    provas: dele.sort(function (a, b) { return porArea(a.prova, b.prova); }),
                    semCartao: aluno.semCartao.filter(function (p) { return A.chavePeriodo(p) === per.chave; }).sort(porArea)
                };
            })
        };
    }

    /* ordem: 'nome', 'leitura' (do primeiro cartão lido ao último), 'maior' ou
       'menor' nota. ver(x) devolve { nome, lidoEm, nota }. Quem não tem a data
       ou a nota fica no fim, e o empate sai em ordem alfabética. */
    function ordenar(lista, ordem, ver) {
        return lista.map(function (x) { return { x: x, v: ver(x) }; }).sort(function (a, b) {
            var p = a.v, q = b.v, d = 0;
            if (ordem === 'leitura') d = !p.lidoEm - !q.lidoEm || (p.lidoEm ? Date.parse(p.lidoEm) - Date.parse(q.lidoEm) : 0);
            if (ordem === 'maior' || ordem === 'menor') {
                d = (p.nota == null) - (q.nota == null) || (p.nota == null ? 0 : (p.nota - q.nota) * (ordem === 'maior' ? -1 : 1));
            }
            return d || String(p.nome || '').localeCompare(String(q.nome || ''), 'pt-BR', { numeric: true, sensitivity: 'base' });
        }).map(function (o) { return o.x; });
    }

    var api = { ordenar: ordenar, listar: listar, buscar: buscar, daLeitura: daLeitura, ficha: ficha };
    global.MaluAlunos = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
