import { useCallback, useEffect, useState } from 'react';
import {
  AdminCommunity,
  BridgeStatus,
  getBridgeStatus,
  searchCommunities,
  updateCommunityTelegram,
} from '../api/adminCommunities';

export function Communities() {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<AdminCommunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const runSearch = useCallback(() => {
    setLoading(true);
    setError(null);
    searchCommunities(q || undefined)
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Search failed'))
      .finally(() => setLoading(false));
  }, [q]);

  useEffect(() => {
    runSearch();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selected = items.find((c) => c.id === selectedId) ?? null;

  function onUpdated(updated: AdminCommunity) {
    setItems((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
  }

  return (
    <div className="page">
      <h1>Communities</h1>

      <form
        className="filters"
        onSubmit={(e) => {
          e.preventDefault();
          runSearch();
        }}
      >
        <input
          placeholder="Search by name…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit">Search</button>
      </form>

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading…</p>}

      <div className="split">
        <table className="activity-table">
          <thead>
            <tr>
              <th>Name</th>
              <th>Members</th>
              <th>Telegram</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((c) => (
              <tr key={c.id} className={c.id === selectedId ? 'selected-row' : ''}>
                <td>{c.name}</td>
                <td>{c._count.memberships}</td>
                <td>
                  {c.telegramGroupId
                    ? c.telegramEnabled
                      ? 'Linked, enabled'
                      : 'Linked, paused'
                    : 'Not linked'}
                </td>
                <td>
                  <button className="link" onClick={() => setSelectedId(c.id)}>
                    Manage
                  </button>
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={4}>No communities found.</td>
              </tr>
            )}
          </tbody>
        </table>

        {selected && <TelegramPanel community={selected} onUpdated={onUpdated} />}
      </div>
    </div>
  );
}

function TelegramPanel({
  community,
  onUpdated,
}: {
  community: AdminCommunity;
  onUpdated: (c: AdminCommunity) => void;
}) {
  const [groupId, setGroupId] = useState(community.telegramGroupId ?? '');
  const [groupLanguage, setGroupLanguage] = useState(community.telegramGroupLanguage ?? '');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    setGroupId(community.telegramGroupId ?? '');
    setGroupLanguage(community.telegramGroupLanguage ?? '');
    setStatus(null);
  }, [community.id, community.telegramGroupId, community.telegramGroupLanguage]);

  async function onSave() {
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await updateCommunityTelegram(community.id, {
        telegramGroupId: groupId.trim() || null,
        telegramGroupLanguage: groupLanguage.trim() || null,
      });
      onUpdated(updated);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function onToggleEnabled() {
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await updateCommunityTelegram(community.id, {
        telegramEnabled: !community.telegramEnabled,
      });
      onUpdated(updated);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  }

  async function onCheckStatus() {
    setChecking(true);
    setStatus(null);
    try {
      setStatus(await getBridgeStatus(community.id));
    } catch (err) {
      setStatus({
        linked: false,
        enabled: community.telegramEnabled,
        groupId: null,
        groupLanguage: null,
        botConnected: false,
        error: err instanceof Error ? err.message : 'Check failed',
      });
    } finally {
      setChecking(false);
    }
  }

  return (
    <div className="panel">
      <h2>{community.name}</h2>

      <label>
        Telegram group id
        <input
          value={groupId}
          onChange={(e) => setGroupId(e.target.value)}
          placeholder="e.g. -1001234567890"
        />
      </label>
      <label>
        Group language
        <input
          value={groupLanguage}
          onChange={(e) => setGroupLanguage(e.target.value)}
          placeholder="e.g. en, fa, ar, tr, de"
        />
      </label>

      {saveError && <p className="error">{saveError}</p>}

      <div className="panel-actions">
        <button onClick={onSave} disabled={saving}>
          {saving ? 'Saving…' : 'Save link'}
        </button>
        <button onClick={onToggleEnabled} disabled={saving || !community.telegramGroupId}>
          {community.telegramEnabled ? 'Pause fan-out' : 'Resume fan-out'}
        </button>
        <button onClick={onCheckStatus} disabled={checking}>
          {checking ? 'Checking…' : 'Check bridge status'}
        </button>
      </div>

      {status && (
        <div className="status-box">
          <p>Linked: {status.linked ? 'yes' : 'no'}</p>
          <p>Fan-out enabled: {status.enabled ? 'yes' : 'no'}</p>
          <p>Bot can reach group: {status.botConnected ? 'yes' : 'no'}</p>
          {status.groupTitle && <p>Group title: {status.groupTitle}</p>}
          {status.error && <p className="error">{status.error}</p>}
        </div>
      )}
    </div>
  );
}
