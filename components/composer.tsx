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
    // On touch this would throw the keyboard over the page.
    if (window.matchMedia("(hover: hover)").matches) ref.current?.focus();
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
    <div className="mx-auto w-full max-w-[768px] px-6 max-md:px-3">
      <div className="msgbox overflow-hidden rounded-[16px] border border-[var(--line-strong)] bg-[var(--raised)] shadow-[var(--dock-shadow)] focus-within:border-[color-mix(in_srgb,var(--fg)_26%,transparent)] focus-within:shadow-[var(--dock-focus)]">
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
          className="!outline-none block max-h-[280px] min-h-[40px] w-full resize-none bg-transparent px-3.5 pb-1 pt-2.5 text-[14px] light:text-[15px] leading-[1.55] text-[var(--fg)] placeholder:text-[var(--muted)] disabled:opacity-60"
        />

        <div className="group/bar flex items-center justify-between gap-2 pb-2 pl-[7px] pr-2 pt-0.5">
          <div className="flex min-w-0 flex-1 items-center gap-1">{left}</div>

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
              <span className="hidden font-[family-name:var(--font-code)] text-[10.5px] text-[var(--subtle)] opacity-45 group-hover/bar:opacity-90 sm:inline light:!hidden">
                {busy ? "esc stop" : "↵ send · ⇧↵ line"}
              </span>
            )}
            {busy ? (
              <button
                type="button"
                onClick={onStop}
                className="send-btn inline-flex h-8 items-center gap-1.5 rounded-full bg-[var(--accent)] px-3 text-[11.5px] font-semibold text-[var(--accent-fg)] hover:opacity-90"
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
                className="send-btn inline-flex h-8 w-8 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-fg)] hover:brightness-110 disabled:bg-[var(--active)] disabled:text-[var(--subtle)] "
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
