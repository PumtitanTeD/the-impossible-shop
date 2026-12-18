import { describe, expect, it } from 'vitest';
import { communityError, filterCommunity, validateDraft, type DraftInput, type PublicSubmission } from './communityModel';

const draft: DraftInput = { id: '58df4271-1a55-4d30-8405-aac77a123b12', name: 'Moonlit Lantern', market: 'fantasy', description: 'A lantern that remembers a forgotten path.', concept: 'This lantern stores the light of a vanished city and guides wanderers through its lost streets.', publicAuthorName: null };
const approved: PublicSubmission = { id: draft.id, name: draft.name, market: draft.market, description: draft.description, concept: draft.concept, status: 'approved', created_at: '2026-01-01', submitted_at: '2026-01-02', reviewed_at: '2026-01-03' };

describe('community submission validation', () => {
  it('allows an incomplete text draft but requires complete fields before review', () => {
    expect(validateDraft({ ...draft, description: '', concept: '' })).toBeNull();
    expect(validateDraft({ ...draft, description: '', concept: '' }, true)).toMatch(/description/i);
    expect(validateDraft({ ...draft, concept: 'Too short' }, true)).toMatch(/Concept/i);
    expect(validateDraft(draft, true)).toBeNull();
  });

  it('rejects invalid market, lengths and an email as a public creator name', () => {
    expect(validateDraft({ ...draft, market: 'other' as DraftInput['market'] })).toMatch(/market/i);
    expect(validateDraft({ ...draft, name: '' })).toMatch(/name/i);
    expect(validateDraft({ ...draft, name: 'a'.repeat(101) })).toMatch(/name/i);
    expect(validateDraft({ ...draft, description: 'a'.repeat(501) })).toMatch(/description/i);
    expect(validateDraft({ ...draft, concept: 'a'.repeat(5001) })).toMatch(/Concept/i);
    expect(validateDraft({ ...draft, publicAuthorName: 'person@example.com' })).toMatch(/email/i);
    expect(validateDraft({ ...draft, concept: 'A story\nwith paragraphs.' })).toBeNull();
  });
});

describe('public gallery filtering', () => {
  it('shows approved ideas only and combines trimmed name search with market filter', () => {
    const rows = [approved, { ...approved, id: '2', name: 'Tomorrow Engine', market: 'future' as const }, { ...approved, id: '3', name: 'Hidden Moon', status: 'pending' as const }];
    expect(filterCommunity(rows as PublicSubmission[], '  MOON  ', 'fantasy').map(item => item.id)).toEqual([draft.id]);
    expect(filterCommunity(rows as PublicSubmission[], '', 'future').map(item => item.id)).toEqual(['2']);
    expect(filterCommunity(rows as PublicSubmission[], 'no match', 'all')).toEqual([]);
  });
});

it('shows a safe setup message when the new table is not installed', () => {
  expect(communityError({ code: 'PGRST205', message: 'raw database details' })).toMatch(/not configured/i);
  expect(communityError({ message: 'raw database details' })).not.toContain('raw database details');
});
