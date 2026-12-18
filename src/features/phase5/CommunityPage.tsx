import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, ApiError } from '../../services/api';
import type { ApiProduct, ApiReview } from '../../services/apiModels';
import { useFeedback } from '../../components/Feedback';
import { EmptyState } from '../../components/EmptyState';
import { useShop } from '../../store/useShop';
import { moveTabFocus } from './tabKeys';

type PublicCreator = { id: string; name: string; bio: string; statistics: { created: number; owned: number; followers: number } };
type ReviewRow = { productId: string; productName: string; review: ApiReview };
const message = (error: unknown) => error instanceof Error ? error.message : 'Could not load this section.';

export function CommunityPage() {
  const data = useShop(state => state.data);
  const identity = useShop(state => state.identity);
  const follow = useShop(state => state.follow);
  const reviewArtifact = useShop(state => state.review);
  const busy = useShop(state => state.busy);
  const { result } = useFeedback();
  const navigate = useNavigate();
  const [tab, setTab] = useState<'discover' | 'following' | 'reviews' | 'rankings'>('discover');
  const [kind, setKind] = useState<'all' | 'collectors' | 'creators'>('all');
  const [query, setQuery] = useState('');
  const [creators, setCreators] = useState<PublicCreator[]>([]);
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [ranked, setRanked] = useState<ApiProduct[]>([]);
  const [reviewProductId, setReviewProductId] = useState('');
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const creatorIds = useMemo(() => [...new Set(data.products.flatMap(product => [product.creatorId, product.ownerId]))].sort(), [data.products]);
  const productIds = useMemo(() => data.products.map(product => product.id).sort(), [data.products]);
  const creatorKey = creatorIds.join('|');
  const productKey = productIds.join('|');
  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    if (tab === 'discover' || tab === 'following') {
      void Promise.allSettled(creatorIds.map(id => api<PublicCreator>(`/creators/${encodeURIComponent(id)}`, { anonymous: true }).then(response => response.data))).then(results => { if (!active) return; const failed = results.find(row => row.status === 'rejected' && (!(row.reason instanceof ApiError) || row.reason.status !== 404)); if (failed?.status === 'rejected') setError(message(failed.reason)); else setCreators(results.filter((row): row is PromiseFulfilledResult<PublicCreator> => row.status === 'fulfilled').map(row => row.value)); }).finally(() => { if (active) setLoading(false); });
    } else if (tab === 'reviews') {
      void Promise.all(productIds.map(id => api<ApiReview[]>(`/products/${encodeURIComponent(id)}/reviews`).then(response => response.data.map(review => ({ productId: id, productName: data.products.find(product => product.id === id)?.name ?? id, review }))))).then(rows => { if (active) setReviews(rows.flat().sort((a, b) => b.review.createdAt.localeCompare(a.review.createdAt))); }).catch(reason => { if (active) setError(message(reason)); }).finally(() => { if (active) setLoading(false); });
    } else {
      void api<ApiProduct[]>('/rankings?limit=20').then(response => { if (active) setRanked(response.data); }).catch(reason => { if (active) setError(message(reason)); }).finally(() => { if (active) setLoading(false); });
    }
    return () => { active = false; };
  // Keys track catalog changes without refetching on unrelated store updates.
  }, [tab, creatorKey, productKey, retry]);
  const current = data.users.find(user => user.id === identity?.id);
  const visibleCreators = creators.filter(row => (tab !== 'following' || current?.following.includes(row.id)) && (kind === 'all' || (kind === 'collectors' ? row.statistics.owned > 0 : row.statistics.created > 0)) && (row.name.toLowerCase().includes(query.toLowerCase()) || row.bio.toLowerCase().includes(query.toLowerCase())));
  const toggleFollow = (id: string) => { if (!identity) { navigate('/login'); return; } void result(follow(id)).then(saved => { if (saved) setRetry(value => value + 1); }); };
  const sendReview = async () => {
    if (!reviewProductId || reviewText.trim().length < 2 || reviewText.trim().length > 2000) { setReviewError('Select an artifact and write a review of 2–2000 characters.'); return; }
    setReviewError('');
    if (await result(reviewArtifact(reviewProductId, reviewRating, reviewText.trim()))) { setReviewText(''); setRetry(value => value + 1); }
  };
  return <section className="container phase5-page phase5-community" aria-labelledby="community-title"><div className="phase5-heading"><span className="overline">The collector circle</span><h1 id="community-title">Community</h1><p>Discover public creators, read artifact reviews, and explore real rankings.</p></div>
    <div className="phase5-tabs" role="tablist" aria-label="Community sections" onKeyDown={moveTabFocus}>{([['discover', 'Discover'], ['following', 'Following'], ['reviews', 'Reviews'], ['rankings', 'Leaderboard']] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>
    {(tab === 'discover' || tab === 'following') && <div className="phase5-filters"><label>Search public collectors and creators<input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search names or bios"/></label><label>Role<select value={kind} onChange={event => setKind(event.target.value as typeof kind)}><option value="all">All</option><option value="collectors">Collectors</option><option value="creators">Creators</option></select></label></div>}
    {loading ? <p className="phase5-loading" role="status">Loading community data…</p> : error ? <div className="phase5-load-error" role="alert"><p>{error}</p><button type="button" className="button button-quiet" onClick={() => setRetry(value => value + 1)}>Try again</button></div> : <>
      {(tab === 'discover' || tab === 'following') && <div role="tabpanel" aria-label={tab === 'discover' ? 'Discover collectors and creators' : 'Following'}>{visibleCreators.length ? <div className="phase5-creator-grid">{visibleCreators.map(creator => <article className="phase5-creator-card" key={creator.id}><div className="phase5-creator-banner" aria-hidden="true"/><div className="phase5-creator-body"><div className="phase5-creator-avatar" aria-hidden="true">{creator.name.slice(0, 1)}</div><div><span className="overline">{creator.statistics.created > 0 && creator.statistics.owned > 0 ? 'Collector & creator' : creator.statistics.created > 0 ? 'Creator' : 'Collector'}</span><h2><Link to={`/creators/${creator.id}`}>{creator.name}</Link></h2><p>{creator.bio || `${creator.statistics.created} created · ${creator.statistics.owned} owned artifacts`}</p><small>{creator.statistics.created} created · {creator.statistics.owned} owned · {creator.statistics.followers} followers</small></div>{creator.id !== identity?.id && <button type="button" className="button button-quiet" disabled={busy} aria-label={`${current?.following.includes(creator.id) ? 'Unfollow' : 'Follow'} ${creator.name}`} onClick={() => toggleFollow(creator.id)}>{current?.following.includes(creator.id) ? 'Following' : 'Follow'}</button>}</div></article>)}</div> : <EmptyState title={tab === 'following' ? 'No followed profiles' : 'No public profiles found'} text={tab === 'following' ? 'Follow a public profile to see it here.' : 'Try another search or return later.'}/>}</div>}
      {tab === 'reviews' && <div role="tabpanel" aria-label="Artifact reviews"><div className="phase5-panel phase5-review-form"><h2>Review an artifact</h2>{identity ? <><div className="phase5-filters"><label>Artifact<select value={reviewProductId} onChange={event => setReviewProductId(event.target.value)}><option value="">Select an artifact</option>{data.products.map(product => <option key={product.id} value={product.id}>{product.name}</option>)}</select></label><label>Rating<select value={reviewRating} onChange={event => setReviewRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></label></div><label>Your review<textarea minLength={2} maxLength={2000} value={reviewText} onChange={event => setReviewText(event.target.value)} placeholder="Share your experience with this fictional artifact"/></label>{reviewError && <p className="phase5-error" role="alert">{reviewError}</p>}<button className="button button-primary" type="button" disabled={busy} onClick={() => void sendReview()}>Publish review</button></> : <p><Link to="/login" className="text-link">Sign in</Link> to review an artifact.</p>}</div><div className="phase5-section-line"><h2>Artifact Reviews</h2><span>{reviews.length} reviews</span></div>{reviews.length ? <div className="phase5-review-feed">{reviews.map(({ productId, productName, review }) => <article key={review.id} className="phase5-panel"><div className="phase5-review-head"><strong>{review.user?.name ?? 'Collector'}</strong><span aria-label={`${review.rating} out of 5 stars`}>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span></div><p>{review.text}</p><small><Link to={`/products/${productId}`}>{productName}</Link> · {new Date(review.createdAt).toLocaleDateString()}</small></article>)}</div> : <EmptyState title="No reviews yet" text="Published artifact reviews will appear here."/>}</div>}
      {tab === 'rankings' && <div role="tabpanel" aria-label="Artifact leaderboard"><p className="phase5-muted">Ranked by recorded likes using the Backend leaderboard.</p>{ranked.length ? <div className="phase5-rank-list">{ranked.map((product, index) => <article key={product.id}><span className="phase5-rank-number">{String(index + 1).padStart(2, '0')}</span><img src={data.products.find(row => row.id === product.id)?.image ?? product.image} alt=""/><div><strong><Link to={`/products/${product.id}`}>{product.name}</Link></strong><small>{product.rarity} · {product.marketId}</small></div><span>{product._count?.likes ?? 0} likes</span></article>)}</div> : <EmptyState title="No ranked artifacts" text="Leaderboard data will appear when the Backend returns artifacts."/>}</div>}
    </>}
    <p className="phase5-footnote">Discovery covers public profiles associated with current artifacts. A full directory and community activity feed require additional Backend APIs.</p>
  </section>;
}
