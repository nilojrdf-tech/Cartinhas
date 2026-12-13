/* Globo do assistente de férias.

   ORIGEM: tradução, linha a linha, do globo do Atlas (D:\projetos\Atlas, atlas/ui/globe.py e
   atlas/ui/avatar_window.py). Os dois projetos são do mesmo dono; o Atlas foi só lido. As texturas
   (cor, nuvens, mar) saem do código do Atlas uma única vez (materiais/fase4/gera-globo.py) e vêm
   prontas em globo-texturas.bin.gz, para o globo sair igual sem repetir o gerador de números
   aleatórios dele.

   Duas partes:
   - o NÚCLEO (criaGlobo, passo, brilho): só números, roda no Node e é comparado com os quadros do
     Atlas pelo teste globo.test.js;
   - o DESENHO no <canvas> (montaGlobo): halo, animação, estados, pausa com a aba escondida. */

const TILT = (23.4 * Math.PI) / 180;
const LUZ = (() => { const v = [-0.55, 0.45, 0.70], n = Math.hypot(...v); return v.map((x) => x / n); })();
const MEIA = (() => { const v = [LUZ[0], LUZ[1], LUZ[2] + 1]; const n = Math.hypot(...v); return v.map((x) => x / n); })();
const clip = (x, a, b) => (x < a ? a : x > b ? b : x);

export const CORES_ESTADO = {
  ouvindo: [0.30, 0.85, 1.00],
  pensando: [1.00, 0.70, 0.25],
  falando: [0.55, 0.75, 1.00],
};
export const GIRO_ESTADO = { pensando: 4.0 };
export const SEGUNDOS_POR_VOLTA = 40;
export const DERIVA_NUVENS = 0.15;
export const HALO = 0.22;

/* bytes (já descompactados): 'GLB1', largura e altura (16 bits), depois cor (RGB), nuvens e mar, 8 bits cada */
export function leTexturas(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (u.length < 8 || String.fromCharCode(u[0], u[1], u[2], u[3]) !== 'GLB1') throw new Error('texturas do globo em formato desconhecido');
  const dv = new DataView(u.buffer, u.byteOffset, u.byteLength);
  const w = dv.getUint16(4, true), h = dv.getUint16(6, true), n = w * h;
  if (u.length !== 8 + n * 5) throw new Error('texturas do globo com tamanho inesperado');
  const f = (ini, len) => { const o = new Float32Array(len); for (let i = 0; i < len; i++) o[i] = u[ini + i] / 255; return o; };
  return { w, h, cor: f(8, n * 3), nuvens: f(8 + n * 3, n), mar: f(8 + n * 4, n) };
}

/* Pré-calcula o que não muda entre quadros (geometria e luz), como o Atlas. */
export function criaGlobo(tex, diametro) {
  const { w: tw, h: th } = tex;
  const d = Math.max(32, Math.trunc(diametro)), lado = d + 2, r = d / 2, c = (lado - 1) / 2;
  const total = lado * lado;
  const idx = [];
  const geo = [];
  for (let yy = 0; yy < lado; yy++) for (let xx = 0; xx < lado; xx++) {
    const x = (xx - c) / r, y = (c - yy) / r, rr = Math.sqrt(x * x + y * y);
    if (rr <= 1.0 + 1.5 / r) { idx.push(yy * lado + xx); geo.push(x, y); }
  }
  const n = idx.length;
  const idxA = Int32Array.from(idx);
  const row = new Int32Array(n), lonPx = new Float32Array(n);
  const sombra = new Float32Array(n), brilho = new Float32Array(n), borda = new Float32Array(n);
  const alfa8 = new Uint8Array(n), alfaF = new Float32Array(n);
  const ct = Math.cos(TILT), st = Math.sin(TILT);
  for (let i = 0; i < n; i++) {
    const xs = geo[2 * i], ys = geo[2 * i + 1];
    const zs = Math.sqrt(clip(1 - xs * xs - ys * ys, 0, 1));
    const px = xs * ct + ys * st, py = -xs * st + ys * ct;
    const lat = Math.asin(clip(py, -1, 1)), lon = Math.atan2(px, zs);
    const ty = clip(Math.trunc(((Math.PI / 2 - lat) / Math.PI) * th), 0, th - 1);
    row[i] = ty * tw;
    lonPx[i] = (lon / (2 * Math.PI)) * tw;
    const difuso = clip(xs * LUZ[0] + ys * LUZ[1] + zs * LUZ[2], 0, 1);
    const rim = Math.pow(clip(1 - zs, 0, 1), 3);
    const alfa = clip((1.0 - Math.sqrt(xs * xs + ys * ys)) * r + 0.5, 0, 1);
    sombra[i] = (0.30 + 0.85 * Math.pow(difuso, 0.8)) * (1 - 0.55 * rim) * alfa * 255;
    brilho[i] = Math.pow(clip(xs * MEIA[0] + ys * MEIA[1] + zs * MEIA[2], 0, 1), 60) * 0.55 * alfa * 255;
    borda[i] = rim * alfa * 255;
    alfa8[i] = Math.trunc(alfa * 255);
    alfaF[i] = alfa8[i];
  }
  const saida = new Uint8Array(total * 4);
  const mod = (a, m) => ((a % m) + m) % m;

  /* rotacao e deslocamentoNuvens são frações de volta; brilhoBorda (0-1) tinge a borda.
     Devolve RGBA PREMULTIPLICADO (o Atlas devolve BGRA, mesma coisa com os canais trocados). */
  function renderiza(rotacao, deslocamentoNuvens, rgbBorda, brilhoBorda) {
    const k = 0.55 + 0.6 * brilhoBorda;
    const gr = rgbBorda[0] * k, gg = rgbBorda[1] * k, gb = rgbBorda[2] * k;
    const { cor, nuvens, mar } = tex;
    for (let i = 0; i < n; i++) {
      const lin = row[i] + mod(Math.trunc(lonPx[i] + rotacao * tw), tw);
      const linN = row[i] + mod(Math.trunc(lonPx[i] + (rotacao + deslocamentoNuvens) * tw), tw);
      const cl = nuvens[linN], sea = mar[lin];
      const sh = sombra[i], extra = brilho[i] * sea * (1 - cl), rm = borda[i], af = alfaF[i];
      const c3 = lin * 3, o = idxA[i] * 4;
      let v = (cor[c3] + cl * (0.97 - cor[c3])) * sh + extra + rm * gr;
      saida[o] = Math.trunc(v < 0 ? 0 : v > af ? af : v);
      v = (cor[c3 + 1] + cl * (0.97 - cor[c3 + 1])) * sh + extra + rm * gg;
      saida[o + 1] = Math.trunc(v < 0 ? 0 : v > af ? af : v);
      v = (cor[c3 + 2] + cl * (0.97 - cor[c3 + 2])) * sh + extra + rm * gb;
      saida[o + 2] = Math.trunc(v < 0 ? 0 : v > af ? af : v);
      saida[o + 3] = alfa8[i];
    }
    return saida;
  }
  return { lado, diametro: d, renderiza };
}

/* RGBA premultiplicado -> RGBA comum, que é o que o ImageData do canvas espera. */
export function desmultiplica(pre, destino) {
  const o = destino || new Uint8ClampedArray(pre.length);
  for (let i = 0; i < pre.length; i += 4) {
    const a = pre[i + 3];
    if (!a) { o[i] = o[i + 1] = o[i + 2] = o[i + 3] = 0; continue; }
    o[i] = Math.min(255, Math.round((pre[i] * 255) / a)); o[i + 1] = Math.min(255, Math.round((pre[i + 1] * 255) / a));
    o[i + 2] = Math.min(255, Math.round((pre[i + 2] * 255) / a)); o[i + 3] = a;
  }
  return o;
}

/* Brilho do halo por estado (avatar_window._glow). tSeg = relógio em segundos. */
export function brilho(estado, nivel, tSeg) {
  if (estado === 'falando') return 0.25 + 0.75 * nivel;
  if (estado === 'pensando') return 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(tSeg * 6.0));
  return 0.30 + 0.25 * (0.5 + 0.5 * Math.sin(tSeg * 2.2));
}

/* Um passo da animação (avatar_window._tick). `a` = { rotacao, nuvens, nivel, cor, zoom }; muda e devolve a. */
export function passo(a, dt, estado, alvoNivel) {
  dt = Math.min(0.1, dt);
  const giro = GIRO_ESTADO[estado] || 1.0;
  a.rotacao = (((a.rotacao - (dt * giro) / SEGUNDOS_POR_VOLTA) % 1) + 1) % 1;
  a.nuvens = (((a.nuvens - (dt * DERIVA_NUVENS) / SEGUNDOS_POR_VOLTA) % 1) + 1) % 1;
  a.zoom += (1.0 - a.zoom) * Math.min(1.0, dt * 8);
  const k = alvoNivel > a.nivel ? 0.6 : 0.15;     // sobe rápido, desce devagar
  a.nivel += (alvoNivel - a.nivel) * k;
  const alvo = CORES_ESTADO[estado] || CORES_ESTADO.ouvindo, t = Math.min(1.0, dt * 6);
  a.cor = a.cor.map((c, i) => c + (alvo[i] - c) * t);
  return a;
}
export const animacaoInicial = () => ({ rotacao: 0.62, nuvens: 0.0, nivel: 0.0, cor: [...CORES_ESTADO.ouvindo], zoom: 0.85 });

/* ---------------- desenho no canvas ---------------- */

export async function carregaTexturas(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error('não achei as texturas do globo');
  const ds = new DecompressionStream('gzip');
  const bytes = new Uint8Array(await new Response(res.body.pipeThrough(ds)).arrayBuffer());
  return leTexturas(bytes);
}

/* Monta o globo num <canvas>. opcoes: { diametro (px de tela), reduzMovimento }.
   Devolve { setEstado, setNivel, setDiametro, para, quadro }. */
export function montaGlobo(canvas, tex, opcoes = {}) {
  const ctx2d = canvas.getContext('2d');
  let diametroCss = opcoes.diametro || 64, dpr = Math.max(1, Math.min(3, (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1)));
  let estado = 'ouvindo', alvoNivel = 0, globo = null, imagem = null, off = null, offCtx = null, ultimo = performance.now(), acabou = false, pedido = 0;
  const a = animacaoInicial();
  const parado = () => !!(typeof opcoes.reduzMovimento === 'function' ? opcoes.reduzMovimento() : opcoes.reduzMovimento);

  function mede() {
    const caixa = diametroCss * (1 + 2 * HALO);
    canvas.style.width = caixa + 'px'; canvas.style.height = caixa + 'px';
    canvas.width = Math.round(caixa * dpr); canvas.height = Math.round(caixa * dpr);
    globo = criaGlobo(tex, Math.round(diametroCss * dpr));
    off = off || document.createElement('canvas');
    off.width = globo.lado; off.height = globo.lado; offCtx = off.getContext('2d');
    imagem = new ImageData(globo.lado, globo.lado);
  }

  function desenha() {
    const t = performance.now() / 1000;
    const g = brilho(estado, a.nivel, t);
    const pre = globo.renderiza(a.rotacao, a.nuvens, a.cor, g);
    desmultiplica(pre, imagem.data);
    offCtx.putImageData(imagem, 0, 0);
    const W = canvas.width, cx = W / 2, cy = W / 2;
    ctx2d.clearRect(0, 0, W, W);
    const zoom = a.zoom * (1.0 + 0.035 * a.nivel);
    const raio = (diametroCss * dpr / 2) * zoom;
    const fora = raio * (1 + HALO * (0.8 + 0.5 * g));
    const grad = ctx2d.createRadialGradient(cx, cy, 0, cx, cy, fora);
    const [rr, gg, bb] = a.cor.map((x) => Math.round(clip(x, 0, 1) * 255));
    for (const [pos, al] of [[0, 0], [(raio * 0.92) / fora, 0.85], [raio / fora, 0.7], [1, 0]]) {
      grad.addColorStop(clip(pos, 0, 1), `rgba(${rr},${gg},${bb},${clip(al * (0.35 + 0.65 * g), 0, 1)})`);
    }
    ctx2d.fillStyle = grad; ctx2d.beginPath(); ctx2d.arc(cx, cy, fora, 0, Math.PI * 2); ctx2d.fill();
    const lado = globo.lado * zoom;
    ctx2d.imageSmoothingEnabled = true; ctx2d.imageSmoothingQuality = 'high';
    ctx2d.drawImage(off, cx - lado / 2, cy - lado / 2, lado, lado);
  }

  function quadro(agora) {
    pedido = 0;
    if (acabou) return;
    if (typeof document !== 'undefined' && document.hidden) { ultimo = agora; return; }   // aba escondida: pausa; volta pelo visibilitychange
    if (agora - ultimo >= 1000 / 30 - 1) {
      passo(a, (agora - ultimo) / 1000, estado, alvoNivel); ultimo = agora;
      desenha();
    }
    if (!parado()) pedido = requestAnimationFrame(quadro);
  }
  function acorda() { if (!pedido && !acabou) { ultimo = performance.now(); pedido = requestAnimationFrame(quadro); } }
  const aoVisibilidade = () => { if (!document.hidden) acorda(); };
  document.addEventListener('visibilitychange', aoVisibilidade);

  mede();
  a.zoom = 1;
  desenha();
  acorda();
  return {
    setEstado(e) { estado = CORES_ESTADO[e] ? e : 'ouvindo'; if (parado()) { passo(a, 1, estado, alvoNivel); desenha(); } },
    setNivel(v) { alvoNivel = clip(+v || 0, 0, 1); },
    setDiametro(px) { diametroCss = px; mede(); desenha(); },
    quadro: desenha,
    para() { acabou = true; if (pedido) cancelAnimationFrame(pedido); document.removeEventListener('visibilitychange', aoVisibilidade); },
  };
}
