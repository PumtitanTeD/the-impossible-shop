import { Link, useNavigate } from 'react-router-dom';
import { useShop } from '../store/useShop';
import { useFeedback } from './Feedback';
import type { Product } from '../types';
import { nextProductImageFallback, productThumbnailFor } from '../data/productArtwork';
import { staticShowcase } from '../config/staticShowcase';
import { useWishlistItem } from '../features/wishlist/useWishlistItem';

export function ProductCard({ product }: { product: Product }) {
  const identity = useShop(s => s.identity); const markets = useShop(s => s.markets); const navigate = useNavigate();
  const data = useShop(s => s.data);
  const wishlist = data.users.find(u => u.id === data.currentUserId)?.wishlist;
  const like = useShop(s => s.like); const save = useShop(s => s.wishlist);
  const { result, notify } = useFeedback();
  const staticWishlist = useWishlistItem(product.id);
  const market = markets.find(m => m.id === product.market)!;
  const act = (operation: () => Promise<unknown>) => { if (!identity) { navigate('/login'); return; } void operation(); };
  const toggleStaticWishlist = () => { void staticWishlist.toggle().then(outcome => { if (!outcome.ok) notify(outcome.message, true); }); };
  return <article className={`product-card tone-${product.market}`}><Link className="product-image" to={`/products/${product.id}`}><img src={productThumbnailFor(product.id, product.image)} alt={`Illustration of ${product.name}`} loading="lazy" decoding="async" onError={event => { const next = nextProductImageFallback(event.currentTarget.src, product.id, product.market); if (next) event.currentTarget.src = next; else event.currentTarget.removeAttribute('src'); }}/><span className="rarity">{product.rarity}</span></Link><div className="product-info"><div className="product-meta"><span>{market?.shortName ?? product.market}</span><span>{product.id}</span></div><Link className="product-title" to={`/products/${product.id}`}>{product.name}</Link><p>{product.description}</p><div className="product-bottom"><span className="price">{staticShowcase ? 'Story preview' : product.listed ? `${product.price.toLocaleString()} DC` : 'Not for sale'}</span><div className="card-actions">{staticShowcase ? <button type="button" disabled={staticWishlist.disabled} aria-label={(staticWishlist.saved ? 'Remove from' : 'Add to') + ' wishlist: ' + product.name} aria-pressed={staticWishlist.known ? staticWishlist.saved : undefined} title={staticWishlist.title} onClick={toggleStaticWishlist}>{staticWishlist.saved ? '★' : '☆'}</button> : <><button aria-label={`${product.likes.includes('self') ? 'Unlike' : 'Like'} ${product.name}`} aria-pressed={product.likes.includes('self')} title="Like" onClick={() => act(() => result(like(product.id)))}>{product.likes.includes('self') ? '♥' : '♡'} <small>{product.likes.length}</small></button><button aria-label={`${wishlist?.includes(product.id) ? 'Remove from' : 'Add to'} wishlist: ${product.name}`} aria-pressed={wishlist?.includes(product.id) ?? false} title="Wishlist" onClick={() => act(() => result(save(product.id)))}>{wishlist?.includes(product.id) ? '★' : '☆'}</button></>}</div></div></div></article>;
}
