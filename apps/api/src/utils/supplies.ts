// apps/api/src/utils/supplies.ts
import mongoose from "mongoose";
import { LocalOrderModel } from "../models/Order.js";
import Product from "../models/Product.js";
import InventoryItem from "../models/InventoryItem.js";
import InventoryMovement from "../models/InventoryMovement.js";




export async function consumeSuppliesForOrder(orderId: string) {
  const Order = LocalOrderModel();
  const order = await Order.findById(orderId).lean();
  if (!order) return { ok: false, reason: "order-not-found" };
  if ((order as any).inventoryDoneSupplies) return { ok: true, skipped: true };

  // acumular consumo total por itemId
  const consumeMap = new Map<string, number>(); // itemId -> qtyToSubtract

  const MILK_ML_PER_DRINK = 300;

  const milkItemNameByType: Record<string, string> = {
    entera: "Leche entera",
    deslactosada: "Leche deslactosada",
    soya: "Leche soya",
    almendra: "Leche almendra",
    coco: "Leche coco",
  };

  // cache para no hacer findOne por cada item
  const milkItemIdCache = new Map<string, string | null>();

  async function resolveMilkInventoryItemId(milkType: string): Promise<string | null> {
    const key = String(milkType || "").trim().toLowerCase();
    if (!key) return null;

    if (milkItemIdCache.has(key)) return milkItemIdCache.get(key)!;

    // en vez de "Leche soya", solo la palabra clave
    const milkKeywordByType: Record<string, string> = {
      entera: "entera",
      deslactosada: "deslactosada",
      soya: "soya",
      almendra: "almendra",
      coco: "coco",
    };

    const kw = milkKeywordByType[key];
    if (!kw) {
      milkItemIdCache.set(key, null);
      return null;
    }

    // ✅ Match tolerante: nombre contiene "leche" y contiene el tipo (soya/almendra/etc.)
    const found = await InventoryItem.findOne(
      {
        active: { $ne: false },
        $and: [
          { name: { $regex: /leche/i } },
          { name: { $regex: new RegExp(`\\b${kw}\\b`, "i") } },
        ],
      },
      { _id: 1, unit: 1, name: 1 }
    ).lean();

    const id = found ? String(found._id) : null;
    milkItemIdCache.set(key, id);

    if (!found) {
      console.warn(`[SUPPLIES] No encontré InventoryItem para milkType="${key}" (busqué: "leche" + "${kw}")`);
      return null;
    }

    // (Opcional) advertir si la unidad no es ml
    if (String((found as any).unit) !== "ml") {
      console.warn(`[SUPPLIES] ${String((found as any).name)} tiene unit="${(found as any).unit}". Recomendado: "ml".`);
    }

    return id;
  }

  for (const it of (order.items || [])) {
    const pid = String((it as any).productId || "");
    const qtyOrdered = Number((it as any).qty || 0);
    if (!pid || qtyOrdered <= 0) continue;

    // ✅ NUEVO: consumo de leche por selección (300ml por unidad)
    const milkType = String((it as any).milkType || "").trim().toLowerCase();
    if (milkType) {
      const milkItemId = await resolveMilkInventoryItemId(milkType);
      if (milkItemId && mongoose.isValidObjectId(milkItemId)) {
        const totalMilk = +(MILK_ML_PER_DRINK * qtyOrdered).toFixed(4);
        consumeMap.set(
          milkItemId,
          +((consumeMap.get(milkItemId) || 0) + totalMilk).toFixed(4)
        );
      } else {
        console.warn(`[SUPPLIES] No encontré InventoryItem para milkType="${milkType}".`);
      }
    }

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
