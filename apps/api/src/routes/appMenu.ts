import { Router } from "express";
import { AppMenuItemModel } from "../models/AppMenuItem.js";

const r = Router();

r.get("/", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();

  const { q = "", category = "", active } = req.query as any;
  const filter: any = {};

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

r.post("/", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();
  const item = await AppMenuItem.create(req.body);
  res.status(201).json(item);
});

r.put("/:id", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();
  const updated = await AppMenuItem.findByIdAndUpdate(req.params.id, req.body, { new: true });
  if (!updated) return res.status(404).json({ error: "NOT_FOUND" });
  res.json(updated);
});

r.delete("/:id", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();
  const deleted = await AppMenuItem.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true });
});

export default r;
