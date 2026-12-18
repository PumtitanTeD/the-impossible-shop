import { staticAuthClient } from './staticAuth';
import type { DraftInput, OwnSubmission, PublicSubmission, SubmissionStatus } from '../features/community/communityModel';

const publicColumns = 'id,name,market,description,concept,status,created_at,submitted_at,reviewed_at';
function client() {
  const supabase = staticAuthClient();
  if (!supabase) throw new Error('COMMUNITY_UNAVAILABLE');
  return supabase;
}

export async function readPublicSubmissions(): Promise<PublicSubmission[]> {
  const { data, error } = await client().from('community_submissions').select(publicColumns).eq('status', 'approved').order('reviewed_at', { ascending: false });
  if (error) throw error;
  return (data ?? []) as PublicSubmission[];
}

export async function readPublicSubmission(id: string): Promise<PublicSubmission | null> {
  const { data, error } = await client().from('community_submissions').select(publicColumns).eq('id', id).eq('status', 'approved').maybeSingle();
  if (error) throw error;
  return data as PublicSubmission | null;
}

export async function readOwnSubmissions(): Promise<OwnSubmission[]> {
  const { data, error } = await client().rpc('community_my_submissions');
  if (error) throw error;
  return (data ?? []) as OwnSubmission[];
}

export async function saveDraft(input: DraftInput): Promise<OwnSubmission> {
  const { data, error } = await client().rpc('community_save_draft', {
    p_id: input.id, p_name: input.name.trim(), p_market: input.market,
    p_description: input.description.trim(), p_concept: input.concept.trim(),
    p_public_author_name: input.publicAuthorName?.trim() || null,
  });
  if (error) throw error;
  return data as OwnSubmission;
}

export async function deleteDraft(id: string): Promise<void> {
  const { error } = await client().rpc('community_delete_draft', { p_id: id });
  if (error) throw error;
}

export async function submitDraft(id: string): Promise<OwnSubmission> {
  const { data, error } = await client().rpc('community_submit_draft', { p_id: id });
  if (error) throw error;
  return data as OwnSubmission;
}

export async function isCommunityAdmin(): Promise<boolean> {
  const { data, error } = await client().rpc('community_is_admin');
  if (error) throw error;
  return data === true;
}

export async function readAdminSubmissions(status: Exclude<SubmissionStatus, 'draft'> | null): Promise<OwnSubmission[]> {
  const { data, error } = await client().rpc('community_admin_submissions', { p_status: status });
  if (error) throw error;
  return (data ?? []) as OwnSubmission[];
}

export async function moderateSubmission(id: string, action: 'approved' | 'rejected', feedback: string | null): Promise<OwnSubmission> {
  const { data, error } = await client().rpc('community_moderate', { p_id: id, p_action: action, p_feedback: feedback });
  if (error) throw error;
  return data as OwnSubmission;
}
