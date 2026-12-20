/* Aula ao vivo. Este aparelho (computador ou celular) é quem manda: guarda
   as respostas, decide o que o telão mostra e repete o estado no canal da
   aula para o telão, os scanners e os alunos que respondem pelo aparelho.

   O que dá para fazer: ler os cartões aqui mesmo (câmera do celular ou
   webcam) ou com outros celulares (scanner), cronômetro livre ou
   regressivo, travar as respostas, gráfico e resposta certa, lista de
   alunos no telão (durante a leitura, sempre ou nunca) com ou sem as
   respostas individuais, lançar respostas à mão, respostas pelo aparelho
   (modo aluno, para aulas remotas ou híbridas) e atalhos de teclado. */
(function () {
    'use strict';
    const { esc } = PS;
    const L = Dados.LETRAS;
    const CHAVE_AULA = 'provashow-malu-aula';

    let aula = null;
    let canal = null;
    let conexao = { local: false, nuvem: 'desligada' };
    const aparelhos = new Map();      /* papel:id -> { papel, quando, lendo } */
    let pulso = null;
    let relogio = null;
    let camera = null;
    let cameraAberta = false;

    Object.defineProperty(PS, 'aulaViva', { get: () => aula });

    function guardar() {
        try {
            if (aula) localStorage.setItem(CHAVE_AULA, JSON.stringify(aula));
            else localStorage.removeItem(CHAVE_AULA);
        } catch (erro) { /* sem armazenamento */ }
    }

    const conjuntoDaAula = () => PS.conjunto(aula.conjuntoId);
    const turmaDaAula = () => PS.turma(aula.turmaId);
    const questaoCrua = () => conjuntoDaAula().questoes[aula.indice];
    function questaoApresentada() {
        const q = questaoCrua();
        const base = Object.assign({}, q, { corretas: Dados.corretasDe(q) });
        return conjuntoDaAula().embaralhar ? Dados.embaralhar(base, aula.id + q.id) : base;
    }
    /* ----- prova com versões: questão zero + uma folha por versão -----
       As respostas lidas em cada posição ficam em aula.prova.brutas; com a
       versão do aluno (lida na questão zero) cada uma vira resposta da questão
       ORIGINAL que está naquela posição da folha dele. Assim os relatórios
       continuam por questão, iguais aos de sempre. */
    const comVersoes = () => !!(aula && aula.prova && aula.prova.versoes);
    const naZero = () => comVersoes() && !!aula.prova.zero;
    const emProva = () => !!(aula && aula.modo === 'prova');
    function idEtapa() { return !comVersoes() ? questaoCrua().id : naZero() ? 'prova-zero' : 'prova-' + (aula.indice + 1); }
    function nAlternativas() {
        if (!comVersoes()) return questaoCrua().opcoes.length;
        if (naZero()) return aula.prova.quantas;
        const c = conjuntoDaAula();
        const ns = Dados.NOMES_VERSAO.slice(0, aula.prova.quantas).map((v) => {
            const q = c.questoes.find((x) => x.id === (aula.prova.ordens[v] || [])[aula.indice]);
            return q ? q.opcoes.length : 4;
        });
        return Math.max(2, ...ns);
    }

    const sessaoDaQuestao = (qid) => (aula.sessoes[qid] ? PS.d.sessoes.find((s) => s.id === aula.sessoes[qid]) : null);
    function sessaoAtual() {
        if (comVersoes()) return null;
        return sessaoDaQuestao(questaoCrua().id);
    }
    function respostasAtuais() {
        if (comVersoes()) return naZero() ? aula.prova.versaoDe : (aula.prova.brutas[aula.indice] || {});
        const s = sessaoAtual();
        return s ? s.respostas : {};
    }

    /* a sessão de uma questão nesta aula (a da tela, ou uma dada) */
    function garantirSessao(questao) {
        const cru = questao || questaoCrua();
        let s = sessaoDaQuestao(cru.id);
        if (!s) {
            const q = questao ? Object.assign({}, cru, { corretas: Dados.corretasDe(cru) }) : questaoApresentada();
            s = {
                id: Dados.novoId(), aulaId: aula.id, turmaId: aula.turmaId, conjuntoId: aula.conjuntoId, questaoId: cru.id,
                conjuntoTitulo: conjuntoDaAula().titulo,
                questao: { enunciado: q.enunciado, opcoes: q.opcoes.map((o) => o.texto), corretas: q.corretas.slice(), tipo: q.tipo, temMidia: !!q.midia, ordem: q.ordem || null, descritor: cru.descritor || null },
                respostas: {}, origem: {}, ignorada: false, data: new Date().toISOString(), alterado: new Date().toISOString()
            };
            PS.d.sessoes.push(s);
            aula.sessoes[cru.id] = s.id;
            guardar();
        }
        return s;
    }

    /* Refaz as respostas de um aluno em todas as posições (versão nova,
       resposta nova ou apagada). */
    function aplicarProva(cartao) {
        const p = aula.prova, t = turmaDaAula(), c = conjuntoDaAula();
        const v = p.versaoDe[cartao];
        const feito = p.aplicado[cartao] || (p.aplicado[cartao] = {});
        for (let pos = 0; pos < c.questoes.length; pos++) {
            const letra = (p.brutas[pos] || {})[cartao];
            const alvo = v && letra ? (p.ordens[v] || [])[pos] : null;
            const antes = feito[pos];
            if (antes && antes !== alvo) {
                const velha = sessaoDaQuestao(antes);
                if (velha) { Dados.apagarResposta(velha, cartao); descartarSeVazia(velha); }
                delete feito[pos];
            }
            if (!alvo) continue;
            const q = c.questoes.find((x) => x.id === alvo);
            if (!q) continue;
            const s = garantirSessao(q);
            const origem = (p.origemBruta[pos] || {})[cartao] || 'cartao';
            if (s.respostas[cartao] === letra) { feito[pos] = alvo; continue; }
            if (Dados.registrarResposta(s, t, cartao, letra, origem)) feito[pos] = alvo;
            else descartarSeVazia(s);
        }
    }

    /* o registro da aula guarda versões e leituras: dá para conferir depois */
    function registrarProva() {
        const r = PS.aula(aula.id);
        if (!r) return;
        r.prova = { quantas: aula.prova.quantas, ordens: aula.prova.ordens, versoes: Object.assign({}, aula.prova.versaoDe), brutas: JSON.parse(JSON.stringify(aula.prova.brutas)) };
        r.alterado = new Date().toISOString();
    }

    function receberNaProva(lote, origem) {
        const p = aula.prova, t = turmaDaAula();
        const ativos = new Set(PS.alunosAtivos(t).map((a) => a.cartao));
        const n = nAlternativas();
        let mudouAlgo = false;
        for (const [txt, letra] of Object.entries(lote)) {
            const cartao = Number(txt);
            const k = L.indexOf(letra);
            if (!ativos.has(cartao) || k < 0 || k >= n) continue;
            if (naZero()) {
                if (origem === 'cartao' && p.origemZero[cartao] === 'manual') continue;
                if (p.versaoDe[cartao] === letra) continue;
                p.versaoDe[cartao] = letra;
                p.origemZero[cartao] = origem;
            } else {
                const pos = aula.indice;
                const brutas = p.brutas[pos] || (p.brutas[pos] = {});
                const orig = p.origemBruta[pos] || (p.origemBruta[pos] = {});
                if (origem === 'cartao' && orig[cartao] === 'manual') continue;
                if (brutas[cartao] === letra) continue;
                brutas[cartao] = letra;
                orig[cartao] = origem;
            }
            aplicarProva(cartao);
            mudouAlgo = true;
        }
        if (mudouAlgo) { registrarProva(); guardar(); PS.salvar(); mudou(); }
    }

    function apagarNaProva(cartoes) {
        const p = aula.prova;
        for (const cartao of cartoes) {
            if (naZero()) { delete p.versaoDe[cartao]; delete p.origemZero[cartao]; }
            else { delete (p.brutas[aula.indice] || {})[cartao]; delete (p.origemBruta[aula.indice] || {})[cartao]; }
            aplicarProva(cartao);
        }
        registrarProva();
    }

    const semVersao = () => (comVersoes() ? PS.alunosAtivos(turmaDaAula()).filter((a) => !aula.prova.versaoDe[a.cartao]) : []);

    function descartarSeVazia(s) {
        if (s && !Object.keys(s.respostas).length) {
            PS.d.sessoes = PS.d.sessoes.filter((x) => x !== s);
            delete aula.sessoes[s.questaoId];
            guardar();
        }
    }

    /* ----- cronômetro ----- */
    const decorrido = () => { const c = aula.cronometro; return c.acumulado + (c.rodando ? Date.now() - c.inicio : 0); };
    function textoRelogio() {
        const c = aula.cronometro;
        const ms = c.modo === 'regressivo' ? Math.max(0, c.segundos * 1000 - decorrido()) : decorrido();
        const s = Math.ceil(ms / 1000 - (c.modo === 'regressivo' ? 0 : 0.999));
        return Math.floor(Math.max(0, s) / 60) + ':' + String(Math.max(0, s) % 60).padStart(2, '0');
    }
    function cronometroNovo() {
        const cfg = PS.d.config.cronometro;
        return { modo: cfg.modo, segundos: cfg.segundos, inicio: null, acumulado: 0, rodando: false, avisou: false };
    }
    function tiquetaque() {
        if (!aula) return;
        const c = aula.cronometro;
        const r = PS.$('#relogio');
        if (r) { r.textContent = textoRelogio(); r.classList.toggle('acabando', c.modo === 'regressivo' && c.rodando && c.segundos * 1000 - decorrido() < 5000); }
        if (c.modo === 'regressivo' && c.rodando && decorrido() >= c.segundos * 1000 && !c.avisou) {
            c.avisou = true;
            c.acumulado = c.segundos * 1000;
            c.rodando = false;
            if (PS.d.config.cronometro.travarAoZerar) aula.travada = true;
            mudou();
            PS.avisar(aula.travada ? 'Tempo esgotado: respostas encerradas.' : 'Tempo esgotado.');
        }
    }

    /* ----- canal ----- */
    function ligarCanal() {
        if (canal) canal.fechar();
        canal = Canal.abrir(aula.codigo, 'app', receber, (c) => { conexao = c; atualizarConexao(); });
        clearInterval(pulso);
        pulso = setInterval(() => { enviarEstado(); atualizarConexao(); }, 3000);
        clearInterval(relogio);
        relogio = setInterval(tiquetaque, 250);
        enviarEstado();
    }

    function lendoAgora() {
        if (cameraAberta && camera && camera.ligada() && !camera.pausado()) return true;
        const agora = Date.now();
        for (const v of aparelhos.values()) if (v.papel === 'scanner' && v.lendo && agora - v.quando < 12000) return true;
        return false;
    }

    function estado(paraNuvem) {
        if (comVersoes()) return estadoProva();
        const t = turmaDaAula(), c = conjuntoDaAula(), q = questaoApresentada();
        const respostas = respostasAtuais();
        const naTurma = new Set(PS.alunosAtivos(t).map((a) => a.cartao));
        const abertas = !emProva() && (aula.mostrarGrafico || aula.revelar);
        const tiraImagem = (src) => (paraNuvem && /^data:/.test(src || '') ? '' : src);
        const midia = q.midia ? Object.assign({}, q.midia, { src: tiraImagem(q.midia.src) }) : null;
        const contagem = {};
        q.opcoes.forEach((o, k) => { contagem[L[k]] = 0; });
        Object.entries(respostas).forEach(([cartao, l]) => { if (naTurma.has(+cartao) && l in contagem) contagem[l]++; });
        return {
            codigo: aula.codigo, aulaId: aula.id,
            /* pelo canal vai só o primeiro nome e a inicial do sobrenome */
            turma: { nome: t.nome, cor: t.cor, alunos: PS.alunosAtivos(t).map((a) => ({ cartao: a.cartao, nome: abreviar(a.nome) || 'Cartão ' + a.cartao })) },
            conjunto: c.titulo, indice: aula.indice, total: c.questoes.length,
            questao: {
                id: questaoCrua().id, rodada: aula.rodada || 0, enunciado: q.enunciado, layout: q.layout, midia, temMidia: !!q.midia,
                opcoes: q.opcoes.map((o) => ({ texto: o.texto, imagem: tiraImagem(o.imagem) })),
                avaliada: q.corretas.length > 0, corretas: aula.revelar && !emProva() ? q.corretas : []
            },
            rotulo: `Pergunta ${aula.indice + 1} de ${c.questoes.length}`,
            prova: emProva() ? { modo: true } : null,
            respondidos: Object.keys(respostas).map(Number).filter((n) => naTurma.has(n)),
            respostas: abertas ? respostas : {},
            contagem: abertas ? contagem : null,
            mostrarGrafico: abertas && aula.mostrarGrafico, revelar: abertas && aula.revelar, travada: !!aula.travada,
            lendo: lendoAgora(),
            cronometro: Object.assign({}, aula.cronometro, { decorrido: decorrido(), enviado: Date.now() }),
            telao: aula.telao, aparelhos: aula.aceitarAparelhos
        };
    }

    /* O que telão, scanners e alunos recebem numa prova com versões: só a
       etapa (questão zero ou posição na folha) e quem já foi lido. */
    function estadoProva() {
        const t = turmaDaAula(), c = conjuntoDaAula();
        const naTurma = new Set(PS.alunosAtivos(t).map((a) => a.cartao));
        const respostas = respostasAtuais();
        const zero = naZero();
        const n = nAlternativas();
        const contagemVersoes = {};
        if (zero) {
            L.slice(0, aula.prova.quantas).forEach((l) => { contagemVersoes[l] = 0; });
            Object.entries(respostas).forEach(([cartao, l]) => { if (naTurma.has(+cartao) && l in contagemVersoes) contagemVersoes[l]++; });
        }
        const rotulo = zero ? 'Questão zero · versões' : `Questão ${aula.indice + 1} de ${c.questoes.length}`;
        return {
            codigo: aula.codigo, aulaId: aula.id,
            turma: { nome: t.nome, cor: t.cor, alunos: PS.alunosAtivos(t).map((a) => ({ cartao: a.cartao, nome: abreviar(a.nome) || 'Cartão ' + a.cartao })) },
            conjunto: c.titulo, indice: zero ? -1 : aula.indice, total: c.questoes.length, rotulo,
            questao: {
                id: idEtapa(), rodada: aula.rodada || 0, layout: 'centro', midia: null, temMidia: false,
                enunciado: zero ? '**Questão zero:** levante o cartão com a letra da **sua versão** (está no topo da folha).' : `**Questão ${aula.indice + 1}:** responda pela sua folha.`,
                opcoes: L.slice(0, n).map((l) => ({ texto: zero ? 'Versão ' + l : '', imagem: '' })),
                avaliada: false, corretas: []
            },
            prova: { modo: true, versoes: aula.prova.quantas, zero, posicao: zero ? 0 : aula.indice + 1, total: c.questoes.length, contagemVersoes: zero ? contagemVersoes : null },
            respondidos: Object.keys(respostas).map(Number).filter((x) => naTurma.has(x)),
            respostas: {}, contagem: null, mostrarGrafico: false, revelar: false, travada: !!aula.travada,
            lendo: lendoAgora(),
            cronometro: Object.assign({}, aula.cronometro, { decorrido: decorrido(), enviado: Date.now() }),
            telao: aula.telao, aparelhos: aula.aceitarAparelhos
        };
    }

    function abreviar(nome) {
        const partes = String(nome || '').trim().split(/\s+/).filter(Boolean);
        return partes.length > 1 ? partes[0] + ' ' + partes[partes.length - 1][0] + '.' : (partes[0] || '');
    }

    function enviarEstado() {
        if (!canal || !aula || !conjuntoDaAula() || !turmaDaAula()) return;
        canal.enviar('estado', estado(false), { paraNuvem: estado(true) });
    }

    function receber(tipo, dados, papel) {
        if (!aula) return;
        if (dados && dados.aparelho) {
            const antes = aparelhos.get(papel + ':' + dados.aparelho) || {};
            aparelhos.set(papel + ':' + dados.aparelho, { papel, quando: Date.now(), lendo: 'lendo' in dados ? !!dados.lendo : antes.lendo });
        }
        if (tipo === 'ola') { enviarEstado(); atualizarConexao(); return; }
        if (tipo === 'lendo') { mudou(true); return; }
        if (tipo === 'respostas' && dados && dados.respostas) {
            if (dados.questaoId && dados.questaoId !== idEtapa()) return;
            if ((dados.rodada || 0) !== (aula.rodada || 0) || aula.travada) return;
            receberRespostas(dados.respostas, 'cartao');
            return;
        }
        if (tipo === 'ola-aluno' && dados && dados.chave) {
            const a = PS.alunosAtivos(turmaDaAula()).find((x) => x.chave === dados.chave);
            canal.enviar('aluno-ok', { chave: dados.chave, nome: a ? abreviar(a.nome) : null, cartao: a ? a.cartao : null, turma: turmaDaAula().nome });
            if (a) enviarEstado();
            return;
        }
        if (tipo === 'resposta-aluno' && dados && dados.chave) {
            if (!aula.aceitarAparelhos || aula.travada || dados.questaoId !== idEtapa() || (dados.rodada || 0) !== (aula.rodada || 0)) return;
            const a = PS.alunosAtivos(turmaDaAula()).find((x) => x.chave === dados.chave);
            if (a) receberRespostas({ [a.cartao]: dados.letra }, 'aparelho');
            return;
        }
        if (tipo === 'comando' && dados) {
            const mapa = { grafico: 'aula-grafico', revelar: 'aula-revelar', proxima: 'aula-proxima', anterior: 'aula-anterior', cronometro: 'aula-cronometro' };
            if (emProva() && (dados.acao === 'grafico' || dados.acao === 'revelar')) return;
            if (mapa[dados.acao]) PS.acoes[mapa[dados.acao]]();
        }
    }

    function receberRespostas(lote, origem) {
        if (comVersoes()) { receberNaProva(lote, origem); return; }
        const t = turmaDaAula();
        const s = garantirSessao();
        let mudouAlgo = false;
        for (const [cartao, letra] of Object.entries(lote)) {
            /* o que o professor lançou à mão não é desfeito pelo reenvio dos scanners */
            if (origem === 'cartao' && s.origem && s.origem[cartao] === 'manual') continue;
            if (s.respostas[cartao] !== letra && Dados.registrarResposta(s, t, cartao, letra, origem)) mudouAlgo = true;
        }
        descartarSeVazia(s);
        if (mudouAlgo) { PS.salvar(); mudou(); }
    }

    /* ----- começar e terminar ----- */
    PS.comecarAula = function (turmaId, conjuntoId) {
        const t = PS.turma(turmaId), c = PS.conjunto(conjuntoId);
        if (!t || !c) return;
        if (!c.questoes.length) { PS.avisar('Esse conjunto não tem perguntas.'); return; }
        if (!PS.alunosAtivos(t).length) { PS.avisar('Cadastre os alunos da turma antes de começar.'); PS.ir('turma/' + t.id + '/alunos'); return; }
        if (aula) fecharRegistroDaAula();
        const codigo = aula ? aula.codigo : Canal.novoCodigo();
        const id = Dados.novoId();
        PS.d.aulas.push({ id, turmaId, conjuntoId, titulo: c.titulo, inicio: new Date().toISOString(), fim: null, alterado: new Date().toISOString() });
        const versoes = Dados.usaVersoes(c);
        aula = {
            id, codigo, turmaId, conjuntoId, indice: 0, mostrarGrafico: false, revelar: false, travada: false,
            cronometro: cronometroNovo(), telao: Object.assign({}, PS.d.config.telao), aceitarAparelhos: true, sessoes: {},
            modo: versoes ? 'prova' : 'aula',
            prova: versoes ? {
                versoes: true, zero: true, quantas: c.versoes.quantas, ordens: JSON.parse(JSON.stringify(c.versoes.ordens)),
                versaoDe: {}, origemZero: {}, brutas: {}, origemBruta: {}, aplicado: {}
            } : null
        };
        guardar();
        PS.salvar();
        ligarCanal();
        if (camera) camera.novaPergunta({});
        PS.ir('aula');
    };

    PS.escolherTurmaParaApresentar = function (c) {
        const turmas = Dados.ativos(PS.d.turmas).filter((t) => !t.arquivada);
        if (!turmas.length) { PS.avisar('Crie uma turma primeiro.'); return; }
        if (turmas.length === 1) { PS.comecarAula(turmas[0].id, c.id); return; }
        PS.dialogo(`<h2>Apresentar “${esc(c.titulo)}” para:</h2><div class="lista-marcar">${turmas.map((t, i) => `<label><input type="radio" name="turma" value="${t.id}" ${i === 0 ? 'checked' : ''}> <span class="bolinha" style="--cor:${t.cor}"></span> ${esc(t.nome)} <small>(${PS.alunosAtivos(t).length})</small></label>`).join('')}</div>`,
            (dlg) => PS.comecarAula(dlg.querySelector('input:checked').value, c.id), { confirmar: 'Começar' });
    };

    function fecharRegistroDaAula() {
        const registro = PS.aula(aula.id);
        const temRespostas = PS.d.sessoes.some((s) => s.aulaId === aula.id);
        if (registro) {
            if (!temRespostas) PS.d.aulas = PS.d.aulas.filter((a) => a !== registro);
            else { registro.fim = new Date().toISOString(); registro.alterado = registro.fim; }
        }
        return temRespostas;
    }

    function encerrar(tirarDaFila) {
        const id = aula.id;
        const t = turmaDaAula();
        if (tirarDaFila && t) { t.fila = t.fila.filter((x) => x !== aula.conjuntoId); PS.tocar(t); }
        const teveRespostas = fecharRegistroDaAula();
        if (canal) { canal.enviar('encerrada', {}); canal.fechar(); }
        canal = null;
        clearInterval(pulso); clearInterval(relogio);
        fecharCamera();
        aula = null;
        guardar();
        aparelhos.clear();
        PS.salvar(true);
        PS.ir(teveRespostas ? 'relatorio-aula/' + id : 'aula');
    }

    function irPara(i) {
        const c = conjuntoDaAula();
        if (i < (comVersoes() ? -1 : 0) || i >= c.questoes.length) return;
        if (comVersoes()) aula.prova.zero = i === -1;
        aula.indice = Math.max(0, i);
        aula.mostrarGrafico = false;
        aula.revelar = false;
        aula.travada = false;
        aula.rodada = 0;
        aula.cronometro = cronometroNovo();
        if (camera) camera.novaPergunta(respostasAtuais());
        mudou();
    }

    function mudou(soEstado) {
        guardar();
        enviarEstado();
        if (!soEstado && PS.rota().nome === 'aula') desenharAula();
        else if (PS.rota().nome === 'aula') atualizarConexao();
    }

    /* ----- câmera embutida ----- */
    function abrirCamera() {
        const video = PS.$('#aula-video');
        if (!video) return;
        camera = Camera.criar({
            video, sobreposicao: PS.$('#aula-sobre'),
            alunos: () => new Map(PS.alunosAtivos(turmaDaAula()).map((a) => [a.cartao, a.nome])),
            alternativas: () => nAlternativas(),
            mostrarLetras: () => !emProva() && (aula.mostrarGrafico || aula.revelar),
            som: () => PS.d.config.leitura.som,
            aoConfirmar: (cartao, letra) => { if (!aula.travada) receberRespostas({ [cartao]: letra }, 'cartao'); }
        });
        camera.novaPergunta(respostasAtuais());
        cameraAberta = true;
        camera.ligar().then((cap) => {
            PS.$('#camera-aviso').hidden = true;
            const lan = PS.$('#botao-lanterna');
            if (lan) lan.hidden = !cap.lanterna;
            const z = PS.$('#zoom-camera');
            if (z && cap.zoom) { z.hidden = false; z.min = cap.zoom.min; z.max = cap.zoom.max; z.step = cap.zoom.passo; z.value = cap.zoom.min; }
            mudou(true);
        }).catch(() => {
            const aviso = PS.$('#camera-aviso');
            if (aviso) { aviso.hidden = false; aviso.querySelector('p').textContent = window.isSecureContext ? 'Não consegui usar a câmera. Confira a permissão do navegador.' : 'A câmera só funciona em endereço seguro (https).'; }
        });
    }
    function fecharCamera() {
        if (camera) camera.desligar();
        camera = null;
        cameraAberta = false;
    }

    /* ----- telas ----- */
    PS.telas.aula = function () {
        if (!aula) { telaEscolher(); return; }
        desenharAula();
    };

    function telaEscolher() {
        const turmas = Dados.ativos(PS.d.turmas).filter((t) => !t.arquivada);
        PS.$('#conteudo').innerHTML = `
            <div class="cabeca"><div><h1>Aula ao vivo</h1>
            <p class="sub">Escolha a turma e o que apresentar. O telão mostra a pergunta; você lê os cartões com este aparelho (ou com outro celular) e as respostas aparecem na hora.</p></div></div>
            ${!turmas.length ? '<p class="vazio">Crie uma turma primeiro, em <a href="#turmas">Turmas</a>.</p>' : `<div class="grade-cartoes">${turmas.map((t) => {
                const fila = t.fila.map(PS.conjunto).filter((c) => c && !c.removido);
                return `<section class="cartao-painel escolher-turma" style="--cor:${t.cor}">
                    <h3>${esc(t.nome)}</h3><small>${PS.plural(PS.alunosAtivos(t).length, 'aluno')}</small>
                    <div class="lista-comecar">${fila.map((c) => `<div class="linha-comecar"><div><strong>${esc(c.titulo)}</strong><small>${PS.plural(c.questoes.length, 'pergunta')}</small></div>
                        <button class="btn btn-verde btn-p" data-acao="comecar-aula" data-turma="${t.id}" data-conjunto="${c.id}">${PS.icone('aula')} Começar</button></div>`).join('') || '<p class="vazio">Fila vazia.</p>'}</div>
                    <button class="btn btn-p" data-acao="comecar-outro" data-turma="${t.id}">Outro conjunto da biblioteca…</button>
                </section>`;
            }).join('')}</div>`}`;
    }

    function desenharAula() {
        const t = turmaDaAula(), c = conjuntoDaAula();
        if (!t || !c || !c.questoes[aula.indice]) { encerrar(false); return; }
        const versoes = comVersoes(), zero = naZero(), prova = emProva();
        const q = versoes ? null : questaoApresentada();
        const respostas = respostasAtuais();
        const ativos = PS.alunosAtivos(t).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        const naTurma = new Set(ativos.map((a) => a.cartao));
        const n = Object.keys(respostas).filter((x) => naTurma.has(+x)).length;
        const faltam = ativos.filter((a) => !respostas[a.cartao]);
        const contagem = {};
        if (q) {
            q.opcoes.forEach((o, k) => { contagem[L[k]] = 0; });
            Object.entries(respostas).forEach(([cartao, l]) => { if (naTurma.has(+cartao) && l in contagem) contagem[l]++; });
        }
        const cron = aula.cronometro;
        const conteudo = PS.$('#conteudo');
        if (!PS.$(`.aula[data-aula="${aula.id}"]`)) {
            if (cameraAberta) fecharCamera();
            conteudo.innerHTML = `
            <div class="aula" data-aula="${aula.id}">
                <div class="aula-cabeca">
                    <div><span class="selo selo-vivo"><i class="ponto-vivo"></i> Ao vivo · ${esc(t.nome)}</span><h1>${esc(c.titulo)}</h1></div>
                    <div class="botoes">
                        <button class="btn" data-acao="aula-telao" title="Abrir o telão nesta tela ou noutra janela">${PS.icone('telao')} Telão</button>
                        <button class="btn btn-icone" data-acao="aula-ajustes" title="Ajustes do telão e da aula" aria-label="Ajustes da aula">${PS.icone('ajustes')}</button>
                        <button class="btn btn-perigo" data-acao="aula-encerrar">${PS.icone('fechar')} Encerrar</button>
                    </div>
                </div>
                <div class="aula-corpo">
                    <section class="aula-principal">
                        <div id="lugar-camera"></div>
                        <div class="cartao-painel aula-questao" id="aula-questao"></div>
                    </section>
                    <aside class="aula-lado" id="aula-lado"></aside>
                </div>
            </div>`;
        }
        PS.$('.aula').style.setProperty('--cor', t.cor);
        const lendo = cameraAberta && camera && !camera.pausado();
        const botaoLer = `<button class="btn btn-grande-leitura ${lendo ? 'lendo' : ''}" data-acao="aula-ler">${!cameraAberta ? PS.icone('camera') + ' Ler cartões aqui' : camera && camera.pausado() ? PS.icone('camera') + ' Continuar leitura' : PS.icone('pausa') + ' Pausar leitura'}</button>`;
        const ultima = aula.indice === c.questoes.length - 1 && !zero;
        const pontos = (versoes ? [-1] : []).concat(c.questoes.map((x, i) => i)).map((i) => {
            const atual = versoes ? (i === -1 ? zero : !zero && i === aula.indice) : i === aula.indice;
            const feita = versoes ? (i === -1 ? Object.keys(aula.prova.versaoDe).length > 0 : Object.keys(aula.prova.brutas[i] || {}).length > 0) : !!aula.sessoes[c.questoes[i].id];
            return `<button class="pontinho ${atual ? 'atual' : ''} ${feita ? 'feita' : ''} ${i === -1 ? 'zero' : ''}" data-acao="aula-ir" data-indice="${i}" title="${i === -1 ? 'Questão zero (versões)' : 'Questão ' + (i + 1)}">${i + 1}</button>`;
        }).join('');
        let centro;
        if (zero) {
            const porVersao = {};
            L.slice(0, aula.prova.quantas).forEach((l) => { porVersao[l] = 0; });
            Object.entries(respostas).forEach(([cartao, l]) => { if (naTurma.has(+cartao) && l in porVersao) porVersao[l]++; });
            const media = n / aula.prova.quantas;
            const desequilibrio = n >= 8 && Object.values(porVersao).some((x) => x < media * 0.5);
            centro = `<div class="prova-painel">
                <span class="prova-etapa">Questão zero</span>
                <h2>Qual é a sua versão?</h2>
                <p class="sub">Peça para cada aluno levantar o cartão com a letra que está no topo da folha. O app guarda a versão de cada um e corrige pelo gabarito certo.</p>
                <div class="versoes-contagem">${Object.entries(porVersao).map(([l, k]) => `<div class="letra-${l}"><b>${l}</b><span>${PS.plural(k, 'aluno')}</span></div>`).join('')}</div>
                ${desequilibrio ? `<p class="aviso-inline">${PS.icone('aviso')} Uma versão está com bem menos alunos que as outras. Confira se todos levantaram a letra da versão.</p>` : ''}
            </div>`;
        } else if (versoes) {
            const pct = ativos.length ? Math.round(n / ativos.length * 100) : 0;
            const sv = semVersao().length;
            centro = `<div class="prova-painel prova-posicao">
                <div class="anel" style="--p:${pct}" role="img" aria-label="${n} de ${ativos.length} cartões lidos"><div><strong>${n}</strong><span>de ${ativos.length}</span></div></div>
                <div><span class="prova-etapa">Questão ${aula.indice + 1} de ${c.questoes.length}</span>
                <h2>${faltam.length ? `Faltam ${PS.plural(faltam.length, 'cartão', 'cartões')}` : 'Todos foram lidos'}</h2>
                <p class="sub">Cada aluno responde pela posição na sua folha. Gabarito e gráfico ficam escondidos, até no telão.</p>
                ${sv ? `<p class="aviso-inline">${PS.icone('aviso')} ${PS.plural(sv, 'aluno está', 'alunos estão')} sem versão: as respostas ficam guardadas e contam quando a versão for lançada (questão zero).</p>` : ''}</div>
            </div>`;
        } else {
            centro = `${prova ? `<p class="faixa-prova">${PS.icone('cadeado')} Modo prova: gráfico e resposta certa ficam escondidos, também no telão.</p>` : ''}
                <div class="slide-app">${Slide.html(q, { mostrarGrafico: !prova && aula.mostrarGrafico, revelar: !prova && aula.revelar, contagem, total: n })}</div>`;
        }
        PS.$('#aula-questao').innerHTML = `
            <div class="aula-topo-questao">
                ${versoes ? `<span class="selo selo-prova">${PS.icone('camadas')} Prova · ${aula.prova.quantas} versões</span>` : `<div class="alternar-tipo" role="group" aria-label="Modo da aula">
                    <button class="${prova ? '' : 'ativo'}" data-acao="aula-modo" data-modo="aula" title="Mostra gráfico e resposta quando você quiser">Aula</button>
                    <button class="${prova ? 'ativo' : ''}" data-acao="aula-modo" data-modo="prova" title="Esconde gráfico e resposta certa">${PS.icone('cadeado')} Prova</button></div>`}
            </div>
            <div class="aula-nav">
                <button class="btn btn-p btn-icone" data-acao="aula-anterior" ${!versoes && aula.indice === 0 || zero ? 'disabled' : ''} aria-label="Anterior">${PS.icone('esquerda')}</button>
                <div class="pontos">${pontos}</div>
                <button class="btn btn-p btn-icone" data-acao="aula-proxima" ${ultima ? 'disabled' : ''} aria-label="Próxima">${PS.icone('direita')}</button>
            </div>
            ${centro}
            <div class="aula-controles">
                ${botaoLer}
                ${!prova ? `<button class="btn ${aula.mostrarGrafico ? 'btn-principal' : ''}" data-acao="aula-grafico" title="Atalho: G">${PS.icone('grafico')} ${aula.mostrarGrafico ? 'Esconder gráfico' : 'Gráfico'}</button>
                ${q.corretas.length ? `<button class="btn ${aula.revelar ? 'btn-verde' : ''}" data-acao="aula-revelar" title="Atalho: R">${PS.icone('certo')} ${aula.revelar ? 'Esconder resposta' : 'Revelar resposta'}</button>` : '<span class="selo selo-cinza">Enquete</span>'}` : ''}
                <div class="cronometro ${cron.rodando ? 'rodando' : ''}">
                    <button class="btn btn-p btn-icone" data-acao="aula-cronometro" title="Iniciar/pausar (atalho: T)" aria-label="${cron.rodando ? 'Pausar' : 'Iniciar'} cronômetro">${cron.rodando ? PS.icone('pausa') : PS.icone('relogio')}</button>
                    <span id="relogio" class="relogio">${textoRelogio()}</span>
                    <button class="btn btn-p btn-icone" data-acao="aula-cronometro-zerar" title="Zerar" aria-label="Zerar cronômetro">${PS.icone('repetir')}</button>
                    <select id="modo-cronometro" aria-label="Modo do cronômetro"><option value="livre" ${cron.modo === 'livre' ? 'selected' : ''}>Cronômetro</option>${[15, 30, 45, 60, 90, 120, 180, 300].map((x) => `<option value="${x}" ${cron.modo === 'regressivo' && cron.segundos === x ? 'selected' : ''}>Contagem ${Midia.tempo(x)}</option>`).join('')}</select>
                </div>
                <button class="btn btn-p ${aula.travada ? 'btn-principal' : ''}" data-acao="aula-travar" title="Parar de aceitar respostas">${aula.travada ? PS.icone('cadeado') + ' Leitura fechada' : PS.icone('cadeadoAberto') + ' Fechar leitura'}</button>
                <button class="btn btn-p btn-perigo" data-acao="aula-limpar" ${n ? '' : 'disabled'}>${PS.icone('repetir')} Ler de novo</button>
            </div>
            ${prova && !ultima ? `<button class="btn btn-principal btn-proxima" data-acao="aula-proxima">${zero ? 'Versões conferidas · ir para a questão 1' : 'Próxima questão'} ${PS.icone('direita')}</button>` : ''}`;
        const s = sessaoAtual();
        const via = (cartao) => {
            const o = versoes ? (zero ? aula.prova.origemZero[cartao] : (aula.prova.origemBruta[aula.indice] || {})[cartao]) : (s && s.origem ? s.origem[cartao] : '');
            return o === 'aparelho' ? ' ' + PS.icone('celular', 'ic-via') : o === 'manual' ? ' ' + PS.icone('mao', 'ic-via') : '';
        };
        const filtro = aula.filtro || (prova ? 'faltam' : 'todos');
        const lista = filtro === 'faltam' ? faltam : ativos;
        PS.$('#aula-lado').innerHTML = `
                        <section class="cartao-painel">
                            <div class="secao-topo"><h3>${zero ? 'Versões lidas' : 'Responderam'}</h3><span class="selo ${n === ativos.length ? 'selo-verde' : ''}" id="contagem-aula">${n} de ${ativos.length}</span></div>
                            <div class="progresso-barra"><i style="width:${ativos.length ? n / ativos.length * 100 : 0}%"></i></div>
                            <div class="alternar-tipo pequeno filtro-chamada" role="group" aria-label="Quem mostrar">
                                <button class="${filtro === 'faltam' ? 'ativo' : ''}" data-acao="aula-filtro" data-filtro="faltam">Faltam (${faltam.length})</button>
                                <button class="${filtro === 'todos' ? 'ativo' : ''}" data-acao="aula-filtro" data-filtro="todos">Todos (${ativos.length})</button>
                            </div>
                            <p class="sub">Toque num aluno para lançar ou trocar ${zero ? 'a versão' : 'a resposta'} à mão.</p>
                            ${filtro === 'faltam' && !faltam.length ? `<p class="todos-lidos">${PS.icone('certo')} Todos foram lidos.</p>` : ''}
                            <div class="chamada">${lista.map((a) => {
                                const r = respostas[a.cartao];
                                const abertas = !prova && (aula.mostrarGrafico || aula.revelar);
                                const classe = !r ? '' : (!prova && aula.revelar && q && q.corretas.length ? (q.corretas.includes(r) ? 'acertou' : 'errou') : 'respondeu');
                                const versao = versoes && !zero ? `<span class="versao-aluno" title="Versão">${aula.prova.versaoDe[a.cartao] || '?'}</span>` : '';
                                const mostra = zero ? r : (abertas ? r : '✓');
                                return `<button class="aluno ${classe}" data-acao="aula-resposta-manual" data-cartao="${a.cartao}" title="Cartão ${a.cartao}">
                                    <span class="n">${a.cartao}</span><span class="nome">${esc(a.nome || 'Cartão ' + a.cartao)}${via(a.cartao)}</span>${versao}${r ? `<span class="r ${zero || abertas ? 'letra-' + r : ''}">${mostra}</span>` : ''}
                                </button>`;
                            }).join('')}</div>
                        </section>
                        <section class="cartao-painel ligar">
                            <h3>Conectar aparelhos</h3>
                            <div class="ligar-corpo">
                                <div class="qr">${qrSvg(new URL('../scanner/?sala=' + aula.codigo, location.href).href)}</div>
                                <div><p><strong>Outro celular lendo os cartões:</strong> aponte a câmera para o código ou abra o scanner e digite</p><p class="codigo-aula">${aula.codigo}</p></div>
                            </div>
                            <p class="sub">${aula.aceitarAparelhos ? `<strong>Alunos pelo aparelho:</strong> abrem o link pessoal (em Turmas → Alunos) ou <strong>${esc(new URL('../aluno/', location.href).href)}</strong> com o mesmo código.` : 'Respostas pelo aparelho dos alunos: desligadas (nos ajustes da aula).'}</p>
                            <div class="conexao" id="conexao"></div>
                        </section>
                        <p class="dica-atalhos">Atalhos: <kbd>←</kbd> <kbd>→</kbd> perguntas${prova ? '' : ' · <kbd>G</kbd> gráfico · <kbd>R</kbd> resposta'} · <kbd>T</kbd> cronômetro · <kbd>L</kbd> ler/pausar</p>`;
        PS.$('#modo-cronometro').onchange = (e) => {
            const v = e.target.value;
            aula.cronometro = Object.assign(cronometroNovo(), v === 'livre' ? { modo: 'livre' } : { modo: 'regressivo', segundos: +v });
            PS.d.config.cronometro.modo = aula.cronometro.modo;
            PS.d.config.cronometro.segundos = aula.cronometro.segundos;
            PS.salvar();
            mudou();
        };
        atualizarConexao();
    }

    function blocoCamera() {
        return `<div class="aula-camera cartao-painel" id="aula-camera">
            <div class="camera-quadro"><video id="aula-video" playsinline muted autoplay></video><canvas id="aula-sobre"></canvas>
                <div class="camera-aviso" id="camera-aviso"><p>Ligando a câmera…</p></div></div>
            <div class="camera-botoes">
                <button class="btn btn-p" data-acao="camera-trocar" title="Câmera da frente/de trás" aria-label="Trocar câmera">${PS.icone('repetir')}</button>
                <button class="btn btn-p" data-acao="camera-lanterna" id="botao-lanterna" hidden title="Lanterna">Lanterna</button>
                <input type="range" id="zoom-camera" hidden aria-label="Zoom">
                <button class="btn btn-p" data-acao="camera-som" title="Bipe a cada cartão">${PS.d.config.leitura.som ? 'Bipe ligado' : 'Bipe desligado'}</button>
                <button class="btn btn-p btn-perigo" data-acao="camera-fechar">Fechar câmera</button>
            </div>
        </div>`;
    }

    function qrSvg(texto) {
        try { const qr = qrcode(0, 'M'); qr.addData(texto); qr.make(); return qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); } catch (erro) { return ''; }
    }

    function aparelhosLigados(papel) {
        const agora = Date.now();
        let n = 0;
        for (const [chave, v] of aparelhos) {
            if (agora - v.quando > 12000) aparelhos.delete(chave);
            else if (v.papel === papel) n++;
        }
        return n;
    }

    function atualizarConexao() {
        const caixa = PS.$('#conexao');
        if (!caixa) return;
        const nuvem = { ligada: 'internet ligada', conectando: 'conectando…', falhou: 'sem internet (só neste aparelho)', desligada: 'só neste aparelho' }[conexao.nuvem];
        const sc = aparelhosLigados('scanner'), tl = aparelhosLigados('telao'), al = aparelhosLigados('aluno');
        caixa.innerHTML = `<span class="selo ${conexao.nuvem === 'ligada' ? 'selo-verde' : 'selo-cinza'}">● ${nuvem}</span>
            <span class="selo ${sc ? 'selo-verde' : 'selo-cinza'}">${PS.icone('celular')} ${PS.plural(sc, 'scanner')}</span>
            <span class="selo ${tl ? 'selo-verde' : 'selo-cinza'}">${PS.icone('telao')} ${tl} ${tl === 1 ? 'telão' : 'telões'}</span>
            ${aula.aceitarAparelhos ? `<span class="selo ${al ? 'selo-verde' : 'selo-cinza'}">${PS.icone('pessoa')} ${PS.plural(al, 'aluno')} no aparelho</span>` : ''}`;
    }

    function respostaManualProva(cartao) {
        const t = turmaDaAula();
        const a = PS.alunosAtivos(t).find((x) => x.cartao === cartao);
        const zero = naZero();
        const atual = respostasAtuais()[cartao];
        const n = nAlternativas();
        const v = aula.prova.versaoDe[cartao];
        PS.dialogo(`<h2>${esc(a.nome || 'Cartão ' + cartao)}</h2>
            <p class="sub">${zero ? 'Lançar a versão à mão (por exemplo, aluno sem cartão).' : `Lançar a resposta da questão ${aula.indice + 1} à mão.${v ? ` Versão ${v}.` : ' Este aluno ainda está sem versão: a resposta fica guardada e conta quando a versão for lançada.'}`}</p>
            <div class="escolher-letra">${L.slice(0, n).map((l) => `<label class="${atual === l ? 'marcada' : ''}"><input type="radio" name="letra" value="${l}" ${atual === l ? 'checked' : ''}><span class="letra letra-${l}">${l}</span> ${zero ? 'Versão ' + l : ''}</label>`).join('')}
            <label><input type="radio" name="letra" value="" ${!atual ? 'checked' : ''}> ${zero ? 'Sem versão' : 'Sem resposta'}</label></div>`, (dlg) => {
            const l = (dlg.querySelector('input:checked') || {}).value;
            if (l) {
                /* o lançamento à mão vale mesmo que um scanner tenha lido outra letra */
                const p = aula.prova;
                if (zero) { p.versaoDe[cartao] = l; p.origemZero[cartao] = 'manual'; } else {
                    (p.brutas[aula.indice] || (p.brutas[aula.indice] = {}))[cartao] = l;
                    (p.origemBruta[aula.indice] || (p.origemBruta[aula.indice] = {}))[cartao] = 'manual';
                }
                aplicarProva(cartao);
                registrarProva();
            } else apagarNaProva([cartao]);
            if (camera) camera.esquecer(cartao);
            if (canal) canal.enviar('esquecer', { questaoId: idEtapa(), cartao });
            guardar(); PS.salvar(); mudou();
        }, { confirmar: 'Salvar' });
    }

    function respostaManual(cartao) {
        if (comVersoes()) { respostaManualProva(cartao); return; }
        const t = turmaDaAula();
        const a = PS.alunosAtivos(t).find((x) => x.cartao === cartao);
        const q = questaoApresentada();
        const atual = respostasAtuais()[cartao];
        PS.dialogo(`<h2>${esc(a.nome || 'Cartão ' + cartao)}</h2><p class="sub">Lançar a resposta à mão (por exemplo, aluno sem cartão).</p>
            <div class="escolher-letra">${q.opcoes.map((o, k) => `<label class="${atual === L[k] ? 'marcada' : ''}"><input type="radio" name="letra" value="${L[k]}" ${atual === L[k] ? 'checked' : ''}><span class="letra letra-${L[k]}">${L[k]}</span> ${PS.html(o.texto)}</label>`).join('')}
            <label><input type="radio" name="letra" value="" ${!atual ? 'checked' : ''}> Sem resposta</label></div>`, (dlg) => {
            const l = (dlg.querySelector('input:checked') || {}).value;
            const s = garantirSessao();
            if (l) Dados.registrarResposta(s, t, cartao, l, 'manual');
            else Dados.apagarResposta(s, cartao);
            if (camera) camera.esquecer(cartao);
            if (canal) canal.enviar('esquecer', { questaoId: questaoCrua().id, cartao });
            descartarSeVazia(s);
            PS.salvar(); mudou();
        }, { confirmar: 'Salvar' });
    }

    function ajustes() {
        const cfg = PS.d.config;
        PS.dialogo(`<h2>Ajustes da aula</h2>
            <label for="aj-lista">Lista de alunos no telão</label>
            <select id="aj-lista"><option value="leitura">Só durante a leitura dos cartões</option><option value="sempre">Sempre</option><option value="nunca">Nunca</option></select>
            <label class="interruptor"><input type="checkbox" id="aj-esconder" ${aula.telao.esconderRespostas ? 'checked' : ''}> Esconder as respostas individuais no telão (mesmo ao revelar)</label>
            <label class="interruptor"><input type="checkbox" id="aj-aparelhos" ${aula.aceitarAparelhos ? 'checked' : ''}> Aceitar respostas pelo aparelho dos alunos (aula remota/híbrida)</label>
            <label class="interruptor"><input type="checkbox" id="aj-travar" ${cfg.cronometro.travarAoZerar ? 'checked' : ''}> Encerrar as respostas quando a contagem regressiva zerar</label>
            <label class="interruptor"><input type="checkbox" id="aj-som" ${cfg.leitura.som ? 'checked' : ''}> Bipe a cada cartão lido</label>
            <p class="sub">Estes ajustes ficam guardados para as próximas aulas.</p>`, (dlg) => {
            aula.telao = { lista: dlg.querySelector('#aj-lista').value, esconderRespostas: dlg.querySelector('#aj-esconder').checked };
            aula.aceitarAparelhos = dlg.querySelector('#aj-aparelhos').checked;
            cfg.telao = Object.assign({}, aula.telao);
            cfg.cronometro.travarAoZerar = dlg.querySelector('#aj-travar').checked;
            cfg.leitura.som = dlg.querySelector('#aj-som').checked;
            PS.salvar(); mudou();
        }, { aoAbrir: (dlg) => { dlg.querySelector('#aj-lista').value = aula.telao.lista; }, confirmar: 'Salvar' });
    }

    Object.assign(PS.acoes, {
        'comecar-aula': (e, b) => PS.comecarAula(b.dataset.turma, b.dataset.conjunto),
        'comecar-outro': (e, b) => {
            const todos = Dados.ativos(PS.d.conjuntos).sort((a, x) => a.titulo.localeCompare(x.titulo, 'pt-BR'));
            PS.dialogo(`<h2>Qual conjunto?</h2><div class="lista-marcar rolar">${todos.map((c, i) => `<label><input type="radio" name="c" value="${c.id}" ${i === 0 ? 'checked' : ''}> ${esc(c.titulo)} <small>(${c.questoes.length})</small></label>`).join('')}</div>`,
                (dlg) => { const x = dlg.querySelector('input:checked'); if (x) PS.comecarAula(b.dataset.turma, x.value); }, { confirmar: 'Começar' });
        },
        'aula-anterior': () => { if (!aula || naZero()) return; irPara(comVersoes() && aula.indice === 0 ? -1 : aula.indice - 1); },
        'aula-proxima': () => { if (!aula) return; irPara(naZero() ? 0 : aula.indice + 1); },
        'aula-modo': (e, b) => {
            if (!aula || comVersoes()) return;
            aula.modo = b.dataset.modo === 'prova' ? 'prova' : 'aula';
            if (aula.modo === 'prova') { aula.mostrarGrafico = false; aula.revelar = false; }
            aula.filtro = null;
            mudou();
        },
        'aula-filtro': (e, b) => { if (!aula) return; aula.filtro = b.dataset.filtro; mudou(); },
        'aula-ir': (e, b) => irPara(+b.dataset.indice),
        'aula-grafico': () => { if (!aula || emProva()) return; aula.mostrarGrafico = !aula.mostrarGrafico; mudou(); },
        'aula-revelar': () => { if (!aula || emProva() || !questaoApresentada().corretas.length) return; aula.revelar = !aula.revelar; mudou(); },
        'aula-travar': () => { aula.travada = !aula.travada; mudou(); },
        'aula-cronometro': () => {
            if (!aula) return;
            const c = aula.cronometro;
            if (c.rodando) { c.acumulado = decorrido(); c.rodando = false; } else {
                if (c.modo === 'regressivo' && decorrido() >= c.segundos * 1000) { c.acumulado = 0; c.avisou = false; aula.travada = false; }
                c.inicio = Date.now(); c.rodando = true;
            }
            mudou();
        },
        'aula-cronometro-zerar': () => { const modo = aula.cronometro; aula.cronometro = Object.assign(cronometroNovo(), { modo: modo.modo, segundos: modo.segundos }); mudou(); },
        'aula-limpar': () => PS.confirmar(naZero() ? 'Apagar as versões lidas e ler de novo?' : 'Apagar as respostas desta pergunta e ler de novo?', () => {
            if (comVersoes()) { apagarNaProva(Object.keys(respostasAtuais()).map(Number)); PS.salvar(); } else {
                const s = sessaoAtual();
                if (s) { PS.d.sessoes = PS.d.sessoes.filter((x) => x !== s); delete aula.sessoes[questaoCrua().id]; PS.salvar(); }
            }
            aula.revelar = false; aula.mostrarGrafico = false; aula.travada = false;
            aula.rodada = (aula.rodada || 0) + 1;
            if (camera) camera.novaPergunta({});
            mudou();
        }),
        'aula-resposta-manual': (e, b) => respostaManual(+b.dataset.cartao),
        'aula-telao': () => {
            const url = '../telao/?sala=' + aula.codigo;
            PS.dialogo(`<h2>Telão</h2><p class="sub">No computador ligado ao projetor ou à TV, abra o endereço abaixo e digite o código <strong>${aula.codigo}</strong> — ou abra numa janela deste computador e arraste para a tela do projetor.</p>
                <p class="endereco">${esc(new URL('../telao/', location.href).href)}</p>`, () => { const w = window.open(url, 'provashow-telao'); if (!w) PS.avisar('O navegador bloqueou a janela.'); },
                { confirmar: 'Abrir nesta tela' });
        },
        'aula-ajustes': ajustes,
        'aula-encerrar': () => {
            const c = conjuntoDaAula();
            const feitas = comVersoes() ? c.questoes.filter((x, i) => Object.keys(aula.prova.brutas[i] || {}).length).length : c.questoes.filter((x) => aula.sessoes[x.id]).length;
            PS.dialogo(`<h2>Encerrar a aula ao vivo?</h2><p class="sub">${feitas} de ${c.questoes.length} perguntas têm respostas. Tudo já está guardado nos relatórios.</p>
                <label class="interruptor"><input type="checkbox" id="tirar-fila" ${feitas === c.questoes.length ? 'checked' : ''}> Tirar “${esc(c.titulo)}” da fila da turma</label>`,
                (dlg) => encerrar(dlg.querySelector('#tirar-fila').checked), { confirmar: 'Encerrar' });
        },
        'aula-ler': () => {
            if (!cameraAberta) {
                const lugar = PS.$('#lugar-camera');
                lugar.outerHTML = blocoCamera();
                abrirCamera();
                PS.$('#aula-camera').scrollIntoView({ block: 'nearest' });
            } else if (camera) camera.pausar(!camera.pausado());
            const b = PS.$('[data-acao="aula-ler"]');
            if (b && camera) { b.innerHTML = camera.pausado() ? PS.icone('camera') + ' Continuar leitura' : PS.icone('pausa') + ' Pausar leitura'; b.classList.toggle('lendo', !camera.pausado()); }
            mudou(true);
        },
        'camera-fechar': () => { fecharCamera(); desenharAula(); mudou(true); },
        'camera-trocar': async () => { if (camera) await camera.trocarCamera(); },
        'camera-lanterna': async (e, b) => { b.classList.toggle('btn-principal'); if (camera) await camera.lanterna(b.classList.contains('btn-principal')); },
        'camera-som': (e, b) => { PS.d.config.leitura.som = !PS.d.config.leitura.som; PS.salvar(); b.textContent = PS.d.config.leitura.som ? 'Bipe ligado' : 'Bipe desligado'; }
    });

    document.addEventListener('input', (e) => { if (e.target.id === 'zoom-camera' && camera) camera.zoom(+e.target.value); });

    PS.atalhos.push(
        { tela: 'aula', teclas: ['ArrowLeft', 'PageUp'], f: () => PS.acoes['aula-anterior']() },
        { tela: 'aula', teclas: ['ArrowRight', 'PageDown'], f: () => PS.acoes['aula-proxima']() },
        { tela: 'aula', teclas: ['g', 'G'], f: () => PS.acoes['aula-grafico']() },
        { tela: 'aula', teclas: ['r', 'R'], f: () => PS.acoes['aula-revelar']() },
        { tela: 'aula', teclas: ['t', 'T'], f: () => PS.acoes['aula-cronometro']() },
        { tela: 'aula', teclas: ['l', 'L', ' '], f: () => aula && PS.acoes['aula-ler']() }
    );

    /* a câmera não fica ligada em outras telas */
    PS.aoTrocarTela.push((r) => { if (r.nome !== 'aula' && cameraAberta) fecharCamera(); });

    PS.prontos.push(() => {
        try {
            const guardada = JSON.parse(localStorage.getItem(CHAVE_AULA) || 'null');
            if (guardada && PS.turma(guardada.turmaId) && PS.conjunto(guardada.conjuntoId)) {
                aula = Object.assign({ cronometro: cronometroNovo(), telao: Object.assign({}, PS.d.config.telao), aceitarAparelhos: true }, guardada);
                ligarCanal();
            }
        } catch (erro) { /* começa sem aula */ }
    });

    /* testes: a câmera embutida lendo uma imagem */
    PS.cameraDaAula = () => camera;
})();
