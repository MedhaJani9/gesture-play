import { useRef, useState, useCallback, useEffect } from "react";
import { GestureRecognizer, FilesetResolver, DrawingUtils } from "@mediapipe/tasks-vision";
import { handFeatures } from "@/lib/handFeatures";
import { createHistoryGate } from "@/lib/historyGate";

export type GestureMode = "recognition" | "landmarks";

export interface CustomMatch {
  /** Id of the taught gesture, used to show its current name and emoji. */
  id: string;
  name: string;
  emoji: string;
  confidence: number;
}

export interface GestureResult {
  /** MediaPipe's built-in gesture ("None" if it saw a hand but no built-in gesture). */
  gesture: string;
  confidence: number;
  timestamp: number;
  handedness: string;
  /** A gesture the user taught, if this hand matches one. */
  custom?: CustomMatch;
}

export interface RecognizerHooks {
  /**
   * Classify a hand's pose descriptor against the user's taught gestures. Also given
   * the built-in gesture MediaPipe sees, so a confident built-in can win.
   */
  classify?: (features: number[], builtIn: string) => CustomMatch | null;
  /**
   * Receives the pose descriptors of all hands in each frame (used for recording),
   * and the built-in gesture seen for each.
   */
  onHands?: (hands: number[][], now: number, builtIns: string[]) => void;
}

export function useGestureRecognizer(hooks: RecognizerHooks = {}) {
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentGestures, setCurrentGestures] = useState<GestureResult[]>([]);
  const [history, setHistory] = useState<GestureResult[]>([]);
  const [mode, setMode] = useState<GestureMode>("recognition");
  const [isCameraOn, setIsCameraOn] = useState(false);

  const recognizerRef = useRef<GestureRecognizer | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animFrameRef = useRef<number>(0);
  const streamRef = useRef<MediaStream | null>(null);
  const historyGateRef = useRef(createHistoryGate());
  // Refs so the running frame loop always sees the latest values
  const modeRef = useRef<GestureMode>(mode);
  modeRef.current = mode;
  const hooksRef = useRef(hooks);
  hooksRef.current = hooks;

  const initRecognizer = useCallback(async () => {
    try {
      setIsLoading(true);
      setError(null);
      const vision = await FilesetResolver.forVisionTasks(
        "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.35/wasm"
      );
      recognizerRef.current = await GestureRecognizer.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath:
            "https://storage.googleapis.com/mediapipe-models/gesture_recognizer/gesture_recognizer/float16/1/gesture_recognizer.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numHands: 2,
      });
      setIsLoading(false);
    } catch (e) {
      console.error("Failed to init gesture recognizer:", e);
      setError("Failed to load gesture model. Please refresh.");
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    initRecognizer();
    return () => {
      cancelAnimationFrame(animFrameRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, [initRecognizer]);

  const startCamera = useCallback(async () => {
    if (!videoRef.current) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      setIsCameraOn(true);
    } catch {
      setError("Camera access denied.");
    }
  }, []);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraOn(false);
    setCurrentGestures([]);
  }, []);

  const detect = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    const recognizer = recognizerRef.current;
    if (!video || !canvas || !recognizer || video.readyState < 2) {
      animFrameRef.current = requestAnimationFrame(detect);
      return;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    const now = performance.now();
    const results = recognizer.recognizeForVideo(video, now);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    if (modeRef.current === "landmarks" && results.landmarks) {
      const drawingUtils = new DrawingUtils(ctx);
      for (const landmarks of results.landmarks) {
        drawingUtils.drawConnectors(landmarks, GestureRecognizer.HAND_CONNECTIONS, {
          color: "#00ff88",
          lineWidth: 2,
        });
        drawingUtils.drawLandmarks(landmarks, {
          color: "#aa44ff",
          lineWidth: 1,
          radius: 3,
        });
      }
    }

    const gestures: GestureResult[] = [];
    const handFeatureList: number[][] = [];
    const builtInList: string[] = [];
    const { classify, onHands } = hooksRef.current;
    if (results.gestures && results.gestures.length > 0) {
      for (let i = 0; i < results.gestures.length; i++) {
        const gesture = results.gestures[i][0];
        const handedness = results.handednesses?.[i]?.[0]?.displayName || "Unknown";
        const world = results.worldLandmarks?.[i];
        const features = world?.length === 21 ? handFeatures(world, handedness) : null;
        if (features) {
          handFeatureList.push(features);
          builtInList.push(gesture.categoryName);
        }
        const match = features && classify ? classify(features, gesture.categoryName) : null;
        if (gesture.categoryName !== "None" || match) {
          gestures.push({
            gesture: gesture.categoryName,
            confidence: gesture.score,
            timestamp: Date.now(),
            handedness,
            ...(match ? { custom: { id: match.id, name: match.name, emoji: match.emoji, confidence: match.confidence } } : {}),
          });
        }
      }
    }
    onHands?.(handFeatureList, now, builtInList);

    setCurrentGestures(gestures);

    // Add to history once a gesture has been held steady (skips passing shapes)
    const key = gestures.map((g) => g.custom?.id ?? g.gesture).join(",");
    if (historyGateRef.current(key, now)) {
      setHistory((prev) => [...gestures, ...prev].slice(0, 50));
    }

    animFrameRef.current = requestAnimationFrame(detect);
  }, []);

  const startDetection = useCallback(() => {
    cancelAnimationFrame(animFrameRef.current);
    animFrameRef.current = requestAnimationFrame(detect);
  }, [detect]);

  const toggleCamera = useCallback(async () => {
    if (isCameraOn) {
      stopCamera();
    } else {
      await startCamera();
      startDetection();
    }
  }, [isCameraOn, startCamera, stopCamera, startDetection]);

  const clearHistory = useCallback(() => setHistory([]), []);

  return {
    videoRef,
    canvasRef,
    isLoading,
    error,
    currentGestures,
    history,
    mode,
    setMode,
    isCameraOn,
    toggleCamera,
    clearHistory,
  };
}
