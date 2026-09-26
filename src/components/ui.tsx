import type { ButtonHTMLAttributes, ReactNode } from "react";

// ── Icons (1.5px stroke, 16px grid) ───────────────────────────────────────────

const PATHS = {
  dashboard: "M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z",
  ratios: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  actif: "M3 21h18M5 21V10M19 21V10M9 21v-7M15 21v-7M2 10l10-6 10 6",
  passif: "M4 4h16v16H4zM4 9h16M4 14h16M9 4v16",
  result: "M3 17l6-6 4 4 8-8M15 7h6v6",
  balance: "M12 3v18M5 21h14M6 7l-3 7a3 3 0 0 0 6 0zM18 7l-3 7a3 3 0 0 0 6 0zM4 7h16",
  flow: "M4 7h13l-3-3M20 17H7l3 3",
  building: "M4 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M16 9h2a2 2 0 0 1 2 2v10M2 21h20M8 7h4M8 11h4M8 15h4",
  chevronDown: "M6 9l6 6 6-6",
  chevronRight: "M9 6l6 6-6 6",
  upload: "M12 16V4M7 9l5-5 5 5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  download: "M12 4v12M7 11l5 5 5-5M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3",
  file: "M14 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8zM14 3v5h5",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  check: "M5 12l5 5 9-10",
  alert: "M12 9v4M12 17h.01M10.3 3.9L1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  lock: "M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4",
  swap: "M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7",
  pencil: "M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  backspace: "M21 5H9l-6 7 6 7h12zM12 9l6 6M18 9l-6 6",
  info: "M12 8h.01M11 12h1v5h1M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 16, className = "" }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}

// ── Buttons ───────────────────────────────────────────────────────────────────

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent-600 text-white border-accent-700 hover:bg-accent-700",
  secondary: "bg-white text-zinc-700 border-zinc-300 hover:bg-zinc-50 hover:border-zinc-400",
  ghost: "bg-transparent text-zinc-600 border-transparent hover:bg-zinc-100 hover:text-zinc-900",
  danger: "bg-white text-neg border-zinc-300 hover:bg-red-50 hover:border-red-300",
};

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: IconName;
  size?: "sm" | "md";
}

export function Button({ variant = "secondary", icon, size = "md", className = "", children, ...rest }: ButtonProps) {
  const sz = size === "sm" ? "h-7 px-2.5 text-[12px] gap-1.5" : "h-8 px-3 text-[13px] gap-2";
  return (
    <button
      {...rest}
      className={`inline-flex items-center justify-center rounded-md border font-medium transition-colors disabled:opacity-45 disabled:pointer-events-none ${sz} ${VARIANTS[variant]} ${className}`}
    >
      {icon && <Icon name={icon} size={size === "sm" ? 14 : 15} />}
      {children}
    </button>
  );
}

// ── Layout primitives ─────────────────────────────────────────────────────────

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`bg-white border border-zinc-200 rounded-lg ${className}`}>{children}</section>;
}

export function CardHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex items-start justify-between gap-4 px-5 pt-4 pb-3 border-b border-zinc-100">
      <div className="min-w-0">
        <h3 className="text-[13px] font-semibold text-zinc-900">{title}</h3>
        {subtitle && <p className="text-[12px] text-zinc-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

export function Segmented<T extends string | number>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (v: T) => void;
  label?: string;
}) {
  return (
    <div className="inline-flex items-center gap-2">
      {label && <span className="text-[12px] text-zinc-500">{label}</span>}
      <div className="inline-flex rounded-md border border-zinc-300 bg-white p-0.5">
        {options.map((o) => (
          <button
            key={String(o.value)}
            onClick={() => onChange(o.value)}
            className={`num h-6 px-2.5 rounded-[4px] text-[12px] font-medium transition-colors ${
              o.value === value ? "bg-zinc-900 text-white" : "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export function Notice({ tone = "info", title, children }: { tone?: "info" | "warn" | "error"; title?: string; children: ReactNode }) {
  const cfg = {
    info: { box: "border-accent-200 bg-accent-50 text-accent-800", icon: "info" as IconName },
    warn: { box: "border-amber-200 bg-amber-50 text-amber-900", icon: "alert" as IconName },
    error: { box: "border-red-200 bg-red-50 text-red-900", icon: "alert" as IconName },
  }[tone];
  return (
    <div className={`flex gap-3 rounded-md border px-4 py-3 text-[13px] ${cfg.box}`}>
      <Icon name={cfg.icon} className="mt-0.5 opacity-80" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? "mt-0.5 opacity-90" : ""}>{children}</div>
      </div>
    </div>
  );
}

export function Loading({ label = "Chargement…" }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 h-64 text-[13px] text-zinc-500">
      <span className="h-3.5 w-3.5 rounded-full border-2 border-zinc-300 border-t-zinc-600 animate-spin" />
      {label}
    </div>
  );
}

export function Modal({ title, onClose, children, width = "max-w-md" }: { title: string; onClose: () => void; children: ReactNode; width?: string }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-900/40 p-4" onMouseDown={onClose}>
      <div
        className={`w-full ${width} max-h-[90vh] flex flex-col rounded-lg border border-zinc-200 bg-white shadow-[0_16px_48px_-12px_rgba(0,0,0,0.25)]`}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 h-12 border-b border-zinc-100">
          <h2 className="text-[14px] font-semibold text-zinc-900">{title}</h2>
          <button onClick={onClose} className="p-1 -mr-1 rounded text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100" aria-label="Fermer">
            <Icon name="close" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export const inputCls =
  "w-full h-8 rounded-md border border-zinc-300 bg-white px-2.5 text-[13px] text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-accent-500 focus:ring-2 focus:ring-accent-100";

// ── Number formatting ────────────────────────────────────────────────────────

const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const fmtAmount = (v: number) => nf2.format(v);
export const fmtInt = (v: number) => nf0.format(Math.round(v));
export const fmtMillions = (v: number) => `${nf1.format(v / 1_000_000)} M`;
