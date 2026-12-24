import { useState, useEffect, useCallback, useRef } from "react";
import type { GestureResult } from "@/hooks/useGestureRecognizer";

type Move = "rock" | "paper" | "scissors" | null;
type GameResult = "win" | "lose" | "draw" | null;

const GESTURE_TO_MOVE: Record<string, Move> = {
  Closed_Fist: "rock",
  Open_Palm: "paper",
  Victory: "scissors",
};

const MOVE_EMOJI: Record<string, string> = {
  rock: "✊",
  paper: "🖐️",
  scissors: "✌️",
};

const MOVE_LABEL: Record<string, string> = {
  rock: "ROCK",
  paper: "PAPER",
  scissors: "SCISSORS",
};

function getComputerMove(): Move {
  const moves: Move[] = ["rock", "paper", "scissors"];
  return moves[Math.floor(Math.random() * 3)];
}

function getResult(player: Move, computer: Move): GameResult {
  if (!player || !computer) return null;
  if (player === computer) return "draw";
  if (
    (player === "rock" && computer === "scissors") ||
    (player === "paper" && computer === "rock") ||
    (player === "scissors" && computer === "paper")
  )
    return "win";
  return "lose";
}

const RESULT_CONFIG: Record<string, { label: string; class: string }> = {
  win: { label: "YOU WIN!", class: "text-primary neon-text" },
  lose: { label: "YOU LOSE", class: "text-destructive" },
  draw: { label: "DRAW", class: "text-accent" },
};

export function RockPaperScissors({
  currentGestures,
  isCameraOn,
}: {
  currentGestures: GestureResult[];
  isCameraOn: boolean;
}) {
  const [phase, setPhase] = useState<"idle" | "countdown" | "result">("idle");
  const [countdown, setCountdown] = useState(3);
  const [playerMove, setPlayerMove] = useState<Move>(null);
  const [computerMove, setComputerMove] = useState<Move>(null);
  const [result, setResult] = useState<GameResult>(null);
  const [score, setScore] = useState({ player: 0, computer: 0 });
  const [round, setRound] = useState(0);
  const lockedMoveRef = useRef<Move>(null);

  // Detect current gesture as a move
  const detectedMove: Move =
    currentGestures.length > 0
      ? GESTURE_TO_MOVE[currentGestures[0].gesture] || null
      : null;

  const startRound = useCallback(() => {
    setPhase("countdown");
    setCountdown(3);
    setPlayerMove(null);
    setComputerMove(null);
    setResult(null);
    lockedMoveRef.current = null;
  }, []);

  // Countdown timer
  useEffect(() => {
    if (phase !== "countdown") return;
    if (countdown <= 0) {
      // Lock whatever gesture is showing
      const move = lockedMoveRef.current || detectedMove;
      const cpu = getComputerMove();
      setPlayerMove(move);
      setComputerMove(cpu);
      const res = getResult(move, cpu);
      setResult(res);
      setPhase("result");
      setRound((r) => r + 1);
      if (res === "win") setScore((s) => ({ ...s, player: s.player + 1 }));
      if (res === "lose") setScore((s) => ({ ...s, computer: s.computer + 1 }));
      return;
    }
    const timer = setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, countdown, detectedMove]);

  // Track gesture during countdown
  useEffect(() => {
    if (phase === "countdown" && detectedMove) {
      lockedMoveRef.current = detectedMove;
    }
  }, [phase, detectedMove]);

  const resetGame = useCallback(() => {
    setPhase("idle");
    setScore({ player: 0, computer: 0 });
    setRound(0);
    setPlayerMove(null);
    setComputerMove(null);
    setResult(null);
  }, []);

  return (
    <div className="rounded-lg bg-card neon-border p-5 space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h3 className="font-display text-sm font-semibold neon-text tracking-wider uppercase">
          Rock Paper Scissors
        </h3>
        <div className="flex items-center gap-3 text-xs font-mono">
          <span className="text-primary">{score.player}</span>
          <span className="text-muted-foreground">—</span>
          <span className="text-destructive">{score.computer}</span>
          {round > 0 && (
            <span className="text-muted-foreground ml-1">R{round}</span>
          )}
        </div>
      </div>

      {/* Game Area */}
      <div className="flex items-center justify-around gap-4 min-h-[140px]">
        {/* Player side */}
        <div className="flex flex-col items-center gap-2 flex-1">
          <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
            You
          </span>
          <div className="w-20 h-20 rounded-lg bg-secondary/50 flex items-center justify-center border border-border">
            {phase === "result" && playerMove ? (
              <span className="text-4xl">{MOVE_EMOJI[playerMove]}</span>
            ) : phase === "countdown" && detectedMove ? (
              <span className="text-4xl opacity-60">
                {MOVE_EMOJI[detectedMove]}
              </span>
            ) : (
              <span className="text-2xl text-muted-foreground">?</span>
            )}
          </div>
          {phase === "result" && playerMove && (
            <span className="text-[10px] font-mono text-foreground">
              {MOVE_LABEL[playerMove]}
            </span>
          )}
        </div>

        {/* Center */}
        <div className="flex flex-col items-center gap-2">
          {phase === "idle" && (
            <button
              onClick={startRound}
              disabled={!isCameraOn}
              className="px-5 py-2.5 rounded-lg text-xs font-mono font-semibold bg-primary text-primary-foreground hover:bg-primary/80 neon-border-strong transition-all disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {round === 0 ? "PLAY" : "NEXT"}
            </button>
          )}
          {phase === "countdown" && (
            <div className="flex flex-col items-center">
              <span className="text-5xl font-display font-bold neon-text animate-pulse-neon">
                {countdown}
              </span>
              <span className="text-[10px] text-muted-foreground font-mono mt-1">
                Show your move!
              </span>
            </div>
          )}
          {phase === "result" && result && (
            <div className="flex flex-col items-center gap-2">
              <span
                className={`text-lg font-display font-bold ${RESULT_CONFIG[result].class}`}
              >
                {RESULT_CONFIG[result].label}
              </span>
              <button
                onClick={startRound}
                className="px-4 py-1.5 rounded-lg text-[10px] font-mono bg-secondary text-secondary-foreground hover:bg-secondary/80 transition-colors"
              >
                AGAIN
              </button>
            </div>
          )}
        </div>

        {/* Computer side */}
        <div className="flex flex-col items-center gap-2 flex-1">
          <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">
            CPU
          </span>
          <div className="w-20 h-20 rounded-lg bg-secondary/50 flex items-center justify-center border border-border">
            {phase === "result" && computerMove ? (
              <span className="text-4xl">{MOVE_EMOJI[computerMove]}</span>
            ) : phase === "countdown" ? (
              <span className="text-2xl text-muted-foreground animate-pulse-neon">
                🤖
              </span>
            ) : (
              <span className="text-2xl text-muted-foreground">?</span>
            )}
          </div>
          {phase === "result" && computerMove && (
            <span className="text-[10px] font-mono text-foreground">
              {MOVE_LABEL[computerMove]}
            </span>
          )}
        </div>
      </div>

      {/* Instructions */}
      {phase === "idle" && !isCameraOn && (
        <p className="text-center text-[10px] text-muted-foreground font-mono">
          Start the camera first, then play!
        </p>
      )}
      {phase === "idle" && isCameraOn && round === 0 && (
        <p className="text-center text-[10px] text-muted-foreground font-mono">
          ✊ Fist = Rock &nbsp;·&nbsp; 🖐️ Palm = Paper &nbsp;·&nbsp; ✌️ Victory
          = Scissors
        </p>
      )}

      {/* Reset */}
      {round >= 2 && phase !== "countdown" && (
        <div className="text-center">
          <button
            onClick={resetGame}
            className="text-[10px] font-mono text-muted-foreground hover:text-primary transition-colors"
          >
            Reset Score
          </button>
        </div>
      )}
    </div>
  );
}
