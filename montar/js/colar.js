/* O que vem da área de transferência. Do Word, de sites e de PDFs abertos no
   navegador o texto chega também como HTML: daqui sai a marcação do app
   (**negrito**, *itálico*, ~índice~, ^expoente^), uma linha por parágrafo,
   sem as cores, fontes e tamanhos de lá — o formato é o da prova.
   Símbolos na fonte Symbol do Word viram o caractere de verdade (π, ≤, √) e
   as equações do Word (OMML) viram texto com a marcação: x^2^, a/b, √(x+1).
   Imagens coladas chegam como arquivo (print, imagem copiada) ou como
   data: dentro do HTML. */
(function (global) {
    'use strict';

    const BLOCOS = /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|SECTION|ARTICLE|UL|OL|TABLE)$/;
    const Simbolos = global.MontarSimbolos;

    /* A equação do Word vem duas vezes: em OMML, dentro de um comentário
       <!--[if gte msEquation 12]>, e como figura de reserva, dentro de
       <![if !msEquation]>. A figura sai (é ela que vira texto); se ficasse,
       seria contada como imagem perdida. */
    function semFiguraDeEquacao(html) {
        return String(html || '').replace(/<!\[if !msEquation\]>[\s\S]*?<!\[endif\]>/gi, '');
    }

    /* ----- equações do Word (OMML) viram a marcação do app ----- */

    function filhos(no, nome) {
        return Array.from(no.childNodes).filter(function (f) { return f.nodeType === 1 && (!nome || f.localName === nome); });
    }
    function filho(no, nome) { return filhos(no, nome)[0] || null; }
    function propriedade(no, pr, nome) {
        const p = filho(no, pr);
        const alvo = p && filho(p, nome);
        if (!alvo) return null;
        for (let i = 0; i < alvo.attributes.length; i++) {
            if (alvo.attributes[i].localName === 'val') return alvo.attributes[i].value;
        }
        return '';
    }
    /* expoente e índice da marcação não têm espaço dentro */
    function colado(t) { return String(t).replace(/\s+/g, ''); }
    function grupo(t) {
        t = String(t).trim();
        return /^[0-9A-Za-zÀ-ÿ\u0370-\u03FF.,]+$/.test(t) || /^\(.*\)$/.test(t) ? t : '(' + t + ')';
    }

    function omml(no) {
        if (no.nodeType === 3) return '';
        if (no.nodeType !== 1) return '';
        const nome = no.localName;
        const parte = function (n) { const f = filho(no, n); return f ? omml(f) : ''; };
        if (/Pr$/.test(nome)) return '';
        switch (nome) {
            case 't': return no.textContent.replace(/\*/g, '\\*');
            case 'r': return filhos(no, 't').map(omml).join('');
            case 'sSup': return parte('e') + '^' + colado(parte('sup')) + '^';
            case 'sSub': return parte('e') + '~' + colado(parte('sub')) + '~';
            case 'sSubSup': return parte('e') + '~' + colado(parte('sub')) + '~^' + colado(parte('sup')) + '^';
            case 'sPre': return '~' + colado(parte('sub')) + '~^' + colado(parte('sup')) + '^' + parte('e');
            case 'f': return grupo(parte('num')) + '/' + grupo(parte('den'));
            case 'rad': {
                const grau = parte('deg').trim();
                const raiz = grau === '3' ? '∛' : grau === '4' ? '∜' : (grau ? '^' + colado(grau) + '^√' : '√');
                const dentro = parte('e');
                return raiz + (/^[0-9A-Za-zÀ-ÿ\u0370-\u03FF]+$/.test(dentro) ? dentro : '(' + dentro + ')');
            }
            case 'd': {
                const abre = propriedade(no, 'dPr', 'begChr');
                const fecha = propriedade(no, 'dPr', 'endChr');
                const sep = propriedade(no, 'dPr', 'sepChr');
                return (abre == null ? '(' : abre) + filhos(no, 'e').map(omml).join(sep == null ? '|' : sep) + (fecha == null ? ')' : fecha);
            }
            case 'nary': {
                const chr = propriedade(no, 'naryPr', 'chr');
                const sub = colado(parte('sub'));
                const sup = colado(parte('sup'));
                return (chr || '∫') + (sub ? '~' + sub + '~' : '') + (sup ? '^' + sup + '^' : '') + ' ' + parte('e');
            }
            case 'func': return parte('fName') + ' ' + parte('e');
            case 'limLow': return parte('e') + '~' + colado(parte('lim')) + '~';
            case 'limUpp': return parte('e') + '^' + colado(parte('lim')) + '^';
            case 'acc': {
                const chr = propriedade(no, 'accPr', 'chr');
                return parte('e') + (chr == null ? '\u0302' : chr);
            }
            case 'bar': return parte('e') + '\u0305';
            case 'eqArr': return filhos(no, 'e').map(omml).join('; ');
            case 'm': return '[' + filhos(no, 'mr').map(function (linha) { return filhos(linha, 'e').map(omml).join(' '); }).join('; ') + ']';
            default: return filhos(no).map(omml).join('');
        }
    }

    /* O texto de dentro do comentário <!--[if gte msEquation 12]>...<![endif]--> */
    function equacaoDoComentario(comentario) {
        const corpo = String(comentario || '').replace(/^\[if[^\]]*\]>/, '').replace(/<!\[endif\]$/, '');
        const prefixos = {};
        corpo.replace(/<\/?([A-Za-z]\w*):/g, function (_, p) { prefixos[p] = true; });
        const ns = Object.keys(prefixos).map(function (p) { return ' xmlns:' + p + '="urn:montar:' + p + '"'; }).join('');
        const xml = '<raiz' + ns + '>' + corpo.replace(/&nbsp;/g, '&#160;') + '</raiz>';
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        if (doc.getElementsByTagName('parsererror').length) {
            /* sem estrutura, pelo menos o texto: o conteúdo das m:t em ordem */
            const t = [];
            corpo.replace(/<m:t[^>]*>([^<]*)<\/m:t>/g, function (_, x) { t.push(x); });
            return t.join('');
        }
        return omml(doc.documentElement).replace(/\s+/g, ' ').trim();
    }

    /* O texto está na fonte Symbol? Vale a fonte mais próxima dele. */
    function ehSymbol(no) {
        for (let n = no; n && n.nodeType === 1; n = n.parentNode) {
            const estilo = n.getAttribute('style') || '';
            if (/mso-symbol-font-family\s*:\s*["']?symbol\b/i.test(estilo)) return true;
            const fonte = (/font-family\s*:\s*([^;]+)/i.exec(estilo) || [])[1] || n.getAttribute('face');
            if (fonte) return /^["']?symbol["']?\s*(,|$)/i.test(fonte.trim());
        }
        return false;
    }

    function estiloDe(no) {
        const s = (no.getAttribute && no.getAttribute('style')) || '';
        const tag = no.tagName;
        const peso = /font-weight\s*:\s*(bold|[6-9]00)/i.test(s);
        const leve = /font-weight\s*:\s*(normal|[1-4]00)/i.test(s);
        return {
            b: tag === 'B' || tag === 'STRONG' || (peso && !leve),
            i: tag === 'I' || tag === 'EM' || /font-style\s*:\s*italic/i.test(s),
            sub: tag === 'SUB' || /vertical-align\s*:\s*sub/i.test(s),
            sup: tag === 'SUP' || /vertical-align\s*:\s*super/i.test(s)
        };
    }

    /* Percorre o HTML e devolve as linhas já com a marcação. */
    function htmlParaMarcacao(html) {
        const doc = new DOMParser().parseFromString(semFiguraDeEquacao(html), 'text/html');
        doc.querySelectorAll('style,script,head,title,meta,o\\:p').forEach(function (n) { n.remove(); });
        const linhas = [''];

        function texto(t, estilo) {
            t = t.replace(/[\s ]+/g, ' ');
            if (!t) return;
            const atual = linhas[linhas.length - 1];
            if (!atual && t === ' ') return;
            if (!/\S/.test(t)) { linhas[linhas.length - 1] = atual + ' '; return; }
            const ini = /^\s/.test(t) ? ' ' : '';
            const fim = /\s$/.test(t) ? ' ' : '';
            let miolo = t.trim().replace(/\*/g, '\\*');
            if (estilo.sub) miolo = '~' + miolo + '~';
            else if (estilo.sup) miolo = miolo.split(/\s+/).map(function (p) { return '^' + p + '^'; }).join(' ');
            if (estilo.i) miolo = '*' + miolo + '*';
            if (estilo.b) miolo = '**' + miolo + '**';
            linhas[linhas.length - 1] = atual + ini + miolo + fim;
        }

        function quebra() {
            if (linhas[linhas.length - 1].trim()) linhas.push('');
        }

        function andar(no, estilo) {
            if (no.nodeType === 3) {
                texto(ehSymbol(no.parentNode) ? Simbolos.deFonteSymbol(no.nodeValue) : no.nodeValue, estilo);
                return;
            }
            if (no.nodeType === 8) {
                /* equação do Word: entra como texto, já com a marcação */
                if (/^\[if gte msEquation/i.test(no.nodeValue)) {
                    const eq = equacaoDoComentario(no.nodeValue);
                    if (eq) {
                        const atual = linhas[linhas.length - 1];
                        linhas[linhas.length - 1] = atual + (atual && !/\s$/.test(atual) ? ' ' : '') + eq + ' ';
                    }
                }
                return;
            }
            if (no.nodeType !== 1) return;
            if (no.tagName === 'BR') { quebra(); return; }
            if (no.tagName === 'IMG') return;
            const proprio = estiloDe(no);
            const junto = {
                b: estilo.b || proprio.b, i: estilo.i || proprio.i,
                sub: estilo.sub || proprio.sub, sup: estilo.sup || proprio.sup
            };
            const bloco = BLOCOS.test(no.tagName);
            if (bloco) quebra();
            if (no.tagName === 'TD' || no.tagName === 'TH') {
                if (linhas[linhas.length - 1].trim()) linhas[linhas.length - 1] += ' | ';
            }
            no.childNodes.forEach(function (filho) { andar(filho, junto); });
            if (bloco) quebra();
        }

        andar(doc.body, { b: false, i: false, sub: false, sup: false });
        return Simbolos.converterAtalhos(Simbolos.semAreaPrivada(linhas.map(function (l) {
            /* marcas vizinhas se fundem: **a** **b** → **a b** */
            return l.replace(/\*\*\s\*\*/g, ' ').replace(/\*\*\*\*/g, '').replace(/\s+/g, ' ').trim();
        }).filter(Boolean).join('\n')));
    }

    /* Imagens do HTML que vieram embutidas (data:). As de file:// ou http://
       não dá para ler daqui. */
    function imagensDoHtml(html) {
        const doc = new DOMParser().parseFromString(semFiguraDeEquacao(html), 'text/html');
        const imgs = Array.from(doc.querySelectorAll('img'));
        return {
            embutidas: imgs.map(function (i) { return i.getAttribute('src') || ''; }).filter(function (s) { return /^data:image\//.test(s); }),
            total: imgs.length
        };
    }

    function dataUrlParaArquivo(url) {
        const partes = url.split(',');
        const tipo = (/data:([^;]+)/.exec(partes[0]) || [])[1] || 'image/png';
        const bin = atob(partes[1] || '');
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new File([bytes], 'colada', { type: tipo });
    }

    /* Lê um evento de colar. Devolve { texto, imagens: [File], perdidas } */
    function ler(evento) {
        const dados = evento.clipboardData;
        if (!dados) return { texto: '', imagens: [], perdidas: 0 };
        const arquivos = Array.from(dados.files || []).filter(function (f) { return /^image\//.test(f.type); });
        const html = dados.getData('text/html');
        const puro = dados.getData('text/plain');
        let texto = html ? htmlParaMarcacao(html) : '';
        if (!texto.trim()) texto = Simbolos.converterAtalhos(Simbolos.semAreaPrivada((puro || '').replace(/\r/g, '')));
        let imagens = arquivos;
        let perdidas = 0;
        if (html) {
            const doHtml = imagensDoHtml(html);
            if (!imagens.length) imagens = doHtml.embutidas.map(dataUrlParaArquivo);
            perdidas = Math.max(0, doHtml.total - imagens.length);
        }
        /* O Word põe no clipboard, além do texto, um desenho da seleção
           inteira. Com texto de verdade junto, esse desenho não é figura. */
        if (texto.trim() && arquivos.length && html && !imagensDoHtml(html).total) imagens = [];
        return { texto: texto, imagens: imagens, perdidas: perdidas };
    }

    const api = { htmlParaMarcacao: htmlParaMarcacao, equacaoDoComentario: equacaoDoComentario, ler: ler };
    global.MontarColar = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
