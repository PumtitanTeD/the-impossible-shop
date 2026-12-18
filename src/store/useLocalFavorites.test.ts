import { afterEach, expect, it, vi } from 'vitest';

const key = 'ovl111-v3-favorites';

function storage(initial: string | null = null) {
  let value = initial;
  return {
    getItem: (_key: string) => value,
    setItem: (_key: string, next: string) => { value = next; },
    removeItem: (_key: string) => { value = null; },
  };
}

afterEach(() => vi.unstubAllGlobals());

it('keeps a saved artifact after the store reloads and removes it on the next toggle', async () => {
  const local = storage();
  vi.stubGlobal('localStorage', local);
  vi.resetModules();
  const first = (await import('./useLocalFavorites')).useLocalFavorites;
  expect(first.getState().toggle('OVL-001')).toBe(true);
  expect(JSON.parse(local.getItem(key)!)).toEqual(['OVL-001']);

  vi.resetModules();
  const reloaded = (await import('./useLocalFavorites')).useLocalFavorites;
  expect(reloaded.getState().ids).toEqual(['OVL-001']);
  expect(reloaded.getState().toggle('OVL-001')).toBe(true);
  expect(reloaded.getState().ids).toEqual([]);
});

it('ignores unknown or duplicate product IDs and never saves an unknown artifact', async () => {
  const local = storage(JSON.stringify(['OVL-002', 'OVL-002', 'unknown', 42]));
  vi.stubGlobal('localStorage', local);
  vi.resetModules();
  const favorites = (await import('./useLocalFavorites')).useLocalFavorites;
  expect(favorites.getState().ids).toEqual(['OVL-002']);
  expect(favorites.getState().toggle('unknown')).toBe(false);
  expect(favorites.getState().ids).toEqual(['OVL-002']);
});

it('does not claim a saved favorite when browser storage rejects the write', async () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error('blocked'); } });
  vi.resetModules();
  const favorites = (await import('./useLocalFavorites')).useLocalFavorites;
  expect(favorites.getState().toggle('OVL-003')).toBe(false);
  expect(favorites.getState().ids).toEqual([]);
});

it('clears guest items only when browser storage confirms the removal', async () => {
  const local = storage(JSON.stringify(['OVL-004']));
  vi.stubGlobal('localStorage', local);
  vi.resetModules();
  const favorites = (await import('./useLocalFavorites')).useLocalFavorites;
  expect(favorites.getState().clear()).toBe(true);
  expect(favorites.getState().ids).toEqual([]);
  expect(local.getItem(key)).toBeNull();
});
