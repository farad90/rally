import { tokenizeComposerText, detokenizeToPlainText, parseContentSegments } from '../mentions';

const mentions = [
  { userId: 'u1', name: 'Ali', initials: 'AL', tone: 'a1', avatarUrl: null },
  { userId: 'u2', name: 'Sara', initials: 'SA', tone: 'a2', avatarUrl: null },
];

describe('tokenizeComposerText', () => {
  it('replaces a WYSIWYG "@Name" with the canonical token', () => {
    expect(tokenizeComposerText('Great game @Ali see you soon', [{ userId: 'u1', name: 'Ali' }])).toBe(
      'Great game @[u1] see you soon',
    );
  });

  it('leaves the text untouched if the tracked mention text was edited away', () => {
    expect(tokenizeComposerText('Great game with him', [{ userId: 'u1', name: 'Ali' }])).toBe(
      'Great game with him',
    );
  });

  it('tokenizes multiple mentions', () => {
    expect(
      tokenizeComposerText('@Ali and @Sara played great', [
        { userId: 'u1', name: 'Ali' },
        { userId: 'u2', name: 'Sara' },
      ]),
    ).toBe('@[u1] and @[u2] played great');
  });
});

describe('detokenizeToPlainText', () => {
  it('replaces tokens with the CURRENT resolved name, not a stale one', () => {
    const renamed = [{ userId: 'u1', name: 'Alex (renamed)', initials: 'AL', tone: 'a1', avatarUrl: null }];
    expect(detokenizeToPlainText('hey @[u1] nice shot', renamed)).toBe('hey @Alex (renamed) nice shot');
  });

  it('falls back to a generic label for an unresolvable mention', () => {
    expect(detokenizeToPlainText('hey @[missing]', [])).toBe('hey @user');
  });
});

describe('parseContentSegments', () => {
  it('splits plain text with no mentions into a single text segment', () => {
    expect(parseContentSegments('just text', [])).toEqual([{ type: 'text', value: 'just text' }]);
  });

  it('splits text around a mention into text/mention/text segments', () => {
    expect(parseContentSegments('hi @[u1] there', mentions)).toEqual([
      { type: 'text', value: 'hi ' },
      { type: 'mention', value: '@Ali', userId: 'u1' },
      { type: 'text', value: ' there' },
    ]);
  });

  it('handles a mention at the very start and end with no surrounding text', () => {
    expect(parseContentSegments('@[u1]@[u2]', mentions)).toEqual([
      { type: 'mention', value: '@Ali', userId: 'u1' },
      { type: 'mention', value: '@Sara', userId: 'u2' },
    ]);
  });
});
