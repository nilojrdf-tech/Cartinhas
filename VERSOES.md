# Versões do Cartinhas

A versão em uso aparece no rodapé da página, por exemplo
`Cartinhas 3.6.0 · 24/12/2026`. O `atualizar.bat` também mostra a versão que ficou instalada.

## Como o número funciona

O número tem três partes: `MAIOR.MENOR.CORREÇÃO`.

| Parte | Quando muda | Exemplo |
|---|---|---|
| MAIOR | A tela ou o jeito de usar muda de forma que a pessoa percebe ao abrir | 1.3.0 → 2.0.0 |
| MENOR | Entra uma função nova, sem mudar o que já existia | 2.0.0 → 2.1.0 |
| CORREÇÃO | Conserto ou ajuste de texto, sem função nova | 2.1.0 → 2.1.1 |

A versão do programa não é a versão do arquivo de dados. O `cartinhas-dados.json` tem um número de
formato próprio, que só muda quando o arquivo passa a guardar algo novo.

## Histórico

### 3.6.0 — 24/12/2026

Só na versão com conta no servidor, na aba Usuários do administrador.

- **Os convites pendentes não se acumulam mais.** O convite leva o nome de quem vai receber, e mandar de novo para o mesmo nome cancela o anterior. Quando a pessoa cria a conta, os outros convites para o mesmo e-mail ou matrícula são cancelados.
- **A lista fica recolhida**, só com a quantidade, e tem o botão **Cancelar todos**.

### 3.5.0 — 24/12/2026

Só na versão com conta no servidor. As contas do ponto e das férias não mudam.

- **"Esqueci minha senha" aceita a matrícula ou o e-mail**, numa tela própria, a mesma no celular e no computador. O link vale 20 minutos e saem até 3 por hora para cada conta. A resposta é sempre a mesma, exista a conta ou não.
- **Saída pelo WhatsApp para quem perdeu o acesso ao e-mail.** O administrador cadastra o número de ajuda e gera, em Usuários, um link de senha nova que vale 1 hora. Ele nunca vê a senha, e a pessoa é avisada por e-mail.
- **Tela "Minha conta"**, com **Baixar meus dados** e **Apagar a minha conta**. Apagar pede a senha e a palavra EXCLUIR, e tira do servidor tudo o que é da pessoa. A conta do administrador não pode ser apagada por ali.

### 3.4.4 — 23/12/2026

- **O dia futuro com abono do dia inteiro sai da conta dos dias úteis que faltam**, no computador e no celular. Antes, a previsão dividia o saldo também pelos dias abonados. O saldo não muda.
- No celular, o dia já planejado também sai dessa conta, como já era no computador.

### 3.4.3 — 23/12/2026

- **A janela do computador avisa quando há versão nova**, com o botão "Atualizar agora". Antes, uma janela aberta seguia na versão antiga sem dizer nada.
- **Diferença de até 2 minutos no crédito do dia fica com o valor do SRP**, que conta também os segundos. Só vale no dia que o SRP creditou e cujas batidas não foram mexidas.

### 3.4.2 — 22/12/2026

- **Dia com só duas batidas (sem almoço) perde a 1 h de intervalo que faltou**, como o SRP faz, desde que o dia fique com 6 h ou mais. Exemplo do relatório de 22/12: 14/12, 12:32 às 20:03, dá 6h31 trabalhadas e 1h29 de débito.

### 3.4.1 — 22/12/2026

Ajustes pedidos depois de conferir o relatório do SRP:

- **A hora a mais conta no saldo e no gráfico mesmo quando o SRP não creditou o dia** (a chefia aceita). Sumiram a etiqueta "sem crédito" e a linha "Hora a mais sem crédito" do quadro.
- **Sumiu o × que apagava um dia da tabela**, para ninguém tirar um dia sem querer.

### 3.4.0 — 22/12/2026

Planejar as horas do mês no Ponto:

- **Dia que ainda não aconteceu conta no saldo quando você digita as batidas completas dele.** Antes, qualquer dia depois de hoje ficava fora do cálculo, e 10 h planejadas num dia útil não mostravam as 2 h a mais.
- O crédito continua indo só até 2 h por dia, e a tolerância de 10 min, o abono e as demais regras seguem iguais.
- Dia futuro sem batida, ou com uma batida solta, continua fora, como sempre ficou.
- O título do saldo diz "(com o planejado)", o quadro mostra quanto vem dos dias planejados, e "Dias úteis que faltam" não conta os já planejados.
- Quando o SRP traz o dia de verdade, o planejado dá lugar ao real, sem fazer nada.

### 3.3.0 — 11/12/2026

O Cartinhas completo passa a poder gravar no servidor, na mesma conta do celular:

- **`/computador` no servidor**: a mesma página do computador, com Ponto e Férias, pede a entrada com matrícula e
  senha e usa a conta no lugar do arquivo de dados. O ponto vai dia a dia, no mesmo banco do celular; o plano de
  férias vai inteiro, com revisão.
- **Virada pela página**: com a conta vazia, ela oferece trazer o `cartinhas-dados.json`, manda tudo, lê de volta e
  confere dia a dia e o saldo de cada mês, com o plano de férias junto.
- **Junção**: dia mudado só num lado vale o desse lado; mudado nos dois, vale o do servidor e o outro fica guardado,
  com o botão "usar só os meus". Sem conexão, o que mudou espera no navegador.
- **Nada se perde no caminho**: os campos do dia que só o computador usa (ponto facultativo, batidas digitadas campo
  a campo) ficam guardados no servidor e o celular os devolve iguais.
- **Cartinhas de um arquivo só**: continua igual, gravando no navegador e no arquivo de dados.

### 3.2.0 — 11/12/2026

Junta o aplicativo do celular que Marcos levou adiante no repositório dele (cartinhas-app):

- **Aplicativo do celular**: versão visível ao lado do nome, aviso "Nova versão disponível" com o botão
  Atualizar e a tela "O que mudou"; tema Automático, Claro ou Escuro; correção do link de convite que dava
  "Esse link não vale mais".
- **Dois jeitos de publicar o aplicativo**: no servidor próprio (VPS, como antes, com e-mail) ou como página no
  GitHub Pages com os dados no Supabase, sem e-mail (veja `app/PAGES-SUPABASE.md`). A tela é a mesma; muda só
  o arquivo que fala com os dados (`web/backend.mjs` ou `pages/backend.mjs`).
- **Documentação**: mapa do aplicativo em uma folha (`docs/MAPA-DO-CARTINHAS.html` e `.pdf`) e `CLAUDE.md`.
- **Cartinhas do computador**: nada muda nas contas nem nas telas.

### 3.1.3 — 11/12/2026

Junta o pedido #5 do GitHub, de Marcos:

- **Servidor do aplicativo** (projeto suspenso): na porta com STARTTLS, se o servidor de e-mail não oferecer a
  criptografia, o envio para com erro antes de mandar a senha do e-mail ou os links de convite e de senha. Antes,
  seguia em texto aberto. Fecha o último ponto da issue #1.
- **Cartinhas do computador**: nada muda nas contas nem nas telas.

### 3.1.2 — 09/12/2026

Junta os pedidos #3 e #4 do GitHub, de Marcos:

- **Cartinhas do computador**: quando o navegador não consegue gravar (espaço cheio), aparece um aviso pedindo para
  conectar o arquivo de dados, em vez de falhar calado.
- **Servidor do aplicativo** (projeto suspenso): o backup diário entra na imagem do Docker; renovar convite respeita
  o limite de vagas e um convite válido por matrícula; o e-mail de teste recusa destinatário inválido; o freio de
  tentativas usa o endereço visto pelo proxy; link malformado responde 410; sai a rota de apagar um dia, que não era usada.
- **Aplicativo do celular** (projeto suspenso): ícones PNG e atalhos para instalar, tela de abertura e de erro sem
  sinal, aviso de versão nova, teclado numérico nas horas e melhorias de acessibilidade.

### 3.1.1 — 08/12/2026

Correções da auditoria de 08/12/2026, sem mudar nenhuma conta:

- **Planejar**: com um número inválido em **Quantidade de dias** (31, 0, 2,5), clicar no calendário marcava o período
  pelos dois cliques. Agora nada é marcado e a tela diz como corrigir. Com o campo vazio, a marcação pelo primeiro e
  pelo último dia continua.
- **Pedido à chefia**: **Não solicitar antecipações** como primeiro clique voltava a **A decidir**; agora vale.
- **Pedido à chefia**: a venda de dias oferece o mesmo que o plano (um terço do direito, 10 para quem tem 30), e não mais
  de 1 a 10. Um número antigo diferente aparece como "a confirmar", e o rascunho pede a confirmação.
- **Pedido à chefia**: trocar o **Período concessivo** no topo e voltar apagava o rascunho editado. Agora cada período
  aquisitivo guarda o seu e-mail enquanto a página estiver aberta.
- **Dica de Ouro**: com dias já vendidos, o cenário dizia "Sem vender dias"; agora diz "10 dias já vendidos · sem venda
  adicional".

### 3.1.0 — 07/12/2026

- Férias: as abas seguem o caminho de quem programa: **Comparar datas** (pensar), **Planejar** (marcar), **Pedido à
  chefia** (o e-mail) e **Meus períodos** (acompanhar). A aba abre em **Comparar datas**.
- O e-mail para o chefe saiu da faixa do prazo e da janela: fica dentro de **Pedido à chefia**, já preenchido com os
  períodos marcados e as escolhas de venda de dias, 13º e adiantamento. Períodos marcados depois entram sozinhos.
  **Preparar e-mail** na linha de um período e os cartões de prazo levam até a aba. Nada saiu: as mesmas escolhas, o
  rascunho, **Gerar de novo**, **Manter o meu texto** e **Copiar e-mail** continuam.

### 3.0.1 — 07/12/2026

- Férias: quando as férias do período aquisitivo estão programadas, sai a faixa verde do topo. O aviso continua, numa
  linha discreta no resumo, com o nome do período aquisitivo. As faixas de prazo (azul e vermelha) seguem como antes.
- As abas **Planejar**, **Comparar datas**, **Meus períodos** e **Pedido à chefia** ficaram mais destacadas: botões maiores
  numa barra, e a aba aberta em azul.

### 3.0.0 — 07/12/2026

- **Aba Férias reorganizada**, no layout aprovado: no topo, sempre à vista, o **Período concessivo**, o resumo do saldo
  (dias livres, planejados, aprovados e já tirados, com **Ver saldo completo**) e a faixa do prazo. Abaixo, quatro abas:
  **Planejar** (escolher as datas, quantidade de dias e calendário), **Comparar datas** (Dica de Ouro, dicas mês a mês e
  melhor combinação), **Meus períodos** (o cartão completo do período e o histórico de férias) e **Pedido à chefia**
  (opções e direitos e o e-mail para o chefe). **Configurações e cópia** virou um botão no topo.
- Nada saiu: os cálculos, as regras e cada botão da tela antiga continuam, só mudaram de lugar. Marcar pela Dica de
  Ouro ou pela melhor combinação volta a tela para **Planejar**, com o calendário e a confirmação.

### 2.8.0 — 07/12/2026

- A **Ajuda** foi retirada da página por enquanto, para ser refeita: saem o botão **? Ajuda**, a janela, a busca e o
  catálogo de fichas. A página ficou cerca de 30% mais leve.
- Nada foi apagado: o recorte está guardado na pasta `guardado/ajuda` (código, janela, estilo, catálogo, testes, montador e
  os trechos do manual), com as instruções para recolocar. As respostas continuam no [manual](MANUAL-CARTINHAS.md).

### 2.7.1 — 07/12/2026

- Dica de Ouro em duas perguntas, na ordem: **1. Vai vender dias de férias?** e **2. Como quer tirar os dias?**. Só
  depois das duas respostas o Cartinhas calcula, e o ouro é o melhor entre as combinações que seguem as respostas.
- O card lê o plano antes de perguntar: mostra quantos dias há a tirar e o que já foi tirado, aprovado, planejado ou
  vendido. A venda só é oferecida se ainda cabe, e a divisão só mostra o que ainda fecha nas regras com os períodos já
  registrados; quando só resta um jeito, ele já vem escolhido e o card diz o motivo.

### 2.7.0 — 07/12/2026

- **Dica de Ouro**, card novo na aba Planejar: testa todas as combinações dos dias a tirar (de uma vez, em dois ou em três
  períodos, sem vender dias e vendendo um terço) e destaca a que rende mais dias fora por dia de férias, com a tabela de
  todos os cenários e um botão para marcar as datas. Calcular não grava nada.
- Manual: ficha nova **O que é a Dica de Ouro?** (73 fichas).

### 2.6.2 — 07/12/2026

- A aba **Histórico** mostra também as programações (períodos planejados), com **Apagar** em cada uma.
- **Limpar as programações**, em cada período aquisitivo do Histórico: pede confirmação e apaga só o que está
  planejado; períodos aprovados e usufruídos ficam.

### 2.6.1 — 07/12/2026

- E-mail para o chefe em blocos numerados, como a tela: 1. período de férias (com o aquisitivo e o concessivo),
  2. o que estou pedindo (um item por linha, com SIM, NÃO ou A DECIDIR) e 3. o que peço confirmar.

### 2.6.0 — 07/12/2026

- Termos da CLT e do MANPES: a tela, a Ajuda e o manual deixam de falar em "ciclo" e passam a usar **período
  aquisitivo** e **período concessivo**. A lista de datas marcadas chama-se **Períodos de férias**.
- O seletor do topo vira **Período concessivo**, com as datas e o aquisitivo a que se refere. Período já quitado sai da
  escolha. O cartão diz o período concessivo, o aquisitivo e os dias de direito.
- O calendário, as setas e as dicas ficam só nos meses do período concessivo escolhido. Depois de marcar, a tela
  continua nesse período.
- Venda de dias: o Cartinhas oferece só um terço do direito (CLT, art. 143). Vender menos depende de confirmação com a
  Gestão de Pessoas.
- O campo "Primeiro dia" saiu: digita-se só a quantidade, e o início vem da lista de melhores datas ou de um clique
  no calendário. Clicar nos dias para estudar não apaga a quantidade nem marca nada.
- Conserto: o e-mail para o chefe abre para o período que está na tela, com as escolhas de **Opções e direitos**.
  Antes podia abrir para um período já quitado, com tudo em "a decidir".
- Conserto: com a quantidade digitada, clicar nos dias do calendário para estudar as datas não apaga mais a quantidade
  nem marca um período pelo intervalo clicado. Cada clique troca o início, destaca os dias e diz se podem ser marcados.

### 2.5.1 — 07/12/2026

- Conserto nas melhores datas: digitar menos dias que o saldo (por exemplo, 6) mostra a lista na hora. Antes ela
  exigia concordar em dividir primeiro e parecia travada em 30. O **Marcar** registra a concordância junto, e o resto
  dos dias fica livre para marcar depois.
- A **Dica para o mês**, embaixo do calendário, e a tabela **Dicas mês a mês** passam a usar a quantidade digitada.
  Antes ficavam nos 30 dias do saldo inteiro.

### 2.5.0 — 07/12/2026

- Férias: digitando só a **Quantidade de dias**, sem o primeiro dia, o Cartinhas mostra a melhor data de cada mês do
  ciclo, com **a melhor** destacada e um **Marcar** em cada linha. Mesma conta das dicas mês a mês.
- Quantidade maior que os dias livres do ciclo: o Cartinhas avisa quantos há e não marca.
- Calendário com dois meses lado a lado (o mês e o seguinte); o cartão do ciclo desce para baixo dele.
- Depois de marcar, a mensagem do calendário (marcado, recusado ou pedido de concordância) vem para a vista.
- Dia de início das férias: o padrão passa a ser **segunda a quinta** (CLT, art. 134 §3º, e MANPES 19/1/8, item 3.3.3.1).
  Segunda a quarta fica como opção e só vale se escolhida no seletor; planos antigos que a gravaram por ser o padrão
  passam a seguir segunda a quinta. Conferido com os calendários de 2027 a 2029 do Copilot dos Correios.
- Direito do ciclo **calculado** pelas faltas de dia inteiro, sem justificativa, nos relatórios do SRP do período
  aquisitivo (CLT, art. 130). O seletor "Direito neste ciclo" saiu; um direito escolhido antes deixa de valer.
- Manual: ficha nova **Não sei o primeiro dia. Como vejo as melhores datas?** (72 fichas).

### 2.4.0 — 07/12/2026

- Ajuda nova: o campo **O que você quer fazer ou entender?** e duas entradas, **Como usar o Cartinhas** (tarefas de
  Ponto, Férias, Dados e Instalação) e **Normas dos Correios**.
- Fichas de tarefa com o cuidado que protege os dados, os passos com os nomes da tela e o resultado esperado.
  Atalhos só levam à tela ou ao campo; nada é gravado pela Ajuda.
- Pergunta com dois sentidos pede a escolha ("posso tirar 5 dias?": como marcar ou o que a regra permite).
  "Os dias estão marcados, como tiro?" mostra os números do ciclo e separa direito, dias livres e períodos com datas.
- Normas com fonte, item e vigência (CLT, Constituição, Lei 4.749/1965 e Lei 15.371/2026, que só vale a partir de
  01/01/2027). Regra interna dos Correios sem item conferido aparece como "a confirmar".
- Férias: marcar digitando o **Primeiro dia** e a **Quantidade de dias** (1 a 30). O Cartinhas mostra o último dia,
  destaca os dias no calendário e marca pelas mesmas regras do clique.
- Manual com 71 fichas (as 56 anteriores, 5 novas de uso e 10 normas).

### 2.3.2 — 07/12/2026

- Conserto na tabela do ponto: cada hora fica no campo em que foi digitada. A saída para o almoço (S1) não pula
  mais para a Saída (S2) quando a volta ainda não foi digitada.
- Dia com duas batidas (6 horas corridas) aparece em Entrada e Saída para o almoço, os dois primeiros campos.
- Tab, Shift+Tab e Enter levam o cursor ao campo seguinte (ou anterior) na hora, mesmo com a tabela redesenhada.
  Antes o cursor sumia e a próxima hora digitada se perdia. Saindo da Saída, o cursor vai ao Abono, sem parar no
  botão "voltar", que desfaz as correções do dia.
- A conta das horas não mudou: as batidas continuam sendo somadas em pares, na ordem.

### 2.3.1 — 07/12/2026

- Conserto no saldo: em mês com a compensação já lançada no relatório, o dia com hora a mais que o SRP deixou sem
  crédito (sem **Créd. CH**, ou marcado EXCEDENTE NAO AUTORIZADO) não soma mais no banco. Antes o Cartinhas creditava
  esses dias, e o saldo ficava maior que o do SRP.
- Esses dias ganham a etiqueta **sem crédito**, e o total aparece em **Hora a mais sem crédito no SRP (não conta)**.
- Os meses já importados são relidos sozinhos. O mês em andamento, ainda sem a compensação, não muda.

### 2.3.0 — 07/12/2026

- Programação de Férias: logo depois da admissão, pede os relatórios do SRP que faltam no ciclo, com um botão
  por mês que leva à importação. Os meses pedidos aparecem na caixa **Mês** com "falta o relatório".
- Ao marcar menos dias que o saldo sem concordância nem venda, o aviso oferece **Concordo em dividir** e, quando
  cabe, **Vou vender N dias**, e cada botão já marca o período.
- Importar: só pelo PDF. Saem a caixa de colar texto e o botão **Ler texto colado**.

### 2.2.0 — 04/12/2026

- Ajuda em formato de filtro: o campo vira **Filtrar por palavra-chave**, e com ele vazio aparecem quatro
  ações rápidas da área aberta (Ponto ou Férias). O assunto da área fica destacado nos botões.
- Dois verificadores de férias, só de leitura: **Posso começar férias numa data?** (a regra do dia de início
  com o seu calendário, e a próxima data livre) e **Como dividir dias ou vender abono?** (as combinações que fecham).
- Cada resposta mostra o assunto. Sem resposta exata, uma frase que cita um assunto mostra os tópicos dele.
- Manual: pergunta nova **Em que dia da semana posso começar as férias?**, com o botão **Testar uma data agora**.

### 2.1.0 — 04/12/2026

- Ajuda: a busca entende frases do dia a dia e pequenos erros de digitação. Ela mostra a resposta direta, até três
  opções ou avisa que o manual não cobre a pergunta.
- Manual com cerca de 20 termos de busca por pergunta e uma pergunta nova sobre a versão.
- Número da versão no rodapé e na Ajuda.
- Atualizador: mostra a versão instalada e acha a instalação também pelo atalho de janela própria.

### 2.0.0 — 04/12/2026

- Tela nova: Painel mensal com o saldo e o gráfico por dia, e botões Ponto, Férias e Ajuda no cabeçalho.
- Programação de Férias em três visões: Planejar, Histórico e Configurações e cópia.
- Ajuda offline, gerada do Manual do Cartinhas.
- Correções da auditoria geral: lista de meses depois de lançar férias, campo da concordância à vista,
  contraste do afastamento médico no tema escuro e calculadora em tela estreita.

Publicada no commit `6bcca19`.

### 1.3.0 — 04/12/2026

- Férias: regras do comunicado de 04/12/2026, ponto facultativo como categoria, histórico sobreposto contado uma
  vez e aviso de datas do Populis que não fecham.
- Arquivo de dados: botões "Usar o arquivo que já tenho" e "Criar um arquivo novo", com pergunta antes de trocar.
- Relatório do SRP: a legenda do afastamento não vira abono no último dia; afastamento médico em laranja.

Publicada no commit `aa2de69`.

### 1.2.0 — 26/11/2026

- Programação de Férias: ciclos, saldo, fracionamento, calendário, dicas mês a mês, avisos, lançamento na tabela
  do ponto e rascunho de e-mail para o chefe.

Publicada no commit `0132a30`.

### 1.1.0 — 26/11/2026

- Marcações com um campo por hora.
- Atualizador separado do instalador, e desinstalador que só remove o atalho da própria instalação.

Publicada no commit `4184f2a`.

### 1.0.0 — 25/11/2026

- Primeira versão: banco de horas a partir do Relatório Espelho de Ponto do SRP, coluna de abono, cálculo do dia e
  arquivo de dados.

Publicada no commit `e568396`.

## Como lançar uma versão

1. Decida o número pela tabela acima.
2. Em `index.html`, troque `VERSAO` e `VERSAO_DATA`.
3. Acrescente a versão no topo do **Histórico** deste arquivo.
4. Rode os testes. Um dos casos confere se o número da página é o mesmo do topo do Histórico.
5. Remonte o instalador (`instalacao/montar.cjs`), faça o commit e marque-o com a etiqueta `v` + número, por
   exemplo `v2.1.0`.
