import { canonicalIdentifier, normalizePhone } from './phone';

describe('normalizePhone', () => {
  it.each([
    '09121234567',
    '9121234567',
    '989121234567',
    '+989121234567',
    '00989121234567',
    '+98 0912 123 4567',
    '0912-123-45-67',
    '۰۹۱۲۱۲۳۴۵۶۷',
    '٠٩١٢١٢٣٤٥٦٧',
  ])('reads %s as the same Iranian mobile', (input) => {
    expect(normalizePhone(input)).toBe('+989121234567');
  });

  it('keeps international numbers', () => {
    expect(normalizePhone('+49 (151) 2345-6789')).toBe('+4915123456789');
  });

  it.each(['', 'abc', '12345', '0151 23456789', '+0123456789'])(
    'rejects %p',
    (input) => {
      expect(normalizePhone(input)).toBeNull();
    },
  );
});

describe('canonicalIdentifier', () => {
  it('only rewrites mobile identifiers', () => {
    expect(canonicalIdentifier('mobile', '09121234567')).toBe('+989121234567');
    expect(canonicalIdentifier('email', '09121234567@x.dev')).toBe(
      '09121234567@x.dev',
    );
  });

  it('leaves an unrecognised mobile value untouched', () => {
    expect(canonicalIdentifier('mobile', 'not-a-number')).toBe('not-a-number');
  });
});
