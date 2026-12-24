import { gestureLabel, type GestureResult } from "@/hooks/useGestureRecognizer";
import { ScrollArea } from "@/components/ui/scroll-area";

const gestureEmoji: Record<string, string> = {
  "Closed_Fist": "✊",
  "Open_Palm": "🖐️",
  "Pointing_Up": "☝️",
  "Thumb_Down": "👎",
  "Thumb_Up": "👍",
  "Victory": "✌️",
  "ILoveYou": "🤟",
};

function timeAgo(ts: number) {
  const diff = Math.floor((Date.now() - ts) / 1000);
  if (diff < 5) return "just now";
  if (diff < 60) return `${diff}s ago`;
  return `${Math.floor(diff / 60)}m ago`;
}

export function GestureHistory({
  history,
  onClear,
}: {
  history: GestureResult[];
  onClear: () => void;
}) {
  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border">
        <h3 className="font-display text-sm font-semibold neon-text tracking-wider uppercase">
          History
        </h3>
        {history.length > 0 && (
          <button
            onClick={onClear}
            className="text-xs text-muted-foreground hover:text-primary transition-colors"
          >
            Clear
          </button>
        )}
      </div>
      <ScrollArea className="flex-1">
        {history.length === 0 ? (
          <div className="p-4 text-center text-muted-foreground text-xs">
            No gestures detected yet
          </div>
        ) : (
          <div className="p-2 space-y-1">
            {history.map((g, i) => (
              <div
                key={`${g.timestamp}-${i}`}
                className="flex items-center gap-3 px-3 py-2 rounded-md bg-secondary/50 hover:bg-secondary transition-colors"
              >
                <span className="text-lg">{g.custom?.emoji ?? gestureEmoji[g.gesture] ?? "🤚"}</span>
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-medium text-foreground truncate">
                    {gestureLabel(g)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {g.handedness} · {((g.custom?.confidence ?? g.confidence) * 100).toFixed(0)}%{g.custom ? " · taught" : ""}
                  </p>
                </div>
                <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                  {timeAgo(g.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
