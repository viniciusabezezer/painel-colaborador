# Montador de Provas da Malu

Ferramenta para o **professor montar a prova pronta para imprimir**. Ele escolhe
um modelo, escreve ou cola as questões (texto e imagens) e imprime — ou salva em
PDF — a prova já no formato da escola. A paginação, as colunas, o quadro de
instruções e o gabarito ficam por conta do app, que procura sempre **a prova
mais curta que continua fácil de ler**, porque papel e tinta são contados.

As **provas pessoais** rodam inteiras no navegador, **também sem internet**, e
não saem dele: se salvam sozinhas e os **últimos arquivos gerados** ficam
guardados no aparelho. As **provas da área**, montadas por vários professores,
ficam no servidor da escola (Supabase) — veja abaixo.

## Provas da área — montadas a várias mãos

Além das provas pessoais (que ficam só no navegador), o Montador tem as
**provas da área**: uma mesma prova — por exemplo, a Avaliação Bimestral de
Ciências da Natureza da 2ª série — montada por todos os professores da área,
cada um com o seu login.

**Papéis** (definidos pela gestão, na tela *Professores*):

| Papel | O que faz |
| --- | --- |
| **Gestão** | Cadastra, edita, desativa e exclui contas; vê e coordena todas as provas. |
| **PCA** | Cria as provas da sua área e distribui as seções; mexe no formato, nas instruções e no gabarito; escreve as suas questões; **edita qualquer questão** da área; **comenta, devolve e aprova** cada seção; **trava** a prova para impressão. |
| **Professor** | Escreve as questões das seções atribuídas a ele; vê a prova inteira (as seções dos colegas ficam só para leitura); comenta; marca a sua seção como **pronta para revisão**. |

**Código de verificação: só a Gestão (a coordenação).** Só ela liga a opção,
cadastra as turmas e gera os códigos. O PCA e o professor não
veem onde ligar. Se a Gestão já gerou os códigos de uma prova, o PCA vê apenas
os botões de imprimir as cópias e a folha de códigos. Isso vale no banco, não
só na tela (`supabase/007_codigo_so_gestao.sql`): mesmo por fora do Montador, o
PCA não liga, não desliga e não apaga o código, e continua salvando formato e
instruções como sempre.

**O código vale ponto de bônus.** Quem preenche o código certo ganha **+1 ponto**
na nota (teto 10). Quem deixa em branco ou erra **não perde nada**: a nota fica só
com as questões. Não há ponto a recuperar nem prazo para isso.

**Como o código aparece na prova.** Ligar a opção não escreve nada na prova: a
instrução (dentro do enunciado da primeira questão) e as pistas (nas questões
seguintes) entram na **cópia de cada aluno**, depois de cadastrar turma, sala e
quantidade e clicar em **Gerar os códigos**. Antes disso a prévia mostra uma
**cópia de exemplo** (instrução e pistas, sem aluno), só para ver como fica; ela
não é guardada e o botão de imprimir avisa que não é de aluno nenhum. A prova
precisa de pelo menos 7 questões. Para imprimir as provas dos alunos, use
**Imprimir todas as cópias**.

**O caminho de uma prova da área**

1. O PCA clica em **+ Nova prova da área**: escolhe o modelo, a série, o
   bimestre e o prazo. As seções nascem das disciplinas da área, com o
   professor de cada disciplina já sugerido como responsável.
2. Cada professor entra, abre a prova e escreve (ou cola, ou traz do banco) as
   questões da sua seção. Tudo vai sozinho para o servidor; o selo ☁ na barra
   diz se está salvo. Terminando, **✔ Marcar como pronta**, com um recado.
3. O PCA acompanha no painel da prova (seção, responsável, questões, situação,
   prazo) e na prévia, que mostra a prova inteira em tempo real. Ele pode
   corrigir uma questão diretamente, **Devolver com comentário** (a seção volta
   ao professor, com o recado em destaque) ou **Aprovar**.
4. Com tudo aprovado, **🔒 Travar para impressão**: ninguém altera mais até o
   PCA destravar. A impressão, o gabarito do professor e a folha de respostas
   saem como nas provas pessoais.

**Apagamentos são registrados e a prova vai para a lixeira.** Apagar uma prova da
área não a destrói: ela some das listas e fica 30 dias na lixeira, e a Gestão a
traz de volta (`select * from montador_lixeira();` e
`select montador_restaurar_prova('<id>');` no SQL Editor). Todo apagamento de
prova, seção, questão ou comentário grava, em `montador_auditoria` (que ninguém
altera nem apaga), quem fez, quando, de qual IP e aparelho, e uma cópia do que
foi apagado; questões apagadas se repõem com `montador_restaurar_questao`.

**Detalhes que importam**

- As mudanças dos colegas chegam **em tempo real**; quem está digitando não
  perde o cursor (a prova se atualiza quando a pessoa para de digitar).
- **Sem internet**, o professor continua montando: as alterações ficam
  guardadas no aparelho (o selo mostra "Sem conexão (n)") e vão sozinhas quando
  a conexão volta.
- Cada questão guarda **quem criou e quem alterou por último**; cada seção tem
  o seu **histórico de comentários** (pronta, devolvida, aprovada).
- As **imagens** das questões vão para um armazenamento privado, numa pasta da
  prova: só quem pode ver a prova vê as imagens.
- Quem decide o que cada um pode fazer é o **banco** (regras RLS), não a tela:
  mesmo forçando pelo navegador, um professor não grava na seção do colega.

**Primeiro acesso, convite e senhas.** Na primeira vez, em *Entrar*, aparece o
**Primeiro acesso da gestão**: quem o usa cria a primeira conta da gestão e,
com ela, cadastra os demais. Essa opção some assim que existe uma conta da
gestão. Para cada professor, a gestão pode definir uma senha provisória ou
deixar em branco e mandar um **convite por link** (*Copiar convite*, ou logo
depois de cadastrar): a pessoa abre o link, vê o próprio nome, cria a senha e
já entra. O link vale 7 dias, um uso só; gerar outro cancela o anterior. Conta
desativada não usa o convite. O token fica só como hash, na tabela
`montador_convites`, e quem grava a senha é a função `montador-convites` — sem
e-mail e sem mexer no Auth do projeto (ele é compartilhado com o Mapa de
Aulas). Esqueceu a senha? A gestão manda um convite novo, ou define uma senha
em *Professores → Editar*; cada um troca a própria em *Trocar senha*. Conta
desativada não entra, mas as questões dela continuam nas provas.

**Onde ficam os dados.** No projeto Supabase **MapaDeAulas** (o plano gratuito
só permite dois projetos ativos), em tabelas próprias com o prefixo
`montador_`, separadas de tudo o que é do MapaDeAulas. O esquema, as regras e
a função que cria as contas estão em `supabase/`:

| Arquivo | O que é |
| --- | --- |
| `supabase/001_montador.sql` | tabelas, regras de acesso (RLS), gatilhos, armazenamento das imagens, tempo real |
| `supabase/002_funcoes_privadas.sql` | as funções das regras fora da API |
| `supabase/003_ver_prova_pela_linha.sql` | ajuste da regra de leitura das provas |
| `supabase/004_montador_convites.sql` | convites por link (tabela com RLS fechada; não mexe no Auth) |
| `supabase/007_codigo_so_gestao.sql` | o código de verificação é só da Gestão: o PCA não liga nem altera, e só a Gestão grava os códigos gerados (se a 005 estiver aplicada) |
| `supabase/008_auditoria_e_lixeira.sql` | auditoria permanente (quem apagou, quando, IP, aparelho e cópia da linha) e lixeira de 30 dias para provas da área; só a Gestão lê a auditoria e restaura |
| `supabase/011_limpeza_fotos.sql` | apaga de hora em hora as fotos vencidas dos cartões do Gabaritos (publique antes a função `gabaritos-limpar-fotos`, sem verificação de JWT) |
| `supabase/012_gestao_revisa.sql` | a gestão também corrige e revisa cartões no Gabaritos, sem tirar o acesso do professor da área |
| `supabase/functions/montador-usuarios/` | a função que cria e altera contas (só a gestão a usa) |
| `supabase/functions/montador-convites/` | gera o link, confere o token e grava a senha (só a gestão gera) |
| `supabase/teste_permissoes.sql` | 36 verificações das regras (34 se a 005 não estiver aplicada), para rodar no SQL Editor (não grava nada) |

O endereço e a chave publicável do Supabase estão em `js/config.js` — a chave
publicável é feita para ir no navegador; os dados ficam protegidos pelas regras.

## Guias em vídeo

A tela inicial traz dois vídeos narrados sobre a prova bimestral (seção
*Prova bimestral: veja como se faz*): o **guia do PCA** (criar a prova da
área, distribuir as seções, fazer a sua parte, revisar, aprovar, travar e
salvar o PDF) e o **guia do professor** (entrar, abrir a prova, escrever ou
colar as questões, conferir e marcar como pronta). Os arquivos ficam em
`videos/` (`.mp4` e a capa `.jpg`). Eles só carregam quando alguém aperta o
play e não entram no guardado do service worker: sem internet, o app
funciona, mas os vídeos não tocam.

## Os modelos

O modelo decide o **formato**; o conteúdo é sempre do professor.

| Modelo | O que é |
| --- | --- |
| **Avaliação Bimestral Malu** 🔒 | O modelo **fixo**, no formato da prova bimestral da escola. Não se edita nem se apaga, e toda prova feita com ele segue a versão atual do app. |
| **Avaliação Parcial** | Modelo de exemplo, editável: cabeçalho completo com o brasão (escola, aluno, professor, turma, data, nota), instruções curtas e duas colunas, sem gabarito. |
| **Modelos próprios** | Criados em *Criar modelo*, como *variação* do bimestral ou com *Salvar este formato como modelo* a partir de uma prova. Ficam guardados neste navegador. |
| **Prova do zero** | Formato livre e nenhuma seção pronta. |

Em **toda** prova, inclusive na do modelo fixo, o professor escolhe no passo
*Aparência*:

- **fonte** — Times New Roman (padrão), Arial, Calibri, Cambria ou Georgia;
- **tamanho** — de 8 a 14 pt, **10 pt** por padrão;
- **espaçamento** — compacto, normal (padrão) ou amplo;
- **margens** — **0,5 cm** por padrão, a mais estreita que as impressoras
  costumam aceitar (a área que elas não alcançam fica em torno de 4 mm); 0,8,
  1 ou 1,5 cm se alguma impressora cortar a borda. A faixa da identificação e o
  quadro de instruções ficam sempre no retângulo do Identificador (1 cm de cada
  lado), qualquer que seja a margem;
- **gabarito** — a folha de respostas do aluno entra ou não, e como (veja
  abaixo);
- **linha entre as colunas** — ligada por padrão;
- **ícones das disciplinas** nos títulos das seções (ligados por padrão);
- **imagens em tons de cinza**, para gastar menos tinta (ligado por padrão).

O **quadro de instruções** também é do professor, em qualquer modelo (passo
*Instruções*): ligar ou desligar, escrever uma instrução por linha (com
negrito e itálico), acrescentar com um clique as mais comuns (duração,
calculadora, celular…) e voltar às instruções do modelo quando quiser. A
prova bimestral nasce com as cinco instruções da escola.

O resto do formato (cabeçalho, colunas, letras, numeração) é do modelo. No modelo fixo ele não muda; se uma prova precisar de outro formato,
**Fazer uma cópia com formato livre** a desliga do modelo fixo, sem mexer na
original.

## A Avaliação Bimestral e o Identificador de Provas

A prova bimestral sai do Montador para o [Identificador de Provas](../provas/),
que cola o cabeçalho com o **brasão da escola**, o nome do aluno, a turma e o
QR. Por isso a primeira página do modelo fixo traz, no alto, um **espaço em
branco de 2,5 cm** (19 × 2,5 cm, a 0,6 cm da borda de cima e 1 cm da esquerda)
— exatamente o retângulo em que o Identificador cola, por padrão, o cabeçalho
da identificação, que a gestão acrescenta depois. Na tela, a faixa mostra uma
**simulação desse cabeçalho, com o brasão**, para o professor ver como a prova
vai ficar; na impressão sai em branco. (No Identificador o brasão é padrão e
está embutido no app, para sair sempre, até sem internet.)

Logo abaixo vem o quadro de **Instruções** e as duas colunas. Com o gabarito
ligado, a primeira coluna abre com o **GABARITO (NÃO RASURE)**:

- o rótulo da série e da área (`2º Ano` / `C.N.`) nas duas primeiras linhas.
  **Não há "Núm. da lista" para marcar**: quem é o aluno vem do QR da folha
  (Identificador) e qual é a prova vem da chave dentro dele;
- as questões em blocos de cinco, com `A B C D E` em cima, enchendo a primeira
  coluna logo abaixo do rótulo, depois a segunda e a terceira (até
  `Gabarito.capacidade()` questões);
- as marcas quadradas de alinhamento em quatro fileiras verticais, de cinco em
  cinco linhas, sempre no mesmo lugar, qualquer que seja o número de questões.

### O gabarito: gerado ou imagem, na prova ou à parte

- **Como**: *gerado pelo app* (a grade acima, com o número de questões da
  prova) ou *imagem enviada por mim* — foto, print ou digitalização da folha de
  respostas que o professor já usa (escolher, colar com Ctrl+V ou arrastar).
- **Onde**: *na 1ª página da prova* (abrindo a primeira coluna) ou *em folha à
  parte, 4 por folha A4*. À parte, a prova fica sem o gabarito e:
  - **Imprimir gabaritos (4 por folha)** sai uma folha A4 com quatro
    gabaritos, cada um num quarto da folha, com marcas de corte curtas nas
    bordas do meio — o mesmo formato da aba *Gabaritos* do Identificador;
  - **Salvar 1 por página (para o Identificador)** sai um PDF de
    10,5 × 14,85 cm, que se sobe na aba *Gabaritos* do Identificador: ele cola
    em cada um o cabeçalho com o brasão, o nome e o mesmo QR da prova do aluno,
    e monta 4 por folha.
  O gabarito avulso gerado traz no alto as linhas *Nome / Nº / Turma / Data*
  para quem imprime direto; elas ficam exatamente sob o cabeçalho do
  Identificador (0,3 a 1,9 cm do alto), que as cobre.
- A conta de folhas da prévia soma as de gabarito (uma folha para cada quatro
  alunos).

O PDF sai com o nome `PROVA-2026-B3-2S-NAT.pdf` (ano, bimestre, série e área),
pronto para subir no Identificador.
Se a prova é da área (está na nuvem), o nome leva a chave da prova no fim:
`PROVA-2026-B3-2S-NAT-K8F3A2C1D.pdf`. O navegador grava o mesmo nome como título do
PDF e o Identificador lê a chave de lá, para pôr no QR de cada aluno e o Malu
Gabaritos achar a prova sozinho (veja `provas/README.md`). Pode renomear o
arquivo: a chave continua no título do PDF. O gabarito do professor sai sem a chave.

## Escrevendo as questões

- **Três tipos**: objetiva, discursiva (com linhas para a resposta) e **texto de
  apoio** — o texto, tirinha, gráfico ou tabela que serve a várias questões, sem
  número e fora do gabarito.
- **Colar texto**: do Word, de um PDF ou de um site, o texto entra com
  **negrito, itálico, índices e expoentes**; cores, fontes e tamanhos de lá
  ficam de fora — o formato é o da prova.
- **Formatação** sem decorar nada: botões **N**, *I*, x₂ e x² sobre o
  enunciado, ou Ctrl+B / Ctrl+I. Por baixo é uma marcação simples, que também
  se digita: `**negrito**`, `*itálico*`, `H~2~O`, `x^2^` (`\*` é asterisco).
- **Imagens**: cole um print (Ctrl+V) na área de colar da questão ou no
  enunciado, arraste o arquivo para a questão ou use *Escolher imagem…*. Uma
  questão pode ter várias. Cada uma tem:
  - **posição** — abaixo do texto, acima do texto ou **ao lado do texto** (o
    texto contorna a figura, que economiza muito espaço);
  - **tamanho** — de 15% a 100% da largura da coluna, num controle deslizante.
  Imagem pequena não estica: ela entra no tamanho em que fica nítida.
- **Imagens nas alternativas**: o botão 🖼 ao lado de cada alternativa (ou
  arrastar a imagem para ela). Alternativa só com imagem: deixe o texto vazio.
- **Organização das alternativas**: *automática* (padrão), *uma por linha*,
  *duas por linha* ou *todas numa linha*. Na automática o app mede as
  alternativas e escolhe a forma mais compacta em que nenhuma quebra de linha —
  "a) 12  b) 15  c) 18…" numa linha só, frases médias em duas colunas, frases
  longas uma por linha — e mostra no editor o que escolheu.
- A bolinha ao lado da alternativa marca a **resposta certa**: vai para o
  **Folha de correção (professor)**, uma folha à parte, nunca para a prova.
- **Ícone da disciplina**: sai sozinho pelo título da seção (Biologia, Física,
  Química, História, Geografia, Filosofia, Sociologia, Língua Portuguesa,
  Língua estrangeira, Arte, Educação Física, Matemática, Redação); dá para
  trocar ou tirar em cada seção. Traço fino, quase sem tinta.
- **Colar várias questões** de uma vez: `01. (Uece) …`, alternativas `a)` a
  `e)` (inclusive todas numa linha só), um título em maiúsculas (`BIOLOGIA`)
  abre uma seção e `Gabarito: C` marca a resposta. Uma lista "1. 2. 3." ou
  "a) b)" dentro do enunciado não se parte em questões.
- **Trazer de outra prova**: escolhe questões das provas guardadas (com busca
  por palavra) e elas entram na seção de mesmo nome — um banco de questões.
- **Desfazer** (↶, ou Ctrl+Z fora das caixas de texto) volta as últimas 30
  alterações: questão apagada, colagem, mudança de formato.

### Redação no formato do ENEM

Numa seção de **Redação** (título REDAÇÃO, PRODUÇÃO TEXTUAL ou ícone de
redação) o espaço das questões vira o caderno de redação do ENEM, e só ela
muda — as outras seções seguem como acima:

- **+ Texto motivador**: sai como TEXTO I, II, III… (numerados sozinhos), com
  texto, imagens (charge, infográfico, gráfico, foto — com posição e tamanho)
  ou os dois, e a **fonte** à direita, em letra menor.
- **Proposta de redação**: o **tema** e o comando do ENEM ("redija texto
  dissertativo-argumentativo… sobre o tema {tema}…"), editável; `{tema}` vira
  o tema em negrito e entre aspas. Junto dela, o quadro **Instruções para a
  redação** (as do ENEM, editáveis ou desligadas), o número de linhas da
  **folha de redação** (30 por padrão) e uma **página de rascunho** opcional.
- Na folha, a Redação ocupa a **largura inteira** (uma coluna), e a folha de
  redação sai numa página própria, com as linhas numeradas e Nome/Nº/Turma.
- Esses itens não levam número nem entram no gabarito; prova só de Redação
  sai sem a grade de respostas.

Antes de imprimir, o painel *Antes de imprimir, confira* aponta questões sem
enunciado, alternativas vazias e respostas não marcadas.

## Economia de papel e tinta

- O padrão (Times New Roman 10, espaçamento normal, margens de 0,5 cm, duas
  colunas de 9,7 cm, alternativas automáticas) já é a forma mais enxuta que a
  escola considera legível.
- Acima da prévia: **páginas, folhas por aluno** (frente e verso) e o **total
  de folhas para a turma** (o número de alunos fica guardado).
- **Economizar papel** experimenta, fora da vista, espaçamento compacto e letra
  até 1 pt menor (nunca abaixo de 9 pt) e propõe a combinação **mais legível**
  entre as que dão menos páginas, dizendo quantas folhas a turma economiza. Só
  aplica se o professor clicar. Também aponta imagens grandes demais e
  alternativas presas em "uma por linha".
- Quando a última página fica quase vazia, o app avisa.
- Imagens em tons de cinza por padrão; ícones de traço fino; nada de fundo,
  moldura ou cor que não seja necessária. O gabarito mantém o preto sólido das
  marcas de alinhamento, que a leitura óptica precisa.

## Outras funções

- **Não há versão B.** Uma prova tem uma só ordem de questões e de alternativas,
  a mesma para todos os alunos: é o que permite ao Malu Gabaritos corrigir cada
  folha com o gabarito da prova (o QR de cada aluno leva a chave da prova).
- **Folha de correção (professor)**: uma folha com a resposta de cada questão.
- **Exportar / Importar** (`.json`): leva a prova a outro computador ou à
  coordenação.
- **Busca** na lista de provas, quando ela cresce.

## Sem internet e arquivos guardados

- Na primeira visita com internet, o **service worker** (`sw.js`) guarda o app
  inteiro no aparelho; daí em diante ele abre, monta e imprime sem conexão. O
  início mostra "✓ Pronto para usar sem internet neste aparelho". No celular e
  no computador dá para **instalar** o app pelo navegador (manifesto em
  `manifest.webmanifest`).
- As provas ficam no **IndexedDB** do navegador e se salvam sozinhas.
- **Últimos arquivos gerados**: cada vez que uma prova (ou o gabarito do
  professor) é impressa ou salva em PDF, a versão daquele momento fica
  guardada — as 40 últimas. *Abrir esta versão* cria uma cópia editável, para
  imprimir de novo exatamente o que foi para a gráfica.
- O app pede ao navegador **armazenamento persistente**, para nada ser apagado
  sozinho quando o disco aperta. Mesmo assim, limpar os dados do navegador
  apaga tudo: exporte as provas importantes.
- Ao mudar arquivos do app, suba `VERSAO` no `sw.js` para os aparelhos
  pegarem a versão nova.

## A paginação

A prova vira uma fila de blocos (título de seção, parágrafos, imagens,
alternativas, linhas de resposta) e cada bloco entra na coluna da vez. Quem
mede é o próprio navegador — o bloco é posto na coluna e, se passou do fim,
sai —, então a prévia é exatamente o que sai na impressora. Como na prova da
escola, um parágrafo longo pode começar no pé de uma coluna e continuar na
seguinte (quebra por palavra, com a última linha justificada e pelo menos duas
linhas de cada lado), e um título de seção ou o começo de uma questão nunca fica
sozinho no fim da coluna.

A impressão usa o próprio navegador: **Imprimir / salvar PDF** abre a janela de
impressão já em A4, sem margens do navegador (as margens são da folha). Para
gerar o arquivo, escolha *Salvar como PDF*. A fonte escolhida precisa estar
instalada no computador que imprime; no Linux e no Android entram as
equivalentes de mesma medida (Liberation, Tinos, Arimo, Carlito, Caladea).

## Publicação

Endereço próprio: **https://montador-provas-malu.vercel.app** (projeto
`montador-provas-malu` na Vercel, Root Directory = `montar`). Se esse projeto
estiver publicando a raiz do repositório por engano, o `vercel.json` da raiz
manda esse domínio para `/montar/` (e não para o InstaPensa), e o app se
comporta como site próprio também ali. Também roda dentro
do painel, em `/montar/` do projeto `instapensa`.

Como o Identificador, roda de dois jeitos sem mudar nada:

- **Dentro do Painel do Colaborador**, em `/montar/` — o card 📝 do painel. O
  `vercel.json` da raiz dá `no-cache` a `/montar` e `/montar/`.
- **Como site próprio** — projeto na Vercel apontando para este repositório com
  **Root Directory = `montar`** e *Framework Preset* **Other**. Valem o
  `montar/vercel.json` e o `montar/.vercelignore`. Na raiz do domínio o link
  "Voltar ao Painel" some sozinho.

Aberto direto do computador (`file://`) também funciona; aí não há service
worker, mas nem precisa — os arquivos já estão no computador.

## Como está feito

HTML, CSS e JavaScript sem framework, sem build e sem biblioteca de fora.

| Arquivo | Para que |
| --- | --- |
| `js/texto.js` | marcação (negrito, itálico, índice, expoente) e divisão em palavras |
| `js/modelos.js` | modelo fixo, modelos guardados (localStorage), fontes, prova |
| `js/icones.js` | ícones das disciplinas (SVG de traço) e detecção pelo título |
| `js/gabarito.js` | a grade de respostas em SVG, em milímetros |
| `js/importar.js` | leitura das várias questões coladas |
| `js/colar.js` | texto formatado e imagens da área de transferência |
| `js/paginar.js` | as folhas A4: blocos, colunas, quebras, alternativas, folha de correção |
| `js/armazem.js` | provas, últimos arquivos gerados e imagens das provas da área (IndexedDB) |
| `js/nuvem.js` | login, cadastro, convite e provas da área: envio por diferença, mudanças dos colegas, imagens, comentários |
| `js/convite.js` | o link do convite e a mensagem para colar no WhatsApp |
| `js/config.js` | endereço e chave publicável do Supabase |
| `vendor/supabase.js` | cliente do Supabase (MIT), servido do próprio site |
| `js/app.js` | as telas |
| `sw.js`, `manifest.webmanifest` | funcionamento sem internet e instalação |
| `folha.css` | a folha impressa |
| `app.css` | a interface |

## Testes

```bash
node --test montar/test/montar.test.cjs   # 24 testes: marcação, modelos, ícones, gabarito, colagem
node --test montar/test/convite.test.mjs  # convite por link e os controles de admin, com servidor de mentira
node montar/test/montar-browser.mjs        # 80 verificações na tela, com Chromium
node montar/test/area-browser.mjs          # 76 verificações da prova da área e do convite, com Chromium
```

O teste de navegador precisa do `playwright` (global serve). Ele monta uma
Avaliação Bimestral colando `test/questoes-exemplo.txt`, confere a faixa, o
gabarito (e tirá-lo), a fonte padrão, os ícones, as alternativas lado a lado, a
gabarito como imagem e à parte (4 por folha e 1 por página, no tamanho real),
a linha entre as colunas, colagem de texto do Word e de imagem, tamanho e posição de imagem, texto de
apoio, desfazer, economia de papel, os últimos arquivos gerados, gera
o PDF como a impressão do navegador gera e, por fim, **corta a internet e abre
o app de novo**. Os PDFs e uma captura da tela ficam em `test/saida/`.

O teste da prova da área (`area-browser.mjs`) abre um navegador para cada
pessoa — gestão, PCA, professores de Biologia, Física e História — sobre um
Supabase de mentira (`test/supabase-falso.mjs` e `test/cliente-falso.js`) que
aplica as mesmas regras do banco. Ele percorre o caminho inteiro: primeiro
acesso, cadastro, criação da prova, seções só para leitura, imagem no storage,
pronta, edição e devolução pelo PCA, ajuste, trabalho sem internet, tentativa
de gravar na seção do colega, aprovação, trava, professor de outra área e conta
desativada. As regras do banco de verdade são conferidas à parte por
`supabase/teste_permissoes.sql`.
