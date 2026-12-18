import { Link } from 'react-router-dom';
import { HomeArtifactCard } from '../components/HomeArtifactCard';
import { useShop } from '../store/useShop';
import type { MarketId, Product, User } from '../types';
import { staticShowcase } from '../config/staticShowcase';

const portalCopy: Record<MarketId, string> = {
  fantasy: 'Mythical creations for real life',
  historical: 'Timeless treasures reborn',
  space: 'Beyond borders into possibility',
  future: "Tomorrow's ideas today",
};
const homeMarketOrder: MarketId[] = ['fantasy', 'historical', 'space', 'future'];

export function HomePage() {
  const products = useShop(state => state.data.products);
  const users = useShop(state => state.data.users);
  const rankings = useShop(state => state.rankings);
  const markets = useShop(state => state.markets);
  const orderedMarkets = homeMarketOrder.map(id => markets.find(market => market.id === id)).filter((market): market is NonNullable<typeof market> => Boolean(market));
  const featured = orderedMarkets.map(market => products.find(product => product.market === market.id && product.listed) ?? products.find(product => product.market === market.id)).filter((product): product is Product => Boolean(product));
  const trending = staticShowcase ? products.filter(product => !featured.some(item => item.id === product.id)).slice(0, 4) : rankings.length ? rankings : [...products].sort((a, b) => b.likes.length - a.likes.length).slice(0, 4);
  const creators = [...new Set(products.map(product => product.creatorId))].map(id => users.find(user => user.id === id)).filter((user): user is User => Boolean(user));
  const leadingCreator = creators[0];

  return <div className="home-page">
    <section className="home-grand-hero" aria-labelledby="home-title">
      <div className="home-hero-art" aria-hidden="true"/>
      <div id="worlds" className="home-portal-grid">
        {orderedMarkets.map(market => <Link key={market.id} className={`home-portal home-portal--${market.id}`} to={`/markets/${market.id}`} aria-label={`Explore ${market.name}`}>
          <span className="home-portal-emblem" aria-hidden="true">{market.symbol}</span>
          <span className="home-portal-content"><strong>{market.name}</strong><small>{portalCopy[market.id]}</small><span className="home-portal-button">Explore <span aria-hidden="true">→</span></span></span>
        </Link>)}
        <div className="home-central-gateway" aria-hidden="true"/>
      </div>
      <div className="home-hero-copy"><span className="home-eyebrow">Four worlds. Infinite possibilities.</span><h1 id="home-title">Discover<br/>Impossible Ideas</h1><p>A marketplace beyond time, beyond space,<br className="home-wide-break"/> beyond imagination.</p><Link className="home-enter-button" to="/markets/fantasy">Enter the Impossible Shop <span aria-hidden="true">→</span></Link></div>
      <div className="home-hero-floor" aria-hidden="true"/>
    </section>

    <section id="featured" className="home-featured home-content" aria-labelledby="featured-title">
      <div className="home-section-heading"><div><h2 id="featured-title">Featured Creations</h2><p>Extraordinary items from across the four worlds.</p></div><a href="#worlds">Explore all four markets <span aria-hidden="true">→</span></a></div>
      {featured.length ? <div className="home-featured-grid">{featured.map(product => <HomeArtifactCard key={product.id} product={product} variant="featured"/>)}</div> : <div className="home-home-empty">No creations are available yet. Explore the portals above to check each market.</div>}
    </section>

    <div className="home-lower home-content">
      <section className="home-trending" aria-labelledby="trending-title"><div className="home-section-heading"><div><h2 id="trending-title"><span aria-hidden="true">✦</span> {staticShowcase ? 'More Creations' : 'Trending Creations'}</h2><p>{staticShowcase ? 'More discoveries from the four worlds.' : trending.some(product => product.likes.length > 0) ? 'The most liked creations right now.' : 'More discoveries from the four worlds.'}</p></div></div>{trending.length ? <div className="home-trending-grid">{trending.slice(0, 4).map(product => <HomeArtifactCard key={product.id} product={product} variant="trending"/>)}</div> : <div className="home-home-empty">More creations will appear here soon.</div>}</section>
      <section id="community" className="home-community" aria-labelledby="community-title"><div id="about" className="home-community-art" aria-hidden="true"/><div className="home-community-content"><span className="home-eyebrow">The makers behind the magic</span><h2 id="community-title">A Growing Community<br/>of Dreamers</h2>{!staticShowcase && <div className="home-creator-avatars" aria-label="Featured creators">{creators.slice(0, 4).map(creator => <Link key={creator.id} to={`/creators/${creator.id}`} title={creator.name} aria-label={`View ${creator.name}'s creations`}>{creator.name.slice(0, 1).toUpperCase()}</Link>)}</div>}<p>{staticShowcase ? 'Explore approved ideas from our community creators.' : 'Meet the people imagining artifacts from worlds beyond our own.'}</p><Link className="home-community-button" to={staticShowcase ? '/community' : leadingCreator ? `/creators/${leadingCreator.id}` : '/register'}>{staticShowcase ? 'Explore community ideas' : leadingCreator ? 'Meet a Creator' : 'Join the Journey'} <span aria-hidden="true">→</span></Link></div></section>
    </div>
  </div>;
}
