import { create } from 'zustand';
import { staticProducts } from '../data/staticCatalog';
import { addAccountWishlist, readAccountWishlist, removeAccountWishlist } from '../services/wishlistRepository';
import { useLocalFavorites } from './useLocalFavorites';

const validProductIds = new Set(staticProducts.map(product => product.id));
type SyncStatus = 'idle' | 'loading' | 'ready' | 'error';
type WishlistResult = { ok: boolean; message: string };

type AccountWishlist = {
  userId: string | null;
  ids: string[];
  status: SyncStatus;
  error: string;
  pendingIds: string[];
  syncUser: (userId: string, force?: boolean) => Promise<void>;
  clearUser: () => void;
  toggle: (productId: string) => Promise<WishlistResult>;
};

let revision = 0;
const syncError = 'Could not sync your wishlist. Your unsynced browser items are still safe. Please retry.';

export const useAccountWishlist = create<AccountWishlist>((set, get) => ({
  userId: null,
  ids: [],
  status: 'idle',
  error: '',
  pendingIds: [],
  clearUser: () => {
    revision++;
    set({ userId: null, ids: [], status: 'idle', error: '', pendingIds: [] });
  },
  syncUser: async (userId, force = false) => {
    const current = get();
    if (!force && current.userId === userId && (current.status === 'ready' || current.status === 'loading')) return;
    const ticket = ++revision;
    set({ userId, ids: [], status: 'loading', error: '', pendingIds: [] });
    const active = () => revision === ticket && get().userId === userId;
    try {
      const remote = [...new Set((await readAccountWishlist(userId)).filter(id => validProductIds.has(id)))];
      if (!active()) return;
      const local = useLocalFavorites.getState().ids;
      const missing = local.filter(id => !remote.includes(id));
      await addAccountWishlist(userId, missing);
      if (!active()) return;
      const verified = missing.length
        ? [...new Set((await readAccountWishlist(userId)).filter(id => validProductIds.has(id)))]
        : remote;
      if (!active()) return;
      if (missing.some(id => !verified.includes(id))) throw new Error('MERGE_NOT_VERIFIED');
      if (local.length && !useLocalFavorites.getState().clear()) throw new Error('LOCAL_CLEAR_FAILED');
      set({ ids: verified, status: 'ready', error: '' });
    } catch {
      if (active()) set({ status: 'error', error: syncError });
    }
  },
  toggle: async productId => {
    const current = get();
    if (!validProductIds.has(productId)) return { ok: false, message: 'This artifact is not in the catalog.' };
    if (!current.userId || current.status !== 'ready') return { ok: false, message: 'Wishlist is not synced yet. Open Wishlist and retry.' };
    if (current.pendingIds.includes(productId)) return { ok: false, message: 'This artifact is already being saved.' };
    const userId = current.userId;
    const ticket = revision;
    const wasSaved = current.ids.includes(productId);
    set(state => ({ pendingIds: [...state.pendingIds, productId] }));
    try {
      if (wasSaved) await removeAccountWishlist(userId, productId);
      else await addAccountWishlist(userId, [productId]);
      if (revision !== ticket || get().userId !== userId) return { ok: false, message: 'Account changed before the wishlist finished saving.' };
      set(state => ({ ids: wasSaved ? state.ids.filter(id => id !== productId) : [...state.ids, productId] }));
      return { ok: true, message: wasSaved ? 'Removed from your account wishlist.' : 'Saved to your account wishlist.' };
    } catch {
      return { ok: false, message: 'Could not save your wishlist. Please try again.' };
    } finally {
      if (revision === ticket && get().userId === userId) set(state => ({ pendingIds: state.pendingIds.filter(id => id !== productId) }));
    }
  },
}));
