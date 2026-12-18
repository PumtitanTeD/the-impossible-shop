import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { CreatorDirectoryPage, CreatorProfilePage } from './CreatorHubPages';

vi.mock('../store/useStaticAuth', () => ({ useStaticAuth: (select: (state: { user: null }) => unknown) => select({ user: null }) }));

it('opens the public creator directory directly with working navigation to community ideas', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/creators']}><Routes><Route path="/creators" element={<CreatorDirectoryPage/>}/></Routes></MemoryRouter>);
  expect(html).toContain('Discover creators');
  expect(html).toContain('href="/community"');
  expect(html).toContain('Loading creators');
  expect(html).not.toContain('email');
});

it('opens a shareable creator path without exposing an account email', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/creators/11111111-1111-4111-8111-111111111111']}><Routes><Route path="/creators/:creatorId" element={<CreatorProfilePage/>}/></Routes></MemoryRouter>);
  expect(html).toContain('href="/creators"');
  expect(html).toContain('Loading creator');
  expect(html).not.toContain('email');
});
