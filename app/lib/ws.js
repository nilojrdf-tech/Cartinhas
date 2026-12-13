'use strict';
/* Nucleo de WebSocket (RFC 6455) para o Cartinhas, em Node puro, sem npm.
   Prova da fase 0: fica fora do aplicativo ate a fase 3, quando vira app/lib/ws.js.

   So o lado servidor. Sem extensoes (permessage-deflate e afins nao sao negociadas;
   quadro com bit RSV ligado fecha a conexao). Uso:

     servidor.on('upgrade', (req, socket, cabeca) => {
       const c = ws.aceita(req, socket, cabeca, { origens: ['https://cartinhas...'] });
       if (!c) return;               // ja respondeu o erro HTTP e fechou
       c.on('texto', (s) => ...); c.on('binario', (b) => ...); c.on('fecha', (cod, motivo) => ...);
     });
*/

const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');

const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';
const PADRAO = {
  origens: null,            // lista de Origin aceitos; null aceita qualquer (so nos testes)
  maxQuadro: 256 * 1024,    // bytes de carga num quadro
  maxMensagem: 1024 * 1024, // bytes de uma mensagem remontada
  maxFila: 512 * 1024,      // bytes esperando para sair; acima disso o envio e recusado
  maxPorSegundo: 512 * 1024,// bytes recebidos por segundo; acima disso fecha com 1008
  prazoFechar: 2000,        // ms esperando o outro lado responder o fechamento
  inatividade: 0,           // ms sem receber nada antes de fechar (0 desliga)
};

const OP = { CONT: 0x0, TEXTO: 0x1, BIN: 0x2, FECHA: 0x8, PING: 0x9, PONG: 0xA };
const utf8 = new TextDecoder('utf-8', { fatal: true });

function codigoValido(c) {
  return (c >= 1000 && c <= 1003) || (c >= 1007 && c <= 1011) || (c >= 3000 && c <= 4999);
}

function recusaHttp(socket, status, texto) {
  try {
    socket.end(`HTTP/1.1 ${status} ${texto}\r\nConnection: close\r\nContent-Length: 0\r\n` +
      (status === 426 ? 'Sec-WebSocket-Version: 13\r\n' : '') + '\r\n');
  } catch (_) { /* ja caiu */ }
  return null;
}

function aceita(req, socket, cabeca, op) {
  op = { ...PADRAO, ...(op || {}) };
  const h = req.headers;
  if (req.method !== 'GET') return recusaHttp(socket, 405, 'Method Not Allowed');
  if (String(h.upgrade || '').toLowerCase() !== 'websocket' ||
      !String(h.connection || '').toLowerCase().split(/\s*,\s*/).includes('upgrade'))
    return recusaHttp(socket, 400, 'Bad Request');
  if (h['sec-websocket-version'] !== '13') return recusaHttp(socket, 426, 'Upgrade Required');
  const chave = h['sec-websocket-key'];
  if (!chave || Buffer.from(chave, 'base64').length !== 16) return recusaHttp(socket, 400, 'Bad Request');
  if (op.origens && !op.origens.includes(h.origin)) return recusaHttp(socket, 403, 'Forbidden');
  const aceite = crypto.createHash('sha1').update(chave + GUID).digest('base64');
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n' +
    `Sec-WebSocket-Accept: ${aceite}\r\n\r\n`);
  return new Conexao(socket, cabeca, op);
}

class Conexao extends EventEmitter {
  constructor(socket, cabeca, op) {
    super();
    this.op = op;
    this.socket = socket;
    this.estado = 'aberta';          // aberta -> fechando -> fechada
    this.buf = Buffer.alloc(0);
    this.frag = null;                // { op, partes, tam } durante uma mensagem fragmentada
    this.janela = { inicio: Date.now(), bytes: 0 };
    socket.setNoDelay(true);
    socket.on('data', (d) => this._recebe(d));
    socket.on('error', () => this._acaba(1006, ''));
    socket.on('close', () => this._acaba(1006, ''));
    if (op.inatividade) socket.setTimeout(op.inatividade, () => this.fecha(1001, 'inatividade'));
    if (cabeca && cabeca.length) setImmediate(() => this._recebe(cabeca));
  }

  /* ---------- envio ---------- */

  get fila() { return this.socket.writableLength; }

  enviaTexto(s) { return this._envia(OP.TEXTO, Buffer.from(String(s), 'utf8')); }
  enviaBinario(b) { return this._envia(OP.BIN, Buffer.isBuffer(b) ? b : Buffer.from(b)); }
  ping(dados) { return this._quadro(OP.PING, dados ? Buffer.from(dados) : Buffer.alloc(0)); }

  /* Devolve false, sem enviar, se a fila passou do limite: quem chama decide (descarta audio, interrompe o turno). */
  _envia(opcode, carga) {
    if (this.estado !== 'aberta') return false;
    if (this.fila + carga.length > this.op.maxFila) { this.emit('lotado', this.fila); return false; }
    return this._quadro(opcode, carga);
  }

  _quadro(opcode, carga) {
    if (this.estado === 'fechada' || this.socket.destroyed) return false;
    const n = carga.length;
    const cab = n < 126 ? Buffer.alloc(2) : n < 65536 ? Buffer.alloc(4) : Buffer.alloc(10);
    cab[0] = 0x80 | opcode;
    if (n < 126) cab[1] = n;
    else if (n < 65536) { cab[1] = 126; cab.writeUInt16BE(n, 2); }
    else { cab[1] = 127; cab.writeBigUInt64BE(BigInt(n), 2); }
    this.socket.write(Buffer.concat([cab, carga]));
    return true;
  }

  fecha(codigo = 1000, motivo = '') {
    if (this.estado !== 'aberta') return;
    this.estado = 'fechando';
    this._codigo = codigo;
    this._motivo = motivo;
    const m = Buffer.from(String(motivo), 'utf8').subarray(0, 123);
    const carga = Buffer.alloc(2 + m.length);
    carga.writeUInt16BE(codigo, 0);
    m.copy(carga, 2);
    this._quadro(OP.FECHA, carga);
    this._prazo = setTimeout(() => this.socket.destroy(), this.op.prazoFechar);
  }

  _falha(codigo, motivo) { this.fecha(codigo, motivo); this.buf = Buffer.alloc(0); this._parado = true; }

  _acaba(codigo, motivo) {
    if (this.estado === 'fechada') return;
    this.estado = 'fechada';
    clearTimeout(this._prazo);
    this.emit('fecha', this._codigo != null ? this._codigo : codigo, this._motivo != null ? this._motivo : motivo);
  }

  /* ---------- recebimento ---------- */

  _recebe(d) {
    if (this._parado || this.estado === 'fechada') return;
    const agora = Date.now();
    if (agora - this.janela.inicio >= 1000) this.janela = { inicio: agora, bytes: 0 };
    this.janela.bytes += d.length;
    if (this.janela.bytes > this.op.maxPorSegundo) return this._falha(1008, 'envio rapido demais');
    this.buf = this.buf.length ? Buffer.concat([this.buf, d]) : d;
    while (!this._parado && this._umQuadro()) { /* segue */ }
  }

  /* Le um quadro inteiro do buffer. Devolve false se ainda falta dado. */
  _umQuadro() {
    const b = this.buf;
    if (b.length < 2) return false;
    const fin = (b[0] & 0x80) !== 0, rsv = b[0] & 0x70, opcode = b[0] & 0x0f;
    const mascara = (b[1] & 0x80) !== 0;
    let n = b[1] & 0x7f, pos = 2;
    if (rsv) return this._falha(1002, 'extensao nao negociada'), false;
    if (!mascara) return this._falha(1002, 'quadro sem mascara'), false;
    if (n === 126) { if (b.length < 4) return false; n = b.readUInt16BE(2); pos = 4; if (n < 126) return this._falha(1002, 'comprimento nao minimo'), false; }
    else if (n === 127) {
      if (b.length < 10) return false;
      const g = b.readBigUInt64BE(2);
      if (g >> 63n) return this._falha(1002, 'comprimento invalido'), false;
      if (g < 65536n) return this._falha(1002, 'comprimento nao minimo'), false;
      if (g > BigInt(this.op.maxQuadro)) return this._falha(1009, 'quadro grande demais'), false;
      n = Number(g); pos = 10;
    }
    const controle = opcode >= 0x8;
    if (controle && (!fin || n > 125)) return this._falha(1002, 'quadro de controle invalido'), false;
    if (n > this.op.maxQuadro) return this._falha(1009, 'quadro grande demais'), false;
    if (b.length < pos + 4 + n) return false;
    const chave = b.subarray(pos, pos + 4);
    const carga = Buffer.from(b.subarray(pos + 4, pos + 4 + n));
    for (let i = 0; i < n; i++) carga[i] ^= chave[i & 3];
    this.buf = b.subarray(pos + 4 + n);
    if (controle) return this._controle(opcode, carga), true;
    return this._dados(opcode, fin, carga), true;
  }

  _controle(opcode, carga) {
    if (opcode === OP.PING) { if (this.estado === 'aberta') this._quadro(OP.PONG, carga); this.emit('ping', carga); return; }
    if (opcode === OP.PONG) { this.emit('pong', carga); return; }
    if (opcode !== OP.FECHA) return this._falha(1002, 'codigo de operacao desconhecido');
    let codigo = 1005, motivo = '';
    if (carga.length === 1) return this._falha(1002, 'fechamento malformado');
    if (carga.length >= 2) {
      codigo = carga.readUInt16BE(0);
      if (!codigoValido(codigo)) return this._falha(1002, 'codigo de fechamento invalido');
      try { motivo = utf8.decode(carga.subarray(2)); } catch (_) { return this._falha(1007, 'motivo nao e UTF-8'); }
    }
    if (this.estado === 'aberta') {
      this._codigo = codigo; this._motivo = motivo;
      this.estado = 'fechando';
      const resp = Buffer.alloc(codigo === 1005 ? 0 : 2);
      if (resp.length) resp.writeUInt16BE(codigo, 0);
      this._quadro(OP.FECHA, resp);
    }
    this._parado = true;
    this.socket.end();
    this._prazo = this._prazo || setTimeout(() => this.socket.destroy(), this.op.prazoFechar);
  }

  _dados(opcode, fin, carga) {
    if (this.estado !== 'aberta') return;   // depois de pedir o fechamento, dados sao ignorados
    if (opcode === OP.CONT) {
      if (!this.frag) return this._falha(1002, 'continuacao sem inicio');
    } else if (opcode === OP.TEXTO || opcode === OP.BIN) {
      if (this.frag) return this._falha(1002, 'mensagem nova antes do fim da anterior');
      this.frag = { op: opcode, partes: [], tam: 0 };
    } else return this._falha(1002, 'codigo de operacao desconhecido');
    const f = this.frag;
    f.tam += carga.length;
    if (f.tam > this.op.maxMensagem) return this._falha(1009, 'mensagem grande demais');
    f.partes.push(carga);
    if (!fin) return;
    this.frag = null;
    const tudo = f.partes.length === 1 ? f.partes[0] : Buffer.concat(f.partes, f.tam);
    if (f.op === OP.TEXTO) {
      let s;
      try { s = utf8.decode(tudo); } catch (_) { return this._falha(1007, 'texto nao e UTF-8'); }
      this.emit('texto', s);
    } else this.emit('binario', tudo);
  }
}

module.exports = { aceita, Conexao, codigoValido, PADRAO };
