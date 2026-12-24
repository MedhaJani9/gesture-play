import { useState } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { HAND_EMOJIS } from "@/lib/gestureInfo";

/** A button showing the current emoji; click it to pick a hand emoji or type any other. */
export function EmojiPicker({
  value,
  onChange,
  label,
  disabled,
  className = "",
}: {
  value: string;
  onChange: (emoji: string) => void;
  /** Accessible name, e.g. "Change emoji for Spock". */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const [custom, setCustom] = useState("");

  const choose = (emoji: string) => {
    onChange(emoji);
    setCustom("");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={label}
          title={label}
          disabled={disabled}
          className={`rounded-lg border border-border bg-secondary/50 hover:border-primary hover:bg-secondary transition-colors focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-50 disabled:cursor-not-allowed ${className}`}
        >
          {value}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-64 p-3 space-y-3" align="start">
        <div className="grid grid-cols-6 gap-1" role="listbox" aria-label="Hand emojis">
          {HAND_EMOJIS.map((e) => (
            <button
              key={e}
              type="button"
              role="option"
              aria-selected={e === value}
              onClick={() => choose(e)}
              className={`h-9 rounded-md text-xl hover:bg-secondary transition-colors ${
                e === value ? "bg-primary/20 ring-1 ring-primary" : ""
              }`}
            >
              {e}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(ev) => {
            ev.preventDefault();
            if (custom.trim()) choose(custom.trim());
          }}
        >
          <input
            value={custom}
            onChange={(ev) => setCustom([...ev.target.value].slice(0, 2).join(""))}
            placeholder="Or type one"
            aria-label="Type any emoji"
            className="flex-1 min-w-0 px-2 py-1.5 rounded-md bg-secondary/50 border border-border text-xs font-mono focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <button
            type="submit"
            disabled={!custom.trim()}
            className="px-3 py-1.5 rounded-md text-[10px] font-mono bg-primary text-primary-foreground disabled:opacity-40"
          >
            USE
          </button>
        </form>
      </PopoverContent>
    </Popover>
  );
}
