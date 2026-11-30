import { useState } from 'react';
import { Redirect, useLocation } from 'wouter';
import { submitDeletionFeedback, type DeletionAction, type DeletionReasonCode } from '../api/account';
import { ApiError } from '../api/client';
import { fmtDate, t } from '../i18n';
import { useAuthStore } from '../store/auth';
import { Button, Card, CardBody, CenterSpinner, Chip, ErrorBox, Field, Input, Textarea } from '../components/ui';
import { SettingsHeader } from './Settings';

const REASONS: DeletionReasonCode[] = ['not_useful', 'privacy_concern', 'found_alternative', 'other'];

type Step = 'warning' | 'reason' | 'action' | 'confirm' | 'done';

/** warning -> reason -> deactivate | delete -> (type your name) -> done. */
export default function DeleteAccount() {
  const [, navigate] = useLocation();
  const user = useAuthStore((s) => s.user);
  const deactivate = useAuthStore((s) => s.deactivateAccount);
  const requestDeletion = useAuthStore((s) => s.requestAccountDeletion);

  const [step, setStep] = useState<Step>('warning');
  const [reason, setReason] = useState<DeletionReasonCode | null>(null);
  const [reasonText, setReasonText] = useState('');
  const [action, setAction] = useState<DeletionAction | null>(null);
  const [confirmText, setConfirmText] = useState('');
  const [confirmingDeactivate, setConfirmingDeactivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Judged once, on arrival. Our own request flips the status mid-wizard, and
  // re-checking then would redirect away before the "scheduled" screen shows.
  const [arrivedPending] = useState(() => user?.accountStatus === 'pending_deletion');

  if (!user) return <CenterSpinner />;
  // Already scheduled: Settings owns the "cancel deletion" path.
  if (arrivedPending) return <Redirect to="/settings" />;

  async function commit(chosen: DeletionAction) {
    setBusy(true);
    setError(null);
    // Feedback is optional telemetry — it must never block leaving.
    if (reason) {
      await submitDeletionFeedback({ reasonCode: reason, reasonText: reasonText.trim() || undefined, action: chosen }).catch(
        () => {},
      );
    }
    try {
      if (chosen === 'deactivate') {
        await deactivate(); // signs out; Protected sends us to /login
      } else {
        await requestDeletion(confirmText);
        setStep('done');
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : t('w_action_failed'));
    } finally {
      setBusy(false);
    }
  }

  if (step === 'done') {
    return (
      <Card>
        <CardBody>
          <p className="title">{t('delete_account_done_title')}</p>
          {user.deletionScheduledAt && (
            <p>
              {t('delete_account_done_body', {
                date: fmtDate(user.deletionScheduledAt, { year: 'numeric', month: 'long', day: 'numeric' }),
              })}
            </p>
          )}
          <p className="muted">{t('delete_account_done_cancel_hint')}</p>
          <Button kind="primary" block onClick={() => navigate('/settings')}>
            {t('delete_account_done_back_btn')}
          </Button>
        </CardBody>
      </Card>
    );
  }

  return (
    <div className="stack">
      <SettingsHeader title={t('delete_account_title')} />
      {error && <ErrorBox message={error} />}
      <Card>
        <CardBody>
          {step === 'warning' && (
            <>
              <p>{t('delete_account_warning_body')}</p>
              <Button kind="primary" block onClick={() => setStep('reason')}>
                {t('w_continue')}
              </Button>
            </>
          )}

          {step === 'reason' && (
            <>
              <p style={{ fontWeight: 700 }}>{t('delete_account_reason_title')}</p>
              <div className="row row--wrap">
                {REASONS.map((r) => (
                  <Chip key={r} selected={reason === r} onClick={() => setReason(r)}>
                    {t(`delete_account_reason_${r}`)}
                  </Chip>
                ))}
              </div>
              {reason === 'other' && (
                <Textarea
                  dir="auto"
                  maxLength={1000}
                  value={reasonText}
                  onChange={(e) => setReasonText(e.target.value)}
                  placeholder={t('delete_account_reason_text_placeholder')}
                  aria-label={t('delete_account_reason_text_placeholder')}
                />
              )}
              <Button kind="primary" block disabled={!reason} onClick={() => setStep('action')}>
                {t('w_continue')}
              </Button>
            </>
          )}

          {step === 'action' && (
            <>
              <p style={{ fontWeight: 700 }}>{t('delete_account_action_title')}</p>
              {(['deactivate', 'full_delete'] as DeletionAction[]).map((a) => (
                <button
                  key={a}
                  type="button"
                  className={`choice${action === a ? ' choice--on' : ''}`}
                  aria-pressed={action === a}
                  onClick={() => {
                    setAction(a);
                    setConfirmingDeactivate(false);
                  }}
                >
                  <strong>{t(`delete_account_action_${a}_title`)}</strong>
                  <span className="muted">{t(`delete_account_action_${a}_body`)}</span>
                </button>
              ))}
              {confirmingDeactivate ? (
                <div className="stack" role="alertdialog" aria-label={t('delete_account_deactivate_confirm_title')}>
                  <p style={{ fontWeight: 700 }}>{t('delete_account_deactivate_confirm_title')}</p>
                  <p className="muted">{t('delete_account_deactivate_confirm_body')}</p>
                  <div className="row">
                    <Button kind="danger" disabled={busy} onClick={() => commit('deactivate')}>
                      {busy ? '...' : t('delete_account_action_deactivate_title')}
                    </Button>
                    <Button kind="ghost" disabled={busy} onClick={() => setConfirmingDeactivate(false)}>
                      {t('danger_cancel')}
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  kind="primary"
                  block
                  disabled={!action}
                  onClick={() => (action === 'deactivate' ? setConfirmingDeactivate(true) : setStep('confirm'))}
                >
                  {t('w_continue')}
                </Button>
              )}
            </>
          )}

          {step === 'confirm' && (
            <>
              <p style={{ fontWeight: 700 }}>{t('delete_account_confirm_title')}</p>
              <Field label={t('delete_account_confirm_instruction', { name: user.name })}>
                {/* Compared exactly, as the server does: no trim, no case folding. */}
                <Input dir="auto" autoComplete="off" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} />
              </Field>
              <Button kind="danger" block disabled={busy || confirmText !== user.name} onClick={() => commit('full_delete')}>
                {busy ? '...' : t('delete_account_confirm_action')}
              </Button>
              <Button kind="ghost" block disabled={busy} onClick={() => setStep('action')}>
                {t('w_back')}
              </Button>
            </>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
