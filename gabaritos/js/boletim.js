/* Resultados em PDF: série → turma → aluno, com as notas de todas as áreas no
   card de cada aluno. Não fala com a rede. montar() junta as leituras das
   várias provas; desenhar() recebe o jsPDF e devolve o documento. */
(function (global) {
    'use strict';

    var A = global.MaluAcompanhar || (typeof require === 'function' ? require('./acompanhar.js') : null);
    var N = global.MaluAnalise || (typeof require === 'function' ? require('./analise.js') : null);

    /* Folha com dúvida: a nota ainda pode mudar, então não aparece nem entra na média. */
    function emRevisao(l) {
        return A.emRevisao(l) || Object.keys(l.respostas || {}).some(function (q) {
            var r = l.respostas[q];
            return r && (r.status === 'ambigua' || r.status === 'dupla');
        });
    }

    /* Junta as folhas do mesmo aluno. O nome do QR às vezes vem cortado e a
       lista da turma tem números repetidos. Por isso só o número não basta, e
       só o começo do nome também não: vale número igual com nome compatível,
       ou nome completo idêntico (o número mudou de uma prova para outra). */
    function juntarAlunos(leituras) {
        var alunos = [];
        leituras.slice().sort(function (a, b) {
            return String(a.lidoEm || '').localeCompare(String(b.lidoEm || ''));
        }).forEach(function (l) {
            var ch = A.nomeChave(l.nome);
            var cheio = ch.join(' ');
            var temNumero = l.lista != null && l.lista !== '';
            var dono = alunos.filter(function (a) {
                return temNumero && a.numeros[Number(l.lista)] && A.mesmoNome(a.nome, l.nome);
            })[0] || alunos.filter(function (a) {
                /* homônimos na mesma prova são duas pessoas */
                return ch.length > 1 && ch[0] !== 'LISTA' && a.cheios[cheio] && !a.folhas[l.provaId];
            })[0];
            if (!dono) {
                dono = { nome: l.nome || '', lista: l.lista, numeros: {}, cheios: {}, folhas: {} };
                alunos.push(dono);
            }
            /* a leitura mais nova da mesma prova fica no lugar da antiga */
            dono.folhas[l.provaId] = l;
            if (temNumero) { dono.numeros[Number(l.lista)] = true; dono.lista = l.lista; }
            dono.cheios[cheio] = true;
            if (A.nomeChave(dono.nome)[0] === 'LISTA' || cheio.length > A.nomeChave(dono.nome).join(' ').length) dono.nome = l.nome;
        });
        return alunos;
    }

    function media(alunos, provaId) {
        var ns = [];
        alunos.forEach(function (a) {
            var n = a.notas[provaId];
            if (n && !n.revisao && n.nota != null) ns.push(n.nota);
        });
        return {
            n: ns.length,
            media: ns.length ? ns.reduce(function (s, x) { return s + x; }, 0) / ns.length : null,
            seis: ns.filter(function (x) { return x >= 6; }).length
        };
    }

    function medias(alunos, provas) {
        var m = {};
        provas.forEach(function (p) { m[p.id] = media(alunos, p.id); });
        return m;
    }

    /* op: { provas, leituras, periodo } → [{ serie, areas, turmas: [{ turma, alunos }] }] */
    function montar(op) {
        var provas = {};
        (op.provas || []).forEach(function (p) {
            if (!op.periodo || A.chavePeriodo(p) === op.periodo) provas[p.id] = p;
        });
        var porTurma = {};
        (op.leituras || []).forEach(function (l) {
            if (!provas[l.provaId]) return;
            var t = A.turmaCurta(l.turma);
            (porTurma[t] = porTurma[t] || []).push(l);
        });
        var series = {};
        Object.keys(porTurma).sort().forEach(function (t) {
            var s = /^[123]/.test(t) ? t.charAt(0) : 'outras';
            (series[s] = series[s] || []).push(t);
        });
        return Object.keys(series).sort().map(function (s) {
            var usadas = {};
            series[s].forEach(function (t) { porTurma[t].forEach(function (l) { usadas[l.provaId] = true; }); });
            var ps = Object.keys(provas).map(function (id) { return provas[id]; }).filter(function (p) {
                return usadas[p.id] || String(p.serie || '').replace(/\D/g, '').charAt(0) === s;
            });
            var ordem = A.areasDoPeriodo(ps).map(function (a) { return a.chave; });
            var rotulos = {};
            A.areasDoPeriodo(ps).forEach(function (a) { rotulos[a.chave] = a.rotulo; });
            ps.sort(function (a, b) { return ordem.indexOf(a.componente) - ordem.indexOf(b.componente) || String(a.titulo).localeCompare(String(b.titulo)); });
            var areas = ps.map(function (p) {
                var repetida = ps.filter(function (x) { return x.componente === p.componente; }).length > 1;
                return {
                    id: p.id,
                    /* duas provas da mesma área: o título diz qual é qual */
                    rotulo: repetida ? String(p.titulo || '').replace(/^Avaliação Bimestral de /i, '') : (rotulos[p.componente] || p.componente || 'Prova')
                };
            });
            var turmas = series[s].map(function (t) {
                var alunos = juntarAlunos(porTurma[t]).map(function (a, i) {
                    var notas = {};
                    Object.keys(a.folhas).forEach(function (id) {
                        var l = a.folhas[id];
                        var c = N.acertosDe(l.respostas || {}, provas[id].gabarito || {});
                        var n = c.total ? N.notaLeitura(l, provas[id]) : { nota: null };
                        notas[id] = { nota: n.nota, faixa: n.faixa || null, acertos: c.acertos, total: c.total, revisao: emRevisao(l) };
                    });
                    return { chave: t + '-' + i, nome: a.nome, lista: a.lista, notas: notas };
                }).sort(function (a, b) {
                    return (Number(a.lista) || 999) - (Number(b.lista) || 999) || a.nome.localeCompare(b.nome, 'pt-BR');
                });
                return { turma: t, rotulo: A.rotuloTurma(t), alunos: alunos, medias: medias(alunos, ps) };
            });
            var todos = turmas.reduce(function (v, t) { return v.concat(t.alunos); }, []);
            return { serie: s, rotulo: s === 'outras' ? 'Outras turmas' : s + 'ª série', areas: areas, turmas: turmas, medias: medias(todos, ps), total: todos.length };
        });
    }

    /* Recorte: { serie }, { turma } ou { turma, aluno }. Sem nada, a escola toda. */
    function recortar(series, f) {
        f = f || {};
        return series.filter(function (s) {
            return (!f.serie || s.serie === f.serie) && (!f.turma || s.turmas.some(function (t) { return t.turma === f.turma; }));
        }).map(function (s) {
            return Object.assign({}, s, {
                turmas: s.turmas.filter(function (t) { return !f.turma || t.turma === f.turma; }).map(function (t) {
                    return f.aluno ? Object.assign({}, t, { alunos: t.alunos.filter(function (a) { return a.chave === f.aluno; }) }) : t;
                })
            });
        });
    }

    /* ---------- desenho ---------- */

    var VERDE = [11, 110, 58], LARANJA = [184, 86, 10], TEXTO = [31, 42, 36], SUAVE = [85, 100, 91], BORDA = [207, 220, 211], CLARO = [240, 247, 242];
    var MARGEM = 10, LARGURA = 190, FIM = 283, VAO = 4;

    function fmt(n) { return n == null ? '—' : (Math.round(n * 10) / 10).toFixed(1).replace('.', ','); }

    function caber(doc, texto, largura) {
        texto = String(texto || '');
        if (doc.getTextWidth(texto) <= largura) return texto;
        while (texto.length > 1 && doc.getTextWidth(texto + '...') > largura) texto = texto.slice(0, -1);
        return texto.trim() + '...';
    }

    function escrever(doc, texto, x, y, tam, cor, op) {
        op = op || {};
        doc.setFont('helvetica', op.forte ? 'bold' : 'normal');
        doc.setFontSize(tam);
        doc.setTextColor(cor[0], cor[1], cor[2]);
        doc.text(op.largura ? caber(doc, texto, op.largura) : String(texto), x, y, { align: op.lado || 'left' });
    }

    function caixa(doc, x, y, w, h, fundo) {
        doc.setDrawColor(BORDA[0], BORDA[1], BORDA[2]);
        doc.setLineWidth(0.25);
        doc.setFillColor(fundo[0], fundo[1], fundo[2]);
        doc.roundedRect(x, y, w, h, 1.6, 1.6, 'FD');
    }

    /* A faixa da régua em que os acertos caíram. Em prova com outro número de
       questões, a faixa vale para os acertos levados à escala de 30. */
    function textoFaixa(n) {
        if (!n.total) return '';
        if (!n.faixa) return 'nenhum acerto';
        return 'régua ' + n.faixa[0] + ' a ' + n.faixa[1] + (n.total === 30 ? '' : ' de 30');
    }

    /* op: { series (já recortadas), periodo (rótulo), individual, quando } */
    function desenhar(JsPDF, op) {
        var doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
        var primeira = true;
        var y = 0;

        function pagina(titulo, sub) {
            if (!primeira) doc.addPage();
            primeira = false;
            doc.setFillColor(VERDE[0], VERDE[1], VERDE[2]);
            doc.rect(0, 0, 210, 20, 'F');
            escrever(doc, 'EEMTI Professora Maria Luíza Sabóia Ribeiro', MARGEM, 8, 9, [255, 255, 255]);
            escrever(doc, titulo, MARGEM, 15.5, 14, [255, 255, 255], { forte: true, largura: 120 });
            escrever(doc, op.periodo || '', 200, 8, 9, [255, 255, 255], { lado: 'right' });
            escrever(doc, sub, 200, 15.5, 9, [255, 255, 255], { lado: 'right' });
            y = 26;
        }

        /* A tabela da régua vem do Montador, a mesma que calcula as notas. */
        function tabelaRegua() {
            var faixas = (global.MontarCodigo && global.MontarCodigo.REGUA_30) || [];
            if (!faixas.length) return;
            var celulas = faixas.map(function (f) { return [f[1] + ' a ' + f[2], fmt(f[0])]; }).concat([['0', fmt(0)]]);
            var w0 = 37, w = (LARGURA - w0) / celulas.length;
            caixa(doc, MARGEM, y, LARGURA, 11, [255, 255, 255]);
            escrever(doc, 'Acertos em 30 questões', MARGEM + 3, y + 4.4, 7.5, SUAVE);
            escrever(doc, 'Nota pela régua do Guia', MARGEM + 3, y + 8.8, 7.5, TEXTO, { forte: true });
            celulas.forEach(function (c, i) {
                var meio = MARGEM + w0 + w * i + w / 2;
                escrever(doc, c[0], meio, y + 4.4, 7.5, SUAVE, { lado: 'center' });
                escrever(doc, c[1], meio, y + 8.8, 8.5, TEXTO, { forte: true, lado: 'center' });
            });
            y += 15;
        }

        function resumo(s) {
            pagina('Resultados · ' + s.rotulo, s.total + (s.total === 1 ? ' aluno' : ' alunos'));
            escrever(doc, 'Média de cada turma por área', MARGEM, y + 2, 11, TEXTO, { forte: true });
            y += 7;
            var w0 = 34, w = (LARGURA - w0) / s.areas.length;
            function linha(rotulo, ms, forte) {
                caixa(doc, MARGEM, y, LARGURA, 13, forte ? CLARO : [255, 255, 255]);
                escrever(doc, rotulo, MARGEM + 3, y + 8, 11, TEXTO, { forte: true });
                s.areas.forEach(function (a, i) {
                    var m = ms[a.id], cx = MARGEM + w0 + w * i + w / 2;
                    escrever(doc, fmt(m.media), cx, y + 6.5, 12, m.media == null ? SUAVE : (m.media >= 6 ? VERDE : LARANJA), { forte: true, lado: 'center' });
                    escrever(doc, m.n ? m.seis + ' de ' + m.n + ' com 6 ou mais' : 'sem nota', cx, y + 10.8, 6.5, SUAVE, { lado: 'center' });
                });
                y += 14.5;
            }
            s.areas.forEach(function (a, i) {
                escrever(doc, a.rotulo, MARGEM + w0 + w * i + w / 2, y + 2, 8.5, SUAVE, { forte: true, lado: 'center', largura: w - 2 });
            });
            y += 4;
            s.turmas.forEach(function (t) { linha(t.rotulo, t.medias); });
            linha('Série', s.medias, true);
            y += 3;
            tabelaRegua();
        }

        function cardAluno(s, t, a, x, w, h) {
            caixa(doc, x, y, w, h, [255, 255, 255]);
            escrever(doc, a.nome, x + 3, y + 5.5, 9, TEXTO, { forte: true, largura: w - 22 });
            escrever(doc, a.lista == null || a.lista === '' ? t.rotulo : t.rotulo + ' · nº ' + a.lista, x + w - 3, y + 5.5, 7.5, SUAVE, { lado: 'right' });
            var vao = 1.5, cw = (w - 6 - vao * (s.areas.length - 1)) / s.areas.length, cy = y + 8, ch = h - 10.5;
            s.areas.forEach(function (ar, i) {
                var n = a.notas[ar.id], cx = x + 3 + i * (cw + vao), meio = cx + cw / 2;
                caixa(doc, cx, cy, cw, ch, CLARO);
                escrever(doc, ar.rotulo, meio, cy + 3.8, 6.8, SUAVE, { lado: 'center', largura: cw - 1.5 });
                if (!n) {
                    escrever(doc, '—', meio, cy + 10.4, 13, SUAVE, { lado: 'center' });
                    escrever(doc, 'sem folha lida', meio, cy + ch - 1.6, 6, SUAVE, { lado: 'center' });
                } else if (n.revisao) {
                    escrever(doc, 'Em revisão', meio, cy + 9.6, 7.5, LARANJA, { forte: true, lado: 'center' });
                    escrever(doc, 'nota não definida', meio, cy + ch - 1.6, 6, SUAVE, { lado: 'center' });
                } else {
                    escrever(doc, fmt(n.nota), meio, cy + 9.8, 14, n.nota == null ? SUAVE : (n.nota >= 6 ? VERDE : LARANJA), { forte: true, lado: 'center' });
                    escrever(doc, n.total ? n.acertos + ' de ' + n.total + ' acertos' : 'prova sem gabarito', meio, cy + ch - 4.6, 6, SUAVE, { lado: 'center' });
                    escrever(doc, textoFaixa(n), meio, cy + ch - 1.7, 6, SUAVE, { lado: 'center' });
                }
            });
        }

        function turma(s, t) {
            var titulo = 'Resultados · ' + t.rotulo;
            var sub = op.individual ? s.rotulo : t.alunos.length + (t.alunos.length === 1 ? ' aluno' : ' alunos');
            pagina(titulo, sub);
            if (!op.individual) {
                var w = (LARGURA - VAO * (s.areas.length - 1)) / s.areas.length;
                s.areas.forEach(function (a, i) {
                    var m = t.medias[a.id], x = MARGEM + i * (w + VAO);
                    caixa(doc, x, y, w, 20, CLARO);
                    escrever(doc, a.rotulo, x + w / 2, y + 5, 8, SUAVE, { lado: 'center', largura: w - 3 });
                    escrever(doc, fmt(m.media), x + w / 2, y + 12.5, 16, m.media == null ? SUAVE : (m.media >= 6 ? VERDE : LARANJA), { forte: true, lado: 'center' });
                    escrever(doc, m.n ? 'média · ' + m.seis + ' de ' + m.n + ' com 6 ou mais' : 'sem nota', x + w / 2, y + 17.3, 6.3, SUAVE, { lado: 'center' });
                });
                y += 25;
            }
            tabelaRegua();
            var colunas = op.individual ? 1 : 2, cw = (LARGURA - VAO * (colunas - 1)) / colunas, h = 29;
            t.alunos.forEach(function (a, i) {
                var col = i % colunas;
                if (col === 0 && y + h > FIM) pagina(titulo, sub);
                cardAluno(s, t, a, MARGEM + col * (cw + VAO), cw, h);
                if (col === colunas - 1 || i === t.alunos.length - 1) y += h + 3;
            });
        }

        op.series.forEach(function (s) {
            if (!op.soTurma) resumo(s);
            s.turmas.forEach(function (t) { turma(s, t); });
        });
        var total = doc.getNumberOfPages();
        for (var i = 1; i <= total; i++) {
            doc.setPage(i);
            escrever(doc, 'Malu Gabaritos · gerado em ' + (op.quando || '') + ' · folhas em revisão não entram na média', MARGEM, 291, 7, SUAVE);
            escrever(doc, i + ' de ' + total, 200, 291, 7, SUAVE, { lado: 'right' });
        }
        return doc;
    }

    var api = { montar: montar, recortar: recortar, desenhar: desenhar, juntarAlunos: juntarAlunos, emRevisao: emRevisao, textoFaixa: textoFaixa };
    global.MaluBoletim = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
