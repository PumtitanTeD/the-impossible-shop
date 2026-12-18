import { create } from 'zustand';
import { api, allPages, ApiError, onUnauthorized } from '../services/api';
import type { ApiAdjustment, ApiAdminUser, ApiAudit, ApiIdentity, ApiMarket, ApiOverview, ApiProduct, ApiProfile, ApiPurchase, ApiReport, ApiReview, ApiSubmission, ApiWalletEntry } from '../services/apiModels';
import type { ActionResult, DataState, MarketId, Product, User } from '../types';
import { productImageFor } from '../data/productArtwork';
import { staticShowcase } from '../config/staticShowcase';
import { searchCatalog } from '../features/search/searchCatalog';
import { staticMarkets, staticProducts } from '../data/staticCatalog';

const empty = (): DataState => ({ schemaVersion: 1, users: [], products: [], submissions: [], transactions: [], reports: [], currentUserId: '', adminMode: false });
const message = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const success = (data: DataState, text: string): ActionResult => ({ ok: true, data, message: text });
const failure = (error: unknown): ActionResult => ({ ok: false, message: message(error) });
const pathId = (id: string) => encodeURIComponent(id);

function mapProduct(raw: ApiProduct, previous?: Product, liked = false): Product {
  const count = raw._count?.likes ?? previous?.likes.length ?? 0;
  return {
    id: raw.id, name: raw.name, description: raw.description, market: raw.marketId,
    creatorId: raw.creatorId, ownerId: raw.ownerId, rarity: raw.rarity, image: productImageFor(raw.id, raw.image),
    price: raw.listing?.price ?? 0, listed: raw.listing?.status === 'ACTIVE',
    likes: [...Array(Math.max(0, count - (liked ? 1 : 0)))].map((_, i) => `count-${i}`).concat(liked ? ['self'] : []),
    reviews: previous?.reviews ?? [], abilities: raw.abilities, notes: raw.notes,
  };
}
function namedUsers(products: ApiProduct[], existing: User[]): User[] {
  const map = new Map(existing.map(user => [user.id, user]));
  for (const product of products) for (const person of [product.creator, product.owner]) {
    if (person && !map.has(person.id)) map.set(person.id, { id: person.id, name: person.name, balance: 0, wishlist: [], following: [] });
  }
  return [...map.values()];
}
const mine = (state: ShopStore) => state.data.users.find(user => user.id === state.identity?.id);

type ShopStore = {
  data: DataState; markets: ApiMarket[]; rankings: Product[]; identity: ApiIdentity | null; profile: ApiProfile | null;
  walletEntries: ApiWalletEntry[]; adminOverview: ApiOverview | null; adminUsers: ApiAdminUser[]; adminAudit: ApiAudit[];
  adminAdjustments: ApiAdjustment[]; catalogRevision: number; loading: boolean; ready: boolean; busy: boolean; error: string;
  hydrate: () => Promise<void>; refresh: () => Promise<void>; loadProduct: (id: string) => Promise<void>;
  searchProducts: (params: URLSearchParams) => Promise<{ products: Product[]; total: number }>;
  register: (input: { username: string; email: string; password: string; displayName: string }) => Promise<ActionResult>;
  login: (identifier: string, password: string) => Promise<ActionResult>; logout: () => Promise<ActionResult>;
  updateProfile: (input: { displayName?: string; bio?: string }) => Promise<ActionResult>;
  buy: (id: string) => Promise<ActionResult>; list: (id: string, price: number | null) => Promise<ActionResult>;
  like: (id: string) => Promise<ActionResult>; wishlist: (id: string) => Promise<ActionResult>;
  follow: (id: string) => Promise<ActionResult>; review: (id: string, rating: number, text: string) => Promise<ActionResult>;
  report: (id: string, reason: string) => Promise<ActionResult>;
  submit: (input: { name: string; market: MarketId; description: string; abilities: string; notes: string }) => Promise<ActionResult>;
  decide: (id: string, decision: 'approved' | 'rejected') => Promise<ActionResult>;
  resolve: (id: string) => Promise<ActionResult>; adminRemoveListing: (id: string) => Promise<ActionResult>;
  adminChangeUser: (id: string, field: 'role' | 'status', value: string) => Promise<ActionResult>;
  adminArchiveProduct: (id: string) => Promise<ActionResult>;
  adminUpdateProduct: (id: string, input: { name: string; description: string; rarity: string }) => Promise<ActionResult>;
  adminCreateProduct: (input: { name: string; description: string; marketId: MarketId; creatorId: string; rarity: string; image: string }) => Promise<ActionResult>;
  adminAdjustWallet: (id: string, input: { type: string; amount: number; reason: string; referenceId?: string }, idempotencyKey: string) => Promise<ActionResult>;
};

export const useShop = create<ShopStore>((set, get) => {
  const loadPublic = async () => {
    const [marketResponse, products, ranked] = await Promise.all([api<ApiMarket[]>('/markets'), allPages<ApiProduct>('/products'), api<ApiProduct[]>('/rankings?limit=4')]);
    set(state => {
      const old = new Map(state.data.products.map(product => [product.id, product]));
      const liked = new Set(state.data.products.filter(product => product.likes.includes('self')).map(product => product.id));
      return { markets: marketResponse.data, catalogRevision: state.catalogRevision + 1, rankings: ranked.data.map(product => mapProduct(product, old.get(product.id), liked.has(product.id))), data: { ...state.data, users: namedUsers(products, state.data.users), products: products.map(product => mapProduct(product, old.get(product.id), liked.has(product.id))) } };
    });
  };
  const loadPrivate = async () => {
    const identity = get().identity;
    if (!identity) return;
    const [profile, wallet, wishlist, likes, following, submissions, purchases, entries, collection] = await Promise.all([
      api<ApiProfile>('/api/v1/users/me'), api<{ balance: number }>('/api/v1/users/me/wallet'),
      api<{ productId: string }[]>('/me/wishlist'), api<{ productId: string }[]>('/me/likes'),
      api<{ creatorId: string }[]>('/me/following'), api<ApiSubmission[]>('/me/submissions'),
      allPages<ApiPurchase>('/me/purchases'), allPages<ApiWalletEntry>('/api/v1/users/me/transactions'),
      api<ApiProduct[]>('/api/v1/users/me/collection'),
    ]);
    set(state => {
      const likedIds = new Set(likes.data.map(row => row.productId));
      const previous = new Map(state.data.products.map(product => [product.id, product]));
      const allRaw = collection.data.filter(product => !previous.has(product.id));
      const users = namedUsers(allRaw, state.data.users);
      const current: User = { id: identity.id, name: profile.data.name, username: identity.username, role: identity.role, balance: wallet.data.balance, wishlist: wishlist.data.map(row => row.productId), following: following.data.map(row => row.creatorId) };
      return { profile: profile.data, walletEntries: entries,
        rankings: state.rankings.map(product => { const liked = likedIds.has(product.id); return { ...product, likes: [...Array(Math.max(0, product.likes.length - (liked ? 1 : 0)))].map((_, i) => `count-${i}`).concat(liked ? ['self'] : []) }; }),
        data: { ...state.data, currentUserId: identity.id, adminMode: identity.role === 'ADMIN',
          users: [...users.filter(user => user.id !== identity.id), current],
          products: [...state.data.products.map(product => { const liked = likedIds.has(product.id); const count = product.likes.length; return { ...product, likes: [...Array(Math.max(0, count - (liked ? 1 : 0)))].map((_, i) => `count-${i}`).concat(liked ? ['self'] : []) }; }), ...allRaw.map(product => mapProduct(product, undefined, likedIds.has(product.id)))],
          submissions: submissions.data.map(row => ({ id: row.id, userId: row.submitterId, name: row.name, market: row.marketId, description: row.description, abilities: row.abilities, notes: row.notes, status: row.status.toLowerCase() as 'pending' | 'approved' | 'rejected', createdAt: row.createdAt, productId: row.productId ?? undefined })),
          transactions: purchases.map(row => ({ id: row.id, productId: row.productId, buyerId: row.buyerId, sellerId: row.sellerId, price: row.price, createdAt: row.createdAt })),
        } };
    });
  };
  const loadWishlist = async () => {
    const rows = (await api<{ productId: string }[]>('/me/wishlist')).data;
    set(state => ({ data: { ...state.data, users: state.data.users.map(user => user.id === state.identity?.id ? { ...user, wishlist: rows.map(row => row.productId) } : user) } }));
  };
  const loadLikes = async () => {
    const liked = new Set((await api<{ productId: string }[]>('/me/likes')).data.map(row => row.productId));
    const reconcile = (product: Product) => { const selected = liked.has(product.id); return { ...product, likes: [...Array(Math.max(0, product.likes.length - (selected ? 1 : 0)))].map((_, i) => `count-${i}`).concat(selected ? ['self'] : []) }; };
    set(state => {
      const products = state.data.products.map(reconcile);
      const byId = new Map(products.map(product => [product.id, product]));
      return { rankings: state.rankings.map(product => byId.get(product.id) ?? reconcile(product)), data: { ...state.data, products } };
    });
  };
  const loadFollowing = async () => {
    const rows = (await api<{ creatorId: string }[]>('/me/following')).data;
    set(state => ({ data: { ...state.data, users: state.data.users.map(user => user.id === state.identity?.id ? { ...user, following: rows.map(row => row.creatorId) } : user) } }));
  };
  const loadSubmissions = async () => {
    const rows = (await api<ApiSubmission[]>('/me/submissions')).data;
    set(state => ({ data: { ...state.data, submissions: rows.map(row => ({ id: row.id, userId: row.submitterId, name: row.name, market: row.marketId, description: row.description, abilities: row.abilities, notes: row.notes, status: row.status.toLowerCase() as 'pending' | 'approved' | 'rejected', createdAt: row.createdAt, productId: row.productId ?? undefined })) } }));
  };
  const loadProfile = async () => {
    const profile = (await api<ApiProfile>('/api/v1/users/me')).data;
    set(state => ({ profile, data: { ...state.data, users: state.data.users.map(user => user.id === state.identity?.id ? { ...user, name: profile.name } : user) } }));
  };
  const loadAdmin = async () => {
    if (get().identity?.role !== 'ADMIN') return;
    const [overview, users, wallets, submissions, purchases, reports, audit, adjustments] = await Promise.all([
      api<ApiOverview>('/admin/overview'), allPages<ApiAdminUser>('/api/v1/admin/users'), api<ApiAdminUser[]>('/admin/users'),
      allPages<ApiSubmission>('/admin/submissions'), allPages<ApiPurchase>('/admin/purchases'),
      allPages<ApiReport>('/admin/reports'), allPages<ApiAudit>('/api/v1/admin/audit-logs'),
      allPages<ApiAdjustment>('/api/v1/admin/wallet/adjustments'),
    ]);
    const mergedUsers = users.map(row => ({ ...row, wallet: wallets.data.find(wallet => wallet.id === row.id)?.wallet }));
    set(state => ({ adminOverview: overview.data, adminUsers: mergedUsers, adminAudit: audit, adminAdjustments: adjustments,
      data: { ...state.data, users: mergedUsers.reduce<User[]>((acc, row) => {
        const old = acc.find(user => user.id === row.id);
        const mapped: User = { id: row.id, name: row.name, role: row.role, status: row.status, username: row.credential?.username, balance: row.wallet?.balance ?? old?.balance ?? 0, wishlist: old?.wishlist ?? [], following: old?.following ?? [] };
        return [...acc.filter(user => user.id !== row.id), mapped];
      }, state.data.users),
      submissions: submissions.map(row => ({ id: row.id, userId: row.submitterId, name: row.name, market: row.marketId, description: row.description, abilities: row.abilities, notes: row.notes, status: row.status.toLowerCase() as 'pending' | 'approved' | 'rejected', createdAt: row.createdAt, productId: row.productId ?? undefined })),
      transactions: purchases.map(row => ({ id: row.id, productId: row.productId, buyerId: row.buyerId, sellerId: row.sellerId, price: row.price, createdAt: row.createdAt })),
      reports: reports.map(row => ({ id: row.id, productId: row.productId, userId: row.reporterId, reason: row.reason, status: row.status.toLowerCase() as 'open' | 'resolved', createdAt: row.createdAt })),
    } }));
  };
  const refresh = async () => { if (staticShowcase) return; await loadPublic(); await loadPrivate(); await loadAdmin(); };
  const refreshTrade = async () => { await loadPublic(); await loadPrivate(); };
  const refreshAdminCatalog = async () => { await loadPublic(); await loadAdmin(); };
  const mutate = async (work: () => Promise<unknown>, label: string, reload: () => Promise<unknown> = async () => {}): Promise<ActionResult> => {
    set({ busy: true });
    try {
      await work();
      try { await reload(); return success(get().data, label); }
      catch (error) { return success(get().data, `${label} Saved in the Backend, but refresh failed: ${message(error)}`); }
    } catch (error) { return failure(error); }
    finally { set({ busy: false }); }
  };
  return {
    data: empty(), markets: [], rankings: [], identity: null, profile: null, walletEntries: [], adminOverview: null, adminUsers: [], adminAudit: [], adminAdjustments: [], catalogRevision: 0, loading: true, ready: false, busy: false, error: '',
    hydrate: async () => {
      if (staticShowcase) {
        set({ data: { ...empty(), products: staticProducts }, markets: staticMarkets, rankings: [], identity: null, error: '', loading: false, ready: true, catalogRevision: 1 });
        return;
      }
      set({ loading: true, error: '' });
      try {
        await loadPublic();
        const identity = await api<ApiIdentity>('/api/v1/auth/me', { allow401: true }).then(response => response.data).catch(error => { if (error instanceof Error && 'status' in error && error.status === 401) return null; throw error; });
        set({ identity });
        if (identity) { await loadPrivate(); await loadAdmin(); }
      } catch (error) { set({ error: message(error) }); }
      finally { set({ loading: false, ready: true }); }
    },
    refresh,
    loadProduct: async id => {
      if (staticShowcase) {
        if (!staticProducts.some(product => product.id === id)) throw new ApiError(404, 'NOT_FOUND', 'Artifact not found.');
        return;
      }
      const [product, reviews] = await Promise.all([api<ApiProduct>(`/products/${pathId(id)}`), api<ApiReview[]>(`/products/${pathId(id)}/reviews`)]);
      set(state => {
        const old = state.data.products.find(row => row.id === id);
        const mapped = mapProduct(product.data, old, old?.likes.includes('self'));
        mapped.reviews = reviews.data.map(row => ({ id: row.id, userId: row.userId, rating: row.rating, text: row.text, createdAt: row.createdAt }));
        const users = namedUsers([product.data], state.data.users);
        for (const review of reviews.data) if (review.user && !users.some(user => user.id === review.user?.id)) users.push({ id: review.user.id, name: review.user.name, balance: 0, wishlist: [], following: [] });
        return { data: { ...state.data, users, products: [...state.data.products.filter(row => row.id !== id), mapped] } };
      });
    },
    searchProducts: async params => {
      if (staticShowcase) {
        const marketId = params.get('marketId');
        const query = params.get('q') ?? '';
        const rarity = params.get('rarity');
        const products = searchCatalog(staticProducts, query).filter(product =>
          (!marketId || product.market === marketId) &&
          (!rarity || product.rarity === rarity));
        return { products, total: products.length };
      }
      const products = await allPages<ApiProduct>(`/products?${params.toString()}`);
      const old = new Map(get().data.products.map(row => [row.id, row]));
      return { products: products.map(row => mapProduct(row, old.get(row.id), old.get(row.id)?.likes.includes('self'))), total: products.length };
    },
    register: input => mutate(async () => { await api('/api/v1/auth/register', { method: 'POST', body: input }); set({ identity: (await api<ApiIdentity>('/api/v1/auth/me')).data }); }, 'Account created.', async () => { await loadPrivate(); await loadAdmin(); }),
    login: (identifier, password) => mutate(async () => { await api('/api/v1/auth/login', { method: 'POST', body: { identifier, password }, allow401: true }); set({ identity: (await api<ApiIdentity>('/api/v1/auth/me')).data }); }, 'Signed in.', async () => { await loadPrivate(); await loadAdmin(); }),
    logout: () => mutate(async () => { await api('/api/v1/auth/logout', { method: 'POST', body: {} }); set(state => ({ identity: null, profile: null, walletEntries: [], adminOverview: null, adminUsers: [], adminAudit: [], adminAdjustments: [], rankings: state.rankings.map(product => ({ ...product, likes: product.likes.map(id => id === 'self' ? 'count-self' : id) })), data: { ...state.data, currentUserId: '', adminMode: false, submissions: [], transactions: [], reports: [], users: state.data.users.map(user => ({ ...user, balance: 0, wishlist: [], following: [] })), products: state.data.products.map(product => ({ ...product, likes: product.likes.map(id => id === 'self' ? 'count-self' : id) })) } })); }, 'Signed out.'),
    updateProfile: input => mutate(() => api('/api/v1/users/me', { method: 'PATCH', body: input }), 'Profile updated.', loadProfile),
    buy: id => mutate(() => api(`/api/v1/products/${pathId(id)}/purchase`, { method: 'POST', body: {} }), 'Artifact added to your collection.', refreshTrade),
    list: (id, price) => mutate(() => price === null ? api(`/api/v1/products/${pathId(id)}/listing`, { method: 'DELETE' }) : api(`/api/v1/products/${pathId(id)}/listing`, { method: 'POST', body: { price } }), price === null ? 'Listing cancelled.' : 'Listing saved.', loadPublic),
    like: id => mutate(() => api(`/products/${pathId(id)}/like`, { method: get().data.products.find(row => row.id === id)?.likes.includes('self') ? 'DELETE' : 'PUT' }), 'Like updated.', async () => { await get().loadProduct(id); await loadLikes(); }),
    wishlist: id => mutate(() => api(`/me/wishlist/${pathId(id)}`, { method: mine(get())?.wishlist.includes(id) ? 'DELETE' : 'PUT' }), 'Wishlist updated.', loadWishlist),
    follow: id => mutate(() => api(`/creators/${pathId(id)}/follow`, { method: mine(get())?.following.includes(id) ? 'DELETE' : 'PUT' }), 'Creator follow updated.', loadFollowing),
    review: (id, rating, text) => mutate(() => api(`/products/${pathId(id)}/review`, { method: 'PUT', body: { rating, text } }), 'Review saved.', () => get().loadProduct(id)),
    report: (id, reason) => mutate(() => api(`/products/${pathId(id)}/reports`, { method: 'POST', body: { reason } }), 'Report sent.'),
    submit: input => mutate(() => api('/submissions', { method: 'POST', body: { name: input.name, marketId: input.market, description: input.description, abilities: input.abilities, notes: input.notes } }), 'Idea submitted for review.', loadSubmissions),
    decide: (id, decision) => mutate(() => api(`/admin/submissions/${pathId(id)}/${decision === 'approved' ? 'approve' : 'reject'}`, { method: 'POST' }), `Idea ${decision}.`, refreshAdminCatalog),
    resolve: id => mutate(() => api(`/admin/reports/${pathId(id)}/resolve`, { method: 'POST' }), 'Report resolved.', loadAdmin),
    adminRemoveListing: id => mutate(() => api(`/admin/products/${pathId(id)}/listing`, { method: 'DELETE' }), 'Listing removed.', refreshAdminCatalog),
    adminChangeUser: (id, field, value) => mutate(() => api(`/api/v1/admin/users/${pathId(id)}/${field}`, { method: 'PATCH', body: { [field]: value } }), 'User updated.', loadAdmin),
    adminArchiveProduct: id => mutate(() => api(`/admin/products/${pathId(id)}`, { method: 'DELETE' }), 'Product archived.', refreshAdminCatalog),
    adminUpdateProduct: (id, input) => mutate(() => api(`/admin/products/${pathId(id)}`, { method: 'PATCH', body: input }), 'Product updated.', refreshAdminCatalog),
    adminCreateProduct: input => mutate(() => api('/admin/products', { method: 'POST', body: input }), 'Product created.', refreshAdminCatalog),
    adminAdjustWallet: (id, input, idempotencyKey) => mutate(() => api(`/api/v1/admin/users/${pathId(id)}/wallet/adjustments`, { method: 'POST', body: input, idempotencyKey }), 'Dream Coin adjustment saved.', async () => { await loadAdmin(); if (id === get().identity?.id) await loadPrivate(); }),
  };
});

onUnauthorized(() => useShop.setState(state => ({
  identity: null, profile: null, walletEntries: [], adminOverview: null, adminUsers: [], adminAudit: [], adminAdjustments: [],
  rankings: state.rankings.map(product => ({ ...product, likes: product.likes.map(id => id === 'self' ? 'count-self' : id) })),
  data: { ...state.data, currentUserId: '', adminMode: false, submissions: [], transactions: [], reports: [],
    users: state.data.users.map(user => ({ ...user, balance: 0, wishlist: [], following: [] })),
    products: state.data.products.map(product => ({ ...product, likes: product.likes.map(id => id === 'self' ? 'count-self' : id) })),
  },
})));
