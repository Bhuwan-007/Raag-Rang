import { AUDIO_CONFIG } from '../config/audio';

export type SpectralFeatures = {
  centroid: number;
  flatness: number;
};

/**
 * Root-mean-square amplitude of a time-domain buffer.
 */
export function computeRms(buffer: Float32Array): number {
  if (buffer.length === 0) {
    return 0;
  }
  let sumSq = 0;
  for (let i = 0; i < buffer.length; i++) {
    const x = buffer[i] ?? 0;
    sumSq += x * x;
  }
  return Math.sqrt(sumSq / buffer.length);
}

/**
 * Peak absolute amplitude of a time-domain buffer (0..1 for [-1, 1] floats).
 */
export function computePeak(buffer: Float32Array): number {
  let peak = 0;
  for (let i = 0; i < buffer.length; i++) {
    const abs = Math.abs(buffer[i] ?? 0);
    if (abs > peak) {
      peak = abs;
    }
  }
  return peak;
}

/**
 * In-place radix-2 Cooley-Tukey FFT. `re` and `im` must have the same power-of-two length.
 */
function fftInPlace(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  let j = 0;
  for (let i = 0; i < n; i++) {
    if (i < j) {
      const tr = re[i] ?? 0;
      const ti = im[i] ?? 0;
      re[i] = re[j] ?? 0;
      im[i] = im[j] ?? 0;
      re[j] = tr;
      im[j] = ti;
    }
    let m = n >> 1;
    while (m >= 1 && j >= m) {
      j -= m;
      m >>= 1;
    }
    j += m;
  }

  for (let size = 2; size <= n; size <<= 1) {
    const halfSize = size >> 1;
    const angleStep = (-2 * Math.PI) / size;
    for (let start = 0; start < n; start += size) {
      for (let k = 0; k < halfSize; k++) {
        const angle = angleStep * k;
        const wr = Math.cos(angle);
        const wi = Math.sin(angle);
        const evenIdx = start + k;
        const oddIdx = evenIdx + halfSize;
        const oddRe = re[oddIdx] ?? 0;
        const oddIm = im[oddIdx] ?? 0;
        const prodRe = wr * oddRe - wi * oddIm;
        const prodIm = wr * oddIm + wi * oddRe;
        const evenRe = re[evenIdx] ?? 0;
        const evenIm = im[evenIdx] ?? 0;
        re[oddIdx] = evenRe - prodRe;
        im[oddIdx] = evenIm - prodIm;
        re[evenIdx] = evenRe + prodRe;
        im[evenIdx] = evenIm + prodIm;
      }
    }
  }
}

/**
 * Computes spectral centroid (Hz) and spectral flatness (0..1) from a power-of-two buffer.
 */
export function computeSpectralFeatures(
  buffer: Float32Array,
  sampleRate: number,
): SpectralFeatures {
  const n = buffer.length;
  if (n < 4 || (n & (n - 1)) !== 0 || sampleRate <= 0) {
    return { centroid: 0, flatness: 0 };
  }

  const re = new Float64Array(n);
  const im = new Float64Array(n);

  // Hann window
  const denom = n - 1;
  for (let i = 0; i < n; i++) {
    const w = 0.5 * (1 - Math.cos((2 * Math.PI * i) / denom));
    re[i] = (buffer[i] ?? 0) * w;
  }

  fftInPlace(re, im);

  const half = n >> 1;
  const binHz = sampleRate / n;
  const eps = AUDIO_CONFIG.spectralEpsilon;

  let magSum = 0;
  let weightedFreqSum = 0;
  let logPowerSum = 0;
  let powerSum = 0;
  const binCount = half - 1;

  for (let k = 1; k < half; k++) {
    const r = re[k] ?? 0;
    const m = im[k] ?? 0;
    const power = r * r + m * m;
    const mag = Math.sqrt(power);
    magSum += mag;
    weightedFreqSum += k * binHz * mag;
    logPowerSum += Math.log(power + eps);
    powerSum += power;
  }

  if (magSum <= eps || binCount <= 0) {
    return { centroid: 0, flatness: 0 };
  }

  const centroid = weightedFreqSum / magSum;
  const geoMean = Math.exp(logPowerSum / binCount);
  const arithMean = powerSum / binCount + eps;
  const flatness = Math.max(0, Math.min(1, geoMean / arithMean));

  return { centroid, flatness };
}
