
function integerEnv(name: string, fallback: number, min: number, max: number): number {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < min || value > max) throw new Error(`${name} must be an integer from ${min} to ${max}`);
  return value;
}

export type AuthConfig = {
  initialWalletDc: number;
  sessionHours: number;
  origin: string;
  devMailEnabled: boolean;
  production: boolean;
  mail?: { endpoint: string; apiKey: string; from: string };
};

export function authConfig(): AuthConfig {
  const port = integerEnv('PORT', 4311, 1, 65535);
  const production = process.env.NODE_ENV === 'production';
  const origin = process.env.APP_ORIGIN ?? (production ? '' : `http://127.0.0.1:${port}`);
  let parsed: URL;
  try { parsed = new URL(origin); } catch { throw new Error('APP_ORIGIN must be a single valid origin'); }
  if (parsed.origin !== origin || parsed.username || parsed.password || (production && parsed.protocol !== 'https:') || !['http:', 'https:'].includes(parsed.protocol)) throw new Error('APP_ORIGIN must be a single HTTPS origin in production');
  if (production && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1' || parsed.hostname === '[::1]')) throw new Error('APP_ORIGIN must be a public HTTPS origin in production');
  let mail: AuthConfig['mail'];
  if (production) {
    const endpoint = process.env.EMAIL_API_URL ?? '';
    const apiKey = process.env.EMAIL_API_KEY ?? '';
    const from = process.env.EMAIL_FROM ?? '';
    let mailUrl: URL;
    try { mailUrl = new URL(endpoint); } catch { throw new Error('Production email delivery is not configured'); }
    if (mailUrl.protocol !== 'https:' || mailUrl.username || mailUrl.password || !apiKey || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(from)) throw new Error('Production email delivery is not configured');
    mail = { endpoint, apiKey, from };
  }
  const initialWalletDc = integerEnv('INITIAL_WALLET_DC', 10000, 0, 1000000);
  if (production && initialWalletDc !== 10000) throw new Error('Production initial Dream Coin amount must remain 10000');
  if (production && process.env.OVL_INITIAL_DC_OWNER_CONFIRMATION !== '10000') throw new Error('Production initial Dream Coin amount requires owner confirmation');
  return {
    initialWalletDc,
    sessionHours: integerEnv('SESSION_HOURS', 168, 1, 720),
    origin,
    devMailEnabled: !production,
    production,
    mail,
  };
}
