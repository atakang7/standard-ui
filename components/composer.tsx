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
    <div className="mx-auto w-full max-w-[850px] px-6">
      <div className="overflow-hidden rounded-[16px] border border-[var(--hairline-strong)] bg-[var(--raised)] shadow-[var(--dock-shadow)] focus-within:border-[color-mix(in_srgb,var(--accent)_42%,var(--hairline-strong))] focus-within:shadow-[var(--dock-focus)]">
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
          className="block max-h-[280px] min-h-[56px] w-full resize-none bg-transparent px-4 pb-2.5 pt-3.5 text-[15.5px] leading-[1.6] text-[var(--fg)] placeholder:text-[var(--subtle)] placeholder:opacity-60 disabled:opacity-60"
        />

        <div className="group/bar flex items-center justify-between gap-2 border-t border-[var(--hairline)] bg-[color-mix(in_srgb,var(--rail)_65%,transparent)] px-3 py-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5 opacity-70 group-hover/bar:opacity-100">{left}</div>

          <div className="flex shrink-0 items-center gap-2">
            {right}
            {estTokens > 0 ? (
              <span
                className="font-[family-name:var(--font-code)] text-[10.5px] text-[var(--muted)] opacity-60 tabular-nums group-hover/bar:opacity-100"
                title="Estimated prompt tokens"
              >
                ~{estTokens >= 1000 ? `${(estTokens / 1000).toFixed(1)}K` : estTokens} tok
              </span>
            ) : (
              <span className="hidden font-[family-name:var(--font-code)] text-[10.5px] text-[var(--subtle)] opacity-45 group-hover/bar:opacity-90 sm:inline">
                {busy ? "esc stop" : "↵ send · ⇧↵ line"}
              </span>
            )}
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-fg)] shadow-[var(--spec-top-strong)] hover:opacity-90"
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
                className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] shadow-[var(--spec-top-strong)] hover:brightness-110 disabled:bg-[var(--active)] disabled:text-[var(--subtle)] disabled:shadow-none"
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
