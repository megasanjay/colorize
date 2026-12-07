// OKLCH → sRGB conversion. OKLab is perceptually uniform, so a fixed lightness
// delta looks about equally different regardless of hue.

type Rgb = [number, number, number];

const oklabToLinearSrgb = (L: number, a: number, b: number): Rgb => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
};

const oklchToLinear = (L: number, C: number, h: number) => {
  const rad = (h * Math.PI) / 180;
  return oklabToLinearSrgb(L, C * Math.cos(rad), C * Math.sin(rad));
};

const inGamut = (rgb: Rgb) => rgb.every((c) => c >= -1e-4 && c <= 1 + 1e-4);

const toHex = (rgb: Rgb) =>
  `#${rgb
    .map((c) => {
      const v = Math.min(1, Math.max(0, c));
      const srgb = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
      return Math.round(srgb * 255)
        .toString(16)
        .padStart(2, "0");
    })
    .join("")}`;

/**
 * A random base color and an "odd" color that differs only in lightness by
 * `delta`. Both share hue and chroma, reduced if needed so both fit in sRGB.
 * Pass `random` to make the pair from a seed.
 */
export const colorPair = (
  delta: number,
  random: () => number = Math.random,
) => {
  const hue = random() * 360;
  const L = 0.5 + random() * 0.3;
  const oddL = random() < 0.5 ? L + delta : L - delta;

  let chroma = 0.08 + random() * 0.08;
  while (
    chroma > 0 &&
    !(
      inGamut(oklchToLinear(L, chroma, hue)) &&
      inGamut(oklchToLinear(oddL, chroma, hue))
    )
  ) {
    chroma -= 0.005;
  }
  chroma = Math.max(0, chroma);

  return {
    base: toHex(oklchToLinear(L, chroma, hue)),
    odd: toHex(oklchToLinear(oddL, chroma, hue)),
  };
};
