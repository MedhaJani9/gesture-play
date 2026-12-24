import type { GestureMode } from "@/hooks/useGestureRecognizer";

export function ModeToggle({
  mode,
  onModeChange,
}: {
  mode: GestureMode;
  onModeChange: (mode: GestureMode) => void;
}) {
  const modes: { value: GestureMode; label: string }[] = [
    { value: "recognition", label: "Recognition" },
    { value: "landmarks", label: "Landmarks" },
  ];

  return (
    <div className="flex rounded-lg overflow-hidden neon-border">
      {modes.map((m) => (
        <button
          key={m.value}
          onClick={() => onModeChange(m.value)}
          className={`px-4 py-2 text-xs font-mono font-medium transition-all ${
            mode === m.value
              ? "bg-primary text-primary-foreground"
              : "bg-secondary/50 text-muted-foreground hover:text-foreground"
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}
