# Manual do Cartinhas

Atualizado em 07/12/2026 · Edição para computador com Painel mensal e Programação de Férias

## Primeiros passos

| Botão no cabeçalho | O que você pode fazer |
| --- | --- |
| **Ponto** | Mudar o mês, ver o saldo diário, importar o espelho do SRP, corrigir batidas e conectar seu arquivo de dados. |
| **Férias** | Planejar datas, conferir o histórico e os prazos do Populis, preparar um e-mail para o gestor e guardar uma cópia do plano. |

O atalho do Windows costuma abrir `Cartinhas.html`. Se algum botão estiver em outro lugar ou não aparecer, confira qual edição você abriu antes de seguir os passos do manual.

## Onde tirar dúvidas

As respostas estão neste manual: use o **Índice rápido** abaixo ou a busca do navegador (**Ctrl+F**). A Ajuda dentro da página foi retirada na versão 2.8.0, para ser refeita.

## Índice rápido

- [Começar a usar](#começar-a-usar) · instalação, atualização e versões.
- [Importar e ler o ponto](#importar-e-ler-o-ponto) · PDF do SRP, horários e edições.
- [Entender o saldo e a previsão](#entender-o-saldo-e-a-previsão) · créditos, débitos e hora de saída.
- [Guardar e recuperar dados](#guardar-e-recuperar-dados) · JSON, conflitos e cópias.
- [Programação de férias](#programação-de-férias-nas-edições-que-mostram-a-aba) · calendário, dicas e lançamento.
- [Opções de férias e e-mail para o chefe](#opções-de-férias-e-e-mail-para-o-chefe) · explicações, rascunho do pedido e canais oficiais.

## Começar a usar

<a id="instalar"></a>

### Como instalar o Cartinhas pela primeira vez?

**Termos de busca** — baixar, instalação, Windows, instalar.bat, novo computador, como coloco o cartinhas na máquina, primeira vez usando o programa, recebi o pacote e não sei começar, extrair o zip do cartinhas, como descompactar a pasta recebida, criar atalho na área de trabalho, qual navegador devo usar, abrir no chrome ou no edge, pôr o programa no notebook, sou novo por onde começo, cadê o ícone depois de instalar, cliquei no arquivo e nada instalou, configurar o cartinhas no meu micro, passos para deixar pronto para uso.

**Passos**
1. Extraia o pacote de instalação numa pasta.
2. Abra a pasta extraída e execute `instalar.bat`.
3. Abra **Cartinhas** pelo atalho criado na Área de Trabalho.
4. Em **Ponto**, abaixo do gráfico, clique em **Usar o arquivo que já tenho** ou **Criar um arquivo novo**.

**Resultado esperado** — O Cartinhas abre pelo atalho e o aviso abaixo do gráfico deixa de dizer que os dados estão só neste navegador.

Extraia o pacote de instalação. Abra a pasta extraída e execute `instalar.bat`. Abra **Cartinhas** pelo atalho criado na Área de Trabalho, de preferência no Chrome ou no Edge. Faça a conexão com o arquivo do Cartinhas antes de começar a importar ou editar.

<a id="atualizar"></a>

### Como atualizar sem perder meus dados?

**Termos de busca** — atualizar, atualizar.bat, atualização, instalar de novo, versão antiga, Ctrl+F5, saiu uma edição nova como pego, recebi um pacote mais recente, trocar pelo cartinhas mais novo, tela continua velha depois da troca, atualizei e não mudou nada, medo de perder tudo ao trocar, o que guardar antes de atualizar, download foi bloqueado pela empresa, baixei a edição nova e agora, como passo para a edição nova, limpar o cache da página, a página não carregou a novidade, upgrade do programa sem apagar nada, meus registros continuam depois de atualizar.

**Antes** — Guarde uma cópia de `cartinhas-dados.json` e, se usar férias, uma cópia do plano antes de atualizar.

**Passos**
1. Extraia o pacote de atualização numa pasta.
2. Execute `atualizar.bat` e leia a mensagem final.
3. Abra o Cartinhas pelo atalho de sempre. Se a tela parecer antiga, aperte **Ctrl+F5**.

**Resultado esperado** — O atualizador mostra “Versão: passou de A para B” e o rodapé do Cartinhas mostra o número novo.

Guarde uma cópia de `cartinhas-dados.json` e, se já usar férias, salve também uma cópia do plano. Extraia o pacote de atualização e execute seu `atualizar.bat`. Ele troca o HTML instalado e mantém o arquivo de dados e o atalho. Se a tela parecer antiga, pressione **Ctrl+F5** ou feche e abra de novo pelo atalho habitual. Para um download bloqueado, use um `Cartinhas.html` fornecido pelo responsável ao lado do atualizador.

<a id="versao-programa"></a>

### Como vejo qual versão do Cartinhas estou usando?

**Termos de busca** — versão, qual versão, número da versão, versão instalada, versão atual, minha versão é a mais nova, estou atualizado, saber se atualizou, rodapé, 2.1.0, histórico de versões, o que mudou, novidades.

**Passos**
1. Role a página até o fim.
2. Leia o número no rodapé, no formato `Cartinhas 3.4.2 · 22/12/2026`.

**Resultado esperado** — Você vê a versão e a data da edição aberta.

O número aparece no rodapé da página, por exemplo `Cartinhas 3.4.2 · 22/12/2026`. O `atualizar.bat` também mostra a versão que ficou instalada. Se o rodapé não mostrar número, a sua edição é anterior à 2.1.0. Depois de atualizar, se o número não mudar, aperte **Ctrl+F5**. O que mudou em cada versão está no arquivo `VERSOES.md` do repositório.

<a id="falta-botao"></a>

### Por que o meu Cartinhas não mostra um botão do manual?

**Termos de busca** — não tem opção, sumiu programação de férias, ícone ausente, versão, atualizar, minha tela está diferente do manual, não encontro o botão férias, cabeçalho com nomes diferentes, colega tem botão que eu não tenho, cadê a aba que o manual cita, o menu de cima não aparece, não vejo ponto férias e ajuda, os botões do topo mudaram, estou com uma edição velha, como sei qual edição eu uso, a tela do colega é mais nova, falta uma função no meu, desapareceu um botão do topo, meu cartinhas tem outros rótulos.

Abra o Cartinhas pelo seu atalho habitual. No cabeçalho desta edição ficam **Ponto** e **Férias**. Se você vir outros rótulos, pode estar usando uma edição mais antiga. Confira com quem mantém o Cartinhas qual pacote de atualização corresponde à sua cópia.

<a id="sem-internet"></a>

### O Cartinhas funciona sem internet?

**Termos de busca** — offline, sem rede, internet, PDF branco, a rede caiu posso usar, wifi fora do ar, preciso estar conectado para abrir, usar em casa sem wifi, funciona desconectado da rede, caiu a conexão e parou de ler, leitor de pdf não carregou, espelho abre vazio sem conexão, depende de servidor para funcionar, sem sinal o programa abre, página indexhtml não lê o relatório, o link caiu na agência, intranet fora consigo usar, roda só no meu micro.

No `Cartinhas.html` da instalação, o painel, o plano de férias e o leitor de PDF funcionam no navegador mesmo sem internet. A página de desenvolvimento (`index.html`) carrega o leitor de PDF pela rede; sem internet, use o `Cartinhas.html` da instalação.

<a id="desinstalar"></a>

### O que acontece se eu desinstalar?

**Termos de busca** — remover programa, desinstalar.bat, apagar, dados, quero tirar o cartinhas da máquina, como removo do meu notebook, não vou mais usar o programa, perco meu histórico se desinstalar, excluir o atalho e a pasta, tirei o programa e quero voltar, desinstalei sem querer e agora, meu banco de horas some se remover, como reinstalar depois de tirar, deletar a instalação inteira, o arquivo fica depois de remover, vou devolver o computador como tiro, limpar o cartinhas do micro, desinstalei e os registros ficaram.

**Antes** — Antes de desinstalar, confira onde está o `cartinhas-dados.json` e guarde uma cópia.

O desinstalador da pasta instalada remove o programa e o atalho daquela instalação. O `cartinhas-dados.json` permanece. Antes de desinstalar, confira onde ele está e guarde uma cópia. Para voltar a usar, reinstale e selecione o mesmo arquivo de dados.

<a id="limites"></a>

### O que o Cartinhas não faz?

**Termos de busca** — esqueci a senha do srp, trocar a senha do populis, senha do sistema, pedir férias no populis, solicitar férias pelo cartinhas, o cartinhas manda o pedido, mandar o pdf para o rh, enviar o espelho para a chefia, ver meu contracheque, consultar salário, quanto vou receber, plr, folha de pagamento, plano de saúde, falar com o rh, acessar o srp pelo cartinhas, o cartinhas aprova minhas férias, corrigir o ponto no srp, abrir chamado, o cartinhas é oficial.

O Cartinhas roda só no seu computador e não se conecta ao SRP, ao Populis nem à folha. Ele não pede nem guarda senhas, não envia pedidos nem e-mails, não aprova férias, não corrige o registro oficial do ponto e não calcula valores a receber. Para senha, pedido de férias, ajuste do ponto, salário, PLR e benefícios, use o sistema correspondente ou procure a Gestão de Pessoas. O que ele faz: lê o PDF do espelho que você baixa, calcula o banco de horas, ajuda a planejar as datas e monta um rascunho de e-mail que você mesmo envia.

## Importar e ler o ponto

<a id="importar-pdf"></a>

### Como importar meu espelho de ponto?

**Termos de busca** — SRP, subir PDF, anexar relatório, espelho, Meu Espelho Ponto, importar, como jogo o relatório no cartinhas, colocar o ponto do mês, onde pego meu espelho no sistema, carregar o arquivo do ponto, arrastar o pdf para a caixa, baixei o relatório do ponto e agora, como trago as batidas do sistema, gerar o pdf do ponto, enviar o extrato de frequência, como alimento o cartinhas todo mês, puxar as marcações do mês, onde clico para escolher o pdf, inserir a folha de ponto, trazer o ponto do mês passado.

**Passos**
1. No SRP, abra **Meu Espelho Ponto**, escolha o mês e gere o **Relatório Espelho de Ponto** em PDF.
2. No Cartinhas, em **Ponto**, clique em **Importar espelho**.
3. Arraste o PDF para a caixa ou clique nela e escolha o arquivo.
4. Confira o período lido e escolha o mês na lista **Mês**.

**Resultado esperado** — A tabela do mês mostra as batidas do relatório e o saldo do topo é recalculado.

No SRP, abra **Meu Espelho Ponto**, escolha o mês e gere o **Relatório Espelho de Ponto** em PDF. No Cartinhas, clique em **Importar espelho** ao lado de **Mês**. Arraste o PDF para a caixa ou clique nela para escolher o arquivo. Aguarde o resultado da leitura, confira o período e selecione o mês desejado. O Cartinhas separa as datas quando o relatório contém mais de um mês.

<a id="colar-texto"></a>

### Posso colar o texto do relatório em vez do PDF?

**Termos de busca** — ler texto colado, texto da tela, Ctrl+C, copiar PDF, erro no PDF, o pdf não abre posso copiar, selecionei tudo e colei, colei e não aceitou, onde colo o conteúdo do relatório, ctrl v no cartinhas, copiei da tela do sistema e recusou, o pdf é só uma foto, não consigo selecionar as letras, relatório veio como imagem, colar o espelho em vez de anexar, o que copio de dentro do relatório, a caixa para colar fica onde, o que colei veio em formato errado, copiar e colar o ponto.

Não. O Cartinhas importa o ponto só pelo PDF do **Relatório Espelho de Ponto**: arraste o arquivo para a caixa de importação ou clique nela para escolher. Se o PDF não for lido, gere o relatório de novo no SRP. Se ele for apenas uma imagem, sem texto selecionável, o Cartinhas não consegue ler as batidas.

<a id="sem-data"></a>

### O que fazer se aparecer “Não encontrei nenhuma linha com data”?

**Termos de busca** — nenhuma linha, dd/mm/aaaa, sem datas, PDF escaneado, não importou, mensagem de erro ao ler o relatório, o cartinhas não reconheceu meu pdf, joguei o arquivo e deu erro, a leitura falhou e não trouxe dias, não achou nenhum dia no arquivo, peguei o relatório errado do sistema, o arquivo não é o espelho, subi o pdf e veio vazio, a importação voltou sem nada, aviso dizendo que faltam datas, o leitor não entendeu o arquivo, mandei o documento errado, por que o pdf foi rejeitado.

Confirme que é o **Relatório Espelho de Ponto**. Use o PDF gerado no SRP, ou copie o conteúdo de dentro dele e veja se há linhas de datas completas. Se a mensagem de erro citar o leitor de PDF, confira a conexão ou tente a edição instalada. Evite trocar o seu arquivo de dados para resolver um erro de leitura do relatório.

<a id="outro-titular"></a>

### Por que apareceu que o relatório é de outra pessoa?

**Termos de busca** — relatório de outro, titular diferente, importar mesmo assim, nome diferente, pdf do colega no meu cartinhas, o nome no espelho não é meu, aviso de ponto de outro funcionário, importei o relatório da pessoa errada, o cartinhas parou por causa do nome, posso usar para dois funcionários, duas pessoas no mesmo computador, o funcionário do pdf é outro, baixei o espelho de um colega, perfil separado para cada pessoa, ignorar o alerta do nome, misturei meu ponto com o de alguém.

**Antes** — **Importar mesmo assim** grava o relatório no seu arquivo. Faça uma cópia antes e só use se tiver certeza de que o relatório é seu.

Quando identifica um nome diferente, o Cartinhas para antes de gravar. Confira o titular do PDF e o arquivo de dados conectado. Para pessoas diferentes, use arquivos e perfis separados. A opção **Importar mesmo assim** ignora a verificação. Em caso de dúvida, faça uma cópia de segurança antes de qualquer ação e confirme com quem cuida do sistema.

<a id="reimportar"></a>

### Posso importar o mesmo mês de novo? Vou perder minhas correções?

**Termos de busca** — reimportar, atualizar mês, correções sumiram, relatório parcial, completar mês, subi o mesmo pdf duas vezes, importar outra vez apaga meus ajustes, o que mudei à mão continua, espelho novo sobrescreve o que digitei, jogar o relatório mais recente do mês, baixei o espelho de novo esta semana, trazer o resto dos dias, importei só a primeira quinzena, pdf mais recente troca as batidas, meus acertos ficam depois de importar, duplica os dias se eu repetir, refazer a importação do mês, o sistema mudou uma batida depois, medo de perder o que arrumei.

**Antes** — Se você corrigiu dias à mão, guarde uma cópia do arquivo de dados antes de importar de novo.

Sim. O relatório atualiza as datas que contém e preserva os outros dias já existentes. Uma batida corrigida na tabela permanece quando a batida original do SRP segue igual. Quando o novo PDF traz uma batida diferente, ela passa a ser a referência daquele dia. Depois da importação, confira os dias que você já corrigiu. Vale guardar uma cópia antes de importar um novo relatório se houver ajustes importantes.

<a id="trocar-mes"></a>

### Onde vejo outro mês?

**Termos de busca** — não acho meus dias, mês errado, mês novo, dezembro, histórico, como mudo para o mês passado, ver novembro em vez de outubro, consultar meses anteriores, cadê o ponto de janeiro, só aparece o mês atual, como volto para o mês anterior, escolher o período que quero ver, importei e caiu em outro mês, a lista de meses fica onde, navegar entre os meses, ver o ponto do ano passado, relatório tinha dois meses misturados, abrir um mês antigo, passar para o mês seguinte.

**Passos**
1. Em **Ponto**, abra a lista **Mês**, ao lado de **Importar espelho**.
2. Escolha o mês.

**Resultado esperado** — O título da tabela, o gráfico e o saldo passam a mostrar o mês escolhido.

Em **Ponto**, use a lista **Mês** acima do gráfico, ao lado de **Importar espelho**. O título acima da tabela mostra o mês selecionado. Se o relatório traz datas de meses diferentes, o Cartinhas guarda cada data no mês correspondente.

<a id="grafico-dia"></a>

### Como vejo no gráfico qual dia gerou crédito ou débito?

**Termos de busca** — saldo por dia, barras vermelhas, barras verdes, gráfico diário, clicar na barra, ver na tabela, linha do dia, o que são as colunas coloridas, qual dia me deixou devendo, descobrir onde perdi horas, desenho com barrinhas no painel, cor verde e vermelha significam o quê, apertei no dia e apareceu um valor, ir do gráfico para a tabela, quais dias fiz hora a mais, ver o detalhe de um dia, barrinha para baixo no gráfico, em que data fiquei negativo, cliquei na coluna e não entendi, números embaixo das barras, achar o dia que deu prejuízo.

**Passos**
1. Em **Ponto**, clique na barra ou no número do dia em **Saldo por dia**.
2. Leia a linha abaixo da legenda: data, valor do dia e se há **Batida sem par**.
3. Clique em **Ver na tabela** para ir à linha do dia.

**Resultado esperado** — A linha do dia na tabela recebe o foco, com as marcações, o tipo e o abono.

Em **Ponto**, clique na barra ou no número do dia em **Saldo por dia**. As barras de crédito sobem em verde e as de débito descem em vermelho. A linha abaixo da legenda mostra a data, o valor do dia e, se for o caso, **Batida sem par**. Clique em **Ver na tabela** para ir à linha e conferir as marcações, o tipo do dia e o abono.

<a id="editar-batidas"></a>

### Como corrigir uma batida ou digitar minhas horas?

**Termos de busca** — corrigir ponto, entrada, saída, almoço, editar hora, 932, batida errada, arrumar horário que veio errado, esqueci de bater o ponto, consertar a marcação de um dia, como altero o horário na tabela, digitei a hora errada como ajeito, preencher o ponto à mão, o relógio não registrou minha chegada, voltar ao horário original do sistema, mudei a batida e quero desfazer, colocar o horário que cheguei, preciso digitar os dois pontos, anotar manualmente o que trabalhei, a alteração do horário não gravou, escrevi 8 e virou oito horas.

**Passos**
1. Na tabela do mês, localize o dia. Pelo gráfico, use **Ver na tabela**.
2. Clique num campo de **Marcações** e digite a hora. `932` vira `09:32` e `8` vira `08:00`.
3. Saia do campo, com **Tab** ou um clique fora, para gravar.

**Resultado esperado** — O crédito ou o débito do dia e o saldo do mês são recalculados. A linha mostra **SRP** com as batidas originais e o botão **voltar**.

Na tabela com o nome do mês, localize o dia e edite os campos de **Marcações**. Você pode chegar à linha pelo gráfico com **Ver na tabela**. Por exemplo, `932` vira `09:32`, `0032` vira `00:32` e `8` vira `08:00`. Cada hora fica no campo em que você digitou: a saída para o almoço fica em **Saída para o almoço**, mesmo antes da volta. Num dia de 6 horas corridas, as duas batidas ficam nos dois primeiros campos, entrada e saída. Saia do campo para gravar a edição. Em uma linha alterada, **SRP** mostra as batidas originais e **voltar** as recupera localmente.

<a id="batida-faltando"></a>

### O que significa batida ímpar ou hora inválida?

**Termos de busca** — batida faltando, sem par, ímpar, campo vermelho, 25:00, em andamento, o número de marcações não fecha, só três batidas no dia, aviso de horário incorreto, a caixinha da hora ficou marcada, o dia não somou as horas, bati a chegada e não a ida, ficou uma marcação sobrando, uma batida ficou sem dupla, hora depois da meia-noite não aceita, digitei 24 horas e deu erro, faltou registrar a volta do intervalo, quantidade errada de marcações, horário recusado pelo cartinhas, alerta de batida solta.

O cálculo soma as batidas em pares, como entrada e saída. Uma batida final sem par fica fora do cálculo. Para o dia atual, uma marcação aberta deixa o dia inteiro fora do saldo até ele fechar. Campo sinalizado como inválido pede correção de hora. Confira a sequência e use horários de `00:00` a `23:59`.

<a id="feriado-ponto"></a>

### Como marco uma folga, feriado ou férias na tabela?

**Termos de busca** — tipo do dia, Carnaval, Corpus Christi, ponto facultativo, sábado, férias na tabela, dia de folga está contando como falta, feriado municipal não veio marcado, emenda de feriado como registro, mudar o dia para não útil, feriado local da minha cidade, a unidade fechou nesse dia, dia sem expediente gerou débito, como aviso que estava de férias, trocar a classificação do dia, recesso de fim de ano, véspera de natal liberada, dia santo aparece como dia normal, coluna tipo serve para quê, aniversário da cidade não trabalhei.

**Passos**
1. Na linha do dia, abra **Tipo**.
2. Escolha **Útil**, **Fim de semana**, **Feriado**, **Ponto facultativo** ou **Férias**.

**Resultado esperado** — Fora de **Útil**, o dia fica sem carga e não gera débito. O saldo é recalculado.

Na linha do dia, abra **Tipo**. As opções são **Útil**, **Fim de semana**, **Feriado**, **Ponto facultativo** e **Férias**. Use o tipo que a sua unidade aplica. Para ponto facultativo em que você teve folga, escolha **Ponto facultativo**: conta como o feriado, dia sem carga e sem débito. Quando o relatório do SRP traz o dia como ponto facultativo, o Cartinhas já marca essa categoria, e ela continua no arquivo de dados. Um tipo trocado à mão não é desfeito ao reimportar. A mudança afeta o cálculo. Para planejar férias sem mexer no ponto, use **Programação de Férias** quando ela estiver disponível.

<a id="abono-ponto"></a>

### Como preencher o abono de um dia?

**Termos de busca** — abono, consulta, atestado, 30min, abono de horas, débito, abono do ponto, fui ao médico e saí mais cedo, como justifico horas que faltei, cobrir o tempo que faltou no dia, coluna abono serve para quê, anotar declaração de comparecimento, cheguei atrasado com justificativa, chefe liberou mais cedo como registro, quanto posso abonar no dia, como escrevo o tempo abonado, escrever 1h30 de dispensa, levei meu filho ao pediatra, doação de sangue como anoto, abonei mais do que devia, horas perdoadas pelo gestor.

**Passos**
1. Na linha do dia, clique em **Abono**.
2. Digite as horas, como `30min`, `1h30` ou `4:00`.
3. Saia do campo para gravar.

**Resultado esperado** — O débito do dia diminui, até zerar. O abono não vira crédito.

Na linha do dia, preencha **Abono**, por exemplo `30min`, `1h30` ou `4:00`. O valor cobre o débito daquele dia até o limite do débito. O relatório também pode trazer abono já preenchido. Confira o registro oficial no SRP. Venda de dias de férias é outro assunto, explicado em **O que é vender dias de férias?**.

<a id="afastamento-laranja"></a>

### Por que meu ponto ficou laranja?

**Termos de busca** — linha laranja, meu ponto ficou laranja, atestado, afastamento médico, abono médico, licença médica, dia apareceu com cor diferente, por que a linha mudou de cor, o que quer dizer a cor alaranjada, fiquei doente e o dia ficou colorido, tabela com fundo amarelado, cor estranha no dia que faltei doente, destaque colorido em dia útil, licença saúde aparece como, entreguei o atestado e a linha coloriu, observação com médico muda a cor, laranja é erro ou aviso, estive internado como aparece, dias de doença ficam pintados, o que significam as cores da tabela.

O laranja destaca um dia útil associado a afastamento médico. Ele aparece quando o Cartinhas identifica informação médica no afastamento do SRP ou quando a linha tem abono preenchido e uma observação com “atestado” ou referência a médico. A cor ajuda a localizar esses dias. Confira a coluna **Abono** e o espelho do SRP para saber o que foi registrado.

<a id="apagar"></a>

### O que faz “Apagar tudo”? E o × de um dia?

**Termos de busca** — limpar mês, excluir, remover dia, desfazer exclusão, apaguei, apagar tudo, cliquei no xis sem querer, deletei um dia por engano, como tirar uma linha da tabela, eliminar os registros do mês inteiro, para que serve o xis do dia, quero recomeçar o mês do zero, deleta os outros meses também, excluí o mês errado e agora, recuperar dia que deletei, tirar um dia que entrou errado, voltar atrás depois de deletar, a linha que removi tem volta, botão que limpa a importação, deletar um dia só.

**Antes** — **Apagar tudo** remove registros. Confira o mês e faça uma cópia do arquivo de dados antes.

Desde a 3.4.1 não existe mais o × para apagar um dia da tabela, para ninguém tirar um dia sem querer. Na tela de importação, **Apagar tudo**, com confirmação, apaga os registros do mês selecionado naquela sessão, sem apagar outros meses do arquivo. Confira o mês e faça uma cópia antes. Se acabou de apagar, use **Desfazer** quando aparecer. Fora dessa oportunidade, confira se tem uma cópia antes de fazer outras alterações.

## Entender o saldo e a previsão

<a id="saldo"></a>

### O que significam saldo, créditos e débitos?

**Termos de busca** — banco de horas, estou devendo, estou sobrando, saldo positivo, saldo negativo, total do mês, o que é o número grande, tenho horas a favor ou contra, quantas horas eu devo, quantas horas tenho de sobra, número do topo com sinal de menos, como entender o quadro do topo, estou no negativo esse mês, diferença entre crédito e débito, fiquei com horas negativas, o que quer dizer você está devendo, tempo a favor e tempo faltando, como sei se devo horas, onde vejo minhas horas acumuladas, quanto tenho guardado no banco.

**Crédito** é tempo a favor computado pelo Cartinhas. **Débito** é tempo que falta. O quadro do topo informa se o saldo do mês selecionado é positivo, negativo ou zero. O número grande é acompanhado pelo texto **Você está devendo** ou **Está sobrando**. Confira a lista de créditos e débitos e o resumo da tabela para identificar o dia que explica a diferença.

<a id="credito"></a>

### Por que nem toda hora a mais vira crédito?

**Termos de busca** — crédito irregular, passou de 2h, hora extra autorizada, HE, excedentes, dez minutos, trabalhei três horas a mais, fiquei até mais tarde e não somou, limite de duas horas por dia, hora extra não entrou no banco, por que cortou meu crédito, tolerância de minutos na batida, saí oito minutos depois conta, teto de crédito diário, horas acima do limite não somam, fiz serão e creditou pouco, hora extra paga conta no banco, máximo que posso acumular por dia, apareceu irregular no meu dia, trabalhei a mais e creditou menos, excedente não autorizado, hora a mais sem crédito no SRP, etiqueta sem crédito no dia, o srp não creditou meu dia, he não autorizada, créd ch, meu saldo está maior que o do srp, saldo diferente do relatório.

O Cartinhas desconta a hora extra autorizada identificada no relatório e soma até duas horas de crédito por dia ao saldo do banco. O que passa desse limite aparece como **crédito irregular**. Após os ajustes do dia, diferenças de até dez minutos com batidas podem entrar como tolerância.

Quando o relatório já traz a compensação do mês lançada (dias com **Créd. CH** ou **COMP. MENSAL**), **a hora a mais conta no seu saldo mesmo quando o SRP não creditou o dia** (e no dia marcado **EXCEDENTE NAO AUTORIZADO**), até 2 h por dia, porque a chefia aceita. Por isso o seu saldo pode ficar maior que o do SRP: a diferença é essa hora a mais. O SRP é a referência do registro.

<a id="intervalo"></a>

### Por que as horas trabalhadas ficaram menores que minha conta?

**Termos de busca** — desconto de intervalo, almoço de 30 minutos, jornada de 6h, descontou horário, almocei rápido e perdi tempo, fiz meia hora de almoço, tirou uma hora do meu dia, minha conta deu mais horas, horas trabalhadas não fecham com as minhas, o cartinhas comeu minutos meus, não fiz uma hora de intervalo, somei as batidas e deu diferente, pausa curta desconta do excedente, voltei cedo do almoço e descontou, por que diminuiu meu tempo trabalhado, trabalhei oito horas e mostra menos, intervalo menor que uma hora, calculou menos horas do que fiz.

O Cartinhas soma os pares de batidas e considera a jornada trazida pelo relatório. Quando as horas passaram da jornada e os intervalos somaram menos de uma hora, o cálculo pode descontar parte do excedente. Se o dia tem só duas batidas (sem almoço), a 1 h de intervalo que faltou também é descontada, desde que o dia fique com 6 h ou mais, como o SRP faz. Confira se há batida faltante, jornada específica, hora extra autorizada ou abono. Compare com o espelho do SRP antes de corrigir o ponto.

<a id="dia-fora"></a>

### Por que hoje ou um dia sem batidas não entrou no saldo?

**Termos de busca** — dia de hoje, futuro, falta, não contou, em aberto, dia sem relatório, hoje não aparece no saldo, bati a entrada e nada mudou, dia vazio vira débito, dia em branco conta como ausência, o dia corrente ficou de fora, dias da semana que vem aparecem vazios, linha vazia sem marcação nenhuma, faltei e não descontou, o saldo ignora o dia atual, dia que não veio no pdf, não bati nada nesse dia, por que hoje ficou de fora, dias que ainda não chegaram, amanhã já está na tabela vazio.

Dias futuros ficam fora do saldo realizado. Hoje, sem batidas ou com uma entrada em aberto, também fica fora. Um dia que o Cartinhas só colocou na tabela e que ainda não veio no relatório não vira falta só por estar vazio. Um dia útil já registrado sem batidas pode gerar débito, conforme o relatório e os abonos.

<a id="previsao"></a>

### Como ler a previsão até o fim do mês?

**Termos de busca** — até o fim do mês, meta diária, quantos minutos fazer, fechar o mês, zerar, quanto preciso fazer por dia, dá tempo de pagar as horas, média a recuperar por dia, quantos dias úteis ainda restam, cartão da estimativa do mês, como quitar o débito aos poucos, projeção para o resto do mês, vou conseguir pagar tudo esse mês, aviso que não dá para recuperar, quanto tempo extra fazer diariamente, dividir o que devo pelos dias, a estimativa do mês mudou sozinha, como terminar o mês sem dever, ritmo para recuperar as horas.

O cartão **Até o fim do mês** distribui o saldo atual pelos dias úteis que ainda faltam. Se você estiver devendo, informa uma média a recuperar por dia. A estimativa usa 8 horas como jornada de referência e muda se os dias futuros mudarem de tipo. Se precisar de mais de duas horas de crédito por dia, o cartão alerta que não dá para zerar só dessa forma.

<a id="hora-saida"></a>

### Como descobrir a que horas posso sair hoje?

**Termos de busca** — hora de saída, quanto falta para sair, usar batidas de hoje, jornada, meta, calcular, zerar o mês, que horas posso ir embora, até que horas preciso ficar, calculadora do horário de hoje, quero sair mais cedo hoje, simular meu horário de largar, cálculo do dia como funciona, posso bater o ponto agora, que horas termina meu expediente, sair com meia hora a favor, quando completo minhas oito horas, a simulação grava no ponto, descobrir horário de ir pra casa, cheguei tarde que horas saio, testar uma saída antes de bater.

**Passos**
1. Deixe selecionado o mês atual.
2. Em **Cálculo do dia**, digite entrada, saída e volta do almoço, ou clique em **Usar batidas de hoje**.
3. Deixe **Saída** em branco.
4. Em **Quero sair com saldo de**, escolha a meta, como `0:00` ou `+0:30`.

**Resultado esperado** — A calculadora mostra a hora de saída e o efeito no saldo do mês. Nada é gravado na tabela.

Selecione o mês atual e abra **Cálculo do dia**. Digite entrada, saída e volta do almoço, ou use **Usar batidas de hoje** se o dia já estiver na tabela. Confira a **Jornada** e deixe **Saída** em branco. Em **Quero sair com saldo de**, escolha a meta, como `0:00` ou `+0:30`. Leia a hora sugerida e o efeito mostrado para o dia. Se já souber a saída, preencha-a para simular o saldo. O cálculo não grava uma batida.

<a id="calculo-almoco"></a>

### E se eu ainda não tiver marcado o almoço?

**Termos de busca** — falta almoço, sem almoço, saída volta, calculadora vazia, ainda não almocei como simulo, a calculadora pede o par, preenchi só a ida do almoço, não vou almoçar hoje, campos do intervalo em branco na calculadora, calculadora considerou uma hora sozinha, não sei que horas volto do almoço, simular antes de sair para almoçar, deixar o intervalo vazio na simulação, calculadora reclamou do horário do almoço, só tenho a entrada por enquanto, cálculo sem a pausa do meio-dia, vou comer mais tarde hoje, aviso de intervalo na calculadora.

Deixe os dois campos de almoço vazios ou informe os dois quando souber. Se preencher só um, a calculadora pede o par. Em uma simulação acima da jornada sem almoço informado, o Cartinhas pode considerar uma hora de intervalo. Confira o aviso da tela e use os horários de fato registrados no ponto.

<a id="conferir-srp"></a>

### Por que o Cartinhas mostra algo diferente do SRP?

**Termos de busca** — conferência, não bate com o espelho, COMP MENSAL, compensação, atraso, saldo diferente do sistema oficial, os números não conferem com o srp, o pdf mostra outro valor, cartinhas ou srp quem está certo, cartinhas errou a conta, bater o cálculo com o relatório original, cartinhas e srp dão resultados distintos, o espelho diz outra quantidade de horas, no srp devo menos horas, valores não batem com o ponto oficial, checar se o cálculo está correto, confio no cartinhas ou no srp, o resultado ficou diferente do relatório, totais errados depois de importar vários meses.

Abra **Conferência com o relatório do SRP**, quando ela estiver disponível. Ela usa as batidas originais do relatório. O quadro principal também pode refletir edições feitas na tabela. Confira período, abonos, horas extras, batidas e compensações. Em importações parciais ou de vários meses, os totais gerais do PDF podem não servir para conferir um mês isolado. Use o SRP para decisões oficiais.

## Guardar e recuperar dados

<a id="conectar"></a>

### Como conectar o arquivo de dados?

**Termos de busca** — guardar num arquivo, salvar meus dados, como salvar, guardar meu ponto, salvar o ponto, gravar no arquivo, conectar cartinhas-dados.json, arquivo, navegador, permissão, escolher JSON, usar o arquivo que já tenho, criar um arquivo novo, onde ficam guardadas minhas informações, preciso clicar em salvar sempre, ligar o cartinhas ao json, o chrome pediu para editar arquivos, vincular meu arquivo pela primeira vez, mostrar onde está meu json, salva sozinho ou tenho de salvar, como abrir meu json no cartinhas, qual browser usar para gravar, começar um arquivo em branco, a gravação é automática.

**Passos**
1. Abra o Cartinhas no Chrome ou no Edge.
2. Em **Ponto**, abaixo do gráfico, clique em **Usar o arquivo que já tenho**. Para começar do zero, use **Criar um arquivo novo**.
3. Escolha o `cartinhas-dados.json` e autorize leitura e gravação.

**Resultado esperado** — O aviso abaixo do gráfico passa a indicar o arquivo. A partir daí, cada edição é gravada nele.

Abra no Chrome ou Edge. Em **Ponto**, logo abaixo do gráfico, clique em **Usar o arquivo que já tenho** para localizar seu `cartinhas-dados.json`. Para começar um arquivo do zero, use **Criar um arquivo novo**. Se o navegador pedir permissão, autorize a leitura e a gravação. Enquanto o arquivo estiver desconectado, a tela pode mostrar **Seus dados estão só neste navegador**. No uso normal com o arquivo conectado, a gravação acontece sem aviso a cada edição.

<a id="comparar-arquivo"></a>

### Qual opção escolho quando o arquivo e a tela têm dados diferentes?

**Termos de busca** — usar os do arquivo, gravar os da tela, dados diferentes, qual vale, escolher arquivo, cancelar troca, apareceu uma pergunta ao trocar de arquivo, no arquivo ou na tela, fico com qual das duas versões, medo de gravar por cima, a janela pede para decidir entre dois, sobrescrever o json com a tela, arquivo com mais meses que a tela, quadro mostrando arquivo versus tela, qual botão aperto na comparação, trazer o histórico do json escolhido, manter o que editei agora há pouco, tela mais nova que o json, duas contagens diferentes ao abrir o arquivo, posso desistir da troca de arquivo.

**Antes** — **Gravar os da tela no arquivo** escreve por cima do arquivo. Faça uma cópia do arquivo antes.

Compare **No arquivo** com **Na tela**. Para recuperar o histórico do arquivo escolhido, use **Usar os do arquivo**. Para gravar no arquivo o que você acabou de editar na tela, use **Gravar os da tela no arquivo**. Faça uma cópia do arquivo escolhido antes de gravar por cima dele. Se tiver dúvida sobre qual versão vale, clique em **Cancelar** e confirme onde está o histórico que você procura.

<a id="sumiram"></a>

### Meu saldo ou meus meses sumiram. Como encontro meus dados?

**Termos de busca** — meu saldo sumiu, perdi meus dados, sumiu tudo, tela vazia, sem dados, outro PC, não aparece, JSON errado, abri e está tudo zerado, cadê meus meses anteriores, desapareceu o histórico do ponto, o cartinhas abriu em branco, minhas horas evaporaram, ontem tinha tudo e hoje nada, troquei de perfil e ficou vazio, abri no edge e não tem nada, onde foram parar meus registros, o painel voltou sem nenhum mês, abri por outro atalho e zerou, limpei o histórico do navegador e zerou, achar o arquivo antigo na pasta, não encontro nada do que lancei.

Confira primeiro o mês e o caminho do HTML aberto. Veja também qual navegador e perfil você está usando. Se o Cartinhas informar que os dados estão só neste navegador, confira a conexão com o arquivo. Procure o arquivo anterior na pasta da instalação ou no local escolhido por você e faça uma cópia antes de reconectar.

<a id="reconectar"></a>

### O que fazer se aparecer “Voltar a guardar no arquivo” ou aviso de formato?

**Termos de busca** — não consegui gravar, só neste navegador, reconectar, selecionar arquivo, json inválido, sem permissão, o arquivo desconectou sozinho, parou de salvar no json, aviso de formato não reconhecido, o arquivo foi recusado, caiu a ligação com o arquivo, toda vez pede autorização de novo, mensagem dizendo que salvou no navegador, json corrompido não abre, escolhi um arquivo de outro programa, o botão reconectar mudou de nome, religar o arquivo depois de reabrir, deu erro ao ler meu json, perdeu o vínculo com o arquivo, os dados não estão indo pro arquivo.

**Antes** — Não apague nem sobrescreva um JSON recusado. Guarde-o e procure o original ou uma cópia.

Em **Voltar a guardar no arquivo** (nas versões anteriores, **Reconectar**), escolha o arquivo correto e conceda a permissão. Um JSON ilegível ou de outro programa deve ser recusado. Preserve esse arquivo e procure o original ou uma cópia do Cartinhas. Enquanto a página disser que salvou no navegador, confira o arquivo antes de trocar de perfil, limpar dados do navegador ou levar o Cartinhas para outro computador.

<a id="conflito"></a>

### Dois navegadores mostraram dados diferentes. O que faço?

**Termos de busca** — conflito de arquivo, dois PCs, usar só os meus, foi alterado em outro navegador, editei em duas janelas ao mesmo tempo, abri o cartinhas em duas abas, chrome e edge com números distintos, o mesmo dia mudou nos dois lugares, a página recarregou sozinha e mudou, mexi em casa e no trabalho, aviso de alteração feita em outro lugar, uso dois computadores com o mesmo json, qual das janelas fica valendo, arquivo aberto em duas máquinas, juntar alterações de duas janelas, o arquivo mudou enquanto eu editava, edições simultâneas no mesmo arquivo, notebook e desktop mostram coisas diferentes.

**Antes** — **usar só os meus** pode substituir informações do arquivo. Faça uma cópia antes.

A página pode recarregar o arquivo quando volta ao foco. Se ele mudou, o Cartinhas tenta conciliar alterações de dias diferentes. Se o mesmo dia mudou nos dois lugares, a tela explica o conflito. Faça uma cópia, compare os dois estados e leia o aviso antes de clicar em **usar só os meus**, pois a escolha recupera a versão local guardada e pode substituir informações do arquivo. Prefira concluir a edição numa janela antes de editar o mesmo dia em outra.

<a id="backup"></a>

### Como fazer backup e mudar de computador?

**Termos de busca** — cópia de segurança, backup, salvar uma cópia, pendrive, trocar PC, exportar JSON, levar o cartinhas para outra máquina, vão me dar outro notebook, duplicar o json em local seguro, fui transferido de unidade e agora, transportar meu histórico para casa, medo de perder tudo se formatar, garantir que nada se perca, copiar o json pelo explorador, vão trocar minha máquina, passar meus dados para o notebook, mudei de agência como levo, reserva dos meus dados, migrar o ponto para outra estação, guardar o json fora do computador.

**Passos**
1. Conecte o arquivo de dados e confira que o aviso indica o arquivo.
2. No Explorador do Windows, copie `cartinhas-dados.json` para um local protegido.
3. No outro computador, guarde a cópia numa pasta e conecte o Cartinhas a ela com **Usar o arquivo que já tenho**.

**Resultado esperado** — O outro computador mostra os mesmos meses e, nas edições que têm férias, o mesmo plano.

Depois de conectar e gravar os dados, copie `cartinhas-dados.json` pelo Explorador do Windows para um local protegido. Na outra máquina, guarde a cópia numa pasta conhecida e conecte a ela. Para as férias, você também pode usar **Configurações e cópia → Salvar cópia do plano**. O JSON principal carrega o ponto e, nas edições que o suportam, as férias. A cópia específica de férias guarda o plano.

## Programação de férias nas edições que mostram a aba

<a id="iniciar-ferias"></a>

### Como começar meu plano de férias?

**Termos de busca** — programação de férias, tirar férias, quero tirar férias, admissão, calcular os ciclos, férias pela primeira vez, onde fica a parte de férias, nunca usei a aba férias, por onde começo a planejar descanso, pede a data que entrei na empresa, para que serve cada aba de férias, planejar histórico e configurações para que servem, como abro o planejador de férias, preciso informar quando fui contratado, primeiros passos para programar o descanso, configurar minha uf e feriados locais, cliquei em férias e pede uma data, informar repouso semanal e jornada, como volto da tela de férias, montar minhas férias desde o início.

**Passos**
1. Clique em **Férias** no cabeçalho.
2. Informe a **Data de admissão** e clique em **Calcular os períodos**.
3. Escolha o **Período concessivo** no topo. Ele vale para as quatro abas, que seguem o caminho de quem programa: **Comparar datas** (pensar), **Planejar** (marcar), **Pedido à chefia** (o e-mail) e **Meus períodos** (acompanhar). A aba Férias abre em **Comparar datas**.
4. Em **Planejar**, clique em **Marcar período** para ir ao calendário.

**Resultado esperado** — O resumo do topo mostra os dias livres, planejados, aprovados e já tirados, e o calendário fica pronto para marcar.

Clique em **Férias** no cabeçalho. Para começar, informe a **Data de admissão** e clique em **Calcular os períodos**. Escolha o **Período concessivo** no topo. A aba abre em **Comparar datas**, com a **Dica de Ouro** e as dicas mês a mês. Em **Planejar**, clique em **Marcar período** para ir ao calendário. Em **Pedido à chefia**, o e-mail já vem com os períodos marcados: registre venda de dias, 13º e adiantamento e gere o rascunho. Em **Meus períodos**, confirme os períodos que vieram do SRP, acrescente férias já tiradas ou lance na tabela períodos aprovados. No botão **Configurações e cópia**, no topo, confira **Sua jornada e o seu calendário**, incluindo repouso semanal, UF e feriados da lotação. Nessa mesma aba ficam os dados do Populis e a cópia do plano. Clique em **Ponto** para voltar ao banco de horas.

<a id="numeros-ciclo"></a>

### O que significam os números no cartão das férias?

**Termos de busca** — direito, usufruído, vendido, aprovado, planejado, livre para planejar, zero dias, saldo do ciclo, quantos dias de férias ainda tenho, quantos dias me restam de férias, entender o quadro ao lado do calendário, o que é cada linha do cartão, quantos dias já gastei do ciclo, sobraram quantos dias de descanso, disponível para escolher novas datas, diz que não tenho mais dias, conta dos dias do ciclo, dias já tirados onde aparecem, não sobrou dia nenhum para escolher, resumo dos dias do ciclo, total de dias que posso tirar, quanto já usei das férias.

O resumo no topo da aba mostra os dias livres, planejados, aprovados e já tirados. O quadro completo fica em **Meus períodos**, no cartão do período; **Ver saldo completo**, no resumo, leva até ele. **Direito** é o total de dias do período aquisitivo, calculado pelas faltas de dia inteiro nos relatórios do SRP (CLT, art. 130). **Usufruído** são os dias já tirados e registrados. **Vendido (abono)** são os dias informados como vendidos. **Aprovado** são os dias que você confirmou no Populis e registrou como aprovados. **Planejado** são os dias marcados no Cartinhas que ainda estão no plano. **Livre para planejar** indica quantos dias sobraram para escolher novas datas. Se estiver em zero, confira a lista **Períodos de férias** antes de procurar mais datas.

<a id="ciclos"></a>

### O que são período aquisitivo e concessivo?

**Termos de busca** — ciclo, ganhei férias, vence quando, período para tirar, aquisitivo no Populis, quando passo a ter férias, até quando posso gozar as férias, as datas do ciclo estão erradas, corrigir a data de admissão, coloquei a admissão errada, o populis mostra outro início, de quando a quando vale meu ciclo, tempo de casa para ter férias, janela para usar os dias, um ano trabalhado gera férias, confira com o populis onde fica, o cartinhas estimou meu período errado, acertar o começo do aquisitivo, digitei a contratação errada como mudo.

**Aquisitivo** é o período em que você ganha o direito aos dias. **Concessivo** é a janela em que você deve tirar essas férias. O Cartinhas estima os períodos aquisitivos a partir da admissão. Se o Populis informar outro início, vá a **Configurações e cópia** e abra **Confira com o Populis**. Se a data de admissão estiver errada, clique em **Corrigir a admissão** nessa mesma seção. Leia o comparativo na janela de confirmação quando já houver períodos registrados.

<a id="saldo-provisorio"></a>

### Por que meu saldo de férias aparece provisório?

**Termos de busca** — saldo provisório, direito presumido, 30 dias, abono não informado, não viável, saldo das férias ainda não é definitivo, falta confirmar meu direito de férias, por que aparece provisório nas férias, o que falta informar no ciclo, tirar o provisório do saldo de férias, não informei quantos dias vendi, o cartinhas supôs meus dias de direito, saldo de férias não confirmado, confirmar que já conferi os períodos, número de dias de férias incerto, dá para simular sem confirmar tudo, saldo de férias pode estar errado, como deixar o saldo de férias definitivo, meu direito não é de trinta dias.

**Passos**
1. Em **Férias → Meus períodos**, abra **Saldo provisório** no cartão do período.
2. Leia o que falta e confira **Dias vendidos (abono)** em **Direito, abono e fracionamento**.
3. Mais abaixo, no **Histórico de férias**, confira **Férias achadas no histórico**.

Em **Meus períodos**, abra **Saldo provisório** para ver o que falta. Confira **Dias vendidos (abono)** dentro de **Direito, abono e fracionamento**. No **Histórico de férias**, na mesma aba, veja **Férias achadas no histórico**. Quando houver a opção de confirmar que você já conferiu os períodos, marque somente depois de verificar. A tela permite simular com as informações disponíveis.

<a id="historico"></a>

### Como confirmar férias antigas ou incluir um período que falta?

**Termos de busca** — férias achadas no histórico, usufruído, confirmar ciclo, férias antigas, relatório, férias que já tirei não aparecem, cadastrar férias de anos anteriores, acrescentar férias já tiradas, colocar na mão um período passado, esqueci de registrar férias do ano passado, de qual ciclo são essas férias, o cartinhas achou férias no meu espelho, férias gozadas faltando no histórico, sugestão de ciclo veio errada, marcar esse período como já tirado, informar férias que tirei antes, faltou um período no meu histórico, férias do srp caíram no ciclo errado, confirmar período que veio do srp.

**Passos**
1. Em **Férias**, abra **Meus períodos**.
2. Clique em **Acrescentar férias já tiradas**.
3. Informe o primeiro dia, o último e o período aquisitivo, e clique em **Acrescentar**.

**Resultado esperado** — O período aparece no período aquisitivo como usufruído e o **Livre para planejar** diminui.

Em **Meus períodos**, encontre o cartão **Férias achadas no histórico**. Escolha **De qual período aquisitivo são?** e confirme. A sugestão pela data pode divergir do período aquisitivo real. Se já houver o mesmo período no plano, a tela pode oferecer **Marcar esse período como usufruído**. Se as datas coincidirem só em parte, confira as alternativas. Para registrar um período manualmente, clique em **Acrescentar férias já tiradas**, informe o primeiro dia, o último e o período aquisitivo e confirme com **Acrescentar**.

<a id="periodos-sobrepostos"></a>

### O que fazer se o Cartinhas mostrar “Períodos sobrepostos”?

**Termos de busca** — férias duplicadas, período repetido, dias em comum, duas vezes, sobreposição, saldo provisório, mesmas datas em dois ciclos, férias registradas em dobro, datas de férias se cruzam, período encavalado com outro, cadastrei as mesmas férias de novo, dias contados em dobro nas férias, dois registros com as mesmas datas, férias aparecem repetidas no histórico, apagar registro de férias repetido, desfazer a confirmação de um período, um período está por cima do outro, registro de férias em duplicidade, datas coincidem entre dois ciclos, qual registro de férias vale.

Abra **Meus períodos** e localize os períodos aquisitivos e as datas citados no aviso. Dentro de um mesmo período aquisitivo, os dias em comum contam uma vez. Se dois períodos aquisitivos tiverem registros sobrepostos, os mesmos dias podem entrar nas duas contas e os saldos ficam provisórios. Confira no Populis qual registro vale. Na linha que precisar corrigir, use **Apagar** ou **Desfazer a confirmação**, conforme as opções que aparecem. Confira o aviso antes de confirmar.

<a id="calendario"></a>

### Como marcar um período de férias no calendário?

**Termos de busca** — primeiro dia, último dia, dezembro janeiro, marcar no mês, cancelar, como marco cinco dias no cartinhas, marcar só cinco dias, digitar a quantidade de dias, onde escrevo quantos dias quero, não tem onde escrever os dias, campo quantidade de dias, informar o número de dias das férias, marcar 10 dias no calendário, como lanço minhas férias no calendário, onde escolho as datas das férias, marcar período, como escolher as datas das férias, selecionar os dias no calendário, férias começando num mês e terminando noutro, setas para passar o mês, cliquei no dia errado do calendário, recomeçar a seleção das datas, férias que viram o ano, sábado e domingo contam nas férias, feriado no meio das férias conta, onde clico para marcar período, não consigo marcar a data final, escolhi o início e não sei terminar, marcar férias de um mês para outro, as férias contam em dias corridos.

**Passos**
1. Em **Férias → Planejar**, escolha o **Período concessivo** no topo.
2. Em **Escolha as datas**, digite em **Quantidade de dias** quantos dias quer tirar, como `5`, `10` ou `15`.
3. Clique em **Marcar** numa das melhores datas da lista, ou clique num dia do calendário para estudar outro início.
4. Com o início escolhido no calendário, confira os dias destacados e clique em **Marcar estes dias**.

**Resultado esperado** — O período aparece em **Períodos de férias** como **Planejado** e o **Livre para planejar** diminui. Se as datas forem recusadas, a tela mostra o motivo e, quando couber, **Concordo em dividir** ou **Vou vender N dias**.

O calendário mostra dois meses lado a lado, o mês e o seguinte; as setas ‹ › andam um mês. A quantidade vai de 1 a 30 dias corridos: fins de semana e feriados dentro do período contam. Se ela passar dos dias livres do período aquisitivo, o Cartinhas avisa quantos você tem e não marca. Com um número fora disso no campo (como 31, 0 ou 2,5), clicar no calendário não marca nada: corrija o número, ou apague o campo para marcar pelo primeiro e pelo último dia. Sem o primeiro dia, ele mostra as melhores datas de cada mês (veja **Não sei o primeiro dia. Como vejo as melhores datas?**). Também dá para marcar só pelo calendário: clique em **Marcar período**, depois no primeiro dia e no último. Use as setas para mudar de mês sem perder a primeira data. Para recomeçar, use **cancelar** ou **Esc**. Se aparecer um pedido de concordância para dividir as férias, procure **Concordo em dividir as férias deste período aquisitivo** na seção **Direito, abono e fracionamento**. Quando as datas forem aceitas, o período aparece como **Planejado**. Fins de semana e feriados dentro do bloco contam como dias corridos.

<a id="apagar-periodo"></a>

### Como desmarcar ou apagar um período de férias que tem datas?

**Termos de busca** — apagar período de férias, desmarcar férias, tirar as férias marcadas, excluir período planejado, remover datas do calendário, cancelar as férias que marquei, errei as datas das férias, quero desfazer a marcação, limpar o período planejado, marquei errado no calendário, apagar férias planejadas, como desmarco um período, eliminar período de férias, retirar as férias do plano, desistir das datas marcadas.

**Antes** — Período **aprovado** ou **lançado na tabela** tem registro no Populis ou no ponto. Confira lá antes de apagar e, se ele foi lançado, use primeiro **Desfazer o lançamento** em **Meus períodos**.

**Passos**
1. Em **Férias**, escolha o **Período concessivo** no topo e abra **Meus períodos**.
2. No cartão do período, em **Períodos de férias**, ache a linha com as datas.
3. Clique em **Apagar**. Uma programação (planejado) sai na hora.
4. Se o período for aprovado ou usufruído, clique também em **Confirmar: apagar**.

**Resultado esperado** — A linha sai de **Períodos de férias** e o **Livre para planejar** aumenta. Logo depois de marcar no calendário, **Desmarcar este período** faz o mesmo. No **Histórico de férias**, na mesma aba, as programações também aparecem, com **Apagar** em cada uma e **Limpar as programações**, que apaga de uma vez só o que está planejado.

Só os períodos listados em **Períodos de férias** têm datas. Os números do cartão, como **Direito** e **Livre para planejar**, não são marcações e não se apagam por aqui.

<a id="corrigir-direito"></a>

### De onde vem o número do Direito do período aquisitivo?

**Termos de busca** — de onde vem o direito, por que aparece 12 dias, direito calculado, direito errado, mudar o direito, corrigir os dias de direito, tenho menos dias de férias, direito de 12 dias, direito de 24 dias, faltas reduziram minhas férias, direito presumido, direito informado, alterar o total de dias do ciclo, o ciclo mostra 30 mas tenho menos, trocar dias de direito, dias de direito no cartão, consertar o total de férias.

**Passos**
1. Em **Férias**, escolha o **Período concessivo** no topo e abra **Meus períodos**.
2. No cartão do período, abra **Direito, abono e fracionamento**.
3. Leia a conta: quantas faltas de dia inteiro entraram e em que dias.

**Resultado esperado** — Você vê o direito calculado e as faltas que o reduziram. Se uma falta estiver errada, corrija o dia na tabela do ponto: importe o relatório do mês de novo ou preencha o **Abono** do dia que foi justificado.

**Direito** é o total de dias do período aquisitivo, e não uma marcação no calendário. O Cartinhas calcula esse número pela CLT (art. 130), com as faltas do período aquisitivo nos relatórios do SRP: até 5 faltas, 30 dias; de 6 a 14, 24; de 15 a 23, 18; de 24 a 32, 12. Só conta como falta o dia útil inteiro, sem nenhuma batida, com falta no relatório e sem abono nem afastamento; atraso e saída antecipada não contam. Não há mais um campo para escolher o direito à mão.

<a id="tirar-dias-marcados"></a>

### Os dias de férias aparecem marcados. Como tiro?

**Termos de busca** — os 12 dias estão marcados como tirar, como eliminar os dias de férias marcados, tirar os dias marcados, apagar os dias de férias que aparecem, os dias continuam marcados, zerar os dias do ciclo, sumir com os dias de férias, como limpo os dias de férias, os dias de férias não saem, quero tirar os dias do cartão, eliminar os 12 dias, tirar dias que aparecem nas férias.

**Escolhas** — Quero conferir meus dias livres → #numeros-ciclo; Quero entender o número do direito → #corrigir-direito; Quero apagar um período que tem datas → #apagar-periodo

Depende de onde os dias aparecem. **Direito** é o total do período aquisitivo e **Livre para planejar** são dias ainda sem datas: nenhum dos dois é uma marcação. Só a lista **Períodos de férias** tem períodos com datas, e só eles podem ser apagados. Confira os números das suas férias abaixo e escolha o que você quer fazer.

<a id="cinco-dias"></a>

### Posso tirar só cinco dias de férias?

**Termos de busca** — posso tirar 5 dias de férias, posso tirar cinco dias, dá para tirar só 5 dias, férias de cinco dias, férias de 5 dias, tirar uma semana de férias, tirar poucos dias de férias, posso tirar 10 dias, férias curtas, só alguns dias de férias, menos de 14 dias de férias, tirar férias picadas.

**Escolhas** — Como marcar no calendário → #calendario; O que a regra permite → #norma-fracionar

Você quer saber como marcar os dias no Cartinhas ou o que a regra permite? Escolha uma das opções.

<a id="melhores-datas"></a>

### Não sei o primeiro dia. Como vejo as melhores datas?

**Termos de busca** — não sei o primeiro dia, melhores datas, quando é melhor tirar férias, sugestão de datas para as férias, qual o melhor mês para tirar férias, quero tirar 10 dias quando, mostrar as melhores datas, o sistema escolhe as datas, datas que rendem mais descanso, melhor período para 15 dias, onde vejo as melhores datas, quero digitar só a quantidade, quantos dias quero tirar e ele mostra, avisa que não tenho dias suficientes, quantidade maior que o saldo.

**Passos**
1. Em **Férias → Planejar**, escolha o **Período concessivo** no topo.
2. Em **Quantidade de dias**, digite quantos dias quer tirar.
3. Veja a lista com a melhor data de cada mês do período aquisitivo. A marcada como **a melhor** é a que rende mais descanso.
4. Clique em **Marcar** na linha escolhida.

**Resultado esperado** — O período aparece em **Períodos de férias** como **Planejado**. Você pode marcar só uma parte, como 6 dias, e o resto em outra data. Com menos dias que o saldo, a lista aparece na hora e avisa que marcar divide as férias: o **Marcar** registra a sua concordância em dividir (CLT, art. 134 §1º). Se a quantidade passar dos dias livres, o Cartinhas avisa quantos você tem.

A lista usa a mesma conta das **Dicas mês a mês**: para cada mês, o período que começa nele e deixa mais dias seguidos fora, contando fins de semana e feriados colados. Em **O que pesa mais**, nas dicas, dá para trocar para mais dias úteis poupados. Com a quantidade digitada, clicar num dia do calendário mostra os dias a partir dele e diz se podem ser marcados; clique em outros dias para comparar. Ver a lista e clicar nos dias não grava nada nem apaga a quantidade; só o **Marcar** grava.

<a id="dica-de-ouro"></a>

### O que é a Dica de Ouro?

**Termos de busca** — dica de ouro, melhor combinação de férias, como aproveitar melhor as férias, ficar mais dias fora, emendar feriado com férias, vale a pena vender dez dias, dividir em dois ou três períodos qual rende mais, comparar vender ou não vender, quantos dias fico fora, melhor jeito de tirar 30 dias, combinação que rende mais, motor de combinações, todas as possibilidades de férias, usar menos dias e descansar mais.

**Passos**
1. Em **Férias**, escolha o **Período concessivo** no topo e abra **Comparar datas**.
2. No card **Dica de Ouro**, confira a linha **Você tem N dias a tirar**: ela mostra o direito e o que já foi tirado, aprovado, planejado ou vendido.
3. Responda à pergunta **1. Vai vender dias de férias?**: não, sim ou tanto faz.
4. Responda à pergunta **2. Como quer tirar os dias?**: de uma vez, dividir em 2 ou em 3 períodos, ou tanto faz.
5. Clique em **Calcular a Dica de Ouro**, leia o destaque e compare as outras combinações na tabela.
6. Se quiser, clique em **Marcar estas datas** ou em **Marcar** na linha de outra combinação.

**Resultado esperado** — O card mostra o cenário que rende mais dias fora por dia de férias, com as datas de cada período, e a tabela com as outras combinações das suas respostas. Responder e calcular não gravam nada. Marcar leva a tela de volta a **Planejar**, com o calendário e a confirmação, cria os períodos como **Planejado**, registra a concordância em dividir quando há mais de um período e, no cenário de venda, os dias vendidos.

O Cartinhas testa todas as combinações dos dias que você tem a tirar: de uma vez, em dois ou em três períodos, sem vender dias e vendendo um terço do direito. Para cada cenário, acha as datas que deixam você mais tempo fora, respeitando o dia de início, o mínimo de 14 e de 5 dias e o intervalo entre os períodos. "Dias fora" soma os dias de férias com os fins de semana e feriados colados antes e depois; o que fica entre dois períodos conta uma vez só. A dica de ouro é o cenário com mais dias fora para cada dia de férias, entre os que combinam com as suas duas respostas. O card lê o plano antes de perguntar: se a venda de dias não cabe mais (já foi informada, o prazo do pedido passou, não sobrariam dias ou a conta não fecha com os períodos já registrados), a pergunta 1 some e o card diz o motivo; na pergunta 2 só aparecem as divisões que ainda fecham nas regras, e quando só resta uma ela já vem escolhida. Com venda de dias, o máximo é de dois períodos. Trocar uma resposta refaz a conta na hora. Com dias já vendidos, os cenários aparecem como **10 dias já vendidos · sem venda adicional** (com o número que você informou). Vender dias troca descanso por dinheiro: a comparação é só de tempo fora.

<a id="iniciar-ferias-dia"></a>

### Em que dia da semana posso começar as férias?

**Termos de busca** — iniciar férias, começar férias, quinta, quinta-feira, sexta, sexta-feira, dia da semana, dois dias antes, feriado, repouso semanal, DSR, data bloqueada, não deixa marcar, posso começar numa quinta, começar na sexta, dia de início, início das férias, testar uma data.

Pela CLT (art. 134 §3º) e pelo MANPES 19/1/8 (item 3.3.3.1), as férias não podem começar nos dois dias antes de um feriado ou do repouso semanal. Com o repouso no domingo, isso impede a sexta e o sábado. O Cartinhas também não deixa começar no próprio feriado ou no dia de repouso. Por padrão, o início vale de segunda a quinta. Se quiser a leitura mais restrita, de segunda a quarta, troque **Dia de início das férias** em **Configurações e cópia**, na aba Férias. Ali também ficam os dias que você trabalha, o repouso semanal, a UF e os feriados locais, que mudam o resultado. Para conferir uma data sem marcar nada, use **Testar uma data agora**.

<a id="dica"></a>

### O que significam as dicas e a melhor combinação?

**Termos de busca** — melhor combinação do ciclo, dicas mês a mês, dias úteis poupados, descanso seguido, marcar estas, qual a melhor época para tirar férias, sugestão de datas para as férias, emendar férias com feriado, aproveitar feriadão nas férias, o cartinhas sugere datas para mim, qual mês rende mais descanso, o que pesa mais nas dicas, ficar mais dias seguidos fora, gastar menos dias de férias, recomendação de quando sair de férias, datas que rendem mais folga, aceitar a proposta de datas, férias coladas no fim de semana, comparar opções de datas.

**Passos**
1. Em **Férias**, abra **Comparar datas** e vá a **Dicas mês a mês**, abaixo da **Dica de Ouro**.
2. Em **O que pesa mais**, escolha o critério.
3. Revise a proposta antes de clicar em **Marcar estas**.

Em **Comparar datas**, veja **Dicas mês a mês**, abaixo da **Dica de Ouro**; o botão **Melhor combinação** fica no mesmo quadro. As dicas comparam opções para o período aquisitivo e a duração escolhidos. Em **O que pesa mais**, escolha entre **mais dias seguidos fora** e **mais dias úteis poupados por dia de férias**. Descanso seguido inclui folgas e feriados grudados nas bordas. Dias úteis poupados são os que seriam de trabalho dentro do período. **Melhor combinação** tenta distribuir os dias restantes. Revise a proposta antes de clicar em **Marcar estas**.

<a id="fracionar"></a>

### Como dividir as férias em dois ou três períodos?

**Termos de busca** — fracionar, fracionamento, 14 5, 12 dias, saldo restante, não cabe, posso partir as férias em pedaços, tirar férias em duas etapas, quebrar as férias em três partes, mínimo de dias de cada parte, intervalo entre um período e outro, quanto tempo esperar entre as férias, tirar quinze dias agora e quinze depois, o cartinhas recusou minha divisão, quantos pedaços posso tirar, vendi dias e quero dois períodos, tirar os trinta dias de uma vez, menor período de férias permitido, separar as férias em blocos, vinte dias entre os blocos.

**Passos**
1. Em **Férias**, escolha o **Período concessivo** no topo e abra **Meus períodos**.
2. Abra **Direito, abono e fracionamento** no cartão do período.
3. Marque **Concordo em dividir as férias deste período aquisitivo**.
4. Em **Planejar**, marque cada bloco pela **Quantidade de dias**, ou com dois cliques no calendário.

**Resultado esperado** — Cada bloco aparece em **Períodos de férias**. Uma combinação que não fecha é recusada com o motivo.

Em **Meus períodos**, abra **Direito, abono e fracionamento** e marque **Concordo em dividir as férias deste período aquisitivo**. Na validação do Cartinhas, a divisão usa até três blocos, com um de pelo menos 14 dias, os demais de pelo menos 5 e **20 dias inteiros entre os blocos** (se um acaba em 13/01, o próximo pode começar a partir de 03/02). Com venda de dias confirmada em **Dias vendidos (abono)**, o máximo cai para **dois blocos**. Essas duas regras internas vêm do MANPES pelo cotejo do Copilot dos Correios e aparecem na tela como “a confirmar”. O restante tem de caber nas datas disponíveis. Para tirar todo o saldo de uma vez, escolha um único bloco, inclusive quando o seu direito é menor. Confira o motivo mostrado se uma opção for recusada.

<a id="aprovar"></a>

### O que muda quando clico em “Aprovado no Populis”?

**Termos de busca** — aprovado, confirmar férias, planejado, gestor, aprovação, soltar escala, meu chefe autorizou as férias, chefe liberou minhas férias e agora, botão aprovado no populis faz o quê, férias deferidas pela chefia, minhas férias foram homologadas, já saiu a autorização das férias, o período foi parar no histórico, informar que as datas foram aceitas, registrar que a chefia aprovou, supervisor confirmou as datas, férias liberadas o que faço agora, oficializar as datas no cartinhas, o populis aceitou meu período, passar o período para aprovado.

**Passos**
1. Em **Férias**, escolha o **Período concessivo** no topo e abra **Meus períodos**.
2. No cartão do período, em **Períodos de férias**, ache a linha do período.
3. Depois de conferir a aprovação no Populis, clique em **Aprovado no Populis**.

**Resultado esperado** — O período vai para o **Histórico de férias**, em **Meus períodos**, como aprovado. O banco de horas só muda quando você usar **Lançar na tabela**.

Em **Meus períodos**, com o período concessivo certo escolhido no topo, encontre a linha em **Períodos de férias**. Depois de conferir a aprovação das datas pelo gestor, clique em **Aprovado no Populis**. O registro vai para o **Histórico de férias**, em **Meus períodos**, como aprovado. Para aplicar as férias ao banco de horas, use a ação separada **Lançar na tabela** em **Meus períodos**.

<a id="avisos-basicos"></a>

### Onde vejo prazos de férias? Os 40 dias aparecem como quê?

**Termos de busca** — agendar férias, 40 dias, aviso de férias, prazo correndo, vencimento, excepcional, com quanta antecedência peço férias, antecedência mínima para pedir férias, pedi férias em cima da hora, quarenta dias antes do início, férias daqui a um mês dá tempo, alerta de prazo no cartão do ciclo, não tenho tempo suficiente de antecedência, férias muito próximas o que fazer, quantos dias antes devo solicitar, marquei férias para semana que vem, falar com gestão de pessoas sobre prazo, período planejado com alerta de antecedência, férias marcadas com pouca antecedência, tarde demais para pedir férias.

Na aba de férias, a faixa fixa no topo mostra a contagem do período aquisitivo, e os cartões do período aquisitivo e a lista de períodos mostram os avisos de prazo do aquisitivo ou concessivo e de antecedência para períodos planejados ou aprovados. O Cartinhas usa a referência administrativa de 40 dias como aviso, não como aprovação. Sem tempo suficiente, confira com o gestor ou Gestão de Pessoas. O aviso de férias de 30 dias e a contagem para o Populis são assuntos separados.

<a id="lancar"></a>

### Como lançar férias aprovadas na tabela do ponto?

**Termos de busca** — lançar na tabela, aplicar férias, mês futuro, mexe no saldo, prévia, férias aprovadas não aparecem no ponto, passar férias para o banco de horas, jogar o período aprovado no ponto, o ponto ficou devendo nas férias, estou de férias e apareceu débito, dias de férias contando como falta, levar as férias do histórico ao ponto, escolher quais dias lançar, dias vieram desmarcados no lançamento, colocar o período inteiro no ponto, férias não entraram no banco de horas, efeito das férias em cada mês, bati ponto num dia das férias, registrar as férias aprovadas no ponto.

**Antes** — Lançar muda o tipo dos dias selecionados na tabela do ponto e altera o saldo.

**Passos**
1. Em **Férias → Meus períodos**, ache o período aprovado e clique em **Lançar na tabela**.
2. Confira a prévia e o efeito por mês.
3. Deixe marcados só os dias que quer lançar e clique em **Lançar**.

**Resultado esperado** — Os dias escolhidos ficam como **Férias** na tabela do ponto.

Em **Meus períodos**, abra **Lançar na tabela** no período aprovado. Confira a prévia e o efeito por mês. Dias úteis com batidas ou correções vêm desmarcados por padrão. Mantenha a seleção só nos dias que quer lançar e clique em **Lançar**. A ação muda o tipo dos dias selecionados na tabela. Fins de semana e feriados não ganham outra marcação só por fazerem parte do período.

<a id="desfazer-lancamento"></a>

### Como desfazer ou resolver uma divergência com o SRP?

**Termos de busca** — desfazer o lançamento, conflito, dias mudaram, lançamento errado, reimportação, lancei as férias no período errado, tirar as férias da tabela do ponto, voltar os dias ao tipo anterior, cancelar férias que joguei no ponto, as férias mudaram depois de lançadas, manter estes dias como estão agora, voltar o tipo ao de antes, reverter o que lancei no ponto, minhas férias foram canceladas e já lancei, srp diferente das férias que lancei, lancei férias sem querer, remover as férias lançadas, importei o espelho depois de lançar férias, arrependi do lançamento das férias.

**Passos**
1. Em **Férias → Meus períodos**, ache o período lançado.
2. Clique em **Desfazer o lançamento**.
3. Se a tela comparar os dias, escolha **Manter estes dias como estão agora** ou **Voltar o tipo ao de antes, mantendo as edições**.

Em **Meus períodos**, encontre o período lançado e clique em **Desfazer o lançamento**. Dias que continuam como ficaram no lançamento podem voltar ao tipo anterior. Se algum já mudou, confira a comparação. A tela oferece **Manter estes dias como estão agora** ou **Voltar o tipo ao de antes, mantendo as edições**. As batidas e os registros trazidos pelo SRP continuam sendo referência.

<a id="copia-ferias"></a>

### Como salvar ou restaurar só as férias?

**Termos de busca** — salvar cópia do plano, restaurar de uma cópia, cartinhas-ferias-copia.json, recuperar férias, perdi plano, meu plano de férias desapareceu, guardar só o planejamento das férias, backup só das férias, trazer de volta o plano de férias, as férias zeraram depois de atualizar, levar minhas férias para outra máquina, arquivo com o plano de férias, carregar um plano de férias salvo, onde fica o botão restaurar, apaguei meu planejamento de férias, pediu admissão mas eu já tinha plano, apareceram duas cópias para escolher, exportar o planejamento das férias, sumiram os períodos que planejei.

**Antes** — **Restaurar de uma cópia** troca o plano aberto pelo da cópia. Salve antes uma cópia do plano atual.

**Passos**
1. Em **Férias**, abra **Configurações e cópia**.
2. Para guardar, clique em **Salvar cópia do plano**.
3. Para recuperar, clique em **Restaurar de uma cópia** e escolha o arquivo.

**Resultado esperado** — Ao salvar, o navegador baixa `cartinhas-ferias-copia.json`. Ao restaurar, o plano da cópia aparece em **Planejar**.

Em **Configurações e cópia**, use **Salvar cópia do plano** para gerar `cartinhas-ferias-copia.json`. Para recuperar, clique em **Restaurar de uma cópia** e selecione o arquivo. O mesmo botão também aparece na tela que pede a admissão, antes de abrir um plano. Compare origem e revisão quando o Cartinhas oferecer duas cópias. A cópia de férias contém os dados do plano.

## Opções de férias e e-mail para o chefe

<a id="abono-pecuniario"></a>

### O que é vender dias de férias?

**Termos de busca** — abono, abono pecuniário, vender férias, vender dez dias, dinheiro de férias, 1/3 dos dias, trocar dias de descanso por pagamento, receber em vez de descansar, converter férias em grana, quantos dias posso vender, vendi dias e sobraram quantos, onde informo os dias vendidos, abrir mão de dez dias de descanso, ficar com vinte dias e receber dez, pecúnia das férias, anotar que pretendo vender dias, prazo para pedir a venda de dias, os dois abonos são a mesma coisa, empresa paga dias que eu não tirar, receber dez dias em dinheiro.

É converter parte dos dias de descanso em pagamento. Exemplo: com 30 dias de direito, converter 10 deixa 20 dias para descansar. Em **Meus períodos**, **Dias vendidos (abono)** informa os dias ao cálculo do período aquisitivo, e o painel **Opções e direitos**, na aba **Pedido à chefia**, anota se você pretende vender. A venda é de um terço do direito (10 dias para quem tem 30); vender menos depende de confirmação com a Gestão de Pessoas, e o Cartinhas não oferece. Confira no canal oficial se pode solicitar e até quando. O abono pecuniário é diferente do abono de horas no ponto e do adicional constitucional de um terço.

<a id="contagem"></a>

### Onde está “Você tem N dias para marcar suas férias”?

**Termos de busca** — contagem permanente, aviso mensal, cinco dias, 10 dias, Populis marca sozinho, falta quanto, quanto tempo tenho para escolher as férias, faixa no topo das férias, lembrete para marcar as férias, o aviso aparece todo dia, de onde vem esse prazo estimado, pelo cenário estimado o que é, informar a data limite do populis, programação automática está chegando, vão escolher as férias por mim, o lembrete das férias parou de aparecer, cartão de urgência nas férias, entenda o prazo deste ciclo, passou o prazo de escolher as férias, contador de dias das férias.

É a faixa fixa no topo de **Programação de Férias**. Ela conta pelo **Prazo para escolher as férias** que você informa em **Configurações e cópia**, em **Datas do Populis, se você souber**. Sem essa data, mostra uma estimativa pelo prazo ordinário, com a frase “Pelo cenário estimado”. Abra **Entenda o prazo destas férias** para ver os detalhes. Os lembretes aparecem dentro do Cartinhas uma vez por mês e, nos últimos 30 dias, a cada 5 dias. Eles se atualizam na virada do dia e aparecem uma vez ao dia. Os cartões de urgência ficam abaixo da faixa e avisam quando o prazo passou, quando o saldo corre o risco de vencer ou quando a **Programação automática prevista** está chegando. Os avisos somem quando as férias do período aquisitivo estão aprovadas, usufruídas ou vendidas. Aí a faixa também sai: no resumo do topo fica só uma linha verde, “Suas férias deste período aquisitivo estão programadas”.

<a id="email-chefe"></a>

### Onde fica “Preparar e-mail para o chefe”?

**Termos de busca** — email, e-mail, gestor, solicitação, mandar férias, ticar opções, como você quer marcar, escrever mensagem pedindo as férias, modelo de pedido de férias, texto pronto para o gerente, como aviso meu superior das datas, gerar rascunho do pedido, copiar o texto e colar no outlook, o cartinhas envia o pedido sozinho, trocar o nome na assinatura, mudei as datas e o texto desatualizou, gerar de novo ou manter meu texto, pedir orientação antes de escolher datas, carta para o chefe sobre as férias, redigir o pedido de férias, comunicar as férias por escrito.

**Passos**
1. Em **Férias**, abra a aba **Pedido à chefia**. O e-mail já está lá, com os períodos que você marcou.
2. Confira e tique as opções em **Como você quer marcar suas férias?**.
3. Clique em **Gerar rascunho** e depois em **Copiar e-mail**.
4. Cole no seu e-mail, troque [Nome] pela sua assinatura e revise antes de enviar.

**Resultado esperado** — O Cartinhas monta o assunto e o texto. Ele não envia nada.

O e-mail fica dentro da aba **Pedido à chefia** e já chega preenchido: os períodos planejados e aprovados que ainda não passaram vêm marcados, e venda de dias, 13º e adiantamento vêm do painel **Opções e direitos**. Enquanto você não mexe nele, ele acompanha o plano; depois de mexer, períodos marcados mais tarde entram marcados e as suas escolhas ficam. **Recomeçar com os dados do plano** desfaz as mudanças. Cada período aquisitivo tem o seu e-mail: ao trocar o **Período concessivo** no topo e voltar, as escolhas e o texto editado continuam lá enquanto a página estiver aberta. Na venda de dias, o e-mail oferece o mesmo que **Dias vendidos (abono)**: um terço do direito; um número antigo diferente aparece como "a confirmar", e o rascunho pede a confirmação. Em **Meus períodos**, **Preparar e-mail** na linha de um período leva à aba com só aquele período marcado. Os cartões de prazo urgente também levam até lá. Em **Como você quer marcar suas férias?**, tique as opções e leia a explicação ao lado de cada uma. Se ainda estiver escolhendo as datas, gere um pedido de orientação sem selecionar períodos. **Gerar rascunho** monta o assunto e o texto em três blocos numerados (o período, o que você está pedindo, com SIM, NÃO ou A DECIDIR em cada item, e o que pede para confirmar), que você pode editar. Use **Copiar e-mail**, cole no seu e-mail, troque [Nome] pela sua assinatura, preencha o endereço do gestor e revise antes de enviar. Se mudar uma escolha depois de gerar, clique em **Gerar de novo** para atualizar o texto ou em **Manter o meu texto** se já fez o ajuste à mão. A aprovação das datas e o lançamento no ponto continuam em seus próprios passos.

<a id="decimo"></a>

### O que é receber o 13º nas férias?

**Termos de busca** — 13 salário, décimo terceiro, 50%, primeira parcela, antecipação, acerto, receber metade do décimo nas férias, pegar o 13º quando sair de férias, gratificação natalina nas férias, dinheiro do natal nas férias, quero o décimo junto das férias, o 13º vem menor em dezembro, posso pedir o 13º em dois períodos, cancelar o pedido do 13º, quanto vem do 13º nas férias, o cartinhas confirma meu pedido de 13º, metade do 13º antes de dezembro, marcar que quero o 13º, treze nas férias como funciona, até quando pedir o 13º.

É pedir para receber durante as férias uma parte do 13º que será considerada no acerto do ano. As condições específicas para os Correios, incluindo datas, percentual e cancelamento, estão a confirmar no instrumento aplicável. O painel **Opções e direitos**, em **Pedido à chefia**, e o e-mail para o chefe anotam a preferência e o período; o Cartinhas aceita o 13º nas férias em um só período por ano. O Cartinhas não consulta a folha nem confirma um pedido.

<a id="adiantar"></a>

### Qual a diferença entre adiantamento de férias, parcelas e adicional de um terço?

**Termos de busca** — adiantamento, devolver, cinco parcelas, um terço constitucional, dinheiro extra, pegar salário antes de sair de férias, vou ter desconto depois das férias, em quantas vezes desconta do contracheque, dividir a devolução em mais meses, terço de férias o que é, o terço precisa ser pago de volta, valor adiantado desconta quando, recebo um terço a mais, escolher o número de parcelas, parcelar o desconto do valor adiantado, quanto recebo a mais nas férias, pagamento das férias vem antes, salário das férias cai adiantado, desconto no contracheque após as férias.

O adiantamento descrito no plano é um valor opcional com devolução por descontos posteriores, se a regra aplicável permitir. Parcelar divide a devolução em mais meses. O adicional de um terço é uma parcela associada à remuneração das férias, apresentada como informação. O painel **Opções e direitos** anota a escolha e as parcelas, de 1 a 5, com a explicação ao lado. Confirme regras e valores com Gestão de Pessoas.

<a id="sem-antecipacoes"></a>

### O que escolher se eu não quiser antecipar nada?

**Termos de busca** — não solicitar antecipações, não quero 13, não quero adiantamento, parcelas, não quero receber nada adiantado, dispensar as antecipações das férias, férias sem pegar dinheiro antes, desmarcar o 13º e o adiantamento, prefiro receber tudo no mês normal, recusar os adiantamentos de uma vez, abrir mão das antecipações, limpar as escolhas de dinheiro das férias, só quero descansar sem mexer no salário, marquei antecipação sem querer, não antecipar apaga a venda de dias, nenhuma antecipação nas férias, deixar o salário como está nas férias, não preciso de dinheiro antes das férias.

**Não solicitar antecipações**, no painel **Opções e direitos** e no e-mail para o chefe, marca de uma vez que você não quer o 13º junto das férias nem o adiantamento de férias, e limpa as parcelas, também quando é o primeiro clique no e-mail. A escolha de vender dias continua como estava.

<a id="celular"></a>

### Posso sincronizar com o celular ou usar a VPS?

**Termos de busca** — celular, pwa, conta, matrícula, login, senha, nuvem, VPS, tem aplicativo para o telefone, pegar o app na loja, usar no smartphone, funciona no android ou iphone, ver meu ponto pelo telefone, tem versão para tablet, onde crio meu usuário, não consigo entrar no aplicativo, o app parou de funcionar, meus dados ficam num servidor, play store tem o cartinhas, passar os dados para o telefone, aplicativo mobile do cartinhas, o aplicativo foi cancelado.

O aplicativo com contas e VPS está suspenso no Plano Mestre. A edição para computador usa dados locais e, quando conectado, `cartinhas-dados.json`. As instruções deste manual são para a edição do computador.

## Normas de férias

Regras em linguagem simples, com a fonte, o item e a vigência. Regra interna dos Correios sem item e vigência conferidos aparece como **a confirmar**. O registro oficial é o do Populis e do SRP.

<a id="norma-direito-faltas"></a>

### Quantos dias de férias tenho direito conforme as faltas?

**Termos de busca** — direito a férias, faltas reduzem férias, quantas faltas tiram dias de férias, 30 dias de férias, 24 dias, 18 dias, 12 dias, perdi dias de férias por falta, faltei e diminuiu minhas férias, tabela de faltas e férias, quantos dias tenho de férias, faltas injustificadas férias, lei das faltas e férias.

**Tipo** — norma

**Fonte** — CLT, art. 130, incisos I a IV (redação do Decreto-Lei nº 1.535/1977) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

Depois de cada 12 meses de contrato, o direito é de 30 dias corridos com até 5 faltas, 24 dias com 6 a 14 faltas, 18 dias com 15 a 23 faltas e 12 dias com 24 a 32 faltas. As ausências que a lei considera justificadas (art. 131) não contam como falta. O Cartinhas calcula esse número sozinho: veja **De onde vem o número do Direito do período aquisitivo?**.

<a id="norma-concessivo"></a>

### Até quando as férias precisam ser concedidas?

**Termos de busca** — prazo para tirar férias, período concessivo lei, férias vencidas, férias em dobro, até quando posso tirar as férias, perdi o prazo das férias, 12 meses para tirar férias, férias atrasadas, regra do concessivo, pagamento em dobro das férias.

**Tipo** — norma

**Fonte** — CLT, art. 134, caput, e art. 137, caput (redação do Decreto-Lei nº 1.535/1977) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

As férias são concedidas por ato do empregador nos 12 meses seguintes à data em que o direito foi adquirido (o período concessivo). Se forem concedidas depois desse prazo, a remuneração correspondente é paga em dobro. O Cartinhas mostra esse prazo no cartão do período, em **Meus períodos**; o registro oficial é o do Populis.

<a id="norma-fracionar"></a>

### Posso dividir as férias? Quantos dias cada parte precisa ter?

**Termos de busca** — regra para dividir férias, fracionamento lei, quantos períodos posso tirar, mínimo de 14 dias, mínimo de 5 dias, férias em três partes, férias em dois períodos, o que a regra permite, regra dos cinco dias, posso tirar férias de 5 dias pela lei, clt fracionamento, concordância para dividir.

**Tipo** — norma

**Fonte** — CLT, art. 134, § 1º (redação da Lei nº 13.467/2017) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm

**Vigência** — Em vigor desde 11/11/2017. Texto conferido no Planalto em 07/12/2026.

Com a concordância do empregado, as férias podem ser usufruídas em até três períodos. Um deles precisa ter pelo menos 14 dias corridos, e cada um dos outros, pelo menos 5 dias corridos. Assim, 5 dias podem ser uma das partes, desde que outra parte tenha 14 dias ou mais.

**Regra interna dos Correios, a confirmar:** o Cartinhas também exige 20 dias inteiros entre os blocos e no máximo dois blocos quando há venda de dias. Essas condições vêm de um cotejo do MANPES que ainda não teve item e vigência conferidos. Confirme com a Gestão de Pessoas.

<a id="norma-inicio"></a>

### Em que dias as férias não podem começar, pela regra?

**Termos de busca** — regra do início das férias, vedado começar férias, dois dias antes do feriado, dois dias antes do repouso, lei proíbe começar na sexta, clt início das férias, regra de início na quinta, posso começar na sexta pela lei, artigo 134 parágrafo terceiro.

**Tipo** — norma

**Fonte** — CLT, art. 134, § 3º (incluído pela Lei nº 13.467/2017) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm; MANPES 19/1/8, item 3.3.3.1 (consultado pelo Copilot dos Correios em 07/12/2026)

**Vigência** — CLT em vigor desde 11/11/2017, texto conferido no Planalto em 07/12/2026. MANPES 19/1/8 vigente desde 10/09/2026, segundo o Copilot dos Correios.

A lei proíbe começar as férias nos dois dias que antecedem um feriado ou o dia de repouso semanal remunerado. Com repouso no domingo, isso já impede sexta e sábado.

O MANPES 19/1/8, no item 3.3.3.1, repete a regra da CLT e não proíbe a quinta. Por isso o Cartinhas permite começar de segunda a quinta para quem tem repouso no domingo, e bloqueia também o próprio feriado e o dia de repouso. Feriados locais da UF escolhida, como 30/11 no DF, contam. Carnaval e Corpus Christi, pontos facultativos, não bloqueiam. A leitura mais restrita, de segunda a quarta, fica como opção em **Configurações e cópia**. Convém confirmar com a Gestão de Pessoas se há orientação do Populis sobre a quinta.

<a id="norma-aviso"></a>

### Com quanto tempo de antecedência as férias devem ser comunicadas?

**Termos de busca** — aviso de férias, antecedência das férias, 30 dias de aviso, comunicar férias por escrito, prazo do aviso de férias, 40 dias de antecedência, quando o chefe precisa avisar as férias, regra do aviso.

**Tipo** — norma

**Fonte** — CLT, art. 135, caput (redação da Lei nº 7.414/1985) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

A concessão das férias é comunicada ao empregado por escrito, com pelo menos 30 dias de antecedência.

**Referência interna, a confirmar:** o Cartinhas avisa quando faltam menos de 40 dias para um período planejado. Esses 40 dias são uma referência administrativa interna cujo item e vigência não foram conferidos; não são aprovação nem prazo legal.

<a id="norma-abono"></a>

### Posso vender parte das férias? Qual o prazo para pedir?

**Termos de busca** — abono pecuniário lei, vender um terço das férias, vender 10 dias de férias, prazo para pedir abono, até quando posso vender férias, regra da venda de férias, converter férias em dinheiro, clt abono pecuniário, quantos dias posso vender.

**Tipo** — norma

**Fonte** — CLT, art. 143, caput e § 1º (redação do Decreto-Lei nº 1.535/1977) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

O empregado pode converter um terço do período de férias a que tem direito em abono pecuniário. Com 30 dias de direito, são 10 dias. O pedido deve ser feito até 15 dias antes do fim do período aquisitivo.

**Regra interna dos Correios, a confirmar:** o fluxo e as datas do pedido seguem o Populis e a Gestão de Pessoas.

<a id="norma-pagamento"></a>

### Quando recebo o pagamento das férias e o terço constitucional?

**Termos de busca** — pagamento das férias, quando cai o dinheiro das férias, terço de férias, um terço constitucional, adicional de férias, 1/3 de férias, prazo de pagamento das férias, dois dias antes das férias, quanto recebo de férias.

**Tipo** — norma

**Fonte** — CLT, art. 145, caput (redação do Decreto-Lei nº 1.535/1977) · https://www.planalto.gov.br/ccivil_03/decreto-lei/del5452compilado.htm; Constituição Federal, art. 7º, XVII · https://www.planalto.gov.br/ccivil_03/constituicao/constituicao.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

As férias são remuneradas com pelo menos um terço a mais do que o salário normal. A remuneração das férias e, se houver, a do abono pecuniário são pagas até 2 dias antes do início do período. O Cartinhas não calcula valores; confira a folha.

<a id="norma-decimo"></a>

### Posso receber a primeira parcela do 13º nas férias?

**Termos de busca** — adiantamento do 13 nas férias, primeira parcela do décimo terceiro, pedir 13º com as férias, prazo para pedir 13 nas férias, janeiro 13º férias, regra do 13 nas férias, lei do adiantamento do décimo.

**Tipo** — norma

**Fonte** — Lei nº 4.749/1965, art. 2º, § 2º · https://www.planalto.gov.br/ccivil_03/leis/l4749.htm

**Vigência** — Em vigor. Texto conferido no Planalto em 07/12/2026.

O adiantamento da primeira parcela do 13º é pago junto com as férias quando o empregado o requer no mês de janeiro do ano correspondente.

**Regra interna dos Correios, a confirmar:** datas, percentual e cancelamento no Populis não foram conferidos nesta edição.

<a id="norma-paternidade"></a>

### Posso emendar as férias com a licença-paternidade?

**Termos de busca** — férias depois da licença paternidade, emendar férias com licença paternidade, lei 15371, licença paternidade e férias, férias seguidas da licença do pai, nova lei da licença paternidade.

**Tipo** — norma

**Fonte** — Lei nº 15.371/2026, art. 6º, que inclui os §§ 4º e 5º no art. 134 da CLT · https://www.planalto.gov.br/ccivil_03/_ato2023-2026/2026/lei/L15371.htm

**Vigência** — Ainda não está em vigor: a lei vale a partir de 01/01/2027 (art. 14). Texto conferido no Planalto em 07/12/2026.

A partir de 01/01/2027, o empregado poderá tirar as férias logo depois do fim da licença-paternidade, se manifestar essa intenção pelo menos 30 dias antes da data esperada do parto ou da guarda judicial. Em parto antecipado, essa antecedência é dispensada. Até lá, vale a regra geral de concessão.

## Normas do ponto

<a id="norma-banco-horas"></a>

### Quais são as regras do banco de horas e do crédito de 2 horas?

**Termos de busca** — regra do banco de horas, norma da jornada flexível, limite de 2 horas de crédito, regra do crédito por dia, compensação mensal regra, onde está a regra do banco de horas, manpes banco de horas, acordo coletivo banco de horas.

**Tipo** — norma

**Fonte** — Norma interna dos Correios sobre jornada flexível e banco de horas · item e vigência não conferidos nesta edição

**Vigência** — A confirmar com a Gestão de Pessoas.

**Regra interna dos Correios, a confirmar.** O Cartinhas reproduz o que o relatório do SRP mostra: jornada do dia trazida pelo relatório, crédito de até 2 horas por dia, desconto quando o intervalo fica abaixo de 1 hora e tolerância de até 10 minutos. Essas regras foram observadas no SRP e não substituem a norma. Para conferir a regra vigente, procure a Gestão de Pessoas.

## Referências do projeto

A edição está em [index.html](index.html), com instruções no [guia de instalação](instalacao/LEIA-ME.txt) e no [guia do atualizador](atualizacao/LEIA-ME.txt). Depois de revisar uma resposta, rode `node montar-ajuda.cjs` para atualizar o catálogo e monte novamente o HTML do instalador.
