import type { GestureResult } from "@/hooks/useGestureRecognizer";

export const BUILT_IN_EMOJI: Record<string, string> = {
  Closed_Fist: "✊",
  Open_Palm: "🖐️",
  Pointing_Up: "☝️",
  Thumb_Down: "👎",
  Thumb_Up: "👍",
  Victory: "✌️",
  ILoveYou: "🤟",
};

export const FALLBACK_EMOJI = "🤚";

/** Hand emojis offered in the picker (typing emoji is awkward on most desktops). */
export const HAND_EMOJIS = [
  "🖖", "🤙", "👌", "🤘", "🤞", "✋", "🤚", "👋", "🤏", "☝️", "👉",
  "👈", "👇", "🙌", "👏", "🤟", "✊", "👊", "✌️", "🙏", "💪", "🫶",
];

/** Current name and emoji of each taught gesture, by id. */
export type GestureLookup = ReadonlyMap<string, { name: string; emoji: string }>;

/**
 * What to show for a recognized hand. Taught gestures are looked up by id, so renaming
 * or changing an emoji updates the live view and every past history entry. A deleted
 * gesture keeps the name and emoji it had when it was seen.
 */
export function describeGesture(g: GestureResult, lookup?: GestureLookup) {
  if (g.custom) {
    const live = lookup?.get(g.custom.id);
    return {
      name: live?.name ?? g.custom.name,
      emoji: live?.emoji ?? g.custom.emoji,
      confidence: g.custom.confidence,
      taught: true,
    };
  }
  return {
    name: g.gesture.replace(/_/g, " "),
    emoji: BUILT_IN_EMOJI[g.gesture] ?? FALLBACK_EMOJI,
    confidence: g.confidence,
    taught: false,
  };
}
