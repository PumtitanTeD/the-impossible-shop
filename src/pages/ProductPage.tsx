import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from '../components/Feedback';
import { EmptyState } from '../components/EmptyState';
import { ProductCard } from '../components/ProductCard';
import { api, ApiError } from '../services/api';
import { relatedProducts, tradeView } from '../features/product/tradeView';
import { nextProductImageFallback } from '../data/productArtwork';
import { ProductLoreSection } from '../features/product/ProductLoreSection';
import { staticShowcase } from '../config/staticShowcase';
import { useWishlistItem } from '../features/wishlist/useWishlistItem';
import { useStaticAuth } from '../store/useStaticAuth';

type OwnershipEvent = { id: string; fromUserId: string | null; toUserId: string; purchaseId: string | null; createdAt: string };

export function ProductPage() {
  const { productId } = useParams();
  const navigate = useNavigate();
  const data = useShop(state => state.data);
  const markets = useShop(state => state.markets);
  const identity = useShop(state => state.identity);
  const loadProduct = useShop(state => state.loadProduct);
  const busy = useShop(state => state.busy);
  const buy = useShop(state => state.buy);
  const list = useShop(state => state.list);
  const like = useShop(state => state.like);
  const save = useShop(state => state.wishlist);
  const review = useShop(state => state.review);
  const report = useShop(state => state.report);
  const staticWishlist = useWishlistItem(productId ?? '');
  const staticUser = useStaticAuth(state => state.user);
  const { result, confirm, notify } = useFeedback();
  const toggleStaticWishlist = () => { void staticWishlist.toggle().then(outcome => { if (!outcome.ok) notify(outcome.message, true); }); };
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [retry, setRetry] = useState(0);
  const [ownership, setOwnership] = useState<OwnershipEvent[]>([]);
  const [ownershipLoading, setOwnershipLoading] = useState(true);
  const [ownershipError, setOwnershipError] = useState(false);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageOverride, setImageOverride] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reason, setReason] = useState('');
  const [showReport, setShowReport] = useState(false);

  useEffect(() => {
    if (!productId) return;
    let active = true;
    setLoading(true);
    setLoadError(null);
    setOwnership([]);
    setOwnershipLoading(true);
    setOwnershipError(false);
    setImageFailed(false);
    setImageOverride(null);
    loadProduct(productId)
      .then(() => {
        if (!active) return;
        setLoading(false);
        if (staticShowcase) { setOwnershipLoading(false); return; }
        void api<OwnershipEvent[]>(`/products/${encodeURIComponent(productId)}/ownership`)
          .then(history => { if (active) setOwnership(history.data); })
          .catch(() => { if (active) setOwnershipError(true); })
          .finally(() => { if (active) setOwnershipLoading(false); });
      })
      .catch(error => { if (active) { setLoadError(error); setLoading(false); setOwnershipLoading(false); } });
    return () => { active = false; };
  }, [productId, loadProduct, retry]);

  const product = data.products.find(row => row.id === productId);
  if (loading) return <div className="product-page-state" role="status"><span className="product-state-mark" aria-hidden="true">✧</span><p>Opening the artifact record…</p></div>;
  if (loadError) {
    if (loadError instanceof ApiError && loadError.status === 404) return <EmptyState title="Artifact not found" text="This artifact is not in the collection." href={staticShowcase ? '/search' : '/'} action={staticShowcase ? 'Browse all artifacts' : 'Explore the shop'}/>;
    return <div className="product-page-state" role="alert"><h1>Could not load this artifact</h1><p>{loadError instanceof Error ? loadError.message : 'Please try again.'}</p><button type="button" className="button button-primary" onClick={() => setRetry(value => value + 1)}>Try again</button></div>;
  }
  if (!product) return <EmptyState title="Artifact not found" text="This artifact is not in the collection." href={staticShowcase ? '/search' : '/'} action={staticShowcase ? 'Browse all artifacts' : 'Explore the shop'}/>;

  const market = markets.find(item => item.id === product.market);
  const creator = data.users.find(user => user.id === product.creatorId);
  const owner = data.users.find(user => user.id === product.ownerId);
  const current = data.users.find(user => user.id === identity?.id);
  const state = tradeView(product, identity?.id, current?.balance);
  const liked = product.likes.includes('self');
  const wished = current?.wishlist.includes(product.id) ?? false;
  const related = relatedProducts(product, data.products);
  const imageSource = imageOverride ?? product.image;
  const canOpenImage = imageSource.startsWith('/assets/') && !imageSource.startsWith('//');
  const onImageError = () => {
    const next = nextProductImageFallback(imageSource, product.id, product.market);
    if (next) setImageOverride(next);
    else setImageFailed(true);
  };
  const reviewCount = product.reviews.length;
  const average = reviewCount ? (product.reviews.reduce((sum, item) => sum + item.rating, 0) / reviewCount).toFixed(1) : null;
  const ownerName = owner?.name ?? product.ownerId;
  const creatorName = creator?.name ?? product.creatorId;
  const requireAccount = (action: () => void) => { if (identity) action(); else navigate('/login'); };

  const onBuy = () => {
    if (state !== 'available' || busy) return;
    confirm(`Collect ${product.name}?`, `${product.price.toLocaleString()} Dream Coins will move from your wallet to ${ownerName}. Ownership will transfer to you.`, () => {
      void (async () => {
        if (await result(buy(product.id))) {
          try {
            setOwnershipLoading(true);
            await loadProduct(product.id);
            const history = await api<OwnershipEvent[]>(`/products/${encodeURIComponent(product.id)}/ownership`);
            setOwnership(history.data);
            setOwnershipError(false);
          } catch { setOwnershipError(true); }
          finally { setOwnershipLoading(false); }
        }
      })();
    });
  };
  const onList = async (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(price);
    if (!/^[1-9]\d*$/.test(price) || amount > 1_000_000) { notify('Enter a whole price from 1 to 1,000,000 DC.', true); return; }
    if (await result(list(product.id, amount))) setPrice('');
  };
  const onReview = async (event: FormEvent) => {
    event.preventDefault();
    if (!identity) { navigate('/login'); return; }
    const text = reviewText.trim();
    if (text.length < 2 || text.length > 1000) { notify('Write a review between 2 and 1,000 characters.', true); return; }
    if (await result(review(product.id, rating, text))) setReviewText('');
  };
  const onReport = async (event: FormEvent) => {
    event.preventDefault();
    if (!identity) { navigate('/login'); return; }
    const text = reason.trim();
    if (text.length < 10 || text.length > 1000) { notify('Describe the issue in 10 to 1,000 characters.', true); return; }
    if (await result(report(product.id, text))) { setReason(''); setShowReport(false); }
  };

  return <div className={`product-story-page product-story-page--${product.market}`}>
    <section className="product-story-hero" aria-labelledby="product-title">
      <div className="product-story-atmosphere" aria-hidden="true"/>
      <div className="container product-story-hero-inner">
        <nav className="product-story-breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link><span aria-hidden="true">/</span><Link to={`/markets/${product.market}`}>{market?.name ?? product.market}</Link><span aria-hidden="true">/</span><span aria-current="page">{product.name}</span></nav>
        <div className="product-story-hero-grid">
          <div className="product-story-intro"><span className="product-story-eyebrow">One of one <i aria-hidden="true">·</i> {product.rarity} artifact</span><h1 id="product-title">{product.name}</h1><p className="product-story-lead">“{product.description}”</p><div className="product-story-badges"><span>Fictional creation</span><span>{product.rarity}</span><span>Unique 1/1</span></div><div className="product-story-byline"><span>{product.id}</span>{!staticShowcase && <span>Created by <Link to={`/creators/${product.creatorId}`}>{creatorName}</Link></span>}<span>{market?.name ?? product.market}</span></div><div className="product-story-ownerline">{staticShowcase ? 'Ownership information unavailable in this preview.' : <>Current owner <strong>{ownerName}</strong></>}</div></div>
          <figure className="product-story-visual"><div className="product-story-visual-orbit" aria-hidden="true"/>{imageFailed ? <div className="product-story-visual-fallback" role="img" aria-label={`Image unavailable for ${product.name}`}><span aria-hidden="true">{market?.symbol ?? '✧'}</span><small>Image unavailable</small></div> : canOpenImage ? <a className="product-story-visual-link" href={imageSource} target="_blank" rel="noopener noreferrer" aria-label={`View ${product.name} image at full size in a new tab`}><img src={imageSource} alt={`Illustration of ${product.name}`} loading="eager" decoding="async" onError={onImageError}/><span>View full image <span aria-hidden="true">↗</span></span></a> : <img src={imageSource} alt={`Illustration of ${product.name}`} loading="eager" decoding="async" onError={onImageError}/>}</figure>
        </div>
      </div>
    </section>

    <div className="container product-story-body">
      <div className="product-story-main-grid">
        <div className="product-story-editorial">
          <ProductLoreSection product={product}/>
          <section className="product-story-facts" aria-labelledby="product-facts-title"><span className="product-story-section-label">Artifact information</span><h2 id="product-facts-title">Provenance</h2><dl><div><dt>Artifact ID</dt><dd>{product.id}</dd></div><div><dt>Market</dt><dd><Link to={`/markets/${product.market}`}>{market?.name ?? product.market} <span aria-hidden="true">↗</span></Link></dd></div><div><dt>Rarity</dt><dd>{product.rarity}</dd></div><div><dt>Edition</dt><dd>Unique 1/1</dd></div><div><dt>Creator</dt><dd>{staticShowcase ? 'Unavailable' : <Link to={`/creators/${product.creatorId}`}>{creatorName} <span aria-hidden="true">↗</span></Link>}</dd></div><div><dt>Current owner</dt><dd>{staticShowcase ? 'Unavailable' : ownerName}</dd></div></dl></section>
          <section className="product-story-history" aria-labelledby="product-history-title"><span className="product-story-section-label">Ownership</span><h2 id="product-history-title">Journey of this artifact</h2>{staticShowcase ? <p className="product-story-muted">Ownership history requires the live service and is unavailable in this preview.</p> : ownershipLoading ? <p className="product-story-muted" role="status">Loading ownership history…</p> : ownershipError ? <p className="product-story-muted">Ownership history is temporarily unavailable.</p> : ownership.length ? <ol>{ownership.map(event => <li key={event.id}><span className="product-story-history-mark" aria-hidden="true"/><div><strong>{event.fromUserId ? 'Ownership transferred' : 'Artifact created'}</strong><p>{event.fromUserId ? `${data.users.find(user => user.id === event.fromUserId)?.name ?? event.fromUserId} → ` : ''}{data.users.find(user => user.id === event.toUserId)?.name ?? event.toUserId}</p><time dateTime={event.createdAt}>{new Date(event.createdAt).toLocaleDateString()}</time></div></li>)}</ol> : <p className="product-story-muted">No ownership events are recorded yet.</p>}</section>
        </div>

        {staticShowcase ? <aside className="product-story-trade" aria-label="Artifact availability"><div className="product-story-trade-top"><span>Public preview</span><span className="product-story-status">Read only</span></div><div className="product-story-price"><strong>Story preview</strong></div><p className="product-story-hint">Live price, listing status and ownership are unavailable. Purchasing and trading need the Backend.</p><div className="product-story-social-actions"><button type="button" className="product-story-wishlist" disabled={staticWishlist.disabled} aria-pressed={staticWishlist.known ? staticWishlist.saved : undefined} title={staticWishlist.title} onClick={toggleStaticWishlist}>{staticWishlist.saved ? '★ Saved to wishlist' : '☆ Add to wishlist'}</button></div><p className="product-story-hint">{staticUser ? 'Wishlist syncs with your account.' : 'Wishlist is saved in this browser.'} <Link to="/wishlist">View wishlist</Link></p><Link className="product-story-collection" to={`/markets/${product.market}`}>Explore this market <span aria-hidden="true">→</span></Link><p className="product-story-disclaimer">Fictional collectible — Unique 1/1. Dream Coins have no real-world monetary value.</p></aside> : <aside className="product-story-trade" aria-label="Collect this artifact"><div className="product-story-trade-top"><span>{product.listed ? 'Available to collect' : 'Collection status'}</span><span className={`product-story-status${product.listed ? ' is-listed' : ''}`}>{product.listed ? 'Listed' : 'Not For Sale'}</span></div><div className="product-story-price">{product.listed ? <><strong>{product.price.toLocaleString()}</strong><span>Dream Coins</span></> : <strong>Not For Sale</strong>}</div>
          {state === 'available' && <button type="button" className="product-story-buy" disabled={busy} onClick={onBuy}>Acquire this artifact <span aria-hidden="true">→</span></button>}
          {state === 'sign-in' && <Link className="product-story-buy" to="/login">Sign in to collect <span aria-hidden="true">→</span></Link>}
          {state === 'insufficient' && <><button type="button" className="product-story-buy" disabled>Insufficient Dream Coins</button><p className="product-story-hint">Your balance is below the listed price. <Link to="/wallet">View wallet</Link></p></>}
          {state === 'owner' && <><p className="product-story-owned">You Own This Artifact</p><Link className="product-story-collection" to="/collection">View your collection <span aria-hidden="true">→</span></Link></>}
          {state === 'not-listed' && <><button type="button" className="product-story-buy" disabled>Not For Sale</button>{!identity && <p className="product-story-hint"><Link to="/login">Sign in</Link> to save this artifact to your wishlist.</p>}</>}
          <div className="product-story-social-actions"><button type="button" className="product-story-wishlist" disabled={busy} aria-pressed={wished} onClick={() => requireAccount(() => { void result(save(product.id)); })}>{wished ? '♥ In your wishlist' : '♡ Add to wishlist'}</button><button type="button" className="product-story-like" disabled={busy} aria-pressed={liked} onClick={() => requireAccount(() => { void result(like(product.id)); })}>{liked ? '♥ Liked' : '♡ Like'} · {product.likes.length}</button></div>
          <dl className="product-story-trade-facts"><div><dt>Current owner</dt><dd>{ownerName}</dd></div><div><dt>Creator</dt><dd><Link to={`/creators/${product.creatorId}`}>{creatorName} <span aria-hidden="true">↗</span></Link></dd></div>{identity && <div><dt>Available balance</dt><dd><Link to="/wallet">{(current?.balance ?? 0).toLocaleString()} DC</Link></dd></div>}</dl><p className="product-story-disclaimer">Fictional collectible — Unique 1/1. Dream Coins have no real-world monetary value.</p>
          {state === 'owner' && <form className="product-story-owner-form" noValidate onSubmit={onList}><h3>Manage listing</h3><label htmlFor="listing-price">Sale price in DC<input id="listing-price" type="number" inputMode="numeric" min="1" max="1000000" step="1" placeholder={String(product.price || 100)} value={price} onChange={event => setPrice(event.target.value)}/></label><button type="submit" className="product-story-secondary" disabled={busy}>{product.listed ? 'Update price' : 'List for sale'}</button>{product.listed && <button type="button" className="product-story-text-button" disabled={busy} onClick={() => void result(list(product.id, null))}>Keep in collection</button>}</form>}
        </aside>}
      </div>

      <section className="product-story-community" aria-labelledby="product-reviews-title"><div className="product-story-section-head"><div><span className="product-story-section-label">Collector voices</span><h2 id="product-reviews-title">Reviews</h2></div><span>{staticShowcase ? 'Unavailable in preview' : average ? `${average} / 5 · ${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}` : 'No reviews yet'}</span></div>{staticShowcase ? <p className="product-story-muted">Reviews require the live service and are unavailable in this preview.</p> : <div className="product-story-reviews-grid"><div className="product-story-review-list">{reviewCount ? product.reviews.map(item => <article key={item.id}><div><strong>{data.users.find(user => user.id === item.userId)?.name ?? 'Collector'}</strong><span aria-label={`${item.rating} out of 5 stars`}>{'★'.repeat(item.rating)}{'☆'.repeat(5 - item.rating)}</span></div><p>{item.text}</p></article>) : <p className="product-story-muted">No collector has reviewed this artifact yet.</p>}</div>{identity ? <form className="product-story-review-form" noValidate onSubmit={onReview}><h3>Share your thoughts</h3><label htmlFor="product-rating">Your rating<select id="product-rating" value={rating} onChange={event => setRating(Number(event.target.value))}>{[5, 4, 3, 2, 1].map(value => <option key={value} value={value}>{value} / 5</option>)}</select></label><label htmlFor="product-review">Your review<textarea className="resize-none" id="product-review" maxLength={1000} value={reviewText} onChange={event => setReviewText(event.target.value)} placeholder="What makes this artifact remarkable?"/></label><button type="submit" className="product-story-secondary" disabled={busy}>Post review</button></form> : <div className="product-story-review-signin"><p>Sign in to share a review.</p><Link to="/login">Sign in <span aria-hidden="true">→</span></Link></div>}</div>}</section>
      {!staticShowcase && <div className="product-story-report"><button type="button" className="product-story-text-button" aria-expanded={showReport} onClick={() => requireAccount(() => setShowReport(value => !value))}>{showReport ? 'Close report' : 'Report this artifact'}</button>{showReport && <form noValidate onSubmit={onReport}><label htmlFor="report-reason">Why are you reporting this artifact?<textarea className="resize-none" id="report-reason" maxLength={1000} value={reason} onChange={event => setReason(event.target.value)}/></label><button type="submit" className="product-story-secondary" disabled={busy}>Send report</button></form>}</div>}
      {related.length > 0 && <section className="product-story-related" aria-labelledby="product-related-title"><div className="product-story-section-head"><div><span className="product-story-section-label">Continue exploring</span><h2 id="product-related-title">More from {market?.name ?? product.market}</h2></div><Link to={`/markets/${product.market}`}>View the market <span aria-hidden="true">→</span></Link></div><div className="product-story-related-grid">{related.map(item => <ProductCard key={item.id} product={item}/>)}</div></section>}
    </div>
  </div>;
}
