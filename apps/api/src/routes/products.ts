import { Router } from "express";
import mongoose from "mongoose";
import ProductModel from "../models/Product.js";

const router = Router();

/**
 * PATCH /products/bulk  → actualiza varios a la vez
 * body: { updates: Array<{ _id: string, name?: string, category?: string, price?: number }> }
 */
router.patch("/bulk", async (req, res) => {
  try {
    const { updates = [] } = req.body || {};
    if (!Array.isArray(updates) || updates.length === 0) {
      return res.status(400).json({ error: "updates requerido" });
    }

    let count = 0;
    for (const u of updates) {
      if (!u?._id || !mongoose.isValidObjectId(u._id)) continue;
      const $set: any = {};
      if (typeof u.name === "string") $set.name = u.name.trim();
      if (typeof u.category === "string") $set.category = u.category.trim();
      if (u.price !== undefined) $set.price = Number(u.price) || 0;
      if (Object.keys($set).length === 0) continue;

      await ProductModel.findByIdAndUpdate(u._id, { $set });
      count++;
    }
    res.json({ ok: true, updated: count });
  } catch (err) {
    console.error("PATCH /products/bulk", err);
    res.status(500).json({ error: "bulk update failed", details: (err as any)?.message });
  }
});

/**
 * PATCH /products/:id  → actualiza un solo producto
 * body: { name?: string, category?: string, price?: number }
 */
router.patch("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(400).json({ error: "id inválido" });
    const { name, category, price } = req.body || {};

    const $set: any = {};
    if (typeof name === "string") $set.name = name.trim();
    if (typeof category === "string") $set.category = category.trim();
    if (price !== undefined) $set.price = Number(price) || 0;

    const updated = await ProductModel.findByIdAndUpdate(id, { $set }, { new: true });
    if (!updated) return res.status(404).json({ error: "Producto no encontrado" });
    res.json(updated);
  } catch (err) {
    console.error("PATCH /products/:id", err);
    res.status(500).json({ error: "update failed", details: (err as any)?.message });
  }
});


export default router;
