/* Malu Gabaritos — telas. O cartão lido é o gabarito do Montador. */
(function () {
    'use strict';

    var U = window.U;
    var esc = U.esc;
    var ic = U.ic;
    var telaEl = document.getElementById('tela');
    var navEl = document.getElementById('nav');
    var faixa = document.getElementById('faixa');
    var CHAVE = 'malu-gabaritos-estado';
    /* Quem toca em "Continuar na demonstração" fica nela até fechar a aba. */
    var QUER_DEMO = 'malu-gabaritos-quer-demo';

    var st = carregar();

    function carregar() {
        var base = {
            modo: 'demo',
            perfil: null,
            provaSel: 'demo-cn',
            ajustes: { limiar: 0.55, fonteMaior: false, contraste: false },
            provas: [],
            leituras: [],
            envios: []
        };
        try {
            var g = JSON.parse(localStorage.getItem(CHAVE) || 'null');
            if (g && g.ajustes) base.ajustes = Object.assign(base.ajustes, g.ajustes);
        } catch (e) { /* estado novo */ }
        return base;
    }

    function persistir() {
        localStorage.setItem(CHAVE, JSON.stringify({
            ajustes: st.ajustes,
            modo: st.modo
        }));
        document.documentElement.classList.toggle('fonte-maior', !!st.ajustes.fonteMaior);
        document.documentElement.classList.toggle('alto-contraste', !!st.ajustes.contraste);
    }

    function semearDemo() {
        var d = MaluDemo.montar();
        st.modo = 'demo';
        st.perfil = d.professor;
        st.provas = d.provas;
        st.leituras = d.leituras;
        st.envios = d.envios || [];
        if (!st.provas.some(function (p) { return p.id === st.provaSel; })) st.provaSel = d.provas[0].id;
    }

    function provaAtual() {
        return st.provas.filter(function (p) { return p.id === st.provaSel; })[0] || st.provas[0];
    }

    function comCodigo(p) { return !!(p && p.codigoVerificacao); }

    function podeCorrigir(p) {
        if (st.modo === 'demo') return true;
        var eu = st.perfil;
        if (!eu || !p) return false;
        if (eu.papel === 'gestao') return true;
        if (eu.papel === 'pca' && eu.area === p.componente) return true;
        if (eu.papel === 'professor') {
            if ((p.codigos || []).some(function (c) { return c.professorId && c.professorId === eu.id; })) return true;
            if ((p.secoes || []).some(function (s) { return s.responsavel === eu.id; })) return true;
        }
        return false;
    }

    function podeEnviarPresente(p) {
        return !!(globalThis.MaluPresente && MaluPresente.podeEnviar(st.perfil, p));
    }

    function enviosDa(provaId) {
        return (st.envios || []).filter(function (e) { return e.provaId === provaId; });
    }

    function consultaDe(nome) {
        var q = {};
        String(st.consulta || '').split('&').forEach(function (par) {
            if (!par) return;
            var p = par.split('=');
            q[decodeURIComponent(p[0])] = decodeURIComponent(p[1] || '');
        });
        return q[nome] || '';
    }

    function leiturasDa(provaId) {
        return st.leituras.filter(function (l) { return l.provaId === provaId; });
    }

    function hoje() { return new Date().toISOString().slice(0, 10); }

    function notaDe(l, p) {
        return MaluAnalise.notaLeitura(l, p);
    }

    function alunoDe(p, l) {
        return (p.alunos || []).filter(function (a) { return a.id === l.alunoId || (a.copiaId === l.copiaId && a.turma === l.turma); })[0];
    }

    function nomeVisivel(p, l) {
        if (!p || !l || !globalThis.MaluListas) return l && l.nome;
        var achado = (p.alunos || []).filter(function (a) {
            return MaluListas.turmaCurta(a.turma) === MaluListas.turmaCurta(l.turma) && Number(a.lista) === Number(l.lista);
        })[0];
        return (achado && achado.nome) || l.nome;
    }

    function turmasDe(p) {
        var mapa = {};
        (p.alunos || []).forEach(function (a) {
            var id = a.turma + '|' + a.sala;
            if (!mapa[id]) mapa[id] = { id: id, nome: a.turma, sala: a.sala, total: 0, lidas: 0 };
            mapa[id].total++;
        });
        leiturasDa(p.id).forEach(function (l) {
            var id = l.turma + '|' + l.sala;
            if (mapa[id]) mapa[id].lidas++;
        });
        return Object.keys(mapa).map(function (k) { return mapa[k]; });
    }

    function podeRevisar(p) {
        /* no banco, o professor da área também corrige */
        return podeCorrigir(p) || !!(st.perfil && st.perfil.area && st.perfil.area === p.componente);
    }

    /* A fila junta todas as provas que a pessoa corrige, com a atual primeiro:
       o andamento soma todas, e o selo do menu tem de bater com ele. */
    function filaRevisao() {
        var atual = provaAtual();
        return st.provas.filter(podeRevisar).sort(function (a, b) { return (b === atual) - (a === atual); })
            .reduce(function (v, p) { return v.concat(pendentes(p).map(function (l) { return { p: p, l: l }; })); }, []);
    }

    /* Grava no banco e avisa quando não consegue: antes a falha era ignorada. */
    async function gravar(l) {
        if (st.modo === 'demo') return true;
        var r;
        try { r = await MaluNuvem.salvarLeitura(l); } catch (e) { r = { ok: false, motivo: e.message }; }
        if (r.ok) return true;
        U.toast(/row-level security/i.test(r.motivo || '')
            ? 'Não gravei: sua conta não tem permissão para corrigir esta turma.'
            : 'Não consegui gravar a leitura no servidor. Confira a internet e tente de novo.', 7000);
        return false;
    }

    function pendentes(p) {
        return leiturasDa(p.id).filter(function (l) {
            return l.revisar || (l.alertas && l.alertas.length) || l.statusCodigo === 'ambiguo' ||
                Object.keys(l.respostas || {}).some(function (q) {
                    var r = l.respostas[q];
                    return r && (r.status === 'ambigua' || r.status === 'dupla');
                });
        });
    }

    /* ---------- navegação ---------- */

    function rotear() {
        var hash = (location.hash || '#/inicio').replace(/^#\/?/, '');
        var consulta = '';
        if (hash.indexOf('?') !== -1) {
            consulta = hash.slice(hash.indexOf('?') + 1);
            hash = hash.slice(0, hash.indexOf('?'));
        }
        var partes = hash.split('/').filter(Boolean);
        var nome = partes[0] || 'inicio';
        st.consulta = consulta;
        var fn = telas[nome] || telas.inicio;
        var tela = fn(partes);
        alunosBusca = null;
        limparBusca();
        caixaBusca.hidden = nome === 'entrar' || nome === 'escanear';
        telaEl.innerHTML = tela.html;
        if (tela.montar) tela.montar(telaEl);
        desenharNav(nome);
        var naDemo = st.modo === 'demo' && nome !== 'entrar';
        faixa.hidden = !naDemo;
        faixa.textContent = naDemo ? 'Demonstração · dados fictícios · nada foi gravado no servidor' : '';
        persistir();
    }

    function desenharNav(nome) {
        var rev = filaRevisao().length;
        var itens = [
            ['inicio', 'casa', 'Início'],
            ['escanear', 'camera', 'Escanear'],
            ['revisar', 'revisar', 'Revisar'],
            ['resultados', 'grafico', 'Resultados'],
            ['ajustes', 'ajustes', 'Ajustes']
        ];
        navEl.innerHTML = itens.map(function (it) {
            var atual = (nome === it[0] || (it[0] === 'resultados' && (nome === 'aluno' || nome === 'estudante' || nome === 'itens' || nome === 'exportar' || nome === 'turmas' || nome === 'series' || nome === 'acompanhar'))) ? ' aria-current="page"' : '';
            var badge = it[0] === 'revisar' && rev ? '<span class="badge">' + rev + '</span>' : '';
            return '<a href="#/' + it[0] + '"' + atual + '>' + ic(it[1], 22) + badge + it[2] + '</a>';
        }).join('');
    }

    function topo(titulo, sub, voltar) {
        return (voltar ? '<a class="voltar" href="' + voltar + '">' + ic('voltar', 20) + ' Voltar</a>' : '') +
            '<div class="cabeca-tela"><h1>' + titulo + '</h1>' + (sub ? '<p class="suave">' + sub + '</p>' : '') + '</div>';
    }

    function barra(a, b) {
        return '<div class="barra" role="progressbar" aria-valuemin="0" aria-valuemax="' + b + '" aria-valuenow="' + a + '"><i style="width:' + (b ? Math.round(a / b * 100) : 0) + '%"></i></div>';
    }

    function seloCodigo(p) {
        return comCodigo(p) ? '<span class="chip laranja">Com código</span>' : '<span class="chip neutro">Sem código</span>';
    }

    function fmtNota(n) { return n == null || n.nota == null ? '—' : U.fmt(n.nota); }

    /* A faixa da régua de 30. Prova com outro total mostra a equivalência. */
    function faixaTexto(n, curto) {
        if (!n.faixa) return n.acertos ? '' : (curto ? '' : ' (nenhum acerto: a régua começa em 1)');
        var f = n.faixa[0] + ' a ' + n.faixa[1];
        if (n.total !== 30) return ' (equivale a ' + n.equivalente + ' de 30: faixa ' + f + ')';
        return ' (' + f + ')';
    }

    /* "23/30 acertos · nota 9 pela régua (22 a 25)". O código não muda a nota. */
    function textoNota(n) {
        if (!n) return '';
        var t = (n.acertos || 0) + '/' + (n.total || 0) + ' acertos';
        if (n.base == null) return t;
        t += ' · nota ' + U.fmt(n.base) + ' pela régua' + faixaTexto(n, true);
        return t;
    }

    /* ---------- início ---------- */

    var telas = {};

    telas.inicio = function () {
        var nome = (st.perfil && (st.perfil.primeiro || st.perfil.nome)) || 'professor';
        var cards = st.provas.map(function (p) {
            var lidas = leiturasDa(p.id).length;
            var total = (p.alunos || []).length || lidas;
            return '<a class="cartao clicavel prova-card" href="#/prova" data-prova="' + esc(p.id) + '">' +
                '<div class="linha entre"><h3>' + esc(p.titulo) + '</h3><span class="chip">Travada</span></div>' +
                '<div class="linha" style="margin-top:6px">' + seloCodigo(p) +
                '<span class="chip neutro">' + esc(p.serie) + 'ª série</span><span class="chip neutro">' + esc(p.componenteNome || p.componente) + '</span></div>' +
                barra(lidas, total) + '<p class="suave" style="margin:6px 0 0">' + lidas + ' de ' + total + ' cartões lidos</p></a>';
        }).join('');
        var p = provaAtual();
        return {
            html: '<div class="pilha"><div class="ola"><h1>Olá, ' + esc(nome) + '</h1><p class="suave">Estas provas vieram do Montador. Escolha uma para corrigir os cartões.</p></div>' +
                (st.modo === 'demo' ? '<div class="aviso">' + ic('alerta') + '<span>Isto é uma demonstração com estudantes fictícios. Para usar uma prova de verdade, entre com a mesma conta do Montador.</span></div>' : '') +
                '<a class="btn primario grande" href="#/prova" data-prova="' + esc(p ? p.id : '') + '">' + ic('camera') + ' Corrigir cartões</a>' +
                '<h2>Suas provas</h2><div class="grade c2">' + (cards || '<p class="suave">Nenhuma prova travada para você.</p>') + '</div>' +
                '<h2>Atalhos</h2><div class="atalhos">' +
                '<a class="btn" href="#/acompanhar">' + ic('grafico', 20) + ' Acompanhar correções</a>' +
                '<a class="btn" href="#/enviar">' + ic('enviar', 20) + ' Enviar fotos</a>' +
                '<a class="btn" href="#/exportar">' + ic('baixar', 20) + ' Exportar CSV</a>' +
                (p && podeEnviarPresente(p) ? '<a class="btn" href="#/presente">' + ic('enviar', 20) + ' Notas no Malu Presente</a>' : '') +
                (st.modo === 'demo' ? '<a class="btn" href="#/entrar">' + ic('pessoa', 20) + ' Entrar</a>' : '<button class="btn" id="sair" type="button">' + ic('semrede', 20) + ' Sair</button>') +
                '</div></div>',
            montar: function (el) {
                el.querySelectorAll('[data-prova]').forEach(function (a) {
                    a.addEventListener('click', function () { st.provaSel = a.getAttribute('data-prova'); });
                });
                var sair = el.querySelector('#sair');
                if (sair) sair.onclick = async function () { await MaluNuvem.sair(); semearDemo(); location.hash = '#/entrar'; };
            }
        };
    };

    telas.entrar = function () {
        return {
            html: '<div class="pilha">' + topo('Entrar', 'Use o mesmo e-mail e a mesma senha do Montador.', '#/inicio') +
                '<form class="cartao pilha" id="form-entrar"><label class="rotulo" for="email">E-mail</label><input class="campo" id="email" type="email" autocomplete="username" required>' +
                '<label class="rotulo" for="senha">Senha</label><input class="campo" id="senha" type="password" autocomplete="current-password" required>' +
                '<p class="aviso erro" id="erro-entrar" hidden></p>' +
                '<button class="btn primario grande" type="submit">Entrar</button></form>' +
                '<button class="btn bloco" type="button" id="ficar-demo">Continuar na demonstração</button></div>',
            montar: function (el) {
                el.querySelector('#ficar-demo').onclick = function () {
                    try { sessionStorage.setItem(QUER_DEMO, '1'); } catch (e) { /* sem sessionStorage */ }
                    semearDemo(); location.hash = '#/inicio';
                };
                el.querySelector('#form-entrar').onsubmit = async function (e) {
                    e.preventDefault();
                    var erro = el.querySelector('#erro-entrar');
                    erro.hidden = true;
                    try {
                        await MaluNuvem.entrar(el.querySelector('#email').value, el.querySelector('#senha').value);
                        await carregarConta();
                        location.hash = '#/inicio';
                    } catch (falha) {
                        erro.hidden = false;
                        erro.textContent = falha.message || 'Não entrou. Confira o e-mail e a senha.';
                    }
                };
            }
        };
    };

    telas.prova = function () {
        var p = provaAtual();
        if (!p) return { html: topo('Nenhuma prova', '', '#/inicio') + '<p>Não há prova travada.</p>' };
        var turmas = turmasDe(p).map(function (t) {
            return '<a class="cartao clicavel turma-linha" href="#/resultados?turma=' + encodeURIComponent(t.id) + '"><div class="linha entre"><h3>' + esc(t.nome) + ' · sala ' + esc(t.sala) + '</h3><span class="chip">' + t.lidas + ' de ' + t.total + '</span></div>' + barra(t.lidas, t.total) + '</a>';
        }).join('');
        var chave = Object.keys(p.gabarito).map(function (q) {
            return '<span><b>' + q + '</b><strong>' + esc(p.gabarito[q]) + '</strong></span>';
        }).join('');
        var corrige = podeCorrigir(p);
        return {
            html: '<div class="pilha">' + topo(esc(p.titulo), esc(p.serie) + 'ª série · ' + esc(p.componenteNome) + ' · <span class="chip">Travada</span> ' + seloCodigo(p), '#/inicio') +
                (!corrige ? '<div class="aviso">' + ic('alerta') + '<span>Você vê o resultado desta prova. Quem corrige é o professor da turma, o PCA da área e a gestão.</span></div>' : '') +
                (!comCodigo(p) ? '<div class="aviso">' + ic('alerta') + '<span>Esta prova não tem código de verificação. A nota é só das questões.</span></div>' : '') +
                '<div class="grade c2">' + turmas + '</div>' +
                (corrige ? '<div class="acoes3"><a class="btn primario grande" href="#/escanear">' + ic('camera') + ' Escanear com a câmera</a>' +
                    '<a class="btn grande" href="#/enviar">' + ic('enviar') + ' Enviar fotos</a>' +
                    '<a class="btn grande" href="#/resultados">' + ic('grafico') + ' Ver resultados</a></div>' :
                    '<a class="btn primario grande" href="#/resultados">' + ic('grafico') + ' Ver resultados</a>') +
                (podeEnviarPresente(p) ? '<a class="btn laranja grande" href="#/presente">' + ic('enviar') + ' Enviar notas para o Malu Presente</a>' : '') +
                (globalThis.MaluListas && MaluListas.podePedir(st.perfil) ? '<a class="btn grande" href="#/lista">' + ic('pessoa') + ' Puxar lista do Malu Presente</a>' : '') +
                '<section class="cartao"><div class="linha entre"><h2>Chave do Montador</h2></div>' +
                '<p class="suave">A chave vem direto do Montador. Se uma resposta estiver errada, o PCA destrava a prova no Montador, corrige a questão e trava de novo; ao reabrir o Gabaritos, as notas já saem com a chave nova.</p><div class="chave">' + chave + '</div></section></div>'
        };
    };

    /* ---------- escanear e enviar ---------- */

    var cameraParada = true;

    telas.escanear = function () {
        var p = provaAtual();
        if (!p || !podeCorrigir(p)) return { html: topo('Escanear', '', '#/prova') + '<div class="aviso">' + ic('alerta') + '<span>Só o professor da turma, o PCA da área e a gestão corrigem.</span></div>' };
        return {
            html: '<div class="pilha">' + topo('Escanear', esc(p.titulo), '#/prova') +
                avisoFoto() +
                '<ol class="passos-cam" id="passos-cam"><li class="agora" data-passo="1"><b>1</b> QR da prova</li><li data-passo="2"><b>2</b> Gabarito</li></ol>' +
                '<div class="camera" id="camera"><video id="video" playsinline autoplay muted></video><div class="moldura"><i class="canto tl"></i><i class="canto tr"></i><i class="canto bl"></i><i class="canto br"></i></div><div class="dica"><span id="dica-cam">1º passo: aponte a câmera para o QR da prova.</span></div><div class="flash" id="flash"></div></div>' +
                '<p class="suave" id="qr-lido">Em cada folha: 1º o QR da prova, 2º o gabarito.</p>' +
                '<label class="suave">Sem leitura do QR? Cole o texto dele aqui <input class="campo" id="colar-qr" placeholder="MLSPROVA1|… ou o código antigo, com o nome na linha de baixo" autocomplete="off"></label>' +
                painelAvulsa(p) +
                '<div class="camera-barra"><button class="btn" type="button" id="parar">' + ic('pausa', 20) + ' Parar</button><a class="btn" href="#/enviar">' + ic('enviar', 20) + ' Enviar fotos</a></div>' +
                '<p class="suave" id="cam-erro" hidden></p><ul class="fila-lidos" id="fila-cam"></ul></div>',
            montar: function (el) {
                var campo = el.querySelector('#colar-qr');
                var saida = el.querySelector('#qr-lido');
                campo.addEventListener('input', function () { if (campo.value.trim()) mostrarQrLido(saida, campo.value); });
                iniciarCamera(el, p);
            },
            desmontar: pararCamera
        };
    };

    /* Prova avulsa: folha sem QR. Quem corrige escolhe o aluno e a câmera
       segue para o gabarito, como se o QR tivesse sido lido. */
    function turmasDaProva(p) {
        var vistas = {};
        var nomes = [];
        (p.alunos || []).concat(leiturasDa(p.id)).forEach(function (a) {
            var c = MaluQrProva.turmaCurta(a.turma);
            if (!a.turma || vistas[c] || !/^[123][A-F]$/.test(c)) return;
            vistas[c] = true;
            nomes.push(a.turma);
        });
        return nomes.sort(function (a, b) { return MaluQrProva.turmaCurta(a).localeCompare(MaluQrProva.turmaCurta(b)); });
    }
    function painelAvulsa(p) {
        var turmas = turmasDaProva(p);
        var opcoes = turmas.length ? turmas : ['1º A', '1º B', '1º C', '1º D', '1º E', '1º F', '2º A', '2º B', '2º C', '2º D', '2º E', '2º F', '3º A', '3º B', '3º C', '3º D', '3º E', '3º F'];
        return '<details class="cartao avulsa" id="avulsa"><summary><strong>Prova avulsa, sem QR</strong></summary>' +
            '<p class="suave">Para a folha que não tem o QR da prova. Escolha quem é o aluno, confira e depois aponte a câmera para o gabarito. ' +
            'A leitura fica marcada como avulsa, com o seu nome e a foto do cartão.</p>' +
            '<label class="rotulo" for="avulsa-turma">Turma</label><select class="campo" id="avulsa-turma"><option value="">Escolha…</option>' +
            opcoes.map(function (t) { return '<option>' + esc(t) + '</option>'; }).join('') + '</select>' +
            '<label class="rotulo" for="avulsa-lista">Nº da lista</label><input class="campo" id="avulsa-lista" inputmode="numeric" maxlength="2" autocomplete="off">' +
            '<label class="rotulo" for="avulsa-nome">Nome do aluno</label><input class="campo" id="avulsa-nome" autocomplete="off" spellcheck="false">' +
            '<p class="suave" id="avulsa-msg"></p>' +
            '<div class="linha"><button class="btn primario" type="button" id="avulsa-usar">Usar nesta folha</button>' +
            '<button class="btn" type="button" id="avulsa-cancelar" hidden>Cancelar</button></div></details>';
    }
    /* O nome que a lista desta prova dá para turma e número (só se for nome de verdade). */
    function nomeNaLista(p, turma, lista) {
        var a = (p.alunos || []).filter(function (x) {
            return MaluQrProva.turmaCurta(x.turma) === MaluQrProva.turmaCurta(turma) && Number(x.lista) === Number(lista);
        })[0];
        if (!a) return null;
        return { existe: true, nome: /^Lista \d+$/.test(a.nome || '') ? '' : a.nome };
    }

    /* Bipes do leitor. O navegador só toca som depois de um toque na tela, então o
       som é preparado no primeiro toque. Sem suporte a áudio, segue sem som. */
    var Som = (function () {
        var ctx = null, saida = null;
        function contexto() {
            try {
                if (!ctx) {
                    var A = window.AudioContext || window.webkitAudioContext;
                    if (!A) return null;
                    ctx = new A();
                    /* o compressor deixa o bipe no volume máximo sem estourar */
                    saida = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;
                    if (saida) {
                        saida.threshold.value = -24; saida.knee.value = 6; saida.ratio.value = 12;
                        saida.attack.value = 0.002; saida.release.value = 0.1;
                        var ganho = ctx.createGain();
                        ganho.gain.value = 2.2;
                        saida.connect(ganho); ganho.connect(ctx.destination);
                    }
                }
                if (ctx.state === 'suspended') ctx.resume();
            } catch (e) { return null; }
            return ctx;
        }
        /* duas ondas juntas (quadrada e senoidal) soam mais alto que uma só,
           e a faixa de 1,8 a 3 kHz é a que o ouvido percebe melhor */
        function tom(freq, inicio, dur, tipo) {
            var c = contexto();
            if (!c) return;
            try {
                var t = c.currentTime + inicio, g = c.createGain();
                g.gain.setValueAtTime(0.0001, t);
                g.gain.exponentialRampToValueAtTime(0.9, t + 0.008);
                g.gain.setValueAtTime(0.9, t + dur * 0.7);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
                g.connect(saida || c.destination);
                [tipo || 'square', 'sine'].forEach(function (forma) {
                    var o = c.createOscillator();
                    o.type = forma;
                    o.frequency.value = freq;
                    o.connect(g);
                    o.start(t); o.stop(t + dur + 0.02);
                });
            } catch (e) { /* sem som */ }
        }
        function vibrar(padrao) { try { if (navigator.vibrate) navigator.vibrate(padrao); } catch (e) { /* sem vibração */ } }
        if (typeof document !== 'undefined') document.addEventListener('pointerdown', contexto, { passive: true });
        return {
            preparar: contexto,
            qr: function () { vibrar(200); tom(2093, 0, 0.18); },
            gabarito: function () { vibrar([200, 90, 300]); tom(1760, 0, 0.14); tom(2637, 0.17, 0.26); },
            duvida: function () { vibrar([200, 90, 200, 90, 200]); tom(1760, 0, 0.14); tom(1760, 0.2, 0.14); tom(1760, 0.4, 0.14); },
            recusa: function () { vibrar([500, 120, 500]); tom(392, 0, 0.3, 'sawtooth'); tom(262, 0.36, 0.42, 'sawtooth'); },
            expirou: function () { vibrar([300, 100, 300]); tom(659, 0, 0.2); tom(494, 0.26, 0.3); }
        };
    })();

    /* Tela cheia colorida, como na leitura do Malu Presente: verde quando leu,
       laranja quando leu com dúvida, vermelha quando recusou a foto. Some sozinha
       e some ao tocar; a câmera continua ligada por baixo. */
    function telaCheia(cor, icone, titulo, detalhe, proximo, ms) {
        var t = document.getElementById('tela-cam');
        if (!t) {
            t = document.createElement('div');
            t.id = 'tela-cam';
            t.setAttribute('role', 'status');
            t.setAttribute('aria-live', 'assertive');
            t.addEventListener('click', function () { t.hidden = true; });
            document.body.appendChild(t);
        }
        t.className = 'tela-cam cor-' + cor;
        t.innerHTML = '<div class="tela-cam-corpo"><div class="tela-cam-icone">' + icone + '</div>' +
            '<div class="tela-cam-titulo">' + esc(titulo) + '</div>' +
            (detalhe ? '<div class="tela-cam-detalhe">' + esc(detalhe) + '</div>' : '') + '</div>' +
            (proximo ? '<div class="tela-cam-proximo">' + esc(proximo) + '</div>' : '');
        t.hidden = false;
        clearTimeout(telaCheia.t);
        telaCheia.t = setTimeout(function () { t.hidden = true; }, ms || 1800);
    }
    function fecharTelaCheia() {
        var t = document.getElementById('tela-cam');
        if (t) t.hidden = true;
        clearTimeout(telaCheia.t);
    }

    /* Marca na barra de cima em qual passo a folha está: 1 (QR) ou 2 (gabarito). */
    function marcarPasso(el, n) {
        el.querySelectorAll('#passos-cam li').forEach(function (li) {
            var k = parseInt(li.getAttribute('data-passo'), 10);
            li.classList.toggle('agora', k === n);
            li.classList.toggle('feito', k < n);
        });
    }

    /* As dicas do fluxo, ditas com o passo em que a pessoa está. */
    var DICA_CLARA = {
        'Mostre o QR da folha primeiro.': '1º passo: aponte a câmera para o QR da prova.',
        'Folha lida. Mostre o QR da próxima.': 'Folha lida. Próxima folha: comece pelo QR da prova.',
        'Enquadre o cartão inteiro, com as marcas pretas visíveis.': '2º passo: enquadre o gabarito inteiro, com as marcas pretas.',
        'Chegue mais perto: a foto está tremida.': '2º passo: segure firme, a foto está tremida.',
        'Segure firme…': '2º passo: segure firme…',
        'Lendo…': '2º passo: lendo…'
    };
    var AVISO_EXPIROU = 'O QR saiu do quadro. Mostre o QR da folha de novo.';

    /* ---------- conferir a leitura antes de gravar ----------
       O leitor mostra o que leu de dois jeitos: círculos desenhados sobre a foto,
       no lugar exato de cada bolha (assim se vê se o leitor "encaixou" no
       cartão), e um cartão virtual com as respostas. Verde é a bolha lida como
       marcada; laranja é dúvida ou marca dupla. Só grava ao tocar em Confirmar. */
    var COR_BOLHA = { marcada: '#18c964', dupla: '#ff8a00', ambigua: '#ff8a00' };

    function fotoConferida(origem, lido) {
        /* recorta a foto em volta das bolhas, para elas aparecerem grandes */
        var bs = lido.bolhas || [];
        var x0 = 0, y0 = 0, x1 = origem.width, y1 = origem.height;
        if (bs.length) {
            var rmax = Math.max.apply(null, bs.map(function (b) { return b.r || 0; }));
            var xs = bs.map(function (b) { return b.x; }), ys = bs.map(function (b) { return b.y; });
            var mx = (Math.max.apply(null, xs) - Math.min.apply(null, xs)) * 0.12 + rmax * 4;
            var my = (Math.max.apply(null, ys) - Math.min.apply(null, ys)) * 0.08 + rmax * 4;
            x0 = Math.max(0, Math.floor(Math.min.apply(null, xs) - mx));
            y0 = Math.max(0, Math.floor(Math.min.apply(null, ys) - my));
            x1 = Math.min(origem.width, Math.ceil(Math.max.apply(null, xs) + mx));
            y1 = Math.min(origem.height, Math.ceil(Math.max.apply(null, ys) + my));
        }
        var c = document.createElement('canvas');
        c.width = Math.max(1, x1 - x0);
        c.height = Math.max(1, y1 - y0);
        var g = c.getContext('2d');
        g.drawImage(origem, x0, y0, c.width, c.height, 0, 0, c.width, c.height);
        g.translate(-x0, -y0);
        var esp = Math.max(1.5, (rmax || 6) / 4);
        bs.forEach(function (b) {
            var cor = COR_BOLHA[b.estado];
            g.beginPath();
            g.arc(b.x, b.y, Math.max(3, b.r * 1.15), 0, Math.PI * 2);
            if (cor) {
                g.fillStyle = cor === COR_BOLHA.marcada ? 'rgba(24,201,100,.45)' : 'rgba(255,138,0,.5)';
                g.fill();
                g.lineWidth = esp * 1.6;
                g.strokeStyle = cor;
            } else {
                g.lineWidth = Math.max(1, esp * 0.7);
                g.strokeStyle = 'rgba(40,120,255,.85)';
            }
            g.stroke();
        });
        return c;
    }

    function cartaoVirtual(p, lido) {
        var letras = 'ABCDEFGH'.slice(0, p.alternativas || 5).split('');
        var qs = Object.keys(p.gabarito).sort(function (a, b) { return a - b; });
        var linhas = qs.map(function (q) {
            var r = (lido.respostas || {})[q] || { status: 'branca', valor: '' };
            var duvida = r.status === 'dupla' || r.status === 'ambigua';
            var marcadas = String(r.valor || '').replace(/[^A-H]/g, '');
            var nota = r.status === 'dupla' ? 'dupla' : r.status === 'ambigua' ? 'dúvida' : r.status === 'branca' ? 'em branco' : '';
            return '<div class="cv-linha' + (duvida ? ' cv-duvida' : '') + '"><span class="cv-q">' + esc(q) + '</span>' +
                letras.map(function (l) {
                    var on = marcadas.indexOf(l) >= 0;
                    return '<span class="cv-b' + (on ? (duvida ? ' cv-laranja' : ' cv-cheia') : '') + '">' + l + '</span>';
                }).join('') + '<span class="cv-nota">' + esc(nota) + '</span></div>';
        }).join('');
        var cod = '';
        if (lido.codigo) cod = '<p class="cv-codigo">Código de verificação lido: <b>' + esc(lido.codigo.texto) + '</b></p>';
        return '<div class="cartao-virtual">' + linhas + '</div>' + cod;
    }

    /* Tela de conferência. confirmar() grava; refazer() volta ao 2º passo. */
    function telaConferir(o) {
        fecharTelaCheia();
        var t = document.getElementById('conferir-cam');
        if (!t) {
            t = document.createElement('div');
            t.id = 'conferir-cam';
            t.setAttribute('role', 'dialog');
            t.setAttribute('aria-modal', 'true');
            document.body.appendChild(t);
        }
        t.className = 'conferir-cam' + (o.duvidas ? ' com-duvida' : '');
        t.innerHTML = '<div class="conferir-topo"><b>' + (o.duvidas ? '! Confira: ' + o.duvidas + (o.duvidas > 1 ? ' questões com dúvida' : ' questão com dúvida') : '✔ Confira a leitura') + '</b>' +
            '<span>' + esc(o.quem) + '</span></div>' +
            '<div class="conferir-corpo"><div class="conferir-foto"></div>' +
            '<div><p class="conferir-ajuda">Compare com o papel. <span class="cv-b cv-cheia">A</span> lida como marcada · <span class="cv-b cv-laranja">A</span> dúvida ou dupla.</p>' + o.cartao + '</div></div>' +
            '<div class="conferir-acoes"><button type="button" class="btn" id="conferir-refazer">↺ Ler de novo</button>' +
            '<button type="button" class="btn primario" id="conferir-ok">✔ Confirmar e gravar</button></div>';
        t.querySelector('.conferir-foto').appendChild(o.foto);
        t.hidden = false;
        var feito = false;
        function fim(acao) {
            if (feito) return;
            feito = true;
            t.hidden = true;
            t.innerHTML = '';
            acao();
        }
        t.querySelector('#conferir-ok').addEventListener('click', function () { fim(o.confirmar); });
        t.querySelector('#conferir-refazer').addEventListener('click', function () { fim(o.refazer); });
        fecharConferir.atual = function () { fim(function () {}); };
    }
    function telaJaLida(o) {
        fecharTelaCheia();
        var t = document.getElementById('conferir-cam');
        if (!t) {
            t = document.createElement('div');
            t.id = 'conferir-cam';
            t.setAttribute('role', 'dialog');
            t.setAttribute('aria-modal', 'true');
            document.body.appendChild(t);
        }
        t.className = 'conferir-cam ja-lida';
        t.innerHTML = '<div class="ja-lida-corpo"><div class="tela-cam-icone">!</div>' +
            '<div class="tela-cam-titulo">Prova já lida e registrada</div>' +
            '<div class="tela-cam-detalhe">' + esc(o.quem) + '</div>' +
            '<div class="tela-cam-detalhe">' + esc(o.detalhe) + '</div>' +
            '<p class="ja-lida-nota">Nada foi gravado de novo.</p></div>' +
            '<div class="conferir-acoes"><button type="button" class="btn" id="ja-lida-trocar">Substituir leitura</button>' +
            '<button type="button" class="btn primario" id="ja-lida-ok">Próxima folha</button></div>';
        t.hidden = false;
        var feito = false;
        function fim(acao) {
            if (feito) return;
            feito = true;
            t.hidden = true;
            t.innerHTML = '';
            acao();
        }
        t.querySelector('#ja-lida-ok').addEventListener('click', function () { fim(o.proxima); });
        t.querySelector('#ja-lida-trocar').addEventListener('click', function () { fim(o.substituirLeitura); });
        fecharConferir.atual = function () { fim(function () {}); };
    }
    function fecharConferir() { if (fecharConferir.atual) fecharConferir.atual(); fecharConferir.atual = null; }

    function avisoFoto() {
        return '<div class="aviso">' + ic('alerta') + '<span>A foto do cartão fica guardada por 3 dias e depois é apagada. Depois disso, para ler de novo, é preciso fotografar o cartão outra vez. As respostas e a nota continuam guardadas.</span></div>';
    }

    var MOTIVO_CURTO = {
        cortado: 'Faltam marcas pretas: enquadre o cartão inteiro, com boa luz.',
        cantos: 'Não achei os quatro cantos: enquadre o cartão inteiro.',
        torto: 'Foto torta ou papel curvo: deixe a folha reta e o celular de frente.'
    };

    function pararCamera() {
        cameraParada = true;
        fecharTelaCheia();
        fecharConferir();
        var v = document.getElementById('video');
        if (v && v.srcObject) {
            v.srcObject.getTracks().forEach(function (t) { t.stop(); });
            v.srcObject = null;
        }
    }

    async function iniciarCamera(el, p) {
        cameraParada = false;
        var video = el.querySelector('#video');
        var dica = el.querySelector('#dica-cam');
        var erro = el.querySelector('#cam-erro');
        try {
            /* O QR é pequeno: pede a resolução mais alta que o aparelho der. */
            var stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
            video.srcObject = stream;
            await video.play();
        } catch (e) {
            erro.hidden = false;
            erro.textContent = 'A câmera não abriu neste aparelho. Envie as fotos pelo botão ao lado.';
            return;
        }

        /* Em cada folha: primeiro o QR (quem é), depois o gabarito. A identidade
           vale para uma leitura só e é apagada ao registrar (ver identificar.js). */
        var fluxo = MaluIdentificar.criarFluxo({
            aceitar: function (qr) {
                /* A chave do QR acha a prova: se a folha é de outra prova que a
                   pessoa corrige, a tela troca de prova sozinha. */
                var outra = MaluIdentificar.provaPeloQr(qr, st.provas);
                if (outra && outra.id !== p.id) {
                    if (!podeCorrigir(outra)) return { ok: false, motivo: 'Este QR é da prova "' + outra.titulo + '", que você não corrige.' };
                    p = outra;
                    st.provaSel = outra.id;
                    var sub = el.querySelector('.cabeca-tela p');
                    if (sub) sub.textContent = outra.titulo;
                    return { ok: true, nota: 'Prova trocada para ' + outra.titulo + '.' };
                }
                return MaluIdentificar.conferirProva(qr, p);
            }
        });
        var saidaQr = el.querySelector('#qr-lido');
        var campoQr = el.querySelector('#colar-qr');
        var AJUDA_QR = 'Em cada folha: 1º o QR da prova, 2º o gabarito.';
        var ultimo = 0;
        var ultimoQr = 0;
        var lendoQr = false;
        var qrPronto = '';
        var identidadeMostrada = '';
        var canvas = document.createElement('canvas');   /* lê o cartão: até 1280 de largura */
        var ultimoLido = null;   /* a leitura do último quadro, para dizer por que a foto foi recusada */
        var recusas = 0;
        var recusaAvisada = false;
        var conferindo = false;   /* a tela de conferência está aberta: a câmera espera */
        var substituir = '';      /* QR da folha cuja leitura gravada o corretor quer trocar */
        var avisoRepetido = '';   /* QR cujo aviso de "já lida" está valendo enquanto ele estiver no quadro */
        var qrVistoEm = 0;
        var qrAvulsoTexto = '';   /* a prova avulsa escolhida no painel, até gravar */

        var avTurma = el.querySelector('#avulsa-turma');
        var avLista = el.querySelector('#avulsa-lista');
        var avNome = el.querySelector('#avulsa-nome');
        var avMsg = el.querySelector('#avulsa-msg');
        var avCancelar = el.querySelector('#avulsa-cancelar');
        function travarAvulsa(sim) {
            [avTurma, avLista, avNome].forEach(function (c) { c.disabled = sim; });
            el.querySelector('#avulsa-usar').hidden = sim;
            avCancelar.hidden = !sim;
        }
        function limparAvulsa() {
            if (!qrAvulsoTexto) return;
            qrAvulsoTexto = '';
            avLista.value = '';
            avNome.value = '';
            avMsg.textContent = 'Folha avulsa gravada. Para a próxima, escolha o aluno de novo.';
            travarAvulsa(false);
        }
        function sugerirNome() {
            var achado = avTurma.value && avLista.value ? nomeNaLista(p, avTurma.value, avLista.value) : null;
            if (achado && achado.nome && !avNome.value.trim()) avNome.value = achado.nome;
            if (avTurma.value && avLista.value && (p.alunos || []).length && !achado) {
                avMsg.textContent = 'Atenção: o nº ' + parseInt(avLista.value, 10) + ' do ' + avTurma.value + ' não está na lista desta prova. Confira antes de usar.';
            } else avMsg.textContent = '';
        }
        avTurma.addEventListener('change', sugerirNome);
        avLista.addEventListener('change', sugerirNome);
        el.querySelector('#avulsa-usar').onclick = function () {
            var r = MaluIdentificar.qrAvulso({ prova: p, turma: avTurma.value, lista: avLista.value, nome: avNome.value });
            if (!r.ok) { avMsg.textContent = r.motivo; return; }
            var n = parseInt(avLista.value, 10);
            var confirmado = window.confirm('Prova avulsa de:\n\n' + avNome.value.trim().toUpperCase() + '\n' + avTurma.value + ' · nº ' + n +
                '\n\nA nota vai para este aluno. Confere com o nome escrito na folha?');
            if (!confirmado) return;
            qrAvulsoTexto = r.texto;
            travarAvulsa(true);
            avMsg.textContent = 'Prova avulsa de ' + avNome.value.trim().toUpperCase() + ' (' + avTurma.value + ' nº ' + n + '). Agora aponte a câmera para o gabarito.';
        };
        avCancelar.onclick = function () {
            qrAvulsoTexto = '';
            fluxo.descartar('');
            identidadeMostrada = '';
            travarAvulsa(false);
            avMsg.textContent = 'Cancelado. Nada foi gravado.';
        };

        /* A folha deste QR já foi lida e gravada: avisa e não grava de novo, a não
           ser que o corretor escolha substituir. */
        function avisarJaLida(quem, anterior) {
            conferindo = true;
            avisoRepetido = quem.texto;
            Som.expirou();
            var qrQ = window.MaluQrProva ? MaluQrProva.ler(quem.texto) : null;
            telaJaLida({
                quem: (anterior.nome || (qrQ && qrQ.nome) || 'sem nome') + (qrQ ? ' · ' + qrQ.turma + ' nº ' + parseInt(qrQ.numero, 10) : ''),
                detalhe: resumoCurto(p, anterior, anterior) + (anterior.lidoEm ? ' · gravada em ' + horaCurta(anterior.lidoEm) : ''),
                proxima: function () {
                    fluxo.descartar(quem.texto);
                    if (qrAvulsoTexto === quem.texto) { qrAvulsoTexto = ''; travarAvulsa(false); avMsg.textContent = 'Este aluno já tem leitura gravada. Nada foi gravado de novo.'; }
                    identidadeMostrada = '';
                    marcarPasso(el, 1);
                    dica.textContent = DICA_CLARA['Folha lida. Mostre o QR da próxima.'];
                    saidaQr.textContent = 'Prova já lida e registrada. Nada foi gravado de novo.';
                    conferindo = false;
                },
                substituirLeitura: function () {
                    substituir = quem.texto;
                    fluxo.devolver(quem, Date.now());
                    marcarPasso(el, 2);
                    dica.textContent = '2º passo: aponte para o gabarito. A leitura nova vai substituir a anterior.';
                    saidaQr.textContent = 'Substituindo a leitura gravada desta folha.';
                    conferindo = false;
                }
            });
        }
        Som.preparar();
        var canvasQr = document.createElement('canvas'); /* lê o QR: na resolução cheia da câmera */
        function quadro() {
            if (cameraParada) return;
            requestAnimationFrame(quadro);
            var agora = Date.now();
            if (conferindo || agora - ultimo < 280 || !video.videoWidth) return;
            ultimo = agora;
            if (agora - ultimoQr > 700 && !lendoQr) {
                ultimoQr = agora;
                lendoQr = true;
                canvasQr.width = video.videoWidth;
                canvasQr.height = video.videoHeight;
                canvasQr.getContext('2d', { willReadFrequently: true }).drawImage(video, 0, 0);
                textoQrDeCanvas(canvasQr).then(function (texto) {
                    lendoQr = false;
                    if (texto) qrPronto = texto;
                }, function () { lendoQr = false; });
            }
            var qrTexto = qrPronto;
            qrPronto = '';
            /* o QR saiu do quadro por um tempo: se voltar, avisa de novo */
            if (qrTexto) qrVistoEm = agora;
            else if (avisoRepetido && agora - qrVistoEm > 2500) avisoRepetido = '';
            if (!qrTexto && window.MaluQrProva && MaluQrProva.ler(campoQr.value)) qrTexto = campoQr.value.trim();
            /* prova avulsa escolhida: vale enquanto a folha não for gravada */
            if (!qrTexto && qrAvulsoTexto) qrTexto = qrAvulsoTexto;
            var passo = fluxo.quadro({
                agora: agora,
                qrTexto: qrTexto,
                ler: function () {
                    var escala = Math.min(1, 1280 / video.videoWidth);
                    canvas.width = Math.round(video.videoWidth * escala);
                    canvas.height = Math.round(video.videoHeight * escala);
                    var ctx = canvas.getContext('2d', { willReadFrequently: true });
                    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
                    var img = ctx.getImageData(0, 0, canvas.width, canvas.height);
                    var geo = MontarGabarito.geometria({ total: Object.keys(p.gabarito).length, alternativas: p.alternativas || 5 });
                    var lido = MaluOMR.ler(img, geo, { codigo: comCodigo(p), limiarMarcada: st.ajustes.limiar });
                    var nitido = nitidez(img);
                    ultimoLido = lido;
                    el.querySelectorAll('.canto').forEach(function (c) { c.classList.toggle('aceso', !!(lido.ok && nitido > 12)); });
                    return { lido: lido, nitido: nitido };
                }
            });
            dica.textContent = DICA_CLARA[passo.dica] || passo.dica;
            marcarPasso(el, passo.identidade ? 2 : 1);
            /* o QR da folha que acabou de ser gravada apareceu de novo */
            if (passo.dica === 'Folha lida. Mostre o QR da próxima.' && qrTexto && avisoRepetido !== qrTexto) {
                var gravada = leituraDoQr(p, qrTexto);
                if (gravada) {
                    avisarJaLida({ texto: qrTexto, qr: window.MaluQrProva ? MaluQrProva.ler(qrTexto) : null, nota: '' }, gravada);
                    return;
                }
            }
            /* foto recusada (cortada, torta, papel curvo): diz o motivo e, se continuar
               assim, avisa com um bipe grave uma vez por folha */
            if (passo.acao === 'esperar' && passo.identidade && ultimoLido && ultimoLido.recusada) {
                dica.textContent = '2º passo: ' + (MOTIVO_CURTO[ultimoLido.recusada] || 'enquadre o gabarito inteiro.');
                recusas++;
                if (recusas >= 6 && !recusaAvisada) {
                    recusaAvisada = true;
                    Som.recusa();
                    telaCheia('vermelho', '✖', 'Foto do gabarito recusada', MOTIVO_CURTO[ultimoLido.recusada] || 'Fotografe de novo.',
                        'Nada foi registrado. Continue no 2º passo: aponte de novo para o gabarito.', 2600);
                }
            } else if (passo.acao !== 'esperar' || (ultimoLido && ultimoLido.ok)) {
                recusas = 0;
            }
            ultimoLido = null;
            var quem = passo.identidade;
            if (quem && quem.texto !== identidadeMostrada) {
                identidadeMostrada = quem.texto;
                recusaAvisada = false;
                recusas = 0;
                mostrarQrLido(saidaQr, quem.texto);
                if (quem.nota) saidaQr.textContent += ' ' + quem.nota;
                var jaLida = substituir === quem.texto ? null : leituraDoQr(p, quem.texto);
                if (jaLida) {
                    avisarJaLida(quem, jaLida);
                    return;
                }
                Som.qr();
                var qrQuem = window.MaluQrProva ? MaluQrProva.ler(quem.texto) : null;
                var ehAv = MaluIdentificar.ehAvulsa(qrQuem);
                telaCheia(ehAv ? 'laranja' : 'verde', ehAv ? '!' : '✔', ehAv ? 'Prova avulsa: aluno escolhido' : 'QR da prova lido',
                    qrQuem ? (qrQuem.nome || 'sem nome') + ' · ' + qrQuem.turma + ' nº ' + parseInt(qrQuem.numero, 10) : '',
                    '2º passo: agora aponte para o gabarito.', 1300);
            } else if (!quem && identidadeMostrada) {
                identidadeMostrada = '';
                saidaQr.textContent = AJUDA_QR;
            }
            if (passo.aviso === AVISO_EXPIROU) {
                /* passou tempo demais entre o QR e o gabarito: a folha volta ao 1º passo */
                saidaQr.textContent = 'O QR da prova expirou. Recomece esta folha pelo 1º passo: mostre o QR da prova de novo.';
                Som.expirou();
                telaCheia('laranja', '↺', 'Recomece pelo QR da prova',
                    'Passou tempo demais entre o QR e o gabarito, e nada foi registrado.',
                    '1º passo: mostre o QR da prova de novo. Depois, o gabarito.', 3000);
            } else if (passo.aviso) saidaQr.textContent = passo.aviso;
            if (passo.acao === 'registrar') {
                var lido = passo.lido;
                var quemLeu = passo.identidade;
                lido.qrTexto = passo.qrTexto;
                el.querySelector('#flash').classList.remove('vai');
                void el.querySelector('#flash').offsetWidth;
                el.querySelector('#flash').classList.add('vai');
                var jpeg = canvas.toDataURL('image/jpeg', 0.7);
                var duvidas = Object.keys(lido.respostas || {}).filter(function (q) {
                    var est = lido.respostas[q].status;
                    return est === 'dupla' || est === 'ambigua';
                }).length;
                var qrQ = window.MaluQrProva ? MaluQrProva.ler(passo.qrTexto) : null;
                conferindo = true;
                if (duvidas) Som.duvida(); else Som.gabarito();
                telaConferir({
                    duvidas: duvidas,
                    quem: qrQ ? (qrQ.nome || 'sem nome') + ' · ' + qrQ.turma + ' nº ' + parseInt(qrQ.numero, 10) + (MaluIdentificar.ehAvulsa(qrQ) ? ' · PROVA AVULSA' : '') : '',
                    foto: fotoConferida(canvas, lido),
                    cartao: cartaoVirtual(p, lido),
                    confirmar: function () {
                        var item = registrar(p, lido, jpeg, substituir === passo.qrTexto);
                        substituir = '';
                        if (item.jaLida) {
                            /* gravada por outro aparelho enquanto esta lia */
                            avisarJaLida(quemLeu, item.jaLida);
                            return;
                        }
                        Som.qr();
                        recusaAvisada = false;
                        recusas = 0;
                        telaCheia(item.revisar ? 'laranja' : 'verde', item.revisar ? '!' : '✔',
                            item.revisar ? 'Gravado, com dúvida' : 'Gravado',
                            (item.nome ? item.nome + ' · ' : '') + resumoCurto(p, lido, item) + (item.revisar ? ' · revise depois em Revisar' : ''),
                            'Próxima folha: comece pelo QR da prova.', 2600);
                        marcarPasso(el, 1);
                        dica.textContent = DICA_CLARA['Folha lida. Mostre o QR da próxima.'];
                        var li = document.createElement('li');
                        li.innerHTML = '<span>' + esc((item.turma ? item.turma + ' · ' : '') + (item.lista != null ? 'Lista ' + item.lista : 'Sem número')) + '</span><span>' +
                            esc(resumoCurto(p, lido, item) + (item.revisar ? ' · revisar' : '')) + '</span>';
                        el.querySelector('#fila-cam').prepend(li);
                        /* o QR colado (ou a escolha da prova avulsa) vale para uma folha só */
                        campoQr.value = '';
                        limparAvulsa();
                        identidadeMostrada = '';
                        saidaQr.textContent = AJUDA_QR;
                        conferindo = false;
                    },
                    refazer: function () {
                        /* a escolha de substituir continua valendo para a mesma folha */
                        /* nada foi gravado: a mesma folha volta ao 2º passo */
                        fluxo.devolver(quemLeu, Date.now());
                        marcarPasso(el, 2);
                        dica.textContent = '2º passo: aponte de novo para o gabarito.';
                        U.toast('Nada foi gravado. Aponte de novo para o gabarito.');
                        conferindo = false;
                    }
                });
            }
        }
        requestAnimationFrame(quadro);
    }

    function nitidez(img) {
        var g = img.data;
        var w = img.width;
        var h = img.height;
        var passo = Math.max(4, Math.floor(Math.min(w, h) / 80));
        var vals = [];
        for (var y = passo; y < h - passo; y += passo) {
            for (var x = passo; x < w - passo; x += passo) {
                var i = (y * w + x) * 4;
                var c = g[i];
                var l = g[i - 4] + g[i + 4] + g[i - w * 4] + g[i + w * 4] - 4 * c;
                vals.push(l);
            }
        }
        if (!vals.length) return 0;
        var m = vals.reduce(function (s, n) { return s + n; }, 0) / vals.length;
        return vals.reduce(function (s, n) { return s + (n - m) * (n - m); }, 0) / vals.length;
    }

    /* item: a leitura já registrada. Com ele, o código é conferido com o do
       aluno identificado pelo QR. */
    function resumoCurto(p, lido, item) {
        var stc = null;
        var cod = '';
        if (comCodigo(p) && lido.codigo && !MaluIdentificar.ehAvulsa(item)) {
            stc = item && item.statusCodigo ? item.statusCodigo : MontarCodigo.conferir(codigoEsperado(p, item && item.lista), lido.codigo);
            cod = stc === 'correto' ? ' · código certo' : (stc === 'em_branco' ? ' · código em branco' : ' · código ' + stc);
        }
        var n = MaluAnalise.notaLeitura({ respostas: lido.respostas || {}, statusCodigo: stc || (comCodigo(p) ? 'em_branco' : null) }, p);
        return textoNota(n) + cod + (MaluIdentificar.ehAvulsa(item) ? ' · avulsa' : '');
    }

    function codigoEsperado(p, lista, turma) {
        var achados = (p.codigos || []).filter(function (c) { return c.lista === lista && (!turma || c.turma === turma); });
        return achados[0] ? achados[0].codigo : '';
    }

    function mostrarQrLido(saida, texto) {
        if (!saida) return;
        var lido = window.MaluQrProva ? MaluQrProva.ler(texto) : null;
        if (!texto || !String(texto).trim()) { saida.textContent = ''; return; }
        saida.textContent = lido
            ? 'QR lido: ' + (lido.nome || 'sem nome') + ' · turma ' + lido.turma + ' · nº ' + parseInt(lido.numero, 10) + '. Agora mostre o gabarito.'
            : 'Não reconheci esse QR. Vale o formato MLSPROVA1 e o antigo, com o código e o nome.';
    }

    /* Lê o QR da prova numa imagem. Usa o leitor do navegador (BarcodeDetector,
       do Chrome no Android e no computador) e, se ele não existir ou não achar,
       o jsQR embutido: o Safari e o Chrome do iPhone não têm o leitor nativo. */
    function textoQrDeImagem(img) {
        if (!window.jsQR || !window.MaluQrProva) return '';
        var r;
        try {
            r = window.jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
        } catch (e) { return ''; }
        return r && MaluQrProva.ler(r.data) ? r.data : '';
    }

    function textoQrDeCanvas(canvas) {
        if (!window.MaluQrProva) return Promise.resolve('');
        function porJsQr() {
            try {
                return textoQrDeImagem(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height));
            } catch (e) { return ''; }
        }
        var det = null;
        if (window.BarcodeDetector && !textoQrDeCanvas.indisponivel) {
            try {
                det = textoQrDeCanvas.det || (textoQrDeCanvas.det = new BarcodeDetector({ formats: ['qr_code'] }));
            } catch (e) {
                textoQrDeCanvas.indisponivel = true;
            }
        }
        if (!det) return Promise.resolve(porJsQr());
        return det.detect(canvas).then(function (achados) {
            for (var i = 0; i < achados.length; i++) {
                if (MaluQrProva.ler(achados[i].rawValue)) return achados[i].rawValue;
            }
            return porJsQr();
        }).catch(function () { return porJsQr(); });
    }

    /* A folha é a mesma quando é da mesma prova, da mesma turma e do mesmo
       número da lista (é o que o QR diz). Vale também para leituras que vieram
       do banco, que guardam turma e lista. */
    function mesmaTurma(a, b) { return String(a || '').trim().toUpperCase() === String(b || '').trim().toUpperCase(); }
    /* A lista do Presente pode ter dois alunos com o mesmo número na turma.
       O QR leva o nome (às vezes cortado): se os dois nomes existem e não
       batem, é outra folha, não a mesma lida de novo. */
    var mesmoNome = MaluAcompanhar.mesmoNome;
    function leituraDaFolha(p, turma, lista, copiaId, nome) {
        return st.leituras.filter(function (l) {
            if (l.provaId !== p.id) return false;
            if (copiaId && l.copiaId && l.copiaId === copiaId) return true;
            return lista != null && l.lista != null && Number(l.lista) === Number(lista) && mesmaTurma(l.turma, turma) &&
                mesmoNome(l.nome, nome);
        })[0] || null;
    }
    /* outra leitura com a mesma turma e número, mas de outro aluno */
    function numeroOcupado(p, turma, lista, nome, ignorar) {
        return st.leituras.filter(function (l) {
            return l !== ignorar && l.provaId === p.id && lista != null && Number(l.lista) === Number(lista) &&
                mesmaTurma(l.turma, turma) && !mesmoNome(l.nome, nome);
        })[0] || null;
    }
    function leituraDoQr(p, qrTexto) {
        var qr = window.MaluQrProva ? MaluQrProva.ler(qrTexto) : null;
        if (!qr) return null;
        var aluno = MaluIdentificar.alunoDoQr(p.alunos, qr);
        return leituraDaFolha(p, aluno ? aluno.turma : qr.turma, parseInt(qr.numero, 10), aluno ? aluno.copiaId : null,
            aluno ? aluno.nome : qr.nome);
    }
    function horaCurta(iso) {
        try { return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { return ''; }
    }

    /* substituir: o corretor pediu para trocar a leitura já gravada desta folha.
       Sem isso, uma folha já lida não é gravada de novo: devolve { jaLida }. */
    function registrar(p, lido, jpeg, substituir) {
        var qr = (window.MaluQrProva && lido.qrTexto) ? MaluQrProva.ler(lido.qrTexto) : null;
        /* Quem é o aluno vem só do QR: o cartão não tem número da lista. */
        var ident = MaluIdentificar.resolver({ qr: qr, alunos: p.alunos, exigirChave: !!p.chave });
        var lista = ident.lista;
        var aluno = ident.aluno;
        /* Prova avulsa: quem corrige disse quem é o aluno. A folha não é a
           cópia nominal dele, então não há código de verificação a conferir. */
        var avulsa = MaluIdentificar.ehAvulsa(qr);
        var status = null;
        var codigoLido = null;
        if (comCodigo(p) && !avulsa) {
            codigoLido = lido.codigo ? lido.codigo.texto : '';
            status = MontarCodigo.conferir(aluno ? aluno.codigo : codigoEsperado(p, lista), lido.codigo || '');
        }
        var alertas = (lido.alertas || []).concat(ident.alertas);
        var revisar = alertas.length > 0 || status === 'ambiguo';
        Object.keys(lido.respostas || {}).forEach(function (q) {
            var r = lido.respostas[q];
            if (r && (r.status === 'ambigua' || r.status === 'dupla') && !alertas.some(function (a) { return a.campo === 'q' + q; })) {
                alertas.push({ tipo: r.status, campo: 'q' + q, detalhe: 'Questão ' + q + ' precisa de revisão.' });
                revisar = true;
            }
        });
        /* O banco guarda a leitura com um uuid: com outro formato de id ela não era gravada. */
        var id = novoUuid();
        var expira = new Date(Date.now() + 3 * 86400000).toISOString();
        var item = {
            id: id,
            provaId: p.id,
            alunoId: aluno ? aluno.id : null,
            nome: avulsa ? qr.nome : (aluno ? aluno.nome : (qr && qr.nome ? qr.nome : ('Lista ' + String(lista || '?').padStart(2, '0')))),
            turma: aluno ? aluno.turma : (qr && qr.turma ? qr.turma : ''),
            sala: aluno ? aluno.sala : '',
            lista: lista,
            identificadoPor: avulsa ? 'avulsa' : ident.origem,
            copiaId: avulsa ? MaluIdentificar.PREFIXO_COPIA_AVULSA + (aluno && aluno.copiaId ? aluno.copiaId : (qr.turma + '-' + String(lista).padStart(2, '0'))) :
                (aluno ? aluno.copiaId : null),
            respostas: lido.respostas || {},
            codigoLido: codigoLido,
            codigoProva: qr ? qr.codigo : '',
            matricula: qr && qr.matricula ? qr.matricula : '',
            tituloQr: qr ? qr.titulo : '',
            statusCodigo: status,
            alertas: alertas,
            revisar: revisar,
            lidoEm: new Date().toISOString(),
            imagemExpira: expira,
            imagemLocal: jpeg || null,
            confianca: lido.erroPx == null ? 0.5 : Math.max(0, 1 - lido.erroPx / 8)
        };
        var anterior = leituraDaFolha(p, item.turma, item.lista, item.copiaId, item.nome);
        if (anterior && !substituir) return { jaLida: anterior };
        var outro = anterior ? null : numeroOcupado(p, item.turma, item.lista, item.nome);
        if (outro) {
            item.alertas.push({ tipo: 'numero', campo: 'lista', detalhe: 'O nº ' + item.lista + ' do ' + item.turma + ' também é de ' + outro.nome +
                ', já lido nesta prova. A lista tem o número repetido: escreva abaixo o número certo deste aluno.' });
            item.revisar = true;
        }
        if (anterior) {
            /* mesmo id: no banco a leitura nova grava por cima da antiga */
            item.id = anterior.id;
            st.leituras = st.leituras.filter(function (l) { return l !== anterior; });
        }
        st.leituras.push(item);
        if (st.modo !== 'demo') {
            gravar(item);
            if (jpeg) {
                fetch(jpeg).then(function (r) { return r.blob(); }).then(function (blob) {
                    return MaluNuvem.enviarFoto(p.id, item.id, blob);
                }).then(function (caminho) {
                    if (!caminho) return;
                    item.imagemPath = caminho;
                    item.imagemLocal = null;
                    gravar(item);
                }).catch(function () {});
            }
        }
        guardarLocal();
        return item;
    }

    function novoUuid() {
        if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
        var b = new Uint8Array(16);
        if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b);
        else for (var i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256);
        b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
        var h = Array.prototype.map.call(b, function (x) { return (x + 256).toString(16).slice(1); }).join('');
        return h.slice(0, 8) + '-' + h.slice(8, 12) + '-' + h.slice(12, 16) + '-' + h.slice(16, 20) + '-' + h.slice(20);
    }

    function guardarLocal() {
        try {
            var leves = st.leituras.map(function (l) {
                var c = Object.assign({}, l);
                if (c.imagemLocal && c.imagemLocal.length > 200000) c.imagemLocal = null;
                return c;
            });
            sessionStorage.setItem('malu-gabaritos-leituras', JSON.stringify({ leituras: leves, provas: st.modo === 'demo' ? null : st.provas.map(function (p) { return p.id; }) }));
        } catch (e) { /* sessão cheia: a leitura continua na memória */ }
    }

    telas.enviar = function () {
        var p = provaAtual();
        if (!p || !podeCorrigir(p)) return { html: topo('Enviar fotos', '', '#/prova') + '<p>Sem permissão para corrigir esta prova.</p>' };
        return {
            html: '<div class="pilha">' + topo('Enviar fotos', 'Várias de uma vez. PDF do scanner também entra, uma página por cartão.', '#/prova') +
                avisoFoto() +
                '<p class="suave">Cada foto precisa mostrar o QR da folha: é ele que diz de quem é o cartão.</p>' +
                '<div class="soltar" id="soltar"><p><strong>Toque para escolher</strong> ou solte as fotos aqui.</p><input id="arquivos" type="file" accept="image/*,application/pdf" multiple hidden></div>' +
                '<ul class="arquivos" id="lista-arq"></ul></div>',
            montar: function (el) {
                var input = el.querySelector('#arquivos');
                var zona = el.querySelector('#soltar');
                zona.onclick = function () { input.click(); };
                zona.ondragover = function (e) { e.preventDefault(); zona.classList.add('sobre'); };
                zona.ondragleave = function () { zona.classList.remove('sobre'); };
                zona.ondrop = function (e) { e.preventDefault(); zona.classList.remove('sobre'); receberArquivos(p, e.dataTransfer.files, el.querySelector('#lista-arq')); };
                input.onchange = function () { receberArquivos(p, input.files, el.querySelector('#lista-arq')); input.value = ''; };
            }
        };
    };

    async function receberArquivos(p, files, lista) {
        var arr = Array.prototype.slice.call(files || []);
        var recusadas = 0, registradas = 0, jaLidas = 0;
        Som.preparar();
        for (var i = 0; i < arr.length; i++) {
            var file = arr[i];
            var li = document.createElement('li');
            li.innerHTML = '<span class="nome">' + esc(file.name) + '</span><span class="suave">Lendo…</span>';
            lista.appendChild(li);
            try {
                var imagens = file.type === 'application/pdf' ? await paginasPdf(file) : [await arquivoParaImagem(file)];
                var textos = [];
                for (var k = 0; k < imagens.length; k++) {
                    var folha = imagens[k].imagem ? imagens[k] : { imagem: imagens[k], qrTexto: '' };
                    var qrTexto = folha.qrTexto || '';
                    var qr = window.MaluQrProva ? MaluQrProva.ler(qrTexto) : null;
                    /* Primeiro o QR: ele diz de qual prova é a folha. A chave acha a
                       prova entre as que a pessoa corrige, mesmo que não seja a que
                       está aberta; só depois o cartão é lido, com a prova certa. */
                    var alvo = p;
                    var outra = qr ? MaluIdentificar.provaPeloQr(qr, st.provas) : null;
                    if (outra && outra.id !== p.id) {
                        if (!podeCorrigir(outra)) {
                            textos.push('Cartão ' + (k + 1) + ': este QR é da prova "' + outra.titulo + '", que você não corrige. Não registrei.');
                            continue;
                        }
                        alvo = outra;
                    }
                    var lido = MaluOMR.ler(folha.imagem, MontarGabarito.geometria({ total: Object.keys(alvo.gabarito).length, alternativas: alvo.alternativas || 5 }), { codigo: comCodigo(alvo), limiarMarcada: st.ajustes.limiar });
                    if (lido.recusada) {
                        recusadas++;
                        textos.push('Cartão ' + (k + 1) + ': foto recusada. ' + (MOTIVO_CURTO[lido.recusada] || '') + ' Não registrei.' + (qr ? ' QR da prova: ' + qr.nome + ' · ' + qr.turma + '.' : ''));
                        continue;
                    }
                    if (!MaluIdentificar.leituraPlausivel(lido)) {
                        recusadas++;
                        textos.push('Cartão ' + (k + 1) + ': não li as marcas.' + (qr ? ' QR da prova: ' + qr.nome + ' · ' + qr.turma + ' · ' + qr.codigo + '.' : ''));
                        continue;
                    }
                    /* Sem QR (ou com o de outra prova) a folha não é registrada. */
                    if (!qr) {
                        textos.push('Cartão ' + (k + 1) + ': não achei o QR. Fotografe de novo com o QR visível. Não registrei.');
                        continue;
                    }
                    var confere = MaluIdentificar.conferirProva(qr, alvo);
                    if (!confere.ok) {
                        textos.push('Cartão ' + (k + 1) + ': ' + confere.motivo + ' Não registrei.');
                        continue;
                    }
                    lido.qrTexto = qrTexto;
                    var item = registrar(alvo, lido, null);
                    if (item.jaLida) {
                        jaLidas++;
                        textos.push('Cartão ' + (k + 1) + ': prova já lida e registrada (' + (item.jaLida.nome || qr.nome || '') + ' · ' + qr.turma + ' nº ' + parseInt(qr.numero, 10) +
                            ', ' + resumoCurto(alvo, item.jaLida, item.jaLida) + ', em ' + horaCurta(item.jaLida.lidoEm) + '). Não gravei de novo. Para trocar a leitura, leia esta folha pela câmera e escolha Substituir.');
                        continue;
                    }
                    registradas++;
                    textos.push('Cartão ' + (k + 1) + ': ' + (alvo !== p ? '[' + alvo.titulo + '] ' : '') + (qr ? (qr.nome || ('lista ' + item.lista)) + ' · ' : '') + resumoCurto(alvo, lido, item) + (item.revisar ? ' · revisar' : ''));
                }
                li.lastElementChild.textContent = textos.join(' ');
            } catch (e) {
                li.lastElementChild.textContent = 'Não consegui ler este arquivo. Se for PDF, exporte as páginas como foto.';
            }
        }
        if (recusadas) Som.recusa(); else if (jaLidas) Som.expirou(); else if (registradas) Som.gabarito();
        var avisos = [];
        if (recusadas) avisos.push(recusadas + (recusadas === 1 ? ' foto recusada' : ' fotos recusadas'));
        if (jaLidas) avisos.push(jaLidas + (jaLidas === 1 ? ' prova já lida e registrada' : ' provas já lidas e registradas'));
        U.toast(avisos.length ? 'Envio concluído: ' + avisos.join(' e ') + '. Veja abaixo.' : 'Envio concluído.');
    }

    function arquivoParaImagem(file) {
        return new Promise(function (ok, erro) {
            var img = new Image();
            img.onload = function () {
                /* O QR é pequeno: é lido na foto quase inteira (até 4000 px); o
                   cartão é lido numa versão menor (até 1600 px). */
                var capQr = Math.min(1, 4000 / Math.max(img.width, img.height));
                var grande = document.createElement('canvas');
                grande.width = Math.round(img.width * capQr);
                grande.height = Math.round(img.height * capQr);
                grande.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, grande.width, grande.height);
                var c = document.createElement('canvas');
                var escala = Math.min(1, 1600 / Math.max(img.width, img.height));
                c.width = Math.round(img.width * escala);
                c.height = Math.round(img.height * escala);
                c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
                textoQrDeCanvas(grande).then(function (qrTexto) {
                    ok({ imagem: c.getContext('2d').getImageData(0, 0, c.width, c.height), qrTexto: qrTexto });
                });
            };
            img.onerror = erro;
            img.src = URL.createObjectURL(file);
        });
    }

    async function paginasPdf(file) {
        if (!window.pdfjsLib) throw new Error('pdf');
        pdfjsLib.GlobalWorkerOptions.workerSrc = '../provas/vendor/pdf.worker.min.js';
        var pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
        var saida = [];
        for (var i = 1; i <= pdf.numPages; i++) {
            var page = await pdf.getPage(i);
            /* A página sai em escala 3 para o QR (2 cm) ficar legível; o cartão é
               lido numa versão em escala 2, para não pesar na memória. */
            var vp = page.getViewport({ scale: 3 });
            var grande = document.createElement('canvas');
            grande.width = vp.width;
            grande.height = vp.height;
            await page.render({ canvasContext: grande.getContext('2d', { willReadFrequently: true }), viewport: vp }).promise;
            var qrTexto = await textoQrDeCanvas(grande);
            var c = document.createElement('canvas');
            c.width = Math.round(vp.width * 2 / 3);
            c.height = Math.round(vp.height * 2 / 3);
            c.getContext('2d').drawImage(grande, 0, 0, c.width, c.height);
            saida.push({ imagem: c.getContext('2d').getImageData(0, 0, c.width, c.height), qrTexto: qrTexto });
        }
        return saida;
    }

    /* ---------- revisão ---------- */

    telas.revisar = function () {
        var itens = filaRevisao();
        if (!itens.length) {
            return { html: '<div class="pilha">' + topo('Revisão', 'Nada duvidoso nas suas provas.', '#/prova') + '<div class="caixa-verde"><p>Todos os cartões lidos estão definidos. Pode ir para os resultados.</p></div></div>' };
        }
        var p = itens[0].p;
        var l = itens[0].l;
        var campos = [];
        Object.keys(l.respostas || {}).forEach(function (q) {
            var r = l.respostas[q];
            if (r && (r.status === 'ambigua' || r.status === 'dupla')) campos.push({ tipo: 'questao', q: q, r: r });
        });
        if (l.statusCodigo === 'ambiguo') campos.push({ tipo: 'codigo' });
        var campo = campos[0];
        var botoes = '';
        if (campo && campo.tipo === 'questao') {
            botoes = '<p class="suave">Questão ' + campo.q + '. O que o aluno marcou?</p><div class="opcoes-resp">' +
                'ABCDE'.split('').map(function (L) { return '<button type="button" class="btn" data-v="' + L + '">' + L + '</button>'; }).join('') +
                '<button type="button" class="btn" data-v="">Em branco</button></div>';
        } else if (campo && campo.tipo === 'codigo') {
            botoes = '<p class="suave">Código lido: <span class="codigo-leitura">' + esc(l.codigoLido || '') + '</span></p><p class="suave">Confirme o código de 6 caracteres (letras A C E F P R T V e algarismos 3 a 9).</p><input class="campo" id="cod-rev" value="' + esc((l.codigoLido || '').replace(/[_?]/g, '')) + '" maxlength="6">';
        }
        var alertaNumero = !campo && (l.alertas || []).some(function (a) { return a.tipo === 'numero'; });
        if (alertaNumero) campo = { tipo: 'numero' };
        var soIdentidade = !campo && (l.alertas || []).some(function (a) { return a.tipo === 'aluno' || a.tipo === 'chave'; });
        if (campo && campo.tipo === 'numero') {
            botoes = '<p class="suave">Número certo de ' + esc(l.nome || '') + ' no ' + esc(l.turma) + ', como está na lista corrigida do Malu Presente:</p>' +
                '<input class="campo" id="num-rev" inputmode="numeric" maxlength="2" value="">';
        }
        if (soIdentidade) {
            botoes = '<p class="suave">Confira o nome e a turma da folha. Se for este aluno, toque em Confirmar: a leitura sai da revisão e a nota pode ir ao Malu Presente.</p>';
        }
        return {
            html: '<div class="pilha">' + topo('Revisão', itens.length + ' cartão(ões) com dúvida', '#/prova') +
                '<article class="cartao revisao"><h2>' + esc(alertaNumero ? l.nome : nomeVisivel(p, l)) + '</h2><p class="suave">' + esc(p.titulo) + ' · ' + esc(l.turma) + ' · lista ' + esc(l.lista) + '</p>' +
                '<p><b>' + esc(textoNota(notaDe(l, p))) + '</b></p>' +
                (l.alertas || []).map(function (a) { return '<p>' + esc(a.detalhe) + '</p>'; }).join('') +
                botoes + '<button class="btn primario grande" type="button" id="resolver">Confirmar e seguir</button></article></div>',
            montar: function (el) {
                var escolha = campo && campo.tipo === 'questao' ? (campo.r.valor || '') : '';
                el.querySelectorAll('[data-v]').forEach(function (b) {
                    b.onclick = function () {
                        escolha = b.dataset.v;
                        el.querySelectorAll('[data-v]').forEach(function (x) { x.setAttribute('aria-pressed', x === b); });
                    };
                });
                el.querySelector('#resolver').onclick = async function () {
                    var antes = JSON.parse(JSON.stringify(l));
                    if (campo && campo.tipo === 'numero') {
                        var novo = parseInt(el.querySelector('#num-rev').value, 10);
                        if (!(novo >= 1 && novo <= 99)) { U.toast('Escreva o número da lista (1 a 99).'); return; }
                        var dono = st.leituras.filter(function (x) {
                            return x !== l && x.provaId === p.id && Number(x.lista) === novo && mesmaTurma(x.turma, l.turma);
                        })[0];
                        if (dono) { U.toast('O nº ' + novo + ' já é de ' + (dono.nome || 'outro aluno') + ' nesta prova.'); return; }
                        l.lista = novo;
                    }
                    if (campo && campo.tipo === 'questao') {
                        l.respostas[campo.q] = { valor: escolha, status: escolha ? 'marcada' : 'branca' };
                    }
                    if (campo && campo.tipo === 'codigo') {
                        l.codigoLido = (el.querySelector('#cod-rev').value || '').toUpperCase();
                        var aluno = alunoDe(p, l);
                        l.statusCodigo = MontarCodigo.conferir(aluno ? aluno.codigo : '', { texto: l.codigoLido });
                    }
                    l.alertas = (l.alertas || []).filter(function (a) {
                        if (campo && campo.tipo === 'questao') return a.campo !== 'q' + campo.q;
                        if (campo && campo.tipo === 'codigo') return a.tipo !== 'codigo';
                        if (campo && campo.tipo === 'numero') return a.tipo !== 'numero';
                        /* sem questão nem código em dúvida: o professor confirmou
                           quem é o aluno (QR fora da lista, ou sem a chave) */
                        return a.tipo !== 'codigo' && a.tipo !== 'aluno' && a.tipo !== 'chave';
                    });
                    l.revisar = pendenteAinda(l);
                    this.disabled = true;
                    if (!await gravar(l)) {
                        /* não gravou: a dúvida continua na fila */
                        Object.assign(l, antes);
                        this.disabled = false;
                        return;
                    }
                    acomp().leituras = null;
                    guardarLocal();
                    U.toast('Revisão salva.');
                    rotear();
                };
            }
        };
    };

    function pendenteAinda(l) {
        if (l.statusCodigo === 'ambiguo') return true;
        return Object.keys(l.respostas || {}).some(function (q) {
            var r = l.respostas[q];
            return r && (r.status === 'ambigua' || r.status === 'dupla');
        });
    }

    /* ---------- resultados ---------- */

    /* A ordem escolhida vale para a lista de alunos e para as provas da ficha,
       e fica guardada neste aparelho. */
    var ORDENS = [['nome', 'Ordem alfabética'], ['leitura', 'Ordem de leitura dos cartões'], ['maior', 'Maior nota primeiro'], ['menor', 'Menor nota primeiro']];
    function campoOrdem() {
        return '<label class="ordem"><span class="suave">Mostrar em</span><select class="campo" id="ordem">' + ORDENS.map(function (o) {
            return '<option value="' + o[0] + '"' + (o[0] === (st.ajustes.ordem || 'nome') ? ' selected' : '') + '>' + o[1] + '</option>';
        }).join('') + '</select></label>';
    }
    function ligarOrdem(el) {
        var campo = el.querySelector('#ordem');
        if (campo) campo.onchange = function () {
            st.ajustes.ordem = campo.value;
            rotear();
            document.getElementById('ordem').focus();
        };
    }

    telas.resultados = function (partes) {
        var pedida = decodeURIComponent(((st.consulta || '').split('prova=')[1] || '').split('&')[0]);
        if (pedida && st.provas.some(function (x) { return x.id === pedida; })) st.provaSel = pedida;
        var p = provaAtual();
        if (!p) return { html: '<p>Sem prova.</p>' };
        var turma = '';
        if ((st.consulta || '').indexOf('turma=') !== -1) turma = decodeURIComponent((st.consulta.split('turma=')[1] || '').split('&')[0]);
        var ls = leiturasDa(p.id).filter(function (l) { return !turma || (l.turma + '|' + l.sala) === turma; });
        var notas = ls.map(function (l) { return notaDe(l, p).nota; }).filter(function (n) { return n != null; });
        var media = notas.length ? notas.reduce(function (s, n) { return s + n; }, 0) / notas.length : null;
        var linhas = MaluAlunos.ordenar(ls, st.ajustes.ordem, function (l) {
            return { nome: nomeVisivel(p, l), lidoEm: l.lidoEm, nota: notaDe(l, p).nota };
        }).map(function (l) {
            var n = notaDe(l, p);
            var chip = '';
            if (comCodigo(p)) {
                if (l.statusCodigo === 'correto') chip = '<span class="chip">código certo</span>';
                else if (l.statusCodigo === 'ambiguo') chip = '<span class="chip laranja">código em revisão</span>';
                else if (l.statusCodigo === 'incorreto' || l.statusCodigo === 'em_branco') chip = '<span class="chip">' + esc(rotuloStatus(l.statusCodigo)) + '</span>';
            }
            if (MaluIdentificar.ehAvulsa(l)) chip = '<span class="chip laranja">avulsa</span>' + chip;
            return '<a class="aluno-item" href="#/aluno?id=' + encodeURIComponent(l.id) + '"><span><strong>' + esc(nomeVisivel(p, l)) + '</strong><br><span class="suave">lista ' + esc(l.lista) + ' · ' + esc(l.turma) + ' · ' + esc(textoNota(n)) + '</span></span><span class="nota">' + fmtNota(n) + '</span><span class="sub">' + chip + '</span></a>';
        }).join('');
        return {
            html: '<div class="pilha">' + topo('Resultados', esc(p.titulo), '#/prova') +
                abasResultados('resultados') +
                '<div class="cartao numeros"><span>Média <b>' + (media == null ? '—' : U.fmt(media)) + '</b></span><span>Lidos <b>' + ls.length + '</b></span>' +
                (comCodigo(p) ? '<span>Código certo <b>' + leiturasDa(p.id).filter(function (l) { return l.statusCodigo === 'correto'; }).length + '</b></span>' : '') + '</div>' +
                (ls.length > 1 ? campoOrdem() : '') +
                '<div class="lista">' + (linhas || '<p class="suave">Nenhum cartão lido ainda.</p>') + '</div></div>',
            montar: ligarOrdem
        };
    };

    function abasResultados(atual) {
        return '<div class="abas">' + [['resultados', 'Alunos'], ['turmas', 'Turmas'], ['series', 'Séries'], ['acompanhar', 'Andamento'], ['itens', 'Itens'], ['exportar', 'Exportar']].map(function (a) {
            return '<a href="#/' + a[0] + '"' + (a[0] === atual ? ' aria-current="page"' : '') + '>' + a[1] + '</a>';
        }).join('') + '</div>';
    }

    function linhaGrupo(r, destino) {
        var barras = MaluAnalise.DEGRAUS.map(function (d) {
            var q = r.distribuicao[d] || 0;
            return q ? '<span class="chip">' + d + ': ' + q + '</span>' : '';
        }).join(' ');
        var corpo = '<span><strong>' + esc(r.grupo) + '</strong><br><span class="suave">' + r.lidos + (r.lidos === 1 ? ' lido' : ' lidos') +
            ' · média de acertos ' + (r.acertosMedios == null ? '—' : U.fmt(r.acertosMedios)) + ' de ' + r.total +
            ' · mín. ' + (r.minimo == null ? '—' : U.fmt(r.minimo)) + ' · máx. ' + (r.maximo == null ? '—' : U.fmt(r.maximo)) +
            ' · ' + r.seisOuMais + ' com 6 ou mais</span><br>' + barras + '</span><span class="nota">' + (r.media == null ? '—' : U.fmt(r.media)) + '</span>';
        return destino ? '<a class="aluno-item" href="' + destino + '">' + corpo + '</a>' : '<div class="aluno-item">' + corpo + '</div>';
    }

    /* Resultados por turma e por série, com a mesma nota pela régua. */
    function telaGrupos(modo) {
        var p = provaAtual();
        if (!p) return { html: '<p>Sem prova.</p>' };
        /* A mesma avaliação tem uma prova por série: junta as provas do mesmo
           componente, ano e bimestre, para comparar turmas e séries. */
        var dig = function (v) { return String(v == null ? '' : v).replace(/\D/g, ''); };
        var irmas = st.provas.filter(function (x) {
            return x.componente === p.componente && String(x.ano || '') === String(p.ano || '') && dig(x.bimestre) === dig(p.bimestre);
        });
        if (irmas.indexOf(p) === -1) irmas.push(p);
        var provaPorId = {};
        var ls = [];
        irmas.forEach(function (x) {
            provaPorId[x.id] = x;
            leiturasDa(x.id).forEach(function (l) { ls.push(l); });
        });
        var porSerie = modo === 'series';
        var provaDe = function (l) { return provaPorId[l.provaId]; };
        var grupos = MaluAnalise.porGrupo(ls, provaDe, function (l) {
            return porSerie ? MaluAnalise.serieDe(l.turma) : String(l.turma || 'Sem turma');
        });
        var geral = MaluAnalise.resumoGrupo(ls, provaDe);
        var linhas = grupos.map(function (r) {
            var destino = null;
            if (!porSerie) {
                var ex = ls.filter(function (l) { return String(l.turma || 'Sem turma') === r.grupo; })[0];
                /* a lista de alunos abre a prova a que a turma pertence */
                if (ex) destino = '#/resultados?prova=' + encodeURIComponent(ex.provaId) + '&turma=' + encodeURIComponent(ex.turma + '|' + ex.sala);
            }
            return linhaGrupo(r, destino);
        }).join('');
        return {
            html: '<div class="pilha">' + topo(porSerie ? 'Resultados por série' : 'Resultados por turma', esc(p.titulo), '#/prova') +
                abasResultados(modo) +
                '<div class="cartao numeros"><span>Média geral <b>' + (geral.media == null ? '—' : U.fmt(geral.media)) + '</b></span><span>Lidos <b>' + geral.lidos + '</b></span>' +
                '<span>' + (porSerie ? 'Séries' : 'Turmas') + ' <b>' + grupos.length + '</b></span></div>' +
                '<div class="lista">' + (linhas || '<p class="suave">Nenhum cartão lido ainda.</p>') + '</div>' +
                '<p class="suave">Soma as ' + irmas.length + (irmas.length === 1 ? ' prova' : ' provas') + ' de ' + esc(p.componenteNome || p.componente) + ' deste bimestre. Os relatórios detalhados saem no Malu Presente.</p></div>'
        };
    }
    telas.turmas = function () { return telaGrupos('turmas'); };
    telas.series = function () { return telaGrupos('series'); };

    /* ---------- acompanhamento ao vivo ---------- */

    var ACOMP_MS = 20000;

    function acomp() {
        st.acomp = st.acomp || { periodo: '', dim: 'turma', area: '', tamanhos: {}, leituras: null, envios: null, atualizadoEm: null, fonteTotal: '' };
        return st.acomp;
    }

    /* O tamanho de cada turma: lista oficial do Presente; na demonstração,
       as cópias de cada prova. Só os números ficam guardados, não os nomes. */
    async function tamanhosDoAno(ano) {
        var a = acomp();
        if (a.tamanhos[ano]) return a.tamanhos[ano];
        if (st.modo !== 'conta' || !globalThis.MaluListas || !MaluListas.podePedir(st.perfil)) return null;
        try {
            var resp = await MaluNuvem.chamarPresente({ acao: 'listas', ano: String(ano || '') });
            var t = MaluAcompanhar.tamanhosDaLista(resp);
            if (Object.keys(t).length) a.tamanhos[ano] = t;
            return a.tamanhos[ano] || null;
        } catch (e) { return null; }
    }

    async function atualizarAcomp() {
        var a = acomp();
        if (st.modo === 'conta' && MaluNuvem.obter()) {
            var ids = st.provas.map(function (p) { return p.id; });
            if (ids.length) {
                var cli = MaluNuvem.obter();
                var resp = await MaluNuvem.todasAsLinhas(function () {
                    return cli.from('corretor_leituras')
                        .select('id,prova_id,copia_id,turma,sala,lista,alertas,status_codigo,lido_em,nome_lista')
                        .in('prova_id', ids);
                });
                if (!resp.error) a.leituras = (resp.data || []).map(MaluNuvem.linhaParaLeitura);
                a.envios = await MaluNuvem.enviosDasProvas(ids);
            }
        }
        a.atualizadoEm = new Date();
    }

    function segmentosBarra(g) {
        var total = g.semTotal && !g.esperado ? g.lidas : g.total;
        var pc = function (n) { return total ? (n / total * 100) : 0; };
        var partes = [
            ['ok', g.corrigidas, 'corrigidas'],
            ['rev', g.revisao, 'em revisão'],
            ['falta', g.faltam, 'faltam']
        ].filter(function (s) { return s[1] > 0; });
        return partes.map(function (s) {
            return '<i class="seg ' + s[0] + '" style="width:' + pc(s[1]).toFixed(2) + '%" title="' + esc(g.rotulo) + ': ' + s[1] + ' ' + s[2] + '"></i>';
        }).join('');
    }

    function graficoBarras(grupos) {
        if (!grupos.length) return '<p class="suave">Nenhuma turma nesta seleção.</p>';
        return '<div class="acomp-barras" role="list">' + grupos.map(function (g) {
            var desc = g.corrigidas + ' corrigidas, ' + g.revisao + ' em revisão' + (g.semTotal ? ', total da turma desconhecido' : ', ' + g.faltam + ' faltam');
            var direita = g.semTotal && !g.esperado ? g.lidas + ' lidas' : g.corrigidas + '/' + g.total + ' · <b>' + g.pct + '%</b>';
            return '<div class="acomp-linha" role="listitem" aria-label="' + esc(g.rotulo + ': ' + desc) + '">' +
                '<span class="acomp-rot">' + esc(g.rotulo) + '</span>' +
                '<span class="acomp-trilho">' + segmentosBarra(g) + '</span>' +
                '<span class="acomp-num">' + direita + (g.revisao ? '<br><span class="acomp-rev">' + g.revisao + ' em revisão</span>' : '') + '</span></div>';
        }).join('') + '</div>';
    }

    function mapaCalor(cs) {
        var g = MaluAcompanhar.grade(cs);
        if (!g.linhas.length || g.areas.length < 2) return '';
        var cab = '<tr><th scope="col">Turma</th>' + g.areas.map(function (a) { return '<th scope="col">' + esc(a.chave) + '</th>'; }).join('') + '</tr>';
        var corpo = g.linhas.map(function (l) {
            return '<tr><th scope="row">' + esc(l.rotulo) + '</th>' + l.celulas.map(function (c, i) {
                if (!c) return '<td class="vazio" title="Sem prova desta área para a turma">—</td>';
                var pct = MaluAcompanhar.pctCelula(c);
                var desconhecido = c.esperado == null;
                var tom = desconhecido ? 0 : Math.max(6, pct);
                var titulo = l.rotulo + ' · ' + g.areas[i].rotulo + ': ' + c.corrigidas + ' corrigidas, ' + c.revisao + ' em revisão' + (desconhecido ? '' : ', ' + c.faltam + ' faltam');
                return '<td style="--p:' + tom + '%" class="' + (pct >= 60 && !desconhecido ? 'escuro' : '') + '" title="' + esc(titulo) + '">' +
                    (desconhecido ? c.lidas + ' lidas' : '<b>' + pct + '%</b><br><small>' + c.corrigidas + '/' + (c.lidas + c.faltam) + '</small>') +
                    (c.revisao ? '<span class="ponto-rev" aria-label="' + c.revisao + ' em revisão">' + c.revisao + '</span>' : '') + '</td>';
            }).join('') + '</tr>';
        }).join('');
        return '<section class="cartao"><h2>Turma × área</h2><p class="suave">Parte de cada turma já corrigida em cada área. Mais escuro, mais perto do fim. O número laranja é o que está em revisão.</p>' +
            '<div class="acomp-calor-rolar"><table class="acomp-calor">' + cab + corpo + '</table></div>' +
            '<p class="suave legenda-areas">' + g.areas.map(function (a) { return '<b>' + esc(a.chave) + '</b> ' + esc(a.rotulo); }).join(' · ') + '</p></section>';
    }

    function tabelaAcomp(grupos, nomeDim) {
        return '<details class="cartao"><summary>Ver como tabela</summary><div class="acomp-calor-rolar"><table class="tabela-simples">' +
            '<tr><th scope="col">' + nomeDim + '</th><th scope="col">Corrigidas</th><th scope="col">Em revisão</th><th scope="col">Faltam</th><th scope="col">Total</th><th scope="col">Concluído</th></tr>' +
            grupos.map(function (g) {
                return '<tr><th scope="row">' + esc(g.rotulo) + '</th><td>' + g.corrigidas + '</td><td>' + g.revisao + '</td><td>' + (g.semTotal ? '?' : g.faltam) + '</td><td>' + (g.semTotal ? '?' : g.total) + '</td><td>' + (g.semTotal ? '—' : g.pct + '%') + '</td></tr>';
            }).join('') + '</table></div></details>';
    }

    function corpoAcomp() {
        var a = acomp();
        var ps = MaluAcompanhar.periodos(st.provas);
        if (!a.periodo || !ps.some(function (x) { return x.chave === a.periodo; })) a.periodo = ps[0] ? ps[0].chave : '';
        var ano = a.periodo.split('|')[0];
        var cs = MaluAcompanhar.celulas({
            provas: st.provas,
            leituras: a.leituras || st.leituras,
            envios: a.envios || st.envios,
            tamanhos: a.tamanhos[ano] || {},
            periodo: a.periodo
        });
        if (a.area && !MaluAcompanhar.areasDoPeriodo(st.provas, a.periodo).some(function (g) { return g.chave === a.area; })) a.area = '';
        var filtradas = cs.filter(function (c) { return !a.area || c.area === a.area; });
        var r = MaluAcompanhar.resumo(filtradas);
        var grupos = MaluAcompanhar.agrupar(filtradas, a.dim);
        var nomeDim = { turma: 'Turma', serie: 'Série', area: 'Área' }[a.dim];
        var fonte = a.tamanhos[ano] ? 'O total de cada turma vem da lista oficial do Malu Presente.'
            : (st.modo === 'demo' ? 'Na demonstração, o total de cada turma é o número de cópias da prova.'
                : 'Sem a lista oficial, vale o número de cópias impressas. Onde não há nenhum dos dois, conta só o que já foi lido.');
        var hora = a.atualizadoEm ? a.atualizadoEm.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
        var totalTxt = r.semTotal && !r.esperado ? '—' : (r.total ? r.pct + '%' : '0%');
        return '<div class="cartao numeros acomp-kpi">' +
            '<span>Concluído <b>' + totalTxt + '</b></span>' +
            '<span><i class="marca ok"></i>Corrigidas <b>' + r.corrigidas + '</b></span>' +
            '<span><i class="marca rev"></i>Em revisão <b>' + r.revisao + '</b></span>' +
            '<span><i class="marca falta"></i>Faltam <b>' + (r.semTotal && !r.esperado ? '?' : r.faltam) + '</b></span></div>' +
            '<section class="cartao"><div class="linha entre"><h2>Por ' + nomeDim.toLowerCase() + (a.area ? ' · ' + esc(MaluAcompanhar.AREAS[a.area] || a.area) : '') + '</h2>' +
            '<span class="ao-vivo" title="Atualiza sozinho a cada 20 segundos"><i></i>ao vivo · ' + hora + '</span></div>' +
            '<div class="legenda-acomp" aria-hidden="true"><span><i class="marca ok"></i>Corrigidas</span><span><i class="marca rev"></i>Em revisão</span><span><i class="marca falta"></i>Faltam</span></div>' +
            graficoBarras(grupos) + '</section>' +
            (a.area ? '' : mapaCalor(cs)) +
            tabelaAcomp(grupos, nomeDim) +
            '<p class="suave">"Corrigida" é a folha lida sem dúvida. "Em revisão" é a folha lida que ainda precisa de alguém olhar na aba Revisar. ' + fonte + '</p>';
    }

    telas.acompanhar = function () {
        var a = acomp();
        var ps = MaluAcompanhar.periodos(st.provas);
        if (!a.periodo || !ps.some(function (x) { return x.chave === a.periodo; })) a.periodo = ps[0] ? ps[0].chave : '';
        if (!ps.length) return { html: '<div class="pilha">' + topo('Acompanhar correções', '', '#/inicio') + '<p class="suave">Nenhuma prova travada.</p></div>' };
        var areas = MaluAcompanhar.areasDoPeriodo(st.provas, a.periodo);
        var opPer = ps.map(function (x) { return '<option value="' + esc(x.chave) + '"' + (x.chave === a.periodo ? ' selected' : '') + '>' + esc(x.rotulo) + '</option>'; }).join('');
        var opArea = '<option value="">Todas as áreas</option>' + areas.map(function (g) {
            return '<option value="' + esc(g.chave) + '"' + (g.chave === a.area ? ' selected' : '') + '>' + esc(g.rotulo) + '</option>';
        }).join('');
        var abas = [['turma', 'Turma'], ['serie', 'Série'], ['area', 'Área']].map(function (d) {
            return '<button type="button" class="aba-btn" data-dim="' + d[0] + '"' + (a.dim === d[0] ? ' aria-pressed="true"' : ' aria-pressed="false"') + '>' + d[1] + '</button>';
        }).join('');
        return {
            html: '<div class="pilha">' + topo('Acompanhar correções', 'Quanto de cada turma, série e área já foi corrigido', '#/inicio') +
                abasResultados('acompanhar') +
                '<div class="acomp-filtros"><label><span class="so-leitor">Bimestre</span><select class="campo" id="acomp-periodo">' + opPer + '</select></label>' +
                '<label><span class="so-leitor">Área</span><select class="campo" id="acomp-area">' + opArea + '</select></label>' +
                '<div class="grupo-abas" role="group" aria-label="Agrupar por">' + abas + '</div></div>' +
                '<div id="acomp-corpo" aria-live="off">' + corpoAcomp() + '</div></div>',
            montar: function (el) {
                var corpo = el.querySelector('#acomp-corpo');
                function redesenhar() { if (document.body.contains(corpo)) corpo.innerHTML = corpoAcomp(); }
                async function puxar() {
                    var ano = a.periodo.split('|')[0];
                    await Promise.all([atualizarAcomp(), tamanhosDoAno(ano)]).catch(function () {});
                    redesenhar();
                }
                el.querySelector('#acomp-periodo').onchange = function (e) { a.periodo = e.target.value; a.area = ''; rotear(); };
                el.querySelector('#acomp-area').onchange = function (e) { a.area = e.target.value; redesenhar(); };
                el.querySelectorAll('[data-dim]').forEach(function (b) {
                    b.onclick = function () {
                        a.dim = b.getAttribute('data-dim');
                        el.querySelectorAll('[data-dim]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
                        redesenhar();
                    };
                });
                clearInterval(telas.acompanhar.relogio);
                puxar();
                telas.acompanhar.relogio = setInterval(function () {
                    if (!document.body.contains(corpo)) { clearInterval(telas.acompanhar.relogio); return; }
                    if (document.hidden) return;
                    puxar();
                }, ACOMP_MS);
            }
        };
    };

    telas.aluno = function () {
        var id = decodeURIComponent(((st.consulta || '').split('id=')[1] || '').split('&')[0]);
        var l = st.leituras.filter(function (x) { return x.id === id; })[0];
        var p = l && st.provas.filter(function (x) { return x.id === l.provaId; })[0];
        if (!l || !p) return { html: topo('Aluno', '', '#/resultados') + '<p>Leitura não encontrada.</p>' };
        var n = notaDe(l, p);
        var dono = MaluAlunos.daLeitura(alunosComProva(), l.id);
        var daFicha = consultaDe('ficha') === '1';
        var duvidas = 0;
        var grade = Object.keys(p.gabarito).map(function (q) {
            var r = (l.respostas || {})[q] || {};
            var ok = r.status === 'marcada' && r.valor === p.gabarito[q];
            /* dupla ou fraca não é erro: é dúvida, e fica em laranja até alguém revisar */
            if (r.status === 'dupla' || r.status === 'ambigua') {
                duvidas++;
                var rot = r.status === 'dupla' ? 'dupla ' + String(r.valor || '').split('').join('/') : (r.valor ? r.valor + '?' : '?');
                return '<div class="duvida"><b>' + q + '</b>' + esc(rot) + '</div>';
            }
            return '<div class="' + (ok ? 'ok' : 'erra') + '"><b>' + q + '</b>' + esc(r.valor || 'em branco') + '</div>';
        }).join('');
        var avisoDuvida = '';
        if (duvidas) avisoDuvida = '<p class="aviso-duvida">' + duvidas + (duvidas === 1 ? ' questão com dúvida' : ' questões com dúvida') +
            ' (em laranja). A nota só vale depois de revisar em Revisar.</p>' + grade;
        var foto = l.imagemExpira && Date.parse(l.imagemExpira) > Date.now() ? '<p class="suave">Foto disponível até ' + U.dataBR(l.imagemExpira) + '. Depois disso é preciso fotografar de novo para reler.</p>' : '<p class="suave">Sem foto guardada. Para reler, fotografe o cartão de novo.</p>';
        var cod = '';
        if (l.codigoProva) {
            cod = '<p>Código da prova: <span class="codigo-leitura">' + esc(l.codigoProva) + '</span></p>' + cod;
        }
        if (MaluIdentificar.ehAvulsa(l)) {
            cod = '<p class="aviso">' + ic('alerta') + '<span>Prova avulsa: a folha não tinha QR e o aluno foi escolhido à mão por quem corrigiu. Não há código de verificação a conferir.</span></p>' + cod;
        } else if (comCodigo(p)) {
            cod += '<p>Código esperado: <span class="codigo-leitura">' + esc((alunoDe(p, l) || {}).codigo || '') + '</span></p>' +
                '<p>Código lido: <span class="codigo-leitura">' + esc(l.codigoLido || '—') + '</span></p>';
            cod += '<p class="suave">O código não muda a nota: ela é só a da régua.</p>';
        }
        return {
            html: '<div class="pilha">' + topo(esc(nomeVisivel(p, l)), esc(l.turma) + ' · lista ' + esc(l.lista) + ' · ' + esc(p.titulo), daFicha && dono ? linkEstudante(dono) : '#/resultados') +
                (dono && !daFicha ? '<a class="btn" href="' + linkEstudante(dono) + '">' + ic('pessoa', 20) + ' Todas as provas deste aluno</a>' : '') +
                '<div class="cartao"><p class="nota" style="font-size:2rem;color:var(--verde-esc)">' + fmtNota(n) + '</p>' +
                '<p><b>Pontos da prova:</b> ' + (n.acertos || 0) + ' de ' + (n.total || 0) + ' acertos</p>' +
                '<p><b>Nota pela régua:</b> ' + U.fmt(n.base == null ? 0 : n.base) + esc(faixaTexto(n, false)) +
                '</p>' +
                cod + foto + avisoDuvida + '<div class="q-grade">' + grade + '</div></div></div>'
        };
    };

    /* ---------- busca e ficha do estudante ---------- */

    var caixaBusca = document.getElementById('busca');
    var campoBusca = document.getElementById('busca-campo');
    var listaBusca = document.getElementById('busca-lista');
    var avisoBusca = document.getElementById('busca-aviso');
    var MAX_BUSCA = 20;
    /* refeita a cada tela e a cada vez que a pessoa entra no campo */
    var alunosBusca = null;

    function alunosComProva() {
        return MaluAlunos.listar({ provas: st.provas, leituras: st.leituras, nomeDe: nomeVisivel });
    }
    function linkEstudante(a) { return '#/estudante?id=' + encodeURIComponent(a.ids[0]); }
    function plural(n, um, varios) { return n + ' ' + (n === 1 ? um : varios); }

    function fecharBusca() { listaBusca.hidden = true; avisoBusca.textContent = ''; }
    function limparBusca() { campoBusca.value = ''; listaBusca.innerHTML = ''; fecharBusca(); }

    function procurar() {
        if (!campoBusca.value.trim()) { fecharBusca(); return; }
        alunosBusca = alunosBusca || alunosComProva();
        var res = MaluAlunos.buscar(alunosBusca, campoBusca.value);
        listaBusca.innerHTML = res.slice(0, MAX_BUSCA).map(function (a) {
            return '<li><a href="' + linkEstudante(a) + '"><strong>' + esc(a.nome) + '</strong><span class="suave">' + esc(a.rotuloTurma) +
                (a.lista == null || a.lista === '' ? '' : ' · nº ' + esc(a.lista)) + ' · ' + plural(a.folhas.length, 'prova', 'provas') + '</span></a></li>';
        }).join('');
        listaBusca.hidden = !res.length;
        avisoBusca.textContent = !res.length ? 'Nenhum aluno com esse nome nos cartões lidos.' :
            (res.length > MAX_BUSCA ? 'Mostrando ' + MAX_BUSCA + ' de ' + res.length + '. Digite mais letras.' : '');
    }

    campoBusca.addEventListener('focus', function () { alunosBusca = null; procurar(); });
    campoBusca.addEventListener('input', procurar);
    campoBusca.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') limparBusca();
        if (e.key === 'Enter' && !listaBusca.hidden) listaBusca.querySelector('a').click();
    });
    listaBusca.addEventListener('click', function (e) {
        /* a tela pode já ser a desse aluno: aí o endereço não muda e só a lista fecha */
        if (e.target.closest('a')) { fecharBusca(); campoBusca.value = ''; campoBusca.blur(); }
    });
    document.addEventListener('click', function (e) { if (!caixaBusca.contains(e.target)) fecharBusca(); });

    telas.estudante = function () {
        var a = MaluAlunos.daLeitura(alunosComProva(), consultaDe('id'));
        if (!a) return { html: topo('Aluno', '', '#/inicio') + '<p>Aluno não encontrado nos cartões lidos.</p>' };
        var f = MaluAlunos.ficha(a);
        var r = f.resumo;
        var nota = function (v) { return v == null ? '—' : U.fmt(v); };
        var blocos = f.periodos.map(function (per) {
            var feitas = MaluAlunos.ordenar(per.provas, st.ajustes.ordem, function (x) {
                return { nome: x.prova.componenteNome || x.prova.componente, lidoEm: x.leitura.lidoEm, nota: x.revisao ? null : x.nota.nota };
            }).map(function (x) {
                var l = x.leitura;
                var chips = (x.revisao ? '<span class="chip laranja">em revisão</span>' : '') +
                    (MaluIdentificar.ehAvulsa(l) ? '<span class="chip laranja">avulsa</span>' : '') +
                    (l.lidoEm ? '<span class="suave">Cartão lido em ' + U.dataBR(l.lidoEm) + '</span>' : '');
                return '<a class="aluno-item" href="#/aluno?id=' + encodeURIComponent(l.id) + '&ficha=1"><span><strong>' + esc(x.prova.componenteNome || x.prova.componente) + '</strong><br>' +
                    '<span class="suave">' + esc(x.prova.titulo) + ' · ' + (x.revisao ? 'a nota sai depois da revisão' : esc(textoNota(x.nota))) + '</span></span>' +
                    '<span class="nota">' + (x.revisao ? '—' : fmtNota(x.nota)) + '</span><span class="sub">' + chips + '</span></a>';
            }).join('');
            var faltam = per.semCartao.map(function (p) {
                return '<div class="aluno-item"><span><strong>' + esc(p.componenteNome || p.componente) + '</strong><br><span class="suave">' + esc(p.titulo) + '</span></span>' +
                    '<span class="chip neutro">sem cartão lido</span></div>';
            }).join('');
            return '<section class="pilha"><div class="linha entre"><h2>' + esc(per.rotulo) + '</h2><span class="suave">Média ' + nota(per.resumo.media) + '</span></div>' +
                '<div class="lista">' + feitas + faltam + '</div></section>';
        }).join('');
        var falta = a.semCartao.length;
        return {
            html: '<div class="pilha">' + topo(esc(a.nome), 'Turma ' + esc(a.rotuloTurma) + (a.lista == null || a.lista === '' ? '' : ' · nº ' + esc(a.lista) + ' da lista') + (a.ano ? ' · ' + esc(a.ano) : ''), '#/inicio') +
                '<div class="cartao numeros"><span>Provas <b>' + r.lidas + '</b></span><span>Média <b>' + nota(r.media) + '</b></span>' +
                '<span>Maior <b>' + nota(r.maior) + '</b></span><span>Menor <b>' + nota(r.menor) + '</b></span>' +
                '<span>Com 6 ou mais <b>' + r.seis + ' de ' + r.comNota + '</b></span>' +
                (r.revisao ? '<span>Em revisão <b>' + r.revisao + '</b></span>' : '') + '</div>' +
                (r.lidas > 1 ? campoOrdem() : '') + blocos +
                (falta ? '<p class="suave">“Sem cartão lido” é prova que a turma já tem corrigida e em que não há cartão deste aluno: pode ter faltado, ou a folha ainda não foi lida.</p>' : '') +
                '<p class="suave">Toque em uma prova para ver questão por questão. Aparecem só as provas que a sua conta pode ver.' + (r.revisao ? ' Prova em revisão não entra na média.' : '') + '</p></div>',
            montar: ligarOrdem
        };
    };

    telas.itens = function () {
        var p = provaAtual();
        var lista = MaluAnalise.itens(leiturasDa(p.id), p.gabarito);
        /* cada item diz de que prova é: área e série (a mesma avaliação tem uma prova por série) */
        var origem = esc(p.componenteNome || p.componente || '') + ' · ' + esc(p.serie) + 'ª série';
        var cards = lista.map(function (it) {
            var dist = 'ABCDE'.split('').map(function (L) {
                var qtd = it.distratores[L] || 0;
                var max = Math.max(1, it.acertos + (it.distratores.branco || 0));
                return '<div class="dist-linha' + (L === it.gabarito ? ' gab' : '') + '"><b>' + L + '</b><span class="b"><i style="width:' + Math.round(qtd / (leiturasDa(p.id).length || 1) * 100) + '%"></i></span><span>' + qtd + '</span></div>';
            }).join('');
            return '<article class="item-q' + (it.alerta ? ' alerta' : '') + '"><div class="linha entre"><h3>Questão ' + it.questao + '</h3><span class="chip">' + esc(it.faixa) + '</span></div>' +
                '<p class="suave"><b>' + origem + '</b></p>' +
                '<p class="suave">Gabarito ' + it.gabarito + ' · acerto ' + Math.round(it.proporcao * 100) + '%' +
                (it.discriminacao == null ? '' : ' · discriminação ' + String(it.discriminacao).replace('.', ',')) + '</p>' +
                (it.alerta ? '<p>Esta questão separa ao contrário: quem vai bem na prova erra mais ela. Vale conferir a chave.</p>' : '') +
                '<div class="dist">' + dist + '</div></article>';
        }).join('');
        return { html: '<div class="pilha">' + topo('Análise dos itens', esc(p.titulo) + ' · ' + origem, '#/resultados') +
            abasResultados('itens') + cards + '</div>' };
    };

    function rotuloStatus(s) {
        return { incorreto: 'código errado', em_branco: 'código em branco', ambiguo: 'em revisão', correto: 'certo' }[s] || s || '';
    }

    telas.lista = function () {
        var p = provaAtual();
        if (!p) return { html: topo('Lista', '', '#/inicio') + '<p>Não há prova.</p>' };
        if (!globalThis.MaluListas || !MaluListas.podePedir(st.perfil)) {
            return {
                html: '<div class="pilha">' + topo('Lista do Malu Presente', esc(p.titulo), '#/prova') +
                    '<div class="aviso">' + ic('alerta') + '<span>' + esc(MaluListas.mensagemRecusa(st.perfil)) + '</span></div></div>'
            };
        }
        st.listas = st.listas || {};
        st.rascunhoLista = st.rascunhoLista || {};
        var oficial = st.listas[p.id];
        var texto = st.rascunhoLista[p.id] != null ? st.rascunhoLista[p.id] : (oficial ? MaluListas.textoDaLista(oficial) : '');
        var mudancas = oficial ? MaluListas.diferencas(oficial, MaluListas.lerTexto(texto)) : [];
        return {
            html: '<div class="pilha">' + topo('Puxar lista do Malu Presente', esc(p.titulo), '#/prova') +
                '<p class="suave">O número 7 daqui é o mesmo aluno do Identificador e do Montador. Os nomes ficam só neste navegador. Ajuste a lista se precisar: vale nesta prova agora. A lista oficial só muda se a secretaria aceitar a sugestão.</p>' +
                '<p class="aviso" id="aviso-lista"' + (oficial ? '' : ' hidden') + '>' + (oficial ? 'Lista nesta tela. Ela não foi gravada no servidor.' : '') + '</p>' +
                '<button class="btn primario grande" type="button" id="puxar-lista">' + ic('baixar') + ' Puxar do Malu Presente</button>' +
                '<label class="rotulo" for="texto-lista">Lista desta prova</label>' +
                '<textarea class="campo" id="texto-lista" rows="10" spellcheck="false">' + esc(texto) + '</textarea>' +
                '<button class="btn grande" type="button" id="usar-lista">Usar nesta prova</button>' +
                '<button class="btn laranja grande" type="button" id="sugerir-lista"' + (mudancas.length ? '' : ' hidden') + '>Enviar estas mudanças como sugestão para a secretaria</button></div>',
            montar: function (el) {
                var caixa = el.querySelector('#aviso-lista');
                var area = el.querySelector('#texto-lista');
                function aviso(msg) { caixa.hidden = !msg; caixa.textContent = msg || ''; }
                function sincronizar() {
                    st.rascunhoLista[p.id] = area.value;
                    var tem = oficial && MaluListas.diferencas(oficial, MaluListas.lerTexto(area.value)).length;
                    el.querySelector('#sugerir-lista').hidden = !tem;
                }
                area.addEventListener('input', sincronizar);
                el.querySelector('#puxar-lista').onclick = async function () {
                    var botao = el.querySelector('#puxar-lista');
                    botao.disabled = true;
                    try {
                        var filtro = (p.alunos || []).map(function (a) { return a.turma; });
                        var resposta;
                        if (st.modo === 'demo') {
                            resposta = MaluListas.simular({ ano: p.ano || '2026' });
                            aviso('Demonstração com estudantes fictícios. Nada foi pedido ao Malu Presente.');
                        } else {
                            resposta = await MaluNuvem.chamarPresente({ acao: 'listas', ano: String(p.ano || '') });
                            aviso('Lista puxada. Os nomes ficam só neste navegador.');
                        }
                        var textoNovo = MaluListas.textoDaLista(resposta, filtro);
                        oficial = MaluListas.pacoteAtivo({ ano: resposta.ano, turmas: (resposta.turmas || []).filter(function (t) {
                            return !filtro.length || filtro.map(MaluListas.turmaCurta).indexOf(MaluListas.turmaCurta(t.turma)) !== -1;
                        }) });
                        st.listas[p.id] = oficial;
                        area.value = textoNovo;
                        st.rascunhoLista[p.id] = textoNovo;
                        sincronizar();
                    } catch (falha) {
                        aviso(falha.message || 'Não consegui puxar a lista.');
                    } finally {
                        botao.disabled = false;
                    }
                };
                el.querySelector('#usar-lista').onclick = function () {
                    aplicarListaNaProva(p, area.value);
                    U.toast('Lista aplicada nesta prova, só neste navegador.');
                };
                el.querySelector('#sugerir-lista').onclick = async function () {
                    var mud = MaluListas.diferencas(oficial, MaluListas.lerTexto(area.value));
                    var grupos = MaluListas.agrupar(p.ano || (oficial && oficial.ano), mud);
                    if (st.modo === 'demo') {
                        aplicarListaNaProva(p, area.value);
                        oficial = MaluListas.lerTexto(area.value);
                        st.listas[p.id] = oficial;
                        sincronizar();
                        aviso('Nesta demonstração a sugestão não sai do aparelho. Com a conta, a secretaria recebe e decide se aceita.');
                        return;
                    }
                    try {
                        var resp = await MaluNuvem.chamarPresente({ acao: 'sugestoes', ano: String(p.ano || ''), grupos: grupos });
                        aplicarListaNaProva(p, area.value);
                        oficial = MaluListas.lerTexto(area.value);
                        st.listas[p.id] = oficial;
                        sincronizar();
                        aviso('Sugestão enviada (' + (resp.enviadas || mud.length) + '). Ela só vale na lista oficial depois que a secretaria aceitar. Nesta prova, a lista nova já vale.');
                    } catch (falha) {
                        aviso(falha.message || 'Não consegui enviar a sugestão.');
                    }
                };
            }
        };
    };

    function aplicarListaNaProva(p, texto) {
        var lido = MaluListas.lerTexto(texto);
        if (!lido.turmas.length) return;
        var tocadas = {};
        lido.turmas.forEach(function (t) { tocadas[t.turma] = true; });
        var salaDe = {};
        var nomeTurma = {};
        (p.alunos || []).forEach(function (a) {
            var c = MaluListas.turmaCurta(a.turma);
            salaDe[c] = a.sala || salaDe[c] || '';
            nomeTurma[c] = a.turma;
        });
        var novos = [];
        lido.turmas.forEach(function (t) {
            var turma = nomeTurma[t.turma] || MaluListas.turmaPresente(t.turma);
            var sala = salaDe[t.turma] || '';
            t.alunos.forEach(function (a) {
                novos.push({
                    id: p.id + ':' + t.turma + ':' + a.numero,
                    nome: a.nome,
                    turma: turma,
                    sala: sala,
                    lista: a.numero,
                    copiaId: turma + '-' + String(a.numero).padStart(2, '0')
                });
            });
        });
        var mantidos = (p.alunos || []).filter(function (a) { return !tocadas[MaluListas.turmaCurta(a.turma)]; });
        p.alunos = mantidos.concat(novos);
    }

    telas.presente = function () {
        var id = consultaDe('prova');
        if (id) st.provaSel = id;
        var p = provaAtual();
        if (!p) return { html: topo('Malu Presente', '', '#/inicio') + '<p>Não há prova fechada.</p>' };
        if (!podeEnviarPresente(p)) {
            return {
                html: '<div class="pilha">' + topo('Malu Presente', esc(p.titulo), '#/prova') +
                    '<div class="aviso">' + ic('alerta') + '<span>' + esc(MaluPresente.mensagemRecusa(st.perfil, p)) + ' A administração do Malu Presente revisa e aprova antes de os pais verem.</span></div></div>'
            };
        }
        var pacote = MaluPresente.resumo(p, leiturasDa(p.id));
        var ultimo = enviosDa(p.id)[0];
        var motivo = MaluPresente.motivoReenvio(ultimo && ultimo.ok ? ultimo.assinatura : '', pacote.notas);
        var turmas = pacote.turmas.map(function (t) {
            return '<li><strong>' + esc(t.turma) + '</strong> · ' + t.notas + (t.notas === 1 ? ' nota' : ' notas') + '</li>';
        }).join('');
        var aviso = '';
        if (pacote.bloqueado) {
            aviso = '<div class="aviso erro">' + ic('alerta') + '<span>Há ' + pacote.pendentes + (pacote.pendentes === 1 ? ' leitura' : ' leituras') + ' na revisão. O envio fica bloqueado até você resolver essa fila.</span></div>';
        } else if (motivo === 'correcoes') {
            aviso = '<div class="aviso">' + ic('alerta') + '<span>Há correção desde o último envio. Pode enviar de novo.</span></div>';
        } else if (motivo === null) {
            aviso = '<p class="suave">Estas notas já foram enviadas. Envie de novo se corrigir uma nota.</p>';
        }
        var historico = enviosDa(p.id).map(function (e) {
            var fora = (e.semCorrespondencia || []).map(function (s) {
                return '<li>Turma ' + esc(s.turma) + ', lista ' + esc(s.lista) + '</li>';
            }).join('');
            return '<article class="cartao"><div class="linha entre"><h3>' + (e.ok ? 'Enviado' : 'Não enviado') + '</h3><span class="chip' + (e.ok ? '' : ' erro') + '">' + esc(U.dataBR(e.enviadoEm)) + '</span></div>' +
                '<p class="suave">' + esc(e.enviadoPorNome || '') + '</p><p class="suave" style="word-break:break-all">Lote ' + esc(e.loteId) + '</p>' +
                '<p>' + (e.recebidas == null ? '—' : e.recebidas) + ' nota(s) recebidas.</p>' +
                (e.erro ? '<p class="aviso erro">' + esc(e.erro) + '</p>' : '') +
                (fora ? '<p><strong>Sem correspondência no Malu Presente</strong></p><ul>' + fora + '</ul><p class="suave">Confira a turma e o número da lista. O nome do estudante não sai daqui.</p>' : '') +
                '</article>';
        }).join('');
        var pode = !pacote.bloqueado && motivo !== null && pacote.quantidade > 0;
        return {
            html: '<div class="pilha">' + topo('Enviar notas para o Malu Presente', esc(p.titulo), '#/prova') +
                '<p class="suave">Vão turma, número da lista e a nota pela régua do Guia. Não vão nome, resposta, código nem foto. A administração do Malu Presente revisa e aprova antes de os pais verem.</p>' +
                aviso +
                '<section class="cartao"><h2>Resumo</h2><ul>' + (turmas || '<li>Nenhuma nota pronta.</li>') + '</ul>' +
                '<p><strong>' + pacote.quantidade + '</strong> ' + (pacote.quantidade === 1 ? 'nota pronta' : 'notas prontas') + '.</p></section>' +
                '<button class="btn primario grande" type="button" id="enviar-presente"' + (pode ? '' : ' disabled') + '>' + ic('enviar') +
                (ultimo && ultimo.ok ? ' Enviar de novo' : ' Enviar notas para o Malu Presente') + '</button>' +
                (historico ? '<h2>Envios</h2>' + historico : '') +
                '</div>',
            montar: function (el) {
                var botao = el.querySelector('#enviar-presente');
                if (!botao) return;
                botao.onclick = function () {
                    var atual = MaluPresente.resumo(p, leiturasDa(p.id));
                    if (atual.bloqueado || !atual.notas.length) return;
                    var linhas = atual.turmas.map(function (t) {
                        return '<li>' + esc(t.turma) + ' · ' + t.notas + (t.notas === 1 ? ' nota' : ' notas') + '</li>';
                    }).join('');
                    U.folha('Confirmar envio',
                        '<p>Enviar <strong>' + atual.quantidade + '</strong> ' + (atual.quantidade === 1 ? 'nota' : 'notas') + ' de ' + esc(p.titulo) + '?</p><ul>' + linhas + '</ul>' +
                        '<p class="suave">A nota é só a da régua do Guia: o código de verificação não soma nem tira.</p>' +
                        '<button class="btn primario grande" type="button" id="confirmar-presente">Enviar agora</button>',
                        function (f) {
                            f.querySelector('#confirmar-presente').onclick = async function () {
                                var btn = f.querySelector('#confirmar-presente');
                                btn.disabled = true;
                                try {
                                    var resp;
                                    if (st.modo === 'demo') {
                                        resp = MaluPresente.simular(atual, '77777777-7777-4777-8777-777777777777').body;
                                    } else {
                                        resp = await MaluNuvem.enviarPresente(p.id);
                                    }
                                    st.envios.unshift({
                                        provaId: p.id,
                                        loteId: resp.lote_id,
                                        enviadoPorNome: st.perfil.nome,
                                        enviadoEm: new Date().toISOString(),
                                        recebidas: resp.recebidas,
                                        semCorrespondencia: resp.sem_correspondencia || [],
                                        assinatura: resp.assinatura || MaluPresente.assinatura(atual.notas),
                                        ok: true,
                                        erro: null
                                    });
                                    U.fecharFolha();
                                    var fora = (resp.sem_correspondencia || []).length;
                                    U.toast(fora ? 'Enviado. ' + fora + ' sem correspondência.' : 'Notas enviadas ao Malu Presente.');
                                    rotear();
                                } catch (falha) {
                                    btn.disabled = false;
                                    U.toast(falha.message || 'Não consegui enviar.');
                                }
                            };
                        });
                };
            }
        };
    };

    /* A biblioteca do PDF só é baixada quando alguém exporta. */
    function carregarJsPDF() {
        if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
        return new Promise(function (ok, falha) {
            var sc = document.createElement('script');
            sc.src = 'vendor/jspdf.umd.min.js';
            sc.onload = function () { ok(window.jspdf.jsPDF); };
            sc.onerror = function () { sc.remove(); falha(new Error('Não consegui baixar o gerador de PDF.')); };
            document.head.appendChild(sc);
        });
    }

    function opcoes(lista) {
        return lista.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(o[1]) + '</option>'; }).join('');
    }

    function montarPdf(el) {
        var per = el.querySelector('#pdf-periodo'), qual = el.querySelector('#pdf-qual'), quem = el.querySelector('#pdf-aluno'), botao = el.querySelector('#baixar-pdf');
        var series = [];
        function filtro() {
            var v = qual.value.split(':');
            return { serie: v[0] === 's' ? v[1] : '', turma: v[0] === 't' ? v[1] : '', aluno: quem.value };
        }
        function encherAlunos() {
            var f = filtro();
            var t = f.turma ? MaluBoletim.recortar(series, { turma: f.turma })[0].turmas[0] : null;
            quem.innerHTML = opcoes([['', t ? 'Todos os alunos da turma' : 'Todos os alunos']].concat((t ? t.alunos : []).map(function (a) {
                return [a.chave, (a.lista == null ? '' : a.lista + ' · ') + a.nome];
            })));
            quem.disabled = !t;
        }
        function encher() {
            series = MaluBoletim.montar({ provas: st.provas, leituras: st.leituras, periodo: per.value });
            var ops = [['', 'Todas as séries e turmas']];
            series.forEach(function (s) {
                ops.push(['s:' + s.serie, s.rotulo + ' (todas as turmas)']);
                s.turmas.forEach(function (t) { ops.push(['t:' + t.turma, t.rotulo]); });
            });
            qual.innerHTML = opcoes(ops);
            botao.disabled = !series.length;
            encherAlunos();
        }
        per.onchange = encher;
        qual.onchange = encherAlunos;
        encher();
        botao.onclick = async function () {
            botao.disabled = true;
            try {
                var f = filtro();
                var nomeAluno = f.aluno ? quem.options[quem.selectedIndex].text : '';
                var JsPDF = await carregarJsPDF();
                var ls = st.leituras;
                if (st.modo === 'conta') {
                    /* outras pessoas corrigem ao mesmo tempo: o PDF sai com o que está no servidor agora */
                    var resp = await lerLeituras();
                    if (resp.error) throw new Error('Não consegui ler as notas no servidor. Tente de novo.');
                    ls = resp.data.map(MaluNuvem.linhaParaLeitura);
                }
                series = MaluBoletim.montar({ provas: st.provas, leituras: ls, periodo: per.value });
                var recorte = MaluBoletim.recortar(series, f);
                if (f.aluno) {
                    /* com leituras novas a ordem pode mudar: confere se ainda é a mesma pessoa */
                    var a = recorte[0] && recorte[0].turmas[0].alunos[0];
                    if (!a || (a.lista == null ? '' : a.lista + ' · ') + a.nome !== nomeAluno) {
                        st.leituras = ls;
                        rotear();
                        throw new Error('As leituras desta turma mudaram. Escolha o aluno de novo.');
                    }
                }
                if (!recorte.length) throw new Error('Nenhuma folha lida nesta seleção.');
                MaluBoletim.desenhar(JsPDF, {
                    series: recorte,
                    periodo: per.options[per.selectedIndex].text,
                    soTurma: !!f.turma,
                    individual: !!f.aluno,
                    quando: new Date().toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
                }).save('resultados-' + (f.turma || (f.serie ? f.serie + 'a-serie' : 'escola')) + (f.aluno ? '-aluno' : '') + '.pdf');
            } catch (e) { U.toast(e.message || 'Não consegui gerar o PDF.', 6000); }
            botao.disabled = false;
        };
    }

    telas.exportar = function () {
        var p = provaAtual();
        if (!p) return { html: topo('Exportar', '', '#/inicio') + '<p>Sem prova.</p>' };
        return {
            html: '<div class="pilha">' + topo('Exportar', '', '#/resultados') + abasResultados('exportar') +
                '<section class="cartao pilha"><h2>Resultados em PDF</h2><p class="suave">Por série, turma e aluno. Cada aluno tem um card com as notas de todas as áreas que você pode ver.</p>' +
                '<label>Bimestre<select class="campo" id="pdf-periodo">' + opcoes(MaluAcompanhar.periodos(st.provas).map(function (x) { return [x.chave, x.rotulo]; })) + '</select></label>' +
                '<label>Série ou turma<select class="campo" id="pdf-qual"></select></label>' +
                '<label>Aluno<select class="campo" id="pdf-aluno"></select></label>' +
                '<button class="btn primario grande" type="button" id="baixar-pdf">' + ic('baixar') + ' Baixar PDF</button></section>' +
                '<section class="cartao pilha"><h2>Planilha desta prova</h2><p class="suave">' + esc(p.titulo) + '. O arquivo traz turma, lista, nome, os acertos e a nota pela régua do Guia (o código não muda a nota). Não leva foto.</p>' +
                '<button class="btn grande" type="button" id="baixar">' + ic('baixar') + ' Baixar CSV</button></section></div>',
            montar: function (el) {
                montarPdf(el);
                el.querySelector('#baixar').onclick = function () {
                    var cab = ['turma', 'sala', 'lista', 'nome', 'acertos', 'nota', 'identificacao'];
                    if (comCodigo(p)) cab.push('codigo', 'situacao_codigo');
                    var linhas = [cab];
                    leiturasDa(p.id).forEach(function (l) {
                        var n = notaDe(l, p);
                        var cont = MaluAnalise.acertosDe(l.respostas, p.gabarito);
                        var row = [l.turma, l.sala, l.lista, nomeVisivel(p, l), cont.acertos, n.nota == null ? '' : String(n.nota).replace('.', ','),
                            MaluIdentificar.ehAvulsa(l) ? 'prova avulsa (escolhida à mão)' : 'QR'];
                        if (comCodigo(p)) {
                            row.push(l.codigoLido || '', l.statusCodigo || '');
                        }
                        linhas.push(row);
                    });
                    var blob = new Blob(['\ufeff' + MaluAnalise.csv(linhas)], { type: 'text/csv;charset=utf-8' });
                    var a = document.createElement('a');
                    a.href = URL.createObjectURL(blob);
                    a.download = 'malu-gabaritos-' + (p.id || 'prova') + '.csv';
                    a.click();
                };
            }
        };
    };

    telas.ajustes = function () {
        var p = provaAtual();
        return {
            html: '<div class="pilha">' + topo('Ajustes', 'Leitura e cuidado com os dados', '#/inicio') +
                '<section class="cartao"><h2>Limiar da bolha</h2><p class="suave">Mais alto exige marca mais forte. O padrão é 0,55.</p>' +
                '<input type="range" id="limiar" min="0.35" max="0.75" step="0.01" value="' + st.ajustes.limiar + '"><p id="limiar-n">' + String(st.ajustes.limiar).replace('.', ',') + '</p></section>' +
                '<section class="cartao"><label class="opcao-linha"><span class="tx">Letra maior</span><input class="chave-sw" type="checkbox" id="fonte"' + (st.ajustes.fonteMaior ? ' checked' : '') + '></label>' +
                '<label class="opcao-linha"><span class="tx">Contraste alto</span><input class="chave-sw" type="checkbox" id="contraste"' + (st.ajustes.contraste ? ' checked' : '') + '></label></section>' +
                '<section class="cartao"><h2>Fotos e LGPD</h2><p>Os alunos são menores. A foto do cartão serve só para revisar a leitura e fica 3 dias. Depois é apagada, e para reler é preciso fotografar de novo.</p>' +
                '<p>O cartão é ligado ao aluno pelo QR da folha. A nota e as respostas ficam na escola, no mesmo lugar do Montador. Nada disso vai para uma inteligência artificial de fora.</p>' +
                '</section></div>',
            montar: function (el) {
                el.querySelector('#limiar').oninput = function (e) {
                    st.ajustes.limiar = Number(e.target.value);
                    el.querySelector('#limiar-n').textContent = String(st.ajustes.limiar).replace('.', ',');
                    persistir();
                };
                el.querySelector('#fonte').onchange = function (e) { st.ajustes.fonteMaior = e.target.checked; persistir(); };
                el.querySelector('#contraste').onchange = function (e) { st.ajustes.contraste = e.target.checked; persistir(); };
            }
        };
    };

    function lerLeituras() {
        var ids = st.provas.map(function (p) { return p.id; });
        var cli = MaluNuvem.obter();
        return MaluNuvem.todasAsLinhas(function () { return cli.from('corretor_leituras').select('*').in('prova_id', ids); });
    }

    async function carregarConta() {
        st.perfil = await MaluNuvem.perfil();
        if (!st.perfil) { semearDemo(); return; }
        st.modo = 'conta';
        st.provas = await MaluNuvem.provasTravadas();
        if (st.provas[0]) st.provaSel = st.provas[0].id;
        var ids = st.provas.map(function (p) { return p.id; });
        if (ids.length && MaluNuvem.obter()) {
            var resp = await lerLeituras();
            if (!resp.error) {
                st.leituras = (resp.data || []).map(MaluNuvem.linhaParaLeitura);
                /* em segundo plano: a tela não espera a limpeza */
                MaluNuvem.limparFotosVencidas(st.leituras, function (l) {
                    return st.leituras.indexOf(l) !== -1;
                }).catch(function () {});
            }
            st.envios = await MaluNuvem.enviosDasProvas(ids);
        }
    }

    window.addEventListener('hashchange', function () { pararCamera(); rotear(); });

    /* Sem ninguém logado, o Gabaritos abre na tela de Entrar. A demonstração
       continua a um toque, no botão "Continuar na demonstração". */
    function querDemo() {
        try { return sessionStorage.getItem(QUER_DEMO) === '1'; } catch (e) { return false; }
    }

    semearDemo();
    MaluNuvem.sessao().then(function (s) {
        if (s) return carregarConta();
    }).catch(function () {}).then(function () {
        var h = (location.hash || '').replace(/^#\/?/, '');
        if (st.modo === 'demo' && !querDemo() && (h === '' || h === 'inicio')) {
            history.replaceState(null, '', '#/entrar');
        }
        rotear();
    });
})();
