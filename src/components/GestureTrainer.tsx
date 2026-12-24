import { useState } from "react";
import type { useCustomGestures } from "@/hooks/useCustomGestures";
import { SAMPLES_PER_RECORDING } from "@/hooks/useCustomGestures";
import { EmojiPicker } from "@/components/EmojiPicker";
import { FALLBACK_EMOJI } from "@/lib/gestureInfo";

type Trainer = ReturnType<typeof useCustomGestures>;

const MAX_NAME = 20;

export function GestureTrainer({ trainer, isCameraOn }: { trainer: Trainer; isCameraOn: boolean }) {
  const { gestures, recording, evaluation, addGesture, updateGesture, deleteGesture, clearAll, startRecording, cancelRecording } = trainer;
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState(FALLBACK_EMOJI);

  const busy = recording.phase !== "idle";
  const trimmed = name.trim();
  const duplicate = gestures.some((g) => g.name.toLowerCase() === trimmed.toLowerCase());
  const canAdd = isCameraOn && !busy && trimmed.length > 0 && !duplicate;
  const active = busy ? gestures.find((g) => g.id === recording.gestureId) : undefined;
  const nameOf = (id: string) => gestures.find((g) => g.id === id)?.name ?? "unknown";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAdd) return;
    const id = addGesture(trimmed, emoji);
    startRecording(id);
    setName("");
    setEmoji(FALLBACK_EMOJI);
  };

  return (
    <div className="rounded-lg bg-card neon-border p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold neon-text tracking-wider uppercase">Teach a Gesture</h3>
        <span className="text-[10px] font-mono text-muted-foreground">
          {gestures.length} taught
        </span>
      </div>

      {/* New gesture */}
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <label className="sr-only" htmlFor="gesture-name">
          Gesture name
        </label>
        <input
          id="gesture-name"
          value={name}
          onChange={(e) => setName(e.target.value.slice(0, MAX_NAME))}
          placeholder="Name, e.g. Spock"
          disabled={busy}
          className="flex-1 min-w-[140px] px-3 py-2 rounded-lg bg-secondary/50 border border-border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50"
        />
        <EmojiPicker value={emoji} onChange={setEmoji} label="Choose an emoji for the new gesture" disabled={busy} className="w-12 py-1.5 text-lg" />
        <button
          type="submit"
          disabled={!canAdd}
          className="px-4 py-2 rounded-lg text-xs font-mono font-semibold bg-primary text-primary-foreground hover:bg-primary/80 neon-border-strong transition-all disabled:opacity-40 disabled:cursor-not-allowed"
        >
          ADD &amp; RECORD
        </button>
      </form>
      {duplicate && trimmed && (
        <p className="text-[10px] font-mono text-destructive">You already have a gesture called “{trimmed}”.</p>
      )}
      {!isCameraOn && <p className="text-[10px] font-mono text-muted-foreground">Start the camera to record gestures.</p>}

      {/* Recording status */}
      {busy && active && (
        <div className="rounded-lg border border-primary/40 bg-primary/5 p-4 space-y-3" role="status" aria-live="polite">
          {recording.phase === "get-ready" ? (
            <p className="text-center font-mono text-xs">
              Get ready to show <span className="text-lg">{active.emoji}</span>{" "}
              <b className="text-primary">{active.name}</b>…{" "}
              <span className="text-2xl font-display font-bold neon-text">{recording.secondsLeft}</span>
            </p>
          ) : (
            <>
              <p className="text-center font-mono text-xs">
                Recording <b className="text-primary">{active.name}</b>: {recording.captured}/{SAMPLES_PER_RECORDING}
              </p>
              <div className="h-2 rounded-full bg-secondary overflow-hidden">
                <div
                  className="h-full bg-primary transition-all"
                  style={{ width: `${(recording.captured / SAMPLES_PER_RECORDING) * 100}%` }}
                />
              </div>
              <p className="text-center text-[10px] font-mono text-muted-foreground">
                Keep one hand in view. Move it a little (closer, farther, tilted) so it learns the shape, not one pose.
              </p>
            </>
          )}
          <div className="text-center">
            <button
              onClick={cancelRecording}
              className="px-4 py-1.5 rounded-lg text-[10px] font-mono bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
            >
              CANCEL
            </button>
          </div>
        </div>
      )}

      {/* Taught gestures */}
      {gestures.length > 0 && (
        <ul className="space-y-2">
          {gestures.map((g) => (
            <li key={g.id} className="flex items-center gap-3 rounded-lg bg-secondary/30 border border-border px-3 py-2">
              <EmojiPicker
                value={g.emoji}
                onChange={(e) => updateGesture(g.id, { emoji: e })}
                label={`Change emoji for ${g.name}`}
                className="w-10 h-10 text-2xl"
              />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-mono font-semibold truncate">{g.name}</p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {g.samples.length} samples{g.samples.length === 0 ? " · not recorded yet" : ""}
                </p>
              </div>
              <button
                onClick={() => startRecording(g.id)}
                disabled={!isCameraOn || busy}
                className="text-[10px] font-mono text-primary hover:underline disabled:opacity-40 disabled:no-underline"
              >
                + RECORD MORE
              </button>
              <button
                onClick={() => deleteGesture(g.id)}
                aria-label={`Delete ${g.name}`}
                className="text-[10px] font-mono text-muted-foreground hover:text-destructive"
              >
                DELETE
              </button>
            </li>
          ))}
          <li className="text-[10px] font-mono text-muted-foreground">
            Tap an emoji to change it. The live view and history update too.
          </li>
        </ul>
      )}

      {/* Model quality */}
      {evaluation.accuracy !== null ? (
        <div className="text-[10px] font-mono space-y-1">
          <p>
            Estimated accuracy: <b className="text-primary">{Math.round(evaluation.accuracy * 100)}%</b>{" "}
            <span className="text-muted-foreground">(each sample tested against the others, {evaluation.evaluated} samples)</span>
          </p>
          {evaluation.confusions.slice(0, 2).map((c) => (
            <p key={c.actual + c.predicted} className="text-accent">
              ⚠ “{nameOf(c.actual)}” was read as {c.predicted === "unknown" ? "unknown" : `“${nameOf(c.predicted)}”`} {c.count}×.
              Record more varied samples.
            </p>
          ))}
        </div>
      ) : (
        gestures.some((g) => g.samples.length > 0) && (
          <p className="text-[10px] font-mono text-muted-foreground">Teach a second gesture to measure accuracy.</p>
        )
      )}

      {gestures.length === 0 && !busy && (
        <p className="text-[10px] font-mono text-muted-foreground">
          Name a hand shape (try 🖖 Spock or 🤙 Call me), hold it up, and the model learns it from {SAMPLES_PER_RECORDING} frames. It then
          shows up live above.
        </p>
      )}

      <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
        <span>Saved only in this browser. Only hand-point numbers are stored, never images.</span>
        {gestures.length > 0 && !busy && (
          <button onClick={clearAll} className="hover:text-destructive">
            Clear all
          </button>
        )}
      </div>
    </div>
  );
}
