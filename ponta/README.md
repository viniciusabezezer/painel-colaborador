# Malu na Ponta do Lápis

Análise das provas corrigidas, questão por questão. Junta as questões do
Montador de Provas (enunciado, imagens, alternativas, gabarito) com o que o
Malu Gabaritos leu de cada cartão. **Só lê**: não grava nada no banco.

- Mesmo Supabase e mesma conta do Montador e do Gabaritos. Quem vê o quê é
  decidido pelas regras do banco (RLS), como nos outros dois.
- O número da questão no cartão é contado como no Gabaritos: seções pela
  ordem, questões pela ordem, "texto" não conta (`js/cruzar.js`).
- `?demo` abre com dados inventados, sem login.

## Publicar

Projeto próprio na Vercel, ligado a este repositório, com **Root Directory =
`ponta`** e sem build. O `vercel.json` desta pasta leva `/montar/*` para o
Montador, de onde vêm o cliente do Supabase, a configuração e a formatação do
texto das questões.

## Testes

    node --test ponta/test/*.test.cjs
