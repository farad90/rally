/**
 * @mentions. A comment stores each mention as the literal token `@[userId]`,
 * never a baked-in name, so a renamed user shows their current name. The
 * composer shows a normal "@Name"; these helpers convert between the two.
 */
const MENTION_TOKEN_RE = /@\[([a-zA-Z0-9_-]+)\]/g;

export interface PendingMention {
  userId: string;
  name: string;
}

/** Composer text -> canonical tokens. Longest names first, and only on a
 *  whole-word boundary, so "@Ali" never eats the start of "@Alireza". A
 *  mention the user deleted from the text is naturally dropped. */
export function tokenizeComposerText(text: string, pending: PendingMention[]): string {
  let result = text;
  for (const m of [...pending].sort((a, b) => b.name.length - a.name.length)) {
    const escaped = m.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(`@${escaped}(?![\\p{L}\\p{N}_])`, 'gu'), () => `@[${m.userId}]`);
  }
  return result;
}

/** The ids actually present in tokenized content — this (not the composer's
 *  tracked list) is what gets notified. */
export function mentionedIds(content: string): string[] {
  return [...new Set([...content.matchAll(MENTION_TOKEN_RE)].map((m) => m[1]))];
}

type Named = { userId: string; name: string };

/** Canonical content -> plain composer text (for editing). A mention whose
 *  user can't be resolved keeps its token so saving doesn't destroy it. */
export function detokenizeToPlainText(content: string, mentions: Named[]): string {
  return content.replace(MENTION_TOKEN_RE, (full, userId: string) => {
    const m = mentions.find((x) => x.userId === userId);
    return m ? `@${m.name}` : full;
  });
}

export type ContentSegment = { type: 'text'; value: string } | { type: 'mention'; value: string; userId: string };

/** Canonical content -> renderable segments. */
export function parseContentSegments(content: string, mentions: Named[]): ContentSegment[] {
  const segments: ContentSegment[] = [];
  let lastIndex = 0;
  for (const match of content.matchAll(MENTION_TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > lastIndex) segments.push({ type: 'text', value: content.slice(lastIndex, index) });
    const userId = match[1];
    const m = mentions.find((x) => x.userId === userId);
    segments.push({ type: 'mention', value: m ? `@${m.name}` : '@user', userId });
    lastIndex = index + match[0].length;
  }
  if (lastIndex < content.length) segments.push({ type: 'text', value: content.slice(lastIndex) });
  return segments;
}
