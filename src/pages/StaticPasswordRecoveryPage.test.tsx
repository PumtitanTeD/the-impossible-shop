import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../config/supabaseAuth', () => ({
  authConfiguration: { ok: true, url: 'https://example.supabase.co', publicKey: 'sb_publishable_example', projectRef: 'example' },
}));

const auth = vi.hoisted(() => ({
  user: null as null | { id: string; email: string },
  recoveryUserId: null as string | null,
  ready: true,
  busy: false,
  signUp: vi.fn(), signIn: vi.fn(), signOut: vi.fn(),
  requestPasswordReset: vi.fn(), resetPassword: vi.fn(),
}));
vi.mock('../store/useStaticAuth', () => ({ useStaticAuth: (selector: (state: typeof auth) => unknown) => selector(auth) }));

import { StaticAuthPage } from './StaticAuthPage';
import { StaticPasswordRecoveryPage } from './StaticPasswordRecoveryPage';

beforeEach(() => { auth.user = null; auth.recoveryUserId = null; auth.ready = true; auth.busy = false; });

function render(page: React.ReactNode) {
  return renderToStaticMarkup(<MemoryRouter>{page}</MemoryRouter>);
}

it('links to password recovery from the existing sign-in page', () => {
  const markup = render(<StaticAuthPage mode="login"/>);
  expect(markup).toContain('href="/forgot-password"');
  expect(markup).toContain('Forgot password?');
});

it('shows an email request and an expired-link state without a recovery session', () => {
  expect(render(<StaticPasswordRecoveryPage mode="request"/>)).toContain('Send reset link');
  const reset = render(<StaticPasswordRecoveryPage mode="reset"/>);
  expect(reset).toContain('invalid or expired');
  expect(reset).not.toContain('Update password');
});

it('shows the new password form only for the recovered account', () => {
  auth.user = { id: 'account-1', email: 'collector@example.com' };
  auth.recoveryUserId = 'account-1';
  const markup = render(<StaticPasswordRecoveryPage mode="reset"/>);
  expect(markup).toContain('Update password');
  expect(markup).toContain('autoComplete="new-password"');
  expect(markup).toContain('collector@example.com');
});
