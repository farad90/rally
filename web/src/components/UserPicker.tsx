import { useEffect, useState } from 'react';
import { searchUsers } from '../api/users';
import type { UserSearchResult } from '../api/types';
import { Avatar, Button, Input, Spinner } from './ui';
import { t } from '../i18n';

/**
 * Debounced name/@username search-and-select, used wherever a specific
 * OTHER real user needs to be picked (currently: a doubles Friendly Match
 * partner — see PlayerProfile.tsx/Chat.tsx). Backed by the same
 * GET /users/search the profile/mention surfaces already use.
 */
export function UserPicker({
  selected,
  onSelect,
  onClear,
  placeholder,
}: {
  selected: UserSearchResult | null;
  onSelect: (user: UserSearchResult) => void;
  onClear: () => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<UserSearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      searchUsers(query.trim())
        .then((r) => {
          if (!cancelled) setResults(r);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  if (selected) {
    return (
      <div className="row row--between">
        <div className="row">
          <Avatar initials={selected.initials} tone={selected.tone} avatarUrl={selected.avatarUrl} size={32} />
          <span>{selected.name}</span>
        </div>
        <Button size="sm" kind="ghost" onClick={onClear}>
          {t('w_change')}
        </Button>
      </div>
    );
  }

  return (
    <div className="stack">
      <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={placeholder} />
      {loading && <Spinner />}
      {results.length > 0 && (
        <div className="stack">
          {results.map((u) => (
            <div
              key={u.id}
              className="row"
              style={{ cursor: 'pointer' }}
              onClick={() => {
                onSelect(u);
                setQuery('');
                setResults([]);
              }}
            >
              <Avatar initials={u.initials} tone={u.tone} avatarUrl={u.avatarUrl} size={28} />
              <span>{u.name}</span>
              {u.username && (
                <span className="muted" style={{ direction: 'ltr' }}>
                  @{u.username}
                </span>
              )}
            </div>
          ))}
        </div>
      )}
      {!loading && query.trim() && results.length === 0 && <span className="muted">{t('w_user_none_found')}</span>}
    </div>
  );
}
