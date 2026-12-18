import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from '../components/Feedback';
import { ProductCard } from '../components/ProductCard';
import { AccountAvatar } from '../features/account/AccountAvatar';
import { api } from '../services/api';

export function ProfilePage() {
  const location = useLocation();
  const navigate = useNavigate();
  const profile = useShop(state => state.profile);
  const identity = useShop(state => state.identity);
  const data = useShop(state => state.data);
  const update = useShop(state => state.updateProfile);
  const busy = useShop(state => state.busy);
  const { result } = useFeedback();
  const [editing, setEditing] = useState(() => new URLSearchParams(location.search).get('edit') === '1');
  const [displayName, setDisplayName] = useState(profile?.name ?? '');
  const [bio, setBio] = useState(profile?.profile?.bio ?? '');
  const [error, setError] = useState('');
  const [verificationMessage, setVerificationMessage] = useState('');
  useEffect(() => { setDisplayName(profile?.name ?? ''); setBio(profile?.profile?.bio ?? ''); }, [profile]);
  useEffect(() => { if (new URLSearchParams(location.search).get('edit') === '1') setEditing(true); }, [location.search]);

  const current = data.users.find(user => user.id === identity?.id);
  const owned = data.products.filter(product => product.ownerId === identity?.id);
  const saved = (current?.wishlist ?? []).map(id => data.products.find(product => product.id === id)).filter(product => product !== undefined);
  const created = data.products.filter(product => product.creatorId === identity?.id);
  const name = profile?.profile?.displayName || profile?.name || identity?.name || 'Collector';
  const email = profile?.credential?.email ?? identity?.email;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    const outcome = await update({ displayName: displayName.trim(), bio: bio.trim() });
    if (await result(outcome)) { setEditing(false); if (location.search) navigate('/profile', { replace: true }); }
    else setError(outcome.message);
  };

  return <div className="account-page profile-page">
    <div className="account-breadcrumb">Account <span aria-hidden="true">/</span> Profile</div>
    <section className="profile-hero" aria-labelledby="profile-title"><div className="profile-hero-art" role="presentation"/><div className="profile-hero-body"><AccountAvatar name={name} url={profile?.profile?.avatarUrl} large/><div className="profile-hero-text"><span className="account-eyebrow">Collector profile</span><h1 id="profile-title">{name}</h1><p className="profile-handle">@{identity?.username}</p>{profile?.profile?.bio && <p className="profile-bio">{profile.profile.bio}</p>}</div><button type="button" className="account-outline-button" onClick={() => { if (editing && location.search) navigate('/profile', { replace: true }); setEditing(value => !value); }} aria-expanded={editing}>{editing ? 'Close editor' : 'Edit profile'}</button></div></section>
    {identity && !identity.emailVerified && <section className="account-panel" aria-label="Email verification"><h2>Verify your email</h2><p>Verify your email to receive your initial Dream Coins and buy or sell artifacts. Check your inbox for the verification link.</p><button type="button" className="button button-primary" onClick={async () => { try { await api('/api/v1/auth/request-verification', { method: 'POST', body: {} }); setVerificationMessage('A verification link has been requested. Check your inbox.'); } catch (cause) { setVerificationMessage(cause instanceof Error ? cause.message : 'Could not request a verification link.'); } }}>Resend verification link</button>{import.meta.env.DEV && <p><a href="/backend/api/v1/auth/dev-mail">Open development mailbox</a></p>}{verificationMessage && <p role="status">{verificationMessage}</p>}</section>}
    {editing && <form id="account-settings" className="profile-edit account-panel" onSubmit={submit}><h2>Edit profile</h2><div className="profile-edit-fields"><label htmlFor="profile-name">Display name<input id="profile-name" minLength={2} maxLength={80} required value={displayName} onChange={event => setDisplayName(event.target.value)}/></label><label htmlFor="profile-bio">Bio<textarea id="profile-bio" maxLength={1000} value={bio} onChange={event => setBio(event.target.value)}/></label></div>{error && <p role="alert" className="account-error">{error}</p>}<button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></form>}
    <div className="profile-dashboard"><div className="profile-dashboard-main">
      <div className="account-section-heading"><div><span className="account-eyebrow">Your archive</span><h2>Collection overview</h2></div><Link to="/collection">View collection <span aria-hidden="true">→</span></Link></div>
      <div className="profile-stats"><div><strong>{owned.length}</strong><span>Owned artifacts</span></div><div><strong>{saved.length}</strong><span>Wishlist items</span></div><div><strong>{created.length}</strong><span>Created artifacts</span></div></div>
      {owned.length ? <div className="profile-preview-grid">{owned.slice(0, 3).map(product => <ProductCard key={product.id} product={product}/>)}</div> : <div className="account-inline-empty"><h3>Your collection is waiting</h3><p>Explore the markets to find your first artifact.</p><Link to="/markets/fantasy">Explore markets <span aria-hidden="true">→</span></Link></div>}
      <div className="account-section-heading profile-wishlist-heading"><div><span className="account-eyebrow">Saved discoveries</span><h2>Wishlist preview</h2></div><Link to="/wishlist">View wishlist <span aria-hidden="true">→</span></Link></div>
      {saved.length ? <div className="profile-wishlist-preview">{saved.slice(0, 3).map(product => <Link key={product.id} to={`/products/${product.id}`}><img src={product.image} alt="" loading="lazy"/><span>{product.name}</span></Link>)}</div> : <p className="account-muted">No artifacts saved yet.</p>}
    </div><aside className="profile-dashboard-side"><div className="account-panel profile-wallet"><div className="account-panel-heading"><h2>Dream Coin wallet</h2><Link to="/wallet">View wallet →</Link></div><strong>{current?.balance.toLocaleString() ?? '—'}</strong><span>Dream Coins · DC</span><p>Virtual credits with no real-world monetary value.</p></div><div className="account-panel profile-information"><h2>Account information</h2><dl><div><dt>Username</dt><dd>@{identity?.username}</dd></div>{email && <div><dt>Email</dt><dd>{email}</dd></div>}<div><dt>Account role</dt><dd>{identity?.role}</dd></div></dl></div></aside></div>
  </div>;
}
