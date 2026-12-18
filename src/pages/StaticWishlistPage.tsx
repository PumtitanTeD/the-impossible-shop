import { EmptyState } from '../components/EmptyState';
import { ProductCard } from '../components/ProductCard';
import { staticProducts } from '../data/staticCatalog';
import { useLocalFavorites } from '../store/useLocalFavorites';
import { useStaticAuth } from '../store/useStaticAuth';
import { useAccountWishlist } from '../store/useAccountWishlist';

export function StaticWishlistPage() {
  const user = useStaticAuth(state => state.user);
  const authReady = useStaticAuth(state => state.ready);
  const localIds = useLocalFavorites(state => state.ids);
  const accountUserId = useAccountWishlist(state => state.userId);
  const accountIds = useAccountWishlist(state => state.ids);
  const status = useAccountWishlist(state => state.status);
  const error = useAccountWishlist(state => state.error);
  const syncUser = useAccountWishlist(state => state.syncUser);
  const ids = user ? accountUserId === user.id && status === 'ready' ? accountIds : [] : localIds;
  const saved = staticProducts.filter(product => ids.includes(product.id));

  return <div className="container inner-page">
    <div className="page-title"><span className="overline">Saved discoveries</span><h1>Wishlist</h1><p>{user ? 'Your saved artifacts are synced with your account.' : 'Artifacts you save are kept in this browser. Sign in to sync them across devices.'}</p></div>
    {!authReady || user && (accountUserId !== user.id || status === 'loading') ? <p role="status">Loading your wishlist…</p>
      : user && status === 'error' ? <div role="alert"><p>{error}</p><button className="button button-primary" type="button" onClick={() => void syncUser(user.id, true)}>Retry sync</button></div>
      : saved.length ? <div className="product-grid static-wishlist-grid" aria-label="Saved artifacts">{saved.map(product => <ProductCard key={product.id} product={product}/>)}</div>
      : <EmptyState title="Nothing saved yet" text="Save an artifact from the home page, a market, or its story to find it here." href="/markets/fantasy" action="Explore artifacts"/>}
  </div>;
}
