/* Tema claro, escuro ou automático (o do aparelho). As duas paletas já estão no CSS com light-dark();
   aqui só se escolhe o color-scheme. Roda no <head>, antes de desenhar, para a tela não piscar. */
(function () {
  var CHAVE = 'cartinhas.app.tema';
  var TOPO = { claro: '#ffcc00', escuro: '#6e6232' };   // o mesmo --top do CSS
  var tema = 'auto';
  try { tema = localStorage.getItem(CHAVE) || 'auto'; } catch (e) {}

  function aplica() {
    if (TOPO[tema]) document.documentElement.setAttribute('data-tema', tema);
    else document.documentElement.removeAttribute('data-tema');
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      var doMeta = m.media.indexOf('dark') >= 0 ? TOPO.escuro : TOPO.claro;
      m.content = TOPO[tema] || doMeta;
    });
    document.querySelectorAll('[data-escolhe-tema]').forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-escolhe-tema') === (TOPO[tema] ? tema : 'auto')));
    });
  }

  aplica();
  document.addEventListener('DOMContentLoaded', aplica);   // agora os botões existem
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-escolhe-tema]');
    if (!b) return;
    tema = b.getAttribute('data-escolhe-tema');
    try { localStorage.setItem(CHAVE, tema); } catch (x) {}
    aplica();
  });
})();
