/* O texto das questões: uma marcação mínima, que o professor digita sem
   botão nenhum, e a divisão em palavras que a paginação usa para quebrar um
   parágrafo entre duas colunas, como na prova impressa da escola.

     **negrito**   *itálico*   H~2~O (índice)   x^2^ (expoente)

   Cada linha do campo é um parágrafo. Um marcador só vale quando tem par na
   mesma linha; sozinho, sai como foi digitado (um "~5 cm" continua "~5 cm").
   Para um asterisco de verdade: \*. Asterisco entre espaços ("2 * 3") é
   conta, não itálico. O expoente também vale sem fechar, para o que vem
   colado no ^: x^2 + y^2, 10^-3, 2^(n+1). */
(function (global) {
    'use strict';

    const MARCAS = [
        { abre: '**', estilo: 'b' },
        { abre: '*', estilo: 'i' },
        { abre: '~', estilo: 'sub' },
        { abre: '^', estilo: 'sup' }
    ];
    const ESCAPE = '\u0000';

    function escapar(texto) {
        return String(texto).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }

    const BRANCO = /\s/;
    /* letra ou algarismo de um expoente sem par: x^2, 10^-3, e^x */
    const EXPOENTE_SOLTO = /^[-−+]?[0-9A-Za-zÀ-ÖØ-öø-ÿ]+/;
    const EXPOENTE_PARENTESES = /^\(([^()\s]+)\)/;

    function encostaEmAsterisco(texto, i) {
        return texto[i + 1] === '*' || texto[i - 1] === '*';
    }

    /* "2 * 3": asterisco com espaço depois não abre itálico (nem "**" negrito). */
    function abreValido(texto, i, abre) {
        if (abre === '*' && encostaEmAsterisco(texto, i)) return false;
        const depois = texto[i + abre.length];
        if (depois === undefined) return false;
        if ((abre === '*' || abre === '**') && BRANCO.test(depois)) return false;
        return true;
    }

    /* Onde fecha a marca aberta em i (-1: não fecha). Itálico e negrito não
       fecham logo depois de um espaço; o expoente x^2^ não tem espaço dentro
       (em "x^2 + y^2" cada ^ vale sozinho). */
    function fechamento(texto, i, abre) {
        let j = texto.indexOf(abre, i + abre.length);
        while (j !== -1) {
            if (abre === '^' && BRANCO.test(texto.slice(i + 1, j))) return -1;
            const ok = j > i + abre.length &&
                !(abre === '*' && encostaEmAsterisco(texto, j)) &&
                !((abre === '*' || abre === '**') && BRANCO.test(texto[j - 1]));
            if (ok) return j;
            j = texto.indexOf(abre, j + 1);
        }
        return -1;
    }

    /* Acha a marca que abre mais cedo e que tem par adiante. O ^ sem par
       ainda vale para o que vem colado nele: x^2, 10^-3, 2^(n+1). */
    function proximaMarca(texto, desde) {
        let melhor = null;
        MARCAS.forEach(function (marca) {
            let i = texto.indexOf(marca.abre, desde);
            while (i !== -1 && (!melhor || i < melhor.inicio)) {
                if (abreValido(texto, i, marca.abre)) {
                    const fim = fechamento(texto, i, marca.abre);
                    if (fim !== -1) {
                        melhor = { estilo: marca.estilo, inicio: i, de: i + marca.abre.length, ate: fim, depois: fim + marca.abre.length };
                        return;
                    }
                    if (marca.abre === '^') {
                        const resto = texto.slice(i + 1);
                        const par = EXPOENTE_PARENTESES.exec(resto);
                        const solto = par ? null : EXPOENTE_SOLTO.exec(resto);
                        if (par) { melhor = { estilo: 'sup', inicio: i, de: i + 2, ate: i + 1 + par[0].length - 1, depois: i + 1 + par[0].length }; return; }
                        if (solto) { melhor = { estilo: 'sup', inicio: i, de: i + 1, ate: i + 1 + solto[0].length, depois: i + 1 + solto[0].length }; return; }
                    }
                }
                i = texto.indexOf(marca.abre, i + 1);
            }
        });
        return melhor;
    }

    function trechos(texto, estilos, saida) {
        let pos = 0;
        for (;;) {
            const achada = proximaMarca(texto, pos);
            if (!achada) break;
            if (achada.inicio > pos) saida.push({ t: texto.slice(pos, achada.inicio), s: estilos });
            trechos(texto.slice(achada.de, achada.ate), estilos.concat(achada.estilo), saida);
            pos = achada.depois;
        }
        if (pos < texto.length) saida.push({ t: texto.slice(pos), s: estilos });
        return saida;
    }

    /* Uma linha vira uma lista de palavras; cada palavra é uma lista de
       trechos com estilo (H~2~O é uma palavra só, com três trechos). */
    function palavras(linha) {
        /* {{u:X}}resto sublinha só a letra X. O montador põe isso na cópia
           impressa do código de verificação; o professor não digita a marca. */
        const protegido = String(linha || '').replace(/\\\*/g, ESCAPE).replace(/\{\{u:(.)\}\}/g, function (_, ch) {
            return '\uE000' + ch;
        });
        const lista = [];
        let atual = [];
        trechos(protegido, [], []).forEach(function (trecho) {
            const partes = trecho.t.split(/(\s+)/);
            partes.forEach(function (parte) {
                if (!parte) return;
                if (/^\s+$/.test(parte)) {
                    if (atual.length) { lista.push(atual); atual = []; }
                    return;
                }
                atual.push({ t: parte.split(ESCAPE).join('*'), s: trecho.s });
            });
        });
        if (atual.length) lista.push(atual);
        return lista;
    }

    function trechoHtml(trecho) {
        let bruto = trecho.t;
        let sublinhada = '';
        if (bruto.charCodeAt(0) === 0xE000) {
            sublinhada = '<span class="cod-letra">' + escapar(bruto.charAt(1)) + '</span>';
            bruto = bruto.slice(2);
        }
        let html = sublinhada + escapar(bruto);
        trecho.s.forEach(function (estilo) {
            const tag = { b: 'strong', i: 'em', sub: 'sub', sup: 'sup' }[estilo];
            html = '<' + tag + '>' + html + '</' + tag + '>';
        });
        return html;
    }

    function palavrasHtml(lista, inicio, fim) {
        return lista.slice(inicio || 0, fim == null ? lista.length : fim).map(function (palavra) {
            return palavra.map(trechoHtml).join('');
        }).join(' ');
    }

    /* Atalho para quem só quer o HTML de uma linha. */
    function html(linha) {
        return palavrasHtml(palavras(linha));
    }

    /* Texto puro, sem marcas — para resumos e nomes de arquivo. */
    function semMarcas(linha) {
        return palavras(linha).map(function (p) {
            return p.map(function (t) { return t.t; }).join('');
        }).join(' ');
    }

    /* Linhas não vazias do campo: cada uma é um parágrafo. */
    function paragrafos(texto) {
        return String(texto || '').split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    }

    const api = {
        escapar: escapar,
        palavras: palavras,
        palavrasHtml: palavrasHtml,
        html: html,
        semMarcas: semMarcas,
        paragrafos: paragrafos
    };

    global.MontarTexto = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
