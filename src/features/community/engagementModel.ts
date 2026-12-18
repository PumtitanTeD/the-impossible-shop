export type CreatorProfile = {
  user_id: string;
  creator_name: string;
  bio: string;
  approved_count: number;
  follower_count: number;
};
export type OwnCreatorProfile = Pick<CreatorProfile, 'user_id' | 'creator_name' | 'bio'> & { is_public: boolean };
export type SubmissionExtras = {
  submission_id: string;
  creator_id: string | null;
  creator_name: string;
  like_count: number;
  comment_count: number;
  liked_by_me: boolean;
};
export type PublicComment = { id: string; body: string; author_name: string; created_at: string; mine: boolean };
export type ReportReason = 'spam' | 'harassment' | 'inappropriate' | 'other';
export type ContentReport = {
  id: string;
  target_type: 'submission' | 'comment';
  target_id: string;
  reason: ReportReason;
  description: string;
  status: 'open' | 'resolved' | 'dismissed';
  created_at: string;
  resolution_reason: string | null;
  target_title: string | null;
  target_body: string | null;
  comment_hidden: boolean;
};

export const reportReasons: { value: ReportReason; label: string }[] = [
  { value: 'spam', label: 'Spam' },
  { value: 'harassment', label: 'Harassment' },
  { value: 'inappropriate', label: 'Inappropriate content' },
  { value: 'other', label: 'Other' },
];

export function validateCreatorProfile(name: string, bio: string): string | null {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 80 || trimmed.includes('@') || /[\u0000-\u001f\u007f]/.test(trimmed))
    return 'Creator name must be 2–80 characters and cannot contain an email address.';
  if (bio.length > 500 || /[\u0000-\u001f\u007f]/.test(bio)) return 'Bio must be at most 500 characters without control characters.';
  return null;
}

export function validateComment(body: string): string | null {
  if (body.trim().length < 1 || body.trim().length > 500 || /[\u0000-\u001f\u007f]/.test(body))
    return 'Comment must be 1–500 characters of plain text.';
  return null;
}

export function validateReport(reason: ReportReason, description: string): string | null {
  if (!reportReasons.some(item => item.value === reason)) return 'Choose a report reason.';
  if (description.length > 500 || /[\u0000-\u001f\u007f]/.test(description)) return 'Description must be at most 500 characters.';
  return null;
}
