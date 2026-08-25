import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';

export function Button({
  kind = 'primary',
  size,
  block,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  kind?: 'primary' | 'accent' | 'ghost' | 'danger';
  size?: 'sm';
  block?: boolean;
}) {
  const cls = ['btn', `btn--${kind}`, size === 'sm' ? 'btn--sm' : '', block ? 'btn--block' : ''].join(' ').trim();
  return (
    <button className={cls} {...rest}>
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint && <span className="muted">{hint}</span>}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input className="input" {...props} />;
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className="input" {...props} />;
}

export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className="input" {...props} />;
}

export function Card({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className={onClick ? 'card card--tappable' : 'card'} onClick={onClick}>
      {children}
    </div>
  );
}

export function Chip({
  selected,
  children,
  onClick,
}: {
  selected?: boolean;
  children: ReactNode;
  onClick?: () => void;
}) {
  return (
    <button type="button" className={selected ? 'chip chip--selected' : 'chip'} onClick={onClick}>
      {children}
    </button>
  );
}

export function Tag({ kind = 'neutral', children }: { kind?: 'win' | 'loss' | 'amber' | 'neutral'; children: ReactNode }) {
  return <span className={`tag tag--${kind}`}>{children}</span>;
}

const AVATAR_HUES = ['#178A4C', '#B97E17', '#2563EB', '#7C3AED', '#D24040', '#0F766E'];

function hueFor(tone: string): string {
  let hash = 0;
  for (let i = 0; i < tone.length; i++) hash = (hash * 31 + tone.charCodeAt(i)) % AVATAR_HUES.length;
  return AVATAR_HUES[hash] ?? AVATAR_HUES[0];
}

export function Avatar({
  initials,
  tone,
  avatarUrl,
  size = 40,
}: {
  initials: string;
  tone: string;
  avatarUrl?: string | null;
  size?: number;
}) {
  const style = { width: size, height: size, fontSize: size * 0.35, background: hueFor(tone) };
  if (avatarUrl) {
    return <img className="avatar" style={style} src={avatarUrl} alt={initials} />;
  }
  return (
    <div className="avatar" style={style}>
      {initials}
    </div>
  );
}

export function Spinner() {
  return <div className="spinner" />;
}

export function CenterSpinner() {
  return (
    <div className="center-page">
      <Spinner />
    </div>
  );
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="empty-state">
      <p style={{ fontWeight: 700, color: 'var(--ink)' }}>{title}</p>
      {hint && <p className="muted">{hint}</p>}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="error-box">{message}</div>;
}

export function fmtNum(n: number): string {
  return new Intl.NumberFormat('fa-IR').format(n);
}

export function fmtRelative(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diffMs / 60000);
  if (mins < 1) return 'همین الان';
  if (mins < 60) return `${fmtNum(mins)} دقیقه پیش`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${fmtNum(hours)} ساعت پیش`;
  const days = Math.round(hours / 24);
  return `${fmtNum(days)} روز پیش`;
}

export const SPORT_LABELS: Record<string, string> = {
  tennis: 'تنیس',
  padel: 'پدل',
  pickleball: 'پیکل‌بال',
};
