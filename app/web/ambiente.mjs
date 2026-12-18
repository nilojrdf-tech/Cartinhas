/* Computador ou celular? Quem decide é o aparelho, e não o tamanho da janela: o aplicativo instalado no
   computador abre numa janela que pode ser mais estreita que 900 px, e nem por isso é um celular.
   Computador = mouse de verdade (ponteiro fino que passa por cima) E tela grande (a tela do aparelho,
   não a janela). Celular e tablet têm ponteiro de dedo, então nunca caem aqui. */
export function ehComputador({ matchMedia, screen } = {}) {
  if (typeof matchMedia !== 'function') return false;
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return false;
  const maior = Math.max((screen && screen.width) || 0, (screen && screen.height) || 0);
  return maior >= 900;
}
