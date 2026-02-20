import { Router } from "express";
import AppMenuItem from "../models/AppMenuItem";

const r = Router();

/**
 * GET /api/app-menu
 * - público (para la app)
 * - soporta ?active=true|false, ?q=texto, ?category=...
 */
r.get("/", async (req, res) => {
  const { q = "", category = "", active } = req.query as any;

  const filter: any = {};

  // active default: true si no viene
  if (active === "false") filter.active = false;
  else if (active === "true" || active == null) filter.active = true;

  if (category) filter.category = String(category);

  const text = String(q || "").trim();
  if (text) {
    filter.$or = [
      { title: { $regex: text, $options: "i" } },
      { description: { $regex: text, $options: "i" } },
    ];
  }

  const items = await AppMenuItem.find(filter).sort({
    category: 1,
    sortOrder: 1,
    title: 1,
  });

  res.json(items);
});

/**
 * POST /api/app-menu
 * - protegido con x-api-key (igual que promos)
 */
r.post("/", async (req, res) => {
  const item = await AppMenuItem.create(req.body);
  res.status(201).json(item);
});

/**
 * PUT /api/app-menu/:id
 */
r.put("/:id", async (req, res) => {
  const { id } = req.params;
  const updated = await AppMenuItem.findByIdAndUpdate(id, req.body, {
    new: true,
  });
  if (!updated) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(updated);
});

/**
 * DELETE /api/app-menu/:id
 * (puedes hacerlo soft-delete si prefieres, pero aquí lo borra)
 */
r.delete("/:id", async (req, res) => {
  const { id } = req.params;
  const deleted = await AppMenuItem.findByIdAndDelete(id);
  if (!deleted) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true });
});

export default r;
