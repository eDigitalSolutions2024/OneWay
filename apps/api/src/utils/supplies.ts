// apps/api/src/utils/supplies.ts
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Product from "../models/Product.js";
import InventoryItem from "../models/InventoryItem.js";
import InventoryMovement from "../models/InventoryMovement.js";

export async function consumeSuppliesForOrder(orderId: string) {
  const order = await Order.findById(orderId).lean();
  if (!order) return { ok: false, reason: "order-not-found" };
  if ((order as any).inventoryDoneSupplies) return { ok: true, skipped: true };

  // acumular consumo total por itemId
  const consumeMap = new Map<string, number>(); // itemId -> qtyToSubtract

  for (const it of (order.items || [])) {
    const pid = String((it as any).productId || "");
    const qtyOrdered = Number((it as any).qty || 0);
    if (!pid || qtyOrdered <= 0) continue;

    const prod = await Product.findById(pid, { name: 1, ingredients: 1 }).lean();
    if (!prod) continue;

    const ings = Array.isArray((prod as any).ingredients) ? (prod as any).ingredients : [];
    for (const ing of ings) {
      const itemId = String(ing?.itemId || "");
      const perUnit = Number(ing?.qty || 0);
      if (!mongoose.isValidObjectId(itemId)) continue;
      if (!Number.isFinite(perUnit) || perUnit <= 0) continue;

      const total = +(perUnit * qtyOrdered).toFixed(4);
      consumeMap.set(itemId, +( (consumeMap.get(itemId) || 0) + total ).toFixed(4));
    }
  }

  if (consumeMap.size === 0) {
    // marca como hecho para no reintentar
    await Order.updateOne(
      { _id: orderId, inventoryDoneSupplies: { $ne: true } },
      { $set: { inventoryDoneSupplies: true } }
    );
    return { ok: true, affected: 0 };
  }

  const bulkOps = Array.from(consumeMap.entries()).map(([itemId, qty]) => ({
    updateOne: {
      filter: { _id: new mongoose.Types.ObjectId(itemId), active: { $ne: false } },
      update: [
        {
          $set: {
            stockQty: { $max: [0, { $subtract: ["$stockQty", qty] }] },
          },
        },
      ],
    },
  }));

  await InventoryItem.bulkWrite(bulkOps, { ordered: false });

  // Kardex (InventoryMovement)
  const movs = Array.from(consumeMap.entries()).map(([itemId, qty]) => ({
    itemId: new mongoose.Types.ObjectId(itemId),
    type: "out",
    qty: -qty, // negativo por consumo
    ref: `order:${orderId}`,
    by: "POS",
    at: new Date(),
  }));

  try {
    await InventoryMovement.insertMany(movs, { ordered: false });
  } catch (e: any) {
    console.error("[SUPPLIES] insertMany InventoryMovement falló:", e?.message);
  }

  // marca idempotente
  await Order.updateOne(
    { _id: orderId, inventoryDoneSupplies: { $ne: true } },
    { $set: { inventoryDoneSupplies: true } }
  );

  return { ok: true, affected: movs.length };
}
