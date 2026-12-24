/* O que mudou em cada versão do aplicativo do Cartinhas, na tela "O que mudou".
   Mudou algo que quem usa vê: acrescente uma entrada NO ALTO, no mesmo commit, em palavras simples
   (sem termo técnico), e rode `node montar-versao.cjs`. A data é a do dia, nunca uma futura; no mesmo
   dia pode haver várias entradas (a de cima é a mais nova). Quem ainda não viu a de cima vê a tela
   depois de tocar em Atualizar. Entrada com soAdmin: true só aparece para o administrador (o que só ele usa). */

export const MUDANCAS = [
  {
    data: '2026-12-24',
    soAdmin: true,
    itens: ['Na aba Usuários, o convite leva o nome da pessoa. Se você mandar outro com o mesmo nome, o anterior é cancelado sozinho.', 'Os convites pendentes ficam recolhidos, com a quantidade ao lado, e há um botão para cancelar todos.'],
  },
  {
    data: '2026-12-24',
    soAdmin: true,
    itens: ['Na aba Usuários, você pode gerar um link de senha nova para quem perdeu o acesso ao e-mail e mandar pelo WhatsApp.', 'Também em Usuários, você cadastra o WhatsApp de ajuda que aparece na tela "Esqueci minha senha".'],
  },
  {
    data: '2026-12-24',
    itens: ['Esqueceu a senha? Agora dá para pedir o link com a matrícula ou com o e-mail.', 'Nova tela "Minha conta": você pode baixar os seus dados ou apagar a sua conta.'],
  },
  {
    data: '2026-12-23',
    itens: ['Os dias que ainda vão chegar com abono do dia inteiro não contam mais nos dias úteis que faltam. Assim, a previsão de quanto fazer por dia fica certa. O saldo não muda.'],
  },
  {
    data: '2026-12-23',
    itens: ['No computador, a janela que já estava aberta avisa quando há uma versão nova, com o botão Atualizar agora.', 'No Ponto do computador, quando o crédito do dia difere do SRP por 1 ou 2 minutos, vale o do SRP.'],
  },
  {
    data: '2026-12-22',
    soAdmin: true,
    itens: ['O botão de publicar, na aba Usuários, agora aparece só no celular.'],
  },
  {
    data: '2026-12-22',
    soAdmin: true,
    itens: ['Na aba Usuários, você pode publicar no servidor a versão mais recente do GitHub e acompanhar o resultado.'],
  },
  {
    data: '2026-12-22',
    itens: ['No Ponto do computador, o dia com só duas batidas (sem almoço) agora perde a 1 hora de intervalo que faltou, como o SRP faz, desde que o dia fique com 6 horas ou mais.'],
  },
  {
    data: '2026-12-22',
    itens: ['No Ponto do computador, a hora a mais conta no saldo e no gráfico mesmo quando o SRP não creditou o dia. A etiqueta "sem crédito" saiu.', 'Sumiu o × que apagava um dia da tabela do Ponto, para não tirar um dia sem querer.'],
  },
  {
    data: '2026-12-22',
    itens: ['No Ponto do computador, os dias que ainda não aconteceram passam a contar no saldo quando você digita as batidas deles. Assim dá para se organizar: planeje 10 h num dia útil e o saldo do mês já mostra as 2 h a mais (o máximo de crédito por dia continua sendo 2 h). O título avisa "com o planejado", o quadro mostra quanto vem dos dias planejados, e o dia sai do planejado sozinho quando o relatório do SRP chegar.'],
  },
  {
    data: '2026-12-18',
    itens: ['No computador, o ícone do cAirtinhas voltou a abrir o cAirtinhas completo (Ponto e Férias), mesmo quando a janela do aplicativo está mais estreita. Antes, uma janela estreita abria a tela de celular.'],
  },
  {
    data: '2026-12-14',
    itens: ['Lembrete: o antigo "Outro" virou dois botões. "Daqui a…" é para horas e minutos a contar de agora; "Às…" é para um horário do relógio (se o horário já passou hoje, o aviso fica para amanhã, e o botão diz isso). Assim não dá mais para marcar um pensando no outro.'],
  },
  {
    data: '2026-12-14',
    itens: ['Conversa por voz com o assistente: ela não é mais encerrada "por falta de uso" enquanto você ainda está falando. O tempo sem uso só conta quando nem você nem o assistente dizem nada.'],
  },
  {
    data: '2026-12-14',
    soAdmin: true,
    itens: ['Só para você: o globo agora aparece em todas as abas (Ponto, Férias e Usuários), e não só em Férias. Dentro da conversa, no alto do painel, ficou um botão para trocar entre o assistente de Férias e o de Desenvolvimento, sem precisar sair. O globo lembra o último modo que você usou.'],
  },
  {
    data: '2026-12-14',
    itens: ['No fim de cada conversa com o assistente, o app agora mostra quanto ela custou em inteligência artificial, em reais. O cAirtinhas é gratuito e mantido por um colega: quem quiser ajudar a pagar essa conta pode copiar a chave Pix. É totalmente opcional, e o botão "Agora não" some com o aviso.'],
  },
  {
    data: '2026-12-14',
    soAdmin: true,
    itens: ['Só para você: o globo agora tem o modo Desenvolvimento, em todas as abas. Conte um erro ou uma dúvida, por voz ou por escrito; ele lê o código que está no ar e o manual, explica o que achou (dizendo se é hipótese ou se confirmou) e prepara o pedido para o Claude. O pedido só vai ao GitHub quando você tocar em Enviar; sem a chave do GitHub configurada, use Copiar.'],
  },
  {
    data: '2026-12-14',
    itens: ['No celular, o teclado não esconde mais a conversa por escrito com o assistente: o painel sobe junto com o teclado, e a caixa de texto e o botão Enviar ficam à vista. Na conversa por voz, o teclado não abre sozinho.'],
  },
  {
    data: '2026-12-14',
    itens: [
      'Assistente sem limite de mensagens por dia ou por mês: converse quanto precisar.',
      'Tocar no globo já abre a conversa por voz. Para escrever, toque em "Trocar para escrito" durante a conversa, ou em "Conversar por escrito" no painel.',
      'A caixa "Escreva aqui…" só aparece quando a conversa por escrito está aberta, e aí já dá para digitar.',
      'Na primeira vez, o assistente ajuda a configurar a voz: "Ativar e testar microfone" faz um teste só no seu aparelho (nada é gravado nem enviado) e mostra uma barra quando capta som. Depois, é só tocar no globo e falar. Dá para testar de novo em "Testar o microfone".',
      'Se o microfone estiver bloqueado, a mensagem é curta e "Como liberar" mostra o caminho do seu aparelho e navegador (Android, iPhone, iPad ou computador). Não precisa reinstalar nem limpar os dados.',
    ],
  },
  {
    data: '2026-12-14',
    itens: ['O assistente não diz mais que você tem 30 dias livres quando já tirou as férias do período de agora. Agora ele avisa que o período de agora não tem mais dias livres e que os dias do próximo período ainda estão sendo adquiridos, com a data em que o direito fica completo.'],
  },
  {
    data: '2026-12-14',
    itens: ['Em Férias, na aba Pedido à chefia, o título "3. Rascunho" agora diz do que é: "3. Rascunho do e-mail para a chefia".'],
  },
  {
    data: '2026-12-14',
    itens: [
      'Microfone do assistente: o Cartinhas só pede o microfone quando você toca em "Conversar por voz" ou em "Ativar a escuta", e nunca sozinho ao abrir. Assim o celular mostra a pergunta na hora certa. Se o microfone estiver bloqueado, a tela mostra o passo a passo para liberar no seu aparelho e diz o motivo do problema: bloqueado, sem microfone ou ocupado por outro aplicativo.',
    ],
  },
  {
    data: '2026-12-14',
    itens: [
      'As férias que aparecem nos relatórios do SRP que você importa agora entram sozinhas no saldo, como já tiradas, no período aquisitivo certo pela data. Você não precisa mais confirmar o que já informou. Só pergunto quando não dá para ter certeza (por exemplo, quando os dias não cabem no saldo daquele período).',
      'Em Férias, as quatro abas ficaram mais fáceis de ler: títulos maiores e em destaque, quadros com contorno visível, botões das seções com linha azul (a aberta fica toda azul) e textos de apoio maiores.',
      'O botão de acrescentar férias à mão ficou discreto: as férias já tiradas vêm dos relatórios.',
    ],
  },
  {
    data: '2026-12-13',
    itens: ['O Cartinhas agora se escreve cAirtinhas, e tem ícone novo: um envelope que também é balão de conversa, em amarelo e azul. Continua o mesmo aplicativo, com os mesmos dados e a mesma senha. No celular, o nome e o ícone podem demorar a mudar; no iPhone, para ver o ícone novo, adicione de novo à Tela de Início (o antigo segue funcionando).'],
  },
  {
    data: '2026-12-13',
    itens: ['Em Férias, "Buscar com preferências": escolha o mês em que quer começar, se quer vender dias, em quantos períodos e quantos dias no mínimo. O Cartinhas mostra até três opções que respeitam o que você pediu, ou diz por que não há nenhuma.'],
  },
  {
    data: '2026-12-13',
    itens: ['O e-mail do convite agora tem um passo a passo só para o computador: abrir o endereço no Chrome ou no Edge, entrar e clicar em "Instalar no computador".'],
  },
  {
    data: '2026-12-13',
    itens: ['Convite pelo WhatsApp sem precisar do e-mail de ninguém: você só escolhe a conversa. Quem recebe abre o link, informa a matrícula e o próprio e-mail, e cria a senha pelo e-mail que chega.'],
  },
  {
    data: '2026-12-12',
    itens: ['Convites: só se informa o e-mail (a própria pessoa informa a matrícula ao abrir o link), e há dois botões, "Enviar por e-mail" e "Mandar pelo WhatsApp". Pelo WhatsApp você manda o link, e a pessoa recebe o e-mail para criar a senha depois de abrir o link e informar a matrícula.'],
  },
  {
    data: '2026-12-12',
    itens: ['Férias no celular: a faixa azul do prazo não fica mais presa no alto cobrindo a tela; a tabela de dicas cabe na tela, com o botão de cada mês à vista; a barra da conta ficou arrumada; a aba Ponto volta à tela do celular; e o tema escuro vale nas duas telas.', 'Dias sem batida ficam mais enxutos, e a conta de vagas inclui os convites abertos.'],
  },
  {
    data: '2026-12-12',
    itens: ['Lembrete: novo botão "Testar o aviso agora", para ouvir como o aviso chega. Logo depois de ativar os avisos, aparece o passo a passo para deixar o aviso alto e na tela.'],
  },
  {
    data: '2026-12-12',
    itens: [
      'Cores novas no tema escuro: azul-marinho no lugar do verde-oliva, com o saldo mais fácil de ler. O tema claro não mudou.',
      'O painel do lembrete ficou mais simples: escolha 1 h, 6 h ou "Outro", e o botão largo já diz em que horário o aviso vai tocar.',
    ],
  },
  {
    data: '2026-12-12',
    itens: ['O lembrete agora toca a cada minuto até você responder ("Já bati", "Adiar" ou abrir o Cartinhas), e não mais só 5 vezes. Sem resposta, ele para sozinho depois de 1 hora.'],
  },
  {
    data: '2026-12-12',
    itens: ['Lembrete: o campo de tempo agora é "daqui a tantas horas e tantos minutos" (antes era um horário, e digitar 00:03 marcava para meia-noite e três, não para daqui a 3 minutos). A tela mostra na hora em que horário o aviso vai tocar.'],
  },
  {
    data: '2026-12-12',
    itens: ['O lembrete de bater o ponto agora insiste: toca de novo a cada minuto, até 5 vezes, e para quando você toca em "Já bati" ou "Adiar", ou abre o Cartinhas. O lembrete agora fica num botão flutuante no fundo da tela, sempre à vista: toque nele para marcar. Ele mostra a hora marcada e quanto tempo falta, contando ao vivo. Há também a explicação de como deixar o som do aviso mais alto.'],
  },
  {
    data: '2026-12-12',
    itens: ['Novo no celular: lembrete para bater o ponto. Escolha daqui a 1 h, daqui a 6 h ou um horário, e o Cartinhas avisa no celular, mesmo fechado. Na primeira vez ele pede a permissão de avisos; sem ela, o lembrete vai por e-mail.'],
  },
  {
    data: '2026-12-12',
    itens: ['Usuários virou uma aba, ao lado de Ponto e Férias, no celular e no computador. Para voltar, é só tocar em Ponto.'],
  },
  {
    data: '2026-12-12',
    itens: ['No celular, voltou o acesso às Férias: o botão "Férias", no alto da tela, abre a programação de férias.', 'Para convidar alguém agora basta o e-mail: a pessoa recebe o convite por e-mail, informa a própria matrícula e cria a senha.', 'No computador, o administrador tem o botão "Usuários e convites" no alto da tela.', 'Novo botão "Procurar atualização", no celular (no fim da tela) e no computador (no alto).'],
  },
  {
    data: '2026-12-12',
    itens: ['O e-mail do convite agora explica como instalar o Cartinhas no celular e no computador, logo depois de criar a senha.'],
  },
  {
    data: '2026-12-12',
    itens: ['Ao criar a senha pelo link do e-mail, o Cartinhas já abre na sua conta. Antes voltava para a tela de entrada em branco.', 'No celular, a lista de dias agora vai do dia 1 ao último, como no computador. Antes vinha de trás para a frente.', 'No computador, os textos da tela passaram a dizer onde os dados ficam de verdade: na sua conta. E, depois de instalar, o Cartinhas explica como deixar o ícone fixo na barra de tarefas.'],
  },
  {
    data: '2026-12-12',
    itens: ['No computador, apareceu o botão "Instalar no computador" no alto da tela. Com ele o Cartinhas abre em janela própria, com ícone na barra de tarefas e atalho, como um programa.'],
  },
  {
    data: '2026-12-12',
    itens: ['No celular, a lista de dias do mês agora vem logo abaixo do saldo, como no computador. O Cálculo do dia e o Importar ficaram embaixo.'],
  },
  {
    data: '2026-12-12',
    itens: ['Corrigido: no computador, o mês que tinha sido importado em outro aparelho aparecia só até o último dia gravado. Agora a tabela mostra o mês inteiro, como sempre.'],
  },
  {
    data: '2026-12-12',
    itens: [
      'No computador, o endereço do Cartinhas agora abre direto o Cartinhas completo, com Ponto e Férias. No celular continua a tela de celular.',
      'Corrigido: ao abrir o link para criar a senha, a tela às vezes pulava sozinha para a tela de entrada, antes de dar tempo de salvar a senha.',
      'Corrigido: ao importar o PDF do espelho pelo celular, a data de admissão era lida como um dia de ponto e o mês do relatório não entrava. Agora o celular lê o PDF igual ao computador.',
    ],
  },
  {
    data: '2026-12-11',
    itens: ['No computador, abra o endereço do Cartinhas com /computador no fim: é o Cartinhas completo, com Ponto e Férias, gravando na mesma conta do celular. Na primeira vez, ele traz os dados que você já tinha no computador.'],
  },
  {
    data: '2026-12-10',
    itens: ['Agora dá para escolher o tema: Automático, Claro ou Escuro. Os botões ficam no fim da tela, e a escolha fica guardada no aparelho.'],
  },
  {
    data: '2026-12-10',
    itens: ['Corrigido: em alguns links de convite, ao salvar a senha aparecia “Esse link não vale mais”.'],
  },
  {
    data: '2026-12-09',
    itens: [
      'A versão do aplicativo aparece ao lado do nome. Quando sai uma versão nova, surge o aviso “Nova versão disponível” com o botão Atualizar, e depois você vê aqui o que mudou.',
    ],
  },
  {
    data: '2026-12-09',
    itens: [
      'O Cartinhas ganhou endereço novo e agora você entra com a matrícula e a senha em qualquer aparelho.',
      'O administrador convida pelo WhatsApp: a pessoa abre o link, informa a matrícula e escolhe a própria senha. Se alguém esquecer a senha, o administrador gera um link de senha nova.',
    ],
  },
  {
    data: '2026-12-09',
    itens: [
      'As horas aceitam digitar sem os dois pontos: 0800 vira 08:00 ao sair do campo.',
      'Os botões ficaram maiores e mais fáceis de tocar, e os dias do mês abrem também pelo teclado.',
    ],
  },
  {
    data: '2026-12-09',
    itens: [
      'Sem sinal, o Cartinhas avisa no alto da tela. O que você editar fica guardado e vai para o servidor quando o sinal voltar.',
      'Se o servidor não responder ao abrir, aparece “Sem conexão” com o botão Tentar de novo, em vez da tela de entrada.',
    ],
  },
  {
    data: '2026-12-09',
    itens: [
      'Novo ícone na tela inicial e opção de instalar o Cartinhas como aplicativo no celular.',
      'Atalhos no ícone: Calcular saída e Importar PDF.',
      'Funciona no modo escuro e respeita as áreas do celular (entalhe e barra de baixo).',
    ],
  },
];

/** "2026-12-04.02": a data e quantas entradas há naquele dia até esta (a de cima tem o maior número). */
export function chaveDaMudanca(i) {
  const { data } = MUDANCAS[i];
  const n = MUDANCAS.slice(i).filter((x) => x.data === data).length;
  return `${data}.${String(n).padStart(2, '0')}`;
}

/** "2026-12-04.03" vira "2026.12.04.3". */
export const VERSAO_APP = chaveDaMudanca(0).replace(/\.0?(\d+)$/, '.$1').replaceAll('-', '.');
