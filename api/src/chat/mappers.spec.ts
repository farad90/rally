import { toWireConversationType, fromWireConversationType } from './mappers';

describe('conversation type wire mapping', () => {
  it('converts the hyphenated marketplace-thread wire value to/from the DB enum', () => {
    expect(fromWireConversationType('marketplace-thread')).toBe(
      'marketplace_thread',
    );
    expect(toWireConversationType('marketplace_thread')).toBe(
      'marketplace-thread',
    );
  });

  it('round-trips every other type unchanged (no underscores/hyphens involved)', () => {
    for (const type of ['dm', 'group', 'competition', 'club', 'event']) {
      expect(toWireConversationType(fromWireConversationType(type))).toBe(type);
    }
  });
});
