import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FEATURE_LENGTH } from "@/lib/handFeatures";
import { evaluate, KnnClassifier, type Prediction, type Sample } from "@/lib/knn";

export interface CustomGesture {
  id: string;
  name: string;
  emoji: string;
  /** Pose descriptors (63 numbers each), plus the recording session each came from. */
  samples: { f: number[]; s: number }[];
}

export const STORAGE_KEY = "gesture-play.custom-gestures.v1";
export const SAMPLES_PER_RECORDING = 30;
const SAMPLE_INTERVAL_MS = 100;
const GET_READY_MS = 3000;

export type RecordingState =
  | { phase: "idle" }
  | { phase: "get-ready"; gestureId: string; secondsLeft: number }
  | { phase: "recording"; gestureId: string; captured: number };

function load(): CustomGesture[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomGesture[];
    return parsed.filter(
      (g) => g && typeof g.name === "string" && Array.isArray(g.samples) && g.samples.every((x) => x.f?.length === FEATURE_LENGTH),
    );
  } catch {
    return [];
  }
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

  /** Classify one hand's pose descriptor. Returns null when no custom gesture matches. */
  const classify = useCallback(
    (features: number[]): (Prediction & { id: string; name: string; emoji: string }) | null => {
      if (!classifier) return null;
      const p = classifier.predict(features);
      if (!p) return null;
      const g = gestures.find((x) => x.id === p.label);
      return g ? { ...p, id: g.id, name: g.name, emoji: g.emoji } : null;
    },
    [classifier, gestures],
  );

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
  const onHands = useCallback((hands: number[][], now: number) => {
    const r = recordingRef.current;
    if (r.phase !== "recording" || hands.length !== 1) return;
    if (now - lastCaptureRef.current < SAMPLE_INTERVAL_MS) return;
    lastCaptureRef.current = now;
    const features = hands[0].map(round4);
    setGestures((gs) =>
      gs.map((g) => {
        if (g.id !== r.gestureId) return g;
        const session = r.captured === 0 ? Math.max(0, ...g.samples.map((x) => x.s + 1)) : Math.max(0, ...g.samples.map((x) => x.s));
        return { ...g, samples: [...g.samples, { f: features, s: session }] };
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
    addGesture,
    updateGesture,
    deleteGesture,
    clearAll,
    startRecording,
    cancelRecording,
    onHands,
  };
}
