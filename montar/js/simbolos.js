/* Símbolos da Matemática (e da Física, da Química...) nas questões.

   Três caminhos para o símbolo chegar ao texto, sem o professor precisar de
   editor de equações:
   - a paleta Σ, na barra de formatação de cada questão;
   - atalhos digitados no estilo do LaTeX: \pi, \sqrt, \leq, \infty... viram o
     símbolo assim que se digita o espaço (ou a pontuação) depois deles;
   - colar do Word: a fonte Symbol antiga (que guarda "p" e mostra π) e os
     caracteres F0xx que o Word usa para ela viram o símbolo de verdade.
   O texto continua sendo texto puro: o símbolo é um caractere Unicode, sai na
   fonte da prova, conta na paginação e vai para o servidor como qualquer letra. */
(function (global) {
    'use strict';

    /* [símbolo, nome, atalho] */
    const GRUPOS = [
        { nome: 'Letras gregas', itens: [
            ['α', 'alfa', 'alpha'], ['β', 'beta', 'beta'], ['γ', 'gama', 'gamma'], ['δ', 'delta', 'delta'],
            ['ε', 'épsilon', 'epsilon'], ['θ', 'teta', 'theta'], ['λ', 'lambda', 'lambda'], ['μ', 'mi', 'mu'],
            ['π', 'pi', 'pi'], ['ρ', 'rô', 'rho'], ['σ', 'sigma', 'sigma'], ['τ', 'tau', 'tau'],
            ['φ', 'fi', 'phi'], ['ω', 'ômega', 'omega'], ['Δ', 'delta maiúsculo', 'Delta'], ['Σ', 'sigma maiúsculo', 'Sigma'],
            ['Π', 'pi maiúsculo', 'Pi'], ['Ω', 'ômega maiúsculo', 'Omega'], ['Φ', 'fi maiúsculo', 'Phi'], ['Θ', 'teta maiúsculo', 'Theta']
        ] },
        { nome: 'Operações', itens: [
            ['×', 'vezes', 'times'], ['÷', 'dividido', 'div'], ['·', 'ponto (multiplicação)', 'cdot'], ['−', 'menos', 'minus'],
            ['±', 'mais ou menos', 'pm'], ['∓', 'menos ou mais', 'mp'], ['√', 'raiz quadrada', 'sqrt'], ['∛', 'raiz cúbica', 'cbrt'],
            ['∜', 'raiz quarta', 'qdrt'], ['!', 'fatorial', 'fat'], ['%', 'por cento', ''], ['‰', 'por mil', 'permil'],
            ['∞', 'infinito', 'infty'], ['°', 'grau', 'grau'], ['′', 'linha (minuto)', 'prime'], ['″', 'duas linhas (segundo)', 'dprime'],
            ['|', 'módulo', 'mod'], ['⌊', 'piso (abre)', 'lfloor'], ['⌋', 'piso (fecha)', 'rfloor'], ['…', 'reticências', 'dots']
        ] },
        { nome: 'Potências, índices e frações', itens: [
            ['²', 'ao quadrado', 'quad'], ['³', 'ao cubo', 'cubo'], ['¹', 'expoente 1', ''], ['⁰', 'expoente 0', ''],
            ['⁴', 'expoente 4', ''], ['ⁿ', 'expoente n', ''], ['⁻', 'expoente menos', ''], ['⁺', 'expoente mais', ''],
            ['₀', 'índice 0', ''], ['₁', 'índice 1', ''], ['₂', 'índice 2', ''], ['₃', 'índice 3', ''],
            ['ₙ', 'índice n', ''], ['½', 'um meio', 'meio'], ['⅓', 'um terço', 'terco'], ['¼', 'um quarto', 'quarto'],
            ['¾', 'três quartos', ''], ['⅔', 'dois terços', ''], ['⁄', 'barra de fração', 'frac'], ['∕', 'divisão (barra)', '']
        ] },
        { nome: 'Relações', itens: [
            ['=', 'igual', ''], ['≠', 'diferente', 'neq'], ['≈', 'aproximadamente', 'approx'], ['≅', 'congruente', 'cong'],
            ['≡', 'idêntico (côngruo)', 'equiv'], ['<', 'menor', ''], ['>', 'maior', ''], ['≤', 'menor ou igual', 'leq'],
            ['≥', 'maior ou igual', 'geq'], ['≪', 'muito menor', 'll'], ['≫', 'muito maior', 'gg'], ['∝', 'proporcional', 'propto'],
            ['∼', 'semelhante', 'sim'], ['≜', 'definido como', 'def'], ['∣', 'divide', 'divide'], ['∤', 'não divide', 'ndivide']
        ] },
        { nome: 'Conjuntos e lógica', itens: [
            ['∈', 'pertence', 'in'], ['∉', 'não pertence', 'notin'], ['⊂', 'está contido', 'subset'], ['⊄', 'não está contido', 'nsubset'],
            ['⊃', 'contém', 'supset'], ['⊆', 'contido ou igual', 'subseteq'], ['⊇', 'contém ou igual', 'supseteq'], ['∪', 'união', 'cup'],
            ['∩', 'interseção', 'cap'], ['∅', 'conjunto vazio', 'vazio'], ['ℕ', 'naturais', 'N'], ['ℤ', 'inteiros', 'Z'],
            ['ℚ', 'racionais', 'Q'], ['ℝ', 'reais', 'R'], ['ℂ', 'complexos', 'C'], ['∀', 'para todo', 'forall'],
            ['∃', 'existe', 'exists'], ['∄', 'não existe', 'nexists'], ['¬', 'não (negação)', 'neg'], ['∧', 'e (conjunção)', 'wedge'],
            ['∨', 'ou (disjunção)', 'vee'], ['⇒', 'implica', 'implies'], ['⇔', 'se e somente se', 'iff'], ['∴', 'portanto', 'therefore']
        ] },
        { nome: 'Geometria, cálculo e setas', itens: [
            ['∠', 'ângulo', 'angle'], ['⊥', 'perpendicular', 'perp'], ['∥', 'paralelo', 'parallel'], ['△', 'triângulo', 'triangle'],
            ['□', 'quadrado', 'square'], ['○', 'circunferência', 'circ'], ['⌒', 'arco', 'arc'], ['∫', 'integral', 'int'],
            ['∑', 'somatório', 'sum'], ['∏', 'produtório', 'prod'], ['∂', 'derivada parcial', 'partial'], ['∇', 'nabla', 'nabla'],
            ['→', 'seta (tende a)', 'to'], ['←', 'seta à esquerda', 'gets'], ['↔', 'seta dupla', 'leftrightarrow'], ['⇌', 'equilíbrio (Química)', 'rightleftharpoons'],
            ['↑', 'seta para cima', 'uparrow'], ['↓', 'seta para baixo', 'downarrow'], ['⃗', 'vetor (sobre a letra anterior)', 'vec'], ['̅', 'barra (sobre a letra anterior)', 'bar']
        ] }
    ];

    /* Atalhos: os da paleta e alguns nomes a mais, em inglês (LaTeX) e em português. */
    const ATALHOS = {};
    GRUPOS.forEach(function (g) {
        g.itens.forEach(function (it) { if (it[2]) ATALHOS[it[2]] = it[0]; });
    });
    Object.assign(ATALHOS, {
        alfa: 'α', gama: 'γ', teta: 'θ', varepsilon: 'ε', varphi: 'φ', ne: '≠', le: '≤', ge: '≥',
        infinito: '∞', raiz: '√', vezes: '×', mais_menos: '±', pertence: '∈', uniao: '∪', intersecao: '∩',
        emptyset: '∅', varnothing: '∅', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftrightarrow: '⇔',
        degree: '°', ldots: '…', cdots: '⋯', approx: '≈', neq: '≠', nexiste: '∄', existe: '∃', paratodo: '∀',
        somatorio: '∑', integral: '∫', angulo: '∠', paralelo: '∥', perpendicular: '⊥', fatorial: '!'
    });

    /* "\pi " → "π ". O nome precisa ser um atalho conhecido; "\*" (asterisco
       de verdade) e qualquer outro texto com barra ficam como estão. */
    function converterAtalhos(texto) {
        return String(texto || '').replace(/\\([A-Za-z_]+)(?![A-Za-z_])/g, function (inteiro, nome) {
            return Object.prototype.hasOwnProperty.call(ATALHOS, nome) ? ATALHOS[nome] : inteiro;
        });
    }

    /* Enquanto se digita: só os atalhos já terminados (seguidos de algo que
       não é letra), para "\\in" não virar ∈ no meio de "\\int". */
    function converterCompletos(texto) {
        return String(texto || '').replace(/\\([A-Za-z_]+)(?=[^A-Za-z_])/g, function (inteiro, nome) {
            return Object.prototype.hasOwnProperty.call(ATALHOS, nome) ? ATALHOS[nome] : inteiro;
        });
    }

    /* A fonte Symbol (Adobe), código do caractere → Unicode. */
    const SYMBOL = {
        0x22: '∀', 0x24: '∃', 0x27: '∋', 0x2A: '∗', 0x2D: '−', 0x40: '≅', 0x5C: '∴', 0x5E: '⊥', 0x60: '‾', 0x7E: '∼',
        0x41: 'Α', 0x42: 'Β', 0x43: 'Χ', 0x44: 'Δ', 0x45: 'Ε', 0x46: 'Φ', 0x47: 'Γ', 0x48: 'Η', 0x49: 'Ι', 0x4A: 'ϑ',
        0x4B: 'Κ', 0x4C: 'Λ', 0x4D: 'Μ', 0x4E: 'Ν', 0x4F: 'Ο', 0x50: 'Π', 0x51: 'Θ', 0x52: 'Ρ', 0x53: 'Σ', 0x54: 'Τ',
        0x55: 'Υ', 0x56: 'ς', 0x57: 'Ω', 0x58: 'Ξ', 0x59: 'Ψ', 0x5A: 'Ζ',
        0x61: 'α', 0x62: 'β', 0x63: 'χ', 0x64: 'δ', 0x65: 'ε', 0x66: 'φ', 0x67: 'γ', 0x68: 'η', 0x69: 'ι', 0x6A: 'ϕ',
        0x6B: 'κ', 0x6C: 'λ', 0x6D: 'μ', 0x6E: 'ν', 0x6F: 'ο', 0x70: 'π', 0x71: 'θ', 0x72: 'ρ', 0x73: 'σ', 0x74: 'τ',
        0x75: 'υ', 0x76: 'ϖ', 0x77: 'ω', 0x78: 'ξ', 0x79: 'ψ', 0x7A: 'ζ',
        0xA1: 'ϒ', 0xA2: '′', 0xA3: '≤', 0xA4: '⁄', 0xA5: '∞', 0xA6: 'ƒ', 0xAB: '↔', 0xAC: '←', 0xAD: '↑', 0xAE: '→',
        0xAF: '↓', 0xB0: '°', 0xB1: '±', 0xB2: '″', 0xB3: '≥', 0xB4: '×', 0xB5: '∝', 0xB6: '∂', 0xB7: '•', 0xB8: '÷',
        0xB9: '≠', 0xBA: '≡', 0xBB: '≈', 0xBC: '…', 0xC0: 'ℵ', 0xC1: 'ℑ', 0xC2: 'ℜ', 0xC3: '℘', 0xC4: '⊗', 0xC5: '⊕',
        0xC6: '∅', 0xC7: '∩', 0xC8: '∪', 0xC9: '⊃', 0xCA: '⊇', 0xCB: '⊄', 0xCC: '⊂', 0xCD: '⊆', 0xCE: '∈', 0xCF: '∉',
        0xD0: '∠', 0xD1: '∇', 0xD5: '∏', 0xD6: '√', 0xD7: '⋅', 0xD8: '¬', 0xD9: '∧', 0xDA: '∨', 0xDB: '⇔', 0xDC: '⇐',
        0xDD: '⇑', 0xDE: '⇒', 0xDF: '⇓', 0xE0: '◊', 0xE1: '⟨', 0xE5: '∑', 0xF1: '⟩', 0xF2: '∫'
    };

    /* Um texto que estava na fonte Symbol: cada letra vira o que ela mostrava. */
    function deFonteSymbol(texto) {
        return Array.from(String(texto || '')).map(function (ch) {
            let c = ch.charCodeAt(0);
            if (c >= 0xF020 && c <= 0xF0FF) c -= 0xF000;
            return SYMBOL[c] || ch;
        }).join('');
    }

    /* Os caracteres F020–F0FF (área privada) só aparecem quando o Word cola
       a fonte Symbol sem dizer a fonte: valem sempre como Symbol. */
    function semAreaPrivada(texto) {
        return String(texto || '').replace(/[-]/g, function (ch) {
            return SYMBOL[ch.charCodeAt(0) - 0xF000] || ch;
        });
    }

    const api = {
        GRUPOS: GRUPOS,
        ATALHOS: ATALHOS,
        converterAtalhos: converterAtalhos,
        converterCompletos: converterCompletos,
        deFonteSymbol: deFonteSymbol,
        semAreaPrivada: semAreaPrivada
    };

    global.MontarSimbolos = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
