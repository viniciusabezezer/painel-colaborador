/* Descritores do SPAECE (matrizes de referência 2022, 3º ano do EM —
   CAEd/SEDUC-CE), os mesmos da tabela ponta_matriz que o Malu na Ponta do
   Lápis usa. O id é o mesmo de lá ('SPAECE-LP:D04'), para as duas
   ferramentas falarem a mesma língua. Fica no aparelho: funciona sem
   internet. */
(function (global) {
    'use strict';

    const LP = [
        ['D01', 'Localizar informação explícita.'],
        ['D02', 'Inferir informação em texto verbal.'],
        ['D03', 'Inferir o sentido da palavra ou expressão.'],
        ['D04', 'Interpretar textos não verbais e textos que articulam elementos verbais e não verbais.'],
        ['D05', 'Identificar o tema ou assunto de um texto.'],
        ['D06', 'Distinguir fato de opinião relativa ao fato.'],
        ['D07', 'Diferenciar a informação principal das secundárias em um texto.'],
        ['D09', 'Reconhecer gênero discursivo.'],
        ['D10', 'Identificar o propósito comunicativo em diferentes gêneros.'],
        ['D11', 'Reconhecer os elementos que compõem uma narrativa e o conflito gerador.'],
        ['D12', 'Identificar semelhanças e/ou diferenças de ideias e opiniões na comparação entre textos.'],
        ['D13', 'Reconhecer diferentes formas de tratar uma informação na comparação de textos de um mesmo tema.'],
        ['D14', 'Reconhecer as relações entre partes de um texto, identificando os recursos coesivos que contribuem para sua continuidade.'],
        ['D15', 'Identificar a tese de um texto.'],
        ['D17', 'Reconhecer o sentido das relações lógico-discursivas marcadas por conjunções, advérbios, etc.'],
        ['D18', 'Reconhecer o sentido do texto e suas partes sem a presença de marcas coesivas.'],
        ['D19', 'Reconhecer o efeito de sentido decorrente da escolha de palavras, frases ou expressões.'],
        ['D20', 'Identificar o efeito de sentido decorrente do uso da pontuação e de outras notações.'],
        ['D21', 'Reconhecer o efeito decorrente do emprego de recursos estilísticos e morfossintáticos.'],
        ['D22', 'Reconhecer efeitos de humor e ironia.'],
        ['D23', 'Identificar os níveis de linguagem e/ou as marcas linguísticas que evidenciam locutor e/ou interlocutor.']
    ];
    const MT = [
        ['D16', 'Estabelecer relações entre representações fracionárias e decimais dos números racionais.'],
        ['D19', 'Resolver problema envolvendo juros simples.'],
        ['D20', 'Resolver problema envolvendo juros compostos.'],
        ['D24', 'Fatorar e simplificar expressões algébricas.'],
        ['D28', 'Reconhecer a representação algébrica ou gráfica da função polinomial de 1º grau.'],
        ['D40', 'Relacionar as raízes de um polinômio com sua decomposição em fatores do 1º grau.'],
        ['D42', 'Resolver situação problema envolvendo o cálculo da probabilidade de um evento.'],
        ['D49', 'Resolver problemas envolvendo semelhança de figuras planas.'],
        ['D50', 'Resolver situação problema aplicando o Teorema de Pitágoras ou as demais relações métricas no triângulo retângulo.'],
        ['D51', 'Resolver problemas usando as propriedades dos polígonos (soma dos ângulos internos, número de diagonais e cálculo do ângulo interno de polígonos regulares).'],
        ['D52', 'Identificar planificações de alguns poliedros e/ou corpos redondos.'],
        ['D53', 'Resolver situação problema envolvendo as razões trigonométricas no triângulo retângulo (seno, cosseno, tangente).'],
        ['D57', 'Identificar a localização de pontos no plano cartesiano.'],
        ['D64', 'Resolver problema utilizando as relações entre diferentes unidades de medidas de capacidade e de volume.'],
        ['D65', 'Calcular o perímetro de figuras planas numa situação problema.'],
        ['D67', 'Resolver problema envolvendo o cálculo de área de figuras planas.'],
        ['D71', 'Calcular a área da superfície total de prismas, pirâmides, cones, cilindros e esfera.'],
        ['D72', 'Calcular o volume de prismas, pirâmides, cilindros e cones em situação-problema.'],
        ['D76', 'Associar informações apresentadas em listas e/ ou tabelas aos gráficos que as representam, e vice-versa.'],
        ['D78', 'Resolver problemas envolvendo medidas de tendência central: média, moda ou mediana.']
    ];

    const AREAS = { 'SPAECE-LP': 'Língua Portuguesa', 'SPAECE-MT': 'Matemática' };
    const SIGLA = { 'SPAECE-LP': 'LP', 'SPAECE-MT': 'MT' };

    const LISTA = [].concat(
        LP.map(([codigo, texto]) => ({ id: 'SPAECE-LP:' + codigo, matriz: 'SPAECE-LP', codigo, texto })),
        MT.map(([codigo, texto]) => ({ id: 'SPAECE-MT:' + codigo, matriz: 'SPAECE-MT', codigo, texto }))
    );
    const POR_ID = new Map(LISTA.map((d) => [d.id, d]));

    const buscar = (id) => POR_ID.get(id) || null;
    /* "LP D04"; um código que não está na lista aparece como veio */
    function rotulo(id) {
        const d = buscar(id);
        return d ? SIGLA[d.matriz] + ' ' + d.codigo : String(id || '');
    }

    const Descritores = { LISTA, AREAS, SIGLA, buscar, rotulo };
    if (typeof module === 'object' && module.exports) module.exports = Descritores;
    else global.Descritores = Descritores;
})(typeof self !== 'undefined' ? self : this);
