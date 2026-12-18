import { beforeEach, expect, it, vi } from 'vitest';
import { saveDraft, submitDraft, deleteDraft, moderateSubmission, readAdminSubmissions, readOwnSubmissions, readPublicSubmissions, readPublicSubmission } from './communityRepository';

const mock = vi.hoisted(() => ({ rpc: vi.fn(), from: vi.fn(), select: vi.fn(), eq: vi.fn(), order: vi.fn(), maybeSingle: vi.fn() }));
vi.mock('./staticAuth', () => ({ staticAuthClient: () => ({ rpc: mock.rpc, from: mock.from }) }));

beforeEach(() => {
  vi.clearAllMocks();
  mock.rpc.mockResolvedValue({ data: [], error: null });
  mock.from.mockReturnValue({ select: mock.select });
  mock.select.mockReturnValue({ eq: mock.eq });
  mock.eq.mockReturnValue({ eq: mock.eq, order: mock.order, maybeSingle: mock.maybeSingle });
  mock.order.mockResolvedValue({ data: [], error: null });
  mock.maybeSingle.mockResolvedValue({ data: null, error: null });
});

it('reads public gallery and detail through approved-only, nonprivate columns', async () => {
  await readPublicSubmissions();
  await readPublicSubmission('58df4271-1a55-4d30-8405-aac77a123b12');
  expect(mock.from).toHaveBeenCalledWith('community_submissions');
  expect(mock.select.mock.calls[0][0]).not.toMatch(/owner_user_id|review_feedback|reviewer_user_id|public_author_name/);
  expect(mock.eq).toHaveBeenCalledWith('status', 'approved');
});

it('sends only editable draft fields and uses the same submission ID for save and submit', async () => {
  const id = '58df4271-1a55-4d30-8405-aac77a123b12';
  await saveDraft({ id, name: '  Moonlit Lantern  ', market: 'fantasy', description: '  Desc  ', concept: '  Story  ', publicAuthorName: null });
  await submitDraft(id);
  expect(mock.rpc).toHaveBeenNthCalledWith(1, 'community_save_draft', { p_id: id, p_name: 'Moonlit Lantern', p_market: 'fantasy', p_description: 'Desc', p_concept: 'Story', p_public_author_name: null });
  expect(mock.rpc).toHaveBeenNthCalledWith(2, 'community_submit_draft', { p_id: id });
  expect(JSON.stringify(mock.rpc.mock.calls[0][1])).not.toMatch(/owner_user_id|reviewer_user_id|status|reviewed_at/);
});

it('uses separate authenticated RPCs for own drafts, deletion and moderation', async () => {
  const id = '58df4271-1a55-4d30-8405-aac77a123b12';
  await readOwnSubmissions();
  await deleteDraft(id);
  await readAdminSubmissions('pending');
  await moderateSubmission(id, 'rejected', 'Story needs more detail.');
  expect(mock.rpc.mock.calls.map(call => call[0])).toEqual(['community_my_submissions', 'community_delete_draft', 'community_admin_submissions', 'community_moderate']);
  expect(mock.rpc).toHaveBeenCalledWith('community_moderate', { p_id: id, p_action: 'rejected', p_feedback: 'Story needs more detail.' });
});
