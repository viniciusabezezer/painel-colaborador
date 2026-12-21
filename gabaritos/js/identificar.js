/* Malu Gabaritos — quem é a folha. O QR da prova manda.

   Cada folha tem o QR do Identificador de Provas: ele diz de qual prova é, de
   qual turma e de qual número da lista. Por isso a correção é em dois passos,
   sempre na mesma ordem: primeiro o QR, depois o gabarito.

   - O QR vira a "identidade" da folha. Sem identidade, a leitura do gabarito
     nem começa.
   - A identidade vale para uma leitura só. Depois de registrar, ela é apagada:
     o QR de um aluno nunca vai parar na folha do aluno seguinte.
   - O QR tem de ser da prova que está aberta. QR de outra prova não vira
     identidade.
   - O cartão não tem número da lista para marcar: só o QR diz quem é o aluno.

   Nada aqui mexe na tela. A câmera e as telas ficam em app.js. */
(function (global) {
    'use strict';

    var Qr = global.MaluQrProva || (typeof require === 'function' ? require('./qrprova.js') : null);

    /* O QR é lido de novo a cada 0,7 s enquanto está no quadro. Passado este
       tempo sem aparecer, a identidade some e o QR tem de ser mostrado de novo. */
    var VALIDADE_QR_MS = 6000;
    var ESTAVEIS = 3;
    var NITIDEZ_MINIMA = 12;

    /* Uma leitura em que a maioria das bolhas saiu "dupla" não é uma folha: é o
       leitor tomando outra coisa por cartão (o QR de perto, por exemplo, tem
       quadradinhos que parecem as marcas). Folha de verdade quase não tem marca
       dupla. */
    var LIMITE_DUPLAS = 0.4;

    function leituraPlausivel(lido) {
        if (!lido || !lido.ok) return false;
        var grupos = Object.keys(lido.respostas || {}).map(function (q) { return lido.respostas[q].status; });
        if (lido.codigo && lido.codigo.posicoes) grupos = grupos.concat(lido.codigo.posicoes.map(function (c) { return c.status; }));
        if (!grupos.length) return true;
        var duplas = grupos.filter(function (s) { return s === 'dupla'; }).length;
        return duplas / grupos.length <= LIMITE_DUPLAS;
    }

    var COMPONENTES = {
        LIN: 'Linguagens e Códigos', NAT: 'Ciências da Natureza', HUM: 'Ciências Humanas',
        MAT: 'Matemática', RED: 'Redação'
    };

    function digitos(valor) { return String(valor == null ? '' : valor).replace(/\D/g, ''); }

    /* MLS-2026-B3-1A-007-LIN-DRYT → de que prova e de que turma o QR é. */
    function provaDoQr(qr) {
        var p = String(qr && qr.codigo || '').toUpperCase().split('-');
        if (p.length !== 7 || p[0] !== 'MLS') return null;
        return {
            ano: p[1], bimestre: digitos(p[2]), turma: p[3], numero: p[4],
            componente: p[5], serie: digitos(p[3]).charAt(0)
        };
    }

    function nomeComponente(sigla, nomeCompleto) {
        return nomeCompleto || COMPONENTES[sigla] || sigla || '?';
    }

    function descricao(componente, bimestre, ano, serie) {
        return componente + ', ' + (bimestre ? bimestre + 'º bimestre' : 'bimestre ?') + ' de ' + (ano || '?') +
            (serie ? ', ' + serie + 'ª série' : '');
    }

    /* Chave da prova no Montador: os 8 primeiros caracteres do id (uuid), em
       maiúsculas. Prova de demonstração ou só do navegador não tem. */
    function chaveDaProva(id) {
        var s = String(id || '');
        return /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(s) ? s.replace(/-/g, '').slice(0, 8).toUpperCase() : '';
    }

    /* Entre as provas, a do QR: a que tem a mesma chave. */
    function provaPeloQr(qr, provas) {
        if (!qr || !qr.chave) return null;
        return (provas || []).filter(function (p) { return (p.chave || chaveDaProva(p.id)) === qr.chave; })[0] || null;
    }

    /* O QR é da prova aberta?
       Com a chave dos dois lados, a chave decide: é a única coisa que separa duas
       provas com os mesmos ano, bimestre, série e componente (uma segunda chamada,
       por exemplo). Sem chave de um dos lados, compara ano, bimestre, componente
       e série (a série só quando a prova a informa); se a prova tem chave e o QR
       não, o QR é de antes da chave e fica marcado para revisão. */
    function conferirProva(qr, prova) {
        var d = provaDoQr(qr);
        if (!d) return { ok: false, motivo: 'Não entendi o código desse QR.' };
        if (!prova) return { ok: true };
        var esperada = {
            ano: String(prova.ano || ''), bimestre: digitos(prova.bimestre),
            componente: String(prova.componente || '').toUpperCase(), serie: digitos(prova.serie)
        };
        var chaveDaAberta = prova.chave || chaveDaProva(prova.id);
        if (qr.chave && chaveDaAberta) {
            if (qr.chave === chaveDaAberta) return { ok: true };
            return {
                ok: false,
                motivo: 'Este QR é de outra prova: ' +
                    descricao(nomeComponente(d.componente), d.bimestre, d.ano, d.serie) + ' (chave ' + qr.chave +
                    '). A prova aberta é ' +
                    descricao(nomeComponente(esperada.componente, prova.componenteNome), esperada.bimestre, esperada.ano, esperada.serie) +
                    ' (chave ' + chaveDaAberta + ').'
            };
        }
        var difere = (esperada.ano && esperada.ano !== d.ano) ||
            (esperada.bimestre && esperada.bimestre !== d.bimestre) ||
            (esperada.componente && esperada.componente !== d.componente) ||
            (esperada.serie && esperada.serie !== d.serie);
        if (!difere) return { ok: true, semChave: !!chaveDaAberta && !qr.chave };
        return {
            ok: false,
            motivo: 'Este QR é de outra prova: ' +
                descricao(nomeComponente(d.componente), d.bimestre, d.ano, d.serie) +
                '. A prova aberta é ' +
                descricao(nomeComponente(esperada.componente, prova.componenteNome), esperada.bimestre, esperada.ano, esperada.serie) + '.'
        };
    }

    /* O aluno do QR na lista desta prova. A turma do QR é obrigatória: o mesmo
       número existe em outra turma. */
    function alunoDoQr(alunos, qr) {
        var n = parseInt(qr.numero, 10);
        var curta = qr.turma ? Qr.turmaCurta(qr.turma) : '';
        return (alunos || []).filter(function (a) {
            return Number(a.lista) === n && (!curta || Qr.turmaCurta(a.turma) === curta);
        })[0] || null;
    }

    /* Quem é, qual é o número da lista e o que merece revisão. O cartão não
       tem mais o número da lista para marcar: sem QR, ninguém é identificado.
       entrada: { qr, alunos, exigirChave }
       exigirChave: a prova tem chave, então um QR sem chave é de antes dela. */
    function resolver(entrada) {
        var qr = entrada.qr;
        var alertas = [];
        var aluno = null;
        var lista = null;
        var origem = 'sem-qr';
        if (qr) {
            origem = 'qr';
            lista = parseInt(qr.numero, 10);
            aluno = alunoDoQr(entrada.alunos, qr);
            /* Prova sem lista de alunos carregada (nenhuma cópia nominal): o QR
               impresso pelo Montador já diz turma, número e nome, e vale como
               identidade. Só há o que conferir quando existe uma lista. */
            var temLista = (entrada.alunos || []).length > 0;
            if (!aluno && temLista) {
                alertas.push({ tipo: 'aluno', campo: 'lista', detalhe: 'O QR é de ' + qr.turma + ' nº ' + lista + ', que não está na lista desta prova.' });
            }
            if (entrada.exigirChave && !qr.chave) {
                alertas.push({ tipo: 'chave', campo: 'qr', detalhe: 'Este QR não tem a chave da prova (foi gerado antes dela existir, ou fora do Montador). Confira se a folha é desta prova.' });
            }
        } else {
            alertas.push({ tipo: 'qr', campo: 'qr', detalhe: 'Cartão lido sem o QR da folha: não sei de quem é. Mostre o QR primeiro, ou escolha o aluno.' });
        }
        return { aluno: aluno, lista: lista, origem: origem, alertas: alertas, revisar: alertas.length > 0 };
    }

    /* O passo a passo da câmera. Recebe um quadro por vez e diz o que fazer.

       quadro({ agora, qrTexto, ler })
         agora    — hora em milissegundos
         qrTexto  — texto do QR lido neste instante ('' se não houve)
         ler()    — lê o cartão: { lido, nitido } (só é chamada quando o QR já
                    foi mostrado, para não gastar a câmera à toa)
       devolve { acao: 'esperar' | 'registrar', dica, aviso, identidade, lido, qrTexto } */
    function criarFluxo(opcoes) {
        opcoes = opcoes || {};
        var aceitar = opcoes.aceitar || function () { return { ok: true }; };
        var identidade = null;
        var lida = '';        /* QR da folha que acabou de ser registrada */
        var estavel = [];

        function resposta(acao, dica, extra) {
            return Object.assign({ acao: acao, dica: dica, aviso: '', identidade: identidade, lido: null, qrTexto: '' }, extra || {});
        }

        function entregarQr(texto, agora) {
            var qr = Qr.ler(texto);
            if (!qr) return '';
            if (texto === lida) return '';
            if (identidade && identidade.texto === texto) {
                identidade.vistoEm = agora;
                return '';
            }
            var conferido = aceitar(qr);
            if (!conferido.ok) {
                identidade = null;
                estavel = [];
                return conferido.motivo || 'Esse QR não é desta prova.';
            }
            identidade = { texto: texto, qr: qr, vistoEm: agora, nota: conferido.nota || '' };
            estavel = [];
            lida = '';
            return '';
        }

        return {
            identidade: function () { return identidade; },
            /* Desfaz a última leitura que ainda não foi gravada: a folha volta ao
               passo do gabarito com o mesmo QR, sem precisar mostrar o QR de novo. */
            devolver: function (quem, agora) {
                if (!quem) return;
                identidade = { texto: quem.texto, qr: quem.qr, vistoEm: agora, nota: quem.nota || '' };
                estavel = [];
                lida = '';
            },
            /* A folha deste QR já tem leitura gravada e o corretor passou para a
               próxima: o QR é esquecido e não vira identidade enquanto continuar
               no quadro. */
            descartar: function (texto) {
                identidade = null;
                estavel = [];
                lida = texto || '';
            },
            quadro: function (e) {
                var aviso = e.qrTexto ? entregarQr(e.qrTexto, e.agora) : '';
                var folhaJaLida = !!e.qrTexto && e.qrTexto === lida;

                if (identidade && e.agora - identidade.vistoEm > VALIDADE_QR_MS) {
                    identidade = null;
                    estavel = [];
                    aviso = aviso || 'O QR saiu do quadro. Mostre o QR da folha de novo.';
                }

                if (!identidade) {
                    estavel = [];
                    return resposta('esperar', folhaJaLida ? 'Folha lida. Mostre o QR da próxima.' : 'Mostre o QR da folha primeiro.', { aviso: aviso });
                }

                var leitura = e.ler();
                var lido = leitura.lido;
                if (!lido.ok || !leituraPlausivel(lido) || leitura.nitido < NITIDEZ_MINIMA) {
                    estavel = [];
                    var tremida = lido.ok && leituraPlausivel(lido);
                    return resposta('esperar', tremida ? 'Chegue mais perto: a foto está tremida.' : 'Enquadre o cartão inteiro, com as marcas pretas visíveis.', { aviso: aviso });
                }

                var chave = Object.keys(lido.respostas || {}).sort(function (a, b) { return a - b; }).map(function (n) {
                    return lido.respostas[n].valor || '-';
                }).join('') + '|' + (lido.codigo && lido.codigo.texto);
                estavel.push(chave);
                if (estavel.length > ESTAVEIS) estavel.shift();
                if (estavel.length < ESTAVEIS) return resposta('esperar', 'Segure firme…', { aviso: aviso });
                if (!estavel.every(function (x) { return x === chave; })) return resposta('esperar', 'Lendo…', { aviso: aviso });

                var quem = identidade;
                estavel = [];
                identidade = null;
                if (quem) lida = quem.texto;
                return resposta('registrar', 'Lido.', { identidade: quem, lido: lido, qrTexto: quem ? quem.texto : '' });
            }
        };
    }

    /* Prova avulsa: folha sem QR (cópia sem código, usada por engano).
       Quem corrige escolhe turma, número e nome, e o leitor monta um QR
       "de mentira" com a chave da prova aberta. O sétimo pedaço do código é
       AVULSA: é assim que a leitura fica marcada para sempre como identificada
       à mão (no banco, a cópia ganha o prefixo AVULSA:). */
    var MARCA_AVULSA = 'AVULSA';
    var PREFIXO_COPIA_AVULSA = 'AVULSA:';

    function limparCampo(valor) {
        return String(valor == null ? '' : valor).replace(/[|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim();
    }

    /* entrada: { prova, turma, lista, nome } → { ok, texto } ou { ok: false, motivo } */
    function qrAvulso(entrada) {
        var prova = entrada.prova || {};
        var turma = limparCampo(entrada.turma);
        var curta = Qr.turmaCurta(turma);
        var lista = parseInt(entrada.lista, 10);
        var nome = limparCampo(entrada.nome).toUpperCase();
        if (!/^[123][A-F]$/.test(curta)) return { ok: false, motivo: 'Escolha a turma.' };
        if (!(lista >= 1 && lista <= 99)) return { ok: false, motivo: 'Escreva o número da lista (1 a 99).' };
        if (nome.replace(/[^A-ZÀ-Ý]/g, '').length < 3) return { ok: false, motivo: 'Escreva o nome do aluno.' };
        var bim = digitos(prova.bimestre) || '0';
        var codigo = ['MLS', String(prova.ano || '0000'), 'B' + bim, curta, String(lista).padStart(3, '0'),
            String(prova.componente || 'X').toUpperCase(), MARCA_AVULSA].join('-');
        var chave = prova.chave || chaveDaProva(prova.id);
        var texto = ['MLSPROVA1', codigo, turma, String(lista), nome, 'PROVA AVULSA', '', chave].join('|');
        return { ok: true, texto: texto };
    }

    /* A folha (QR lido) ou a leitura gravada é de prova avulsa? */
    function ehAvulsa(x) {
        if (!x) return false;
        if (x.codigo) return String(x.codigo).toUpperCase().split('-')[6] === MARCA_AVULSA;
        return String(x.copiaId || '').indexOf(PREFIXO_COPIA_AVULSA) === 0;
    }

    var api = {
        PREFIXO_COPIA_AVULSA: PREFIXO_COPIA_AVULSA,
        qrAvulso: qrAvulso,
        ehAvulsa: ehAvulsa,
        VALIDADE_QR_MS: VALIDADE_QR_MS,
        provaDoQr: provaDoQr,
        chaveDaProva: chaveDaProva,
        provaPeloQr: provaPeloQr,
        conferirProva: conferirProva,
        alunoDoQr: alunoDoQr,
        leituraPlausivel: leituraPlausivel,
        resolver: resolver,
        criarFluxo: criarFluxo
    };

    global.MaluIdentificar = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
