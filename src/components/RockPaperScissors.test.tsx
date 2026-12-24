import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RockPaperScissors } from "./RockPaperScissors";
import type { GestureResult } from "@/hooks/useGestureRecognizer";

const hand = (gesture: string): GestureResult[] => [
  { gesture, confidence: 0.9, timestamp: Date.now(), handedness: "Right" },
];
const NONE: GestureResult[] = [];

function setup(gestures: GestureResult[] = NONE, isCameraOn = true) {
  const view = render(<RockPaperScissors currentGestures={gestures} isCameraOn={isCameraOn} />);
  const update = (g: GestureResult[], cam = isCameraOn) =>
    view.rerender(<RockPaperScissors currentGestures={g} isCameraOn={cam} />);
  return { update };
}

const advance = (ms: number) => act(() => void vi.advanceTimersByTime(ms));

/** Click PLAY and run the 3-2-1 countdown to the waiting phase. */
function playAndCountDown() {
  fireEvent.click(screen.getByRole("button", { name: /play|next/i }));
  for (let i = 0; i < 4; i++) advance(1000);
}

describe("Rock Paper Scissors round flow", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("waits indefinitely for a move instead of getting stuck", () => {
    setup();
    playAndCountDown();
    expect(screen.getByText("SHOW YOUR MOVE!")).toBeInTheDocument();
    advance(60_000); // a full minute with no hand in view
    expect(screen.getByText("SHOW YOUR MOVE!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "CANCEL" })).toBeInTheDocument();
  });

  it("locks the move only after it is held steadily", () => {
    vi.spyOn(Math, "random").mockReturnValue(0); // computer always plays rock
    const { update } = setup();
    playAndCountDown();
    update(hand("Closed_Fist"));
    expect(screen.getByText("Hold ROCK steady…")).toBeInTheDocument();
    advance(300);
    update(hand("Open_Palm")); // changed mind: the hold restarts
    advance(300);
    expect(screen.getByText("SHOW YOUR MOVE!")).toBeInTheDocument();
    advance(250);
    expect(screen.getByText("PAPER")).toBeInTheDocument(); // player's locked move
    expect(screen.getByText("ROCK")).toBeInTheDocument(); // computer's move
    expect(screen.getByText("YOU WIN!")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "AGAIN" })).toBeInTheDocument();
    expect(screen.getByText("R1")).toBeInTheDocument();
  });

  it("ignores gestures that are not moves", () => {
    const { update } = setup();
    playAndCountDown();
    update(hand("Thumb_Up"));
    advance(5000);
    expect(screen.getByText("SHOW YOUR MOVE!")).toBeInTheDocument();
  });

  it("can cancel during the countdown and while waiting, without scoring", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "PLAY" }));
    advance(1000);
    fireEvent.click(screen.getByRole("button", { name: "CANCEL" }));
    expect(screen.getByRole("button", { name: "PLAY" })).toBeInTheDocument();

    playAndCountDown();
    fireEvent.click(screen.getByRole("button", { name: "CANCEL" }));
    expect(screen.getByRole("button", { name: "PLAY" })).toBeInTheDocument();
    expect(screen.queryByText("R1")).not.toBeInTheDocument();
  });

  it("returns to the start if the camera is turned off mid-round", () => {
    const { update } = setup();
    playAndCountDown();
    update(NONE, false);
    expect(screen.queryByText("SHOW YOUR MOVE!")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "PLAY" })).toBeDisabled();
  });

  it("offers Reset Score after the first round", () => {
    const { update } = setup();
    playAndCountDown();
    update(hand("Victory"));
    advance(600);
    fireEvent.click(screen.getByText("Reset Score"));
    expect(screen.getByRole("button", { name: "PLAY" })).toBeInTheDocument();
    expect(screen.queryByText("R1")).not.toBeInTheDocument();
  });
});
