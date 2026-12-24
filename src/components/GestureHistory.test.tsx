import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GestureHistory } from "./GestureHistory";
import { GestureDisplay } from "./GestureDisplay";
import type { GestureResult } from "@/hooks/useGestureRecognizer";
import type { GestureLookup } from "@/lib/gestureInfo";

const seen = (over: Partial<GestureResult> = {}): GestureResult => ({
  gesture: "None",
  confidence: 0.5,
  timestamp: Date.now(),
  handedness: "Right",
  ...over,
});

const spock = seen({ custom: { id: "g1", name: "Spock", emoji: "🤚", confidence: 0.9 } });

describe("history and live view of taught gestures", () => {
  it("show a gesture's current emoji and name, also for entries recorded before the change", () => {
    const lookup: GestureLookup = new Map([["g1", { name: "Vulcan", emoji: "🖖" }]]);
    render(<GestureHistory history={[spock, spock]} onClear={() => {}} lookup={lookup} />);
    expect(screen.getAllByText("🖖")).toHaveLength(2);
    expect(screen.getAllByText("Vulcan")).toHaveLength(2);
    expect(screen.queryByText("🤚")).toBeNull();
    expect(screen.queryByText("Spock")).toBeNull();
  });

  it("follow later edits without new detections", () => {
    const { rerender } = render(
      <GestureDisplay gestures={[spock]} lookup={new Map([["g1", { name: "Spock", emoji: "🤙" }]])} />,
    );
    expect(screen.getByText("🤙")).toBeTruthy();
    rerender(<GestureDisplay gestures={[spock]} lookup={new Map([["g1", { name: "Spock", emoji: "🖖" }]])} />);
    expect(screen.getByText("🖖")).toBeTruthy();
    expect(screen.queryByText("🤙")).toBeNull();
  });

  it("keep what was seen for a deleted gesture, and built-in emojis for built-in gestures", () => {
    render(
      <GestureHistory
        history={[spock, seen({ gesture: "Thumb_Up", confidence: 0.8 })]}
        onClear={() => {}}
        lookup={new Map()}
      />,
    );
    expect(screen.getByText("🤚")).toBeTruthy();
    expect(screen.getByText("Spock")).toBeTruthy();
    expect(screen.getByText("👍")).toBeTruthy();
    expect(screen.getByText("Thumb Up")).toBeTruthy();
  });
});
