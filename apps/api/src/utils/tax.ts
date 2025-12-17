// apps/api/src/utils/tax.ts
export const IVA_RATE = 0.16;
export const TIP_SUGGESTIONS = [0.10, 0.15, 0.20];

type Mod = { priceDelta?: number };
type Item = {
  qty?: number;
  unitPrice?: number;
  modifiersApplied?: Mod[];
};

export function calcTotals(items: Item[], tipRate = 0) {
  const subtotal = items.reduce((acc, it) => {
    const qty = Number(it?.qty);
    const unit = Number(it?.unitPrice);
    const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 1;
    const safeUnit = Number.isFinite(unit) ? unit : 0;

    const mods = Array.isArray(it?.modifiersApplied)
      ? it!.modifiersApplied!.reduce((macc, m) => {
          const pd = Number(m?.priceDelta);
          return macc + (Number.isFinite(pd) ? pd : 0);
        }, 0)
      : 0;

    return acc + (safeUnit + mods) * safeQty;
  }, 0);

  const tax = +(subtotal * IVA_RATE).toFixed(2);
  const tip = +(subtotal * (Number(tipRate) || 0)).toFixed(2);
  const grandTotal = +(subtotal + tax + tip).toFixed(2);

  return { subtotal: +subtotal.toFixed(2), tax, tip, grandTotal };
}
