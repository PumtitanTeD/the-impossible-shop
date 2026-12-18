import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useFeedback } from '../../components/Feedback';
import { EmptyState } from '../../components/EmptyState';
import { useShop } from '../../store/useShop';
import type { Product } from '../../types';
import { tradeView } from '../product/tradeView';
import { moveTabFocus } from './tabKeys';

function ArtifactRow({ product, children }: { product: Product; children?: React.ReactNode }) {
  return <article className="phase5-artifact-row"><Link className="phase5-artifact-image" to={`/products/${product.id}`}><img src={product.image} alt={product.name}/></Link><div className="phase5-artifact-copy"><span className="overline">{product.id} · {product.market}</span><h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3><span className="phase5-rarity">{product.rarity}</span><strong>{product.listed ? `${product.price.toLocaleString()} DC` : 'Not listed'}</strong></div>{children && <div className="phase5-artifact-actions">{children}</div>}</article>;
}

export function TradingPage() {
  const data = useShop(state => state.data);
  const markets = useShop(state => state.markets);
  const identity = useShop(state => state.identity);
  const busy = useShop(state => state.busy);
  const list = useShop(state => state.list);
  const buy = useShop(state => state.buy);
  const refresh = useShop(state => state.refresh);
  const { result, confirm, notify } = useFeedback();
  const [tab, setTab] = useState<'market' | 'mine' | 'history'>('market');
  const [market, setMarket] = useState('all');
  const [rarity, setRarity] = useState('all');
  const [sort, setSort] = useState('name');
  const [editing, setEditing] = useState<string | null>(null);
  const [price, setPrice] = useState('');
  const [priceError, setPriceError] = useState('');
  const current = data.users.find(user => user.id === identity?.id);
  const marketRows = data.products.filter(product => product.listed && product.ownerId !== identity?.id && (market === 'all' || product.market === market) && (rarity === 'all' || product.rarity === rarity)).sort((a, b) => sort === 'price_asc' ? a.price - b.price : sort === 'price_desc' ? b.price - a.price : a.name.localeCompare(b.name));
  const owned = data.products.filter(product => product.ownerId === identity?.id).sort((a, b) => Number(b.listed) - Number(a.listed) || a.name.localeCompare(b.name));
  const history = data.transactions.filter(row => row.buyerId === identity?.id || row.sellerId === identity?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const startEdit = (product: Product) => { setEditing(product.id); setPrice(product.listed ? String(product.price) : ''); setPriceError(''); };
  const savePrice = async (product: Product) => {
    const amount = Number(price);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > 1_000_000) { setPriceError('Enter a whole number from 1 to 1,000,000 DC.'); return; }
    if (product.ownerId !== identity?.id) { setPriceError('Only the current owner can list this artifact.'); return; }
    setPriceError('');
    if (await result(list(product.id, amount))) setEditing(null);
  };
  const purchase = (product: Product) => {
    if (tradeView(product, identity?.id, current?.balance) !== 'available') return;
    confirm('Confirm artifact purchase', `Buy ${product.name} for ${product.price.toLocaleString()} DC? The Backend will verify its current listing, ownership, and your balance before completing the purchase.`, () => { void result(buy(product.id)); });
  };
  return <section className="phase5-page" aria-labelledby="trading-title"><div className="phase5-heading"><span className="overline">One of one artifacts</span><h1 id="trading-title">Trading &amp; Resell</h1><p>Explore live listings and manage the artifacts you own.</p></div>
    {identity && !identity.emailVerified && <p className="phase5-note" role="status">Verify your email before buying or managing listings. <Link to="/profile">Request a verification link in your profile.</Link></p>}
    <div className="phase5-tabs" role="tablist" aria-label="Trading sections" onKeyDown={moveTabFocus}>{([['market', 'Browse Market'], ['mine', 'My Listings'], ['history', 'Trading History']] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)}>{label}</button>)}</div>
    {tab === 'market' && <section role="tabpanel" aria-label="Browse Market"><div className="phase5-filters phase5-filters--trading"><label>Market<select value={market} onChange={event => setMarket(event.target.value)}><option value="all">All markets</option>{markets.map(row => <option key={row.id} value={row.id}>{row.name}</option>)}</select></label><label>Rarity<select value={rarity} onChange={event => setRarity(event.target.value)}><option value="all">All rarities</option>{['Uncommon', 'Rare', 'Legendary', 'Mythic'].map(value => <option key={value}>{value}</option>)}</select></label><label>Sort<select value={sort} onChange={event => setSort(event.target.value)}><option value="name">Name</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label></div><div className="phase5-section-line"><h2>Marketplace Listings</h2><span>{marketRows.length} available</span></div>{marketRows.length ? <div className="phase5-row-list">{marketRows.map(product => <ArtifactRow key={product.id} product={product}><button className="button button-primary" type="button" disabled={busy || tradeView(product, identity?.id, current?.balance) !== 'available'} onClick={() => purchase(product)}>{tradeView(product, identity?.id, current?.balance) === 'insufficient' ? 'Insufficient DC' : 'Purchase'}</button></ArtifactRow>)}</div> : <EmptyState title="No live listings" text="Try another market or rarity, or come back later."/>}</section>}
    {tab === 'mine' && <section role="tabpanel" aria-label="My Listings"><div className="phase5-section-line"><h2>My Listings</h2><span>{owned.filter(product => product.listed).length} active · {owned.length} owned</span></div>{owned.length ? <div className="phase5-row-list">{owned.map(product => <ArtifactRow key={product.id} product={product}>{editing === product.id ? <form onSubmit={event => { event.preventDefault(); void savePrice(product); }}><label>Listing price (DC)<input type="number" min="1" max="1000000" step="1" required value={price} onChange={event => setPrice(event.target.value)}/></label>{priceError && <p role="alert" className="phase5-error">{priceError}</p>}<div className="phase5-actions"><button type="submit" className="button button-primary" disabled={busy}>Save price</button><button type="button" className="button button-quiet" onClick={() => setEditing(null)}>Close</button></div></form> : <><button type="button" className="button button-quiet" disabled={busy} onClick={() => startEdit(product)}>{product.listed ? 'Edit price' : 'List for sale'}</button>{product.listed && <button type="button" className="button button-danger" disabled={busy} onClick={() => confirm('Cancel listing', `Remove ${product.name} from the marketplace?`, () => { void result(list(product.id, null)); })}>Cancel listing</button>}</>}</ArtifactRow>)}</div> : <EmptyState title="No owned artifacts" text="Artifacts you own will be available to list here." href="/markets/fantasy" action="Browse markets"/>}</section>}
    {tab === 'history' && <section role="tabpanel" aria-label="Trading History"><div className="phase5-section-line"><h2>Trading History</h2><span>{history.length} purchases and sales</span></div>{history.length ? <div className="phase5-row-list">{history.map(row => { const product = data.products.find(item => item.id === row.productId); const sale = row.sellerId === identity?.id; return <article className="phase5-history-row" key={row.id}><div><strong>{product ? <Link to={`/products/${product.id}`}>{product.name}</Link> : row.productId}</strong><span>{sale ? 'Sold' : 'Purchased'} · {new Date(row.createdAt).toLocaleString()}</span></div><strong className={sale ? 'positive' : 'negative'}>{sale ? '+' : '−'}{row.price.toLocaleString()} DC</strong></article>; })}</div> : <EmptyState title="No trades yet" text="Completed purchases and sales will appear here."/>}</section>}
    <button className="phase5-refresh" type="button" disabled={busy} onClick={() => { void refresh().catch(error => notify(error instanceof Error ? error.message : 'Could not refresh listings.', true)); }}>Refresh from Backend</button>
  </section>;
}
