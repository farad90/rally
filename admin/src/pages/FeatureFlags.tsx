import { useCallback, useEffect, useState } from 'react';
import {
  AdminFeatureFlag,
  createFeatureFlag,
  deleteFeatureFlag,
  listFeatureFlags,
  updateFeatureFlag,
} from '../api/adminFeatureFlags';

export function FeatureFlags() {
  const [items, setItems] = useState<AdminFeatureFlag[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    setError(null);
    listFeatureFlags()
      .then(setItems)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load flags'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const selected = items.find((f) => f.key === selectedKey) ?? null;

  function onUpdated(updated: AdminFeatureFlag) {
    setItems((prev) => prev.map((f) => (f.key === updated.key ? updated : f)));
  }

  function onCreated(created: AdminFeatureFlag) {
    setItems((prev) => [...prev, created].sort((a, b) => a.key.localeCompare(b.key)));
    setShowCreate(false);
    setSelectedKey(created.key);
  }

  function onDeleted(key: string) {
    setItems((prev) => prev.filter((f) => f.key !== key));
    if (selectedKey === key) setSelectedKey(null);
  }

  return (
    <div className="page">
      <h1>Feature Flags</h1>

      <div className="filters">
        <button onClick={() => setShowCreate((v) => !v)}>
          {showCreate ? 'Cancel' : 'New flag'}
        </button>
      </div>

      {showCreate && <CreateFlagForm onCreated={onCreated} />}

      {error && <p className="error">{error}</p>}
      {loading && <p>Loading…</p>}

      <div className="split">
        <table className="activity-table">
          <thead>
            <tr>
              <th>Key</th>
              <th>Name</th>
              <th>State</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {items.map((f) => (
              <tr key={f.key} className={f.key === selectedKey ? 'selected-row' : ''}>
                <td>{f.key}</td>
                <td>{f.name}</td>
                <td>{describeState(f)}</td>
                <td>
                  <button className="link" onClick={() => setSelectedKey(f.key)}>
                    Manage
                  </button>
                </td>
              </tr>
            ))}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={4}>No feature flags yet.</td>
              </tr>
            )}
          </tbody>
        </table>

        {selected && <FlagPanel flag={selected} onUpdated={onUpdated} onDeleted={onDeleted} />}
      </div>
    </div>
  );
}

function describeState(f: AdminFeatureFlag): string {
  if (!f.enabled) return 'Off';
  if (f.rolloutPercentage == null) return 'On — everyone';
  return `On — ${f.rolloutPercentage}% rollout`;
}

function CreateFlagForm({ onCreated }: { onCreated: (f: AdminFeatureFlag) => void }) {
  const [key, setKey] = useState('');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const created = await createFeatureFlag({ key: key.trim(), name: name.trim(), description: description.trim() });
      onCreated(created);
      setKey('');
      setName('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create flag');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="panel" onSubmit={onSubmit}>
      <label>
        Key (lowercase snake_case)
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="new_onboarding_flow" required />
      </label>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} required />
      </label>
      <label>
        Description
        <input value={description} onChange={(e) => setDescription(e.target.value)} required />
      </label>
      {error && <p className="error">{error}</p>}
      <div className="panel-actions">
        <button type="submit" disabled={saving}>
          {saving ? 'Creating…' : 'Create flag'}
        </button>
      </div>
    </form>
  );
}

function FlagPanel({
  flag,
  onUpdated,
  onDeleted,
}: {
  flag: AdminFeatureFlag;
  onUpdated: (f: AdminFeatureFlag) => void;
  onDeleted: (key: string) => void;
}) {
  const [rollout, setRollout] = useState(flag.rolloutPercentage != null);
  const [percentage, setPercentage] = useState(flag.rolloutPercentage ?? 50);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setRollout(flag.rolloutPercentage != null);
    setPercentage(flag.rolloutPercentage ?? 50);
  }, [flag.key, flag.rolloutPercentage]);

  async function onToggleEnabled() {
    setSaving(true);
    setError(null);
    try {
      onUpdated(await updateFeatureFlag(flag.key, { enabled: !flag.enabled }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function onSaveRollout() {
    setSaving(true);
    setError(null);
    try {
      onUpdated(
        await updateFeatureFlag(flag.key, {
          rolloutPercentage: rollout ? percentage : null,
        }),
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  }

  async function onDelete() {
    if (!window.confirm(`Delete feature flag "${flag.key}"? This cannot be undone.`)) return;
    setSaving(true);
    setError(null);
    try {
      await deleteFeatureFlag(flag.key);
      onDeleted(flag.key);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
      setSaving(false);
    }
  }

  return (
    <div className="panel">
      <h2>{flag.name}</h2>
      <p>{flag.description}</p>
      <p>
        <code>{flag.key}</code>
      </p>

      {error && <p className="error">{error}</p>}

      <div className="panel-actions">
        <button onClick={onToggleEnabled} disabled={saving}>
          {flag.enabled ? 'Turn off' : 'Turn on'}
        </button>
        <button onClick={onDelete} disabled={saving} className="danger">
          Delete
        </button>
      </div>

      <label>
        <input type="checkbox" checked={rollout} onChange={(e) => setRollout(e.target.checked)} />
        {' '}Partial rollout (percentage of users, instead of everyone)
      </label>
      {rollout && (
        <label>
          Percentage
          <input
            type="number"
            min={0}
            max={100}
            value={percentage}
            onChange={(e) => setPercentage(Math.max(0, Math.min(100, Number(e.target.value))))}
          />
        </label>
      )}
      <div className="panel-actions">
        <button onClick={onSaveRollout} disabled={saving}>
          {saving ? 'Saving…' : 'Save rollout'}
        </button>
      </div>
    </div>
  );
}
