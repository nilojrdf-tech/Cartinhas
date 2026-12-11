# Cartinhas — instruções para o Claude

Banco de horas lido do Relatório Espelho de Ponto do SRP. Ferramenta de apoio, **não oficial**.
Tudo em português do Brasil: telas, avisos, commits, comentários e documentação.

- `index.html`: o Cartinhas de um arquivo só (versão auditada). **As regras de cálculo moram aqui.**
- `app/`: o aplicativo do celular (PWA). Leia `app/LEIA-ME.md` e `app/PAGES-SUPABASE.md`.
  `app/montar-regras.cjs` gera `app/web/regras.mjs` a partir do `index.html`: não duplique as regras.
- Testes: `node app/testes/todos.js` (precisa passar inteiro antes de publicar).

## Versão e "O que mudou"

O aplicativo mostra "Versão AAAA.MM.DD.N" ao lado do nome (N = quantas entradas de novidade há no dia
da entrada de cima). Quando sai versão nova, o app aberto avisa "Nova versão disponível" com o botão
**Atualizar**, e depois abre a tela **O que mudou** com o que a pessoa ainda não viu.

**Mudou algo que quem usa vê: acrescente uma entrada NO ALTO de `app/web/novidades.mjs`, no mesmo
commit, com a data de hoje (nunca futura) e em palavras simples, sem termo técnico. Depois rode
`node app/montar-versao.cjs`** (grava `app/web/versao.json`, que o app confere a cada 5 minutos). O teste
`app/testes/novidades.test.js` recusa data futura, entrada fora de ordem e `versao.json` desatualizado.
