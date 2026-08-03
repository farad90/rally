import { renderPushNotification } from './push-notification-templates';

describe('renderPushNotification', () => {
  it('renders a known templateKey in the requested locale', () => {
    const { title, body } = renderPushNotification(
      'notif_challenge_received',
      'fa',
    );
    expect(title).toBe('رالی');
    expect(body).toContain('چالش');
  });

  it('falls back to English for an unsupported locale', () => {
    const { title, body } = renderPushNotification(
      'notif_challenge_received',
      'xx',
    );
    expect(title).toBe('Rally');
    expect(body).toBe(
      'You have a new ladder challenge — open Rally to respond.',
    );
  });

  it('falls back to a generic message for an unrecognized templateKey, never leaking the raw key', () => {
    const { body } = renderPushNotification('notif_totally_unknown_key', 'en');
    expect(body).not.toContain('notif_totally_unknown_key');
    expect(body).toBe(
      'You have a new update on Rally — open the app to see it.',
    );
  });
});
