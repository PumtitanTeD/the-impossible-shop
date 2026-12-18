import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { communityError } from './communityModel';
import { reportReasons, validateComment, validateReport, type PublicComment, type ReportReason, type SubmissionExtras } from './engagementModel';
import { addComment, deleteComment, readComments, readSubmissionExtras, reportContent, setSubmissionLike } from '../../services/communityEngagementRepository';
import { useStaticAuth } from '../../store/useStaticAuth';

export function CommunityLikeButton({ submissionId, extras, onChange }: { submissionId: string; extras?: SubmissionExtras; onChange: () => void }) {
  const userId = useStaticAuth(state => state.user?.id);
  const location = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  if (!extras) return <small>Likes unavailable until Community Engagement is set up.</small>;
  const toggle = async () => {
    if (busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try { await setSubmissionLike(submissionId, !extras.liked_by_me); if (useStaticAuth.getState().user?.id === userId) onChange(); }
    catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <div className="community-like"><span>{extras.like_count} likes · {extras.comment_count} comments</span>{userId ? <button type="button" disabled={busy} aria-pressed={extras.liked_by_me} onClick={() => void toggle()}>{busy ? 'Please wait…' : extras.liked_by_me ? 'Unlike' : 'Like'}</button> : <Link to="/login" state={{ from: location.pathname }}>Sign in to like</Link>}{error && <span className="community-error" role="alert">{error}</span>}</div>;
}

function ReportForm({ type, id, onClose }: { type: 'submission' | 'comment'; id: string; onClose: () => void }) {
  const [reason, setReason] = useState<ReportReason>('spam');
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const busyRef = useRef(false);
  const userId = useStaticAuth(state => state.user?.id);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busyRef.current || done || !userId) return;
    const problem = validateReport(reason, description);
    if (problem) { setError(problem); return; }
    busyRef.current = true; setBusy(true); setError('');
    try { await reportContent(type, id, reason, description); if (useStaticAuth.getState().user?.id === userId) setDone(true); }
    catch (cause) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(cause)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  if (!userId) return <p><Link to="/login">Sign in</Link> to report content.</p>;
  return <form className="community-report-form" onSubmit={event => void submit(event)}><h4>Report {type}</h4>{done ? <p className="community-success" role="status">Report submitted to moderators.</p> : <><label htmlFor={`report-reason-${id}`}>Reason<select id={`report-reason-${id}`} value={reason} onChange={event => setReason(event.target.value as ReportReason)}>{reportReasons.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label htmlFor={`report-description-${id}`}>Details (optional)<textarea id={`report-description-${id}`} rows={3} maxLength={500} value={description} onChange={event => setDescription(event.target.value)}/></label>{error && <p className="community-error" role="alert">{error}</p>}<button type="submit" disabled={busy}>{busy ? 'Sending…' : 'Send report'}</button></>}<button type="button" onClick={onClose}>Close</button></form>;
}

export function CommunityEngagement({ submissionId }: { submissionId: string }) {
  const userId = useStaticAuth(state => state.user?.id);
  const [extras, setExtras] = useState<SubmissionExtras>();
  const [comments, setComments] = useState<PublicComment[]>([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reportId, setReportId] = useState<string | null>(null);
  const busyRef = useRef(false);
  const location = useLocation();
  const refresh = async () => {
    setLoading(true); setError('');
    try {
      const [all, rows] = await Promise.all([readSubmissionExtras(), readComments(submissionId)]);
      if (useStaticAuth.getState().user?.id !== userId) return;
      setExtras(all.find(item => item.submission_id === submissionId)); setComments(rows);
    } catch (cause) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(cause)); }
    finally { if (useStaticAuth.getState().user?.id === userId) setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [submissionId, userId]);
  const comment = async (event: FormEvent) => {
    event.preventDefault(); if (busyRef.current || !userId) return;
    const problem = validateComment(body);
    if (problem) { setActionError(problem); return; }
    busyRef.current = true; setBusy(true); setActionError('');
    try { await addComment(submissionId, body); if (useStaticAuth.getState().user?.id === userId) { setBody(''); await refresh(); } }
    catch (cause) { if (useStaticAuth.getState().user?.id === userId) setActionError(communityError(cause)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const remove = async (id: string) => {
    if (busyRef.current || !window.confirm('Delete your comment?')) return;
    busyRef.current = true; setBusy(true); setActionError('');
    try { await deleteComment(id); if (useStaticAuth.getState().user?.id === userId) await refresh(); }
    catch (cause) { if (useStaticAuth.getState().user?.id === userId) setActionError(communityError(cause)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <section className="community-engagement" aria-label="Community engagement"><h2>Community conversation</h2>
    {loading ? <p role="status">Loading likes and comments…</p> : error ? <div className="community-error" role="alert">{error} <button type="button" onClick={() => void refresh()}>Try again</button></div> : <>
      <CommunityLikeButton submissionId={submissionId} extras={extras} onChange={() => void refresh()}/>
      <div className="community-actions">{userId ? <button type="button" onClick={() => setReportId(reportId === submissionId ? null : submissionId)}>Report this idea</button> : <Link to="/login" state={{ from: location.pathname }}>Sign in to report</Link>}</div>
      {reportId === submissionId && <ReportForm key={submissionId} type="submission" id={submissionId} onClose={() => setReportId(null)}/>}
      <h3>Comments</h3>{comments.length ? <ul className="community-comments">{comments.map(item => <li key={item.id}><div><strong>{item.author_name}</strong><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleDateString()}</time></div><p>{item.body}</p><div className="community-actions">{item.mine && <button type="button" disabled={busy} onClick={() => void remove(item.id)}>Delete my comment</button>}{userId && <button type="button" onClick={() => setReportId(reportId === item.id ? null : item.id)}>Report comment</button>}</div>{reportId === item.id && <ReportForm key={item.id} type="comment" id={item.id} onClose={() => setReportId(null)}/>}</li>)}</ul> : <p>No comments yet.</p>}
      {userId ? <form className="community-form community-comment-form" onSubmit={event => void comment(event)}><label htmlFor="new-comment">Add a comment<textarea id="new-comment" maxLength={500} rows={3} value={body} onChange={event => setBody(event.target.value)}/><small>{body.length}/500 · Plain text only</small></label>{actionError && <p className="community-error" role="alert">{actionError}</p>}<button type="submit" disabled={busy}>{busy ? 'Posting…' : 'Post comment'}</button></form> : <p><Link to="/login" state={{ from: location.pathname }}>Sign in</Link> to comment.</p>}
    </>}
  </section>;
}
