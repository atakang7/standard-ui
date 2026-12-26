"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpIcon, StopIcon } from "./icons";

type ComposerProps = {
  busy: boolean;
  disabled?: boolean;
  placeholder: string;
  onSend: (text: string) => void;
  onStop: () => void;
  left?: ReactNode;
  right?: ReactNode;
};

/** Precision studio composer: Enter sends, Shift+Enter breaks the line, Esc interrupts a running turn. */
export function Composer({ busy, disabled, placeholder, onSend, onStop, left, right }: ComposerProps) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "0px";
    el.style.height = `${Math.min(el.scrollHeight, 280)}px`;
  }, [text]);

  useEffect(() => {
    ref.current?.focus();
  }, [disabled]);

  useEffect(() => {
    if (!busy) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onStop();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onStop]);

  const trimmed = text.trim();
  const canSend = Boolean(trimmed) && !busy && !disabled;
  const estTokens = trimmed.length >= 40 ? Math.ceil(trimmed.length / 4) : 0;

  function send() {
    if (!canSend) return;
    onSend(trimmed);
    setText("");
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6">
      <div className="overflow-hidden rounded-[9px] border border-[var(--line-strong)] bg-[var(--raised)] shadow-[var(--shadow)] focus-within:border-[color-mix(in_srgb,var(--fg)_42%,transparent)]">
        <textarea
          ref={ref}
          rows={1}
          value={text}
          disabled={disabled}
          placeholder={placeholder}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault();
              send();
            }
          }}
          className="block max-h-[280px] min-h-[52px] w-full resize-none bg-transparent px-3.5 pb-2 pt-3 text-[14.5px] leading-[1.6] text-[var(--fg)] placeholder:text-[var(--subtle)] disabled:opacity-60"
        />

        <div className="flex items-center justify-between gap-2 border-t border-[var(--line)] bg-[var(--rail)] px-2.5 py-1.5">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">{left}</div>

          <div className="flex shrink-0 items-center gap-2">
            {right}
            {estTokens > 0 ? (
              <span
                className="font-[family-name:var(--font-code)] text-[10.5px] text-[var(--muted)] tabular-nums"
                title="Estimated prompt tokens"
              >
                ~{estTokens >= 1000 ? `${(estTokens / 1000).toFixed(1)}K` : estTokens} tok
              </span>
            ) : (
              <span className="hidden font-[family-name:var(--font-code)] text-[10.5px] text-[var(--subtle)] sm:inline">
                {busy ? "esc stop" : "↵ send · ⇧↵ line"}
              </span>
            )}
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-7 items-center gap-1.5 rounded-[5px] bg-[var(--accent)] px-2.5 text-[11.5px] font-semibold text-[var(--accent-fg)] hover:opacity-85"
                aria-label="Stop"
                title="Stop (Esc)"
              >
                <StopIcon size={10} />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={send}
                disabled={!canSend}
                className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] bg-[var(--accent)] text-[var(--accent-fg)] hover:brightness-110 disabled:bg-[var(--active)] disabled:text-[var(--subtle)]"
                aria-label="Send"
                title="Send (Enter)"
              >
                <ArrowUpIcon size={15} strokeWidth={2.1} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
