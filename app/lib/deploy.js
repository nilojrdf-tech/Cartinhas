'use strict';

/* A aplicação só pode iniciar a unidade fixa instalada pelo administrador da VPS.
   O serviço privilegiado não recebe caminhos, comandos nem argumentos da web. */
const fs = require('node:fs');
const net = require('node:net');

function acionaServico() {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection('/run/cartinhas-deploy.sock');
    let resposta = '';
    socket.setTimeout(10000, () => socket.destroy(new Error('tempo esgotado')));
    socket.on('data', (parte) => { resposta += parte.toString('utf8'); if (resposta.length > 32) socket.destroy(new Error('resposta inválida')); });
    socket.on('end', () => resposta === 'OK' ? resolve() : reject(new Error('serviço indisponível')));
    socket.on('error', reject);
  });
}

const ESTADOS = new Set(['aguardando', 'executando', 'concluido', 'sem_mudancas', 'falhou']);
const MENSAGENS = {
  aguardando: 'Aguardando publicação.',
  executando: 'Publicação em andamento. A conexão pode cair por alguns instantes.',
  concluido: 'Publicação concluída. Atualize o aplicativo.',
  sem_mudancas: 'O servidor já está atualizado.',
  falhou: 'A publicação falhou. Confira o serviço na VPS.',
};

function criaDeploy({ ligado = false, arquivo = '/run/cartinhas-deploy/status.json', iniciar } = {}) {
  let solicitadoEm = 0;
  function estado() {
    if (!ligado) return { disponivel: false, estado: 'aguardando', mensagem: 'Publicação não configurada neste servidor.' };
    let dado;
    try { dado = JSON.parse(fs.readFileSync(arquivo, 'utf8')); } catch (_) { dado = {}; }
    let atual = ESTADOS.has(dado.estado) ? dado.estado : 'aguardando';
    if (atual === 'executando' && Number(dado.inicio) && Date.now() - Number(dado.inicio) > 360000) atual = 'falhou';
    // Há um intervalo entre systemctl aceitar o pedido e o serviço gravar o estado.
    if (solicitadoEm && Date.now() - solicitadoEm < 30000 && (!dado.inicio || dado.inicio < solicitadoEm)) atual = 'executando';
    if (dado.inicio && dado.inicio >= solicitadoEm && atual !== 'executando') solicitadoEm = 0;
    return { disponivel: true, estado: atual, mensagem: MENSAGENS[atual], inicio: Number(dado.inicio) || null,
      fim: Number(dado.fim) || null, commit: /^[a-f0-9]{40}$/.test(dado.commit || '') ? dado.commit : null };
  }
  async function publica() {
    if (!ligado) return { erro: 'desligado', recado: 'A publicação não está configurada neste servidor.', http: 503 };
    if (estado().estado === 'executando') return { erro: 'ocupado', recado: 'Já há uma publicação em andamento.', http: 409 };
    solicitadoEm = Date.now();
    try {
      if (iniciar) await iniciar();
      else await acionaServico();
      return { iniciado: true };
    } catch (_) {
      solicitadoEm = 0;
      return { erro: 'indisponivel', recado: 'Não consegui iniciar a publicação. Confira a configuração da VPS.', http: 503 };
    }
  }
  return { estado, publica };
}

module.exports = { criaDeploy };
