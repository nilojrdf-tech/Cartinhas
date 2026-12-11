# Cartinhas no GitHub Pages + Supabase (sem VPS)

Em vez do servidor Node na VPS, a mesma tela do celular roda como página estática no
GitHub Pages e fala direto com o Supabase. O que não muda: a tela, a calculadora, a fila
de edições sem sinal, o leitor de PDF no aparelho e as regras de cálculo (as mesmas de
`../index.html`, em `web/regras.mjs`).

## Onde cada coisa fica

| Peça | Onde |
| --- | --- |
| Página | GitHub Pages, ramo `gh-pages` do repositório (`https://eldestinos.github.io/cartinhas-app/`) |
| Banco, acesso por linha (RLS) e regras de gravação | Supabase, projeto próprio `Cartinhas`, tabelas `cartinhas_*` — `supabase/migracao.sql` |
| Criar conta por convite e trocar senha | Função de borda `cartinhas-acesso` — `supabase/cartinhas-acesso.ts` |
| Fonte de dados da tela | `pages/backend.mjs` (troca o `web/backend.mjs` na montagem) |

## Como a pessoa entra

- Matrícula + senha. Por baixo, é um usuário do Supabase Auth com e-mail interno
  `<matrícula>@cartinhas.invalid`. **Nenhum e-mail é enviado.**
- Convite: o administrador cria na tela **Usuários** e manda o link pelo WhatsApp. A pessoa abre,
  informa a matrícula e escolhe a senha; a conta nasce na hora. Vale 48 horas, no máximo 10 vagas.
- Senha esquecida: o administrador gera um "link de senha nova" (vale 60 minutos, uso único)
  para a conta. O administrador que esquecer a própria senha troca pelo painel do Supabase.
- Só entra quem tem linha em `cartinhas_conta`. Outras contas do mesmo projeto Supabase (de
  outros apps) não enxergam nem gravam nada do Cartinhas.

## Publicar uma versão nova

```
node montar-regras.cjs
node montar-pdfjs.cjs
node montar-pages.cjs <pasta-de-saida>
```

Depois, copie o conteúdo de `<pasta-de-saida>` para o ramo `gh-pages` e envie.

## Primeiro administrador

Gere um convite de administrador direto no banco (SQL Editor do Supabase), trocando
`MATRICULA` pela matrícula de quem vai administrar:

```sql
with n as (select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') c),
i as (insert into public.cartinhas_convite (matricula, admin, code_hash, expira_em)
      select 'MATRICULA', true, public.cartinhas_hash(c), now() + interval '48 hours' from n returning 1)
select 'https://eldestinos.github.io/cartinhas-app/convite#' || c as link from n, i;
```

## Limites conhecidos

- A sessão fica no `localStorage` do aparelho (não há cookie `httpOnly` numa página estática).
  Por isso a página tem CSP restrita e carrega só código próprio.
- Os avisos "senha vazada" do Supabase Auth estão desligados no projeto (painel do Supabase).
- O limite de tentativas de senha é o do próprio Supabase Auth.
