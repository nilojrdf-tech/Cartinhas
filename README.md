# Cartinhas

**Banco de horas: estou devendo?** Ferramenta de apoio que lê o *Relatório Espelho de Ponto* do SRP (em PDF) e mostra, dia a dia e mês a mês, se você está devendo ou sobrando hora.

> Ferramenta de apoio, **não oficial**. O registro que vale é o do SRP.
> Tudo roda no seu computador: nenhum dado é enviado para lugar nenhum.

## O que ele faz

- **Saldo do mês**, positivo (azul) ou negativo (vermelho), com créditos e débitos de cada dia.
- **Gráfico diário**, com fins de semana, feriados e férias destacados.
- **Até o fim do mês**: quanto você pode trabalhar a menos, ou precisa fazer a mais, nos dias úteis que faltam.
- **Cálculo do dia**: digite entrada e almoço e veja a que horas pode ir embora, para o saldo que você escolher.
- **Vários meses**, cada um com sua tela; o relatório importado entra sozinho no mês certo.
- **Uma hora em cada campo**: entrada, saída para o almoço, volta e saída, cada uma no seu campo.
  Pode digitar sem os dois pontos — `0032` vira 00:32, `932` vira 09:32, `8` vira 08:00 — e uma hora
  pela metade fica em vermelho em vez de sumir calada.
- **Abono** por dia (consulta, atestado etc.): digite as horas abonadas e elas cobrem o débito do dia.
- **Conferência** com os totais do próprio relatório do SRP.
- **Manual** com perguntas e respostas: [Manual do Cartinhas](MANUAL-CARTINHAS.md). A Ajuda dentro da página foi retirada na 2.8.0, para ser refeita; o recorte está em [guardado/ajuda](guardado/ajuda).
- **Dados num arquivo seu** (`cartinhas-dados.json`), lido e gravado por qualquer navegador (Chrome ou Edge).
- **Programação de Férias**: uma área própria para planejar as férias do ciclo, com prazo, dicas e um rascunho de e-mail para o chefe (veja abaixo).

## Como usar

1. Baixe o pacote da pasta [`instalacao`](instalacao) e rode `instalar.bat` (cria o atalho na Área de Trabalho),
   ou simplesmente abra `instalacao/Cartinhas.html` no Chrome ou no Edge.
2. No SRP: *Meu Espelho Ponto* → escolha o mês → *Relatório Espelho de Ponto* em PDF.
3. Clique em **Importar espelho** ao lado de **Mês** e escolha o PDF.
4. Abaixo do painel, clique em **Usar o arquivo que já tenho** e escolha o seu `cartinhas-dados.json`, ou use **Criar um arquivo novo**. Se o arquivo e a tela já tiverem dados diferentes, o Cartinhas pergunta qual manter.
5. Clique em um dia do gráfico para conferir o saldo. Use **Ver na tabela** para editar as batidas daquele dia.

## Programação de Férias

Uma área separada para **planejar** as férias. Quem programa é o gestor, no Populis: o Cartinhas ajuda a
escolher as datas e a montar o pedido, e nada nesta área muda o banco de horas até você lançar férias
aprovadas na tabela.

1. Clique em **Férias** no cabeçalho. Use **Ponto** para voltar ao banco de horas.
2. Na primeira vez, informe a **data de admissão**. Os ciclos (aquisitivo e concessivo) saem dela.
   Já tinha um plano em outro computador? Use **Restaurar de uma cópia**.
3. No topo ficam o **Período concessivo**, um resumo do saldo e a faixa do prazo, sempre à vista. Abaixo,
   quatro abas, na ordem do caminho: **Comparar datas** (**Dica de Ouro**, dicas mês a mês e melhor combinação),
   **Planejar** (use **Marcar período** e clique no primeiro e no último dia no calendário), **Pedido à chefia**
   (o e-mail, já com os períodos marcados, e **Opções e direitos**) e **Meus períodos** (o cartão do período, com
   **Direito, abono e fracionamento**, e o histórico de férias).
   A faixa do prazo só aparece enquanto há dias a programar.
4. O botão **Configurações e cópia**, no topo, guarda as **Datas do Populis, se você souber**, a jornada, os
   feriados da lotação, a data de admissão e a cópia do plano.
5. Em **Pedido à chefia**, o e-mail já chega com os períodos marcados; **Preparar e-mail** na linha de um período
   leva até lá com só aquele período. Confira as escolhas e selecione **Gerar rascunho** e **Copiar e-mail** para revisar e enviar pelo seu e-mail.
6. Após a confirmação do gestor, use **Aprovado no Populis** no período. Em **Meus períodos**, confira os períodos
   importados do SRP, acrescente férias já tiradas e use **Lançar na tabela** para aplicar um período aprovado ao ponto.

Os lembretes aparecem dentro do próprio Cartinhas: um por mês e, nos últimos 30 dias do prazo, a cada 5 dias.
O plano fica no mesmo `cartinhas-dados.json`, e **Salvar cópia do plano** gera um arquivo só das férias.
As regras seguem a CLT e as orientações internas conhecidas; a confirmação vale sempre no Populis e com a Gestão de Pessoas.

## Regras de cálculo (as observadas no SRP)

- Carga do dia vem do relatório (8h, 7h15 etc.); fins de semana, feriados e férias sem carga.
- Crédito máximo de 2h por dia; o excedente é "crédito irregular" e não entra no saldo.
- Em relatório com a compensação do mês lançada, o dia com hora a mais sem "Créd. CH" nem COMP. MENSAL CRED, ou marcado EXCEDENTE NAO AUTORIZADO, não gera crédito.
- Passando da jornada, intervalo mínimo de 1h; o que faltar é descontado.
- Tolerância de até 10 minutos por dia.
- Turnos que passam da meia-noite são tratados como um dia só.
- Abonos, compensações (COMP. MENSAL) e lançamentos com "Total" são considerados.
- Trabalho em folga ou feriado, e hora extra autorizada, é hora extra paga e fica fora do banco.
- Ponto facultativo no relatório = dia sem carga, mostrado na tabela como "Ponto facultativo"; afastamento ou licença = dia abonado.

## Aplicativo e servidor

A pasta [`app`](app) tem a versão com conta por pessoa e os dados num servidor, para abrir
no celular e no computador. No computador, o servidor entrega em `/computador` o Cartinhas
completo (Ponto e Férias), gravando na mesma conta do celular; na primeira vez, a própria
página traz o `cartinhas-dados.json` e confere dia a dia. É um aplicativo web instalável (PWA), em Node.js com SQLite, sem
nenhuma dependência de npm. O Cartinhas de um arquivo só, descrito acima, continua
funcionando igual e não depende dele.

As regras de cálculo **não são reescritas** lá: `app/montar-regras.cjs` extrai do próprio
`index.html` as funções de cálculo e de leitura do relatório, e um teste compara as duas
lado a lado. Veja [`app/LEIA-ME.md`](app/LEIA-ME.md).

## Versões

A versão em uso aparece no rodapé da página. O número segue `MAIOR.MENOR.CORREÇÃO`, e o histórico
está em [`VERSOES.md`](VERSOES.md). A versão atual é a **3.3.0**.

## Testes

`testes/auditoria.test.js` roda 267 situações num navegador simulado, incluindo importação do ponto, gravação de dados, Painel mensal e Programação de Férias:

```
cd testes
npm install
node auditoria.test.js ../index.html
```

Termina com código de erro se algum caso falhar, e grava o detalhe em `testes/resultado.json`.

Para rodar tudo, use o comando abaixo. Ele soma as 267 verificações do computador às 144 das outras suítes, com 411 ao todo.

```
cd app
node testes/todos.js
```

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html` | O sistema, código legível (carrega o leitor de PDF da internet). |
| `instalacao/Cartinhas.html` | O mesmo sistema em um arquivo só, com o leitor de PDF embutido (funciona sem internet). |
| `instalacao/instalar.bat` / `desinstalar.bat` | Instalam e removem o atalho no Windows. |
| `atualizacao/atualizar.bat` | Para quem já usa: busca a versão nova, confere e troca só o programa, onde ele está instalado. |
| `instalacao/LEIA-ME.txt` | Instruções para quem vai usar. |
| `app/` | O aplicativo para celular (PWA), com conta por pessoa. Suspenso. |
| `logo/` | Logo em SVG, PNG e ícone do Windows. |

O leitor de PDF é o [pdf.js](https://github.com/mozilla/pdf.js) 5.4.149 (Mozilla, licença Apache 2.0).

## Licença

[MIT](LICENSE): pode usar, copiar, modificar e distribuir, mantendo o aviso de autoria.
