/* Prova com versões: o mesmo conjunto em 2 a 4 ordens diferentes, para o
   teste semanal com folhas impressas. Aqui o professor gera as ordens, vê o
   gabarito de cada versão e imprime as folhas dos alunos (com "Versão A/B/
   C/D" no topo) e o gabarito do professor. Na aula, a questão zero diz ao app
   a versão de cada aluno (aula.js) e cada um é corrigido pela sua folha. */
(function () {
    'use strict';
    const { esc } = PS;
    const N = Dados.NOMES_VERSAO;
    let quantasEscolhidas = 4;

    const ESCOLA = 'EEMTI Prof. Maria Luiza Saboia Ribeiro';

    PS.telas.versoes = function (id) {
        const c = PS.conjunto(id);
        if (!c || c.removido) { PS.ir('biblioteca'); return; }
        const conteudo = PS.$('#conteudo');
        conteudo.dataset.conjunto = c.id;
        const v = c.versoes;
        const valida = Dados.versoesValidas(c);
        if (v && v.quantas) quantasEscolhidas = v.quantas;
        const poucas = c.questoes.length < 2;
        const conf = valida ? Dados.conferirVersoes(c) : null;
        const nomes = valida ? N.slice(0, v.quantas) : [];
        const gabaritos = nomes.map((n) => Dados.gabaritoDaVersao(c, n));
        conteudo.innerHTML = `
            <a class="voltar" href="#conjunto/${c.id}">&larr; ${esc(c.titulo)}</a>
            <div class="cabeca"><div><span class="selo">${PS.icone('camadas')} Teste semanal</span><h1>Prova com versões</h1>
                <p class="sub">As mesmas ${PS.plural(c.questoes.length, 'questão', 'questões')} em ordens diferentes, uma folha por versão. Na aula, a <strong>questão zero</strong> pergunta a versão de cada aluno e o app corrige cada um pelo gabarito da sua folha.</p></div></div>
            ${poucas ? '<p class="vazio">Um conjunto precisa de pelo menos 2 questões para ter versões.</p>' : `
            <section class="cartao-painel versoes-gerar">
                <h2>Quantas versões?</h2>
                <div class="alternar-tipo" role="group" aria-label="Quantas versões">${[2, 3, 4].map((n) => `<button type="button" class="${quantasEscolhidas === n ? 'ativo' : ''}" data-acao="versoes-quantas" data-n="${n}">${n} versões</button>`).join('')}</div>
                <p class="sub">A versão A segue a ordem do conjunto. As outras embaralham as questões para que, na mesma posição, ninguém tenha a mesma questão nem, sempre que der, a mesma letra certa.</p>
                ${v && v.ordens && !valida ? `<p class="aviso-inline">${PS.icone('aviso')} As questões do conjunto mudaram depois que as ordens foram feitas. Gere de novo antes de imprimir.</p>` : ''}
                <div class="botoes"><button class="btn btn-principal" data-acao="versoes-gerar">${PS.icone('camadas')} ${v && v.ordens ? 'Gerar as ordens de novo' : 'Gerar as ordens'}</button></div>
            </section>
            ${valida ? `
            <section class="cartao-painel">
                <label class="interruptor"><input type="checkbox" id="versoes-ativo" ${v.ativo !== false ? 'checked' : ''}> Usar as versões quando eu apresentar este conjunto (com questão zero)</label>
                <p class="sub">${conf.mesmaQuestao ? `${PS.icone('aviso')} ${conf.mesmaQuestao} posições repetem a mesma questão entre versões.` : `${PS.icone('certo')} Nenhuma posição repete questão entre versões.`}
                    ${conf.mesmaLetra ? `${PS.plural(conf.mesmaLetra, 'posição repete', 'posições repetem')} a letra certa em duas versões.` : 'Nenhuma posição repete a letra certa.'}</p>
                <div class="botoes">
                    <button class="btn btn-principal" data-acao="versoes-folhas">${PS.icone('impressora')} Imprimir folhas dos alunos</button>
                    <button class="btn" data-acao="versoes-gabarito">${PS.icone('impressora')} Imprimir gabarito do professor</button>
                </div>
            </section>
            <section class="cartao-painel rolagem">
                <h2>Gabarito de cada versão</h2>
                <table class="tabela-versoes">
                    <thead><tr><th>Posição</th>${nomes.map((n) => `<th>Versão ${n}</th>`).join('')}</tr></thead>
                    <tbody>${c.questoes.map((x, i) => `<tr><th>${i + 1}</th>${gabaritos.map((g) => {
                        const it = g[i];
                        return `<td><span class="letra-mini ${it.corretas.length ? 'letra-' + it.corretas[0] : 'sem'}">${it.corretas.join('') || '—'}</span> <small>Q${it.numero}${it.descritor ? ' · ' + esc(Descritores.rotulo(it.descritor)) : ''}</small></td>`;
                    }).join('')}</tr>`).join('')}</tbody>
                </table>
                <p class="sub">Q é o número da questão no conjunto. Cada aluno responde pela posição na sua folha.</p>
            </section>` : ''}`}`;
    };

    function htmlQuestao(q, posicao) {
        const m = q.midia;
        const midia = m && m.src && (m.tipo === 'imagem' || m.tipo === 'gif') && Midia.urlSegura(m.src)
            ? `<img class="f-midia" src="${esc(m.src)}" alt="">` : m ? `<p class="f-obs">(${m.tipo === 'video' ? 'vídeo' : m.tipo === 'audio' ? 'áudio' : 'imagem'} no telão)</p>` : '';
        return `<div class="f-questao"><p class="f-enunciado"><b>${posicao}.</b> ${PS.html(q.enunciado || '')}</p>${midia}
            <ol class="f-opcoes">${q.opcoes.map((o, k) => `<li><b>${Dados.LETRAS[k]})</b> ${o.imagem && Midia.urlSegura(o.imagem) ? `<img src="${esc(o.imagem)}" alt="">` : ''}${PS.html(o.texto || '')}</li>`).join('')}</ol></div>`;
    }

    const ESTILO_FOLHA = `
        @page { size: A4; margin: 14mm 14mm 16mm; }
        * { box-sizing: border-box; }
        body { font-family: Outfit, Arial, sans-serif; color: #16261D; margin: 0; font-size: 12pt; line-height: 1.4; }
        .folha { page-break-after: always; }
        .folha:last-child { page-break-after: auto; }
        .f-topo { display: flex; align-items: center; gap: 12px; border-bottom: 2px solid #2b6f3f; padding-bottom: 8px; margin-bottom: 10px; }
        .f-topo img { width: 46px; height: 46px; object-fit: contain; }
        .f-topo div { flex: 1; }
        .f-topo strong { display: block; font-size: 13pt; }
        .f-topo small { color: #444; }
        .f-versao { border: 3px solid #16261D; border-radius: 12px; padding: 4px 14px; text-align: center; font-weight: 800; }
        .f-versao span { display: block; font-size: 8pt; letter-spacing: 2px; }
        .f-versao b { font-size: 30pt; line-height: 1; }
        .f-dados { display: flex; gap: 16px; margin: 6px 0 10px; }
        .f-dados div { flex: 1; border-bottom: 1px solid #888; padding-top: 14px; font-size: 10pt; color: #444; }
        .f-instrucao { font-size: 10pt; border: 1px solid #bbb; border-radius: 8px; padding: 6px 10px; margin-bottom: 12px; }
        .f-questao { break-inside: avoid; margin-bottom: 12px; }
        .f-enunciado { margin: 0 0 4px; }
        .f-midia { max-width: 70%; max-height: 70mm; display: block; margin: 4px 0; }
        .f-obs { font-size: 9pt; color: #555; margin: 2px 0; }
        .f-opcoes { list-style: none; margin: 0; padding-left: 14px; }
        .f-opcoes li { margin: 2px 0; }
        .f-opcoes img { max-height: 30mm; vertical-align: middle; margin-right: 6px; }
        table { border-collapse: collapse; width: 100%; font-size: 11pt; }
        th, td { border: 1px solid #888; padding: 5px 8px; text-align: center; }
        thead th { background: #eee; }
        h1 { font-size: 16pt; margin: 0 0 6px; }
        .rodape { font-size: 9pt; color: #555; margin-top: 8px; }`;

    function abrirImpressao(titulo, corpo) {
        const w = window.open('', '_blank');
        if (!w) { PS.avisar('Permita janelas deste site para imprimir.'); return; }
        w.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>${esc(titulo)}</title>
            <link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Outfit:wght@400;600;800&display=swap" rel="stylesheet">
            <style>${ESTILO_FOLHA}</style></head><body>${corpo}<script>onload=()=>setTimeout(print,500)<\/script></body></html>`);
        w.document.close();
    }

    function topo(c, nome) {
        return `<div class="f-topo"><img src="${new URL('../escola.png', location.href).href}" alt=""><div><strong>${esc(c.titulo)}</strong><small>${ESCOLA}</small></div>
            ${nome ? `<div class="f-versao"><span>VERSÃO</span><b>${nome}</b></div>` : ''}</div>`;
    }

    function folhas(c) {
        const nomes = N.slice(0, c.versoes.quantas);
        return nomes.map((nome) => {
            const ordem = c.versoes.ordens[nome].map((id) => c.questoes.find((x) => x.id === id));
            return `<section class="folha">${topo(c, nome)}
                <div class="f-dados"><div>Nome:</div><div style="flex:.4">Turma:</div><div style="flex:.4">Data:</div></div>
                <p class="f-instrucao"><b>Questão zero:</b> quando o professor pedir, levante o cartão com a letra <b>${nome}</b> em cima. Depois responda cada questão levantando o cartão com a letra escolhida. Não escreva nesta folha: ela será usada de novo.</p>
                ${ordem.map((q, i) => htmlQuestao(q, i + 1)).join('')}</section>`;
        }).join('');
    }

    function gabarito(c) {
        const nomes = N.slice(0, c.versoes.quantas);
        const g = nomes.map((n) => Dados.gabaritoDaVersao(c, n));
        return `<section class="folha">${topo(c, '')}<h1>Gabarito do professor</h1>
            <table><thead><tr><th>Posição</th>${nomes.map((n) => `<th>Versão ${n}</th>`).join('')}</tr></thead>
            <tbody>${c.questoes.map((x, i) => `<tr><th>${i + 1}</th>${g.map((gv) => `<td><b>${gv[i].corretas.join(', ') || '—'}</b> <small>(Q${gv[i].numero})</small></td>`).join('')}</tr>`).join('')}</tbody></table>
            <h1 style="margin-top:14px">Questões e descritores</h1>
            <table><thead><tr><th>Q</th><th>Certa</th><th>Descritor</th><th style="text-align:left">Enunciado</th></tr></thead>
            <tbody>${c.questoes.map((x, i) => {
                const d = x.descritor && Descritores.buscar(x.descritor);
                return `<tr><th>${i + 1}</th><td>${Dados.corretasDe(x).join(', ') || 'enquete'}</td><td>${d ? esc(Descritores.rotulo(x.descritor)) : '—'}</td><td style="text-align:left">${esc(PS.simples(x.enunciado)).slice(0, 140)}</td></tr>`;
            }).join('')}</tbody></table>
            <p class="rodape">Q é o número da questão no conjunto. O app corrige sozinho pela versão que cada aluno mostrou na questão zero.</p></section>`;
    }

    const conjuntoDaTela = () => PS.conjunto(PS.$('#conteudo').dataset.conjunto);

    document.addEventListener('change', (e) => {
        if (e.target.id !== 'versoes-ativo' || PS.rota().nome !== 'versoes') return;
        const c = conjuntoDaTela();
        c.versoes.ativo = e.target.checked;
        PS.tocar(c);
        PS.avisar(c.versoes.ativo ? 'Ao apresentar, o app começa pela questão zero.' : 'Versões desligadas: o conjunto volta a ser apresentado normalmente.');
    });

    Object.assign(PS.acoes, {
        'versoes-quantas': (e, b) => { quantasEscolhidas = +b.dataset.n; PS.$$('[data-acao="versoes-quantas"]').forEach((x) => x.classList.toggle('ativo', x === b)); },
        'versoes-gerar': () => {
            const c = conjuntoDaTela();
            const fazer = () => {
                c.versoes = Dados.gerarVersoes(c, quantasEscolhidas);
                PS.tocar(c);
                PS.telas.versoes(c.id);
                PS.avisar(`Ordens das ${c.versoes.quantas} versões prontas.`);
            };
            if (c.versoes && c.versoes.ordens && Dados.versoesValidas(c)) {
                PS.confirmar('Gerar ordens novas?', fazer, 'As folhas que você já imprimiu deixam de valer para este conjunto.');
            } else fazer();
        },
        'versoes-folhas': () => { const c = conjuntoDaTela(); abrirImpressao(c.titulo + ' — folhas', folhas(c)); },
        'versoes-gabarito': () => { const c = conjuntoDaTela(); abrirImpressao(c.titulo + ' — gabarito', gabarito(c)); }
    });
})();
