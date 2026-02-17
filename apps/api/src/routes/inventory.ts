// apps/api/src/routes/inventory.ts
import { Router } from 'express';
import mongoose from 'mongoose';
import Product, { CATEGORIES } from '../models/Product.js';
import InventoryItem from '../models/InventoryItem.js';

const r = Router();

// Puedes moverlo a ENV. Si no existe, usa 1313 por defecto.
const ADMIN_PIN = process.env.ADMIN_PIN || '1313';

/** Helper: calcula alcance total (min floor(stockInsumo / qty)) y cuellos de botella */
function calcBuildable(
  recipe: Array<{ productId?: string; qty: number }>,
  mapStocks: Record<string, number>
) {
  if (!Array.isArray(recipe) || recipe.length === 0) {
    return { buildable: Infinity, bottlenecks: [] as Array<{ productId?: string; name?: string; reach: number }> };
  }
  let min = Infinity;
  const bottlenecks: Array<{ productId?: string; name?: string; reach: number }> = [];
  for (const it of recipe) {
    if (!it?.productId) continue; // solo calculamos cuando hay enlace a otro producto
    const stk = Number(mapStocks[it.productId] ?? 0);
    const need = Number(it.qty || 1);
    const reach = need > 0 ? Math.floor(stk / need) : 0;
    if (reach < min) min = reach;
    bottlenecks.push({ productId: it.productId, reach });
  }
  if (min === Infinity) min = 0; // no hubo líneas linkeadas → desconocido, lo tratamos como 0
  bottlenecks.sort((a, b) => a.reach - b.reach);
  return { buildable: min, bottlenecks };
}

/**
 * ✅ ALIAS INSUMOS
 * Si este router está montado en raíz:
 *   GET /insumos
 * Si está montado como /inventory:
 *   GET /inventory/insumos
 */
r.get('/insumos', async (_req, res) => {
  try {
    const items = await InventoryItem.find({ active: { $ne: false } })
      .sort({ name: 1 })
      .lean();
    res.json(items);
  } catch (err) {
    console.error('GET /insumos error:', err);
    res.status(500).json({ error: 'No se pudo cargar insumos' });
  }
});

// POST /insumos  (crear)
r.post('/insumos', async (req, res) => {
  try {
    const { name, unit, stockQty = 0, minStockQty = 0, avgCost = 0, category } = req.body || {};
    if (!name) return res.status(400).json({ error: 'name requerido' });
    if (!unit) return res.status(400).json({ error: 'unit requerido' });

    const doc = await InventoryItem.create({
      name: String(name).trim(),
      unit: String(unit).trim(),
      stockQty: Number(stockQty) || 0,
      minStockQty: Number(minStockQty) || 0,
      avgCost: Number(avgCost) || 0,
      category: category ? String(category).trim() : undefined,
      active: true,
    });

    res.status(201).json(doc);
  } catch (err: any) {
    console.error('POST /insumos error:', err);
    res.status(500).json({ error: 'No se pudo crear insumo', details: err?.message });
  }
});

// PUT /insumos/:id  (editar)
r.put('/insumos/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'id inválido' });

    const { name, unit, stockQty, minStockQty, avgCost, category, active } = req.body || {};
    const update: any = {};
    if (name != null) update.name = String(name).trim();
    if (unit != null) update.unit = String(unit).trim();
    if (stockQty != null) update.stockQty = Number(stockQty) || 0;
    if (minStockQty != null) update.minStockQty = Number(minStockQty) || 0;
    if (avgCost != null) update.avgCost = Number(avgCost) || 0;
    if (category != null) update.category = String(category).trim();
    if (active != null) update.active = Boolean(active);

    const doc = await InventoryItem.findByIdAndUpdate(id, { $set: update }, { new: true });
    if (!doc) return res.status(404).json({ error: 'Insumo no encontrado' });

    res.json(doc);
  } catch (err: any) {
    console.error('PUT /insumos/:id error:', err);
    res.status(500).json({ error: 'No se pudo actualizar insumo', details: err?.message });
  }
});

// DELETE /insumos/:id  (soft delete)
r.delete('/insumos/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'id inválido' });

    const doc = await InventoryItem.findByIdAndUpdate(id, { $set: { active: false } }, { new: true });
    if (!doc) return res.status(404).json({ error: 'Insumo no encontrado' });

    res.json({ ok: true });
  } catch (err: any) {
    console.error('DELETE /insumos/:id error:', err);
    res.status(500).json({ error: 'No se pudo eliminar insumo', details: err?.message });
  }
});


/** GET /inventory/products
 *  Devuelve productos enriquecidos con:
 *  - reorder
 *  - recipeResolved: [{ productId?, name, qty, unit, linked, linkedStock, linkedMin }]
 *  - buildable y bottlenecks (alcance total por insumos linkeados)
 *  - ingredientsResolved (insumos reales resueltos)
 */
r.get('/products', async (_req, res) => {
  try {
    const items = await Product.find().sort({ createdAt: -1 }).lean();

    // ✅ FIX: evitar truene si ingredients viene undefined en productos viejos
    const itemIds = new Set<string>();
    for (const p of items as any[]) {
      const ings = Array.isArray(p?.ingredients) ? p.ingredients : [];
      for (const ing of ings) {
        if (ing?.itemId) itemIds.add(String(ing.itemId));
      }
    }

    const invItems = itemIds.size
      ? await InventoryItem.find({
          _id: { $in: Array.from(itemIds).map(id => new mongoose.Types.ObjectId(id)) },
        }).lean()
      : [];

    const itemMap: Record<string, any> = {};
    for (const it of invItems as any[]) itemMap[String(it._id)] = it;

    // Mapa rápido de stock por _id (para lógica vieja buildable en recipe)
    const stockMap: Record<string, number> = {};
    for (const p of items as any[]) stockMap[String(p._id)] = Number(p.stock ?? 0);

    // --- Lógica vieja de recipeResolved (si aún tienes recipe con productId) ---
    const enriched = await Product.aggregate([
      { $addFields: { recipe: { $ifNull: ['$recipe', []] } } },
      { $unwind: { path: '$recipe', preserveNullAndEmptyArrays: true } },
      {
        $lookup: {
          from: 'products',
          localField: 'recipe.productId',
          foreignField: '_id',
          as: 'ri'
        }
      },
      {
        $addFields: {
          recipeResolved: {
            productId: '$recipe.productId',
            name: {
              $cond: [
                { $gt: [{ $size: '$ri' }, 0] },
                { $ifNull: [{ $first: '$ri.name' }, '$recipe.name'] },
                '$recipe.name'
              ]
            },
            qty: '$recipe.qty',
            unit: '$recipe.unit',
            linked: { $gt: [{ $size: '$ri' }, 0] },
            linkedStock: { $ifNull: [{ $first: '$ri.stock' }, null] },
            linkedMin: { $ifNull: [{ $first: '$ri.minStock' }, null] }
          }
        }
      },
      {
        $group: {
          _id: '$_id',
          doc: { $first: '$$ROOT' },
          recipeResolved: { $push: '$recipeResolved' }
        }
      },
      {
        $project: {
          _id: 0,
          product: '$doc',
          recipeResolved: {
            $filter: { input: '$recipeResolved', as: 'r', cond: { $ne: ['$$r.name', null] } }
          }
        }
      }
    ]);

    const byId: Record<string, any> = {};
    for (const e of enriched as any[]) byId[String(e.product._id)] = e;

    const out = (items as any[]).map((p) => {
      const recResolved = byId[String(p._id)]?.recipeResolved || [];

      const { buildable, bottlenecks } = calcBuildable(
        (Array.isArray(p.recipe) ? p.recipe : []).map((r: any) => ({
          productId: r?.productId ? String(r.productId) : undefined,
          qty: Number(r?.qty || 0)
        })),
        stockMap
      );

      const ings = Array.isArray(p?.ingredients) ? p.ingredients : [];

      return {
        ...p,
        reorder: Number(p.stock ?? 0) <= Number(p.minStock ?? 0),

        // compatibilidad
        recipeResolved: recResolved,
        buildable,
        bottlenecks,

        // ✅ lo que ya usas en UI (receta por insumos)
        ingredientsResolved: ings.map((ing: any) => {
          const it = itemMap[String(ing.itemId)];
          return {
            itemId: ing.itemId,
            qty: Number(ing.qty || 0),
            name: it?.name || "(insumo eliminado)",
            unit: it?.unit || "",
            stockQty: it?.stockQty ?? null,
            minStockQty: it?.minStockQty ?? null,
            active: it?.active ?? true,
          };
        }),
      };
    });

    res.json(out);
  } catch (err) {
    console.error('GET /inventory/products error:', err);
    res.status(500).json({ error: 'No se pudo cargar inventario' });
  }
});

r.get('/low-stock', async (_req, res) => {
  const items = await Product.find({ $expr: { $lte: ['$stock', '$minStock'] } }).sort({ stock: 1 }).lean();
  res.json(items.map(p => ({ ...p, reorder: true })));
});

// ALTAS
r.post('/products', async (req, res) => {
  const {
    name,
    price,
    category = 'General',
    stock = 0,
    minStock = 0,
    maxStock = 0,
    recipe = [],
    ingredients = [],
    showInMenu = true,
  } = req.body || {};

  if (!name || price == null) return res.status(400).json({ error: 'name y price son requeridos' });
  if (!CATEGORIES.includes(category)) return res.status(400).json({ error: 'Categoría inválida' });

  const p = await Product.create({
    name: String(name).trim(),
    price: Number(price),
    category,
    stock: Number(stock) || 0,
    minStock: Number(minStock) || 0,
    maxStock: Number(maxStock) || 0,
    showInMenu: Boolean(showInMenu),

    // compatibilidad vieja (si aún lo mandan)
    recipe: Array.isArray(recipe)
      ? recipe
          .filter(i => i?.name && i?.qty > 0)
          .map(i => ({
            productId:
              i.productId && mongoose.isValidObjectId(i.productId)
                ? new mongoose.Types.ObjectId(i.productId)
                : undefined,
            name: String(i.name).trim(),
            qty: Number(i.qty),
            unit: (i.unit ?? '').trim()
          }))
      : [],

    // ✅ nuevo estándar: receta por insumos
    ingredients: Array.isArray(ingredients)
      ? ingredients
          .filter(i => i?.itemId && i?.qty > 0)
          .map(i => ({
            itemId: mongoose.isValidObjectId(i.itemId) ? new mongoose.Types.ObjectId(i.itemId) : undefined,
            qty: Number(i.qty),
          }))
          .filter(i => i.itemId)
      : [],
  });

  res.status(201).json({ ...p.toObject(), reorder: p.stock <= p.minStock });
});

// EDICIÓN (incluye receta, min/max, nombre, precio, categoría, showInMenu, ingredients)
r.put('/products/:id', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'id inválido' });

  const { name, price, category, minStock, maxStock, recipe, ingredients, showInMenu } = req.body || {};
  if (category && !CATEGORIES.includes(category)) return res.status(400).json({ error: 'Categoría inválida' });

  const update: any = {};
  if (name != null) update.name = String(name).trim();
  if (price != null) update.price = Number(price);
  if (category != null) update.category = category;
  if (minStock != null) update.minStock = Number(minStock);
  if (maxStock != null) update.maxStock = Number(maxStock);
  if (showInMenu != null) update.showInMenu = Boolean(showInMenu);

  // ✅ FIX: guardar correctamente en update.ingredients
  if (Array.isArray(ingredients)) {
    update.ingredients = ingredients
      .filter(i => i?.itemId && i?.qty > 0)
      .map(i => ({
        itemId: mongoose.isValidObjectId(i.itemId)
          ? new mongoose.Types.ObjectId(i.itemId)
          : undefined,
        qty: Number(i.qty),
      }))
      .filter(i => i.itemId);
  }

  // compatibilidad vieja
  if (Array.isArray(recipe)) {
    update.recipe = recipe
      .filter(i => i?.name && i?.qty > 0)
      .map(i => ({
        productId:
          i.productId && mongoose.isValidObjectId(i.productId)
            ? new mongoose.Types.ObjectId(i.productId)
            : undefined,
        name: String(i.name).trim(),
        qty: Number(i.qty),
        unit: (i.unit ?? '').trim()
      }));
  }

  const p = await Product.findByIdAndUpdate(id, update, { new: true });
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });
  res.json({ ...p.toObject(), reorder: p.stock <= p.minStock });
});

// AJUSTE DE STOCK (absoluto o delta) con PIN
r.patch('/products/:id/stock', async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'id inválido' });

  const { delta, absolute, pin } = req.body || {};
  if (pin !== ADMIN_PIN) return res.status(403).json({ error: 'PIN inválido' });

  const p = await Product.findById(id);
  if (!p) return res.status(404).json({ error: 'Producto no encontrado' });

  if (typeof absolute === 'number' && !Number.isNaN(absolute)) {
    p.stock = Math.max(0, Math.floor(absolute));
  } else if (typeof delta === 'number' && !Number.isNaN(delta)) {
    p.stock = Math.max(0, Math.floor((p.stock || 0) + delta));
  } else {
    return res.status(400).json({ error: 'Envia delta o absolute numérico' });
  }

  await p.save();
  res.json({ ...p.toObject(), reorder: p.stock <= p.minStock });
});

/* ELIMINAR PRODUCTO */
r.delete('/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: 'id inválido' });

    const deleted = await Product.findByIdAndDelete(id);
    if (!deleted) return res.status(404).json({ error: 'Producto no encontrado' });

    res.json({ ...deleted.toObject(), deleted: true });
  } catch (err) {
    console.error('DELETE /inventory/products/:id error:', err);
    res.status(500).json({ error: 'No se pudo eliminar el producto' });
  }
});

r.get('/low-stock/export', async (_req, res) => {
  try {
    const items = await Product.find({ $expr: { $lte: ['$stock', '$minStock'] } })
      .sort({ stock: 1, name: 1 })
      .lean();

    const headers = ['Producto','Categoría','Precio','Stock','Mínimo','Máximo','Falta para mín.'];
    const rows = items.map(p => ([
      String(p.name || ''),
      String(p.category || ''),
      Number(p.price ?? 0).toFixed(2),
      Number(p.stock ?? 0),
      Number(p.minStock ?? 0),
      Number(p.maxStock ?? 0),
      Math.max(0, Number(p.minStock ?? 0) - Number(p.stock ?? 0)),
    ]));

    const esc = (v: any) => {
      const s = String(v ?? '');
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };

    const csvBody = [headers, ...rows].map(r => r.map(esc).join(',')).join('\r\n');
    const csv = `sep=,\r\n${csvBody}`;

    const d = new Date();
    const fname = `reorden-${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}.csv`;

    const bom = Buffer.from([0xEF, 0xBB, 0xBF]);
    const body = Buffer.concat([bom, Buffer.from(csv, 'utf8')]);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fname}"`);
    res.send(body);
  } catch (err) {
    console.error('GET /inventory/low-stock/export', err);
    res.status(500).json({ error: 'No se pudo generar el CSV' });
  }
});

export default r;
