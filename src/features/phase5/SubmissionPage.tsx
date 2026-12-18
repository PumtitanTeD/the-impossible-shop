import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFeedback } from '../../components/Feedback';
import { useShop } from '../../store/useShop';
import type { MarketId } from '../../types';

const steps = ['Basic information', 'Story & details', 'Artwork', 'Review & submit'] as const;

export function SubmissionPage() {
  const markets = useShop(state => state.markets);
  const data = useShop(state => state.data);
  const busy = useShop(state => state.busy);
  const submit = useShop(state => state.submit);
  const { result } = useFeedback();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [market, setMarket] = useState<MarketId | ''>('');
  const [description, setDescription] = useState('');
  const [abilities, setAbilities] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const mine = data.submissions.filter(row => row.userId === data.currentUserId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const next = () => {
    if (step === 0 && (name.trim().length < 2 || name.trim().length > 120 || !market)) { setError('Enter an artifact name of 2–120 characters and select a market.'); return; }
    if (step === 1 && (description.trim().length < 10 || description.trim().length > 3000 || abilities.trim().length < 2 || abilities.trim().length > 2000 || notes.length > 2000)) { setError('Description must be 10–3000 characters, abilities 2–2000, and notes at most 2000.'); return; }
    setError(''); setStep(value => Math.min(value + 1, 3));
  };
  const send = async () => {
    if (!market || name.trim().length < 2 || description.trim().length < 10 || abilities.trim().length < 2) { setError('Complete all required fields before submitting.'); return; }
    setError('');
    if (await result(submit({ name: name.trim(), market, description: description.trim(), abilities: abilities.trim(), notes }))) { setSent(true); setStep(0); setName(''); setMarket(''); setDescription(''); setAbilities(''); setNotes(''); }
  };
  return <section className="phase5-page" aria-labelledby="submission-title"><div className="phase5-heading"><span className="overline">Share your imagination</span><h1 id="submission-title">Submit an Artifact</h1><p>Send an idea for Admin review. Submission does not publish or grant ownership.</p></div>
    <ol className="phase5-steps" aria-label="Submission steps">{steps.map((label, index) => <li key={label} className={index === step ? 'current' : index < step ? 'done' : ''} aria-current={index === step ? 'step' : undefined}><span>{index + 1}</span>{label}</li>)}</ol>
    {sent && <div className="phase5-success" role="status">Your artifact idea was submitted for Admin review. Its status appears below.</div>}
    <div className="phase5-submission-grid"><div className="phase5-panel phase5-wizard">
      {step === 0 && <div><h2>Basic information</h2><p className="phase5-muted">Name your artifact and choose an existing market.</p><label>Artifact name <span aria-hidden="true">*</span><input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="Name your artifact"/></label><label>Market <span aria-hidden="true">*</span><select required value={market} onChange={event => setMarket(event.target.value as MarketId)}><option value="">Select a market</option>{markets.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label></div>}
      {step === 1 && <div><h2>Story &amp; details</h2><p className="phase5-muted">Describe its origin and fictional abilities.</p><label>Description <span aria-hidden="true">*</span><textarea required minLength={10} maxLength={3000} value={description} onChange={event => setDescription(event.target.value)}/></label><label>Special abilities <span aria-hidden="true">*</span><textarea required minLength={2} maxLength={2000} value={abilities} onChange={event => setAbilities(event.target.value)}/></label><label>Additional notes<textarea maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)}/></label></div>}
      {step === 2 && <div><h2>Artwork</h2><div className="phase5-artwork-unavailable"><span aria-hidden="true">✧</span><strong>Artwork upload is unavailable</strong><p>The current submission API accepts text fields only. Your idea can be submitted for review; no file is uploaded or published from this page.</p></div></div>}
      {step === 3 && <div><h2>Review &amp; submit</h2><dl className="phase5-review"><div><dt>Artifact name</dt><dd>{name}</dd></div><div><dt>Market</dt><dd>{markets.find(row => row.id === market)?.name}</dd></div><div><dt>Description</dt><dd>{description}</dd></div><div><dt>Special abilities</dt><dd>{abilities}</dd></div>{notes && <div><dt>Additional notes</dt><dd>{notes}</dd></div>}<div><dt>Artwork</dt><dd>No upload API available</dd></div></dl><p className="phase5-muted">Admin approval is required. Product ID, rarity, price, and ownership are assigned only by the existing Backend process.</p></div>}
      {error && <p className="phase5-error" role="alert">{error}</p>}
      <div className="phase5-wizard-actions">{step > 0 && <button type="button" className="button button-quiet" onClick={() => { setError(''); setStep(value => value - 1); }}>Back</button>}{step < 3 ? <button type="button" className="button button-primary" onClick={next}>Next step →</button> : <button type="button" className="button button-primary" disabled={busy} onClick={() => void send()}>Submit for review</button>}</div>
    </div><aside className="phase5-panel phase5-submission-side"><h2>How it works</h2><ol><li>Send an artifact idea</li><li>Admin reviews it</li><li>Approved ideas become artifacts through the Backend</li></ol><h3>Your submissions</h3>{mine.length ? <div className="phase5-submission-list">{mine.map(row => <article key={row.id}><strong>{row.name}</strong><span className={`status status-${row.status}`}>{row.status}</span>{row.productId && <Link to={`/products/${row.productId}`}>View artifact →</Link>}</article>)}</div> : <p className="phase5-muted">No submissions yet.</p>}</aside></div>
  </section>;
}
