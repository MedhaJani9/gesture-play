import { useMemo } from "react";
import { useGestureRecognizer } from "@/hooks/useGestureRecognizer";
import type { GestureLookup } from "@/lib/gestureInfo";
import { WebcamView } from "@/components/WebcamView";
import { GestureDisplay } from "@/components/GestureDisplay";
import { GestureHistory } from "@/components/GestureHistory";
import { ModeToggle } from "@/components/ModeToggle";
import { RockPaperScissors } from "@/components/RockPaperScissors";
import { GestureTrainer } from "@/components/GestureTrainer";
import { useCustomGestures } from "@/hooks/useCustomGestures";

const Index = () => {
  const trainer = useCustomGestures();
  const lookup: GestureLookup = useMemo(
    () => new Map(trainer.gestures.map((g) => [g.id, { name: g.name, emoji: g.emoji }])),
    [trainer.gestures],
  );
  const {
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
  } = useGestureRecognizer({ classify: trainer.classify, onHands: trainer.onHands });

  return (
    <div className="min-h-screen bg-background p-4 md:p-6">
      {/* Header */}
      <header className="max-w-6xl mx-auto mb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-display font-bold neon-text tracking-tight">
              GESTURE.AI
            </h1>
            <p className="text-xs text-muted-foreground font-mono mt-0.5">
              Real-time hand gesture recognition
            </p>
          </div>
          <div className="flex items-center gap-3">
            <ModeToggle mode={mode} onModeChange={setMode} />
            <button
              onClick={toggleCamera}
              disabled={isLoading}
              className={`px-5 py-2 rounded-lg text-xs font-mono font-semibold transition-all ${
                isCameraOn
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/80"
                  : "bg-primary text-primary-foreground hover:bg-primary/80 neon-border-strong"
              } disabled:opacity-50 disabled:cursor-not-allowed`}
            >
              {isLoading ? "LOADING..." : isCameraOn ? "STOP" : "START"}
            </button>
          </div>
        </div>
      </header>

      {/* Error */}
      {error && (
        <div className="max-w-6xl mx-auto mb-4 p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-destructive text-xs font-mono">
          {error}
        </div>
      )}

      {/* Main Layout */}
      <main className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-4">
        {/* Left: Webcam + Current Gesture */}
        <div className="space-y-4">
          <WebcamView
            videoRef={videoRef as React.RefObject<HTMLVideoElement>}
            canvasRef={canvasRef as React.RefObject<HTMLCanvasElement>}
            isCameraOn={isCameraOn}
          />

          {/* Current Gesture Panel */}
          <div className="rounded-lg bg-card neon-border p-6 min-h-[120px] flex items-center justify-center">
            <GestureDisplay gestures={currentGestures} lookup={lookup} />
          </div>

          {/* Rock Paper Scissors Game */}
          <RockPaperScissors
            currentGestures={currentGestures}
            isCameraOn={isCameraOn}
          />

          {/* Teach your own gestures */}
          <GestureTrainer trainer={trainer} isCameraOn={isCameraOn} />
        </div>

        {/* Right: History Panel */}
        <div className="rounded-lg bg-card neon-border h-[calc(100vh-180px)] lg:h-auto lg:max-h-[calc(100vh-180px)]">
          <GestureHistory history={history} onClear={clearHistory} lookup={lookup} />
        </div>
      </main>

      <footer className="max-w-6xl mx-auto mt-8 pt-4 border-t border-border text-xs text-muted-foreground font-mono">
        Built by{" "}
        <a className="text-primary hover:underline" href="https://www.linkedin.com/in/medha-jani-a5b889236/" rel="author">
          Medha Jani
        </a>{" "}
        · <a className="hover:underline" href="https://github.com/MedhaJani9/gesture-play">Source on GitHub</a> · Runs entirely in your
        browser; no video is uploaded.
      </footer>
    </div>
  );
};

export default Index;
