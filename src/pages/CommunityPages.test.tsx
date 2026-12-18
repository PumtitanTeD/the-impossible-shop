import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { CommunitySubmitPage } from './CommunitySubmissionPages';
import { CommunityGalleryPage } from './CommunityGalleryPage';

vi.mock('../store/useStaticAuth', () => ({ useStaticAuth: (select: (state: { ready: boolean; user: null }) => unknown) => select({ ready: true, user: null }) }));

it('shows a guest the submission explanation and login return route without a write form', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/submit']}><Routes><Route path="/submit" element={<CommunitySubmitPage/>}/></Routes></MemoryRouter>);
  expect(html).toContain('Sign in before saving a draft');
  expect(html).toContain('href="/login"');
  expect(html).not.toContain('<form');
});

it('renders a direct public gallery route with search and market controls', () => {
  const html = renderToStaticMarkup(<MemoryRouter initialEntries={['/community?q=moon&market=fantasy']}><Routes><Route path="/community" element={<CommunityGalleryPage/>}/></Routes></MemoryRouter>);
  expect(html).toContain('Community gallery');
  expect(html).toContain('value="moon"');
  expect(html).toContain('value="fantasy" selected=""');
  expect(html).toContain('Submit an idea');
});
