import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FEATURE_LENGTH } from "@/lib/handFeatures";
import { evaluate, KnnClassifier, type Prediction, type Sample } from "@/lib/knn";

export interface CustomGesture {
  id: string;
  name: string;
  emoji: string;
  /**
   * Pose descriptors (63 numbers each), the recording session each came from, and the
   * built-in gesture MediaPipe saw in that frame (missing in data from older versions).
   */
  samples: { f: number[]; s: number; b?: string }[];
}

/** Built-in labels need this many recorded frames before they are used. */
export const MIN_LABELED = 10;
/**
 * If MediaPipe sees a built-in gesture in fewer than this share of a taught gesture's
 * frames, a confident built-in reading wins over a match with that taught gesture.
 */
const BUILT_IN_OVERRIDE_SHARE = 0.2;

export const EXPORT_FORMAT = "gesture-play/gestures";

export const STORAGE_KEY = "gesture-play.custom-gestures.v1";
export const SAMPLES_PER_RECORDING = 30;
const SAMPLE_INTERVAL_MS = 100;
const GET_READY_MS = 3000;

export type RecordingState =
  | { phase: "idle" }
  | { phase: "get-ready"; gestureId: string; secondsLeft: number }
  | { phase: "recording"; gestureId: string; captured: number };

/** Keep only well-formed gestures (from storage or an imported file). */
function sanitize(list: unknown): CustomGesture[] {
  if (!Array.isArray(list)) return [];
  return list.filter(
    (g): g is CustomGesture =>
      !!g &&
      typeof g.id === "string" &&
      typeof g.name === "string" &&
      g.name.trim().length > 0 &&
      typeof g.emoji === "string" &&
      Array.isArray(g.samples) &&
      g.samples.every(
        (x: { f?: unknown; s?: unknown; b?: unknown }) =>
          Array.isArray(x?.f) &&
          x.f.length === FEATURE_LENGTH &&
          x.f.every((n) => typeof n === "number" && Number.isFinite(n)) &&
          typeof x.s === "number" &&
          (x.b === undefined || typeof x.b === "string"),
      ),
  );
}

function load(): CustomGesture[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? sanitize(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

/** How often MediaPipe saw each built-in gesture while this gesture was recorded. */
export function builtInShares(g: CustomGesture): { total: number; share: Record<string, number> } {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const x of g.samples) {
    if (x.b === undefined) continue;
    counts[x.b] = (counts[x.b] ?? 0) + 1;
    total++;
  }
  const share: Record<string, number> = {};
  for (const [k, n] of Object.entries(counts)) share[k] = n / total;
  return { total, share };
}

/** The built-in gesture MediaPipe most often saw for this gesture (ignoring "None"). */
export function lookalikeBuiltIn(g: CustomGesture): { gesture: string; share: number } | null {
  const { total, share } = builtInShares(g);
  if (total < MIN_LABELED) return null;
  const best = Object.entries(share)
    .filter(([k]) => k !== "None")
    .sort((a, b) => b[1] - a[1])[0];
  return best ? { gesture: best[0], share: best[1] } : null;
}

const round4 = (n: number) => Math.round(n * 1e4) / 1e4;

/**
 * Custom gestures taught by the user: stored only in this browser (localStorage),
 * as landmark-based pose descriptors. No images are kept.
 */
export function useCustomGestures() {
  const [gestures, setGestures] = useState<CustomGesture[]>(load);
  const [recording, setRecording] = useState<RecordingState>({ phase: "idle" });
  const recordingRef = useRef(recording);
  recordingRef.current = recording;
  const lastCaptureRef = useRef(0);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(gestures));
    } catch {
      // Storage full or unavailable (private mode): gestures still work for this session.
    }
  }, [gestures]);

  const samples: Sample[] = useMemo(
    () =>
      gestures.flatMap((g) =>
        g.samples.map((x, i) => ({ label: g.id, features: x.f, session: x.s, index: i })),
      ),
    [gestures],
  );
  const classifier = useMemo(() => (samples.length ? new KnnClassifier(samples) : null), [samples]);
  const evaluation = useMemo(() => evaluate(samples), [samples]);

  const shares = useMemo(() => new Map(gestures.map((g) => [g.id, builtInShares(g)])), [gestures]);

  /**
   * Classify one hand's pose descriptor. Returns null when no custom gesture matches,
   * or when MediaPipe sees a built-in gesture (builtIn) that the matched gesture
   * almost never looked like while it was recorded: then the built-in one is right.
   */
  const classify = useCallback(
    (features: number[], builtIn = "None"): (Prediction & { id: string; name: string; emoji: string }) | null => {
      if (!classifier) return null;
      const p = classifier.predict(features);
      if (!p) return null;
      const g = gestures.find((x) => x.id === p.label);
      if (!g) return null;
      const st = shares.get(g.id);
      if (builtIn !== "None" && st && st.total >= MIN_LABELED && (st.share[builtIn] ?? 0) < BUILT_IN_OVERRIDE_SHARE) {
        return null;
      }
      return { ...p, id: g.id, name: g.name, emoji: g.emoji };
    },
    [classifier, gestures, shares],
  );

  /** All gestures as a JSON file's text, to back them up or move them to another browser. */
  const exportGestures = useCallback(
    () => JSON.stringify({ format: EXPORT_FORMAT, version: 1, exportedAt: new Date().toISOString(), gestures }),
    [gestures],
  );

  /**
   * Add the gestures from an exported JSON file. A gesture with the same id or name
   * as an existing one replaces it. Throws if the file has no valid gestures.
   */
  const importGestures = useCallback((text: string) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error("That file is not valid JSON.");
    }
    const list = Array.isArray(parsed) ? parsed : (parsed as { gestures?: unknown })?.gestures;
    const incoming = sanitize(list);
    if (incoming.length === 0) throw new Error("No gestures found in that file.");
    setGestures((gs) => {
      const next = [...gs];
      for (const g of incoming) {
        const i = next.findIndex((x) => x.id === g.id || x.name.toLowerCase() === g.name.trim().toLowerCase());
        const clean = { id: g.id, name: g.name.trim().slice(0, 20), emoji: g.emoji.trim() || "🤚", samples: g.samples };
        if (i >= 0) next[i] = clean;
        else next.push(clean);
      }
      return next;
    });
    return { imported: incoming.length };
  }, []);

  const addGesture = useCallback((name: string, emoji: string) => {
    const id = `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
    setGestures((gs) => [...gs, { id, name: name.trim(), emoji: emoji.trim() || "🤚", samples: [] }]);
    return id;
  }, []);

  /** Rename a gesture or change its emoji. History and the live view pick this up by id. */
  const updateGesture = useCallback((id: string, changes: { name?: string; emoji?: string }) => {
    setGestures((gs) =>
      gs.map((g) =>
        g.id !== id
          ? g
          : {
              ...g,
              ...(changes.name?.trim() ? { name: changes.name.trim() } : {}),
              ...(changes.emoji?.trim() ? { emoji: changes.emoji.trim() } : {}),
            },
      ),
    );
  }, []);

  const deleteGesture = useCallback((id: string) => {
    setGestures((gs) => gs.filter((g) => g.id !== id));
    if (recordingRef.current.phase !== "idle" && recordingRef.current.gestureId === id) setRecording({ phase: "idle" });
  }, []);

  const clearAll = useCallback(() => {
    setGestures([]);
    setRecording({ phase: "idle" });
  }, []);

  /** Start a recording session for a gesture: a short countdown, then capture frames. */
  const startRecording = useCallback((gestureId: string) => {
    setRecording({ phase: "get-ready", gestureId, secondsLeft: GET_READY_MS / 1000 });
  }, []);

  const cancelRecording = useCallback(() => setRecording({ phase: "idle" }), []);

  // Countdown before capture
  useEffect(() => {
    if (recording.phase !== "get-ready") return;
    const t = setTimeout(() => {
      setRecording((r) =>
        r.phase !== "get-ready"
          ? r
          : r.secondsLeft <= 1
            ? { phase: "recording", gestureId: r.gestureId, captured: 0 }
            : { ...r, secondsLeft: r.secondsLeft - 1 },
      );
    }, 1000);
    return () => clearTimeout(t);
  }, [recording]);

  /**
   * Feed the hands seen in the current video frame. While recording, one sample is
   * captured every SAMPLE_INTERVAL_MS, and only when exactly one hand is visible.
   */
  const onHands = useCallback((hands: number[][], now: number, builtIns: string[] = []) => {
    const r = recordingRef.current;
    if (r.phase !== "recording" || hands.length !== 1) return;
    if (now - lastCaptureRef.current < SAMPLE_INTERVAL_MS) return;
    lastCaptureRef.current = now;
    const features = hands[0].map(round4);
    setGestures((gs) =>
      gs.map((g) => {
        if (g.id !== r.gestureId) return g;
        const session = r.captured === 0 ? Math.max(0, ...g.samples.map((x) => x.s + 1)) : Math.max(0, ...g.samples.map((x) => x.s));
        const b = builtIns[0];
        return { ...g, samples: [...g.samples, { f: features, s: session, ...(b ? { b } : {}) }] };
      }),
    );
    const captured = r.captured + 1;
    const next: RecordingState =
      captured >= SAMPLES_PER_RECORDING ? { phase: "idle" } : { phase: "recording", gestureId: r.gestureId, captured };
    recordingRef.current = next;
    setRecording(next);
  }, []);

  return {
    gestures,
    recording,
    evaluation,
    classify,
    exportGestures,
    importGestures,
    addGesture,
    updateGesture,
    deleteGesture,
    clearAll,
    startRecording,
    cancelRecording,
    onHands,
  };
}
