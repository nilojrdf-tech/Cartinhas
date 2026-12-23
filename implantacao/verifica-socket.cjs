'use strict';
// ATENÇÃO: ao testar, solicita uma publicação real da versão principal.
const net = require('node:net');
const socket = net.createConnection('/run/cartinhas-deploy.sock');
let resposta = '';
socket.setTimeout(10000, () => socket.destroy(new Error('tempo esgotado')));
socket.on('data', (b) => { resposta += b; });
socket.on('end', () => { console.log('Resposta do serviço:', resposta); if (resposta !== 'OK') process.exitCode = 1; });
socket.on('error', (e) => { console.error(e.message); process.exitCode = 1; });
