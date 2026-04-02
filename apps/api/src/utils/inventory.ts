// apps/api/src/utils/inventory.ts
import { LocalOrderModel } from "../models/Order.js";
import Product from "../models/Product.js";



/**
 * Descuenta inventario por una orden pagada.
 * - Idempotente: sólo corre una vez por orden (marca order.inventoryDone = true).
 * - Si el producto tiene recipe[], descuenta ingredientes por nombre.
 * - Si NO tiene recipe[], descuenta el propio producto.
 * - No baja por debajo de 0.
 * - Guarda movimientos en order.inventoryMovements[] para auditoría.
 */
export async function consumeInventoryForOrder(orderId: string) {
 const Order = LocalOrderModel();
  const order = await Order.findById(orderId).lean();
  if (!order) return { ok: false, reason: "order-not-found" };
  if ((order as any).inventoryDoneProducts) return { ok: true, skipped: true };


  const bulkOps: any[] = [];
  const movements: Array<{
    product?: string;
    ingredient?: string;
    qty: number;
  }> = [];

  for (const it of order.items || []) {
    const pid = String(it.productId || "");
    const qtyOrdered = Number(it.qty || 0);
    if (!pid || qtyOrdered <= 0) continue;

    const prod = await Product.findById(pid, { name: 1, recipe: 1 }).lean();

    // Si no encontramos el producto, salta
    if (!prod) continue;

    // 1) Con receta: descuenta ingredientes por nombre (mismo collection "products")
    if (Array.isArray((prod as any).recipe) && (prod as any).recipe.length > 0) {
      for (const r of (prod as any).recipe) {
        const ingName = (r?.name || "").trim();
        const ingQty = Number(r?.qty || 0);
        if (!ingName || ingQty <= 0) continue;

        const total = +(ingQty * qtyOrdered).toFixed(4);

        // Busca ingrediente por nombre
        const ing = await Product.findOne({ name: ingName }, { _id: 1 }).lean();
        if (!ing) continue;

        bulkOps.push({
          updateOne: {
            filter: { _id: ing._id, stock: { $gte: 0 } },
            update: [
              {
                $set: {
                  stock: {
                    $max: [0, { $subtract: ["$stock", total] }],
                  },
                },
              },
            ],
          },
        });

        movements.push({
          product: String(prod.name),
          ingredient: ingName,
          qty: -total,
        });
      }
    } else {
      // 2) Sin receta: descuenta el propio producto
      bulkOps.push({
        updateOne: {
          filter: { _id: pid, stock: { $gte: 0 } },
          update: [
            {
              $set: {
                stock: {
                  $max: [0, { $subtract: ["$stock", qtyOrdered] }],
                },
              },
            },
          ],
        },
      });

      movements.push({
        product: String(prod.name),
        qty: -qtyOrdered,
      });
    }
  }

  if (bulkOps.length) {
    await Product.bulkWrite(bulkOps, { ordered: false });
  }

  await Order.updateOne(
    { _id: orderId, inventoryDoneProducts: { $ne: true } },
    {
      $set: { inventoryDoneProducts: true },
      $push: { inventoryMovements: { $each: movements.map(m => ({ ...m, at: new Date() })) } },
    }
  );


  return { ok: true, affected: movements.length };
}
