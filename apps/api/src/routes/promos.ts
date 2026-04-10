import { Router } from "express";
import { PromoModel } from "../models/Promo.js";
import { requirePosKey } from "../middleware/posKey";


async function notifyNewPromo(created: any) {
  try {
    const APP_API_URL = process.env.APP_API_URL || "https://app.londoncafejrz.com/api";
    const INTERNAL_PUSH_KEY = process.env.INTERNAL_PUSH_KEY || "";

    if (!INTERNAL_PUSH_KEY) {
      console.log("⚠️ INTERNAL_PUSH_KEY no configurado, se omite push de promo");
      return;
    }

    const res = await fetch(`${APP_API_URL}/internal/push/new-promo`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-key": INTERNAL_PUSH_KEY,
      },
      body: JSON.stringify({
        promoId: String(created?._id || ""),
        title: created?.title || "Nueva promoción",
        description: created?.description || "",
        tag: created?.tag || "",
        imageUrl: created?.imageUrl || "",
      }),
    });

    const data = await res.json().catch(() => ({}));
    console.log("📣 notifyNewPromo status:", res.status, data);
  } catch (err: any) {
    console.error("❌ notifyNewPromo error:", err?.message || err);
  }
}


const router = Router();

/**
 * PUBLICO (para londoncafe-app):
 * GET /api/promos
 */
router.get("/", async (req, res) => {
  try {
    const Promo = PromoModel();
    // solo activas por defecto (puedes cambiar si quieres ver todo desde el POS)
    const onlyActive = req.query.all === "1" ? false : true;

    const q: any = {};
    if (onlyActive) q.active = true;

    // si usas startsAt/endsAt, aquí podrías filtrar por fecha actual
    const promos = await Promo.find(q).sort({ createdAt: -1 });

    res.json(promos);
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
});

/**
 * PROTEGIDAS (solo POS):
 * POST /api/promos
 */
router.post("/", requirePosKey, async (req, res) => {
  try {
    const Promo = PromoModel();
    const { title, description, tag, imageUrl, active, startsAt, endsAt } = req.body || {};
    if (!title) return res.status(400).json({ error: "MISSING_TITLE" });

    const created = await Promo.create({
      title,
      description,
      tag,
      imageUrl,
      active: active !== undefined ? Boolean(active) : true,
      startsAt: startsAt ? new Date(startsAt) : null,
      endsAt: endsAt ? new Date(endsAt) : null,
    });

    notifyNewPromo(created).catch((e: any) => {
      console.error("❌ notifyNewPromo async:", e?.message || e);
    });

    res.json(created);
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
});

/**
 * PUT /api/promos/:id
 */
router.put("/:id", requirePosKey, async (req, res) => {
  try {
    const Promo = PromoModel();
    const { id } = req.params;
    const patch = req.body || {};

    const updated = await Promo.findByIdAndUpdate(id, patch, { new: true });
    if (!updated) return res.status(404).json({ error: "NOT_FOUND" });

    res.json(updated);
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
});

/**
 * DELETE /api/promos/:id
 * (yo recomiendo soft delete: active=false)
 */
router.delete("/:id", requirePosKey, async (req, res) => {
  try {
    const Promo = PromoModel();
    const { id } = req.params;

    const updated = await Promo.findByIdAndUpdate(id, { active: false }, { new: true });
    if (!updated) return res.status(404).json({ error: "NOT_FOUND" });

    res.json({ ok: true });
  } catch (e: any) {
    console.error(e);
    res.status(500).json({ error: "SERVER_ERROR" });
  }
});

export default router;
