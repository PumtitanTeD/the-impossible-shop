import { describe, expect, it } from 'vitest';
import { calculateTransfer } from './economy.js';

describe('Dream Coin transfer calculation', () => {
  it('moves exactly the listed amount and conserves the total', () => {
    const result = calculateTransfer(10000, 10000, 760);
    expect(result).toEqual({ buyerBalance: 9240, sellerBalance: 10760 });
    expect(result.buyerBalance + result.sellerBalance).toBe(20000);
  });
  it('accepts an exact balance and rejects insufficient balance', () => {
    expect(calculateTransfer(500, 0, 500)).toEqual({ buyerBalance: 0, sellerBalance: 500 });
    expect(() => calculateTransfer(499, 0, 500)).toThrow('Not enough Dream Coins');
  });
  it('rejects invalid amounts and unsafe integer overflow', () => {
    expect(() => calculateTransfer(100, 0, -1)).toThrow();
    expect(() => calculateTransfer(100, Number.MAX_SAFE_INTEGER, 1)).toThrow();
    expect(() => calculateTransfer(100, 2_147_483_647, 1)).toThrow('wallet limit');
  });
});
