/* Malu na Ponta do Lápis · telas.
   Início (provas) → prova (todas as questões) → questão (enunciado,
   alternativas, quem marcou o quê, comparação entre turmas). */
(function () {
    'use strict';

    var P = window.MaluPonta;
    var T = window.MontarTexto;
    var demo = /[?&]demo\b/.test(location.search);
    var D = demo ? window.PontaDemo : window.PontaDados;

    var st = { perfil: null, provas: null, alunos: null, dados: {}, analises: {} };
    var tela = document.getElementById('tela');

    function esc(s) {
        return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function pct(x) { return x == null ? '—' : Math.round(x * 100) + '%'; }
    function num(x, casas) { return x == null ? '—' : x.toLocaleString('pt-BR', { minimumFractionDigits: casas || 0, maximumFractionDigits: casas || 0 }); }

    function consulta() {
        var q = {};
        var partes = (location.hash.split('?')[1] || '').split('&');
        partes.forEach(function (par) {
            if (!par) return;
            var i = par.indexOf('=');
            q[decodeURIComponent(i < 0 ? par : par.slice(0, i))] = i < 0 ? '' : decodeURIComponent(par.slice(i + 1));
        });
        return q;
    }
    function link(rota, params) {
        var q = Object.keys(params || {}).filter(function (k) { return params[k] != null && params[k] !== ''; })
            .map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(params[k]); }).join('&');
        return '#/' + rota + (q ? '?' + q : '');
    }

    function rotuloProva(p) {
        return esc(p.componenteNome) + ' · ' + esc(p.serie) + 'ª série';
    }
    function periodo(p) {
        return (p.bimestre ? esc(p.bimestre) + 'º bimestre' : '') + (p.ano ? ' de ' + esc(p.ano) : '');
    }
    function subtituloProva(p) {
        return esc(p.titulo) + (p.bimestre ? ' · ' + esc(p.bimestre) + 'º bimestre' : '') + (p.ano ? ' de ' + esc(p.ano) : '');
    }

    /* faixa de cor pelo acerto: verde (muito), amarelo (médio), laranja e vermelho (pouco) */
    function classeAcerto(p) {
        if (p == null) return 'nivel-0';
        if (p >= 0.8) return 'nivel-4';
        if (p >= 0.5) return 'nivel-3';
        if (p >= 0.3) return 'nivel-2';
        return 'nivel-1';
    }

    function textoHtml(texto) {
        return String(texto || '').split(/\r?\n/).map(function (linha) {
            var t = linha.trim();
            return t ? '<p>' + T.html(t) + '</p>' : '<p class="vazio" aria-hidden="true"></p>';
        }).join('');
    }
    function resumoTexto(texto, max) {
        var t = T.semMarcas(String(texto || '').replace(/\s+/g, ' '));
        return t.length > max ? t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…' : t;
    }

    /* ---- descritores (SPAECE) e habilidades (BNCC) ---- */
    var MATRIZ_DA_AREA = { LIN: 'SPAECE-LP', MAT: 'SPAECE-MT' };
    var BNCC_DA_AREA = { LIN: ['EM13LGG', 'EM13LP'], MAT: ['EM13MAT'], NAT: ['EM13CNT'], HUM: ['EM13CHS'] };
    var SITUACAO = { sugerida: 'Sugestão automática', confirmada: 'Confirmada por professor', trocada: 'Trocada por professor' };

    function codigoDe(matriz, id) {
        if (!id) return '';
        var m = matriz && matriz[id];
        return m ? m.codigo : String(id).split(':').pop();
    }
    function chipsCodigos(d, questaoId) {
        var c = d.classificacoes && d.classificacoes[questaoId];
        if (!c || (!c.descritor && !c.bncc)) return '';
        return '<span class="chips codigos">' + [c.descritor, c.bncc].filter(Boolean).map(function (id) {
            var m = d.matriz[id];
            return '<span class="chip neutro" title="' + esc(m ? m.texto : '') + '">' + esc(codigoDe(d.matriz, id)) + '</span>';
        }).join('') + (c.situacao !== 'sugerida' ? '<span class="chip">conferida</span>' : '') + '</span>';
    }
    function opcoesDe(matriz, filtro) {
        return Object.keys(matriz || {}).map(function (k) { return matriz[k]; }).filter(filtro)
            .sort(function (a, b) { return a.codigo.localeCompare(b.codigo, 'pt-BR', { numeric: true }); });
    }

    function tabelaHabilidades(titulo, explica, grupos, d, provaId, turma) {
        if (!grupos.length) return '';
        return '<h3 class="sub">' + esc(titulo) + '</h3><p class="suave pequeno">' + esc(explica) + '</p>' +
            '<div class="tabela-rolagem"><table class="hab"><thead><tr><th scope="col">Código</th><th scope="col">O que avalia</th><th scope="col">Questões</th><th scope="col">Acerto</th></tr></thead><tbody>' +
            grupos.map(function (g) {
                var m = d.matriz[g.codigo];
                return '<tr><th scope="row">' + esc(codigoDe(d.matriz, g.codigo)) + (m && m.codigo_novo ? '<br><span class="pequeno suave">' + esc(m.codigo_novo) + '</span>' : '') + '</th>' +
                    '<td class="texto">' + esc(m ? resumoTexto(m.texto, 120) : '') + '</td>' +
                    '<td>' + g.numeros.map(function (n) { return '<a href="' + link('item', { id: provaId, n: n, turma: turma }) + '">' + n + '</a>'; }).join(', ') + '</td>' +
                    '<td><span class="chip ' + classeAcerto(g.proporcao) + '">' + pct(g.proporcao) + '</span></td></tr>';
            }).join('') + '</tbody></table></div>';
    }

    function carregando(msg) {
        tela.innerHTML = '<div class="carregando" role="status"><span class="giro" aria-hidden="true"></span>' + esc(msg || 'Carregando…') + '</div>';
    }
    function erro(msg) {
        tela.innerHTML = '<div class="aviso erro" role="alert"><p>' + esc(msg) + '</p><p><a href="#/inicio">Voltar ao início</a></p></div>';
    }

    async function dadosDa(id) {
        if (!st.dados[id]) st.dados[id] = await D.prova(id);
        return st.dados[id];
    }
    function analise(id, turma) {
        var chave = id + '|' + (turma || '');
        if (!st.analises[chave]) {
            var d = st.dados[id];
            st.analises[chave] = P.cruzar({ secoes: d.secoes, questoes: d.questoes, leituras: d.leituras, turma: turma });
        }
        return st.analises[chave];
    }

    function filtroTurmas(rota, params, turmas, atual) {
        var opcoes = [{ k: '', r: 'Todas' }].concat(turmas.map(function (t) { return { k: t, r: t }; }));
        return '<nav class="filtro" aria-label="Turma">' + opcoes.map(function (o) {
            var p = Object.assign({}, params, { turma: o.k });
            return '<a href="' + link(rota, p) + '"' + (o.k === (atual || '') ? ' aria-current="true"' : '') + '>' + esc(o.r) + '</a>';
        }).join('') + '</nav>';
    }

    /* ---------------- telas ---------------- */

    var telas = {};

    telas.entrar = function () {
        tela.innerHTML = '<section class="cartao estreito"><h1>Entrar</h1>' +
            '<p class="suave">Use a mesma conta do Montador de Provas e do Malu Gabaritos.</p>' +
            '<form id="form-entrar" class="form"><label>E-mail<input type="email" name="email" autocomplete="username" required></label>' +
            '<label>Senha<input type="password" name="senha" autocomplete="current-password" required></label>' +
            '<p class="erro-form" id="erro-entrar" role="alert"></p>' +
            '<button class="btn primario" type="submit">Entrar</button></form>' +
            '<p class="suave pequeno">Só para conhecer as telas: <a href="?demo#/inicio">abrir a demonstração</a>, com dados inventados.</p></section>';
        document.getElementById('form-entrar').onsubmit = async function (ev) {
            ev.preventDefault();
            var f = ev.target;
            var botao = f.querySelector('button');
            botao.disabled = true;
            document.getElementById('erro-entrar').textContent = '';
            try {
                await D.entrar(f.email.value, f.senha.value);
                st.perfil = await D.perfil();
                if (!st.perfil) throw new Error('Sua conta não está ativa no Montador de Provas.');
                location.hash = '#/inicio';
            } catch (e) {
                document.getElementById('erro-entrar').textContent = e.message;
                botao.disabled = false;
            }
        };
    };

    telas.inicio = async function () {
        carregando('Buscando as provas…');
        if (!st.provas) st.provas = await D.provas();
        var lista = st.provas.slice().sort(function (a, b) {
            return String(b.ano).localeCompare(String(a.ano)) || String(b.bimestre).localeCompare(String(a.bimestre)) ||
                String(a.componenteNome).localeCompare(String(b.componenteNome)) || String(a.serie).localeCompare(String(b.serie));
        });
        var grupos = {};
        var ordem = [];
        lista.forEach(function (p) {
            var g = (p.bimestre ? p.bimestre + 'º bimestre' : 'Sem bimestre') + (p.ano ? ' de ' + p.ano : '') + ' · ' + p.componenteNome;
            if (!grupos[g]) { grupos[g] = []; ordem.push(g); }
            grupos[g].push(p);
        });
        var html = '<h1>Provas</h1><p class="suave">Escolha a prova para ver cada questão com o que a turma marcou, e o acerto por descritor e habilidade.</p>';
        if (!lista.length) html += '<div class="aviso"><p>Ainda não há prova fechada no Montador de Provas.</p></div>';
        ordem.forEach(function (g) {
            html += '<h2 class="grupo">' + esc(g) + '</h2><div class="grade-provas">' + grupos[g].map(function (p) {
                var turmas = Object.keys(p.turmas || {}).sort();
                return '<a class="cartao prova" href="' + link('prova', { id: p.id }) + '"><span class="rotulo">' + rotuloProva(p) + '</span>' +
                    '<strong>' + esc(p.titulo) + '</strong><span class="suave">' + (p.lidos ? p.lidos + (p.lidos === 1 ? ' cartão lido' : ' cartões lidos') : 'Nenhum cartão lido ainda') + '</span>' +
                    '<span class="chips">' + turmas.map(function (t) { return '<span class="chip">' + esc(t) + ' · ' + p.turmas[t] + '</span>'; }).join('') + '</span></a>';
            }).join('') + '</div>';
        });
        tela.innerHTML = html;
    };

    telas.prova = async function (q) {
        carregando('Juntando as questões e as respostas…');
        var d = await dadosDa(q.id);
        var todas = analise(q.id, '');
        var a = analise(q.id, q.turma);
        var ordem = q.ordem || 'cartao';
        var itens = P.ordenar(a.itens, ordem);
        var alertas = a.itens.filter(function (i) { return i.alerta; }).length;
        var mapa = a.itens.filter(function (i) { return i.objetiva; }).map(function (i) {
            return '<a class="tile ' + classeAcerto(i.proporcao) + '" href="' + link('item', { id: q.id, n: i.numero, turma: q.turma }) + '" title="Questão ' + i.numero + ': ' + pct(i.proporcao) + ' de acerto">' +
                '<b>' + i.numero + '</b><span>' + pct(i.proporcao) + '</span></a>';
        }).join('');
        var cards = itens.map(function (i) {
            if (!i.objetiva) {
                return '<article class="cartao item discursiva"><div class="linha-topo"><h3>Questão ' + i.numero + '</h3><span class="chip neutro">' + (i.tipo === 'discursiva' ? 'discursiva' : 'sem gabarito') + '</span></div>' +
                    '<p class="suave">' + esc(resumoTexto(i.enunciado, 160)) + '</p><p class="pequeno suave">O cartão não lê esta questão.</p></article>';
            }
            var dist = i.distrator ? '<p class="pequeno">Errada mais marcada: <b>' + i.distrator + '</b> (' + pct(i.geral[i.distrator] / (i.geral.alunos || 1)) + ')</p>' : '';
            return '<a class="cartao item" href="' + link('item', { id: q.id, n: i.numero, turma: q.turma }) + '">' +
                '<div class="linha-topo"><h3>Questão ' + i.numero + '</h3><span class="chip ' + classeAcerto(i.proporcao) + '">' + esc(i.dificuldade) + '</span></div>' +
                '<p class="enunciado-curto">' + esc(resumoTexto(i.enunciado, 180)) + '</p>' + chipsCodigos(d, i.id) +
                '<div class="barra" role="img" aria-label="' + pct(i.proporcao) + ' de acerto"><i class="' + classeAcerto(i.proporcao) + '" style="width:' + Math.round((i.proporcao || 0) * 100) + '%"></i></div>' +
                '<p class="pequeno"><b>' + pct(i.proporcao) + '</b> acertaram (gabarito ' + i.gabarito + ') · ' + i.geral.acertos + ' de ' + i.geral.alunos + '</p>' + dist +
                (i.alerta ? '<p class="alerta-item">Quem foi bem na prova errou mais esta questão. Vale conferir o gabarito.</p>' : '') + '</a>';
        }).join('');
        var cls = d.classificacoes || {};
        var classificadas = a.itens.filter(function (i) { return cls[i.id]; });
        var conferidas = classificadas.filter(function (i) { return cls[i.id].situacao !== 'sugerida'; }).length;
        var habilidades = classificadas.length ? '<section><h2>Acerto por descritor e habilidade</h2>' +
            '<p class="suave pequeno">' + conferidas + ' de ' + classificadas.length + ' questões conferidas por professor; as demais são sugestões automáticas. Abra uma questão para confirmar ou trocar.' +
            (a.lidos ? '' : ' Sem cartões lidos, o acerto aparece como —.') + '</p>' +
            tabelaHabilidades('Descritores do SPAECE', 'Matriz de referência do SPAECE para o 3º ano do Ensino Médio, usada como referência em todas as séries. Do menos acertado para o mais acertado.', P.porHabilidade(a.itens, cls, 'descritor'), d, q.id, q.turma) +
            tabelaHabilidades('Habilidades da BNCC', 'Habilidades da BNCC do Ensino Médio. Do menos acertado para o mais acertado.', P.porHabilidade(a.itens, cls, 'bncc'), d, q.id, q.turma) +
            '</section>' : '';
        var ordens = [['cartao', 'Ordem da prova'], ['erradas', 'Mais erradas primeiro'], ['acertadas', 'Mais acertadas primeiro']];
        tela.innerHTML = '<a class="voltar" href="#/inicio">‹ Provas</a>' +
            '<header class="cab-prova"><span class="rotulo">' + rotuloProva(d.prova) + '</span><h1>' + esc(d.prova.titulo) + '</h1>' +
            '<p class="suave">' + periodo(d.prova) + '</p></header>' +
            filtroTurmas('prova', { id: q.id, ordem: q.ordem }, todas.turmas, q.turma) +
            '<div class="numeros"><div><b>' + a.lidos + '</b><span>cartões lidos</span></div>' +
            '<div><b>' + num(a.mediaAcertos, 1) + '</b><span>acertos em média, de ' + a.objetivas + '</span></div>' +
            '<div><b>' + alertas + '</b><span>' + (alertas === 1 ? 'questão para conferir' : 'questões para conferir') + '</span></div></div>' +
            '<section><h2>Mapa das questões</h2><p class="suave pequeno">Cada quadrado é uma questão, com a porcentagem de acerto' + (q.turma ? ' da ' + esc(q.turma) : '') + '. Toque para abrir.</p>' +
            '<div class="mapa">' + mapa + '</div>' +
            '<p class="legenda pequeno"><span class="tile-mini nivel-4"></span>80% ou mais <span class="tile-mini nivel-3"></span>50 a 79% <span class="tile-mini nivel-2"></span>30 a 49% <span class="tile-mini nivel-1"></span>menos de 30%</p></section>' +
            habilidades +
            '<section><div class="linha-topo"><h2>Questões</h2><label class="ordem">Ordenar <select id="ordem">' +
            ordens.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === ordem ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
            '</select></label></div><div class="lista-itens">' + cards + '</div></section>' +
            '<p class="nao-imprime"><button class="btn" type="button" id="imprimir">Imprimir</button></p>';
        document.getElementById('ordem').onchange = function (ev) {
            location.hash = link('prova', { id: q.id, turma: q.turma, ordem: ev.target.value });
        };
        document.getElementById('imprimir').onclick = function () { window.print(); };
    };

    var MARCA = { branco: 'em branco', dupla: 'duas marcas', duvida: 'em revisão' };

    /* A lista de alunos é lida uma vez e guardada; se falhar, tenta de novo. */
    function listaDeAlunos() {
        if (!st.alunos) {
            var pedido = st.alunos = D.alunos();
            pedido.catch(function () { if (st.alunos === pedido) st.alunos = null; });
        }
        return st.alunos;
    }

    var ORDENS = [['nome', 'Ordem alfabética'], ['leitura', 'Ordem de leitura dos cartões'], ['maior', 'Maior acerto primeiro'], ['menor', 'Menor acerto primeiro']];
    var ordemAluno = 'nome';
    try { ordemAluno = localStorage.getItem('malu-ponta-ordem') || ordemAluno; } catch (e) { /* sem armazenamento */ }

    telas.aluno = async function (q) {
        carregando('Buscando as provas do aluno…');
        var a = (await listaDeAlunos()).filter(function (x) { return x.leituras.some(function (l) { return String(l.id) === q.id; }); })[0];
        if (!a) return erro('Aluno não encontrado.');
        var dele = await D.aluno(a);
        var linhas = dele.feitas.map(function (f) {
            var b = P.boletim(f.secoes, f.questoes, f.respostas);
            return { prova: f.prova, b: b, parte: b.objetivas ? b.acertos / b.objetivas : null, revisao: P.emRevisao(f), lidoEm: f.lidoEm };
        }).concat(dele.semCartao.map(function (p) { return { prova: p, falta: true }; }));
        linhas.sort(function (x, y) {
            return String(y.prova.ano).localeCompare(String(x.prova.ano)) || String(y.prova.bimestre).localeCompare(String(x.prova.bimestre)) ||
                String(x.prova.componenteNome).localeCompare(String(y.prova.componenteNome));
        });
        var feita = function (x) { return !x.falta; };
        var r = P.resumoAluno(linhas.filter(feita));
        function cartao(x) {
            var topoCartao = '<div class="linha-topo"><span class="rotulo">' + rotuloProva(x.prova) + '</span>';
            if (x.falta) return '<section class="cartao prova-aluno">' + topoCartao + '<span class="chip neutro">sem cartão lido</span></div><h3>' + esc(x.prova.titulo) + '</h3></section>';
            return '<section class="cartao prova-aluno">' + topoCartao +
                (x.revisao ? '<span class="chip neutro">em revisão</span>' : '<span class="chip ' + classeAcerto(x.parte) + '">' + pct(x.parte) + '</span>') + '</div>' +
                '<h3>' + esc(x.prova.titulo) + '</h3><p><b>' + x.b.acertos + ' de ' + x.b.objetivas + '</b> acertos' +
                (x.lidoEm ? ' <span class="suave pequeno">· cartão lido em ' + new Date(x.lidoEm).toLocaleDateString('pt-BR') + '</span>' : '') + '</p>' +
                '<div class="mapa">' + x.b.itens.map(function (i) {
                    var marca = MARCA[i.marca] || 'marcou ' + i.marca;
                    var rotulo = 'Questão ' + i.numero + ': ' + marca + ', ' + (i.certo ? 'acertou' : 'errou, gabarito ' + i.gabarito);
                    return '<a class="tile ' + (i.certo ? 'nivel-4' : 'nivel-1') + '" href="' + link('item', { id: x.prova.id, n: i.numero, turma: a.turma }) + '" title="' + rotulo + '" aria-label="' + rotulo + '">' +
                        '<b>' + i.numero + '</b><span>' + (i.certo ? '✓ ' + i.marca : (i.marca.length === 1 ? i.marca : '—') + ' → ' + i.gabarito) + '</span></a>';
                }).join('') + '</div></section>';
        }
        var titulos = [];
        linhas.forEach(function (x) { if (titulos.indexOf(periodo(x.prova)) === -1) titulos.push(periodo(x.prova)); });
        var cartoes = titulos.map(function (t) {
            var doPeriodo = linhas.filter(function (x) { return periodo(x.prova) === t; });
            return '<div class="linha-topo periodo-aluno"><h2>' + (t || 'Sem bimestre') + '</h2><span class="suave">Acerto médio ' + pct(P.resumoAluno(doPeriodo.filter(feita)).media) + '</span></div>' + P.ordenarPor(doPeriodo.filter(feita), ordemAluno, function (x) {
                    return { nome: x.prova.componenteNome, lidoEm: x.lidoEm, nota: x.revisao ? null : x.parte };
                }).concat(doPeriodo.filter(function (x) { return x.falta; })).map(cartao).join('');
        }).join('');
        tela.innerHTML = '<a class="voltar" href="#/inicio">‹ Provas</a>' +
            '<header class="cab-prova"><span class="rotulo">Turma ' + esc(a.turma) + (a.lista == null ? '' : ' · nº ' + esc(a.lista)) + '</span><h1>' + esc(a.nome) + '</h1></header>' +
            '<div class="cartao resumo-aluno"><span>Provas <b>' + r.provas + '</b></span><span>Acerto médio <b>' + pct(r.media) + '</b></span>' +
            '<span>Maior <b>' + pct(r.maior) + '</b></span><span>Menor <b>' + pct(r.menor) + '</b></span>' + (r.revisao ? '<span>Em revisão <b>' + r.revisao + '</b></span>' : '') + '</div>' +
            '<p class="suave pequeno">Em cada quadrado: ✓ quando acertou; quando errou, o que marcou → o gabarito (— é em branco, duas marcas ou em revisão).' +
            (r.revisao ? ' Prova em revisão não entra na média.' : '') +
            (dele.semCartao.length ? ' “Sem cartão lido” é prova que a turma já tem corrigida e em que não há cartão deste aluno: pode ter faltado, ou a folha ainda não foi lida.' : '') + '</p>' +
            (r.provas > 1 ? '<label class="ordem ordem-aluno">Mostrar em <select id="ordem-aluno">' + ORDENS.map(function (o) {
                return '<option value="' + o[0] + '"' + (o[0] === ordemAluno ? ' selected' : '') + '>' + o[1] + '</option>';
            }).join('') + '</select></label>' : '') +
            cartoes + '<p class="nao-imprime"><button class="btn" type="button" id="imprimir">Imprimir</button></p>';
        var campoOrdem = document.getElementById('ordem-aluno');
        if (campoOrdem) campoOrdem.onchange = async function () {
            ordemAluno = campoOrdem.value;
            try { localStorage.setItem('malu-ponta-ordem', ordemAluno); } catch (e) { /* vale só nesta visita */ }
            await telas.aluno(q);
            document.getElementById('ordem-aluno').focus();
        };
        document.getElementById('imprimir').onclick = function () { window.print(); };
    };

    /* ---------------- barra de busca ---------------- */

    var caixa = document.getElementById('busca');
    var campo = document.getElementById('busca-campo');
    var achados = document.getElementById('busca-lista');
    var avisoBusca = document.getElementById('busca-aviso');
    var MAXIMO = 20;

    function fecharBusca() { achados.hidden = true; avisoBusca.textContent = ''; }
    function limparBusca() { campo.value = ''; achados.innerHTML = ''; fecharBusca(); }

    async function procurar() {
        var termo = campo.value;
        if (!termo.trim()) return fecharBusca();
        if (!st.alunos) avisoBusca.textContent = 'Buscando os alunos…';
        var lista;
        try {
            lista = await listaDeAlunos();
        } catch (e) {
            avisoBusca.textContent = e.message;
            return;
        }
        if (campo.value !== termo) return;
        var res = P.buscarAlunos(lista, termo);
        achados.innerHTML = res.slice(0, MAXIMO).map(function (a) {
            var n = a.leituras.length;
            return '<li><a href="' + link('aluno', { id: a.id }) + '"><strong>' + esc(a.nome) + '</strong><span class="suave">' + esc(a.turma) + (a.lista == null ? '' : ' · nº ' + esc(a.lista)) + ' · ' + n + (n === 1 ? ' prova' : ' provas') + '</span></a></li>';
        }).join('');
        achados.hidden = !res.length;
        avisoBusca.textContent = !res.length ? 'Nenhum aluno com esse nome nos cartões lidos.' :
            (res.length > MAXIMO ? 'Mostrando ' + MAXIMO + ' de ' + res.length + '. Digite mais letras.' : '');
    }

    campo.addEventListener('input', procurar);
    campo.addEventListener('focus', procurar);
    campo.addEventListener('keydown', function (ev) {
        if (ev.key === 'Escape') { limparBusca(); }
        if (ev.key === 'Enter') {
            var primeiro = !achados.hidden && achados.querySelector('a');
            if (primeiro) primeiro.click();
        }
    });
    achados.addEventListener('click', function (ev) {
        if (ev.target.closest('a')) { limparBusca(); campo.blur(); }
    });
    document.addEventListener('click', function (ev) {
        if (!caixa.contains(ev.target)) fecharBusca();
    });

    function imagemHtml(img, classe) {
        if (!img || !img.path) return '';
        var largura = Math.max(20, Math.min(100, Number(img.largura) || 100));
        return '<img class="' + classe + '" data-caminho="' + esc(img.path) + '" alt="Imagem da questão" style="width:' + largura + '%">';
    }

    telas.item = async function (q) {
        carregando('Abrindo a questão…');
        var d = await dadosDa(q.id);
        var todas = analise(q.id, '');
        var a = analise(q.id, q.turma);
        var n = Number(q.n);
        var i = a.itens.filter(function (x) { return x.numero === n; })[0];
        if (!i) return erro('Questão não encontrada nesta prova.');
        var geral = todas.itens.filter(function (x) { return x.numero === n; })[0];
        var nums = a.itens.map(function (x) { return x.numero; });
        var pos = nums.indexOf(n);
        var ant = pos > 0 ? nums[pos - 1] : null;
        var prox = pos < nums.length - 1 ? nums[pos + 1] : null;
        var c = i.geral;
        var acima = i.imagens.filter(function (im) { return im && im.posicao === 'acima'; }).map(function (im) { return imagemHtml(im, 'img-q'); }).join('');
        var abaixo = i.imagens.filter(function (im) { return im && im.posicao !== 'acima'; }).map(function (im) { return imagemHtml(im, 'img-q'); }).join('');
        var nAlt = i.alternativas.length || (i.objetiva ? 5 : 0);
        var alternativas = '';
        for (var k = 0; k < nAlt; k++) {
            var L = P.LETRAS[k];
            var qtd = c[L] || 0;
            var parte = c.alunos ? qtd / c.alunos : 0;
            var certa = L === i.gabarito;
            var distr = L === i.distrator;
            var quem = c.quem[L] || [];
            alternativas += '<li class="alt' + (certa ? ' certa' : '') + (distr ? ' distrator' : '') + '">' +
                '<div class="alt-cab"><span class="letra">' + L + '</span><div class="alt-texto">' + (i.alternativas[k] ? T.html(String(i.alternativas[k]).trim()) : '') +
                imagemHtml(i.altImagens[k], 'img-alt') + '</div></div>' +
                '<div class="alt-dados"><div class="barra"><i style="width:' + Math.round(parte * 100) + '%"></i></div>' +
                '<span class="alt-num"><b>' + pct(parte) + '</b> · ' + qtd + (qtd === 1 ? ' aluno' : ' alunos') + '</span></div>' +
                (certa ? '<span class="selo certo">Gabarito</span>' : '') + (distr ? '<span class="selo errado">Errada mais marcada</span>' : '') +
                (quem.length ? '<details class="quem"><summary>Quem marcou ' + L + '</summary><ul>' + quem.map(function (p) {
                    return '<li>' + esc(p.turma) + ' nº ' + esc(p.lista) + (p.nome ? ' · ' + esc(p.nome) : '') + '</li>';
                }).join('') + '</ul></details>' : '') + '</li>';
        }
        var outras = '';
        if (i.objetiva) {
            var sem = [['branco', 'em branco'], ['dupla', 'com duas marcas'], ['duvida', 'ainda em revisão']].filter(function (x) { return c[x[0]]; });
            if (sem.length) outras = '<p class="pequeno suave">Fora das alternativas: ' + sem.map(function (x) { return c[x[0]] + ' ' + x[1]; }).join(' · ') + '.</p>';
        }
        var comparacao = '';
        if (i.objetiva && todas.turmas.length > 1) {
            var letras = P.LETRAS.slice(0, nAlt);
            comparacao = '<section><h2>Comparação entre as turmas</h2><div class="tabela-rolagem"><table><thead><tr><th scope="col">Turma</th><th scope="col">Acerto</th>' +
                letras.map(function (L) { return '<th scope="col"' + (L === i.gabarito ? ' class="col-certa"' : '') + '>' + L + '</th>'; }).join('') + '<th scope="col">Alunos</th></tr></thead><tbody>' +
                todas.turmas.map(function (t) {
                    var ct = geral.porTurma[t];
                    var p = ct.alunos ? ct.acertos / ct.alunos : null;
                    return '<tr><th scope="row"><a href="' + link('item', { id: q.id, n: n, turma: t }) + '">' + esc(t) + '</a></th><td><span class="chip ' + classeAcerto(p) + '">' + pct(p) + '</span></td>' +
                        letras.map(function (L) { return '<td' + (L === i.gabarito ? ' class="col-certa"' : '') + '>' + (ct.alunos ? pct(ct[L] / ct.alunos) : '—') + '</td>'; }).join('') +
                        '<td>' + ct.alunos + '</td></tr>';
                }).join('') + '</tbody></table></div></section>';
        }
        var separa = '';
        if (i.separa) {
            separa = '<section class="cartao leve"><h2>Quem foi bem e quem foi mal na prova</h2>' +
                '<p>Entre os alunos com mais acertos na prova, <b>' + pct(i.separa.melhores) + '</b> acertaram esta questão. Entre os com menos acertos, <b>' + pct(i.separa.piores) + '</b>.</p>' +
                (i.alerta ? '<p class="alerta-item">Aqui quem vai bem na prova erra mais. Pode ser gabarito trocado, duas respostas possíveis ou enunciado ambíguo.</p>' :
                    (i.separa.indice < 0.2 ? '<p class="suave">A diferença é pequena: a questão quase não separa quem sabe de quem não sabe.</p>' :
                        '<p class="suave">A diferença é boa: a questão separa quem domina o conteúdo de quem ainda não domina.</p>')) + '</section>';
        }
        var classif = (d.classificacoes || {})[i.id];
        var blocoClassif = '';
        if (classif) {
            var md = classif.descritor && d.matriz[classif.descritor];
            var mb = classif.bncc && d.matriz[classif.bncc];
            var area = d.prova.componente;
            var opD = MATRIZ_DA_AREA[area] ? opcoesDe(d.matriz, function (m) { return m.matriz === MATRIZ_DA_AREA[area]; }) : [];
            var opB = opcoesDe(d.matriz, function (m) { return m.matriz === 'BNCC' && (BNCC_DA_AREA[area] || ['EM13']).some(function (pre) { return m.codigo.indexOf(pre) === 0; }); });
            var linhaCod = function (rot, m, id) {
                return '<div class="cod"><dt>' + rot + '</dt><dd>' + (m ? '<b>' + esc(m.codigo) + (m.codigo_novo ? ' · ' + esc(m.codigo_novo) : '') + '</b> ' + esc(m.texto) +
                    (m.topico ? '<br><span class="pequeno suave">' + esc(m.topico) + '</span>' : '') : (id ? esc(id) : '<span class="suave">Nenhum</span>')) + '</dd></div>';
            };
            var select = function (nome, rot, ops, atual) {
                return '<label>' + rot + '<select name="' + nome + '"><option value="">Nenhum</option>' + ops.map(function (m) {
                    return '<option value="' + esc(m.id) + '"' + (m.id === atual ? ' selected' : '') + '>' + esc(m.codigo + ' – ' + resumoTexto(m.texto, 90)) + '</option>';
                }).join('') + '</select></label>';
            };
            blocoClassif = '<section class="cartao leve classif" id="classif"><div class="linha-topo"><h2>Descritor e habilidade</h2><span class="chip' + (classif.situacao === 'sugerida' ? ' neutro' : '') + '">' + esc(SITUACAO[classif.situacao] || classif.situacao) + '</span></div>' +
                '<dl>' + (MATRIZ_DA_AREA[area] || md ? linhaCod('Descritor SPAECE', md, classif.descritor) : '') + linhaCod('Habilidade BNCC', mb, classif.bncc) + '</dl>' +
                (classif.justificativa ? '<p class="pequeno suave">Por quê: ' + esc(classif.justificativa) + '</p>' : '') +
                '<div class="acoes nao-imprime">' + (classif.situacao === 'sugerida' ? '<button class="btn primario" type="button" id="confirmar">Confirmar</button>' : '') +
                '<button class="btn" type="button" id="trocar">Trocar</button></div>' +
                '<form class="form nao-imprime" id="form-classif" hidden>' + (opD.length ? select('descritor', 'Descritor SPAECE', opD, classif.descritor) : '') +
                select('bncc', 'Habilidade BNCC', opB, classif.bncc) +
                '<p class="erro-form" id="erro-classif" role="alert"></p><div class="acoes"><button class="btn primario" type="submit">Salvar</button><button class="btn" type="button" id="cancelar">Cancelar</button></div></form>' +
                '<p class="erro-form" id="erro-confirmar" role="alert"></p></section>';
        }
        tela.innerHTML = '<a class="voltar" href="' + link('prova', { id: q.id, turma: q.turma }) + '">‹ Todas as questões</a>' +
            '<header class="cab-prova"><span class="rotulo">' + rotuloProva(d.prova) + (i.secao && i.secao !== d.prova.componenteNome ? ' · ' + esc(i.secao) : '') + '</span><h1>Questão ' + n + '</h1>' +
            '<p class="suave">' + subtituloProva(d.prova) + '</p></header>' +
            filtroTurmas('item', { id: q.id, n: n }, todas.turmas, q.turma) +
            (i.objetiva ? '<div class="numeros"><div><b>' + pct(i.proporcao) + '</b><span>acertaram' + (q.turma ? ' na ' + esc(q.turma) : '') + '</span></div>' +
                '<div><b>' + c.acertos + ' de ' + c.alunos + '</b><span>alunos</span></div><div><b>' + esc(i.dificuldade) + '</b><span>dificuldade</span></div></div>' :
                '<div class="aviso"><p>Questão ' + (i.tipo === 'discursiva' ? 'discursiva' : 'sem gabarito') + ': o cartão não lê esta questão.</p></div>') +
            '<article class="cartao questao">' + acima + '<div class="enunciado">' + textoHtml(i.enunciado) + '</div>' + abaixo +
            (i.fonte ? '<p class="fonte">' + esc(i.fonte) + '</p>' : '') +
            (nAlt ? '<ol class="alternativas">' + alternativas + '</ol>' : '') + outras + '</article>' +
            blocoClassif + separa + comparacao +
            '<nav class="passos nao-imprime" aria-label="Outras questões">' +
            (ant != null ? '<a class="btn" href="' + link('item', { id: q.id, n: ant, turma: q.turma }) + '">‹ Questão ' + ant + '</a>' : '<span></span>') +
            '<button class="btn" type="button" id="imprimir">Imprimir</button>' +
            (prox != null ? '<a class="btn" href="' + link('item', { id: q.id, n: prox, turma: q.turma }) + '">Questão ' + prox + ' ›</a>' : '<span></span>') + '</nav>';
        document.getElementById('imprimir').onclick = function () { window.print(); };
        if (classif) ligarClassificacao(q, d, i.id, classif);
        tela.querySelectorAll('img[data-caminho]').forEach(function (img) {
            D.imagem(img.getAttribute('data-caminho')).then(function (url) {
                if (url) img.src = url; else img.replaceWith(Object.assign(document.createElement('p'), { className: 'pequeno suave', textContent: '(imagem indisponível)' }));
            });
        });
    };

    function ligarClassificacao(q, d, questaoId, classif) {
        async function salvar(valores, erroId, botao) {
            botao.disabled = true;
            document.getElementById(erroId).textContent = '';
            try {
                d.classificacoes[questaoId] = await D.salvarClassificacao(questaoId, valores);
                await telas.item(q);
                var s = document.getElementById('classif');
                if (s) s.scrollIntoView({ block: 'center' });
            } catch (e) {
                document.getElementById(erroId).textContent = e.message;
                botao.disabled = false;
            }
        }
        var confirmar = document.getElementById('confirmar');
        if (confirmar) confirmar.onclick = function () {
            salvar({ descritor: classif.descritor, bncc: classif.bncc, situacao: 'confirmada' }, 'erro-confirmar', confirmar);
        };
        var form = document.getElementById('form-classif');
        document.getElementById('trocar').onclick = function () { form.hidden = false; form.querySelector('select').focus(); };
        document.getElementById('cancelar').onclick = function () { form.hidden = true; };
        form.onsubmit = function (ev) {
            ev.preventDefault();
            var desc = form.descritor ? form.descritor.value : classif.descritor;
            var bncc = form.bncc.value;
            var igual = (desc || null) === (classif.descritor || null) && (bncc || null) === (classif.bncc || null);
            salvar({ descritor: desc, bncc: bncc, situacao: igual ? 'confirmada' : 'trocada' }, 'erro-classif', form.querySelector('button[type=submit]'));
        };
    }

    /* ---------------- roteamento ---------------- */

    async function rotear() {
        var nome = (location.hash.replace(/^#\/?/, '').split('?')[0]) || 'inicio';
        var q = consulta();
        if (!demo && nome !== 'entrar') {
            if (!st.perfil) {
                var s = await D.sessao();
                st.perfil = s ? await D.perfil() : null;
            }
            if (!st.perfil) { location.hash = '#/entrar'; return; }
        }
        if (demo && !st.perfil) st.perfil = await D.perfil();
        mostrarConta();
        caixa.hidden = nome === 'entrar';
        var fn = telas[nome] || telas.inicio;
        try {
            await fn(q);
            window.scrollTo(0, 0);
            var h = tela.querySelector('h1');
            if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
        } catch (e) {
            erro(e.message || 'Algo deu errado ao abrir esta tela.');
        }
    }

    function mostrarConta() {
        var conta = document.getElementById('conta');
        if (!conta) return;
        if (!st.perfil) { conta.innerHTML = ''; return; }
        conta.innerHTML = '<span>' + esc(st.perfil.primeiro || st.perfil.nome || '') + '</span>' +
            (demo ? '' : ' <button type="button" class="link" id="sair">Sair</button>');
        var sair = document.getElementById('sair');
        if (sair) sair.onclick = async function () {
            await D.sair();
            st = { perfil: null, provas: null, alunos: null, dados: {}, analises: {} };
            limparBusca();
            location.hash = '#/entrar';
        };
    }

    if (demo) document.getElementById('faixa').hidden = false;
    if (!demo && !D.disponivel()) {
        tela.innerHTML = '<div class="aviso erro" role="alert"><p>Não consegui ligar com o banco de dados. Confira a internet e recarregue a página.</p></div>';
        return;
    }
    window.addEventListener('hashchange', rotear);
    rotear();
})();
