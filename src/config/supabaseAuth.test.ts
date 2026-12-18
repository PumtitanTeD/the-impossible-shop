import { describe, expect, it } from 'vitest';
import { productionProjectRef, resolveAuthConfiguration } from './supabaseAuth';

const valid = { url: `https://${productionProjectRef}.supabase.co`, publicKey: 'sb_publishable_examplepublickey', expectedRef: productionProjectRef };

describe('V3 Supabase Auth target', () => {
  it('accepts the owner-selected production reference with a public key', () => {
    expect(resolveAuthConfiguration(valid)).toMatchObject({ ok: true, projectRef: productionProjectRef });
  });

  it('fails closed for a different project, non-HTTPS URL, or secret key', () => {
    expect(resolveAuthConfiguration({ ...valid, url: 'https://another-project.supabase.co' }).ok).toBe(false);
    expect(resolveAuthConfiguration({ ...valid, url: `http://${productionProjectRef}.supabase.co` }).ok).toBe(false);
    expect(resolveAuthConfiguration({ ...valid, publicKey: 'sb_secret_example' }).ok).toBe(false);
  });

  it('does not connect before the URL and public key are configured', () => {
    expect(resolveAuthConfiguration({ expectedRef: productionProjectRef }).ok).toBe(false);
  });
});
