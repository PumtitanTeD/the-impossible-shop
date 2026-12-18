import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from '../components/Feedback';
import { ProductCard } from '../components/ProductCard';
import { EmptyState } from '../components/EmptyState';
import type { MarketId } from '../types';
import { api } from '../services/api';
import { AccountGallery } from '../features/account/AccountGallery';

export function WishlistPage() {
  const data = useShop(state => state.data); const current = data.users.find(user => user.id === data.currentUserId);
  const products = (current?.wishlist ?? []).map(id => data.products.find(product => product.id === id)).filter(product => product !== undefined);
  return <AccountGallery kind="wishlist" products={products}/>;
}

export function CollectionPage() {
  const data = useShop(state => state.data); const current = data.users.find(user => user.id === data.currentUserId);
  const products = data.products.filter(product => product.ownerId === current?.id);
  return <AccountGallery kind="collection" products={products}/>;
}

export function CreatorPage() {
  const { creatorId } = useParams(); const data = useShop(state => state.data); const follow = useShop(state => state.follow);
  const identity = useShop(state => state.identity); const { result } = useFeedback(); const navigate = useNavigate();
  const [profile, setProfile] = useState<{ id: string; name: string; bio: string; statistics: { created: number; owned: number; followers: number } } | null>(null);
  const [error, setError] = useState(''); const [loading, setLoading] = useState(true);
  useEffect(() => { if (!creatorId) return; let active = true; setLoading(true); api<typeof profile>(`/creators/${encodeURIComponent(creatorId)}`).then(response => { if (active) { setProfile(response.data); setError(''); } }).catch(reason => { if (active) setError(reason instanceof Error ? reason.message : 'Creator unavailable.'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [creatorId]);
  const creator = data.users.find(user => user.id === creatorId) ?? (profile ? { id: profile.id, name: profile.name } : null);
  if (loading) return <div className="container inner-page" role="status">Loading creator…</div>;
  if (error || !creator) return <EmptyState title="Creator not found" text={error || 'This creator is not available.'}/>;
  const current = data.users.find(user => user.id === identity?.id); const products = data.products.filter(product => product.creatorId === creator.id);
  return <div className="container inner-page"><div className="creator-heading"><div className="creator-avatar">{creator.name.slice(0, 1)}</div><div><span className="overline">Artifact creator</span><h1>{creator.name}</h1><p>{profile?.bio || `${profile?.statistics.created ?? products.length} original artifacts · ${profile?.statistics.followers ?? 0} followers`}</p></div>{creator.id !== current?.id && <button className="button button-primary" onClick={() => identity ? void result(follow(creator.id)) : navigate('/login')}>{current?.following.includes(creator.id) ? 'Following ✓' : 'Follow creator'}</button>}</div><div className="product-grid">{products.map(product => <ProductCard key={product.id} product={product}/>)}</div></div>;
}

export function SubmitPage() {
  const submit = useShop(state => state.submit); const data = useShop(state => state.data); const markets = useShop(state => state.markets);
  const busy = useShop(state => state.busy); const { result } = useFeedback(); const navigate = useNavigate();
  const [name, setName] = useState(''); const [market, setMarket] = useState<MarketId>('fantasy');
  const [description, setDescription] = useState(''); const [abilities, setAbilities] = useState(''); const [notes, setNotes] = useState('');
  const onSubmit = async (event: FormEvent) => { event.preventDefault(); if (await result(submit({ name, market, description, abilities, notes }))) navigate('/collection'); };
  const mine = data.submissions.filter(row => row.userId === data.currentUserId);
  return <div className="container form-page"><div className="page-title"><span className="overline">Imagine something new</span><h1>Submit an artifact idea</h1><p>Tell us about an impossible object. An Admin will review it and add it to your collection if approved.</p></div><div className="form-layout"><form className="idea-form" onSubmit={onSubmit}><label>Product name<input required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. The Atlas of Forgotten Stars"/></label><label>Market<select value={market} onChange={event => setMarket(event.target.value as MarketId)}>{markets.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label>Description <small>At least 10 characters</small><textarea className="resize-none" required minLength={10} maxLength={3000} value={description} onChange={event => setDescription(event.target.value)} placeholder="What is this artifact and where did it come from?"/></label><label>Special abilities<textarea className="resize-none" required minLength={2} maxLength={2000} value={abilities} onChange={event => setAbilities(event.target.value)} placeholder="What can it do?"/></label><label>Additional notes<textarea className="resize-none" maxLength={2000} value={notes} onChange={event => setNotes(event.target.value)} placeholder="Anything collectors should know?"/></label><button className="button button-primary" disabled={busy}>Send for review →</button></form><aside className="submission-side"><h2>How it works</h2><ol><li>Send your idea</li><li>Admin reviews it</li><li>Approved artifacts enter your collection</li><li>You decide whether to list them</li></ol><div className="submission-list"><h3>Your submissions</h3>{mine.length ? mine.map(row => <div key={row.id}><strong>{row.name}</strong><span className={`status status-${row.status}`}>{row.status}</span>{row.productId && <Link to={`/products/${row.productId}`}>View artifact →</Link>}</div>) : <p className="muted">No ideas submitted yet.</p>}</div></aside></div></div>;
}

export function WalletPage() {
  const data = useShop(state => state.data); const entries = useShop(state => state.walletEntries);
  const current = data.users.find(user => user.id === data.currentUserId);
  return <div className="container inner-page"><div className="page-title"><span className="overline">Virtual credits</span><h1>Dream Coin wallet</h1><p>Dream Coins are only for this local fiction. They cannot be bought, withdrawn, or exchanged for real money.</p></div><div className="wallet-balance"><span>Available balance</span><strong>{(current?.balance ?? 0).toLocaleString()} <small>DC</small></strong><span>Owned by {current?.name}</span></div><div className="section-heading"><h2>Transaction history</h2><p>{entries.length} ledger entries</p></div>{entries.length ? <div className="history-list">{entries.map(entry => { const purchase = data.transactions.find(row => row.id === entry.purchaseId); const product = data.products.find(row => row.id === purchase?.productId); return <div key={entry.id}><div>{product ? <Link to={`/products/${product.id}`}>{product.name}</Link> : <strong>{entry.kind.replaceAll('_', ' ')}</strong>}<small>{entry.kind.replaceAll('_', ' ')} · {new Date(entry.createdAt).toLocaleString()}{entry.reason ? ` · ${entry.reason}` : ''}</small></div><strong className={entry.delta < 0 ? 'negative' : 'positive'}>{entry.delta > 0 ? '+' : ''}{entry.delta.toLocaleString()} DC</strong></div>; })}</div> : <EmptyState title="No transactions yet" text="Your wallet activity will appear here."/>}</div>;
}
