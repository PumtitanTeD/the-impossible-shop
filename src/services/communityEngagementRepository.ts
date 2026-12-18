import { staticAuthClient } from './staticAuth';
import type { ContentReport, CreatorProfile, OwnCreatorProfile, PublicComment, ReportReason, SubmissionExtras } from '../features/community/engagementModel';

function client() {
  const supabase = staticAuthClient();
  if (!supabase) throw new Error('COMMUNITY_UNAVAILABLE');
  return supabase;
}

async function rpc<T>(name: string, params?: Record<string, unknown>): Promise<T> {
  const { data, error } = await client().rpc(name, params);
  if (error) throw error;
  return data as T;
}

export const readPublicCreators = () => rpc<CreatorProfile[]>('v3_public_creators');
export const readPublicCreatorSubmissions = (creatorId: string) => rpc<{ id: string; name: string; market: string; description: string; concept: string }[]>('v3_public_creator_submissions', { p_creator: creatorId });
export const readOwnCreatorProfile = async () => (await rpc<OwnCreatorProfile[]>('v3_my_creator_profile'))[0] ?? null;
export const saveCreatorProfile = async (name: string, bio: string, isPublic: boolean) => (await rpc<OwnCreatorProfile[]>('v3_save_creator_profile', { p_name: name.trim(), p_bio: bio.trim(), p_public: isPublic }))[0];
export const readFollowing = () => rpc<CreatorProfile[]>('v3_my_following');
export const setFollow = (creatorId: string, follow: boolean) => rpc<null>('v3_set_follow', { p_creator: creatorId, p_follow: follow });
export const readSubmissionExtras = () => rpc<SubmissionExtras[]>('v3_public_submission_extras');
export const setSubmissionLike = (submissionId: string, like: boolean) => rpc<null>('v3_set_submission_like', { p_submission: submissionId, p_like: like });
export const readComments = (submissionId: string) => rpc<PublicComment[]>('v3_public_comments', { p_submission: submissionId });
export const addComment = (submissionId: string, body: string) => rpc<string>('v3_add_comment', { p_submission: submissionId, p_body: body.trim() });
export const deleteComment = (commentId: string) => rpc<null>('v3_delete_comment', { p_comment: commentId });
export const reportContent = (type: 'submission' | 'comment', id: string, reason: ReportReason, description: string) => rpc<string>('v3_report_content', { p_type: type, p_target: id, p_reason: reason, p_description: description.trim() });
export const readReports = (status: ContentReport['status'] | null) => rpc<ContentReport[]>('v3_admin_reports', { p_status: status });
export const resolveReport = (id: string, action: 'resolved' | 'dismissed', note: string, hideComment: boolean) => rpc<null>('v3_resolve_report', { p_report: id, p_action: action, p_note: note.trim(), p_hide_comment: hideComment });
