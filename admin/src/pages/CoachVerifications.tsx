import { Fragment, useCallback, useEffect, useState } from 'react';
import {
  CoachVerificationEntry,
  CoachVerificationStatus,
  rejectCoach,
  searchCoachVerifications,
  verifyCoach,
} from '../api/adminCoach';

const STATUSES: CoachVerificationStatus[] = ['pending', 'unverified', 'verified', 'rejected'];

export function CoachVerifications() {
  const [status, setStatus] = useState<CoachVerificationStatus>('pending');
  const [items, setItems] = useState<CoachVerificationEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const runSearch = useCallback(() => {
    setLoading(true);
    setError(null);
    searchCoachVerifications(status)
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Search failed'))
      .finally(() => setLoading(false));
  }, [status]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  function updateRow(updated: CoachVerificationEntry) {
    setItems((prev) => prev.filter((c) => c.userId !== updated.userId));
  }

  async function onVerify(userId: string) {
    setBusyId(userId);
    try {
      const updated = await verifyCoach(userId, notes[userId] || undefined);
      updateRow(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verify failed');
    } finally {
      setBusyId(null);
    }
  }

  async function onReject(userId: string) {
    const note = notes[userId]?.trim();
    if (!note) {
      setError('A reason is required to reject a coach.');
      return;
    }
    setBusyId(userId);
    try {
      const updated = await rejectCoach(userId, note);
      updateRow(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reject failed');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="page">
      <h1>Coach Verifications</h1>

      <div className="filters">
        <select value={status} onChange={(e) => setStatus(e.target.value as CoachVerificationStatus)}>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading…</p>}

      <table className="activity-table">
        <thead>
          <tr>
            <th>Coach</th>
            <th>City</th>
            <th>Cert on file</th>
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((c) => (
            <Fragment key={c.userId}>
              <tr>
                <td>
                  <button
                    className="link"
                    onClick={() => setExpandedId(expandedId === c.userId ? null : c.userId)}
                  >
                    {c.user.name}
                  </button>
                </td>
                <td>{c.user.city}</td>
                <td>{c.certificationOnFile ? 'yes' : 'no'}</td>
                <td>{c.verificationStatus}</td>
                <td>
                  {(c.verificationStatus === 'pending' || c.verificationStatus === 'unverified') && (
                    <>
                      <button disabled={busyId === c.userId} onClick={() => onVerify(c.userId)}>
                        Verify
                      </button>
                      <button
                        className="danger"
                        disabled={busyId === c.userId}
                        onClick={() => onReject(c.userId)}
                      >
                        Reject
                      </button>
                    </>
                  )}
                </td>
              </tr>
              {expandedId === c.userId && (
                <tr>
                  <td colSpan={5}>
                    <div className="coach-detail">
                      <p>Sports: {c.sportsCoached.map((s) => `${s.sport} (L${s.level})`).join(', ') || '—'}</p>
                      <p>Experience: {c.experienceYears} years</p>
                      <p>Languages: {c.languages.join(', ') || '—'}</p>
                      <p>Venues: {c.venues.join(', ') || '—'}</p>
                      <p>Certification docs: {c.certifications.length ? c.certifications.join(', ') : '—'}</p>
                      {c.verificationNotes && <p>Previous notes: {c.verificationNotes}</p>}
                      <label>
                        Decision notes
                        <textarea
                          value={notes[c.userId] ?? ''}
                          onChange={(e) =>
                            setNotes((prev) => ({ ...prev, [c.userId]: e.target.value }))
                          }
                          placeholder="Required to reject, optional to verify"
                        />
                      </label>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          ))}
          {!loading && items.length === 0 && (
            <tr>
              <td colSpan={5}>No coaches in this status.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
