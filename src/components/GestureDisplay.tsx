import { gestureLabel, type GestureResult } from "@/hooks/useGestureRecognizer";

const gestureEmoji: Record<string, string> = {
  "Closed_Fist": "✊",
  "Open_Palm": "🖐️",
  "Pointing_Up": "☝️",
  "Thumb_Down": "👎",
  "Thumb_Up": "👍",
  "Victory": "✌️",
  "ILoveYou": "🤟",
};

export function GestureDisplay({ gestures }: { gestures: GestureResult[] }) {
  if (gestures.length === 0) {
    return (
      <div className="flex items-center justify-center h-full">
        <p className="text-muted-foreground text-sm animate-pulse-neon">
          [ AWAITING INPUT ]
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3">
      {gestures.map((g, i) => (
        <div key={i} className="flex flex-col items-center gap-1">
          <span className="text-5xl">{g.custom?.emoji ?? gestureEmoji[g.gesture] ?? "🤚"}</span>
          <span className="text-primary font-display text-lg font-bold neon-text">
            {gestureLabel(g)}
          </span>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{g.handedness}</span>
            <span>·</span>
            <span>{((g.custom?.confidence ?? g.confidence) * 100).toFixed(0)}%{g.custom ? " · taught" : ""}</span>
          </div>
        </div>
      ))}
    </div>
  );
}
