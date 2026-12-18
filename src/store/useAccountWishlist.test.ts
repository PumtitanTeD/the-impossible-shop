import { afterEach, beforeEach, expect, it, vi } from 'vitest';

const repo = vi.hoisted(() => ({ read: vi.fn(), add: vi.fn(), remove: vi.fn() }));
vi.mock('../services/wishlistRepository', () => ({
  readAccountWishlist: repo.read,
  addAccountWishlist: repo.add,
  removeAccountWishlist: repo.remove,
}));

function storage(initial: string | null) {
  let value = initial;
  return {
    getItem: () => value,
    setItem: (_key: string, next: string) => { value = next; },
    removeItem: () => { value = null; },
  };
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  repo.add.mockResolvedValue(undefined);
  repo.remove.mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllGlobals());

it('merges guest items with existing account items without duplicates, then clears guest storage', async () => {
  const localStorage = storage(JSON.stringify(['OVL-001', 'OVL-002']));
  vi.stubGlobal('localStorage', localStorage);
  repo.read.mockResolvedValueOnce(['OVL-002', 'OVL-003']).mockResolvedValueOnce(['OVL-002', 'OVL-003', 'OVL-001']);
  const { useLocalFavorites } = await import('./useLocalFavorites');
  const { useAccountWishlist } = await import('./useAccountWishlist');

  await useAccountWishlist.getState().syncUser('account-a');
  expect(repo.add).toHaveBeenCalledWith('account-a', ['OVL-001']);
  expect(useAccountWishlist.getState()).toMatchObject({ userId: 'account-a', ids: ['OVL-002', 'OVL-003', 'OVL-001'], status: 'ready' });
  expect(useLocalFavorites.getState().ids).toEqual([]);
  expect(localStorage.getItem()).toBeNull();
});

it('keeps guest items when a remote write fails and offers a retry', async () => {
  const localStorage = storage(JSON.stringify(['OVL-004']));
  vi.stubGlobal('localStorage', localStorage);
  repo.read.mockResolvedValueOnce(['OVL-005']).mockResolvedValueOnce(['OVL-005']).mockResolvedValueOnce(['OVL-005', 'OVL-004']);
  repo.add.mockRejectedValue(new Error('offline'));
  const { useLocalFavorites } = await import('./useLocalFavorites');
  const { useAccountWishlist } = await import('./useAccountWishlist');

  await useAccountWishlist.getState().syncUser('account-a');
  expect(useAccountWishlist.getState().status).toBe('error');
  expect(useLocalFavorites.getState().ids).toEqual(['OVL-004']);
  expect(localStorage.getItem()).not.toBeNull();
  repo.add.mockResolvedValue(undefined);
  await useAccountWishlist.getState().syncUser('account-a', true);
  expect(useAccountWishlist.getState().status).toBe('ready');
  expect(useAccountWishlist.getState().ids).toEqual(['OVL-005', 'OVL-004']);
});

it('does not erase guest items if the server does not return the merged item', async () => {
  const localStorage = storage(JSON.stringify(['OVL-010']));
  vi.stubGlobal('localStorage', localStorage);
  repo.read.mockResolvedValue(['OVL-011']);
  const { useLocalFavorites } = await import('./useLocalFavorites');
  const { useAccountWishlist } = await import('./useAccountWishlist');

  await useAccountWishlist.getState().syncUser('account-a');
  expect(useAccountWishlist.getState().status).toBe('error');
  expect(useLocalFavorites.getState().ids).toEqual(['OVL-010']);
  expect(localStorage.getItem()).not.toBeNull();
});

it('drops the prior account from memory on logout and loads another account separately', async () => {
  vi.stubGlobal('localStorage', storage(null));
  repo.read.mockResolvedValueOnce(['OVL-006']).mockResolvedValueOnce(['OVL-007']);
  const { useAccountWishlist } = await import('./useAccountWishlist');
  await useAccountWishlist.getState().syncUser('account-a');
  useAccountWishlist.getState().clearUser();
  expect(useAccountWishlist.getState()).toMatchObject({ userId: null, ids: [], status: 'idle' });
  await useAccountWishlist.getState().syncUser('account-b');
  expect(useAccountWishlist.getState().ids).toEqual(['OVL-007']);
  expect(useAccountWishlist.getState().ids).not.toContain('OVL-006');
});

it('ignores a late server response after logout', async () => {
  vi.stubGlobal('localStorage', storage(null));
  let complete!: (ids: string[]) => void;
  repo.read.mockImplementation(() => new Promise<string[]>(resolve => { complete = resolve; }));
  const { useAccountWishlist } = await import('./useAccountWishlist');
  const syncing = useAccountWishlist.getState().syncUser('account-a');
  useAccountWishlist.getState().clearUser();
  complete(['OVL-012']);
  await syncing;
  expect(useAccountWishlist.getState()).toMatchObject({ userId: null, ids: [], status: 'idle' });
});

it('changes the displayed wishlist only after a confirmed write', async () => {
  vi.stubGlobal('localStorage', storage(null));
  repo.read.mockResolvedValue(['OVL-008']);
  const { useAccountWishlist } = await import('./useAccountWishlist');
  await useAccountWishlist.getState().syncUser('account-a');
  let complete!: () => void;
  repo.add.mockImplementation(() => new Promise<void>(resolve => { complete = resolve; }));
  const saving = useAccountWishlist.getState().toggle('OVL-009');
  expect(useAccountWishlist.getState().ids).toEqual(['OVL-008']);
  complete();
  expect((await saving).ok).toBe(true);
  expect(useAccountWishlist.getState().ids).toEqual(['OVL-008', 'OVL-009']);
  repo.remove.mockRejectedValue(new Error('offline'));
  expect((await useAccountWishlist.getState().toggle('OVL-008')).ok).toBe(false);
  expect(useAccountWishlist.getState().ids).toContain('OVL-008');
});
