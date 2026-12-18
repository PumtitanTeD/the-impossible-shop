import { useEffect, useRef, useState } from 'react';
import { communityError } from './communityModel';
import type { ContentReport } from './engagementModel';
import { readReports, resolveReport } from '../../services/communityEngagementRepository';
import { useStaticAuth } from '../../store/useStaticAuth';

export function CommunityReportsPanel({ adminId }: { adminId: string }) {
  const [filter, setFilter] = useState<ContentReport['status']>('open');
  const [rows, setRows] = useState<ContentReport[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [hideComment, setHideComment] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busyRef = useRef(false);
  const refresh = async () => {
    setLoading(true); setError('');
    try { const data = await readReports(filter); if (useStaticAuth.getState().user?.id === adminId) setRows(data); }
    catch (reason) { if (useStaticAuth.getState().user?.id === adminId) setError(communityError(reason)); }
    finally { if (useStaticAuth.getState().user?.id === adminId) setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [filter, adminId]);
  const selected = rows.find(item => item.id === selectedId);
  const decide = async (action: 'resolved' | 'dismissed') => {
    if (!selected || busyRef.current) return;
    if (note.trim().length < 10 || note.trim().length > 500) { setError('Enter a moderation reason of 10–500 characters.'); return; }
    if (!window.confirm(`${action === 'resolved' ? 'Resolve' : 'Dismiss'} this report?`)) return;
    busyRef.current = true; setBusy(true); setError(''); setNotice('');
    try {
      await resolveReport(selected.id, action, note, action === 'resolved' && hideComment);
      if (useStaticAuth.getState().user?.id === adminId) { setSelectedId(null); setNote(''); setHideComment(false); setNotice('Report updated.'); await refresh(); }
    } catch (reason) { if (useStaticAuth.getState().user?.id === adminId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <section className="community-reports" aria-label="Content reports"><h2>Content reports</h2><p>Reports remain private to authorized moderators. Resolving a report can hide a comment; it does not remove an approved idea.</p><label htmlFor="report-filter">Report status<select id="report-filter" value={filter} onChange={event => { setFilter(event.target.value as ContentReport['status']); setSelectedId(null); }}><option value="open">Open</option><option value="resolved">Resolved</option><option value="dismissed">Dismissed</option></select></label>
    {notice && <p className="community-success" role="status">{notice}</p>}{error && <div className="community-error" role="alert">{error} <button type="button" onClick={() => void refresh()}>Try again</button></div>}
    {loading ? <p role="status">Loading reports…</p> : rows.length ? <div className="community-review-layout"><div className="community-review-list">{rows.map(item => <button type="button" key={item.id} className={selectedId === item.id ? 'is-selected' : ''} onClick={() => { setSelectedId(item.id); setNote(''); setHideComment(false); setError(''); }}><strong>{item.reason} · {item.target_type}</strong><small>{item.target_title || 'Unavailable target'} · {new Date(item.created_at).toLocaleDateString()}</small></button>)}</div>{selected && <article className="community-panel"><h3>{selected.target_title || 'Unavailable target'}</h3><p>{selected.target_body || 'Content no longer available.'}</p><p>Reason: {selected.reason}</p>{selected.description && <p>Reporter details: {selected.description}</p>}{selected.status !== 'open' ? <p>Decision: {selected.resolution_reason}</p> : <><label htmlFor="report-note">Moderation reason<textarea id="report-note" rows={3} maxLength={500} value={note} onChange={event => setNote(event.target.value)}/></label>{selected.target_type === 'comment' && <label className="community-check"><input type="checkbox" checked={hideComment} onChange={event => setHideComment(event.target.checked)}/> Hide this comment when resolving</label>}<div className="community-actions"><button type="button" disabled={busy} onClick={() => void decide('resolved')}>Resolve report</button><button type="button" disabled={busy} onClick={() => void decide('dismissed')}>Dismiss report</button></div></>}</article>}</div> : <div className="community-panel"><h3>No {filter} reports</h3><p>Reports in this status will appear here.</p></div>}
  </section>;
}
