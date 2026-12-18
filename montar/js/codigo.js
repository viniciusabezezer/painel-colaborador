/* Código de verificação da prova.

   Cada cópia impressa recebe um código de 6 caracteres, sempre o mesmo para
   a mesma prova e a mesma cópia. As três primeiras posições são letras
   distintas de A C E F P R T V: a primeira letra de uma palavra do enunciado
   sai sublinhada, na mesma cor do texto. As três últimas são algarismos de
   3 a 9: o resultado de uma soma de dois números escrita no meio de outra
   frase, sem marca nenhuma. Letras primeiro, depois algarismos, cada grupo
   na ordem das questões.

   O aluno não é instruído antes da prova. A explicação de como montar o
   código vai escrita dentro da prova, no enunciado da primeira questão
   (sempre na primeira metade), e as seis pistas ficam só nas questões
   seguintes, uma em cada sexto do restante da prova. Quem lê a prova até o
   fim encontra a instrução primeiro e as pistas depois.

   O sorteio usa o mesmo gerador do Python (random.Random com semente de 64
   bits vinda do SHA-256): a mesma prova e a mesma cópia dão o mesmo código.
   Não usa modelo de linguagem. */
(function (global) {
    'use strict';

    const LETRAS_OK = 'ACEFPRTV';
    const DIGITOS_OK = [3, 4, 5, 6, 7, 8, 9];
    const STOP = {
        essa: 1, esse: 1, este: 1, esta: 1, estas: 1, estes: 1, isso: 1, isto: 1,
        aquele: 1, aquela: 1, aqueles: 1, aquelas: 1, aquilo: 1,
        para: 1, pela: 1, pelo: 1, pelas: 1, pelos: 1, como: 1, quando: 1, onde: 1,
        apos: 1, desde: 1, entre: 1, sem: 1, com: 1, mais: 1, muito: 1, bem: 1,
        ainda: 1, tambem: 1, uma: 1, umas: 1, uns: 1, sobre: 1
    };
    const PALAVRA = /[A-Za-zÀ-ÿÁáÂâÃãÀàÉéÊêÍíÓóÔôÕõÚúÜüÇç]+/g;

    /* A instrução que o aluno lê dentro da prova, no começo do enunciado da
       questão escolhida (a diagramação a põe antes do número e da fonte).
       Sem marcação (nada de * _ ~ ^), sem soma, sem sublinhado. */
    const INICIO_INSTRUCAO = 'Atenção: esta prova tem um código de verificação';

    function textoInstrucao(questaoDaInstrucao) {
        return INICIO_INSTRUCAO + ' de 6 caracteres, escondido nos enunciados das questões seguintes, a partir da questão ' + (Number(questaoDaInstrucao) + 1) + '. ' +
            'Os 3 primeiros são letras: em três enunciados, a primeira letra de uma palavra está sublinhada, no mesmo preto do texto, ' +
            'e essa letra (uma entre A, C, E, F, P, R, T e V) entra no código. ' +
            'Os 3 últimos são algarismos: em outros três enunciados há uma soma de dois números no meio da frase, sem marca e sem sinal de igual, ' +
            'e o resultado dela (de 3 a 9) é um algarismo do código. ' +
            'Em cada grupo, siga a ordem das questões. ' +
            'Pinte uma bolha em cada uma das 6 colunas do quadro Código de verificação do cartão-resposta. ' +
            'Código certo vale 1 ponto a mais na nota; quem deixar em branco ou errar não perde nada.';
    }

    /* O parágrafo é a instrução do código? (a diagramação usa isto) */
    function ehInstrucao(paragrafo) {
        return String(paragrafo || '').indexOf(INICIO_INSTRUCAO) === 0;
    }

    /* Quadro do topo da primeira folha: só para as cópias geradas antes de a
       instrução ir dentro do enunciado (elas não têm `instrucao`). */
    const TEXTO_INSTRUCOES = [
        'Código de verificação. O código tem 6 caracteres e segue a ordem das questões, da primeira até a última.',
        '1º, 2º e 3º: em três questões, a primeira letra de uma palavra do enunciado está sublinhada, no mesmo preto do texto. Essa letra entra no código. As letras possíveis são A, C, E, F, P, R, T e V, e as três são diferentes.',
        '4º, 5º e 6º: em outras três questões há uma soma de dois números no meio da frase, escrita como o resto do texto, sem marca, sem caixa e sem sinal de igual. O algarismo do código é o resultado dessa soma, de 3 a 9.',
        'No cartão-resposta, pinte uma bolha em cada uma das 6 colunas do código.',
        'Código certo: +1 ponto, já contado na nota desta prova.',
        'Código em branco ou errado: nada muda na sua nota. O ponto é um bônus de quem completa o código.'
    ];

    /* ---------- SHA-256 (navegador sem crypto.subtle no file://) ---------- */

    function sha256Bytes(texto) {
        if (global.ProvasSha256) return global.ProvasSha256.bytes(texto);
        if (typeof require === 'function') {
            try {
                return Array.from(require('crypto').createHash('sha256').update(String(texto), 'utf8').digest());
            } catch (e) { /* segue para o erro abaixo */ }
        }
        throw new Error('SHA-256 indisponível');
    }

    /* Semente de 64 bits, os 8 primeiros bytes do SHA-256, como inteiro. */
    function semente(provaId, copiaId) {
        const b = sha256Bytes(String(provaId) + '|' + String(copiaId));
        let n = 0n;
        for (let i = 0; i < 8; i++) n = (n << 8n) | BigInt(b[i]);
        return n;
    }

    /* ---------- o mesmo Mersenne Twister do random.Random do Python ---------- */

    const N = 624;
    const M = 397;
    const MATRIX_A = 0x9908b0df;
    const UPPER = 0x80000000;
    const LOWER = 0x7fffffff;

    function mt() {
        const estado = new Uint32Array(N);
        let index = N;
        function initGen(s) {
            estado[0] = s >>> 0;
            for (let i = 1; i < N; i++) {
                const prev = estado[i - 1];
                estado[i] = (Math.imul(1812433253, (prev ^ (prev >>> 30)) >>> 0) + i) >>> 0;
            }
            index = N;
        }
        function initByArray(chave) {
            initGen(19650218);
            let i = 1;
            let j = 0;
            const kmax = N > chave.length ? N : chave.length;
            for (let k = kmax; k; k--) {
                const prev = estado[i - 1];
                const mist = (estado[i] ^ Math.imul((prev ^ (prev >>> 30)) >>> 0, 1664525)) >>> 0;
                estado[i] = (mist + (chave[j] >>> 0) + j) >>> 0;
                i++; j++;
                if (i >= N) { estado[0] = estado[N - 1]; i = 1; }
                if (j >= chave.length) j = 0;
            }
            for (let k = N - 1; k; k--) {
                const prev = estado[i - 1];
                const mist = (estado[i] ^ Math.imul((prev ^ (prev >>> 30)) >>> 0, 1566083941)) >>> 0;
                estado[i] = (mist - i) >>> 0;
                i++;
                if (i >= N) { estado[0] = estado[N - 1]; i = 1; }
            }
            estado[0] = 0x80000000;
            index = N;
        }
        function gen() {
            if (index >= N) {
                let kk;
                for (kk = 0; kk < N - M; kk++) {
                    const y = (estado[kk] & UPPER) | (estado[kk + 1] & LOWER);
                    estado[kk] = (estado[kk + M] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0)) >>> 0;
                }
                for (; kk < N - 1; kk++) {
                    const y = (estado[kk] & UPPER) | (estado[kk + 1] & LOWER);
                    estado[kk] = (estado[kk + (M - N)] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0)) >>> 0;
                }
                const y = (estado[N - 1] & UPPER) | (estado[0] & LOWER);
                estado[N - 1] = (estado[M - 1] ^ (y >>> 1) ^ ((y & 1) ? MATRIX_A : 0)) >>> 0;
                index = 0;
            }
            let y = estado[index++];
            y ^= y >>> 11;
            y ^= (y << 7) & 0x9d2c5680;
            y ^= (y << 15) & 0xefc60000;
            y ^= y >>> 18;
            return y >>> 0;
        }
        function getrandbits(k) {
            if (k <= 0) throw new Error('getrandbits');
            if (k <= 32) return gen() >>> (32 - k);
            throw new Error('getrandbits grande');
        }
        function randbelow(n) {
            if (n <= 0) throw new Error('randbelow');
            const k = 32 - Math.clz32(n);
            let r = getrandbits(k);
            while (r >= n) r = getrandbits(k);
            return r;
        }
        function shuffle(lista) {
            for (let i = lista.length - 1; i > 0; i--) {
                const j = randbelow(i + 1);
                const t = lista[i];
                lista[i] = lista[j];
                lista[j] = t;
            }
            return lista;
        }
        function choice(lista) { return lista[randbelow(lista.length)]; }
        function semear(valor) {
            let n = typeof valor === 'bigint' ? valor : BigInt(valor);
            if (n < 0n) n = -n;
            const chave = [];
            if (n === 0n) chave.push(0);
            else {
                while (n > 0n) {
                    chave.push(Number(n & 0xffffffffn));
                    n >>= 32n;
                }
            }
            initByArray(chave);
        }
        return { semear: semear, shuffle: shuffle, choice: choice, getrandbits: getrandbits };
    }

    function rngDaSemente(seed) {
        const g = mt();
        g.semear(seed);
        return g;
    }

    /* ---------- palavras e somas ---------- */

    function semAcento(texto) {
        return String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }

    function primeiraLetra(palavra) {
        const base = semAcento(palavra);
        if (!base) return null;
        const ch = base[0].toUpperCase();
        return LETRAS_OK.indexOf(ch) === -1 ? null : ch;
    }

    function palavrasCandidatas(enunciado) {
        const out = [];
        const re = new RegExp(PALAVRA.source, 'g');
        let m;
        const texto = String(enunciado || '');
        while ((m = re.exec(texto))) {
            const palavra = m[0];
            if (palavra.length < 4) continue;
            if (STOP[semAcento(palavra).toLowerCase()]) continue;
            const letra = primeiraLetra(palavra);
            if (!letra) continue;
            out.push({ palavra: palavra, letra: letra, start: m.index, end: m.index + palavra.length });
        }
        return out;
    }

    function montarSoma(rng, resultado) {
        if (DIGITOS_OK.indexOf(resultado) === -1) throw new Error('resultado fora de 3–9: ' + resultado);
        const pares = [];
        for (let a = 1; a < resultado; a++) pares.push([a, resultado - a]);
        const par = rng.choice(pares);
        return par[0] + ' + ' + par[1];
    }

    function avaliarConta(expr) {
        const m = /^\s*(\d+)\s*\+\s*(\d+)\s*$/.exec(String(expr || ''));
        if (!m) throw new Error('soma inválida: ' + expr);
        const valor = Number(m[1]) + Number(m[2]);
        if (DIGITOS_OK.indexOf(valor) === -1) throw new Error('resultado fora de 3–9: ' + expr);
        return valor;
    }

    /* A primeira questão leva a instrução; seis das seguintes levam as pistas. */
    const MIN_QUESTOES = 7;
    const PISTAS = 6;
    const TENTATIVAS_POR_FAIXA = 50;

    /* Parte a lista em `partes` fatias seguidas, de tamanho quase igual. */
    function fatias(lista, partes) {
        const out = [];
        for (let i = 0; i < partes; i++) {
            out.push(lista.slice(Math.floor(i * lista.length / partes), Math.floor((i + 1) * lista.length / partes)));
        }
        return out;
    }

    /* questoes: [{ numero, enunciado }] na ordem da prova. */
    function gerarCopia(provaId, copiaId, questoes) {
        const lista = (questoes || []).map(function (q, i) {
            return { numero: q.numero || (i + 1), enunciado: String(q.enunciado || '') };
        });
        if (lista.length < MIN_QUESTOES) {
            throw new Error('O código precisa de pelo menos ' + MIN_QUESTOES + ' questões com enunciado: a primeira leva a instrução e seis das seguintes levam as pistas.');
        }
        const seed = semente(provaId, copiaId);
        const rng = rngDaSemente(seed);
        const porNumero = {};
        lista.forEach(function (q) { porNumero[q.numero] = q; });

        /* A instrução fica no enunciado da primeira questão, sempre dentro da
           primeira metade. As pistas só podem estar nas questões seguintes. */
        const instrucao = lista[0].numero;
        const depois = lista.slice(1).map(function (q) { return q.numero; });
        const candidatas = {};
        depois.forEach(function (qn) { candidatas[qn] = palavrasCandidatas(porNumero[qn].enunciado); });

        /* Nas questões sorteadas, as três primeiras com uma palavra de letra
           ainda livre levam letras; as outras levam somas. */
        function repartir(ordem) {
            const letras = [];
            const usadas = {};
            const somas = [];
            ordem.forEach(function (qn) {
                if (letras.length < 3) {
                    const cands = candidatas[qn].filter(function (c) { return !usadas[c.letra]; });
                    if (cands.length) {
                        const c = rng.choice(cands);
                        usadas[c.letra] = 1;
                        letras.push({
                            posicao: 0, questao: qn, letra: c.letra, palavra: c.palavra, start: c.start, end: c.end
                        });
                        return;
                    }
                }
                somas.push(qn);
            });
            return letras.length === 3 && somas.length >= 3 ? { letras: letras, somas: somas.slice(0, 3) } : null;
        }

        /* Espalhadas: o restante da prova é cortado em 6 faixas seguidas e cada
           faixa leva uma pista. Se as palavras não permitem, sorteia entre todas
           as questões seguintes (as pistas continuam depois da instrução). */
        const faixas = fatias(depois, PISTAS);
        let divisao = null;
        for (let t = 0; t < TENTATIVAS_POR_FAIXA && !divisao; t++) {
            const escolhidas = faixas.map(function (f) { return rng.choice(f); });
            rng.shuffle(escolhidas);
            divisao = repartir(escolhidas);
        }
        if (!divisao) {
            const todas = depois.slice();
            rng.shuffle(todas);
            divisao = repartir(todas);
        }
        if (!divisao) throw new Error('Não há 3 palavras com iniciais diferentes no conjunto A C E F P R T V nas questões depois da primeira.');

        const marcasL = divisao.letras;
        marcasL.sort(function (a, b) { return a.questao - b.questao || a.start - b.start; });
        marcasL.forEach(function (m, i) { m.posicao = i + 1; });

        const somasQs = divisao.somas.slice().sort(function (a, b) { return a - b; });
        const contas = somasQs.map(function (qn, i) {
            const digito = rng.choice(DIGITOS_OK);
            const expr = montarSoma(rng, digito);
            if (avaliarConta(expr) !== digito) throw new Error('soma inconsistente');
            return { posicao: i + 4, questao: qn, expressao: expr, resultado: digito };
        });

        const codigo = marcasL.map(function (m) { return m.letra; }).join('') +
            contas.map(function (m) { return String(m.resultado); }).join('');
        return {
            provaId: String(provaId),
            copiaId: String(copiaId),
            seed: seed.toString(),
            codigo: codigo,
            instrucao: { questao: instrucao },
            letras: marcasL,
            contas: contas
        };
    }

    function verificar(copia, questoes) {
        const porNumero = {};
        (questoes || []).forEach(function (q) { porNumero[q.numero] = String(q.enunciado || ''); });
        const letras = copia.letras.slice().sort(function (a, b) { return a.questao - b.questao || a.start - b.start; });
        const contas = copia.contas.slice().sort(function (a, b) { return a.questao - b.questao; });
        letras.forEach(function (m) {
            const en = porNumero[m.questao];
            if (!en || en.slice(m.start, m.end) !== m.palavra) throw new Error('palavra não bate com o enunciado');
            if (primeiraLetra(m.palavra) !== m.letra) throw new Error('inicial não confere');
            if (LETRAS_OK.indexOf(m.letra) === -1) throw new Error('letra inválida');
        });
        const letrasSet = {};
        letras.forEach(function (m) { letrasSet[m.letra] = 1; });
        if (Object.keys(letrasSet).length !== 3) throw new Error('letras repetidas');
        const recon = letras.map(function (m) { return m.letra; }).join('') +
            contas.map(function (m) { return String(avaliarConta(m.expressao)); }).join('');
        if (recon !== copia.codigo) throw new Error('código não derivável');
        const usados = {};
        letras.concat(contas).forEach(function (m) {
            if (usados[m.questao]) throw new Error('questão repetida');
            usados[m.questao] = 1;
        });
        if (Object.keys(usados).length !== 6) throw new Error('faltam questões');
        /* Cópias antigas não têm `instrucao`: o quadro delas fica no topo. */
        if (copia.instrucao) {
            const numeros = (questoes || []).map(function (q) { return q.numero; }).sort(function (a, b) { return a - b; });
            const qi = copia.instrucao.questao;
            const posicao = numeros.indexOf(qi) + 1;
            if (!posicao) throw new Error('a questão da instrução não existe');
            if (posicao > Math.max(1, Math.floor(numeros.length / 2))) throw new Error('a instrução está fora da primeira metade da prova');
            letras.concat(contas).forEach(function (m) {
                if (m.questao <= qi) throw new Error('pista antes da instrução');
            });
        }
        return true;
    }

    /* Compara o código lido nas bolhas com o guardado.
       leitura: string de 6 caracteres, com '_' em branco e '?' ambíguo,
       ou o objeto que o leitor devolve em `codigo`. */
    function conferir(esperado, leitura) {
        let texto = '';
        if (leitura && typeof leitura === 'object') {
            if (leitura.status === 'em_branco') return 'em_branco';
            texto = String(leitura.texto || '');
        } else {
            texto = String(leitura || '');
        }
        if (!texto || /^_+$/.test(texto)) return 'em_branco';
        if (texto.indexOf('?') !== -1) return 'ambiguo';
        if (texto.indexOf('_') !== -1) return 'incorreto';
        return texto === String(esperado || '') ? 'correto' : 'incorreto';
    }

    /* Régua de notas do Guia de Provas Bimestrais (prova de 30 questões).
       Cada faixa: [nota, acertos mínimos, acertos máximos]. */
    const REGUA_30 = [[10, 26, 30], [9, 22, 25], [8, 18, 21], [7, 14, 17], [6, 10, 13], [5, 7, 9], [4, 4, 6], [3, 1, 3]];

    /* Nota pela régua. Prova com outro número de questões: os acertos são
       levados à escala de 30 (proporção) e a mesma régua é aplicada.
       0 acerto fica fora da régua (ela começa em 1) e vale 0. */
    function notaDaRegua(acertos, total) {
        acertos = Math.max(0, acertos || 0);
        total = total || 0;
        if (!total) return { nota: 0, faixa: null, equivalente: 0 };
        const equivalente = total === 30 ? Math.min(30, acertos) : Math.min(30, Math.round(acertos * 30 / total));
        if (equivalente <= 0) return { nota: 0, faixa: null, equivalente: 0 };
        for (let i = 0; i < REGUA_30.length; i++) {
            const f = REGUA_30[i];
            if (equivalente >= f[1] && equivalente <= f[2]) return { nota: f[0], faixa: [f[1], f[2]], equivalente: equivalente };
        }
        return { nota: 0, faixa: null, equivalente: equivalente };
    }

    /* Nota em 0–10 pela régua do Guia. O código é um bônus: certo soma 1
       ponto (teto 10); em branco ou errado não muda nada, a nota fica só com
       a régua. Leitura duvidosa (`ambiguo`) fica sem nota até alguém revisar. */
    function notaDaProva(op) {
        op = op || {};
        const acertos = op.acertos || 0;
        const total = op.total || 0;
        const r = notaDaRegua(acertos, total);
        const base = r.nota;
        const extra = { acertos: acertos, total: total, faixa: r.faixa, equivalente: r.equivalente };
        if (!op.comCodigo) return Object.assign({ nota: base, ponto: null, base: base }, extra);
        if (op.statusCodigo === 'correto') return Object.assign({ nota: Math.min(10, base + 1), ponto: 1, base: base }, extra);
        if (op.statusCodigo === 'ambiguo' || !op.statusCodigo) return Object.assign({ nota: null, ponto: null, base: base, pendente: true }, extra);
        return Object.assign({ nota: base, ponto: null, base: base }, extra);
    }

    /* ---------- pistas no enunciado (só na cópia impressa) ---------- */

    function sublinhar(enunciado, marca) {
        const texto = String(enunciado || '');
        if (texto.slice(marca.start, marca.end) !== marca.palavra) return texto;
        const inicial = marca.palavra.charAt(0);
        const resto = marca.palavra.slice(1);
        return texto.slice(0, marca.start) + '{{u:' + inicial + '}}' + resto + texto.slice(marca.end);
    }

    /* Fim da primeira frase: o primeiro . ! ? que não seja um ponto entre
       algarismos (2022.1, 1.600) e que não esteja dentro de parênteses. */
    function fimDaFrase(texto) {
        let nivel = 0;
        for (let i = 0; i < texto.length; i++) {
            const ch = texto[i];
            if (ch === '(') nivel++;
            else if (ch === ')') nivel = Math.max(0, nivel - 1);
            else if (nivel === 0 && (ch === '.' || ch === '!' || ch === '?')) {
                if (ch === '.' && /\d/.test(texto[i - 1] || '') && /\d/.test(texto[i + 1] || '')) continue;
                return i;
            }
        }
        return -1;
    }

    /* A soma entra no meio da primeira frase, antes da palavra do meio.
       A fonte entre parênteses no começo, como "(UECE 2022.1 2ª fase)",
       fica de fora: a soma nunca cai dentro dela.
       Se a frase for curta demais, a soma fecha o enunciado. */
    function inserirSoma(enunciado, expr) {
        const texto = String(enunciado || '');
        /* imagem no meio do texto ("[imagem 1]") abrindo o enunciado: a soma
           vai para a primeira frase depois dela */
        const imagens = /^(?:[ \t]*\[\s*imagem\s+\d{1,2}\s*\][ \t]*\n)+/i.exec(texto);
        if (imagens) return imagens[0] + inserirSoma(texto.slice(imagens[0].length), expr);
        const nl = texto.indexOf('\n');
        const linha = nl === -1 ? texto : texto.slice(0, nl);
        const depoisPar = nl === -1 ? '' : texto.slice(nl);
        const fonte = /^\s*\([^()]*\)\s*/.exec(linha);
        const prefixo = fonte ? fonte[0] : '';
        const par = linha.slice(prefixo.length);
        const fim = fimDaFrase(par);
        const sentenca = fim === -1 ? par : par.slice(0, fim);
        const cauda = fim === -1 ? '' : par.slice(fim);
        const palavras = [];
        const re = /\S+/g;
        let m;
        while ((m = re.exec(sentenca))) palavras.push({ inicio: m.index, texto: m[0] });
        if (palavras.length < 4) {
            const base = sentenca.replace(/\s+$/, '');
            const ponto = fim === -1 ? '.' : '';
            return prefixo + base + ' Em ' + expr + ' casos' + ponto + cauda + depoisPar;
        }
        /* Antes da palavra do meio; se ela ou a anterior tiver algarismo
           ("2.000 m", "80 kg"), anda para o lado mais próximo sem número, para
           a soma não grudar em outro número. */
        const meio = Math.floor(palavras.length / 2);
        const temNumero = function (i) {
            return [i - 2, i - 1, i, i + 1].some(function (j) { return j >= 0 && j < palavras.length && /\d/.test(palavras[j].texto); });
        };
        let posicao = meio;
        for (let d = 0; d < palavras.length; d++) {
            if (meio + d < palavras.length && !temNumero(meio + d)) { posicao = meio + d; break; }
            if (meio - d >= 1 && !temNumero(meio - d)) { posicao = meio - d; break; }
        }
        const alvo = palavras[posicao].inicio;
        const antes = sentenca.slice(0, alvo).replace(/\s+$/, '');
        return prefixo + antes + ' ' + expr + ' ' + sentenca.slice(alvo) + cauda + depoisPar;
    }

    /* A instrução abre o enunciado, num parágrafo próprio, antes do texto da
       questão. No fim ela atrapalharia os enunciados que terminam numa frase
       a completar pelas alternativas. */
    function comInstrucao(enunciado, questaoDaInstrucao) {
        const texto = String(enunciado || '');
        return textoInstrucao(questaoDaInstrucao) + (texto ? '\n' + texto : '');
    }

    /* Devolve uma prova nova, com a instrução e as pistas só nos enunciados
       desta cópia. A prova guardada não muda. */
    function aplicar(prova, copia) {
        const clone = JSON.parse(JSON.stringify(prova));
        const letras = {};
        const contas = {};
        (copia.letras || []).forEach(function (m) { letras[m.questao] = m; });
        (copia.contas || []).forEach(function (m) { contas[m.questao] = m; });
        const alvoInstrucao = copia.instrucao ? copia.instrucao.questao : null;
        let n = 0;
        (clone.secoes || []).forEach(function (s) {
            (s.questoes || []).forEach(function (q) {
                if (q.tipo === 'texto') return;
                n++;
                if (letras[n]) q.enunciado = sublinhar(q.enunciado, letras[n]);
                if (contas[n]) q.enunciado = inserirSoma(q.enunciado, contas[n].expressao);
                if (alvoInstrucao === n) q.enunciado = comInstrucao(q.enunciado, n);
            });
        });
        clone.copiaImpressa = {
            copiaId: copia.copiaId, codigo: copia.codigo, turma: copia.turma || '',
            sala: copia.sala || '', lista: copia.lista || null,
            instrucaoNoEnunciado: !!copia.instrucao
        };
        return clone;
    }

    function idEstavel(prova) {
        if (prova && prova.nuvem && prova.nuvem.id) return String(prova.nuvem.id);
        if (prova && prova.id) return String(prova.id);
        return [prova && prova.ano, prova && prova.bimestre, prova && prova.serie, prova && prova.componente, prova && prova.titulo].join('|');
    }

    function questoesDaProva(prova, numeradas) {
        const itens = numeradas || [];
        return itens.filter(function (item) { return item.questao && item.questao.tipo !== 'texto'; }).map(function (item) {
            return { numero: item.numero, enunciado: item.questao.enunciado || '' };
        });
    }

    /* Gera (ou recusa) todas as cópias das turmas cadastradas. */
    function gerarPacote(prova, numeradas) {
        const questoes = questoesDaProva(prova, numeradas);
        const turmas = Array.isArray(prova.turmasCodigo) ? prova.turmasCodigo : [];
        const copias = [];
        const erros = [];
        turmas.forEach(function (t) {
            const numeros = (global.MaluListas ? global.MaluListas.numerosDaTurma(t) : null) || (function () {
                const qtd = Math.max(0, t.quantidade | 0);
                const seq = [];
                for (let n = 1; n <= qtd; n++) seq.push(n);
                return seq;
            })();
            numeros.forEach(function (numero) {
                const i = Number(numero);
                const lista = String(i).padStart(2, '0');
                const copiaId = String(t.turma || 'turma').trim() + '-' + lista;
                try {
                    const c = gerarCopia(idEstavel(prova), copiaId, questoes);
                    c.turma = String(t.turma || '').trim();
                    c.sala = String(t.sala || '').trim();
                    c.lista = i;
                    c.professorId = t.professorId || null;
                    copias.push(c);
                } catch (e) {
                    erros.push(copiaId + ': ' + e.message);
                }
            });
        });
        return { copias: copias, erros: erros, provaId: idEstavel(prova) };
    }

    const api = {
        LETRAS_OK: LETRAS_OK,
        DIGITOS_OK: DIGITOS_OK,
        MIN_QUESTOES: MIN_QUESTOES,
        textoInstrucao: textoInstrucao,
        ehInstrucao: ehInstrucao,
        TEXTO_INSTRUCOES: TEXTO_INSTRUCOES,
        semente: semente,
        rngDaSemente: rngDaSemente,
        palavrasCandidatas: palavrasCandidatas,
        montarSoma: montarSoma,
        avaliarConta: avaliarConta,
        gerarCopia: gerarCopia,
        verificar: verificar,
        conferir: conferir,
        notaDaProva: notaDaProva,
        notaDaRegua: notaDaRegua,
        REGUA_30: REGUA_30,
        sublinhar: sublinhar,
        inserirSoma: inserirSoma,
        aplicar: aplicar,
        idEstavel: idEstavel,
        gerarPacote: gerarPacote
    };

    global.MontarCodigo = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
