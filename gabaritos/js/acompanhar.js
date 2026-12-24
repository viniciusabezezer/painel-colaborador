/* Acompanhamento das correções: quanto de cada turma, série e área já foi lido.

   Não fala com a rede. Recebe as provas, as leituras, os envios ao Malu
   Presente e, se houver, o tamanho de cada turma pela lista oficial. Sem a
   lista, vale o número de cópias impressas da prova; sem nenhum dos dois, o
   total da turma fica desconhecido e só se conta o que já foi lido. */
(function (global) {
    'use strict';

    var AREAS = { LIN: 'Linguagens', MAT: 'Matemática', NAT: 'Ciências da Natureza', HUM: 'Ciências Humanas', RED: 'Redação' };
    var AREAS_CURTO = { LIN: 'Linguagens', MAT: 'Matemática', NAT: 'Natureza', HUM: 'Humanas', RED: 'Redação' };
    var ORDEM_AREA = ['LIN', 'MAT', 'NAT', 'HUM', 'RED'];

    function semAcento(t) { return String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

    /* "1º A", "1A", "1ª série A" → "1A". */
    function turmaCurta(turma) {
        var limpo = semAcento(turma).toUpperCase().replace(/[^A-Z0-9]/g, '');
        var m = limpo.match(/^([123])(?:ANO|SERIE)?([A-F])$/);
        return m ? m[1] + m[2] : String(turma || '').trim().toUpperCase() || 'SEM TURMA';
    }

    function rotuloTurma(curta) {
        return /^[123][A-F]$/.test(curta) ? curta.charAt(0) + 'º ' + curta.charAt(1) : curta;
    }

    /* A lista do Presente pode ter dois alunos com o mesmo número na turma.
       O QR leva o nome (às vezes cortado): se os dois nomes existem e não
       batem, é outra folha, não a mesma lida de novo. */
    function nomeChave(nome) {
        return semAcento(nome).toUpperCase()
            .replace(/^\s*\d+\s*-\s*/, '').replace(/[^A-Z ]/g, ' ').trim().split(/\s+/).filter(Boolean);
    }

    function mesmoNome(a, b) {
        var x = nomeChave(a), y = nomeChave(b);
        if (!x.length || !y.length) return true;
        if (x[0] === 'LISTA' || y[0] === 'LISTA') return true;
        var k = Math.min(x.length, y.length, 3);
        for (var i = 0; i < k; i++) if (x[i] !== y[i]) return false;
        return true;
    }

    function digitos(v) { return String(v == null ? '' : v).replace(/\D/g, ''); }

    function chavePeriodo(p) { return String(p.ano || '') + '|' + digitos(p.bimestre); }

    /* Os bimestres que têm prova, do mais novo para o mais velho. */
    function periodos(provas) {
        var mapa = {};
        (provas || []).forEach(function (p) {
            var k = chavePeriodo(p);
            if (!mapa[k]) mapa[k] = { chave: k, ano: String(p.ano || ''), bimestre: digitos(p.bimestre), provas: 0 };
            mapa[k].provas++;
        });
        return Object.keys(mapa).map(function (k) {
            var o = mapa[k];
            o.rotulo = (o.bimestre ? o.bimestre + 'º bimestre' : 'Sem bimestre') + (o.ano ? ' de ' + o.ano : '');
            return o;
        }).sort(function (a, b) {
            return (b.ano + b.bimestre.padStart(2, '0')).localeCompare(a.ano + a.bimestre.padStart(2, '0')) || b.provas - a.provas;
        });
    }

    /* Leitura que precisa de alguém olhar antes de valer. */
    function emRevisao(l) {
        return (l.alertas || []).length > 0 || l.statusCodigo === 'ambiguo' || !!l.revisar;
    }

    /* Tamanho de cada turma pela lista oficial do Malu Presente. */
    function tamanhosDaLista(pacote) {
        var t = {};
        (pacote && pacote.turmas || []).forEach(function (turma) {
            var ativos = (turma.alunos || []).filter(function (a) { return a && a.ativo !== false && String(a.nome || '').trim(); });
            if (ativos.length) t[turmaCurta(turma.turma)] = ativos.length;
        });
        return t;
    }

    /* Áreas que têm prova no período, na ordem fixa. Não depende de leituras nem de listas. */
    function areasDoPeriodo(provas, periodo) {
        var vistas = {};
        (provas || []).forEach(function (p) {
            if (p.componente && (!periodo || chavePeriodo(p) === periodo)) vistas[p.componente] = true;
        });
        return Object.keys(vistas).sort(function (a, b) {
            var ia = ORDEM_AREA.indexOf(a), ib = ORDEM_AREA.indexOf(b);
            return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
        }).map(function (k) { return { chave: k, rotulo: AREAS_CURTO[k] || AREAS[k] || k }; });
    }

    /* Uma célula por prova e turma: área × turma. */
    function celulas(op) {
        var provas = (op.provas || []).filter(function (p) { return !op.periodo || chavePeriodo(p) === op.periodo; });
        var tamanhos = op.tamanhos || {};
        var envios = op.envios || [];
        var saida = [];
        provas.forEach(function (p) {
            var serie = digitos(p.serie).charAt(0);
            var porTurma = {};
            function celula(curta) {
                if (!porTurma[curta]) {
                    porTurma[curta] = {
                        provaId: p.id, area: p.componente, areaNome: AREAS[p.componente] || p.componenteNome || p.componente,
                        serie: serie || curta.charAt(0), turma: curta, rotuloTurma: rotuloTurma(curta),
                        esperado: null, copias: 0, corrigidas: 0, revisao: 0, vistos: {}
                    };
                }
                return porTurma[curta];
            }
            /* turmas da série que estão na lista oficial */
            Object.keys(tamanhos).forEach(function (curta) {
                if (serie && curta.charAt(0) === serie) celula(curta).esperado = tamanhos[curta];
            });
            (p.alunos || []).forEach(function (a) { celula(turmaCurta(a.turma)).copias++; });
            (op.leituras || []).forEach(function (l) {
                if (l.provaId !== p.id) return;
                var c = celula(turmaCurta(l.turma));
                var chave = l.copiaId || (l.lista != null && l.lista !== '' ? 'lista-' + l.lista : 'id-' + l.id);
                /* número igual com nome diferente é outro aluno, e conta à parte */
                var iguais = c.vistos[chave] = c.vistos[chave] || [];
                if (iguais.some(function (nome) { return mesmoNome(nome, l.nome); })) return;
                iguais.push(l.nome);
                if (emRevisao(l)) c.revisao++; else c.corrigidas++;
            });
            var ultimoEnvio = envios.filter(function (e) { return e.provaId === p.id && e.ok !== false; })
                .map(function (e) { return e.enviadoEm; }).sort().pop() || null;
            Object.keys(porTurma).forEach(function (k) {
                var c = porTurma[k];
                delete c.vistos;
                if (c.esperado == null && c.copias) c.esperado = c.copias;
                c.lidas = c.corrigidas + c.revisao;
                c.faltam = c.esperado == null ? null : Math.max(0, c.esperado - c.lidas);
                c.enviadoEm = ultimoEnvio;
                saida.push(c);
            });
        });
        return saida;
    }

    function ordemArea(a) { var i = ORDEM_AREA.indexOf(a); return i === -1 ? 99 : i; }

    /* Soma as células por turma, série ou área. */
    function agrupar(cs, dim) {
        var mapa = {};
        (cs || []).forEach(function (c) {
            var k = dim === 'tudo' ? 'tudo' : (dim === 'area' ? c.area : (dim === 'serie' ? c.serie : c.turma));
            if (!mapa[k]) {
                mapa[k] = {
                    chave: k,
                    rotulo: dim === 'area' ? (AREAS_CURTO[c.area] || c.areaNome) : (dim === 'serie' ? k + 'ª série' : c.rotuloTurma),
                    esperado: 0, corrigidas: 0, revisao: 0, lidas: 0, faltam: 0, semTotal: 0, partes: 0
                };
            }
            var g = mapa[k];
            g.partes++;
            g.corrigidas += c.corrigidas;
            g.revisao += c.revisao;
            g.lidas += c.lidas;
            if (c.esperado == null) g.semTotal++;
            else { g.esperado += c.esperado; g.faltam += c.faltam; }
        });
        return Object.keys(mapa).map(function (k) {
            var g = mapa[k];
            g.total = g.lidas + g.faltam;
            g.pct = g.total ? Math.round(g.corrigidas / g.total * 100) : 0;
            return g;
        }).sort(function (a, b) {
            if (dim === 'area') return ordemArea(a.chave) - ordemArea(b.chave);
            return String(a.chave).localeCompare(String(b.chave));
        });
    }

    /* A grade turma × área, para o mapa de calor. */
    function grade(cs) {
        var turmas = agrupar(cs, 'turma').map(function (g) { return g.chave; });
        var areas = agrupar(cs, 'area').map(function (g) { return { chave: g.chave, rotulo: AREAS[g.chave] || g.rotulo }; });
        var mapa = {};
        (cs || []).forEach(function (c) { mapa[c.turma + '|' + c.area] = c; });
        return {
            areas: areas,
            linhas: turmas.map(function (t) {
                return {
                    turma: t, rotulo: rotuloTurma(t),
                    celulas: areas.map(function (a) { return mapa[t + '|' + a.chave] || null; })
                };
            })
        };
    }

    function pctCelula(c) {
        if (!c) return null;
        var total = c.lidas + (c.faltam || 0);
        return total ? Math.round(c.corrigidas / total * 100) : 0;
    }

    function resumo(cs) {
        var g = agrupar(cs, 'tudo');
        return g[0] || { esperado: 0, corrigidas: 0, revisao: 0, lidas: 0, faltam: 0, semTotal: 0, total: 0, pct: 0 };
    }

    var api = {
        AREAS: AREAS,
        turmaCurta: turmaCurta,
        nomeChave: nomeChave,
        mesmoNome: mesmoNome,
        rotuloTurma: rotuloTurma,
        periodos: periodos,
        chavePeriodo: chavePeriodo,
        emRevisao: emRevisao,
        tamanhosDaLista: tamanhosDaLista,
        celulas: celulas,
        areasDoPeriodo: areasDoPeriodo,
        agrupar: agrupar,
        grade: grade,
        pctCelula: pctCelula,
        resumo: resumo
    };
    global.MaluAcompanhar = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
