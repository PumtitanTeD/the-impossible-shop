import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { communityError, type OwnSubmission } from '../features/community/communityModel';
import { isCommunityAdmin, moderateSubmission, readAdminSubmissions } from '../services/communityRepository';
import { useStaticAuth } from '../store/useStaticAuth';
import { CommunityReportsPanel } from '../features/community/CommunityReportsPanel';

type ReviewFilter = 'pending' | 'approved' | 'rejected' | 'all';
export function CommunityModerationPage() {
  const user = useStaticAuth(state => state.user);
  if (!user) return null;
  return <ModeratorView key={user.id} userId={user.id}/>;
}

function ModeratorView({ userId }: { userId: string }) {
  const [allowed, setAllowed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [rows, setRows] = useState<OwnSubmission[]>([]);
  const [filter, setFilter] = useState<ReviewFilter>('pending');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  useEffect(() => {
    let active = true;
    setChecking(true);
    void isCommunityAdmin().then(value => {
      if (!active || useStaticAuth.getState().user?.id !== userId) return;
      setAllowed(value); setChecking(false);
    }).catch(reason => { if (active) { setError(communityError(reason)); setChecking(false); } });
    return () => { active = false; };
  }, [userId]);
  const refresh = () => { const ticket = ++requestRef.current; setLoading(true); setError(''); void readAdminSubmissions(filter === 'all' ? null : filter).then(items => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setRows(items); }).catch(reason => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }).finally(() => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setLoading(false); }); };
  useEffect(() => { if (allowed) refresh(); }, [allowed, filter, userId]);
  const selected = rows.find(item => item.id === selectedId);
  const review = async (action: 'approved' | 'rejected') => {
    if (!selected || selected.status !== 'pending' || selected.owner_user_id === userId || busyRef.current) return;
    if (action === 'rejected' && (feedback.trim().length < 10 || feedback.trim().length > 1000)) { setError('Provide a rejection reason of 10–1,000 characters.'); return; }
    if (!window.confirm(`${action === 'approved' ? 'Approve' : 'Reject'} “${selected.name}”? This decision changes its public visibility.`)) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      await moderateSubmission(selected.id, action, action === 'rejected' ? feedback.trim() : null);
      if (useStaticAuth.getState().user?.id !== userId) return;
      setFeedback(''); setSelectedId(null); refresh();
    } catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };

  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Authorized moderators only</span><h1>Community review</h1><p>Review submitted ideas before they appear in the public gallery.</p></div>
    <nav className="community-links" aria-label="Moderation navigation"><Link to="/community">Community gallery</Link><Link to="/my-submissions">My submissions</Link></nav>
    {checking ? <p role="status">Checking moderation access…</p> : !allowed ? <div className="community-panel"><h2>Access denied</h2><p>{error || 'Your account does not have moderation permission.'}</p></div> : <>
      <label className="community-filter" htmlFor="review-filter">Status<select id="review-filter" value={filter} onChange={event => { setSelectedId(null); setFilter(event.target.value as ReviewFilter); }}><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All reviewed and pending</option></select></label>
      {error && <div className="community-error" role="alert">{error} <button type="button" onClick={refresh}>Try again</button></div>}
      {loading ? <p role="status">Loading review queue…</p> : rows.length ? <div className="community-review-layout"><div className="community-review-list" aria-label="Submission queue">{rows.map(item => <button key={item.id} type="button" className={selectedId === item.id ? 'is-selected' : ''} onClick={() => { setSelectedId(item.id); setFeedback(''); setError(''); }}><span className={`community-status community-status--${item.status}`}>{item.status}</span><strong>{item.name}</strong><small>Submitted {item.submitted_at ? new Date(item.submitted_at).toLocaleDateString() : 'Not submitted'} · Creator {item.owner_user_id.slice(0, 8)}</small></button>)}</div>
        {selected && <article className="community-panel community-detail"><span className="overline">Community concept · {selected.market}</span><h2>{selected.name}</h2><p>{selected.description}</p><h3>Concept / Story</h3><p className="community-story">{selected.concept}</p><p className="community-note">Submitted {selected.submitted_at ? new Date(selected.submitted_at).toLocaleString() : 'Not submitted'} · Creator reference {selected.owner_user_id.slice(0, 8)}</p>{selected.status === 'rejected' && <p>Review feedback: {selected.review_feedback}</p>}{selected.status === 'pending' && selected.owner_user_id === userId && <p className="community-note">Moderators cannot review their own submissions.</p>}{selected.status === 'pending' && selected.owner_user_id !== userId && <><label htmlFor="review-feedback">Reason for rejection<textarea id="review-feedback" rows={4} maxLength={1000} value={feedback} onChange={event => setFeedback(event.target.value)} placeholder="Required only when rejecting"/></label><div className="community-actions"><button type="button" disabled={busy} onClick={() => void review('approved')}>Approve</button><button type="button" disabled={busy} onClick={() => void review('rejected')}>Reject with reason</button></div></>}</article>}</div> : <div className="community-panel"><h2>No submissions in this status</h2><p>New ideas will appear here when members submit them.</p></div>}
      <CommunityReportsPanel adminId={userId}/>
    </>}
  </div>;
}
