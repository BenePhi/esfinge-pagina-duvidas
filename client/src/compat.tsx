// Pequenos substitutos dos componentes do SDK do Muse usados pelo App.
//
// `SafeAreaTopScrim`: no runtime do Muse ele pintava uma faixa na cor de
// fundo sobre a área segura do topo (notch/barra de gestos). Fora dele, o
// equivalente fiel é um espaçador com a altura da safe-area do aparelho —
// zero em telas comuns, e a cor de fundo certa onde há notch.
export function SafeAreaTopScrim({ backgroundColor }: { backgroundColor: string }) {
  return (
    <div
      aria-hidden="true"
      style={{ height: "env(safe-area-inset-top, 0px)", backgroundColor }}
    />
  );
}
