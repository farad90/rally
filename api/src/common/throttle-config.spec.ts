describe('throttle-config (A2) — test-mode awareness', () => {
  it('uses a very high limit under NODE_ENV=test, so the e2e suite is never accidentally throttled', () => {
    expect(process.env.NODE_ENV).toBe('test');
    // Re-require fresh so this test documents the real, current behavior
    // rather than depending on module-load order elsewhere in the suite.
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { GLOBAL_THROTTLE, AUTH_THROTTLE } = require('./throttle-config');
      expect(GLOBAL_THROTTLE.limit).toBeGreaterThan(1000);
      expect(AUTH_THROTTLE.default.limit).toBeGreaterThan(1000);
    });
  });
});
