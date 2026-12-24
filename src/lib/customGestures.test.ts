import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { distance, handFeatures, type Point3 } from "./handFeatures";
import { evaluate, KnnClassifier, type Sample } from "./knn";
import { SAMPLES_PER_RECORDING, STORAGE_KEY, useCustomGestures } from "@/hooks/useCustomGestures";
import { createHistoryGate } from "./historyGate";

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

  /** Teach a gesture, with MediaPipe reporting `builtIn` for every recorded frame. */
  function teach(result: { current: ReturnType<typeof useCustomGestures> }, name: string, t: Point3[], builtIn?: string) {
    let id = "";
    act(() => {
      id = result.current.addGesture(name, "");
      result.current.startRecording(id);
    });
    countdown();
    let now = 100000 * (result.current.gestures.length + 1);
    for (let i = 0; i < SAMPLES_PER_RECORDING; i++)
      act(() => result.current.onHands([feat(observe(t))], (now += 100), builtIn ? [builtIn] : []));
    return id;
  }

  it("lets a confident built-in gesture win when the taught one never looked like it", () => {
    const { result } = renderHook(() => useCustomGestures());
    const niners = template();
    const spock = template();
    teach(result, "Go Niners!", niners, "None");
    teach(result, "Spock", spock, "Open_Palm");
    expect(result.current.gestures[0].samples[0].b).toBe("None");

    // A thumbs up close to Go Niners: MediaPipe is sure it is Thumb_Up, so no taught match
    expect(result.current.classify(feat(observe(niners)), "Thumb_Up")).toBeNull();
    // MediaPipe sees nothing it knows: the taught gesture is shown
    expect(result.current.classify(feat(observe(niners)), "None")?.name).toBe("Go Niners!");
    // Spock looked like an open palm to MediaPipe while it was taught, so it still wins
    expect(result.current.classify(feat(observe(spock)), "Open_Palm")?.name).toBe("Spock");
  });

  it("keeps the old behaviour for gestures recorded without built-in labels", () => {
    const { result } = renderHook(() => useCustomGestures());
    const t = template();
    teach(result, "Old", t);
    expect(result.current.classify(feat(observe(t)), "Thumb_Up")?.name).toBe("Old");
  });

  it("saves gestures to a file and loads them back, replacing ones with the same name", () => {
    const { result } = renderHook(() => useCustomGestures());
    const t = template();
    teach(result, "Spock", t, "Open_Palm");
    act(() => result.current.updateGesture(result.current.gestures[0].id, { emoji: "🖖" }));
    const file = result.current.exportGestures();
    expect(JSON.parse(file)).toMatchObject({ format: "gesture-play/gestures", version: 1 });

    act(() => result.current.clearAll());
    expect(result.current.gestures).toHaveLength(0);
    act(() => void expect(result.current.importGestures(file)).toEqual({ imported: 1 }));
    expect(result.current.gestures[0]).toMatchObject({ name: "Spock", emoji: "🖖" });
    expect(result.current.gestures[0].samples).toHaveLength(SAMPLES_PER_RECORDING);
    expect(result.current.classify(feat(observe(t)), "Open_Palm")?.name).toBe("Spock");

    // Loading it again replaces instead of duplicating
    act(() => void result.current.importGestures(file));
    expect(result.current.gestures).toHaveLength(1);
  });

  it("rejects files that are not gesture files", () => {
    const { result } = renderHook(() => useCustomGestures());
    expect(() => result.current.importGestures("not json")).toThrow(/not valid JSON/);
    expect(() => result.current.importGestures('{"gestures":[{"id":"x","name":"Bad","emoji":"","samples":[{"f":[1,2],"s":0}]}]}')).toThrow(
      /No gestures/,
    );
    expect(result.current.gestures).toHaveLength(0);
  });

  it("ignores corrupted storage", () => {
    localStorage.setItem(STORAGE_KEY, "{not json");
    const { result } = renderHook(() => useCustomGestures());
    expect(result.current.gestures).toEqual([]);
  });
});

// ---------- history ----------
describe("history gate", () => {
  it("skips shapes the hand only passes through, and logs a held gesture once", () => {
    const gate = createHistoryGate(300, 1500);
    const log: string[] = [];
    const frames: [string, number][] = [
      ["Open_Palm", 0], ["Open_Palm", 100], // palm for 0.1 s on the way into Spock
      ["spock", 150], ["spock", 300], ["spock", 460], ["spock", 600], ["spock", 900],
    ];
    for (const [k, t] of frames) if (gate(k, t)) log.push(k);
    expect(log).toEqual(["spock"]);
  });

  it("logs a held gesture again after the repeat interval, and again after the hand leaves", () => {
    const gate = createHistoryGate(300, 1500);
    let n = 0;
    for (let t = 0; t <= 2000; t += 50) if (gate("Thumb_Up", t)) n++;
    expect(n).toBe(2); // at 300 ms and 1800 ms
    // A one-frame tracking dropout is not a new gesture
    expect(gate("", 2050)).toBe(false);
    expect(gate("Thumb_Up", 2100)).toBe(false);
    expect(gate("Thumb_Up", 2450)).toBe(false);
    // Hand gone for half a second, then back: logged again once held
    for (let t = 2500; t <= 3000; t += 50) gate("", t);
    expect(gate("Thumb_Up", 3050)).toBe(false);
    expect(gate("Thumb_Up", 3400)).toBe(true);
  });
});
