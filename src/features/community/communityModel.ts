import type { MarketId } from '../../types';

export const communityMarkets: MarketId[] = ['future', 'historical', 'fantasy', 'space'];
export type SubmissionStatus = 'draft' | 'pending' | 'approved' | 'rejected';
export type DraftInput = {
  id: string;
  name: string;
  market: MarketId;
  description: string;
  concept: string;
  publicAuthorName: string | null;
};
export type PublicSubmission = {
  id: string;
  name: string;
  market: MarketId;
  description: string;
  concept: string;
  status: 'approved';
  created_at: string;
  submitted_at: string;
  reviewed_at: string;
};
export type OwnSubmission = Omit<PublicSubmission, 'status' | 'submitted_at' | 'reviewed_at'> & {
  public_author_name: string | null;
  owner_user_id: string;
  status: SubmissionStatus;
  updated_at: string;
  submitted_at: string | null;
  reviewed_at: string | null;
  review_feedback: string | null;
};

export function validateDraft(input: DraftInput, forReview = false): string | null {
  const name = input.name.trim();
  const description = input.description.trim();
  const concept = input.concept.trim();
  if (!communityMarkets.includes(input.market)) return 'Choose a market.';
  if (name.length < (forReview ? 3 : 1) || name.length > 100) return forReview ? 'Product name must be 3–100 characters.' : 'Enter a product name up to 100 characters to save a draft.';
  if (description.length > 500 || (forReview && description.length < 20)) return forReview ? 'Short description must be 20–500 characters.' : 'Short description must be at most 500 characters.';
  if (concept.length > 5000 || (forReview && concept.length < 50)) return forReview ? 'Concept / Story must be 50–5,000 characters.' : 'Concept / Story must be at most 5,000 characters.';
  if (input.publicAuthorName !== null && (input.publicAuthorName.trim().length < 2 || input.publicAuthorName.trim().length > 80 || input.publicAuthorName.includes('@'))) {
    return 'Public creator name must be 2–80 characters and cannot be an email address.';
  }
  if (/[\u0000-\u001f\u007f]/.test(name + (input.publicAuthorName ?? '')) || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(description + concept)) return 'Remove unsupported control characters.';
  return null;
}

export function filterCommunity(items: PublicSubmission[], query: string, market: MarketId | 'all') {
  const term = query.trim().toLocaleLowerCase();
  return items.filter(item => item.status === 'approved' && (market === 'all' || item.market === market) && (!term || item.name.toLocaleLowerCase().includes(term)));
}

export function communityError(error: unknown): string {
  const code = typeof error === 'object' && error !== null && 'code' in error ? error.code : undefined;
  if (code === 'PGRST202' || code === 'PGRST205' || code === '42P01' || code === '42883') return 'Community is not configured yet. Please try again after setup.';
  if (code === '42501' || code === 'PGRST301') return 'You do not have permission for this action. Please sign in with the correct account.';
  if (code === '22023' || code === '23514') return 'Check the form fields and try again.';
  if (code === '23505') return 'An open report already exists for this item.';
  if (code === 'P0001') return 'Please wait 30 seconds before posting another comment.';
  return 'Community request failed. Please try again.';
}
