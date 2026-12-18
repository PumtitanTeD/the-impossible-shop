import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, it, vi } from 'vitest';

vi.mock('../config/supabaseAuth', () => ({ authConfiguration: { ok: true } }));
const auth = vi.hoisted(() => ({
  user: null as null | { id: string; email: string; email_confirmed_at?: string; user_metadata: Record<string, string> },
  ready: true,
  busy: false,
  saveDisplayName: vi.fn(), signOut: vi.fn(), changePassword: vi.fn(), requestReauthentication: vi.fn(),
}));
vi.mock('../store/useStaticAuth', () => ({ useStaticAuth: (selector: (state: typeof auth) => unknown) => selector(auth) }));

import { StaticProfilePage } from './StaticProfilePage';
import { StaticAccountSettingsPage } from './StaticAccountSettingsPage';
import { StaticAccountLayout } from '../features/account/StaticAccountLayout';
import { StaticRequireAuth } from '../features/account/StaticRequireAuth';

beforeEach(() => { auth.user = null; auth.ready = true; auth.busy = false; });
const render = (page: React.ReactNode) => renderToStaticMarkup(<MemoryRouter>{page}</MemoryRouter>);

it('shows a loading state before session restoration and a guest profile without account data', () => {
  auth.ready = false;
  expect(render(<StaticProfilePage/>)).toContain('Checking your session');
  auth.ready = true;
  const html = render(<StaticProfilePage/>);
  expect(html).toContain('Sign in to view your profile');
  expect(html).toContain('href="/login"');
  expect(html).toContain('href="/register"');
  expect(html).not.toContain('collector@example.com');
});

it('shows only the current member profile, verification, wishlist, and settings links', () => {
  auth.user = { id: 'account-a', email: 'collector@example.com', email_confirmed_at: '2026-01-01', user_metadata: { display_name: 'Moon Walker' } };
  const html = render(<StaticProfilePage/>);
  expect(html).toContain('Moon Walker');
  expect(html).toContain('collector@example.com');
  expect(html).toContain('Verified');
  expect(html).toContain('href="/wishlist"');
  expect(html).toContain('href="/account/settings"');
  expect(html).toContain('Edit profile');
});

it('shows account information and a current-password form for the signed-in member', () => {
  auth.user = { id: 'account-a', email: 'collector@example.com', user_metadata: { display_name: 'Moon Walker' } };
  const html = render(<StaticAccountSettingsPage/>);
  expect(html).toContain('Moon Walker');
  expect(html).toContain('Not verified');
  expect(html).toContain('Current password');
  expect(html).toContain('Confirm new password');
});

it('does not render protected settings for a guest', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/account/settings']}><Routes><Route element={<StaticAccountLayout/>}><Route element={<StaticRequireAuth/>}><Route path="/account/settings" element={<StaticAccountSettingsPage/>}/></Route></Route></Routes></MemoryRouter>);
  expect(html).not.toContain('Account settings');
  expect(html).not.toContain('Current password');
});

it('keeps the approved forgot-password and reset-password routes separate from settings', () => {
  auth.user = { id: 'account-a', email: 'collector@example.com', user_metadata: {} };
  const html = render(<StaticAccountSettingsPage/>);
  expect(html).not.toContain('Send reset link');
  expect(html).not.toContain('Request a new reset link');
});
