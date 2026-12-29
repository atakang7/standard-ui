import { plainReason } from "../lib/trouble";
import { CloseIcon } from "./icons";

type TroubleProps = {
  title: string;
  reason?: unknown;
  onRetry?: () => void;
  onClose?: () => void;
  /** Narrow places: the button goes under the words. */
  stacked?: boolean;
  className?: string;
};

/** Something didn't work: what, why, and the way forward, in the place it happened. */
export function Trouble({ title, reason, onRetry, onClose, stacked, className = "" }: TroubleProps) {
  const why = plainReason(reason);
  const retry = onRetry ? (
    <button type="button" onClick={onRetry} className="shrink-0 rounded-[7px] px-2 text-[12.5px] font-medium leading-6 text-[var(--fg)] hover:bg-[var(--active)] [@media(hover:none)]:min-h-9">
      Try again
    </button>
  ) : null;
  return (
    <div role="status" className={`trouble flex items-start gap-2.5 rounded-[10px] bg-[var(--hover)] px-3 py-2 text-left text-[13px] leading-5 ${className}`}>
      <span aria-hidden="true" className="mt-[7px] h-[6px] w-[6px] shrink-0 rounded-full bg-[var(--err)]" />
      <div className="min-w-0 flex-1">
        <div className="text-[var(--fg)]">{title}</div>
        {why ? <div className="break-words text-[12px] text-[var(--muted)]">{why}</div> : null}
        {stacked ? <div className="-ml-2 mt-0.5">{retry}</div> : null}
      </div>
      {stacked ? null : retry}
      {onClose ? (
        <button type="button" onClick={onClose} aria-label="Dismiss" title="Dismiss" className="shrink-0 rounded-[7px] p-1.5 text-[var(--muted)] hover:bg-[var(--active)] hover:text-[var(--fg)]">
          <CloseIcon size={12} />
        </button>
      ) : null}
    </div>
  );
}
