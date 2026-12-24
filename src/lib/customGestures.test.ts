import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { distance, handFeatures, type Point3 } from "./handFeatures";
import { evaluate, KnnClassifier, type Sample } from "./knn";
import { SAMPLES_PER_RECORDING, STORAGE_KEY, useCustomGestures } from "@/hooks/useCustomGestures";

// ---------- synthetic hands ----------
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = rng(42);
const gauss = () => Math.sqrt(-2 * Math.log(rand() + 1e-12)) * Math.cos(2 * Math.PI * rand());

/** A fixed random hand shape (wrist at the origin, ~10 cm across, like worldLandmarks). */
function template(): Point3[] {
  return Array.from({ length: 21 }, (_, i) =>
    i === 0 ? { x: 0, y: 0, z: 0 } : { x: (rand() - 0.5) * 0.1, y: -rand() * 0.1, z: (rand() - 0.5) * 0.03 },
  );
}

/** A noisy observation of a shape, moved and resized, optionally as a mirrored left hand. */
function observe(t: Point3[], { noise = 0.002, left = false } = {}): { points: Point3[]; handedness: string } {
  const scale = 0.7 + rand() * 0.6;
  const off = { x: rand(), y: rand(), z: rand() * 0.1 };
  const points = t.map((p) => ({
    x: (left ? -1 : 1) * (p.x + gauss() * noise) * scale + off.x,
    y: (p.y + gauss() * noise) * scale + off.y,
    z: (p.z + gauss() * noise) * scale + off.z,
  }));
  return { points, handedness: left ? "Left" : "Right" };
}
const feat = (o: { points: Point3[]; handedness: string }) => handFeatures(o.points, o.handedness);

function samplesFor(label: string, t: Point3[], sessions = 2, perSession = 15, noise = 0.002): Sample[] {
  const out: Sample[] = [];
  for (let s = 0; s < sessions; s++)
    for (let i = 0; i < perSession; i++) out.push({ label, features: feat(observe(t, { noise })), session: s, index: i });
  return out;
}

// ---------- features ----------
describe("handFeatures", () => {
  const t = template();

  it("ignores position and size", () => {
    const a = handFeatures(t, "Right");
    const moved = t.map((p) => ({ x: p.x * 2.5 + 3, y: p.y * 2.5 - 1, z: p.z * 2.5 + 0.4 }));
    expect(distance(a, handFeatures(moved, "Right"))).toBeLessThan(1e-9);
  });

  it("maps a left hand onto the same descriptor as the right hand", () => {
    const mirrored = t.map((p) => ({ ...p, x: -p.x }));
    expect(distance(handFeatures(t, "Right"), handFeatures(mirrored, "Left"))).toBeLessThan(1e-9);
  });

  it("keeps rotation, so an upside-down hand is different", () => {
    const flipped = t.map((p) => ({ ...p, y: -p.y }));
    expect(distance(handFeatures(t, "Right"), handFeatures(flipped, "Right"))).toBeGreaterThan(0.5);
  });

  it("rejects incomplete landmark sets", () => {
    expect(() => handFeatures(t.slice(0, 20), "Right")).toThrow();
  });
});

// ---------- classifier ----------
describe("KnnClassifier", () => {
  const shapes = { spock: template(), callMe: template(), ok: template() };
  const train = Object.entries(shapes).flatMap(([label, t]) => samplesFor(label, t));
  const model = new KnnClassifier(train);

  it("recognizes new observations of taught shapes, with either hand", () => {
    let correct = 0;
    let total = 0;
    for (const [label, t] of Object.entries(shapes))
      for (let i = 0; i < 20; i++) {
        total++;
        if (model.predict(feat(observe(t, { left: i % 2 === 1 })))?.label === label) correct++;
      }
    expect(correct / total).toBeGreaterThanOrEqual(0.95);
  });

  it("answers unknown for a hand shape it was never taught", () => {
    let unknown = 0;
    for (let i = 0; i < 20; i++) if (model.predict(feat(observe(template()))) === null) unknown++;
    expect(unknown).toBeGreaterThanOrEqual(18);
  });

  it("returns a confidence between 0 and 1", () => {
    const p = model.predict(feat(observe(shapes.ok)))!;
    expect(p.confidence).toBeGreaterThan(0.5);
    expect(p.confidence).toBeLessThanOrEqual(1);
  });
});

// ---------- evaluation ----------
describe("evaluate", () => {
  it("needs at least two gestures", () => {
    expect(evaluate(samplesFor("a", template())).accuracy).toBeNull();
  });

  it("scores well-separated gestures highly", () => {
    const e = evaluate([...samplesFor("a", template()), ...samplesFor("b", template())]);
    expect(e.accuracy).toBeGreaterThanOrEqual(0.95);
    expect(e.evaluated).toBe(60);
  });

  it("reports gestures that look alike", () => {
    const t = template();
    const e = evaluate([...samplesFor("a", t, 2, 15, 0.004), ...samplesFor("b", t, 2, 15, 0.004)]);
    expect(e.accuracy!).toBeLessThan(0.8);
    expect(e.confusions.length).toBeGreaterThan(0);
  });
});

// ---------- recording + storage ----------
/** The get-ready countdown schedules one second at a time, so advance it step by step. */
const countdown = () => {
  for (let i = 0; i < 3; i++) act(() => void vi.advanceTimersByTime(1000));
};

describe("useCustomGestures", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => vi.useRealTimers());

  it("records a gesture after a countdown, saves it, and recognizes it", () => {
    const t = template();
    const { result } = renderHook(() => useCustomGestures());
    let id = "";
    act(() => {
      id = result.current.addGesture("Spock", "🖖");
      result.current.startRecording(id);
    });
    expect(result.current.recording.phase).toBe("get-ready");

    // Frames during the countdown are ignored
    act(() => result.current.onHands([feat(observe(t))], 50));
    expect(result.current.gestures[0].samples).toHaveLength(0);

    countdown();
    expect(result.current.recording.phase).toBe("recording");

    let now = 1000;
    // Two hands in view: not captured
    act(() => result.current.onHands([feat(observe(t)), feat(observe(t))], (now += 100)));
    expect(result.current.gestures[0].samples).toHaveLength(0);
    // Frames closer together than the sampling interval are skipped
    act(() => result.current.onHands([feat(observe(t))], (now += 100)));
    act(() => result.current.onHands([feat(observe(t))], (now += 10)));
    expect(result.current.gestures[0].samples).toHaveLength(1);

    for (let i = 1; i < SAMPLES_PER_RECORDING; i++) act(() => result.current.onHands([feat(observe(t))], (now += 100)));
    expect(result.current.gestures[0].samples).toHaveLength(SAMPLES_PER_RECORDING);
    expect(result.current.recording.phase).toBe("idle");

    // Persisted, and recognized
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)[0].name).toBe("Spock");
    expect(result.current.classify(feat(observe(t)))).toMatchObject({ id, name: "Spock", emoji: "🖖" });
    expect(result.current.classify(feat(observe(template())))).toBeNull();

    // Reloading the page restores it
    const again = renderHook(() => useCustomGestures());
    expect(again.result.current.gestures[0].samples).toHaveLength(SAMPLES_PER_RECORDING);
  });

  it("starts a new session for each recording", () => {
    const t = template();
    const { result } = renderHook(() => useCustomGestures());
    let id = "";
    act(() => void (id = result.current.addGesture("Call me", "")));
    expect(result.current.gestures[0].emoji).toBe("🤚");
    let now = 0;
    for (let rec = 0; rec < 2; rec++) {
      act(() => result.current.startRecording(id));
      countdown();
      for (let i = 0; i < SAMPLES_PER_RECORDING; i++) act(() => result.current.onHands([feat(observe(t))], (now += 100)));
    }
    const sessions = new Set(result.current.gestures[0].samples.map((s) => s.s));
    expect([...sessions].sort()).toEqual([0, 1]);
  });

  it("changes a gesture's emoji, saves it, and ignores blank edits", () => {
    const t = template();
    const { result } = renderHook(() => useCustomGestures());
    let id = "";
    act(() => {
      id = result.current.addGesture("Spock", "");
      result.current.startRecording(id);
    });
    countdown();
    let now = 0;
    for (let i = 0; i < SAMPLES_PER_RECORDING; i++) act(() => result.current.onHands([feat(observe(t))], (now += 100)));

    act(() => result.current.updateGesture(id, { emoji: "🖖" }));
    expect(result.current.gestures[0]).toMatchObject({ name: "Spock", emoji: "🖖" });
    expect(result.current.gestures[0].samples).toHaveLength(SAMPLES_PER_RECORDING);
    expect(result.current.classify(feat(observe(t)))?.emoji).toBe("🖖");
    expect(JSON.parse(localStorage.getItem(STORAGE_KEY)!)[0].emoji).toBe("🖖");

    act(() => result.current.updateGesture(id, { emoji: "  ", name: "" }));
    expect(result.current.gestures[0]).toMatchObject({ name: "Spock", emoji: "🖖" });
  });

  it("ignores corrupted storage", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    const { result } = renderHook(() => useCustomGestures());
    expect(result.current.gestures).toEqual([]);
  });
});
