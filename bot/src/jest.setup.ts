// Dummy env for unit tests — config.ts validates required vars at import
// time, so tests need something set even though these specific values are
// never actually used (network calls are mocked at the api-client level).
process.env.TELEGRAM_BOT_TOKEN ??= 'test-bot-token';
process.env.RALLY_API_URL ??= 'http://localhost:3000';
process.env.RALLY_SERVICE_TOKEN ??= 'test-service-token';
