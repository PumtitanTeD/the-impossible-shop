import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { MarketId, Product, Rarity } from '../../types';
import { useShop } from '../../store/useShop';
import { useFeedback } from '../../components/Feedback';
import { nextProductImageFallback, productThumbnailFor } from '../../data/productArtwork';
import { filterAccountProducts } from './accountCatalog';
import type { AccountSort, ListingFilter } from './accountCatalog';

const rarityValues: Rarity[] = ['Mythic', 'Legendary', 'Rare', 'Uncommon'];

function AccountArtifactCard({ product, kind, ownerName, onRemove, busy }: { product: Product; kind: 'collection' | 'wishlist'; ownerName: string; onRemove: () => void; busy: boolean }) {
  const [image, setImage] = useState(() => productThumbnailFor(product.id, product.image));
  const [imageFailed, setImageFailed] = useState(false);
  const imageError = () => {
    const next = nextProductImageFallback(image, product.id, product.market);
    if (next && next !== image) setImage(next);
    else setImageFailed(true);
  };

  return <article className={`account-artifact-card tone-${product.market}`}>
    <Link className="account-artifact-image" to={`/products/${product.id}`} aria-label={`View ${product.name}`}>
      {imageFailed ? <span className="account-artifact-image-fallback">Image unavailable</span> : <img src={image} alt={`Illustration of ${product.name}`} loading="lazy" onError={imageError}/>}
      <span className={`account-listing-badge${product.listed ? ' is-listed' : ''}`}>{product.listed ? 'Listed' : 'Not for sale'}</span>
    </Link>
    <div className="account-artifact-content"><div className="account-artifact-meta"><span>{product.market}</span><span>{product.id}</span></div><h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3><div className="account-artifact-tags"><span>{product.rarity}</span><span>Unique 1/1</span></div><p className="account-artifact-owner">{kind === 'collection' ? 'Owned by you' : `Owned by ${ownerName}`}</p><div className="account-artifact-bottom"><strong>{product.listed ? `${product.price.toLocaleString()} DC` : 'Not listed'}</strong><Link to={`/products/${product.id}`}>View details <span aria-hidden="true">→</span></Link></div>
      <div className="account-artifact-actions">{kind === 'collection' ? <Link to={`/products/${product.id}`}>{product.listed ? 'Manage listing' : 'List for sale'}</Link> : <button type="button" disabled={busy} onClick={onRemove}>Remove from wishlist</button>}</div>
    </div>
  </article>;
}

export function AccountGallery({ kind, products }: { kind: 'collection' | 'wishlist'; products: Product[] }) {
  const markets = useShop(state => state.markets);
  const data = useShop(state => state.data);
  const wishlist = useShop(state => state.wishlist);
  const busy = useShop(state => state.busy);
  const { result } = useFeedback();
  const [query, setQuery] = useState('');
  const [market, setMarket] = useState<MarketId | 'all'>('all');
  const [rarity, setRarity] = useState<Rarity | 'all'>('all');
  const [listing, setListing] = useState<ListingFilter>('all');
  const [sort, setSort] = useState<AccountSort>('name');
  const filtered = filterAccountProducts(products, { query, market, rarity, listing, sort });
  const listedCount = products.filter(product => product.listed).length;
  const isCollection = kind === 'collection';
  const clearFilters = () => { setQuery(''); setMarket('all'); setRarity('all'); setListing('all'); setSort('name'); };

  return <div className="account-page account-gallery-page">
    <div className="account-gallery-hero"><div className="account-breadcrumb">Account <span aria-hidden="true">/</span> {isCollection ? 'My collection' : 'Wishlist'}</div><span className="account-eyebrow">{isCollection ? 'Your private archive' : 'Saved discoveries'}</span><h1>{isCollection ? 'My collection' : 'Wishlist'}</h1><p>{isCollection ? 'Every artifact you own, gathered in one place.' : 'Keep the impossible things you want to revisit close at hand.'}</p></div>
    <div className="account-gallery-summary"><div><strong>{products.length}</strong><span>{isCollection ? 'Owned artifacts' : 'Wishlist items'}</span></div><div><strong>{listedCount}</strong><span>Currently listed</span></div><div><strong>{new Set(products.map(product => product.market)).size}</strong><span>Markets represented</span></div></div>
    {products.length ? <>
      <div className="account-gallery-controls"><div className="account-market-filters" role="group" aria-label="Filter by market"><button type="button" aria-pressed={market === 'all'} onClick={() => setMarket('all')}>All markets</button>{markets.map(item => <button key={item.id} type="button" aria-pressed={market === item.id} onClick={() => setMarket(item.id)}>{item.shortName || item.name}</button>)}</div>
        <div className={`account-filter-fields${isCollection ? ' account-filter-fields--collection' : ''}`}><label htmlFor="account-search">Search artifacts<input id="account-search" type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or Product ID"/></label><label htmlFor="account-rarity">Rarity<select id="account-rarity" value={rarity} onChange={event => setRarity(event.target.value as Rarity | 'all')}><option value="all">All rarities</option>{rarityValues.filter(value => products.some(product => product.rarity === value)).map(value => <option key={value} value={value}>{value}</option>)}</select></label>{!isCollection && <label htmlFor="account-listing">Status<select id="account-listing" value={listing} onChange={event => setListing(event.target.value as ListingFilter)}><option value="all">All statuses</option><option value="listed">Listed</option><option value="unlisted">Not for sale</option></select></label>}<label htmlFor="account-sort">Sort by<select id="account-sort" value={sort} onChange={event => setSort(event.target.value as AccountSort)}><option value="name">Name</option><option value="price">Listed price (DC)</option><option value="rarity">Rarity</option></select></label></div>
      </div>
      <div className="account-results-heading"><h2>{filtered.length} {filtered.length === 1 ? 'artifact' : 'artifacts'}</h2><span>{isCollection ? 'Owned by you' : 'Saved to your wishlist'}</span></div>
      {filtered.length ? <div className="account-artifact-grid">{filtered.map(product => <AccountArtifactCard key={product.id} product={product} kind={kind} ownerName={data.users.find(user => user.id === product.ownerId)?.name ?? product.ownerId} busy={busy} onRemove={() => void result(wishlist(product.id))}/>)}</div> : <div className="account-inline-empty"><h3>No matching artifacts</h3><p>Try another name, market, rarity or status.</p><button type="button" onClick={clearFilters}>Clear filters</button></div>}
    </> : <div className="account-inline-empty account-gallery-empty"><h2>{isCollection ? 'Your gallery is waiting' : 'Nothing saved yet'}</h2><p>{isCollection ? 'Explore the four markets and find your first artifact.' : 'Save an artifact from a market or product page to see it here.'}</p><Link to="/markets/fantasy">Explore markets <span aria-hidden="true">→</span></Link></div>}
  </div>;
}
