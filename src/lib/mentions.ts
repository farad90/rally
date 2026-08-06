/**
 * Instagram-style comments rebuild — @mentions. Rally has no username
 * field anywhere in the app (confirmed repeatedly this session), so a
 * mention is picked by real display name via a small picker
 * (`MentionPicker`, src/components/comments-modal.tsx) but stored as a
 * real userId reference, never as baked-in text — the whole point being
 * that a comment renders the mentioned user's CURRENT name even if
 * they've since renamed themselves.
 *
 * Canonical storage form (what actually gets sent to/read from the
 * backend, in `Comment.content`): the literal token `@[userId]`. The
 * composer shows the user a normal "@Ali " while they type — these three
 * functions are the bridge between that WYSIWYG text and the canonical
 * token form:
 *   - `tokenizeComposerText` — WYSIWYG draft -> canonical, right before
 *     submit (create or edit).
 *   - `detokenizeToPlainText` — canonical -> WYSIWYG, when populating the
 *     edit composer for an existing comment.
 *   - `parseContentSegments` — canonical -> renderable segments, for
 *     read-only display (each mention segment is tappable, navigates to
 *     that user's profile).
 *
 * Deliberately NOT a rich-text/atomic-range editor — a plain string
 * token is enough for a single comment's worth of text; building real
 * inline "chips" inside a React Native TextInput is a materially bigger
 * investment this feature doesn't need.
 *
 * Reusable/future-ready: nothing here is tied to "no username" — the
 * MentionPicker's own search call is the only thing that would need to
 * change (search by handle instead of/alongside name) if Rally ever adds
 * a real username/handle field; this module's token format and all three
 * functions stay exactly as they are.
 */
const MENTION_TOKEN_RE = /@\[([a-zA-Z0-9_-]+)\]/g;

export interface MentionRef {
  userId: string;
  name: string;
  initials: string;
  tone: string;
  avatarUrl: string | null;
}

export interface PendingMention {
  userId: string;
  name: string;
}

/** WYSIWYG composer text -> canonical `@[userId]` tokens. Only mentions
 *  actually still present as "@Name" substrings get tokenized — if the
 *  user deletes/edits the visible "@Ali " text themselves, that mention
 *  is naturally dropped rather than resurrected from tracked state. */
export function tokenizeComposerText(text: string, pending: PendingMention[]): string {
  let result = text;
  for (const m of pending) {
    const needle = `@${m.name}`;
    const idx = result.indexOf(needle);
    if (idx !== -1) {
      result = result.slice(0, idx) + `@[${m.userId}]` + result.slice(idx + needle.length);
    }
  }
  return result;
}

/** Canonical content -> plain WYSIWYG text, using each mention's CURRENT
 *  resolved name — used to populate the edit composer. */
export function detokenizeToPlainText(content: string, mentions: MentionRef[]): string {
  return content.replace(MENTION_TOKEN_RE, (full, userId: string) => {
    const m = mentions.find((x) => x.userId === userId);
    return m ? `@${m.name}` : '@user';
  });
}

export type ContentSegment =
  | { type: 'text'; value: string }
  | { type: 'mention'; value: string; userId: string };

/** Canonical content -> renderable segments for read-only display, each
 *  mention resolved to its CURRENT name (never a stale baked-in one). */
export function parseContentSegments(content: string, mentions: MentionRef[]): ContentSegment[] {
  const segments: ContentSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  MENTION_TOKEN_RE.lastIndex = 0;
  while ((match = MENTION_TOKEN_RE.exec(content))) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: content.slice(lastIndex, match.index) });
    }
    const userId = match[1];
    const m = mentions.find((x) => x.userId === userId);
    segments.push({ type: 'mention', value: m ? `@${m.name}` : '@user', userId });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < content.length) {
    segments.push({ type: 'text', value: content.slice(lastIndex) });
  }
  return segments.length > 0 ? segments : [{ type: 'text', value: content }];
}
