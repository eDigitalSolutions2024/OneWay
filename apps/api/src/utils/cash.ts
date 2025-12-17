// src/utils/cash.ts
export const DENOMS = {
  billetes: [1000, 500, 200, 100, 50, 20],
  monedas:  [20, 10, 5, 2, 1, 0.5, 0.2, 0.1],
};

export type BreakdownItem = { value: number; qty: number; total: number };

export function emptyBreakdown(): BreakdownItem[] {
  return [...DENOMS.billetes, ...DENOMS.monedas].map(v => ({ value: v, qty: 0, total: 0 }));
}

export function recalcTotals(items: BreakdownItem[]): { items: BreakdownItem[]; sum: number } {
  let sum = 0;
  const next = items.map(it => {
    const total = +(it.value * (it.qty || 0)).toFixed(2);
    sum += total;
    return { ...it, total };
  });
  return { items: next, sum: +sum.toFixed(2) };
}
