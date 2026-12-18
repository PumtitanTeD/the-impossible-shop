type AuthEnvironment = { url?: string; publicKey?: string; expectedRef?: string };

// Public Project Reference supplied by the owner for ovl111-production.
export const productionProjectRef = 'yourprojectref000000';

export type AuthConfiguration =
  | { ok: true; url: string; publicKey: string; projectRef: string }
  | { ok: false; message: string };

export function resolveAuthConfiguration({ url, publicKey, expectedRef }: AuthEnvironment): AuthConfiguration {
  if (!url || !publicKey || !expectedRef) {
    return { ok: false, message: 'Account access needs the Supabase Project URL and public key for ovl111-production.' };
  }

  try {
    const parsed = new URL(url);
    const match = /^([a-z0-9-]+)\.supabase\.co$/.exec(parsed.hostname);
    if (parsed.protocol !== 'https:' || !match || parsed.pathname !== '/' || parsed.search || parsed.hash || parsed.username || parsed.password || parsed.port || match[1] !== expectedRef) {
      return { ok: false, message: 'Supabase Project URL does not match the expected Project Reference.' };
    }
    if (!isPublicKey(publicKey)) {
      return { ok: false, message: 'Use only a Supabase publishable key or legacy anon key in the V3 frontend.' };
    }
    return { ok: true, url: parsed.origin, publicKey, projectRef: expectedRef };
  } catch {
    return { ok: false, message: 'Supabase Project URL is invalid.' };
  }
}

function isPublicKey(value: string): boolean {
  if (/^sb_publishable_[A-Za-z0-9_-]+$/.test(value)) return true;
  const parts = value.split('.');
  if (parts.length !== 3) return false;
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown };
    return payload.role === 'anon';
  } catch {
    return false;
  }
}

export const authConfiguration = resolveAuthConfiguration({
  url: import.meta.env.VITE_SUPABASE_URL,
  publicKey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  expectedRef: productionProjectRef,
});
