import { staticAuthClient } from './staticAuth';

const table = 'wishlist_items';

function client() {
  const supabase = staticAuthClient();
  if (!supabase) throw new Error('WISHLIST_UNAVAILABLE');
  return supabase;
}

export async function readAccountWishlist(userId: string): Promise<string[]> {
  const { data, error } = await client().from(table).select('product_id').eq('user_id', userId);
  if (error) throw error;
  return (data ?? []).map(row => row.product_id as string);
}

export async function addAccountWishlist(userId: string, productIds: string[]): Promise<void> {
  if (!productIds.length) return;
  const rows = productIds.map(productId => ({ user_id: userId, product_id: productId }));
  const { error } = await client().from(table).upsert(rows, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
  if (error) throw error;
}

export async function removeAccountWishlist(userId: string, productId: string): Promise<void> {
  const { error } = await client().from(table).delete().eq('user_id', userId).eq('product_id', productId);
  if (error) throw error;
}
