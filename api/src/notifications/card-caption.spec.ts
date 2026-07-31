import { ActivityCardData } from '../activity/activity.service';
import { composeCaption } from './card-caption';

const matchResult: ActivityCardData = {
  id: 'EVT-ABC1',
  type: 'matchResult',
  createdAt: '2026-01-15T18:30:00.000Z',
  competitionName: 'Metro Singles Ladder',
  communityName: 'Riverside Club',
  sportId: 'tennis',
  winner: { name: 'Lena Kovač', initials: 'LK', tone: 'a2', avatarUrl: null },
  loser: { name: 'Marco Ruiz', initials: 'MR', tone: 'a3', avatarUrl: null },
  sets: [
    { a: 6, b: 4 },
    { a: 6, b: 3 },
  ],
};

const challengeIssued: ActivityCardData = {
  id: 'EVT-XYZ2',
  type: 'challengeIssued',
  createdAt: '2026-01-15T18:30:00.000Z',
  competitionName: 'Metro Singles Ladder',
  communityName: null,
  sportId: 'padel',
  challenger: {
    name: 'Aisha Rahman',
    initials: 'AR',
    tone: 'a5',
    avatarUrl: null,
    rank: 9,
  },
  challenged: {
    name: 'Sam Ortiz',
    initials: 'SO',
    tone: 'a1',
    avatarUrl: null,
    rank: 7,
  },
  respondBy: '2026-01-16T18:30:00.000Z',
};

describe('composeCaption', () => {
  it('builds the fixed §5 structure for a matchResult in English', () => {
    const caption = composeCaption(matchResult, 'en');
    const lines = caption.split('\n');
    expect(lines[0]).toBe('🏆 Lena Kovač defeated Marco Ruiz');
    expect(lines[1]).toBe('Metro Singles Ladder');
    expect(lines[2]).toBe('Final score: 6-4, 6-3');
    expect(lines[4]).toBe('EVT-ABC1');
    expect(lines[5]).toContain('#EVTABC1');
    expect(lines[5]).toContain('#Rally');
    expect(lines[5]).toContain('#Tennis');
  });

  it('never localizes UGC (player/competition names) even in fa', () => {
    const caption = composeCaption(matchResult, 'fa');
    expect(caption).toContain('Lena Kovač');
    expect(caption).toContain('Marco Ruiz');
    expect(caption).toContain('Metro Singles Ladder');
    // template words + digits DO localize
    expect(caption).toContain('برابر');
  });

  it('falls back to English for an unrecognized groupLanguage', () => {
    const caption = composeCaption(matchResult, 'xx-not-a-locale');
    expect(caption).toContain('defeated');
  });

  it('renders challengeIssued with a respond-by date, no accept/decline chrome', () => {
    const caption = composeCaption(challengeIssued, 'en');
    expect(caption).toContain('Aisha Rahman challenged Sam Ortiz');
    expect(caption).toMatch(/Respond by/);
    expect(caption).toContain('#Padel');
  });

  it('throws for an activity type with no caption template', () => {
    expect(() =>
      composeCaption(
        {
          ...matchResult,
          type: 'membershipJoined',
          winner: undefined,
          loser: undefined,
        },
        'en',
      ),
    ).toThrow();
  });
});
