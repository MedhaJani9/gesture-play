import type { GestureResult } from "@/hooks/useGestureRecognizer";
import { describeGesture, type GestureLookup } from "@/lib/gestureInfo";

export function GestureDisplay({
  gestures,
  lookup,
}: {
  gestures: GestureResult[];
  lookup?: GestureLookup;
}) {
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
      {gestures.map((g, i) => {
        const d = describeGesture(g, lookup);
        return (
          <div key={i} className="flex flex-col items-center gap-1">
            <span className="text-5xl">{d.emoji}</span>
            <span className="text-primary font-display text-lg font-bold neon-text">
              {d.name}
            </span>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <span>{g.handedness}</span>
              <span>·</span>
              <span>
                {(d.confidence * 100).toFixed(0)}%{d.taught ? " · taught" : ""}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
