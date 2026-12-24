import { RefObject } from "react";

export function WebcamView({
  videoRef,
  canvasRef,
  isCameraOn,
}: {
  videoRef: RefObject<HTMLVideoElement>;
  canvasRef: RefObject<HTMLCanvasElement>;
  isCameraOn: boolean;
}) {
  return (
    <div className="relative w-full aspect-[4/3] bg-muted/30 rounded-lg overflow-hidden neon-border hud-corner">
      {/* Scanline overlay */}
      <div className="absolute inset-0 scanline pointer-events-none z-10" />

      {!isCameraOn && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 z-20">
          <div className="w-16 h-16 rounded-full border-2 border-primary/30 flex items-center justify-center">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" className="text-primary/50">
              <path d="M23 7l-7 5 7 5V7z" />
              <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
            </svg>
          </div>
          <p className="text-muted-foreground text-xs font-mono">CAMERA OFFLINE</p>
        </div>
      )}

      <video
        ref={videoRef}
        className="absolute inset-0 w-full h-full object-cover"
        style={{ transform: "scaleX(-1)", display: isCameraOn ? "block" : "none" }}
        playsInline
        muted
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full object-cover pointer-events-none z-[5]"
        style={{ transform: "scaleX(-1)" }}
      />

      {/* HUD corners decoration */}
      {isCameraOn && (
        <>
          <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
            <div className="w-2 h-2 rounded-full bg-primary animate-pulse-neon" />
            <span className="text-[10px] text-primary font-mono">LIVE</span>
          </div>
          <div className="absolute top-3 right-3 z-10">
            <span className="text-[10px] text-muted-foreground font-mono">640×480</span>
          </div>
        </>
      )}
    </div>
  );
}
