# Malu na Ponta do Lápis

Análise das provas corrigidas, questão por questão. Junta as questões do
Montador de Provas (enunciado, imagens, alternativas, gabarito) com o que o
Malu Gabaritos leu de cada cartão. **Só lê**: não grava nada no banco.

- Mesmo Supabase e mesma conta do Montador e do Gabaritos. Quem vê o quê é
  decidido pelas regras do banco (RLS), como nos outros dois.
- O número da questão no cartão é contado como no Gabaritos: seções pela
  ordem, questões pela ordem, "texto" não conta (`js/cruzar.js`).
- A barra no alto busca alunos pelo nome (nos cartões lidos) e abre as provas de
  cada um, questão por questão.
- O banco corta cada pedido em 1000 linhas sem avisar: leituras e questões de
  várias provas passam por `todasAsLinhas`.
- `?demo` abre com dados inventados, sem login.

## Publicar

Projeto próprio na Vercel, ligado a este repositório, com **Root Directory =
`ponta`** e sem build. O `vercel.json` desta pasta leva `/montar/*` para o
Montador, de onde vêm o cliente do Supabase, a configuração e a formatação do
texto das questões.

## Testes

    node --test ponta/test/*.test.cjs

## Descritores e habilidades

Cada questão objetiva das provas fechadas tem uma sugestão de descritor do SPAECE
(Língua Portuguesa e Matemática) e de habilidade da BNCC do Ensino Médio, na tabela
`ponta_classificacoes`. A matriz SPAECE é a do 3º ano do EM, usada como referência em
todas as séries. Na tela da questão, o professor confirma ou troca a sugestão; o banco
guarda a sugestão original (`sugestao`) e cada valor anterior (`historico`).
Estrutura e fontes: `supabase/001_classificacoes.sql`.
