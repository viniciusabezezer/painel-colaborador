/* Testes da parte que não depende de navegador: marcação do texto, modelos,
   grade do gabarito e leitura das questões coladas.
   Rode com:  node --test montar/test/            */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const js = path.join(__dirname, '..', 'js');
const Texto = require(path.join(js, 'texto.js'));
const Modelos = require(path.join(js, 'modelos.js'));
const Gabarito = require(path.join(js, 'gabarito.js'));
const Importar = require(path.join(js, 'importar.js'));
const Icones = require(path.join(js, 'icones.js'));

/* ===== texto ===== */

test('negrito, itálico, índice e expoente viram as tags certas', () => {
    assert.equal(Texto.html('a **forte** e *leve*'), 'a <strong>forte</strong> e <em>leve</em>');
    assert.equal(Texto.html('H~2~O e x^2^'), 'H<sub>2</sub>O e x<sup>2</sup>');
    assert.equal(Texto.html('**negrito com *itálico* dentro**'),
        '<strong>negrito</strong> <strong>com</strong> <em><strong>itálico</strong></em> <strong>dentro</strong>');
});

test('marcador sem par sai como foi digitado, e \\* é asterisco', () => {
    assert.equal(Texto.html('cerca de ~5 cm'), 'cerca de ~5 cm');
    assert.equal(Texto.html('nota 5\\* e 6\\*'), 'nota 5* e 6*');
    assert.equal(Texto.html('2 * 3 = 6'), '2 * 3 = 6');
});

test('o texto é escapado: nada de HTML do professor entra na folha', () => {
    assert.equal(Texto.html('<b>x</b> & y'), '&lt;b&gt;x&lt;/b&gt; &amp; y');
});

test('palavras dividem por espaço e uma fatia junta de novo', () => {
    const p = Texto.palavras('um *dois três* quatro');
    assert.equal(p.length, 4);
    assert.equal(Texto.palavrasHtml(p, 1, 3), '<em>dois</em> <em>três</em>');
    assert.equal(Texto.semMarcas('**A** b'), 'A b');
    assert.deepEqual(Texto.paragrafos('linha 1\n\n  linha 2  \n'), ['linha 1', 'linha 2']);
});

/* ===== modelos ===== */

test('o modelo bimestral é fixo, vem primeiro e não se altera', () => {
    const lista = Modelos.listar();
    assert.equal(lista[0].id, Modelos.FIXO_ID);
    assert.equal(lista[0].fixo, true);
    assert.equal(lista[0].layout.cabecalho, 'faixa');
    assert.equal(lista[0].layout.gabarito, true);
    assert.equal(lista[0].layout.colunas, 2);
    assert.throws(() => Modelos.salvar(lista[0]));
    assert.throws(() => Modelos.apagar(Modelos.FIXO_ID));
});

test('a Avaliação Parcial vem de exemplo e é editável', () => {
    const parcial = Modelos.obter('parcial');
    assert.ok(parcial);
    assert.ok(!parcial.fixo);
    parcial.layout.colunas = 1;
    Modelos.salvar(parcial);
    assert.equal(Modelos.obter('parcial').layout.colunas, 1);
});

test('modelo novo, salvo e apagado', () => {
    const salvo = Modelos.salvar({ nome: 'Recuperação', secoesIniciais: ['PARTE I'], layout: { colunas: 1 } });
    assert.equal(Modelos.obter(salvo.id).nome, 'Recuperação');
    assert.equal(Modelos.obter(salvo.id).layout.alternativas, 5, 'campo não dito vem do padrão');
    Modelos.apagar(salvo.id);
    assert.equal(Modelos.obter(salvo.id), null);
});

test('prova bimestral nasce com as disciplinas da área e o nome da avaliação', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID), { serie: '2', componente: 'NAT' });
    assert.deepEqual(p.secoes.map((s) => s.titulo), ['BIOLOGIA', 'FÍSICA', 'QUÍMICA']);
    assert.equal(p.titulo, 'Avaliação Bimestral de Ciências da Natureza');
    assert.equal(p.fixo, true);
});

test('a prova do modelo fixo segue o formato atual, mesmo com layout velho guardado', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    p.layout.colunas = 1;
    assert.equal(Modelos.layoutDaProva(p).colunas, 2);
    Modelos.tornarLivre(p);
    p.layout.colunas = 1;
    assert.equal(Modelos.layoutDaProva(p).colunas, 1);
});

test('numeração, letras e nome do arquivo', () => {
    assert.equal(Modelos.numero(1, '01.'), '01.');
    assert.equal(Modelos.numero(12, '1.'), '12.');
    assert.equal(Modelos.numero(3, 'QUESTÃO 01'), 'QUESTÃO 03');
    assert.equal(Modelos.letra(0, 'a)'), 'a)');
    assert.equal(Modelos.letra(4, '(A)'), '(E)');
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID), { serie: '2', componente: 'NAT', ano: '2026', bimestre: 'B3' });
    assert.equal(Modelos.nomeArquivo(p), 'PROVA-2026-B3-2S-NAT');
});

test('pendências apontam alternativa vazia e resposta não marcada', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    const q = Modelos.novaQuestao('objetiva', 5);
    q.enunciado = 'Pergunta';
    q.alternativas = ['a', 'b', '', 'd', 'e'];
    p.secoes[0].questoes.push(q);
    const avisos = Modelos.pendencias(p);
    assert.ok(avisos.some((a) => /01: 1 alternativa vazia/.test(a)));
    assert.ok(avisos.some((a) => /01 sem a resposta certa/.test(a)));
});

/* ===== gabarito ===== */

test('a grade começa logo abaixo do rótulo e enche coluna por coluna', () => {
    const g = Gabarito.distribuir(60);
    assert.ok(g.cabeu);
    /* cabeçalho no topo de cada coluna; a coluna 1 deixa duas linhas ao rótulo */
    assert.ok(g.cabecalhos.some((c) => c.coluna === 0 && c.linha === 2));
    assert.ok(g.cabecalhos.some((c) => c.coluna === 1 && c.linha === 0));
    assert.equal(g.questoes[0].linha, 3, 'a 1 vem logo abaixo do cabeçalho da coluna');
    /* de uma coluna para a seguinte, sem pular número nem repetir posição */
    const posicoes = g.questoes.map((q) => q.coluna + ':' + q.linha);
    assert.equal(new Set(posicoes).size, 60);
    g.questoes.forEach((q, i) => { if (i) assert.ok(q.coluna > g.questoes[i - 1].coluna || q.linha > g.questoes[i - 1].linha); });
    /* as duas primeiras linhas da coluna 1 ficam livres para o rótulo */
    g.questoes.filter((q) => q.coluna === 0).forEach((q) => assert.ok(q.linha >= 3));
});

test('nenhuma linha passa do fim da coluna e a capacidade é respeitada', () => {
    const cap = Gabarito.capacidade();
    assert.ok(cap >= 60, 'cabe uma prova grande: ' + cap);
    const g = Gabarito.distribuir(cap);
    assert.ok(g.cabeu);
    g.questoes.forEach((q) => assert.ok(q.linha < 31));
    assert.equal(Gabarito.distribuir(cap + 1).cabeu, false);
});

test('o SVG tem as marcas, as bolhas e o rótulo, em milímetros', () => {
    const svg = Gabarito.svg({ total: 10, alternativas: 5, rotulo: ['2º Ano', 'C.N.'], discursivas: [10] });
    assert.match(svg, /width="86.6mm"/);
    assert.equal((svg.match(/class="marca"/g) || []).length, 4 * 7, 'quatro fileiras de sete marcas');
    /* 9 questões × 5 bolhas; o número da lista não existe mais */
    assert.equal((svg.match(/<circle/g) || []).length, 9 * 5);
    assert.ok(!/Núm\. da lista/.test(svg));
    assert.match(svg, />C\.N\.</);
    assert.match(svg, />discursiva</);
    assert.ok(Gabarito.LARGURA_MM <= 87, 'cabe numa coluna de 8,7 cm');
});

/* ===== colar questões ===== */

const exemplo = fs.readFileSync(path.join(__dirname, 'questoes-exemplo.txt'), 'utf8');

test('lê as questões da prova de exemplo, com seção, fonte e alternativas', () => {
    const r = Importar.ler(exemplo, { alternativas: 5 });
    assert.equal(r.total, 11);
    assert.equal(r.secoes.length, 1);
    assert.equal(r.secoes[0].titulo, 'BIOLOGIA');
    const q1 = r.secoes[0].questoes[0];
    assert.equal(q1.fonte, 'Uece');
    assert.match(q1.enunciado, /^Dentre as características/);
    assert.equal(q1.alternativas.length, 5);
    assert.equal(q1.correta, 'D');
    assert.deepEqual(r.avisos, []);
});

test('a lista "1. 2. 3." e as letras a) b) do enunciado não viram questão nem alternativa', () => {
    const q5 = Importar.ler(exemplo).secoes[0].questoes[4];
    assert.equal(q5.fonte, 'PUCC-SP');
    assert.match(q5.enunciado, /1\. esquistossomose;/);
    assert.match(q5.enunciado, /\nb\) ingestão de cisticercos;/);
    assert.match(q5.enunciado, /A associação correta entre I e II é:$/);
    assert.equal(q5.alternativas[0], '1-d; 2-b; 3-a; 4-c.');
    assert.equal(q5.alternativas.length, 5);
});

test('linha quebrada pelo PDF é emendada; alternativas numa linha só são separadas', () => {
    const r = Importar.ler('1. O texto começa aqui e\ncontinua aqui.\na) um b) dois c) três d) quatro e) cinco');
    const q = r.secoes[0].questoes[0];
    assert.equal(q.enunciado, 'O texto começa aqui e continua aqui.');
    assert.deepEqual(q.alternativas, ['um', 'dois', 'três', 'quatro', 'cinco']);
});

test('questão sem alternativas vira discursiva; texto-base antes da questão entra nela', () => {
    const r = Importar.ler('TEXTO I\nUm texto de apoio.\n1. Explique o texto.\n2. (Autoral) Qual a ideia?\na) x\nb) y');
    const [q1, q2] = r.secoes[0].questoes;
    assert.equal(q1.tipo, 'discursiva');
    assert.match(q1.enunciado, /^TEXTO I\nUm texto de apoio\.\nExplique o texto\.$/);
    assert.equal(q2.fonte, 'Autoral');
    assert.equal(q2.tipo, 'objetiva');
});

/* ===== aparência, ícones, texto de apoio ===== */

test('Times New Roman 10 é o padrão, inclusive no modelo fixo', () => {
    const fixo = Modelos.obter(Modelos.FIXO_ID);
    assert.equal(fixo.layout.fonte, 'times');
    assert.equal(fixo.layout.corpoPt, 10);
    assert.equal(Modelos.completarLayout({}).fonte, 'times');
    assert.equal(Modelos.completarLayout({}).corpoPt, 10);
    assert.equal(Modelos.completarLayout({ fonte: 'comic' }).fonte, 'times', 'fonte desconhecida volta ao padrão');
});

test('no modelo fixo a fonte, o tamanho e o gabarito se ajustam; o resto não', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    p.ajustes.fonte = 'arial';
    p.ajustes.corpoPt = 11;
    p.ajustes.gabarito = false;
    p.ajustes.colunas = 1; /* não é ajustável: ignorado */
    const l = Modelos.layoutDaProva(p);
    assert.equal(l.fonte, 'arial');
    assert.equal(l.corpoPt, 11);
    assert.equal(l.gabarito, false);
    assert.equal(l.colunas, 2);
});

test('prova guardada por versão antiga ganha os campos novos', () => {
    const antiga = { fixo: true, modeloId: Modelos.FIXO_ID, secoes: [{ titulo: 'BIOLOGIA', questoes: [{ id: 'q1', tipo: 'objetiva', enunciado: 'x', alternativas: ['a'], imagem: { src: 'data:image/png;base64,AA', w: 10, h: 5, largura: 60 } }] }] };
    Modelos.normalizarProva(antiga);
    const q = antiga.secoes[0].questoes[0];
    assert.equal(q.imagens.length, 1);
    assert.equal(q.imagens[0].largura, 60);
    assert.equal(q.imagens[0].posicao, 'abaixo');
    assert.equal(q.imagem, undefined);
    assert.equal(q.disposicao, 'auto');
    assert.equal(antiga.secoes[0].icone, 'auto');
    assert.equal(antiga.ajustes.fonte, 'times');
});

test('texto de apoio não leva número nem entra na contagem', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    const t = Modelos.novaQuestao('texto');
    t.enunciado = 'TEXTO I';
    const q = Modelos.novaQuestao('objetiva', 5);
    q.enunciado = 'Pergunta';
    p.secoes[0].questoes.push(t, q);
    const lista = Modelos.questoesNumeradas(p);
    assert.equal(lista.length, 1);
    assert.equal(lista[0].questao, q);
    assert.equal(lista[0].numero, 1);
});

test('ícone da disciplina sai do título da seção', () => {
    assert.equal(Icones.detectar('BIOLOGIA'), 'biologia');
    assert.equal(Icones.detectar('Física'), 'fisica');
    assert.equal(Icones.detectar('EDUCAÇÃO FÍSICA'), 'edfisica');
    assert.equal(Icones.detectar('LÍNGUA PORTUGUESA'), 'portugues');
    assert.equal(Icones.detectar('Língua Inglesa'), 'linguas');
    assert.equal(Icones.detectar('PARTE I'), null, 'PARTE não é ARTE');
    assert.equal(Icones.resolver('nenhum', 'BIOLOGIA'), null);
    assert.equal(Icones.resolver('quimica', 'BIOLOGIA'), 'quimica');
    assert.match(Icones.svg('biologia'), /^<svg[^>]+viewBox="0 0 24 24"/);
    Object.keys(Modelos.COMPONENTES).forEach((c) => Modelos.COMPONENTES[c].secoes.forEach((s) => {
        assert.ok(Icones.detectar(s), 'toda disciplina da escola tem ícone: ' + s);
    }));
});

test('as instruções são do professor também no modelo fixo; a faixa tem 2,5 cm', () => {
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    assert.equal(Modelos.layoutDaProva(p).faixaCm, 2.5);
    assert.equal(Modelos.layoutDaProva(p).textoInstrucoes.length, 5);
    p.ajustes.textoInstrucoes = ['Só uma instrução.'];
    p.ajustes.instrucoes = true;
    assert.deepEqual(Modelos.layoutDaProva(p).textoInstrucoes, ['Só uma instrução.']);
    delete p.ajustes.textoInstrucoes;
    assert.equal(Modelos.layoutDaProva(p).textoInstrucoes.length, 5, 'sem o ajuste, volta às da escola');
});

test('margens mínimas de 0,5 cm por padrão, ajustáveis em toda prova', () => {
    assert.equal(Modelos.obter(Modelos.FIXO_ID).layout.margemCm, 0.5);
    assert.equal(Modelos.completarLayout({}).margemCm, 0.5);
    assert.equal(Modelos.completarLayout({ margemCm: 0.1 }).margemCm, 0.4, 'nunca abaixo do que a impressora alcança');
    const p = Modelos.criarProva(Modelos.obter(Modelos.FIXO_ID));
    p.ajustes.margemCm = 1;
    assert.equal(Modelos.layoutDaProva(p).margemCm, 1);
});

/* ===== símbolos da Matemática ===== */

const Simbolos = require(path.join(js, 'simbolos.js'));
const Codigo = require(path.join(js, 'codigo.js'));

test('expoente sem fechar vale para o que vem colado no ^', () => {
    assert.equal(Texto.html('x^2 + y^2 = r^2'), 'x<sup>2</sup> + y<sup>2</sup> = r<sup>2</sup>');
    assert.equal(Texto.html('2^(n+1) e 10^-3'), '2<sup>n+1</sup> e 10<sup>-3</sup>');
    assert.equal(Texto.html('x^2^ e H~2~O'), 'x<sup>2</sup> e H<sub>2</sub>O');
    assert.equal(Texto.html('a^b c^'), 'a<sup>b</sup> c^', 'expoente com espaço dentro não é par');
});

test('asterisco entre espaços é conta, não itálico; símbolos passam inteiros', () => {
    assert.equal(Texto.html('2 * 3 * 4 = 24'), '2 * 3 * 4 = 24');
    assert.equal(Texto.html('a *b* c'), 'a <em>b</em> c');
    assert.equal(Texto.html('5! = 120, π ≈ 3,14, x ≤ √2, A ∩ B = ∅'), '5! = 120, π ≈ 3,14, x ≤ √2, A ∩ B = ∅');
});

test('atalhos \\nome viram o símbolo, só os conhecidos e terminados', () => {
    assert.equal(Simbolos.converterAtalhos('\\pi r e x \\leq 3, \\R e \\infty'), 'π r e x ≤ 3, ℝ e ∞');
    assert.equal(Simbolos.converterAtalhos('nota 5\\* e \\foo'), 'nota 5\\* e \\foo');
    assert.equal(Simbolos.converterCompletos('a \\int b \\in'), 'a ∫ b \\in', 'o último ainda está sendo digitado');
});

test('fonte Symbol do Word vira o caractere de verdade', () => {
    assert.equal(Simbolos.deFonteSymbol('p'), 'π');
    assert.equal(Simbolos.deFonteSymbol('£³¹'), '≤≥≠');
    assert.equal(Simbolos.semAreaPrivada('valor  e  2'), 'valor π e √ 2');
});

/* ===== imagem no meio do enunciado ===== */

test('[imagem N] numa linha chama a imagem para o meio do texto', () => {
    const q = Modelos.novaQuestao('objetiva', 5);
    const a = { id: 'a', src: 'data:a' }, b = { id: 'b', src: 'data:b' }, c = { id: 'c', src: 'data:c' };
    q.imagens = [a, b, c];
    q.enunciado = 'Observe.\n[imagem 1]\nTexto.\n[ Imagem 3 ]\nFim [imagem 2] não vale no meio da frase.';
    assert.equal(Modelos.imagemDaLinha('[imagem 12]'), 12);
    assert.equal(Modelos.imagemDaLinha('veja [imagem 1]'), 0);
    assert.deepEqual(Modelos.imagensNoMeio(q), [a, c]);
    Modelos.tirarImagem(q, 0);
    assert.deepEqual(q.imagens, [b, c]);
    assert.equal(q.enunciado, 'Observe.\nTexto.\n[imagem 2]\nFim [imagem 2] não vale no meio da frase.');
});

test('a soma do código não cai dentro da linha [imagem N]', () => {
    const saida = Codigo.inserirSoma('[imagem 1]\nObserve com atenção a figura acima e responda à pergunta.', '2 + 3');
    assert.ok(saida.startsWith('[imagem 1]\n'));
    assert.ok(saida.indexOf('2 + 3') > 11);
});
