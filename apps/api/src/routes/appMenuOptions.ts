import { Router, Request, Response } from "express";
import { AppMenuOptionModel } from "../models/AppMenuOption";

const r = Router();

type Kind = "milk" | "temp" | "flavor";

function cleanLabel(x: any) {
  return String(x ?? "").trim();
}

function normalizeKind(x: any): Kind | null {
  const k = String(x ?? "").trim();
  return k === "milk" || k === "temp" || k === "flavor" ? (k as Kind) : null;
}
function normalizeExtraPrice(x: any) {
  const n = Number(x ?? 0);
  if (!Number.isFinite(n) || n < 0) return 0;
  return n;
}

// GET /api/app-menu-options?kind=flavor&active=true
r.get("/", async (req: Request, res: Response) => {
  const { kind = "", active } = req.query as any;

  const filter: any = {};
  const k = normalizeKind(kind);
  if (k) filter.kind = k;

  if (active === "false") filter.active = false;
  else if (active === "true" || active == null) filter.active = true;

  const items = await AppMenuOptionModel.find(filter).sort({
    kind: 1,
    sortOrder: 1,
    label: 1,
  });

  res.json(items);
});

// POST /api/app-menu-options
r.post("/", async (req: Request, res: Response) => {
  const kind = normalizeKind(req.body?.kind);
  const label = cleanLabel(req.body?.label);

  if (!kind) return res.status(400).json({ error: "BAD_KIND" });
  if (!label) return res.status(400).json({ error: "BAD_LABEL" });

  try {
    const created = await AppMenuOptionModel.create({
      kind,
      label,
      sortOrder: Number(req.body?.sortOrder ?? 0) || 0,
      active: req.body?.active !== false,
      extraPrice: normalizeExtraPrice(req.body?.extraPrice),
    });

    res.status(201).json(created);
  } catch (e: any) {
    if (String(e?.code) === "11000") return res.status(409).json({ error: "DUPLICATE" });
    throw e;
  }
});

// PUT /api/app-menu-options/:id
r.put("/:id", async (req: Request, res: Response) => {
  const patch: any = {};

  if (req.body?.kind != null) {
    const k = normalizeKind(req.body.kind);
    if (!k) return res.status(400).json({ error: "BAD_KIND" });
    patch.kind = k;
  }

  if (req.body?.label != null) {
    const label = cleanLabel(req.body.label);
    if (!label) return res.status(400).json({ error: "BAD_LABEL" });
    patch.label = label;
  }

  if (req.body?.active != null) patch.active = !!req.body.active;
  if (req.body?.sortOrder != null) patch.sortOrder = Number(req.body.sortOrder) || 0;
  if (req.body?.extraPrice != null) {
  patch.extraPrice = normalizeExtraPrice(req.body.extraPrice);
}

  try {
    const updated = await AppMenuOptionModel.findByIdAndUpdate(req.params.id, patch, { new: true });
    if (!updated) return res.status(404).json({ error: "NOT_FOUND" });
    res.json(updated);
  } catch (e: any) {
    if (String(e?.code) === "11000") return res.status(409).json({ error: "DUPLICATE" });
    throw e;
  }
});

// DELETE /api/app-menu-options/:id  (soft delete)
r.delete("/:id", async (req: Request, res: Response) => {
  const updated = await AppMenuOptionModel.findByIdAndUpdate(
    req.params.id,
    { active: false },
    { new: true }
  );

  if (!updated) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true });
});

export default r;