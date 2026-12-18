import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { avatarInitials } from '../features/account/staticAccount';
import { communityError } from '../features/community/communityModel';
import { validateCreatorProfile, type CreatorProfile, type OwnCreatorProfile } from '../features/community/engagementModel';
import { readFollowing, readOwnCreatorProfile, readPublicCreatorSubmissions, readPublicCreators, saveCreatorProfile, setFollow } from '../services/communityEngagementRepository';
import { useStaticAuth } from '../store/useStaticAuth';

function CreatorCard({ creator, following, onFollow, busy }: { creator: CreatorProfile; following: boolean; onFollow?: (id: string, next: boolean) => void; busy?: boolean }) {
  return <article className="community-card creator-card"><span className="creator-avatar" aria-hidden="true">{avatarInitials(creator.creator_name)}</span><h2><Link to={`/creators/${creator.user_id}`}>{creator.creator_name}</Link></h2><p>{creator.bio || 'A creator in The Impossible Shop community.'}</p><small>{creator.approved_count} approved ideas · {creator.follower_count} followers</small>
    {onFollow && <button type="button" disabled={busy} onClick={() => onFollow(creator.user_id, !following)}>{busy ? 'Please wait…' : following ? 'Unfollow' : 'Follow'}</button>}</article>;
}

function useCreatorDirectory(mode: 'all' | 'following') {
  const userId = useStaticAuth(state => state.user?.id);
  const [creators, setCreators] = useState<CreatorProfile[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState('');
  const busyRef = useRef(false);
  const reload = async () => {
    setLoading(true); setError('');
    try {
      const [publicRows, followed] = await Promise.all([readPublicCreators(), userId ? readFollowing() : Promise.resolve([])]);
      if (useStaticAuth.getState().user?.id !== userId) return;
      setCreators(mode === 'following' ? followed : publicRows);
      setFollowing(followed.map(item => item.user_id));
    } catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { if (useStaticAuth.getState().user?.id === userId) setLoading(false); }
  };
  useEffect(() => { void reload(); }, [userId, mode]);
  const toggle = async (id: string, next: boolean) => {
    if (busyRef.current || !userId || useStaticAuth.getState().user?.id !== userId) return;
    busyRef.current = true; setBusyId(id); setError('');
    try { await setFollow(id, next); if (useStaticAuth.getState().user?.id === userId) await reload(); }
    catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusyId(''); }
  };
  return { creators, following, loading, error, busyId, reload, toggle, userId };
}

export function CreatorDirectoryPage({ mode = 'all' }: { mode?: 'all' | 'following' }) {
  const userId = useStaticAuth(state => state.user?.id);
  return <CreatorDirectoryView key={`${mode}:${userId ?? 'guest'}`} mode={mode}/>;
}

function CreatorDirectoryView({ mode }: { mode: 'all' | 'following' }) {
  const { creators, following, loading, error, busyId, reload, toggle, userId } = useCreatorDirectory(mode);
  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Community creators</span><h1>{mode === 'following' ? 'Following' : 'Discover creators'}</h1><p>Only creators who choose to publish their profile appear here.</p></div>
    <nav className="community-links" aria-label="Creator navigation"><Link to="/community">Community gallery</Link><Link to="/creators">Discover</Link>{userId && <><Link to="/following">Following</Link><Link to="/creator/settings">My creator profile</Link></>}</nav>
    {loading ? <p role="status">Loading creators…</p> : error ? <p className="community-error" role="alert">{error} <button type="button" onClick={() => void reload()}>Try again</button></p> : creators.length ? <div className="community-list">{creators.map(creator => <CreatorCard key={creator.user_id} creator={creator} following={following.includes(creator.user_id)} busy={busyId === creator.user_id} onFollow={userId && userId !== creator.user_id ? toggle : undefined}/>)}</div> : <div className="community-panel"><h2>{mode === 'following' ? 'Not following anyone yet' : 'No public creator profiles yet'}</h2><p>Creators appear after they choose to make their profile public.</p><Link to="/community">Explore ideas</Link></div>}
    {!userId && <p className="community-note"><Link to="/login">Sign in</Link> to follow creators.</p>}
  </div>;
}

export function CreatorProfilePage() {
  const userId = useStaticAuth(state => state.user?.id);
  return <CreatorProfileView key={userId ?? 'guest'}/>;
}

function CreatorProfileView() {
  const { creatorId } = useParams();
  const userId = useStaticAuth(state => state.user?.id);
  const [profile, setProfile] = useState<CreatorProfile | null>(null);
  const [ideas, setIdeas] = useState<{ id: string; name: string; description: string }[]>([]);
  const [following, setFollowing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const busyRef = useRef(false);
  const refresh = async () => {
    setLoading(true); setError('');
    try {
      const [creators, submissions, followed] = await Promise.all([readPublicCreators(), creatorId ? readPublicCreatorSubmissions(creatorId) : Promise.resolve([]), userId ? readFollowing() : Promise.resolve([])]);
      if (useStaticAuth.getState().user?.id !== userId) return;
      setProfile(creators.find(item => item.user_id === creatorId) ?? null);
      setIdeas(submissions);
      setFollowing(followed.some(item => item.user_id === creatorId));
    } catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { if (useStaticAuth.getState().user?.id === userId) setLoading(false); }
  };
  useEffect(() => { void refresh(); }, [creatorId, userId]);
  const toggle = async () => {
    if (!creatorId || !userId || busyRef.current) return;
    busyRef.current = true; setBusy(true); setError('');
    try { await setFollow(creatorId, !following); if (useStaticAuth.getState().user?.id === userId) await refresh(); }
    catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <div className="container inner-page community-page"><nav className="community-links" aria-label="Breadcrumb"><Link to="/creators">Creators</Link><Link to="/community">Community gallery</Link></nav>
    {loading ? <p role="status">Loading creator…</p> : error ? <div className="community-error" role="alert">{error} <button type="button" onClick={() => void refresh()}>Try again</button></div> : profile ? <><div className="community-panel creator-profile"><span className="creator-avatar" aria-hidden="true">{avatarInitials(profile.creator_name)}</span><div><span className="overline">Public creator profile</span><h1>{profile.creator_name}</h1><p>{profile.bio || 'This creator has not added a bio yet.'}</p><small>{profile.approved_count} approved ideas · {profile.follower_count} followers</small><div className="community-actions">{userId === creatorId ? <Link to="/creator/settings">Edit my profile</Link> : userId ? <button type="button" disabled={busy} onClick={() => void toggle()}>{busy ? 'Please wait…' : following ? 'Unfollow' : 'Follow'}</button> : <Link to="/login" state={{ from: `/creators/${creatorId}` }}>Sign in to follow</Link>}</div></div></div><h2>Approved ideas</h2>{ideas.length ? <div className="community-list">{ideas.map(item => <article className="community-card" key={item.id}><h3><Link to={`/community/${item.id}`}>{item.name}</Link></h3><p>{item.description}</p></article>)}</div> : <p>No approved ideas yet.</p>}</> : <div className="community-panel"><h1>Creator unavailable</h1><p>This profile is private or does not exist.</p><Link to="/creators">Discover creators</Link></div>}
  </div>;
}

export function CreatorSettingsPage() {
  const user = useStaticAuth(state => state.user);
  if (!user) return null;
  return <CreatorSettingsEditor key={user.id} userId={user.id}/>;
}

function CreatorSettingsEditor({ userId }: { userId: string }) {
  const [profile, setProfile] = useState<OwnCreatorProfile | null>(null);
  const [name, setName] = useState('');
  const [bio, setBio] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const busyRef = useRef(false);
  useEffect(() => {
    let active = true;
    void readOwnCreatorProfile().then(value => { if (!active || useStaticAuth.getState().user?.id !== userId) return; setProfile(value); if (value) { setName(value.creator_name); setBio(value.bio); setIsPublic(value.is_public); } }).catch(reason => { if (active) setError(communityError(reason)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId]);
  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (busyRef.current) return;
    setError(''); setNotice('');
    const problem = validateCreatorProfile(name, bio);
    if (problem) { setError(problem); return; }
    busyRef.current = true; setBusy(true);
    try { const saved = await saveCreatorProfile(name, bio, isPublic); if (useStaticAuth.getState().user?.id === userId) { setProfile(saved); setNotice('Creator profile saved.'); } }
    catch (reason) { if (useStaticAuth.getState().user?.id === userId) setError(communityError(reason)); }
    finally { busyRef.current = false; setBusy(false); }
  };
  return <div className="container inner-page community-page"><div className="page-title"><span className="overline">Creator Hub</span><h1>My creator profile</h1><p>Choose what the community can see. Your account email is never shown here.</p></div><nav className="community-links"><Link to="/creators">Discover creators</Link><Link to="/following">Following</Link><Link to="/profile">Account profile</Link>{profile?.is_public && <Link to={`/creators/${userId}`}>View public page</Link>}</nav>
    {loading ? <p role="status">Loading profile…</p> : <div className="creator-settings"><form className="community-form community-panel" onSubmit={event => void submit(event)}><label htmlFor="creator-name">Creator name<input id="creator-name" required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="Choose a public pen name"/></label><label htmlFor="creator-bio">Bio<textarea id="creator-bio" rows={5} maxLength={500} value={bio} onChange={event => setBio(event.target.value)}/><small>{bio.length}/500</small></label><label className="community-check"><input type="checkbox" checked={isPublic} onChange={event => setIsPublic(event.target.checked)}/> Make my creator profile public</label><p className="community-note">When private, your public ideas and comments use “Community Creator”. Your private drafts stay private.</p>{error && <p className="community-error" role="alert">{error}</p>}{notice && <p className="community-success" role="status">{notice}</p>}<button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save creator profile'}</button></form><aside className="community-panel creator-preview"><span className="overline">Public preview</span><span className="creator-avatar" aria-hidden="true">{avatarInitials(isPublic ? name : 'Community Creator')}</span><h2>{isPublic ? name || 'Your creator name' : 'Community Creator'}</h2><p>{isPublic ? bio || 'Your bio appears here.' : 'Your profile is private.'}</p></aside></div>}
  </div>;
}
