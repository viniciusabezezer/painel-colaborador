/* Testes da parte que não depende de navegador: resumo SHA-256, código único,
   leitura da lista colada, QR e posicionamento das marcas.
   Rode com:  node --test provas/test/            */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const app = path.join(__dirname, '..', 'js');
const sha256 = require(path.join(app, 'sha256.js'));
const identificacao = require(path.join(app, 'identificacao.js'));
const lista = require(path.join(app, 'lista.js'));
const qr = require(path.join(app, 'qr.js'));
const saida = require(path.join(app, 'saida.js'));
global.PDFLib = require(path.join(__dirname, '..', 'vendor', 'pdf-lib.min.js'));
const pdf = require(path.join(app, 'pdf.js'));

const CHAVE = 'malu-2026';

/* ===== SHA-256 ===== */

test('sha256 bate com os vetores oficiais', () => {
    assert.equal(sha256.hex(''), 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    assert.equal(sha256.hex('abc'), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
    assert.equal(sha256.hex('a'.repeat(1000)), '41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3');
});

test('sha256 trata acento como UTF-8, não como byte solto', () => {
    assert.equal(sha256.utf8Bytes('ç').length, 2);
    assert.notEqual(sha256.hex('JOSE'), sha256.hex('JOSÉ'));
});

/* ===== identificação ===== */

test('o código traz escola, ano, bimestre, turma, número, componente e verificador', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, componente: 'LIN',
        nome: 'josé ítalo gonçalves', chave: CHAVE
    });
    assert.match(prova.id, /^MLS-2026-B3-1A-007-LIN-[0-9A-HJKMNP-TV-Z]{4}$/);
    assert.equal(prova.numeroCurto, '07');
    assert.equal(prova.nome, 'JOSÉ ÍTALO GONÇALVES');
    assert.equal(prova.conteudoQr, 'MLSPROVA1|' + prova.id + '|1A|007|JOSE+ITALO+GONCALVES|');
    assert.equal(prova.matricula, '');
});

test('sem numeração, a ordem alfabética manda e o código não depende da ordem colada', () => {
    const alunos = ['Zilda Maria', 'ana beatriz', 'Ítalo Ferreira', 'Bruno Dias'];
    const primeira = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '3B', componente: 'MAT', alunos: alunos, chave: CHAVE });
    const segunda = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '3B', componente: 'MAT', alunos: alunos.slice().reverse(), chave: CHAVE });
    assert.deepEqual(primeira.map((p) => p.id), segunda.map((p) => p.id));
    assert.deepEqual(primeira.map((p) => p.nome), ['ANA BEATRIZ', 'BRUNO DIAS', 'ÍTALO FERREIRA', 'ZILDA MARIA']);
});

test('lista numerada usa o número da chamada e completa quem veio sem número', () => {
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'RED', chave: CHAVE,
        alunos: [{ nome: 'Zilda', numero: 7 }, { nome: 'Ana', numero: 3 }, { nome: 'Bruno' }]
    });
    assert.deepEqual(provas.map((p) => p.numeroCurto), ['01', '03', '07']);
    assert.deepEqual(provas.map((p) => p.nome), ['BRUNO', 'ANA', 'ZILDA']);
});

test('cada componente e cada turma dão códigos diferentes para o mesmo aluno', () => {
    const base = { ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, nome: 'ANA', chave: CHAVE };
    const codigos = new Set(['RED', 'LIN', 'NAT', 'HUM', 'MAT'].map(function (componente) {
        return identificacao.identificar(Object.assign({}, base, { componente: componente })).id;
    }));
    assert.equal(codigos.size, 5);
    assert.notEqual(
        identificacao.identificar(Object.assign({}, base, { componente: 'MAT' })).verificador,
        identificacao.identificar(Object.assign({}, base, { componente: 'MAT', turma: '1B' })).verificador
    );
});

test('conferência aceita o código certo e recusa nome, turma e chave trocados', () => {
    const prova = identificacao.identificar({ ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, componente: 'LIN', nome: 'Ana Beatriz', chave: CHAVE });

    assert.equal(identificacao.conferir(prova.conteudoQr, null, CHAVE).valido, true);
    assert.equal(identificacao.conferir(prova.id + '\n' + prova.nome, null, CHAVE).valido, true, 'o QR antigo, de duas linhas, continua valendo');
    assert.equal(identificacao.conferir(prova.id, 'ana  beatriz', CHAVE).valido, true, 'espaço sobrando não muda o resultado');
    assert.equal(identificacao.conferir(prova.id, 'Bruno Dias', CHAVE).valido, false);
    assert.equal(identificacao.conferir(prova.id.replace('-1A-', '-1B-'), 'Ana Beatriz', CHAVE).valido, false);
    assert.equal(identificacao.conferir(prova.conteudoQr, null, 'outra-chave').valido, false);
    assert.equal(identificacao.conferir('qualquer coisa', 'Ana', CHAVE).motivo, 'formato');
    assert.equal(identificacao.conferir(prova.id, '', CHAVE).motivo, 'sem-nome');
});

test('o QR novo leva nome, turma, título, código e a matrícula, e deixa a credencial do cartão de fora', () => {
    const qrProva = require(path.join(app, 'qrprova.js'));
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, componente: 'LIN',
        nome: "José d'Ávila", chave: CHAVE,
        titulo: 'Avaliação Bimestral de Linguagens e Códigos',
        matricula: '20260007',
        credencial: 'TOKEN-DO-CARTAO-QUE-NAO-PODE',
        token: 'segredo-do-cartao'
    });
    const lido = qrProva.ler(prova.conteudoQr);

    assert.equal(prova.conteudoQr.split('|')[0], 'MLSPROVA1');
    assert.equal(lido.formato, 'MLSPROVA1');
    assert.equal(lido.codigo, prova.id);
    assert.equal(lido.turma, '1A');
    assert.equal(lido.numero, '007');
    assert.equal(lido.nome, 'JOSE D AVILA');
    assert.equal(lido.titulo, 'AVALIACAO BIMESTRAL');
    assert.equal(lido.matricula, '20260007');
    assert.equal(identificacao.conferir(prova.conteudoQr, null, CHAVE).valido, true);
    assert.ok(!/TOKEN|CARTAO|segredo|credencial/i.test(prova.conteudoQr));
    assert.equal(qrProva.ler('MLSPRESENTE|credencial|abc'), null);
    assert.equal(qrProva.matriculaLimpa('TOKEN-DO-CARTAO'), '');

    const semMatricula = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, componente: 'LIN',
        nome: 'Ana', chave: CHAVE, titulo: 'Avaliação'
    });
    assert.equal(semMatricula.conteudoQr.endsWith('|AVALIACAO'), true);
    assert.equal(qrProva.ler(semMatricula.conteudoQr).matricula, '');
});

test('aluno inativo não recebe código, e a matrícula da lista entra no QR', () => {
    const lote = lista.lerLote([
        'TURMA 1A',
        '07 - Estudante Fictício 07 - 20260007',
        '08;Estudante Fictício 08;20260008'
    ].join('\n'));
    assert.equal(lote.turmas[0].alunos[0].matricula, '20260007');
    assert.equal(lote.turmas[0].alunos[0].nome, 'Estudante Fictício 07');
    assert.equal(lote.turmas[0].alunos[1].matricula, '20260008');

    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', chave: CHAVE,
        titulo: 'Avaliação Bimestral',
        alunos: lote.turmas[0].alunos.concat([
            { nome: 'Estudante Fictício 09', numero: 9, matricula: '20260009', ativo: false }
        ])
    });
    assert.deepEqual(provas.map((p) => p.numeroCurto), ['07', '08']);
    assert.equal(provas[0].matricula, '20260007');
    assert.match(provas[0].conteudoQr, /\|20260007$/);
    assert.ok(provas[0].conteudoQr.includes('|ESTUDANTE+FICTICIO+07|'));
});

test('o QR novo cabe na versão 6, para continuar legível no tamanho impresso', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 7, componente: 'LIN',
        nome: 'Maria Aparecida dos Santos de Oliveira Souza',
        titulo: 'Avaliação Bimestral de Linguagens e Códigos',
        matricula: '202600123456',
        chave: CHAVE
    });
    const matriz = qr.matriz(prova.conteudoQr);
    assert.ok(matriz.tamanho <= 41, 'versão do QR ficou em ' + matriz.tamanho + ' módulos: ' + prova.conteudoQr);
    assert.match(prova.conteudoQr, /^[A-Z0-9|+-]+$/);
});

/* ===== leitura da lista ===== */

test('lote com título de turma, planilha e turma na linha', () => {
    const resultado = lista.lerLote([
        'TURMA 1A',
        '01 - Ana Beatriz Lima',
        '02 - Bruno Dias',
        'TURMA 1B',
        'Nº;NOME;TURMA',
        '7;CARLA MENDES;1B',
        '3B - JOSÉ CARLOS',
        '20250012,MARIA DE FÁTIMA,2C',
        'PEDRO ALVES - 3A'
    ].join('\n'));

    assert.deepEqual(resultado.turmas.map((t) => t.turma), ['1A', '1B', '2C', '3A', '3B']);
    assert.deepEqual(resultado.turmas[0].alunos, [
        { nome: 'Ana Beatriz Lima', numero: 1 },
        { nome: 'Bruno Dias', numero: 2 }
    ]);
    assert.deepEqual(resultado.turmas[1].alunos, [{ nome: 'CARLA MENDES', numero: 7 }]);
    assert.equal(resultado.turmas[2].alunos[0].matricula, '20250012');
    assert.equal(resultado.turmas[2].alunos[0].nome, 'MARIA DE FÁTIMA');
    assert.equal(resultado.total, 6);
    assert.deepEqual(resultado.ignoradas, ['Nº;NOME;TURMA']);
});

test('numeração da chamada não é confundida com turma', () => {
    const resultado = lista.lerLote('TURMA 2B\n1 - Ana Cláudia\n2 - Carlos Alberto');
    assert.deepEqual(resultado.turmas.map((t) => t.turma), ['2B']);
    assert.deepEqual(resultado.turmas[0].alunos.map((a) => a.nome), ['Ana Cláudia', 'Carlos Alberto']);
});

test('turma escrita de outros jeitos ainda é reconhecida', () => {
    ['3B', '3º B', '3-B', 'TURMA 3 B', '3ª SERIE B'].forEach(function (escrita) {
        assert.equal(lista.reconhecerTurma(escrita), '3B', escrita);
    });
});

test('aluno sem turma nenhuma fica separado em vez de entrar na turma errada', () => {
    const resultado = lista.lerLote('Ana Beatriz Lima\nBruno Dias');
    assert.equal(resultado.turmas.length, 0);
    assert.equal(resultado.semTurma.length, 2);
});

test('nome repetido na mesma turma é avisado, mas os dois recebem código', () => {
    const resultado = lista.lerLote('TURMA 1C\nAna Lima\nANA LIMA');
    assert.equal(resultado.repetidos.length, 1);
    const provas = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '1C', componente: 'MAT', alunos: resultado.turmas[0].alunos, chave: CHAVE });
    assert.notEqual(provas[0].id, provas[1].id);
});

/* ===== QR ===== */

test('o QR cobre exatamente os módulos escuros e grava acento', () => {
    const conteudo = 'MLS-2026-B3-1A-007-LIN-DRYT\nJOSÉ ÍTALO GONÇALVES';
    const matriz = qr.matriz(conteudo);
    const retangulos = qr.retangulos(conteudo);

    let escuros = 0;
    matriz.linhas.forEach((linha) => linha.forEach((celula) => { if (celula) escuros++; }));
    const cobertos = retangulos.formas.reduce((soma, forma) => soma + forma.largura, 0);

    assert.equal(cobertos, escuros);
    assert.ok(retangulos.formas.length < escuros, 'junta módulos vizinhos em vez de desenhar um por um');
    assert.equal(retangulos.tamanho, matriz.tamanho);
});

/* ===== posição das marcas ===== */

test('o cabeçalho marcado na prova fica exatamente onde foi marcado', () => {
    const altura = 29.7 * pdf.CM;
    const caixa = pdf.resolverCaixa(
        { xCm: 1, yCm: 0.6, larguraCm: 19, alturaCm: 2.5 },
        21 * pdf.CM, altura, { escala: 1, dx: 0, dy: 0 }
    );
    assert.ok(Math.abs(caixa.x / pdf.CM - 1) < 0.01);
    assert.ok(Math.abs((altura - caixa.y - caixa.altura) / pdf.CM - 0.6) < 0.01, 'a medida é do topo da folha');
    assert.ok(Math.abs(caixa.largura / pdf.CM - 19) < 0.01);
    assert.ok(Math.abs(caixa.altura / pdf.CM - 2.5) < 0.01);
});

test('cabeçalho marcado sobre a prova acompanha a redução dela', () => {
    const altura = 29.7 * pdf.CM;
    /* Faixa de 3,5 cm aberta no topo: a folha encolhe e desce. */
    const escala = (29.7 - 3.5) / 29.7;
    const caixa = pdf.resolverCaixa(
        { xCm: 2, yCm: 5, larguraCm: 10, alturaCm: 2.5 },
        21 * pdf.CM, altura,
        { escala: escala, dx: (21 * pdf.CM * (1 - escala)) / 2, dy: 0 }
    );
    const topo = (altura - caixa.y - caixa.altura) / pdf.CM;
    assert.ok(Math.abs(topo - (3.5 + 5 * escala)) < 0.03, 'cai em ' + topo.toFixed(2) + ' cm');
    assert.ok(Math.abs(caixa.largura / pdf.CM - 10 * escala) < 0.01, 'a largura encolhe junto');
});

test('cabeçalho na faixa que o app abriu não encolhe com a prova', () => {
    const altura = 29.7 * pdf.CM;
    const escala = (29.7 - 3.5) / 29.7;
    const caixa = pdf.resolverCaixa(
        { xCm: 1, yCm: 0.5, larguraCm: 19, alturaCm: 2.5, noEspacoAberto: true },
        21 * pdf.CM, altura, { escala: escala, dx: 0, dy: 0 }
    );
    assert.ok(Math.abs(caixa.largura / pdf.CM - 19) < 0.01, 'largura cheia na faixa nova');
    assert.ok(Math.abs((altura - caixa.y - caixa.altura) / pdf.CM - 0.5) < 0.01);
});

test('o cabeçalho fica dentro da folha mesmo se pedirem grande demais', () => {
    const caixa = pdf.resolverCaixa({ xCm: 30, yCm: 40, larguraCm: 40, alturaCm: 40 }, 21 * pdf.CM, 29.7 * pdf.CM, null);
    assert.ok(caixa.x >= 2 && caixa.y >= 2);
    assert.ok(caixa.largura <= 21 * pdf.CM && caixa.altura <= 29.7 * pdf.CM);
});

test('o nome comprido encolhe até caber, sem cortar', () => {
    /* Fonte de mentirinha: cada caractere mede 5 pontos por tamanho 10. */
    const fonte = { widthOfTextAtSize: (texto, tamanho) => texto.length * tamanho * 0.5 };
    const nome = 'JOSÉ ÍTALO GONÇALVES DA CONCEIÇÃO FILHO NETO';
    const encaixado = pdf.encaixarNome(fonte, nome, 11, 120, 2, 5);
    assert.ok(encaixado.tamanho < 11, 'diminuiu a fonte');
    assert.equal(encaixado.linhas.join(' '), nome, 'não perdeu nenhum pedaço do nome');
    assert.ok(encaixado.linhas.length <= 2);
});

test('caractere fora do repertório do PDF vira equivalente simples', () => {
    /* Aspas curvas, travessão e reticências aparecem em cabeçalho copiado do
       Word e não existem no WinAnsi das fontes padrão do PDF. */
    assert.equal(pdf.textoSeguro('JOÃO “ZÉ” — 1ª… ok'), 'JOÃO "ZÉ" - 1ª... ok');
    assert.equal(pdf.textoSeguro('ANA 😀'), 'ANA  ');
    assert.equal(pdf.textoSeguro('JOSÉ ÍTALO GONÇALVES'), 'JOSÉ ÍTALO GONÇALVES', 'acento do português passa intacto');
});

/* ===== saída ===== */

test('o CSV sai com ponto e vírgula, BOM e as colunas da conferência', () => {
    const provas = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', alunos: ['Ana; Maria', 'Bruno'], chave: CHAVE });
    const csv = saida.montarCsv(provas, { serieNome: '1ª SÉRIE', bimestre: 'B3', ano: '2026' });
    const linhas = csv.split('\r\n');

    assert.ok(csv.startsWith('﻿'), 'o BOM faz o Excel abrir com acento certo');
    assert.equal(linhas[0].replace('﻿', ''), 'NUMERO;ALUNO;TURMA;SERIE;COMPONENTE;BIMESTRE;ANO;IDENTIFICACAO');
    assert.ok(linhas[1].includes('"ANA; MARIA"'), 'ponto e vírgula no nome sai entre aspas');
    assert.equal(linhas.length, 3);
});

test('o nome do arquivo identifica a turma e o componente', () => {
    assert.equal(
        saida.nomeArquivo('PROVA', { ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN' }, 'pdf'),
        'PROVA-2026-B3-1A-LIN.pdf'
    );
});

/* ===== geração do PDF ===== */

test('prova de uma página: capa e uma página em branco por aluno, com o tamanho da folha original', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    const folha = original.addPage([21 * pdf.CM, 29.7 * pdf.CM]);
    folha.drawText('ALUNO (A):', { x: 60, y: 760, size: 11 });
    const bytes = await original.save();

    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', chave: CHAVE,
        alunos: ['Ana Beatriz', 'Bruno Dias', 'Carla Mendes']
    });

    const gerado = await pdf.montarPrimeirasPaginas({
        arquivo: { bytes: bytes, tipo: 'pdf' },
        identificacoes: provas,
        cabecalho: { xCm: 1, yCm: 0.6, larguraCm: 19, alturaCm: 2.5 },
        serieNome: '1ª SÉRIE'
    });

    const conferido = await global.PDFLib.PDFDocument.load(gerado);
    /* Uma página só é número ímpar: cada capa ganha uma página em branco
       atrás, para a capa seguinte não cair no verso na impressão frente e verso. */
    assert.equal(conferido.getPageCount(), 6);
    [1, 3, 5].forEach((i) => assert.ok(!conferido.getPage(i).node.Contents(), 'a página ' + (i + 1) + ' sai em branco'));
    const tamanho = conferido.getPage(0).getSize();
    assert.ok(Math.abs(tamanho.width - 21 * pdf.CM) < 0.5);
    assert.ok(Math.abs(tamanho.height - 29.7 * pdf.CM) < 0.5);
});

/* Página e fontes de mentirinha, para ler exatamente o que o cabeçalho
   escreve, sem precisar abrir o PDF de volta. */
function paginaDeTeste() {
    const textos = [];
    const retangulos = [];
    return {
        textos: textos,
        retangulos: retangulos,
        drawText: (texto, opcoes) => textos.push(Object.assign({ texto: texto }, opcoes)),
        drawRectangle: (opcoes) => retangulos.push(opcoes),
        drawLine: () => {},
        escrito: () => textos.map((t) => t.texto).join(' | ')
    };
}

const FONTES_DE_TESTE = (function () {
    const fonte = (fator) => ({ widthOfTextAtSize: (texto, tamanho) => texto.length * tamanho * fator });
    return { normal: fonte(0.5), negrito: fonte(0.55), mono: fonte(0.6), titulo: fonte(0.52) };
})();

test('o cabeçalho escreve nome, série, turma, número e código — e nada do que a prova já diz', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: 'LIN',
        nome: 'José Ítalo Gonçalves', chave: CHAVE
    });
    const pagina = paginaDeTeste();
    pdf.desenharCabecalho(pagina, FONTES_DE_TESTE, prova, { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.5 * pdf.CM }, { serieNome: '1ª SÉRIE' });

    const escrito = pagina.escrito();
    assert.ok(!/ALUNO/.test(escrito), 'sem a palavra ALUNO(A)');
    const linhaTurma = pagina.textos.filter((t) => /TURMA 1A/.test(t.texto))[0];
    const daData = pagina.textos.filter((t) => /^DATA:/.test(t.texto))[0];
    assert.equal(daData.y, linhaTurma.y, 'a data fica na linha da série e da turma');
    assert.match(escrito, /JOSÉ ÍTALO GONÇALVES/);
    assert.match(escrito, /1ª SÉRIE {3}· {3}TURMA 1A {3}· {3}Nº 03/);
    assert.ok(escrito.includes(prova.id), 'o código sai legível ao lado dos dados');
    assert.ok(!escrito.includes('MLSPROVA1'), 'o formato do QR não substitui o código escrito');
    assert.ok(!/LINGUAGENS/i.test(escrito), 'não repete o componente, que o cabeçalho da prova já traz');
    assert.ok(!/SABOIA|BIMESTRE/i.test(escrito), 'não repete escola nem bimestre');
});

test('o cabeçalho do gabarito cabe num quarto de folha A4', async () => {
    /* A folha do gabarito é A6 (10,5 x 14,85 cm): o bloco da capa da prova, de
       19 cm, não serve, e os quadros de acertos e a data ficam de fora. */
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '3A', numero: 1, componente: 'HUM',
        nome: 'Ana Beatriz Lima de Souza', chave: CHAVE
    });

    const pagina = paginaDeTeste();
    const caixa = { x: 0.5 * pdf.CM, y: 12 * pdf.CM, largura: 9.5 * pdf.CM, altura: 1.6 * pdf.CM };
    pdf.desenharCabecalho(pagina, FONTES_DE_TESTE, prova, caixa, {
        serieNome: '3ª SÉRIE', incluirCorrecao: false, incluirData: false, ladoQrCm: 1.35
    });

    const escrito = pagina.escrito();
    assert.match(escrito, /ANA BEATRIZ LIMA DE SOUZA/);
    assert.match(escrito, /TURMA 3A/);
    assert.ok(escrito.includes(prova.id), 'o código sai no gabarito');
    assert.ok(!/ACERTOS|PONTOS/.test(escrito), 'sem os quadros de acertos, que são da capa da prova');
    assert.ok(!/DATA/.test(escrito), 'sem a linha de data, que não cabe numa folha pequena');

    /* Nada do bloco pode passar da folha: é o que garante que ele não invada as
       marcas de alinhamento do lado de fora. */
    pagina.textos.forEach(function (texto) {
        assert.ok(texto.x >= caixa.x - 1 && texto.x <= caixa.x + caixa.largura,
            'o texto "' + texto.texto.slice(0, 20) + '" fica dentro do bloco');
    });
    pagina.retangulos.forEach(function (r) {
        assert.ok(r.x >= caixa.x - 1 && r.x + r.width <= caixa.x + caixa.largura + 1, 'desenho dentro da largura do bloco');
        assert.ok(r.y >= caixa.y - 1 && r.y + r.height <= caixa.y + caixa.altura + 1, 'desenho dentro da altura do bloco');
    });
});

test('a mesma prova e o mesmo gabarito de um aluno levam o mesmo código', () => {
    /* É o que faz a folha de respostas e a prova se cruzarem: as duas saem da
       mesma chamada, com os mesmos dados. */
    const dados = {
        ano: '2026', bimestre: 'B3', turma: '3A', componente: 'HUM', chave: CHAVE,
        alunos: [{ nome: 'Ana Beatriz', numero: 1 }, { nome: 'Bruno Dias', numero: 2 }]
    };
    const naProva = identificacao.identificarTurma(dados);
    const noGabarito = identificacao.identificarTurma(dados);
    assert.deepEqual(noGabarito.map((p) => p.id), naProva.map((p) => p.id));
    assert.deepEqual(noGabarito.map((p) => p.conteudoQr), naProva.map((p) => p.conteudoQr));
});

test('o nome é o maior elemento do cabeçalho', () => {
    const prova = identificacao.identificar({ ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: 'LIN', nome: 'Ana Lima', chave: CHAVE });
    const pagina = paginaDeTeste();
    pdf.desenharCabecalho(pagina, FONTES_DE_TESTE, prova, { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.5 * pdf.CM }, { serieNome: '1ª SÉRIE' });

    const doNome = pagina.textos.filter((t) => t.texto === 'ANA LIMA')[0];
    const maiorDosOutros = Math.max.apply(null, pagina.textos.filter((t) => t.texto !== 'ANA LIMA').map((t) => t.size));
    assert.ok(doNome.size > maiorDosOutros, 'nome em ' + doNome.size + 'pt contra ' + maiorDosOutros + 'pt');
});

test('sem QR, o código continua saindo; o QR encaixa na altura do bloco', () => {
    const prova = identificacao.identificar({ ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: 'LIN', nome: 'Ana Lima', chave: CHAVE });
    const caixa = { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.5 * pdf.CM };

    const semQr = paginaDeTeste();
    pdf.desenharCabecalho(semQr, FONTES_DE_TESTE, prova, caixa, { serieNome: '1ª SÉRIE', incluirQr: false });
    assert.ok(semQr.escrito().includes(prova.id));
    /* Sem QR sobram só a moldura e o fundo; com QR vêm centenas de módulos. */
    assert.ok(semQr.retangulos.length < 5, 'nenhum módulo de QR desenhado');

    const comQr = paginaDeTeste();
    pdf.desenharCabecalho(comQr, FONTES_DE_TESTE, prova, caixa, { serieNome: '1ª SÉRIE' });
    assert.ok(comQr.retangulos.length > 100, 'o QR sai desenhado em retângulos');

    const fundoQr = comQr.retangulos.filter((r) => r.width === r.height && r.width > 40)[0];
    assert.ok(fundoQr, 'o QR é quadrado');
    assert.ok(fundoQr.width <= caixa.altura, 'e cabe na altura do cabeçalho');
    assert.ok(fundoQr.x + fundoQr.width <= caixa.x + caixa.largura, 'e dentro da largura');
});

test('o logotipo da escola entra no cabeçalho, do lado oposto ao QR, sem invadir o texto', () => {
    const prova = identificacao.identificar({ ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: 'LIN', nome: 'Ana Lima', chave: CHAVE });
    const caixa = { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.5 * pdf.CM };
    const imagens = [];
    const pagina = paginaDeTeste();
    pagina.drawImage = (imagem, opcoes) => imagens.push(opcoes);
    const fontes = Object.assign({ logo: { width: 192, height: 192 } }, FONTES_DE_TESTE);
    pdf.desenharCabecalho(pagina, fontes, prova, caixa, { serieNome: '1ª SÉRIE' });

    assert.equal(imagens.length, 1, 'o logo é desenhado uma vez');
    const logo = imagens[0];
    assert.ok(logo.x >= caixa.x && logo.x + logo.width < caixa.x + caixa.largura / 2, 'o logo fica à esquerda');
    assert.ok(logo.height <= caixa.altura && logo.y >= caixa.y, 'e cabe na altura do cabeçalho');
    const textoMaisAEsquerda = Math.min.apply(null, pagina.textos.map((t) => t.x));
    assert.ok(textoMaisAEsquerda > logo.x + logo.width, 'o texto começa depois do logo');
});

test('as primeiras páginas saem com o logo.png embutido', async () => {
    const fs = require('node:fs');
    const original = await global.PDFLib.PDFDocument.create();
    original.addPage([21 * pdf.CM, 29.7 * pdf.CM]).drawText('PROVA', { x: 60, y: 700, size: 11 });
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', chave: CHAVE, alunos: ['Ana Beatriz']
    });
    const gerado = await pdf.montarPrimeirasPaginas({
        arquivo: { bytes: await original.save(), tipo: 'pdf' },
        identificacoes: provas,
        logo: new Uint8Array(fs.readFileSync(path.join(__dirname, '..', 'logo.png')))
    });
    const conferido = await global.PDFLib.PDFDocument.load(gerado);
    const recursos = conferido.getPage(0).node.Resources().toString();
    assert.match(recursos, /XObject/, 'a página traz a imagem do logo');
});

test('com prova de várias páginas, cada aluno leva a capa com cabeçalho e o verso sem cabeçalho', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    ['CAPA', 'VERSO', 'TERCEIRA'].forEach((texto) => {
        original.addPage([21 * pdf.CM, 29.7 * pdf.CM]).drawText(texto, { x: 60, y: 700, size: 11 });
    });
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', chave: CHAVE,
        alunos: ['Ana Beatriz', 'Bruno Dias', 'Carla Mendes']
    });
    const gerado = await pdf.montarPrimeirasPaginas({
        arquivo: { bytes: await original.save(), tipo: 'pdf' }, identificacoes: provas
    });
    const conferido = await global.PDFLib.PDFDocument.load(gerado);
    assert.equal(conferido.getPageCount(), 6, 'duas páginas por aluno; a terceira página não entra');

    /* A capa recebe o cabeçalho (fontes e desenho próprios); o verso só
       carrega a página original, incorporada como um único objeto. */
    const fontesDa = (i) => {
        const fontes = conferido.getPage(i).node.Resources().lookup(global.PDFLib.PDFName.of('Font'));
        return fontes ? fontes.keys().length : 0;
    };
    for (let aluno = 0; aluno < 3; aluno++) {
        assert.ok(fontesDa(aluno * 2) > 0, 'a capa do aluno ' + (aluno + 1) + ' traz o cabeçalho');
        assert.equal(fontesDa(aluno * 2 + 1), 0, 'o verso do aluno ' + (aluno + 1) + ' sai sem cabeçalho');
    }
});

test('o cabeçalho traz o nome da avaliação e o espaço para a data, sem vazar da moldura', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: 'LIN',
        nome: 'José Ítalo Gonçalves da Conceição Ribeiro Albuquerque', chave: CHAVE
    });
    const caixa = { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.5 * pdf.CM };
    const pagina = paginaDeTeste();
    pdf.desenharCabecalho(pagina, FONTES_DE_TESTE, prova, caixa, {
        serieNome: '1ª SÉRIE', avaliacao: 'Avaliação Bimestral de Linguagens'
    });
    const escrito = pagina.escrito();
    assert.match(escrito, /AVALIAÇÃO BIMESTRAL DE LINGUAGENS/);
    assert.match(escrito, /DATA: _+\/_+\/_+/);
    const nome = pagina.textos.filter((t) => /JOSÉ/.test(t.texto))[0];
    const outros = pagina.textos.filter((t) => !/JOSÉ|ALBUQUERQUE|CONCEIÇÃO/.test(t.texto));
    assert.ok(nome.size >= Math.max.apply(null, outros.map((t) => t.size)), 'o nome continua o maior');
    const daAvaliacao = pagina.textos.filter((t) => /AVALIAÇÃO BIMESTRAL/.test(t.texto))[0];
    assert.notEqual(daAvaliacao.font, nome.font, 'a avaliação usa uma fonte diferente da do nome');
    assert.ok(daAvaliacao.size >= nome.size * 0.7, 'a avaliação sai grande: ' + daAvaliacao.size + 'pt contra ' + nome.size + 'pt do nome');
    pagina.textos.forEach((t) => {
        assert.ok(t.y >= caixa.y && t.y + t.size <= caixa.y + caixa.altura + 0.01, '"' + t.texto + '" dentro da moldura');
    });
});

test('a prova reserva sai com capa e verso, sem nome, sem QR e sem código', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    ['CAPA', 'VERSO'].forEach((texto) => {
        original.addPage([21 * pdf.CM, 29.7 * pdf.CM]).drawText(texto, { x: 60, y: 700, size: 11 });
    });
    const gerado = await pdf.montarProvaGenerica({
        arquivo: { bytes: await original.save(), tipo: 'pdf' },
        turma: '1A', serieNome: '1ª SÉRIE', avaliacao: 'Avaliação Bimestral',
        cabecalho: { incluirQr: true, incluirCodigo: true }
    });
    const conferido = await global.PDFLib.PDFDocument.load(gerado);
    assert.equal(conferido.getPageCount(), 2, 'uma prova só: capa e verso');

    const pagina = paginaDeTeste();
    pdf.desenharCabecalho(pagina, FONTES_DE_TESTE,
        { generica: true, nome: '', turma: '1A', numeroCurto: '______', id: '' },
        { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.8 * pdf.CM },
        { serieNome: '1ª SÉRIE', avaliacao: 'Avaliação Bimestral', incluirQr: false, incluirCodigo: false });
    const escrito = pagina.escrito();
    assert.match(escrito, /AVALIAÇÃO BIMESTRAL/);
    assert.match(escrito, /1ª SÉRIE {3}· {3}TURMA 1A {3}· {3}Nº _+/);
    assert.match(escrito, /DATA:/);
    assert.ok(!/MLS-/.test(escrito), 'sem código');
    assert.ok(pagina.retangulos.length < 5, 'sem QR');
});

test('quatro gabaritos por folha A4, sem reduzir a folha de um quarto', async () => {
    /* Um quarto de A4 é 10,5 x 14,85 cm: quatro cabem numa A4 em tamanho
       original, que é o que preserva as marcas da leitura óptica. */
    const original = await global.PDFLib.PDFDocument.create();
    const folha = original.addPage([10.5 * pdf.CM, 14.85 * pdf.CM]);
    folha.drawText('GABARITO', { x: 20, y: 380, size: 8 });
    const bytes = await original.save();

    const alunos = [];
    for (let i = 1; i <= 6; i++) alunos.push({ nome: 'ALUNO ' + i, numero: i });
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '3A', componente: 'HUM', chave: CHAVE, alunos: alunos
    });

    const gerado = await pdf.montarGabaritosEmQuartos({
        arquivo: { bytes: bytes, tipo: 'pdf' },
        identificacoes: provas,
        serieNome: '3ª SÉRIE',
        cabecalho: { xCm: 0.5, yCm: 0.3, larguraCm: 9.5, alturaCm: 1.6, incluirCorrecao: false, incluirData: false, ladoQrCm: 1.35 }
    });

    assert.ok(gerado.escalaUsada > 0.99, 'a folha entra em tamanho original (escala ' + gerado.escalaUsada.toFixed(3) + ')');

    const documento = await global.PDFLib.PDFDocument.load(gerado);
    assert.equal(documento.getPageCount(), 2, 'seis alunos dão duas folhas de quatro');
    const tamanho = documento.getPage(0).getSize();
    assert.ok(Math.abs(tamanho.width - 21 * pdf.CM) < 0.5 && Math.abs(tamanho.height - 29.7 * pdf.CM) < 0.5, 'a folha é A4');
});

test('o gabarito reserva sai com quatro cópias sem identificação', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    const folha = original.addPage([10.5 * pdf.CM, 14.85 * pdf.CM]);
    folha.drawText('GABARITO', { x: 20, y: 380, size: 8 });
    const bytes = await original.save();

    const gerado = await pdf.montarGabaritosEmQuartos({
        arquivo: { bytes: bytes, tipo: 'pdf' },
        copiasEmBranco: 4,
        cabecalho: { larguraCm: 9.5, alturaCm: 1.6 }
    });
    const documento = await global.PDFLib.PDFDocument.load(gerado);
    assert.equal(documento.getPageCount(), 1, 'as quatro cópias cabem numa folha só');
});

test('folha maior que um quarto de A4 é reduzida, e a escala avisa', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    const folha = original.addPage([21 * pdf.CM, 29.7 * pdf.CM]);
    folha.drawText('GABARITO GRANDE', { x: 60, y: 700, size: 10 });
    const bytes = await original.save();

    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '3A', componente: 'HUM', chave: CHAVE, alunos: ['Ana Lima']
    });
    const gerado = await pdf.montarGabaritosEmQuartos({
        arquivo: { bytes: bytes, tipo: 'pdf' }, identificacoes: provas, serieNome: '3ª SÉRIE',
        cabecalho: { xCm: 1, yCm: 0.6, larguraCm: 19, alturaCm: 2.5 }
    });
    /* Uma A4 inteira num quarto de A4 cai para metade. */
    assert.ok(Math.abs(gerado.escalaUsada - 0.5) < 0.01, 'escala de ' + gerado.escalaUsada.toFixed(2) + ' devolvida para quem chama avisar');
});

test('a folha de etiquetas quebra de 14 em 14', async () => {
    const alunos = [];
    for (let i = 1; i <= 15; i++) alunos.push({ nome: 'ALUNO ' + i, numero: i });
    const provas = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '2A', componente: 'MAT', alunos: alunos, chave: CHAVE });
    const bytes = await pdf.montarEtiquetas({ identificacoes: provas, colunas: 2, linhas: 7, incluirQr: true });
    const documento = await global.PDFLib.PDFDocument.load(bytes);
    assert.equal(documento.getPageCount(), 2);
});

test('folha em branco não derruba a geração: sai só a identificação', async () => {
    const original = await global.PDFLib.PDFDocument.create();
    original.addPage([21 * pdf.CM, 29.7 * pdf.CM]); /* página sem nada desenhado */
    const bytes = await original.save();
    const provas = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', alunos: ['Ana'], chave: CHAVE });

    const gerado = await pdf.montarPrimeirasPaginas({ arquivo: { bytes: bytes, tipo: 'pdf' }, identificacoes: provas });
    const documento = await global.PDFLib.PDFDocument.load(gerado);
    assert.equal(documento.getPageCount(), 2, 'a capa e a página em branco do verso');
});

test('arquivo que não é prova nenhuma dá recado claro', async () => {
    const provas = identificacao.identificarTurma({ ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', alunos: ['Ana'], chave: CHAVE });
    await assert.rejects(
        () => pdf.montarPrimeirasPaginas({ arquivo: { bytes: new Uint8Array([1, 2, 3]), tipo: 'pdf' }, identificacoes: provas }),
        /não consegui abrir este pdf/i
    );
    await assert.rejects(
        () => pdf.montarPrimeirasPaginas({ arquivo: { bytes: new Uint8Array([1]), tipo: 'docx' }, identificacoes: provas }),
        /formato não reconhecido/i
    );
});

test('a prova traz os quadros de acertos e pontos, menos a Redação e a etiqueta', () => {
    /* Página e fontes de mentirinha, que só anotam o que foi escrito. */
    const fonte = { widthOfTextAtSize: (texto, tamanho) => String(texto).length * tamanho * 0.5 };
    const fontes = { normal: fonte, negrito: fonte, mono: fonte, logo: null };
    const caixa = { x: 28, y: 700, largura: 19 * pdf.CM, altura: 2.8 * pdf.CM };
    function textos(componente, opcoes) {
        const escritos = [];
        const pagina = {
            drawText: (texto) => escritos.push(texto),
            drawRectangle: () => {}, drawLine: () => {}, drawImage: () => {}
        };
        const prova = identificacao.identificar({ ano: '2026', bimestre: 'B3', turma: '1A', numero: 3, componente: componente, nome: 'Ana', chave: CHAVE });
        pdf.desenharCabecalho(pagina, fontes, prova, caixa, opcoes);
        return escritos;
    }
    ['LIN', 'NAT', 'HUM', 'MAT'].forEach(function (componente) {
        const escritos = textos(componente, { incluirCorrecao: true });
        assert.ok(escritos.includes('ACERTOS') && escritos.includes('PONTOS'), componente);
    });
    assert.ok(!textos('RED', { incluirCorrecao: true }).includes('ACERTOS'), 'Redação fica sem');
    assert.ok(!textos('MAT', {}).includes('ACERTOS'), 'etiqueta fica sem');
});

test('a prova inteira leva todas as páginas, com página em branco quando o total é ímpar', async () => {
    async function provaDe(paginas) {
        const original = await global.PDFLib.PDFDocument.create();
        for (let i = 0; i < paginas; i++) {
            original.addPage([21 * pdf.CM, 29.7 * pdf.CM]).drawText('PAGINA ' + (i + 1), { x: 60, y: 400, size: 11 });
        }
        return original.save();
    }
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'MAT', chave: CHAVE, alunos: ['Ana', 'Bruno']
    });
    async function contar(paginas, provaInteira) {
        const gerado = await pdf.montarPrimeirasPaginas({
            arquivo: { bytes: await provaDe(paginas), tipo: 'pdf' },
            identificacoes: provas, cabecalho: {}, provaInteira: provaInteira
        });
        return (await global.PDFLib.PDFDocument.load(gerado)).getPageCount();
    }
    assert.equal(await contar(5, false), 4, 'só capa e verso: duas por aluno');
    assert.equal(await contar(4, true), 8, 'quatro páginas por aluno');
    assert.equal(await contar(5, true), 12, 'cinco páginas e uma em branco por aluno');
    assert.equal(await contar(3, true), 8, 'três páginas e uma em branco por aluno');
    assert.equal(await contar(1, true), 4, 'prova inteira de uma página: capa e uma em branco');
    assert.equal(await contar(1, false), 4, 'capa e verso com PDF de uma página: capa e uma em branco');
});

/* ===== brasão ===== */

test('o brasão embutido é o mesmo logo.png, para sair mesmo sem o arquivo', async () => {
    const brasao = require(path.join(app, 'brasao.js'));
    const fs = require('node:fs');
    const original = fs.readFileSync(path.join(__dirname, '..', 'logo.png'));
    assert.ok(Buffer.from(brasao.bytes()).equals(original));
    const doc = await global.PDFLib.PDFDocument.create();
    const img = await doc.embedPng(brasao.bytes());
    assert.ok(img.width > 0 && img.height > 0);
});

/* ===== mapa de salas ===== */

const mapa = require(path.join(app, 'mapa.js'));
const fsMapa = require('node:fs');

const LISTA_FICTICIA = fsMapa.readFileSync(path.join(__dirname, '..', 'exemplo', 'lista-ficticia.txt'), 'utf8');
const MAPA_FICTICIO = JSON.parse(fsMapa.readFileSync(path.join(__dirname, '..', 'exemplo', 'mapa-salas-ficticio.json'), 'utf8'));

test('o mapa de exemplo é o contrato do Randomizador e não sai do navegador', () => {
    const fonte = fsMapa.readFileSync(path.join(app, 'mapa.js'), 'utf8');
    assert.equal(fonte.includes('fetch('), false);
    assert.equal(fonte.includes('XMLHttpRequest'), false);
    const lido = mapa.ler(MAPA_FICTICIO);
    assert.equal(lido.ok, true);
    assert.equal(lido.avaliacao, 'Avaliação fictícia de fim de ano');
    assert.equal(lido.salas[0].sala, 'Sala 12', 'a ordem do mapa manda, não a ordem do arquivo');
    assert.equal(lido.salas[0].alunos[0].posicao, 1);
    assert.equal(lido.salas[0].alunos[0].turmaCurta, '1A');
    assert.equal(mapa.ler({ formato: 'outro', versao: 1, salas: [] }).ok, false);
    assert.equal(mapa.ler('não é json').ok, false);
});

test('casa por turma e número; nome diferente avisa e não bloqueia', () => {
    const lote = lista.lerLote(LISTA_FICTICIA);
    const casamento = mapa.casar(lote, mapa.ler(MAPA_FICTICIO));
    assert.equal(casamento.casados, 4);
    assert.equal(casamento.avisosNome.length, 1);
    assert.equal(casamento.avisosNome[0].numero, 8);
    assert.equal(casamento.avisosNome[0].nomeLista, 'Estudante Fictício 08');
    assert.equal(casamento.semSala.length, 1);
    assert.equal(casamento.semSala[0].turma, '1A');
    assert.equal(casamento.semSala[0].numero, 9);
    assert.equal(casamento.semProva.length, 1);
    assert.equal(casamento.semProva[0].numero, 15);
    assert.equal(casamento.semProva[0].sala, 'Sala 12');

    const sala12 = casamento.salas[0];
    assert.equal(sala12.alunos[2].casado, true, 'o nº 8 entra mesmo com o nome divergente');
    assert.equal(sala12.alunos[2].nome, 'Estudante Fictício 08', 'a prova usa o nome da lista');

    const plano = mapa.plano(casamento, ['1|NAT', '2|NAT']);
    assert.deepEqual(plano.salas.map((sala) => sala.sala), ['Sala 12', 'Sala 14']);
    assert.deepEqual(plano.salas[0].vias.map((via) => via.turmaCurta + '-' + via.numero), ['1A-7', '2A-3', '1A-8']);
    assert.deepEqual(plano.salas[0].reservas.map((reserva) => reserva.chave), ['1|NAT', '2|NAT']);
    assert.deepEqual(plano.salas[1].reservas.map((reserva) => reserva.chave), ['1|NAT']);
    assert.equal(plano.provas, 4);

    const soPrimeira = mapa.plano(casamento, ['1|NAT']);
    assert.equal(soPrimeira.semArquivo.length, 1, 'a 2ª série ficou sem arquivo');
    assert.equal(soPrimeira.semArquivo[0].numero, 3);
});

test('a matrícula do aluno entra no QR, na turma e na sala, e some quando não existe', () => {
    /* O mesmo formato que a lista do Malu Presente devolve: numero, nome,
       matricula e ativo. A matrícula pode vir como texto ou como número. */
    const alunos = [
        { numero: 7, nome: 'Estudante Fictício 07', matricula: '20260007', ativo: true },
        { numero: 8, nome: 'Estudante Fictício 08', matricula: 20260008, ativo: true },
        { numero: 9, nome: 'Estudante Fictício 09', matricula: '20260009', ativo: false },
        { numero: 10, nome: 'Estudante Fictício 10', matricula: 'TOKEN-DO-CARTAO', ativo: true },
        { numero: 11, nome: 'Estudante Fictício 11', ativo: true }
    ];
    const provas = identificacao.identificarTurma({
        ano: '2026', bimestre: 'B3', turma: '1A', componente: 'LIN', chave: CHAVE,
        titulo: 'Avaliação Bimestral',
        alunos: alunos
    });
    assert.deepEqual(provas.map((p) => p.numeroCurto), ['07', '08', '10', '11']);
    assert.match(provas[0].conteudoQr, /\|20260007$/);
    assert.match(provas[1].conteudoQr, /\|20260008$/);
    assert.equal(provas[2].matricula, '');
    assert.ok(!/TOKEN|CARTAO/.test(provas[2].conteudoQr));
    assert.equal(provas[3].conteudoQr.endsWith('|AVALIACAO+BIMESTRAL'), true);

    const lote = {
        turmas: [{ turma: '1A', serie: '1', alunos: alunos }]
    };
    const casamento = mapa.casar(lote, mapa.ler({
        formato: 'malu-mapa-salas', versao: 1, salas: [{
            sala: 'Sala 12', ordem: 1,
            alunos: [7, 8, 9, 10, 11].map(function (numero, indice) {
                return { posicao: indice + 1, turma: '1º A', numero: numero, nome: 'Estudante Fictício ' + String(numero).padStart(2, '0') };
            })
        }]
    }));
    assert.equal(casamento.casados, 4, 'o inativo não entra na sala');
    const plano = mapa.plano(casamento, ['1|LIN']);
    assert.deepEqual(plano.salas[0].vias.map((via) => via.numero + ':' + (via.matricula || '')), [
        '7:20260007', '8:20260008', '10:TOKEN-DO-CARTAO', '11:'
    ]);
    const daSala = identificacao.identificar({
        ano: '2026', bimestre: 'B3', turma: plano.salas[0].vias[0].turmaCurta,
        numero: plano.salas[0].vias[0].numero, componente: 'LIN',
        nome: plano.salas[0].vias[0].nome, chave: CHAVE,
        titulo: 'Avaliação Bimestral',
        matricula: plano.salas[0].vias[0].matricula
    });
    assert.match(daSala.conteudoQr, /^MLSPROVA1\|MLS-2026-B3-1A-007-LIN-/);
    assert.match(daSala.conteudoQr, /\|20260007$/);
});

test('acento e caixa no nome não viram aviso', () => {
    const lote = lista.lerLote('TURMA 1A\n07 - Estudante Fictício 07\n');
    const casamento = mapa.casar(lote, mapa.ler({
        formato: 'malu-mapa-salas', versao: 1, salas: [{
            sala: 'Sala 12', ordem: 1,
            alunos: [{ posicao: 1, turma: '1º A', numero: '07', nome: 'ESTUDANTE FICTICIO 07' }]
        }]
    }));
    assert.equal(casamento.casados, 1);
    assert.equal(casamento.avisosNome.length, 0);
    assert.equal(casamento.salas[0].alunos[0].turmaCurta, '1A');
});

test('sem sala no objeto, o CSV de conferência continua o de sempre', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B4', turma: '1A', numero: 7, componente: 'NAT',
        nome: 'Estudante Fictício 07', chave: CHAVE
    });
    const csv = saida.montarCsv([prova], { serieNome: '1ª SÉRIE', bimestre: 'B4', ano: '2026' });
    assert.equal(csv.split('\r\n')[0].replace('﻿', ''), 'NUMERO;ALUNO;TURMA;SERIE;COMPONENTE;BIMESTRE;ANO;IDENTIFICACAO');
});

test('com sala, o CSV ganha sala e posição e cada linha traz a série daquela prova', () => {
    const prova = identificacao.identificar({
        ano: '2026', bimestre: 'B4', turma: '2A', numero: 3, componente: 'NAT',
        nome: 'Estudante Fictício 03', chave: CHAVE
    });
    prova.sala = 'Sala 12';
    prova.posicao = 2;
    prova.serieNome = '2ª SÉRIE';
    const csv = saida.montarCsv([prova], { bimestre: 'B4', ano: '2026' });
    const linhas = csv.replace('﻿', '').split('\r\n');
    assert.equal(linhas[0], 'SALA;POSICAO;NUMERO;ALUNO;TURMA;SERIE;COMPONENTE;BIMESTRE;ANO;IDENTIFICACAO');
    assert.match(linhas[1], /^Sala 12;2;03;ESTUDANTE FICTÍCIO 03;2A;2ª SÉRIE;Ciências da Natureza;B4;2026;MLS-/);
});

test('o PDF por sala abre com a folha de rosto, intercala as séries e reserva no fim, com verso em branco', async () => {
    async function provaMarcada() {
        const doc = await global.PDFLib.PDFDocument.create();
        doc.addPage([595.28, 841.89]);
        return { bytes: await doc.save(), tipo: 'pdf' };
    }
    const arquivo1 = await provaMarcada();
    const arquivo2 = await provaMarcada();
    const lote = lista.lerLote(LISTA_FICTICIA);
    const plano = mapa.plano(mapa.casar(lote, mapa.ler(MAPA_FICTICIO)), ['1|NAT', '2|NAT']);
    const arquivos = { '1|NAT': arquivo1, '2|NAT': arquivo2 };

    function montarSala(sala) {
        const vias = sala.vias.map((via) => {
            const identificada = identificacao.identificar({
                ano: '2026', bimestre: 'B4', turma: via.turmaCurta, numero: via.numero,
                componente: 'NAT', nome: via.nome, chave: CHAVE
            });
            identificada.sala = sala.sala;
            identificada.posicao = via.posicao;
            return {
                chave: via.chave,
                arquivo: arquivos[via.chave],
                serieNome: via.serie === '2' ? '2ª SÉRIE' : '1ª SÉRIE',
                identificacao: identificada
            };
        });
        return {
            sala: sala.sala,
            provas: sala.provas,
            alunos: sala.vias.map((via) => ({ posicao: via.posicao, turma: via.turma, numero: via.numero, nome: via.nome })),
            vias: vias,
            reservas: sala.reservas.map((reserva) => ({
                chave: reserva.chave,
                arquivo: arquivos[reserva.chave],
                componente: 'NAT',
                serieNome: reserva.serie === '2' ? '2ª SÉRIE' : '1ª SÉRIE'
            })),
            reservasTexto: '1ª SÉRIE · Ciências da Natureza; 2ª SÉRIE · Ciências da Natureza'
        };
    }

    const salas = plano.salas.map(montarSala);
    const bytes = await pdf.montarPacotePorSala({
        salas: salas,
        cabecalho: { xCm: 1, yCm: 0.6, larguraCm: 19, alturaCm: 2.5, incluirQr: false },
        subtitulo: 'Avaliação fictícia',
        tituloArquivo: 'Provas por sala'
    });
    const doc = await global.PDFLib.PDFDocument.load(bytes);
    /* Sala 12: rosto + branco, 3 alunos (capa + branco), 2 reservas (capa + branco) = 12.
       Sala 14: rosto + branco, 1 aluno, 1 reserva = 6. Total 18. */
    assert.equal(doc.getPageCount(), 18);
    [1, 3, 5, 7, 9, 11, 13, 15, 17].forEach((indice) => {
        assert.ok(!doc.getPage(indice).node.Contents(), 'a página ' + (indice + 1) + ' é o verso em branco');
    });
    assert.ok(doc.getPage(0).node.Contents(), 'a primeira página é a folha de rosto');
    assert.equal(doc.getTitle(), 'Provas por sala');

    const soRosto = await pdf.montarFolhasRosto({
        salas: [{ sala: 'Sala 12', provas: 35, alunos: salas[0].alunos, reservasTexto: salas[0].reservasTexto }],
        subtitulo: 'Avaliação fictícia'
    });
    const rosto = await global.PDFLib.PDFDocument.load(soRosto);
    assert.equal(rosto.getPageCount(), 2, 'folha de rosto e o verso em branco');
    const cru = Buffer.from(soRosto);
    const zlib = require('node:zlib');
    let texto = '';
    let cursor = 0;
    while (cursor < cru.length) {
        const inicio = cru.indexOf('stream', cursor);
        if (inicio < 0) break;
        let dados = inicio + 6;
        if (cru[dados] === 13) dados++;
        if (cru[dados] === 10) dados++;
        const fim = cru.indexOf('endstream', dados);
        if (fim < 0) break;
        const trecho = cru.subarray(dados, fim);
        try { texto += zlib.inflateSync(trecho).toString('latin1'); }
        catch (erro) { texto += trecho.toString('latin1'); }
        cursor = fim + 9;
    }
    texto = texto.replace(/<([0-9A-Fa-f]+)>/g, function (_, hex) { return Buffer.from(hex, 'hex').toString('latin1'); });
    assert.ok(texto.includes('Sala 12 · 35 provas · lista dos alunos na ordem'));
    assert.ok(texto.includes('Estudante Fictício 07'));
    assert.ok(texto.includes('Estudante Fictício 03'));
    assert.ok(texto.indexOf('Estudante Fictício 07') < texto.indexOf('Estudante Fictício 03'));
});

test('gabarito por sala, quatro por folha, não junta duas salas na mesma folha', async () => {
    const doc = await global.PDFLib.PDFDocument.create();
    doc.addPage([297.64, 420.94]);
    const arquivo = { bytes: await doc.save(), tipo: 'pdf' };
    const identificada = identificacao.identificar({
        ano: '2026', bimestre: 'B4', turma: '1A', numero: 7, componente: 'NAT',
        nome: 'Estudante Fictício 07', chave: CHAVE
    });
    identificada.sala = 'Sala 12';
    identificada.posicao = 1;
    const sala = {
        sala: 'Sala 12',
        provas: 1,
        alunos: [{ posicao: 1, turma: '1ºA', numero: 7, nome: 'Estudante Fictício 07' }],
        vias: [{ chave: '1|NAT', arquivo: arquivo, serieNome: '1ª SÉRIE', identificacao: identificada }],
        reservas: [{ chave: '1|NAT', arquivo: arquivo, componente: 'NAT', serieNome: '1ª SÉRIE' }],
        reservasTexto: '1ª SÉRIE · Ciências da Natureza'
    };
    const bytes = await pdf.montarGabaritosPorSala({
        salas: [sala],
        quatroPorFolha: true,
        cabecalho: { xCm: 0.4, yCm: 0.2, larguraCm: 9, alturaCm: 1.6, incluirQr: false, incluirCodigo: true, incluirCorrecao: false },
        tituloArquivo: 'Gabaritos por sala'
    });
    const gerado = await global.PDFLib.PDFDocument.load(bytes);
    /* Rosto + branco, uma folha com aluno e reserva, e o verso em branco dessa folha. */
    assert.equal(gerado.getPageCount(), 4);
    assert.ok(!gerado.getPage(1).node.Contents());
    assert.ok(!gerado.getPage(3).node.Contents());
});

test('a linha salva no Supabase vira o mapa, com o rótulo de quem gravou', () => {
    const linha = {
        id: 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',
        avaliacao: 'Avaliação fictícia de fim de ano',
        periodo: { inicio: '2026-12-01', fim: '2026-12-04' },
        mapa: MAPA_FICTICIO,
        criado_por: 'Coordenadora Fictícia',
        criado_em: '2026-11-22T15:04:00.000Z'
    };
    const lido = mapa.deLinha(linha);
    assert.equal(lido.ok, true);
    assert.equal(lido.salas[0].sala, 'Sala 12');
    assert.equal(mapa.rotuloSalvo(lido), 'Mapa de Avaliação fictícia de fim de ano, salvo em 22/11/2026 por Coordenadora Fictícia');
    const comId = mapa.deLinha(Object.assign({}, linha, { criado_por: '11111111-2222-4333-8444-555555555555' }));
    comId.criadoPorNome = 'Gestão Fictícia';
    assert.equal(mapa.rotuloSalvo(comId), 'Mapa de Avaliação fictícia de fim de ano, salvo em 22/11/2026 por Gestão Fictícia');
    assert.equal(mapa.ehUuid(comId.criadoPor), true);
    assert.equal(mapa.ehUuid('Coordenadora Fictícia'), false);
});

test('tabela de mapas ausente é reconhecida e não é um erro de leitura qualquer', () => {
    assert.equal(mapa.tabelaAusente({ code: 'PGRST205', message: "Could not find the table 'public.mapas_salas' in the schema cache" }), true);
    assert.equal(mapa.tabelaAusente({ code: '42P01', message: 'relation "public.mapas_salas" does not exist' }), true);
    assert.equal(mapa.tabelaAusente({ code: '42501', message: 'permission denied for table mapas_salas' }), false);
    assert.equal(mapa.tabelaAusente(null), false);
});

test('mapa sem ninguém casado explica o motivo', () => {
    const mapaDigitado = mapa.ler({
        formato: 'malu-mapa-salas', versao: 1, salas: [{
            sala: 'Sala 1', ordem: 1,
            alunos: [
                { posicao: 1, turma: '1d', numero: 2, nome: 'Estudante Fictício 02' },
                { posicao: 2, turma: '1d', numero: 1, nome: 'Estudante Fictício 01' }
            ]
        }]
    });
    const vazia = mapa.casar(lista.lerLote(''), mapaDigitado);
    assert.equal(vazia.casados, 0);
    assert.match(mapa.motivoSemCasamento(lista.lerLote(''), vazia), /lista do passo 2 está vazia.*turma 1D/);

    const outra = lista.lerLote('TURMA 1A\n01 - Estudante Fictício 01\n');
    assert.match(mapa.motivoSemCasamento(outra, mapa.casar(outra, mapaDigitado)), /turma 1D e a lista do passo 2 tem a turma 1A/);

    const semNumero = lista.lerLote('TURMA 1D\n07 - Estudante Fictício 07\n');
    assert.match(mapa.motivoSemCasamento(semNumero, mapa.casar(semNumero, mapaDigitado)), /números da chamada/);

    const certa = lista.lerLote('TURMA 1D\n01 - Estudante Fictício 01\n02 - Estudante Fictício 02\n');
    const casou = mapa.casar(certa, mapaDigitado);
    assert.equal(casou.casados, 2);
    assert.equal(mapa.motivoSemCasamento(certa, casou), '');
});
