import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from './Feedback';
import type { Product } from '../types';
import { nextProductImageFallback, productThumbnailFor } from '../data/productArtwork';
import { staticShowcase } from '../config/staticShowcase';
import { useWishlistItem } from '../features/wishlist/useWishlistItem';

type Props = { product: Product; variant: 'featured' | 'trending' };

export function HomeArtifactCard({ product, variant }: Props) {
  const navigate = useNavigate();
  const { result, notify } = useFeedback();
  const staticWishlist = useWishlistItem(product.id);
  const identity = useShop(state => state.identity);
  const data = useShop(state => state.data);
  const markets = useShop(state => state.markets);
  const busy = useShop(state => state.busy);
  const toggleWishlist = useShop(state => state.wishlist);
  const toggleLike = useShop(state => state.like);
  const saved = data.users.find(user => user.id === identity?.id)?.wishlist.includes(product.id) ?? false;
  const liked = product.likes.includes('self');
  const market = markets.find(item => item.id === product.market);
  const act = (action: () => ReturnType<typeof toggleLike>) => {
    if (!identity) { navigate('/login'); return; }
    void result(action());
  };
  const toggleStaticWishlist = () => { void staticWishlist.toggle().then(outcome => { if (!outcome.ok) notify(outcome.message, true); }); };

  return <article className={`home-artifact home-artifact--${variant} tone-${product.market}`}>
    <Link className="home-artifact-image" to={`/products/${product.id}`} aria-label={`View ${product.name}`}><img src={productThumbnailFor(product.id, product.image)} alt={`Illustration of ${product.name}`} loading="lazy" decoding="async" onError={event => { const next = nextProductImageFallback(event.currentTarget.src, product.id, product.market); if (next) event.currentTarget.src = next; else event.currentTarget.removeAttribute('src'); }}/></Link>
    <div className="home-artifact-copy">
      {variant === 'featured' && <span className="home-artifact-market">{market?.shortName ?? product.market}</span>}
      <Link className="home-artifact-title" to={`/products/${product.id}`}>{product.name}</Link>
      {variant === 'featured' ? <><p>{product.description}</p><span className="home-artifact-price"><span aria-hidden="true">✦</span>{staticShowcase ? 'Read the story' : product.listed ? `${product.price.toLocaleString()} DC` : 'Not for sale'}</span></> : <small>{staticShowcase ? 'Explore this artifact' : `${product.likes.length.toLocaleString()} ${product.likes.length === 1 ? 'like' : 'likes'}`}</small>}
    </div>
    {staticShowcase ? <button className="home-artifact-action" type="button" disabled={staticWishlist.disabled} aria-pressed={staticWishlist.known ? staticWishlist.saved : undefined} aria-label={(staticWishlist.saved ? 'Remove from' : 'Add to') + ' wishlist: ' + product.name} title={staticWishlist.title} onClick={toggleStaticWishlist}>{staticWishlist.saved ? '★' : '☆'}</button> : <button className="home-artifact-action" type="button" disabled={busy} aria-pressed={variant === 'featured' ? saved : liked} aria-label={`${variant === 'featured' ? saved ? 'Remove from wishlist' : 'Add to wishlist' : liked ? 'Unlike' : 'Like'} ${product.name}`} title={variant === 'featured' ? 'Wishlist' : 'Like'} onClick={() => act(() => variant === 'featured' ? toggleWishlist(product.id) : toggleLike(product.id))}>{variant === 'featured' ? saved ? '★' : '☆' : liked ? '♥' : '♡'}</button>}
  </article>;
}
