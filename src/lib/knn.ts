import { distance } from "./handFeatures";

export interface Sample {
  label: string;
  features: number[];
  /** Recording session the sample came from; samples from one burst are near-duplicates. */
  session: number;
  /** Position within its session. */
  index: number;
}

export interface Prediction {
  label: string;
  /** Share of the weighted vote among the k nearest neighbours (0-1). */
  confidence: number;
  /** Distance to the nearest example of the predicted label. */
  distance: number;
}

export interface KnnOptions {
  k?: number;
  /** A query is "unknown" if it is further than rejectFactor × the class's typical spread. */
  rejectFactor?: number;
  /** Lower bound for the rejection distance, so tight classes still tolerate small jitter. */
  minRejectDistance?: number;
}

const DEFAULTS: Required<KnnOptions> = { k: 5, rejectFactor: 3, minRejectDistance: 0.25 };

/** Two samples are "neighbours in time" if they come from the same burst within this many frames. */
const SAME_BURST_WINDOW = 3;

const sameBurst = (a: Sample, b: Sample) => a.session === b.session && Math.abs(a.index - b.index) <= SAME_BURST_WINDOW;

function median(xs: number[]): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * k-nearest-neighbour classifier with an "unknown" option. Training is instant
 * (it just stores examples), which suits teaching a gesture from ~30 frames.
 */
export class KnnClassifier {
  private readonly opts: Required<KnnOptions>;
  private readonly samples: Sample[];
  private readonly rejectAt = new Map<string, number>();

  constructor(samples: Sample[], options: KnnOptions = {}) {
    this.opts = { ...DEFAULTS, ...options };
    this.samples = samples;
    // Typical spread of each class: median distance from a sample to its nearest
    // same-class neighbour that is not from the same burst (falls back to any neighbour).
    const byLabel = new Map<string, Sample[]>();
    for (const s of samples) byLabel.set(s.label, [...(byLabel.get(s.label) ?? []), s]);
    for (const [label, group] of byLabel) {
      const nn = group.map((s) => {
        let best = Infinity;
        let bestAny = Infinity;
        for (const o of group) {
          if (o === s) continue;
          const d = distance(s.features, o.features);
          bestAny = Math.min(bestAny, d);
          if (!sameBurst(s, o)) best = Math.min(best, d);
        }
        return Number.isFinite(best) ? best : bestAny;
      });
      const spread = median(nn.filter(Number.isFinite));
      this.rejectAt.set(label, Math.max(this.opts.minRejectDistance, this.opts.rejectFactor * spread));
    }
  }

  get size() {
    return this.samples.length;
  }

  predict(features: number[], exclude?: (s: Sample) => boolean): Prediction | null {
    const candidates = exclude ? this.samples.filter((s) => !exclude(s)) : this.samples;
    if (candidates.length === 0) return null;
    const nearest = candidates
      .map((s) => ({ s, d: distance(features, s.features) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.opts.k);

    const votes = new Map<string, number>();
    let total = 0;
    for (const { s, d } of nearest) {
      const w = 1 / (d + 1e-6);
      votes.set(s.label, (votes.get(s.label) ?? 0) + w);
      total += w;
    }
    let label = "";
    let best = -1;
    for (const [l, v] of votes) if (v > best) [label, best] = [l, v];

    const nearestOfLabel = nearest.find((n) => n.s.label === label)!.d;
    if (nearestOfLabel > (this.rejectAt.get(label) ?? this.opts.minRejectDistance)) return null;
    return { label, confidence: best / total, distance: nearestOfLabel };
  }
}

export interface Evaluation {
  /** Share of samples classified correctly when held out (null when there is nothing to compare). */
  accuracy: number | null;
  evaluated: number;
  /** Pairs of gestures the model mixes up, most frequent first. */
  confusions: { actual: string; predicted: string; count: number }[];
}

/**
 * Leave-one-out evaluation: each sample is classified by all the others, excluding
 * near-duplicates from the same recording burst so the score is not inflated.
 * A held-out sample counts as wrong if it is misclassified or rejected as unknown.
 */
export function evaluate(samples: Sample[], options: KnnOptions = {}): Evaluation {
  const labels = new Set(samples.map((s) => s.label));
  if (labels.size < 2) return { accuracy: null, evaluated: 0, confusions: [] };
  const model = new KnnClassifier(samples, options);
  let correct = 0;
  const mix = new Map<string, number>();
  for (const s of samples) {
    const p = model.predict(s.features, (o) => o === s || sameBurst(o, s));
    const predicted = p?.label ?? "unknown";
    if (predicted === s.label) correct++;
    else mix.set(`${s.label}\u0000${predicted}`, (mix.get(`${s.label}\u0000${predicted}`) ?? 0) + 1);
  }
  const confusions = [...mix]
    .map(([k, count]) => {
      const [actual, predicted] = k.split("\u0000");
      return { actual, predicted, count };
    })
    .sort((a, b) => b.count - a.count);
  return { accuracy: correct / samples.length, evaluated: samples.length, confusions };
}
