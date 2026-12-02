import { useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { FaHeart, FaRegHeart } from 'react-icons/fa';
import { FiChevronLeft, FiChevronRight, FiMessageCircle, FiShare2 } from 'react-icons/fi';
import type { IconType } from 'react-icons';
import { t, currentLocale, fmtNum } from '../i18n';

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

/** railColor — a thin colored bar on the card's leading edge (logical
 * inline-start, RTL-safe), matching the mobile app's own `Card` prop for
 * the same purpose (e.g. an amber rail for a pending/organizer card). */
export function Card({
  children,
  onClick,
  railColor,
}: {
  children: ReactNode;
  onClick?: () => void;
  railColor?: string;
}) {
  const style = railColor ? { borderInlineStart: `3px solid ${railColor}` } : undefined;
  return (
    <div className={onClick ? 'card card--tappable' : 'card'} onClick={onClick} style={style}>
      {children}
    </div>
  );
}

/** The card's own inner padded content area — Card itself has no padding
 * (Head/Kicker sit flush with the card edges, per the mobile anatomy),
 * so a card's body content wraps in this. */
export function CardBody({ children }: { children: ReactNode }) {
  return <div className="card__pad">{children}</div>;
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

export function hueFor(tone: string): string {
  let hash = 0;
  for (let i = 0; i < tone.length; i++) hash = (hash * 31 + tone.charCodeAt(i)) % AVATAR_HUES.length;
  return AVATAR_HUES[hash] ?? AVATAR_HUES[0];
}

export function Avatar({
  initials,
  tone,
  avatarUrl,
  size = 40,
  ring,
}: {
  initials: string;
  tone: string;
  avatarUrl?: string | null;
  size?: number;
  /** A colored ring around the avatar — 'win' highlights a match winner,
   * matching the mobile app's own MatchResultCard treatment. */
  ring?: 'win' | 'court';
}) {
  const ringCls = ring ? ` avatar--ring-${ring}` : '';
  const style = { width: size, height: size, fontSize: size * 0.35, background: hueFor(tone) };
  if (avatarUrl) {
    return <img className={`avatar${ringCls}`} style={style} src={avatarUrl} alt={initials} />;
  }
  return (
    <div className={`avatar${ringCls}`} style={style}>
      {initials}
    </div>
  );
}

export type RoleKind = 'player' | 'org' | 'club' | 'coach';

export function RoleChip({ kind }: { kind: RoleKind }) {
  const variant = kind === 'org' || kind === 'club' ? ' role-chip--org' : kind === 'coach' ? ' role-chip--coach' : '';
  return <span className={`role-chip${variant}`}>{t(`role_${kind}`)}</span>;
}

/** A small pill labeling the card's own competition/community context —
 * always LTR-safe direction (UGC names may be Latin), truncated. */
export function CtxChip({ label }: { label: string }) {
  return <span className="ctx-chip">{label}</span>;
}

/** A small uppercase eyebrow label above a card's Head (e.g. "چالش
 * جدید") — mirrors the mobile app's Kicker. `icon` is any react-icons
 * component (Fi* to match the mobile app's own Feather icon set). */
export function Kicker({ label, icon: Icon }: { label: string; icon?: IconType }) {
  return (
    <div className={Icon ? 'kicker kicker--icon' : 'kicker'}>
      {Icon && <Icon size={13} />}
      {label}
    </div>
  );
}

/** The card anatomy's own Head row: avatar → name (+ optional RoleChip)
 * → meta line, with an optional trailing CtxChip. `onClick` (e.g. "open
 * this person's profile") is the caller's responsibility — kept a plain
 * presentational row here since callers already wrap it in their own
 * navigation (see activity-cards.tsx's PlayerLink). */
export function CardHead({
  avatar,
  name,
  meta,
  role,
  ctx,
}: {
  avatar: ReactNode;
  name: ReactNode;
  meta?: string;
  role?: RoleKind;
  ctx?: string;
}) {
  return (
    <div className="card__head">
      {avatar}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row" style={{ gap: 6 }}>
          <span className="card__head-name">{name}</span>
          {role && <RoleChip kind={role} />}
        </div>
        {meta && <div className="card__head-meta">{meta}</div>}
      </div>
      {ctx && <CtxChip label={ctx} />}
    </div>
  );
}

/** A single row inside a list-shaped Card — mirrors the mobile app's own
 * `ListRow` (Settings-style: leading avatar/icon, label, trailing value +
 * chevron). Meant to be stacked inside one Card as siblings (each gets a
 * bottom hairline except the last); `onClick` makes it tappable. */
export function ListRow({
  avatar,
  label,
  meta,
  value,
  trailing,
  onClick,
}: {
  avatar?: ReactNode;
  label: ReactNode;
  meta?: string;
  value?: string;
  trailing?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <div className={onClick ? 'list-row list-row--tappable' : 'list-row'} onClick={onClick}>
      {avatar}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="list-row__label">{label}</div>
        {meta && <div className="list-row__meta">{meta}</div>}
      </div>
      {trailing}
      {value && <span className="list-row__value">{value}</span>}
      {onClick && <ChevronForward size={17} className="list-row__chevron" />}
    </div>
  );
}

/** A group of ListRows sharing one Card's borders/dividers. */
export function ListCard({ children }: { children: ReactNode }) {
  return (
    <Card>
      <div className="list-card">{children}</div>
    </Card>
  );
}

/**
 * The card anatomy's own ActionBar: like (real heart, red when liked) /
 * comment count / share. Controlled when `onToggleLike` is given (a real
 * activityId to persist against); otherwise a local-only cosmetic toggle,
 * matching the mobile app's own controlled/uncontrolled duality.
 */
export function ActionBar({
  likes,
  comments,
  onOpenComments,
  liked: likedProp,
  onToggleLike,
  onShare,
}: {
  likes: number;
  comments?: number;
  onOpenComments?: () => void;
  liked?: boolean;
  onToggleLike?: () => void;
  onShare?: () => void;
}) {
  const [localLiked, setLocalLiked] = useState(false);
  const controlled = onToggleLike != null;
  const liked = controlled ? !!likedProp : localLiked;
  const displayLikes = controlled ? likes : likes + (localLiked ? 1 : 0);

  function pressLike() {
    if (onToggleLike) onToggleLike();
    else setLocalLiked((v) => !v);
  }

  return (
    <div className="action-bar">
      <button
        type="button"
        className={`action-bar__btn${liked ? ' action-bar__btn--liked' : ''}`}
        onClick={pressLike}
        aria-label={t('w_like')}
        aria-pressed={liked}
      >
        {liked ? <FaHeart size={16} /> : <FaRegHeart size={16} />}
        <span className="action-bar__count">{fmtNum(displayLikes)}</span>
      </button>
      <button type="button" className="action-bar__btn" onClick={onOpenComments} aria-label={t('w_comments')}>
        <FiMessageCircle size={16} />
        {comments != null && <span className="action-bar__count">{fmtNum(comments)}</span>}
      </button>
      <div className="action-bar__spacer" />
      <button type="button" className="action-bar__btn" onClick={onShare} aria-label={t('w_share_aria')}>
        <FiShare2 size={16} />
        <span>{t('w_share')}</span>
      </button>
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

// Formatting lives in ../i18n (locale-aware). Re-exported so existing
// `import { fmtNum, fmtRelative } from '.../ui'` call sites keep working.
export { fmtNum, fmtRelative } from '../i18n';

/** Sport display names. Getters (not a frozen object) so they resolve in the
 *  active locale at read time; the app remounts on language change. */
export const SPORT_LABELS: Record<string, string> = {
  get tennis() {
    return t('sport_tennis');
  },
  get padel() {
    return t('sport_padel');
  },
  get pickleball() {
    return t('sport_pickleball');
  },
};

/** "Forward" chevron that points the reading direction of the active locale. */
function ChevronForward(props: { size?: number; className?: string }) {
  return currentLocale().dir === 'rtl' ? <FiChevronLeft {...props} /> : <FiChevronRight {...props} />;
}
