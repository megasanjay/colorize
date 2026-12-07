// Checks how visible the odd circle is under simulated color vision
// deficiencies. Generates many pairs with the real `colorPair`, simulates each
// deficiency with the Machado et al. (2009) matrices (severity 1.0, applied to
// linear sRGB), and compares the perceived OKLab ΔE with normal vision.
//
// Run: pnpm colorblind-check [samplesPerLevel]

import { colorPair } from "../app/utils/color.ts";
import { DIFFICULTIES, LEVELS } from "../shared/utils/game.ts";

type Rgb = [number, number, number];
type Matrix = [Rgb, Rgb, Rgb];

const SIMULATIONS: Record<string, Matrix | "mono"> = {
  normal: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  tritanopia: [
    [1.255528, -0.076749, -0.178779],
    [-0.078411, 0.930809, 0.147602],
    [0.004733, 0.691367, 0.3039],
  ],
  achromatopsia: "mono",
};

const hexToLinear = (hex: string): Rgb =>
  [1, 3, 5].map((i) => {
    const c = Number.parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as Rgb;

const simulate = (rgb: Rgb, sim: Matrix | "mono"): Rgb => {
  if (sim === "mono") {
    const y = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    return [y, y, y];
  }
  // Clamp only below 0. The matrices can push bright colors above 1; clipping
  // there is a display artifact that squashes the difference, not something
  // the viewer would perceive.
  return sim.map((row) =>
    Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2]),
  ) as Rgb;
};

const linearToOklab = ([r, g, b]: Rgb): Rgb => {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
};

const deltaE = (a: Rgb, b: Rgb) => {
  const p = linearToOklab(a);
  const q = linearToOklab(b);
  return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};

const hueOf = (rgb: Rgb) => {
  const [, a, b] = linearToOklab(rgb);
  return ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360;
};

const percentile = (sorted: number[], p: number) =>
  sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))];

const samples = Number(process.argv[2] ?? 20000);
const HUE_BINS = 12;

for (const key of LEVELS) {
  const level = DIFFICULTIES[key];
  const results: Record<string, number[]> = {};
  const byHue: Record<string, number[][]> = {};
  for (const name of Object.keys(SIMULATIONS)) {
    results[name] = [];
    byHue[name] = Array.from({ length: HUE_BINS }, () => []);
  }

  for (let i = 0; i < samples; i++) {
    const { base, odd } = colorPair(level.colorDelta);
    const a = hexToLinear(base);
    const b = hexToLinear(odd);
    const bin = Math.floor(hueOf(a) / (360 / HUE_BINS)) % HUE_BINS;
    for (const [name, sim] of Object.entries(SIMULATIONS)) {
      const d = deltaE(simulate(a, sim), simulate(b, sim));
      results[name].push(d);
      byHue[name][bin].push(d);
    }
  }

  console.log(
    `\n== ${level.label} (target ΔE ${(level.colorDelta * 100).toFixed(1)}, ${samples} pairs) ==`,
  );
  console.log("vision          min    p5     median  ratio-to-target(p5)");
  for (const [name, values] of Object.entries(results)) {
    values.sort((x, y) => x - y);
    const p5 = percentile(values, 0.05);
    console.log(
      `${name.padEnd(15)} ${values[0].toFixed(2).padStart(5)}  ${p5.toFixed(2).padStart(5)}  ${percentile(values, 0.5).toFixed(2).padStart(6)}   ${(p5 / (level.colorDelta * 100)).toFixed(2)}`,
    );
  }

  console.log(
    `median ΔE by base hue (${360 / HUE_BINS}° bins):\n` +
      `${"".padEnd(15)} ${Array.from({ length: HUE_BINS }, (_, i) => String(i * (360 / HUE_BINS)).padStart(5)).join(" ")}`,
  );
  for (const [name, bins] of Object.entries(byHue)) {
    const cells = bins.map((v) => {
      if (!v.length) return "    -";
      v.sort((x, y) => x - y);
      return percentile(v, 0.5).toFixed(1).padStart(5);
    });
    console.log(`${name.padEnd(15)} ${cells.join(" ")}`);
  }
}
