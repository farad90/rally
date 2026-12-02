import type { EntryPerson } from '../api/types';
import { Avatar } from './ui';

/**
 * The photos of one entry: one for a player, two overlapping for a pair. A
 * guest, or anyone without a photo, shows initials. Overlap uses a logical
 * margin so the pair mirrors with the page direction.
 */
export function PeopleAvatars({ people, size = 24, ring }: { people: EntryPerson[]; size?: number; ring?: 'win' }) {
  if (people.length === 0) return null;
  return (
    <span className="avatar-stack" aria-hidden="true">
      {people.slice(0, 2).map((p, i) => (
        <Avatar key={i} initials={p.initials} tone={p.tone} avatarUrl={p.avatarUrl} size={size} ring={ring} />
      ))}
    </span>
  );
}
