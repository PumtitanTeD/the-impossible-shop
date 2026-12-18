import { create } from 'zustand';
import { staticProducts } from '../data/staticCatalog';

const storageKey = 'ovl111-v3-favorites';
const productIds = new Set(staticProducts.map(product => product.id));

function readFavorites(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
    return Array.isArray(saved)
      ? [...new Set(saved.filter((id): id is string => typeof id === 'string' && productIds.has(id)))]
      : [];
  } catch {
    return [];
  }
}

type LocalFavorites = {
  ids: string[];
  toggle: (id: string) => boolean;
  clear: () => boolean;
};

export const useLocalFavorites = create<LocalFavorites>((set, get) => ({
  ids: readFavorites(),
  toggle: id => {
    if (!productIds.has(id)) return false;
    const current = get().ids;
    const next = current.includes(id) ? current.filter(saved => saved !== id) : [...current, id];
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      set({ ids: next });
      return true;
    } catch {
      return false;
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(storageKey);
      set({ ids: [] });
      return true;
    } catch {
      return false;
    }
  },
}));
