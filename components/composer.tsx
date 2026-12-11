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

/** Pill composer: Enter sends, Shift+Enter breaks the line, Esc interrupts a running turn. */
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

  const canSend = Boolean(text.trim()) && !busy && !disabled;

  function send() {
    if (!canSend) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-6">
      <div className="rounded-[22px] border border-[var(--line-strong)] bg-[var(--raised)] p-2 shadow-[var(--shadow)] transition focus-within:border-[color-mix(in_srgb,var(--fg)_25%,transparent)]">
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
          className="block max-h-[280px] min-h-[44px] w-full resize-none bg-transparent px-2.5 pt-2 text-[15px] leading-6 placeholder:text-[var(--subtle)] disabled:opacity-60"
        />
        <div className="flex items-center gap-1 pt-1">
          <div className="flex min-w-0 flex-1 items-center gap-1">{left}</div>
          {right}
          {busy ? (
            <button
              type="button"
              onClick={onStop}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--fg)] text-[var(--canvas)] transition hover:opacity-85"
              aria-label="Stop"
              title="Stop (Esc)"
            >
              <StopIcon size={12} />
            </button>
          ) : (
            <button
              type="button"
              onClick={send}
              disabled={!canSend}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent)] text-white transition hover:brightness-110 disabled:bg-[var(--active)] disabled:text-[var(--subtle)]"
              aria-label="Send"
            >
              <ArrowUpIcon size={16} strokeWidth={2.2} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
