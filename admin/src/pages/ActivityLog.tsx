import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  AdminActivity,
  deleteActivity,
  restoreActivity,
  searchActivities,
} from '../api/admin';

const ACTIVITY_TYPES = [
  'matchResult',
  'challengeIssued',
  'challengeAccepted',
  'rankingChanged',
  'tournamentRegistration',
  'eventReminder',
  'announcement',
  'poll',
  'playerPromotion',
  'achievement',
  'membershipJoined',
  'charterPublished',
  'fixtureScheduled',
  'eventPosted',
  'worldNews',
];

export function ActivityLog() {
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [includeDeleted, setIncludeDeleted] = useState(false);
  const [items, setItems] = useState<AdminActivity[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runSearch = useCallback(() => {
    setLoading(true);
    setError(null);
    searchActivities({ q: q || undefined, type: type || undefined, includeDeleted })
      .then((page) => setItems(page.items))
      .catch((err) => setError(err instanceof Error ? err.message : 'Search failed'))
      .finally(() => setLoading(false));
  }, [q, type, includeDeleted]);

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onDelete(id: string) {
    if (!confirm(`Delete activity ${id}? This hides it from every real user's feed.`)) return;
    const updated = await deleteActivity(id);
    setItems((prev) => prev.map((a) => (a.id === id ? updated : a)));
  }

  async function onRestore(id: string) {
    const updated = await restoreActivity(id);
    setItems((prev) => prev.map((a) => (a.id === id ? updated : a)));
  }

  return (
    <div className="page">
      <h1>Activity Log</h1>

      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
      >
        <input
          placeholder="Search by EVT id…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All types</option>
          {ACTIVITY_TYPES.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
        <label className="checkbox">
          <input
            type="checkbox"
            checked={includeDeleted}
            onChange={(e) => setIncludeDeleted(e.target.checked)}
          />
          Include deleted
        </label>
        <button type="submit">Search</button>
      </form>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading…</p>}

      <table className="activity-table">
        <thead>
          <tr>
            <th>ID</th>
            <th>Type</th>
            <th>Community</th>
            <th>Created</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((a) => (
            <Fragment key={a.id}>
              <tr className={a.deletedAt ? 'deleted-row' : ''}>
                <td>
                  <button
                    className="link"
                    onClick={() => setExpandedId(expandedId === a.id ? null : a.id)}
                  >
                    {a.id}
                  </button>
                </td>
                <td>{a.type}</td>
                <td>{a.community?.name ?? '—'}</td>
                <td>{new Date(a.createdAt).toLocaleString()}</td>
                <td>{a.deletedAt ? 'Deleted' : 'Active'}</td>
                <td>
                  {a.deletedAt ? (
                    <button onClick={() => onRestore(a.id)}>Restore</button>
                  ) : (
                    <button className="danger" onClick={() => onDelete(a.id)}>
                      Delete
                    </button>
                  )}
                </td>
              </tr>
              {expandedId === a.id && (
                <tr>
                  <td colSpan={6}>
                    <pre className="payload">{JSON.stringify(a.payload, null, 2)}</pre>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {!loading && items.length === 0 && (
            <tr>
              <td colSpan={6}>No activities found.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
