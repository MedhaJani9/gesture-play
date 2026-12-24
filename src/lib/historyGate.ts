/** How long a gesture must stay the same before it goes into the history. */
export const STABLE_MS = 300;
/** A gesture held this long is logged again. */
export const REPEAT_MS = 1500;

/**
 * Decides when the gestures in view should be added to the history. Hands passing
 * through other shapes on their way into a pose (an open palm before Spock, say) only
 * last a few frames, so a gesture must be held for STABLE_MS before it is logged.
 *
 * Call it every frame with a key for what is in view ("" when nothing is).
 * It returns true on the frames where the history should get a new entry.
 */
export function createHistoryGate(stableMs = STABLE_MS, repeatMs = REPEAT_MS) {
  let candidate = "";
  let since = 0;
  let logged = "";
  let loggedAt = -Infinity;

  return (key: string, now: number): boolean => {
    if (key !== candidate) {
      candidate = key;
      since = now;
    }
    if (!key) {
      // Hands gone for a while (not a one-frame tracking dropout): log the next gesture anew
      if (now - since >= stableMs) logged = "";
      return false;
    }
    if (now - since < stableMs) return false;
    if (key === logged && now - loggedAt < repeatMs) return false;
    logged = key;
    loggedAt = now;
    return true;
  };
}
