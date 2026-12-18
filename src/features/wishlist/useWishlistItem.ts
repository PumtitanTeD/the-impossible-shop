import { useStaticAuth } from '../../store/useStaticAuth';
import { useLocalFavorites } from '../../store/useLocalFavorites';
import { useAccountWishlist } from '../../store/useAccountWishlist';

export function useWishlistItem(productId: string) {
  const user = useStaticAuth(state => state.user);
  const authReady = useStaticAuth(state => state.ready);
  const localIds = useLocalFavorites(state => state.ids);
  const accountUserId = useAccountWishlist(state => state.userId);
  const accountIds = useAccountWishlist(state => state.ids);
  const status = useAccountWishlist(state => state.status);
  const pending = useAccountWishlist(state => state.pendingIds.includes(productId));
  const accountReady = Boolean(user && accountUserId === user.id && status === 'ready');
  const known = authReady && (!user || accountReady);
  const saved = user ? accountReady && accountIds.includes(productId) : localIds.includes(productId);
  const disabled = !known || pending;
  const title = user ? accountReady ? 'Wishlist synced to your account' : 'Wishlist sync unavailable' : 'Wishlist saved in this browser';

  const toggle = async () => {
    if (!authReady) return { ok: false, message: 'Checking your account. Please try again.' };
    if (user) return useAccountWishlist.getState().toggle(productId);
    return useLocalFavorites.getState().toggle(productId)
      ? { ok: true, message: 'Wishlist saved in this browser.' }
      : { ok: false, message: 'Could not save the wishlist in this browser.' };
  };

  return { saved, known, disabled, title, toggle };
}
