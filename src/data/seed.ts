import productsJson from './products.json';
import type { DataState, Product } from '../types';

export function seedState(): DataState {
  return {
    schemaVersion: 1,
    users: [
      { id: 'nova', name: 'Nova Vale', balance: 10000, wishlist: [], following: [] },
      { id: 'lumi', name: 'Lumi Sol', balance: 10000, wishlist: [], following: [] },
      { id: 'orion', name: 'Orion Ash', balance: 10000, wishlist: [], following: [] },
    ],
    products: structuredClone(productsJson) as Product[],
    submissions: [], transactions: [], reports: [], currentUserId: 'nova', adminMode: false,
  };
}
