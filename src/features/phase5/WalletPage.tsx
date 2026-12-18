import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useShop } from '../../store/useShop';
import { EmptyState } from '../../components/EmptyState';

const kindLabel = (kind: string) => kind.replaceAll('_', ' ').toLowerCase();
export function WalletPage() {
  const data = useShop(state => state.data);
  const identity = useShop(state => state.identity);
  const entries = useShop(state => state.walletEntries);
  const current = data.users.find(user => user.id === data.currentUserId);
  const [kind, setKind] = useState('all');
  const [period, setPeriod] = useState('all');
  const kinds = useMemo(() => [...new Set(entries.map(row => row.kind))].sort(), [entries]);
  const filtered = entries.filter(row => {
    if (kind !== 'all' && row.kind !== kind) return false;
    if (period === 'all') return true;
    const date = new Date(row.createdAt).getTime();
    return Number.isFinite(date) && date >= Date.now() - Number(period) * 86400000;
  });
  return <section className="phase5-page" aria-labelledby="wallet-title">
    <div className="phase5-heading"><span className="overline">Your account</span><h1 id="wallet-title">Wallet</h1><p>Your Dream Coin balance and recorded transactions.</p></div>
    <div className="phase5-balance"><span className="phase5-coin" aria-hidden="true">✦</span><div><span>Dream Coin Balance</span><strong>{current?.balance.toLocaleString()} <small>DC</small></strong></div></div>
    {identity && !identity.emailVerified && <p className="phase5-note" role="status">Verify your email to receive your initial Dream Coins. <Link to="/profile">Request a verification link in your profile.</Link></p>}
    <div className="phase5-note">Dream Coin is fictional credit. It cannot be bought, withdrawn, or exchanged for money. Transfers are unavailable because the Backend has no transfer API.</div>
    <section className="phase5-panel" aria-labelledby="wallet-history"><div className="phase5-panel-header"><div><span className="overline">Ledger</span><h2 id="wallet-history">Transaction History</h2></div><span className="phase5-count">{filtered.length} of {entries.length}</span></div>
      <div className="phase5-filters"><label>Transaction type<select value={kind} onChange={event => setKind(event.target.value)}><option value="all">All types</option>{kinds.map(value => <option key={value} value={value}>{kindLabel(value)}</option>)}</select></label><label>Time period<select value={period} onChange={event => setPeriod(event.target.value)}><option value="all">All time</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label></div>
      {filtered.length ? <div className="phase5-ledger" role="list">{filtered.map(entry => { const purchase = data.transactions.find(row => row.id === entry.purchaseId); const product = data.products.find(row => row.id === purchase?.productId); return <article role="listitem" key={entry.id}><div className="phase5-ledger-main"><span className="phase5-ledger-icon" aria-hidden="true">✧</span><div><strong>{product ? <Link to={`/products/${product.id}`}>{product.name}</Link> : kindLabel(entry.kind)}</strong><span>{kindLabel(entry.kind)} · {new Date(entry.createdAt).toLocaleString()}</span>{entry.reason && <small>{entry.reason}</small>}</div></div><div className="phase5-ledger-amount"><strong className={entry.delta < 0 ? 'negative' : 'positive'}>{entry.delta > 0 ? '+' : ''}{entry.delta.toLocaleString()} DC</strong><span>Recorded</span></div></article>; })}</div> : <EmptyState title={entries.length ? 'No matching transactions' : 'No transactions yet'} text={entries.length ? 'Try another type or time period.' : 'Recorded wallet activity will appear here.'}/>}
      <p className="phase5-footnote">Only persisted ledger entries are shown. The API does not expose pending transaction status.</p>
    </section>
  </section>;
}
