# Contrato das ferramentas de férias — v1

**Situação:** aprovado pelo Nilo em 13/12/2026. Implementado na fase 3 (`lib/ferias-operacoes.mjs`, `lib/ferias-servico.js`, rotas `POST /api/ferias/v1/{situacao,propor,aceitar,buscar,validar}`). `aceitar` só existe para o botão Buscar da tela: o assistente não tem essa ferramenta.
**Data:** 13/12/2026. **Base:** `plano-implantacao-ia-ferias.md` v3, seções 3.2 a 3.7.

O contrato diz o que o assistente pode perguntar ao Cartinhas e o que recebe de volta. Quem calcula é sempre o motor do Cartinhas. O assistente só escolhe a ferramenta, preenche os campos e lê a resposta.

## 1. Regras gerais

1. **A conta vem da sessão.** Nenhuma ferramenta aceita matrícula, nome, e-mail ou número de conta. Campo desconhecido é recusado (`400 campo_desconhecido`).
2. **Não existe ferramenta de gravar.** Nada do que o assistente faz muda a programação de férias.
3. **O assistente não faz conta de data.** Ele repassa o que a pessoa disse ("julho", "segunda quinzena", "dia 6") e o servidor resolve.
4. **Datas** no formato `AAAA-MM-DD`. **Dias** são sempre dias corridos de férias (gozo), inteiros.
5. **Toda resposta** traz o envelope:

   | Campo | O que é |
   |---|---|
   | `contrato` | `"ferias/1"` |
   | `motor` | versão do motor de férias que calculou |
   | `regras` | versão das regras e do calendário de feriados |
   | `revDoc` | revisão do plano de férias da conta usada no cálculo |
   | `referencia` | `{ hoje, fuso }` — a data que o servidor considerou como hoje |
   | `requisicao` | identificador do pedido, para o registro |

6. **Erros** têm sempre a mesma forma: `{ erro: CODIGO, frase }`. A `frase` é fixa, em português, escrita uma vez no código. O assistente lê a frase; não inventa a explicação.
7. **`frase`**: toda resposta que leva número ou data traz o campo `frase`, montado pelo código. É o que o assistente lê em voz alta, sem mudar nada.

## 2. Ferramentas

### 2.1 `situacao_ferias`

Para responder "quantos dias eu tenho?", "até quando posso tirar?", "o que já está marcado?".

**Entrada:** `{ campos: [...] }`, de uma lista fechada:

| Campo pedido | Devolve |
|---|---|
| `saldo` | `direito`, `gozados`, `programados`, `vendidos`, `livre` |
| `ciclo` | `aquisitivo { de, ate }`, `concessivo { de, ate }` |
| `periodos` | lista de `{ inicio, fim, dias, fora, estado }`, com `estado` em `programado`, `em_gozo`, `gozado` |
| `prazos` | `limiteParaTirar`, `limiteParaPedirVenda`, `diasAteOLimite` |
| `venda` | `podeVender` (sim ou não), `maximo`, `motivo` quando não pode |
| `fracionamento` | `maxPeriodos`, `periodosUsados`, `menorPeriodo`, `umPeriodoDePeloMenos` |
| `admissao` | data de admissão |
| `lotacao` | UF da lotação (a que define os feriados considerados) |

- **Não devolve:** nome, matrícula, salário, banco de horas ou dados de outra conta.
- `admissao` e `lotacao` só vão quando o assistente pede esses campos (decisão do Nilo, ponto 1 da seção 5).
- Quando há mais de um período aquisitivo com saldo, a resposta vale para o **mais antigo com saldo** e avisa em `outrosCiclos` quantos mais existem. Entrada opcional `ciclo: "AAAA-MM-DD"` (início do aquisitivo) para escolher outro.

### 2.2 `propor_preferencias`

Monta o "Entendi assim". **Não busca nada.**

**Entrada** (todos opcionais; o que a pessoa não disse fica de fora):

| Campo | Valores | Exemplo de fala |
|---|---|---|
| `janela.mes` | 1 a 12 | "em julho" |
| `janela.ano` | `AAAA` | "julho do ano que vem" → o assistente manda só `mes`, e o servidor resolve o ano |
| `janela.parte` | `inteiro`, `primeira_quinzena`, `segunda_quinzena` | "segunda quinzena de julho" |
| `janela.de`, `janela.ate` | `DD/MM` ou `AAAA-MM-DD` | "entre 10 de junho e 20 de julho" |
| `janela.modo` | `comecar` (as férias começam dentro), `caber` (as férias inteiras ficam dentro) | "quero sair em julho" × "tudo dentro de julho" |
| `minimoGozo` | 5 a 30 | "pelo menos 15 dias de férias" |
| `minimoFora` | 5 a 60 | "quero ficar uns 20 dias longe" |
| `vender` | `nao`, `maximo`, `tanto_faz` | "quero vender dez dias" → `maximo` só se for o máximo permitido; senão vira dúvida |
| `periodos` | 1, 2, 3 ou `tanto_faz` | "de uma vez só" |
| `ciclo` | início do aquisitivo | raramente |
| `proposta` | identificador de uma proposta anterior, para **corrigir** só um campo | "não, quero dezembro" |

**Saída:** `{ id, versao, entendi: [...], duvidas: [...], frase }`.

- `entendi` são frases fixas, uma por campo, na ordem da tela. Exemplos:
  - "O período principal começa em julho de 2027."
  - "Somente o período principal em julho; os outros podem cair em outros meses."
  - "Sem vender dias."
- `duvidas` é uma lista de códigos, cada um com a sua pergunta fixa. O assistente faz **uma** pergunta por vez.

  | Código | Quando | Pergunta |
  |---|---|---|
  | `MES_AMBIGUO` | o mês cai duas vezes no período em que dá para tirar | "Julho de 2027 ou de 2028?" |
  | `JANELA_FORA_DO_PRAZO` | o mês pedido fica fora do período em que dá para tirar | "Esse mês fica fora do prazo. Quer ver o mais perto dele?" |
  | `MODO_INDEFINIDO` | não dá para saber se é começar ou caber | "Você quer começar em julho ou quer as férias inteiras dentro de julho?" |
  | `VENDA_PARCIAL` | pediu vender um número diferente do permitido | "Só dá para vender 10 dias ou nenhum. Qual prefere?" |
  | `MINIMOS_EM_CONFLITO` | os mínimos pedidos não cabem no saldo | "Você tem 20 dias livres. Quer ver com 20?" |
  | `TUDO_NA_JANELA` | pediu todos os períodos dentro da janela | "Hoje só consigo prender o período principal ao mês. Sigo assim?" |
  | `SEM_PREFERENCIA` | não disse nada que restrinja | "Quer que eu procure o melhor aproveitamento sem restrição?" |

- **Período principal:** o de mais dias de gozo; no empate, o que começa mais cedo. A janela e os mínimos valem para ele.
- Mudar qualquer campo aumenta `versao` e apaga o aceite.

### 2.3 `buscar_opcoes`

**Entrada:** `{ proposta, versao }`. Nada mais.

- Só roda se a pessoa **aceitou** aquela versão, pelo botão **Buscar** ou pela frase de voz reconhecida pelo código (seção 3.7 do plano). O assistente não tem como marcar o aceite. Campo `confirmado`, `aceito` ou parecido é recusado.
- Sem aceite: `{ erro: "SEM_ACEITE", frase: "Confira o que entendi e toque em Buscar." }`.

**Saída:** `{ opcoes: [...], frase }`, com até 3 opções, da melhor para a pior:

| Campo | O que é |
|---|---|
| `id` | `op1`, `op2`, `op3` — vale só nesta consulta e nesta conta |
| `periodos` | lista de `{ inicio, fim, dias, fora, principal }` |
| `diasDeFerias`, `diasFora`, `diasVendidos` | totais |
| `condicoes` | códigos do que a opção exige (por exemplo `PEDIR_VENDA_ATE` com a data) |
| `frase` | a frase pronta da opção |

- Sem opção: `{ opcoes: [], motivo: CODIGO, frase }`.
- A `frase` de cima fala só a **primeira** opção. As outras ficam nos cartões, e a pessoa pede "e a segunda?".

### 2.4 `validar_periodo`

Para "posso sair dia 6 de julho por 20 dias?".

**Entrada:** `{ inicio, dias }`, com `inicio` em `DD/MM`, `DD/MM/AAAA` ou `AAAA-MM-DD`.

**Saída:** `{ vale, inicio, fim, dias, fora, motivos: [...], alternativa?, frase }`.

- `motivos` usa os códigos estáveis, cada um com a sua frase:

  | Código | Frase |
  |---|---|
  | `INICIO_ANTES_DE_FERIADO` | "Não pode começar nos dois dias antes de feriado ou do repouso semanal." |
  | `SALDO_INSUFICIENTE` | "Você não tem dias livres suficientes." |
  | `FRACIONAMENTO_INVALIDO` | "Do jeito que ficaria, os períodos não respeitam a regra de divisão." |
  | `FORA_DO_CONCESSIVO` | "Esse período passa do prazo para tirar as férias." |
  | `PRAZO_VENDA_VENCIDO` | "O prazo para pedir a venda de dias já passou." |
  | `SOBREPOE_PERIODO` | "Bate com um período que já está marcado." |
  | `DATA_PASSADA` | "Essa data já passou." |
  | `DATA_INVALIDA` | "Não entendi a data." |

- `alternativa` é o início válido mais próximo, quando existe.
- Validar **não** reserva nem grava.

### 2.5 `encerrar_conversa`

Sem entrada. Fecha a sessão quando a pessoa se despede ou manda parar.

## 3. O que o assistente nunca recebe nem faz

- Não recebe a chave, o cookie, a matrícula, o nome nem o espelho de ponto.
- Não chama a internet nem busca na web.
- Não grava, não agenda, não envia pedido ao gestor.
- Não promete aprovação: toda frase de resultado termina, na tela, com "É uma simulação. Quem aprova é a sua chefia, pelo sistema oficial."
- Assunto fora de férias no Cartinhas: responde com a frase fixa "Aqui eu só ajudo com a programação de férias." e não chama ferramenta.

## 4. Limites (ponto de partida, a fixar com as medições da fase 0)

| Limite | Valor |
|---|---|
| Chamadas de ferramenta por turno | 3 |
| Chamadas de ferramenta por sessão | 20 |
| Tamanho da entrada de uma ferramenta | 2 kB |
| Propostas vivas por conta | 1 (a nova substitui a anterior) |
| Validade da proposta | 15 minutos |
| Prazo de uma busca | 8 s no total |

## 5. Decisões do Nilo (13/12/2026)

1. **Admissão e lotação podem ir ao Google.** Entraram como campos `admissao` e `lotacao` em `situacao_ferias`, enviados só quando pedidos. (A recomendação era não mandar; o Nilo liberou.)
2. **Venda de dias só "nenhum" ou "o máximo".** Aprovado. Pedido de número intermediário vira a pergunta `VENDA_PARCIAL`.
3. **A voz lê só a melhor opção.** Aprovado. As outras ficam nos cartões e saem quando a pessoa pede ("e a segunda?").
4. **O Cartinhas faz a conta das datas.** Aprovado. A janela aceita mês, quinzena e `DD/MM`, e o servidor transforma em datas.
