/* Malu na Ponta do Lápis · leitura dos dados.

   Mesmo Supabase do Montador e do Malu Gabaritos. Provas, questões e leituras
   só são lidas. A única escrita é a confirmação do descritor e da habilidade
   de cada questão (ponta_classificacoes); o banco guarda o valor anterior no
   histórico. As regras do banco (RLS) decidem o que cada pessoa vê e muda. */
(function (global) {
    'use strict';

    var CONFIG = global.MONTADOR_NUVEM || {};
    var NOMES = { LIN: 'Linguagens', NAT: 'Ciências da Natureza', HUM: 'Ciências Humanas', MAT: 'Matemática', RED: 'Redação' };
    var cliente = null;

    function obter() {
        if (cliente) return cliente;
        if (global.supabase && CONFIG.url && CONFIG.chave) {
            cliente = global.supabase.createClient(CONFIG.url, CONFIG.chave, {
                auth: { persistSession: true, autoRefreshToken: true, storageKey: 'malu-ponta-sessao' }
            });
        }
        return cliente;
    }

    async function sessao() {
        var c = obter();
        if (!c) return null;
        var r = await c.auth.getSession();
        return r.data && r.data.session;
    }

    async function entrar(email, senha) {
        var r = await obter().auth.signInWithPassword({ email: String(email || '').trim(), password: senha });
        if (r.error) throw new Error('E-mail ou senha não conferem.');
    }

    async function sair() {
        if (obter()) await obter().auth.signOut();
    }

    async function perfil() {
        var c = obter();
        var s = await sessao();
        if (!c || !s) return null;
        var r = await c.from('montador_perfis').select('id,nome,papel,area,ativo').eq('id', s.user.id).maybeSingle();
        if (r.error || !r.data || !r.data.ativo) return null;
        return Object.assign({}, r.data, { primeiro: String(r.data.nome || '').trim().split(/\s+/)[0] });
    }

    function provaDaLinha(linha) {
        return {
            id: linha.id,
            titulo: linha.titulo || '',
            componente: linha.componente,
            componenteNome: NOMES[linha.componente] || linha.componente || '',
            serie: linha.serie,
            bimestre: String(linha.bimestre || '').replace(/\D/g, ''),
            ano: linha.ano
        };
    }

    /* Provas fechadas, com a contagem de cartões lidos por turma (pode ser zero). */
    async function provas() {
        var c = obter();
        var r = await c.from('montador_provas').select('id,titulo,componente,serie,bimestre,ano,situacao').eq('situacao', 'travada');
        if (r.error) throw new Error('Não consegui ler as provas.');
        var lista = (r.data || []).map(provaDaLinha);
        if (!lista.length) return [];
        var l = await c.from('corretor_leituras').select('prova_id,turma').in('prova_id', lista.map(function (p) { return p.id; }));
        if (l.error) throw new Error('Não consegui ler as correções.');
        var conta = {};
        (l.data || []).forEach(function (row) {
            var p = conta[row.prova_id] || (conta[row.prova_id] = { lidos: 0, turmas: {} });
            p.lidos++;
            var t = global.MaluPonta.chaveTurma(row.turma);
            p.turmas[t] = (p.turmas[t] || 0) + 1;
        });
        return lista.map(function (p) {
            var cc = conta[p.id] || { lidos: 0, turmas: {} };
            return Object.assign(p, { lidos: cc.lidos, turmas: cc.turmas });
        });
    }

    /* Matriz de referência (SPAECE e BNCC): lida uma vez por sessão. */
    var matriz = null;
    async function lerMatriz() {
        if (matriz) return matriz;
        var r = await obter().from('ponta_matriz').select('id,matriz,codigo,codigo_novo,topico,texto,fonte');
        if (r.error) return {};
        matriz = {};
        (r.data || []).forEach(function (m) { matriz[m.id] = m; });
        return matriz;
    }

    /* Tudo de uma prova: seções, questões e leituras. */
    async function prova(id) {
        var c = obter();
        var p = await c.from('montador_provas').select('id,titulo,componente,serie,bimestre,ano,situacao').eq('id', id).maybeSingle();
        if (p.error || !p.data) throw new Error('Prova não encontrada, ou você não tem acesso a ela.');
        var s = await c.from('montador_secoes').select('id,ordem,titulo').eq('prova_id', id);
        var q = await c.from('montador_questoes').select('id,secao_id,ordem,dados').eq('prova_id', id);
        var l = await c.from('corretor_leituras').select('id,turma,lista,nome_lista,respostas').eq('prova_id', id);
        if (s.error || q.error || l.error) throw new Error('Não consegui ler esta prova.');
        var k = await c.from('ponta_classificacoes').select('questao_id,numero,descritor,bncc,justificativa,situacao,sugestao,atualizada_em').eq('prova_id', id);
        var classificacoes = {};
        (k.data || []).forEach(function (row) { classificacoes[row.questao_id] = row; });
        return {
            matriz: await lerMatriz(),
            classificacoes: classificacoes,
            prova: provaDaLinha(p.data),
            secoes: s.data || [],
            questoes: q.data || [],
            leituras: (l.data || []).map(function (row) {
                return { id: row.id, turma: row.turma, lista: row.lista, nome: row.nome_lista || '', respostas: row.respostas || {} };
            })
        };
    }

    /* Confirma ou troca o descritor e a habilidade de uma questão. */
    async function salvarClassificacao(questaoId, valores) {
        var r = await obter().from('ponta_classificacoes').update({
            descritor: valores.descritor || null,
            bncc: valores.bncc || null,
            situacao: valores.situacao
        }).eq('questao_id', questaoId).select('questao_id,numero,descritor,bncc,justificativa,situacao,sugestao,atualizada_em');
        if (r.error || !r.data || !r.data.length) throw new Error('Não consegui salvar. Confira se você tem acesso a esta prova.');
        return r.data[0];
    }

    /* Imagem da questão: baixada com a sessão de quem está vendo. */
    var cache = {};
    function imagem(caminho) {
        if (!caminho) return Promise.resolve('');
        if (!cache[caminho]) {
            cache[caminho] = obter().storage.from(CONFIG.bucketImagens || 'montador-imagens').download(caminho).then(function (r) {
                if (r.error || !r.data) return '';
                return URL.createObjectURL(r.data);
            }).catch(function () { return ''; });
        }
        return cache[caminho];
    }

    global.PontaDados = {
        disponivel: function () { return !!obter(); },
        sessao: sessao,
        entrar: entrar,
        sair: sair,
        perfil: perfil,
        provas: provas,
        prova: prova,
        salvarClassificacao: salvarClassificacao,
        imagem: imagem
    };
})(typeof globalThis !== 'undefined' ? globalThis : this);
