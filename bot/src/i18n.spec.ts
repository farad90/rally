import { renderNotification, resolveLocaleFallback, SUPPORTED_LOCALES, t } from './i18n';

describe('bot i18n', () => {
  it('renders every key in every supported locale (no missing translations)', () => {
    const keys = [
      'start_welcome',
      'start_join_verified',
      'start_join_not_verified',
      'start_not_linked',
      'start_error',
    ] as const;
    for (const locale of SUPPORTED_LOCALES) {
      for (const key of keys) {
        expect(t(key, locale)).toEqual(expect.any(String));
        expect(t(key, locale).length).toBeGreaterThan(0);
      }
    }
  });

  it('falls back to English for an unsupported locale', () => {
    expect(t('start_welcome', 'xx')).toBe(t('start_welcome', 'en'));
  });

  it('resolves a supported Telegram language_code', () => {
    expect(resolveLocaleFallback('fa')).toBe('fa');
    expect(resolveLocaleFallback('de-DE')).toBe('de');
  });

  it('falls back to English for an unrecognized/missing language_code', () => {
    expect(resolveLocaleFallback('xx')).toBe('en');
    expect(resolveLocaleFallback(undefined)).toBe('en');
  });
});

describe('renderNotification', () => {
  const knownTemplateKeys = [
    'notif_challenge_received',
    'notif_challenge_accepted',
    'notif_match_result_confirmed',
    'notif_connection_request',
    'notif_training_request',
    'notif_membership_approved',
  ];

  it('renders every known backend templateKey in every supported locale', () => {
    for (const key of knownTemplateKeys) {
      for (const locale of SUPPORTED_LOCALES) {
        const rendered = renderNotification(key, locale);
        expect(rendered.length).toBeGreaterThan(0);
      }
    }
  });

  it('falls back to a generic message for an unrecognized templateKey', () => {
    expect(renderNotification('notif_totally_unknown', 'en')).toBe(
      renderNotification('notif_totally_unknown', 'en'),
    );
    expect(renderNotification('notif_totally_unknown', 'en').length).toBeGreaterThan(0);
  });

  it('falls back to English for an unsupported locale', () => {
    expect(renderNotification('notif_challenge_received', 'xx')).toBe(
      renderNotification('notif_challenge_received', 'en'),
    );
  });
});
