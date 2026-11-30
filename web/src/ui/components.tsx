/** Small pieces used by every screen. No text is written here; it all comes from i18n. */
import {
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  formatPiastres,
  formatQuantity,
  MoneyError,
  normalizeDigits,
  parseAmountToPiastres,
  parseQuantityToMilli,
} from "../../../src/lib/money.ts";
import { useI18n } from "../i18n/index.tsx";
import { setLeaveGuard } from "../route.ts";
import { IconSearch } from "./icons.tsx";

export const reducedMotion = () =>
  typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** An amount, always left-to-right and right-aligned, even in an Arabic layout. */
export function Money({ piastres, bold }: { piastres: number; bold?: boolean }) {
  const { t } = useI18n();
  return (
    <span className="ltr nowrap" style={bold ? { fontWeight: 700 } : undefined}>
      {formatPiastres(piastres)} {t.common.egp}
    </span>
  );
}

export function Pill({ status }: { status: "draft" | "issued" | "cancelled" }) {
  const { t } = useI18n();
  return <span className={`pill ${status}`}>{t.invoices.docStatus[status]}</span>;
}

export function TextField(
  { label, value, onChange, hint, type = "text", placeholder, disabled, dir, multiline, autoComplete }: {
    label: string;
    value: string;
    onChange: (value: string) => void;
    hint?: string;
    type?: string;
    placeholder?: string;
    disabled?: boolean;
    dir?: "ltr" | "rtl" | "auto";
    multiline?: boolean;
    autoComplete?: string;
  },
) {
  const id = useId();
  const shared = {
    id,
    value,
    dir: dir ?? "auto" as const,
    placeholder,
    disabled,
    autoComplete,
    onChange: (
      event: { target: { value: string } },
    ) => onChange(event.target.value),
  };
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      {multiline ? <textarea {...shared} /> : <input type={type} {...shared} />}
      {hint ? <div className="tiny muted" style={{ marginBlockStart: 4 }}>{hint}</div> : null}
    </div>
  );
}

/**
 * A box for a number that keeps exactly what is being typed ("1", "12.",
 * "12.5", "") while the parsed value lives upstream.
 *
 * The text is only rewritten when the value changes from somewhere else — a
 * product picked, the discount type switched. It used to compare formatted
 * text instead, so the "1" of "15" came back as "1.00" and the next key made
 * it "1.005".
 */
function NumericField<V extends number | null>(
  { label, value, format, parse, onParsed, disabled }: {
    label: string;
    value: V;
    format: (value: V) => string;
    parse: (text: string) => V;
    onParsed: (value: V) => void;
    disabled?: boolean;
  },
) {
  const id = useId();
  const [text, setText] = useState(() => format(value));
  const [typed, setTyped] = useState(value);
  if (!Object.is(value, typed)) {
    // React's documented way to follow a prop: https://react.dev/reference/react/useState
    setTyped(value);
    setText(format(value));
  }

  let invalid = false;
  try {
    parse(text);
  } catch (error) {
    if (!(error instanceof MoneyError)) throw error;
    invalid = true;
  }

  return (
    <div className="field-num">
      <label htmlFor={id}>{label}</label>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={text}
        disabled={disabled}
        aria-invalid={invalid || undefined}
        onChange={(event) => {
          const next = event.target.value;
          setText(next);
          try {
            const parsed = parse(next);
            setTyped(parsed);
            onParsed(parsed);
          } catch (error) {
            // Half-typed input is left alone until it parses. Anything that is
            // not a number problem is a real bug and must not be swallowed.
            if (!(error instanceof MoneyError)) throw error;
          }
        }}
        onBlur={() => setText(format(value))}
      />
    </div>
  );
}

const pounds = (piastres: number) => formatPiastres(piastres, { grouping: false });

/** A money box. The value is whole piastres; the box shows ordinary pounds. */
export function MoneyField(
  { label, piastres, onChange, disabled }: {
    label: string;
    piastres: number;
    onChange: (piastres: number) => void;
    disabled?: boolean;
  },
) {
  return (
    <NumericField
      label={label}
      value={piastres}
      format={pounds}
      parse={parseAmountToPiastres}
      onParsed={onChange}
      disabled={disabled}
    />
  );
}

/** A money box that may be left empty, meaning "no price" rather than zero. */
export function OptionalMoneyField(
  { label, piastres, onChange }: {
    label: string;
    piastres: number | null;
    onChange: (piastres: number | null) => void;
  },
) {
  return (
    <NumericField<number | null>
      label={label}
      value={piastres}
      format={(value) => (value === null ? "" : pounds(value))}
      parse={(text) => (normalizeDigits(text) === "" ? null : parseAmountToPiastres(text))}
      onParsed={onChange}
    />
  );
}

/** A quantity box. Up to three decimals, stored as thousandths. */
export function QuantityField(
  { label, milli, onChange, disabled }: {
    label: string;
    milli: number;
    onChange: (milli: number) => void;
    disabled?: boolean;
  },
) {
  return (
    <NumericField
      label={label}
      value={milli}
      format={formatQuantity}
      parse={parseQuantityToMilli}
      onParsed={onChange}
      disabled={disabled}
    />
  );
}

/** "12.5" -> 1250 basis points. 0 to 100, two decimals, Arabic digits too. */
function parsePercentToBp(text: string): number {
  const bp = parseAmountToPiastres(text);
  if (bp < 0 || bp > 10000) throw new MoneyError(`percent out of range: "${text}"`);
  return bp;
}

/** A percentage box (discounts, VAT). The value is basis points. */
export function PercentField(
  { label, bp, onChange, disabled }: {
    label: string;
    bp: number;
    onChange: (bp: number) => void;
    disabled?: boolean;
  },
) {
  return (
    <NumericField
      label={label}
      value={bp}
      format={(value) => String(value / 100)}
      parse={parsePercentToBp}
      onParsed={onChange}
      disabled={disabled}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* Sheets                                                                     */
/* -------------------------------------------------------------------------- */

const SHEET_LEAVE_MS = 200;
/** Open sheets, newest last: only the top one answers Escape. */
const openSheets: object[] = [];

/**
 * A panel that slides up from the bottom on a phone and settles in the middle
 * on a wide screen.
 *
 * It stays mounted while it slides away, still showing what it showed last,
 * so closing is as smooth as opening — before, it vanished in one frame. Drag
 * the handle down to dismiss it, as the handle suggests.
 */
export function Sheet(
  { open = true, title, children, onClose }: {
    open?: boolean;
    title: string;
    children: ReactNode;
    onClose: () => void;
  },
) {
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const leaving = mounted && !open;

  const last = useRef({ title, children });
  if (open) last.current = { title, children };

  const close = useRef(onClose);
  close.current = onClose;
  const sheet = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setMounted(false), reducedMotion() ? 0 : SHEET_LEAVE_MS);
    return () => clearTimeout(timer);
  }, [leaving]);

  useEffect(() => {
    if (!open) return;
    const token = {};
    openSheets.push(token);
    const before = document.activeElement as HTMLElement | null;
    sheet.current?.focus({ preventScroll: true });
    document.documentElement.classList.add("sheet-open");

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && openSheets.at(-1) === token) close.current();
    };
    globalThis.addEventListener("keydown", onKey);
    return () => {
      globalThis.removeEventListener("keydown", onKey);
      openSheets.splice(openSheets.indexOf(token), 1);
      if (openSheets.length === 0) document.documentElement.classList.remove("sheet-open");
      before?.focus?.({ preventScroll: true });
    };
  }, [open]);

  // Drag-to-dismiss, from the handle and title only, so lists inside scroll.
  const drag = useRef<{ y: number; time: number; dy: number } | null>(null);
  const grab = {
    onPointerDown: (event: ReactPointerEvent<HTMLDivElement>) => {
      // Touch only: on a desktop the sheet is a centred dialog, not a drawer.
      if (event.pointerType === "mouse" || !sheet.current) return;
      drag.current = { y: event.clientY, time: performance.now(), dy: 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      sheet.current.style.transition = "none";
    },
    onPointerMove: (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!drag.current || !sheet.current) return;
      drag.current.dy = Math.max(0, event.clientY - drag.current.y);
      sheet.current.style.transform = `translateY(${drag.current.dy}px)`;
    },
    onPointerUp: () => release(),
    onPointerCancel: () => release(),
  };
  function release() {
    const moved = drag.current;
    drag.current = null;
    const el = sheet.current;
    if (!moved || !el) return;
    const speed = moved.dy / Math.max(1, performance.now() - moved.time);
    el.style.transition = "";
    if (moved.dy > 90 || (moved.dy > 20 && speed > 0.5)) close.current();
    else el.style.transform = "";
  }

  if (!mounted) return null;
  const shown = last.current;

  return createPortal(
    <div
      className={`scrim${leaving ? " leaving" : ""}`}
      onClick={(event) => {
        if (event.target === event.currentTarget && !leaving) close.current();
      }}
    >
      <div
        ref={sheet}
        className={`sheet${leaving ? " leaving" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={shown.title}
        tabIndex={-1}
      >
        <div className="sheet-grab" {...grab}>
          <h2>{shown.title}</h2>
        </div>
        {shown.children}
      </div>
    </div>,
    document.body,
  );
}

/** A yes/no question in a sheet, instead of the browser's own confirm box. */
export function ConfirmSheet(
  { open, title, body, confirmLabel, danger, onConfirm, onClose }: {
    open: boolean;
    title: string;
    body?: string;
    confirmLabel: string;
    danger?: boolean;
    onConfirm: () => void;
    onClose: () => void;
  },
) {
  const { t } = useI18n();
  return (
    <Sheet open={open} title={title} onClose={onClose}>
      {body ? <p>{body}</p> : null}
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>{t.common.cancel}</button>
        <button
          type="button"
          className={`btn ${danger ? "danger" : "primary"}`}
          onClick={onConfirm}
        >
          {confirmLabel}
        </button>
      </div>
    </Sheet>
  );
}

/**
 * While `dirty`, leaving the screen asks whether to save first, and closing
 * or reloading the tab gets the browser's own warning. Returns the sheet that
 * asks; render it anywhere in the screen.
 */
export function useLeaveGuard(dirty: boolean, save: () => Promise<boolean>): ReactNode {
  const { t } = useI18n();
  const [proceed, setProceed] = useState<(() => void) | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!dirty) return;
    setLeaveGuard((go) => setProceed(() => go));
    const onUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    globalThis.addEventListener("beforeunload", onUnload);
    return () => {
      setLeaveGuard(null);
      globalThis.removeEventListener("beforeunload", onUnload);
    };
  }, [dirty]);

  const leave = () => {
    const go = proceed;
    setProceed(null);
    go?.();
  };

  return (
    <Sheet open={proceed !== null} title={t.leave.title} onClose={() => setProceed(null)}>
      <div className="actions">
        <button type="button" className="btn" onClick={leave}>{t.leave.discard}</button>
        <button
          type="button"
          className="btn primary"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const saved = await save();
            setBusy(false);
            if (saved) leave();
          }}
        >
          {busy ? t.common.saving : t.common.save}
        </button>
      </div>
    </Sheet>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="empty">{t.common.loading}</div>;
}

export function Empty({ message }: { message: string }) {
  return <div className="empty">{message}</div>;
}

/* -------------------------------------------------------------------------- */
/* Feedback                                                                   */
/* -------------------------------------------------------------------------- */

/**
 * A short message that does not move anything.
 *
 * Confirmations used to be a banner inserted at the top of the screen, which
 * pushed everything down at the moment you were reading it. This floats above
 * instead and takes itself away.
 */
export function Toast(
  { message, tone = "plain", onDone }: {
    message: string;
    tone?: "plain" | "ok" | "bad";
    onDone: () => void;
  },
) {
  const [leaving, setLeaving] = useState(false);
  const done = useRef(onDone);
  done.current = onDone;

  // The timer follows the message only. It used to restart on every render
  // (onDone is a new function each time), so typing kept a toast up forever.
  useEffect(() => {
    setLeaving(false);
    const stay = tone === "bad" ? 6000 : 3000;
    const fade = setTimeout(() => setLeaving(true), stay);
    const gone = setTimeout(() => done.current(), stay + 180);
    return () => {
      clearTimeout(fade);
      clearTimeout(gone);
    };
  }, [message, tone]);

  // Every toast goes to one shared stack, so two at once sit one above the
  // other instead of on top of each other.
  return createPortal(
    <div
      className={`toast ${tone === "plain" ? "" : tone}${leaving ? " leaving" : ""}`}
      role="status"
    >
      {message}
    </div>,
    toastStack(),
  );
}

function toastStack(): HTMLElement {
  let stack = document.getElementById("toasts");
  if (!stack) {
    stack = document.createElement("div");
    stack.id = "toasts";
    stack.className = "toast-wrap";
    document.body.append(stack);
  }
  return stack;
}

/** Grey shapes the size of what is coming, instead of the word "Loading". */
export function Skeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="list" aria-hidden="true">
      {Array.from({ length: rows }, (_, index) => (
        <div
          key={index}
          className="skeleton"
          style={{ blockSize: 68, opacity: 1 - index * 0.12 }}
        />
      ))}
    </div>
  );
}

export function EmptyState(
  { glyph, message, action }: { glyph?: ReactNode; message: string; action?: ReactNode },
) {
  return (
    <div className="empty">
      {glyph ? <div className="glyph">{glyph}</div> : null}
      <div>{message}</div>
      {action}
    </div>
  );
}

/** A search box with the magnifier inside it. */
export function SearchField(
  { value, onChange, placeholder }: {
    value: string;
    onChange: (value: string) => void;
    placeholder: string;
  },
) {
  return (
    <div className="search">
      <IconSearch />
      <input
        type="search"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

/** Two or three choices shown side by side, for settings that are not lists. */
export function Segmented<T extends string>(
  { value, options, onChange }: {
    value: T;
    options: Array<{ value: T; label: string; icon?: ReactNode }>;
    onChange: (value: T) => void;
  },
) {
  return (
    <div className="seg" role="group">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.icon}
          {option.label}
        </button>
      ))}
    </div>
  );
}
