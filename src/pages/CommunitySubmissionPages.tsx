import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { communityError, communityMarkets, validateDraft, type DraftInput, type OwnSubmission } from '../features/community/communityModel';
import { deleteDraft, readOwnSubmissions, saveDraft, submitDraft } from '../services/communityRepository';
import { useStaticAuth } from '../store/useStaticAuth';

const marketNames = { future: 'Future Market', historical: 'Historical Market', fantasy: 'Fantasy Market', space: 'Space Market' };
const validId = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);

export function CommunitySubmitPage() {
  const user = useStaticAuth(state => state.user);
  const ready = useStaticAuth(state => state.ready);
  const [params] = useSearchParams();
  const editId = params.get('edit');
  if (!ready) return <div className="container inner-page" role="status">Checking your session…</div>;
  if (!user) return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Community creations</span><h1>Submit an idea</h1><p>Share an imagined artifact for review. Submissions are separate from the official collection and appear in Community only after approval.</p></div><div className="community-panel"><p>Sign in before saving a draft or submitting your idea.</p><Link className="button button-primary" to="/login" state={{ from: `/submit${editId ? `?edit=${encodeURIComponent(editId)}` : ''}` }}>Sign in to continue</Link></div></div>;
  return <MemberSubmissionEditor key={`${user.id}:${editId ?? 'new'}`} userId={user.id} editId={editId}/>;
}

function MemberSubmissionEditor({ userId, editId }: { userId: string; editId: string | null }) {
  const [draftId] = useState(() => editId && validId(editId) ? editId : crypto.randomUUID());
  const [form, setForm] = useState({ name: '', market: 'fantasy' as DraftInput['market'], description: '', concept: '', publicAuthorName: '' });
  const [shareName, setShareName] = useState(false);
  const [loading, setLoading] = useState(Boolean(editId));
  const [found, setFound] = useState(!editId);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  const [savedFromNavigation, setSavedFromNavigation] = useState(Boolean((location.state as { saved?: boolean } | null)?.saved));

  useEffect(() => {
    if (!editId) return;
    if (!validId(editId)) { setLoading(false); setFound(false); return; }
    let active = true;
    void readOwnSubmissions().then(rows => {
      if (!active || useStaticAuth.getState().user?.id !== userId) return;
      const row = rows.find(item => item.id === editId && item.status === 'draft');
      setFound(Boolean(row));
      if (row) {
        setForm({ name: row.name, market: row.market, description: row.description, concept: row.concept, publicAuthorName: row.public_author_name ?? '' });
        setShareName(Boolean(row.public_author_name));
      }
    }).catch(reason => { if (active) setError(communityError(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [editId, userId]);

  const input = (): DraftInput => ({ id: draftId, ...form, publicAuthorName: shareName ? form.publicAuthorName.trim() : null });
  const run = async (sendForReview: boolean) => {
    if (busyRef.current || useStaticAuth.getState().user?.id !== userId) return;
    setError(''); setNotice(''); setSavedFromNavigation(false);
    const draft = input();
    const problem = validateDraft(draft, sendForReview);
    if (problem) { setError(problem); return; }
    if (sendForReview && !window.confirm('Submit this idea for review? You will not be able to edit it while it is pending.')) return;
    busyRef.current = true; setBusy(true);
    try {
      await saveDraft(draft);
      if (useStaticAuth.getState().user?.id !== userId) return;
      if (sendForReview) {
        await submitDraft(draftId);
        if (useStaticAuth.getState().user?.id === userId) navigate('/my-submissions?submitted=1', { replace: true });
      } else if (!editId) {
        navigate(`/submit?edit=${draftId}`, { replace: true, state: { saved: true } });
      } else setNotice('Draft saved. Only you can see it until you submit it for review.');
    } catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  const update = (key: keyof typeof form, value: string) => { setSavedFromNavigation(false); setNotice(''); setForm(current => ({ ...current, [key]: value })); };
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void run(true); };

  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Community creations</span><h1>{editId ? 'Edit your draft' : 'Submit an idea'}</h1><p>Create an imagined artifact. Your idea remains private until a moderator approves it; it never becomes an official catalog product automatically.</p></div>
    <nav className="community-links" aria-label="Submission navigation"><Link to="/my-submissions">My submissions</Link><Link to="/community">Community gallery</Link></nav>
    {loading ? <p role="status">Loading your draft…</p> : !found ? <div className="community-panel"><p role={error ? 'alert' : 'status'}>{error || 'Draft not found or no longer editable.'}</p><Link to="/my-submissions">Back to my submissions</Link></div> : <form className="community-form community-panel" onSubmit={submit}>
      <label htmlFor="submission-name"><span>Product name <span aria-hidden="true">*</span></span><input id="submission-name" required maxLength={100} value={form.name} onChange={event => update('name', event.target.value)}/><small>{form.name.length}/100</small></label>
      <label htmlFor="submission-market"><span>Market <span aria-hidden="true">*</span></span><select id="submission-market" value={form.market} onChange={event => update('market', event.target.value)}>{communityMarkets.map(id => <option key={id} value={id}>{marketNames[id]}</option>)}</select></label>
      <label htmlFor="submission-description"><span>Short description <span aria-hidden="true">*</span></span><textarea id="submission-description" rows={3} maxLength={500} value={form.description} onChange={event => update('description', event.target.value)}/><small>{form.description.length}/500 · At least 20 characters to submit</small></label>
      <label htmlFor="submission-concept"><span>Concept / Story <span aria-hidden="true">*</span></span><textarea id="submission-concept" rows={8} maxLength={5000} value={form.concept} onChange={event => update('concept', event.target.value)}/><small>{form.concept.length}/5,000 · At least 50 characters to submit</small></label>
      <label className="community-check"><input type="checkbox" checked={shareName} onChange={event => setShareName(event.target.checked)}/> Display my chosen creator name publicly if approved</label>
      {shareName && <label htmlFor="submission-author">Public creator name<input id="submission-author" maxLength={80} value={form.publicAuthorName} onChange={event => update('publicAuthorName', event.target.value)} placeholder="A pen name, not your email"/><small>2–80 characters. Leave the option unchecked to show “Community Creator”.</small></label>}
      {error && <p className="community-error" role="alert">{error}</p>}
      {(notice || savedFromNavigation) && <p className="community-success" role="status">{notice || 'Draft saved. Only you can see it until you submit it for review.'}</p>}
      <div className="community-actions"><button type="button" disabled={busy} onClick={() => void run(false)}>{busy ? 'Saving…' : 'Save draft'}</button><button className="button button-primary" type="submit" disabled={busy}>{busy ? 'Please wait…' : 'Submit for review'}</button></div>
      <p className="community-note">Text only. No image upload, Dream Coins, buying or selling.</p>
    </form>}
  </div>;
}

export function MyCommunitySubmissionsPage() {
  const user = useStaticAuth(state => state.user);
  const { submissionId } = useParams();
  if (!user) return null;
  return <MemberSubmissionList key={user.id} userId={user.id} submissionId={submissionId}/>;
}

function MemberSubmissionList({ userId, submissionId }: { userId: string; submissionId?: string }) {
  const [rows, setRows] = useState<OwnSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const busyRef = useRef(false);
  const requestRef = useRef(0);
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const refresh = () => { const ticket = ++requestRef.current; setLoading(true); setError(''); void readOwnSubmissions().then(items => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setRows(items); }).catch(reason => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }).finally(() => { if (requestRef.current === ticket && useStaticAuth.getState().user?.id === userId) setLoading(false); }); };
  useEffect(() => { refresh(); }, [userId]);
  const remove = async (id: string) => {
    if (busyRef.current || !window.confirm('Delete this draft permanently?')) return;
    busyRef.current = true; setBusyId(id); setError('');
    try { await deleteDraft(id); if (useStaticAuth.getState().user?.id !== userId) return; requestRef.current++; setRows(items => items.filter(item => item.id !== id)); setLoading(false); if (submissionId) navigate('/my-submissions', { replace: true }); }
    catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusyId(''); }
  };
  const selected = submissionId ? rows.find(item => item.id === submissionId) : null;
  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Your ideas</span><h1>{selected?.name || 'My submissions'}</h1><p>Drafts and review feedback are visible only to your account.</p></div>
    <nav className="community-links" aria-label="Submission navigation"><Link to="/my-submissions">My submissions</Link><Link to="/submit">New idea</Link><Link to="/community">Community gallery</Link></nav>
    {params.has('submitted') && <p className="community-success" role="status">Submitted for review. Your idea is not public yet.</p>}
    {error && <div className="community-error" role="alert">{error} <button type="button" onClick={refresh}>Try again</button></div>}
    {loading ? <p role="status">Loading your submissions…</p> : submissionId ? selected ? <article className="community-panel community-detail"><div className="community-card-top"><span className={`community-status community-status--${selected.status}`}>{selected.status}</span><span>{marketNames[selected.market]}</span></div><p>{selected.description || 'No description yet.'}</p><h2>Concept / Story</h2><p className="community-story">{selected.concept || 'No story yet.'}</p><p className="community-note">Last updated {new Date(selected.updated_at).toLocaleDateString()}</p>{selected.status === 'rejected' && <div className="community-feedback"><strong>Review feedback</strong><p>{selected.review_feedback || 'No feedback provided.'}</p></div>}{selected.status === 'draft' && <div className="community-actions"><Link to={`/submit?edit=${selected.id}`}>Edit draft</Link><button type="button" disabled={busyId === selected.id} onClick={() => void remove(selected.id)}>Delete draft</button></div>}{selected.status === 'approved' && <Link to={`/community/${selected.id}`}>View public page</Link>}</article> : <div className="community-panel"><p>Submission not found in your account.</p><Link to="/my-submissions">Back to my submissions</Link></div> : rows.length ? <div className="community-list">{rows.map(item => <article className="community-card" key={item.id}><div className="community-card-top"><span className={`community-status community-status--${item.status}`}>{item.status}</span><span>{marketNames[item.market]}</span></div><h2><Link to={`/my-submissions/${item.id}`}>{item.name}</Link></h2><p>{item.description || 'Draft description not added yet.'}</p><small>Updated {new Date(item.updated_at).toLocaleDateString()}</small><div className="community-card-actions"><Link to={`/my-submissions/${item.id}`}>View details</Link>{item.status === 'draft' && <><Link to={`/submit?edit=${item.id}`}>Edit draft</Link><button type="button" disabled={busyId === item.id} onClick={() => void remove(item.id)}>Delete</button></>}</div></article>)}</div> : <div className="community-panel"><h2>No submissions yet</h2><p>Your saved drafts and reviewed ideas will appear here.</p><Link className="button button-primary" to="/submit">Create an idea</Link></div>}
  </div>;
}
