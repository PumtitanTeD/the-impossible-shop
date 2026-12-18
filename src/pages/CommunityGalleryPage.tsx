import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { communityError, communityMarkets, filterCommunity, type PublicSubmission } from '../features/community/communityModel';
import { isCommunityAdmin, readPublicSubmission, readPublicSubmissions } from '../services/communityRepository';
import { useStaticAuth } from '../store/useStaticAuth';
import { CommunityEngagement, CommunityLikeButton } from '../features/community/CommunityEngagement';
import type { SubmissionExtras } from '../features/community/engagementModel';
import { readSubmissionExtras } from '../services/communityEngagementRepository';
import type { MarketId } from '../types';

const marketNames = { future: 'Future Market', historical: 'Historical Market', fantasy: 'Fantasy Market', space: 'Space Market' };

export function CommunityGalleryPage() {
  const userId = useStaticAuth(state => state.user?.id);
  return <CommunityGalleryView key={userId ?? 'guest'}/>;
}

function CommunityGalleryView() {
  const [rows, setRows] = useState<PublicSubmission[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  const marketParam = params.get('market');
  const market = communityMarkets.includes(marketParam as MarketId) ? marketParam as MarketId : 'all';
  const [draftQuery, setDraftQuery] = useState(query);
  const user = useStaticAuth(state => state.user);
  const [adminUserId, setAdminUserId] = useState<string | null>(null);
  const [extras, setExtras] = useState<SubmissionExtras[]>([]);
  const [engagementError, setEngagementError] = useState('');

  const refresh = () => { setLoading(true); setError(''); void readPublicSubmissions().then(setRows).catch(reason => setError(communityError(reason))).finally(() => setLoading(false)); };
  useEffect(() => { refresh(); }, []);
  const refreshExtras = () => { const identity = user?.id; setEngagementError(''); void readSubmissionExtras().then(items => { if (useStaticAuth.getState().user?.id === identity) setExtras(items); }).catch(reason => { if (useStaticAuth.getState().user?.id === identity) setEngagementError(communityError(reason)); }); };
  useEffect(() => { setExtras([]); refreshExtras(); }, [user?.id]);
  useEffect(() => setDraftQuery(query), [query]);
  useEffect(() => {
    setAdminUserId(null);
    if (!user) return;
    let active = true;
    void isCommunityAdmin().then(allowed => { if (active && allowed && useStaticAuth.getState().user?.id === user.id) setAdminUserId(user.id); }).catch(() => {});
    return () => { active = false; };
  }, [user?.id]);
  const filtered = filterCommunity(rows, query, market);
  const update = (key: string, value: string) => { const next = new URLSearchParams(params); if (value && value !== 'all') next.set(key, value); else next.delete(key); setParams(next); };
  const search = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); update('q', draftQuery.trim()); };

  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Community ideas</span><h1>Community gallery</h1><p>Explore member concepts approved for public display. These are community submissions, separate from the 20 official artifacts.</p></div>
    <nav className="community-links" aria-label="Community navigation"><Link to="/search">Official artifacts</Link><Link to="/creators">Discover creators</Link><Link to="/submit">Submit an idea</Link>{user && <><Link to="/following">Following</Link><Link to="/my-submissions">My submissions</Link></>}{adminUserId === user?.id && <Link to="/community/moderation">Review queue</Link>}</nav>
    <div className="community-controls"><form role="search" onSubmit={search}><label htmlFor="community-query">Search product name</label><div className="community-search-row"><input id="community-query" type="search" value={draftQuery} onChange={event => setDraftQuery(event.target.value)} placeholder="Find an idea"/><button type="submit">Search</button></div></form><label htmlFor="community-market">Market<select id="community-market" value={market} onChange={event => update('market', event.target.value)}><option value="all">All markets</option>{communityMarkets.map(id => <option key={id} value={id}>{marketNames[id]}</option>)}</select></label></div>
    <div className="community-result-line"><span role="status">{loading ? 'Loading community ideas…' : `${filtered.length} ${filtered.length === 1 ? 'idea' : 'ideas'} found`}</span>{(query || market !== 'all') && <button type="button" onClick={() => { setDraftQuery(''); setParams({}); }}>Reset filters</button>}</div>
    {engagementError && <p className="community-note" role="status">Creator and like features are unavailable until setup is complete.</p>}
    {loading ? <p role="status">Loading approved ideas…</p> : error ? <div className="community-error" role="alert">{error} <button type="button" onClick={refresh}>Try again</button></div> : filtered.length ? <div className="community-list">{filtered.map(item => { const extra = extras.find(value => value.submission_id === item.id); return <article className="community-card" key={item.id}><div className="community-card-top"><span className="community-status community-status--approved">Community concept</span><span>{marketNames[item.market]}</span></div><h2><Link to={`/community/${item.id}`}>{item.name}</Link></h2><p>{item.description}</p><small>By {extra?.creator_id ? <Link to={`/creators/${extra.creator_id}`}>{extra.creator_name}</Link> : 'Community Creator'}</small><CommunityLikeButton key={`${user?.id ?? 'guest'}:${item.id}`} submissionId={item.id} extras={extra} onChange={refreshExtras}/><Link className="community-card-link" to={`/community/${item.id}`}>Read the story <span aria-hidden="true">→</span></Link></article>; })}</div> : <div className="community-panel"><h2>No approved ideas found</h2><p>{rows.length ? 'Try another name or market.' : 'Approved community ideas will appear here after review.'}</p><Link to="/submit">Share your own idea</Link></div>}
  </div>;
}

export function CommunityDetailPage() {
  const userId = useStaticAuth(state => state.user?.id);
  return <CommunityDetailView key={userId ?? 'guest'}/>;
}

function CommunityDetailView() {
  const { submissionId } = useParams();
  const [row, setRow] = useState<PublicSubmission | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const userId = useStaticAuth(state => state.user?.id);
  const [extra, setExtra] = useState<SubmissionExtras>();
  useEffect(() => {
    let active = true;
    setLoading(true); setRow(null); setError('');
    if (submissionId) void readPublicSubmission(submissionId).then(item => { if (active) setRow(item); }).catch(reason => { if (active) setError(communityError(reason)); }).finally(() => { if (active) setLoading(false); });
    else setLoading(false);
    return () => { active = false; };
  }, [submissionId]);
  useEffect(() => { let active = true; setExtra(undefined); void readSubmissionExtras().then(items => { if (active && useStaticAuth.getState().user?.id === userId) setExtra(items.find(item => item.submission_id === submissionId)); }).catch(() => {}); return () => { active = false; }; }, [submissionId, userId]);
  return <div className="container inner-page community-page"><nav className="community-links" aria-label="Breadcrumb"><Link to="/community">Community gallery</Link><span aria-hidden="true">/</span><span aria-current="page">Idea detail</span></nav>
    {loading ? <p role="status">Loading idea…</p> : error ? <p className="community-error" role="alert">{error}</p> : row ? <article className="community-panel community-detail"><span className="overline">Approved community concept · {marketNames[row.market]}</span><h1>{row.name}</h1><p className="community-author">By {extra?.creator_id ? <Link to={`/creators/${extra.creator_id}`}>{extra.creator_name}</Link> : 'Community Creator'}</p><p className="community-summary">{row.description}</p><h2>Concept / Story</h2><p className="community-story">{row.concept}</p><p className="community-note">Member idea, not an official artifact. No listing, Dream Coins or purchase is available.</p><CommunityEngagement key={`${submissionId}:${userId ?? 'guest'}`} submissionId={row.id}/><Link to="/community">Explore more community ideas</Link></article> : <div className="community-panel"><h1>Idea not found</h1><p>This idea is not approved for public display or does not exist.</p><Link to="/community">Back to gallery</Link></div>}
  </div>;
}
