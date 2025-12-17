// apps/api/src/routes/devices.ts
import { Router } from "express";
import { openCashDrawerRaw } from "../utils/print.js"; // ojo la extensión .js en ESM

const router = Router();

router.post("/cashdrawer/open", async (_req, res) => {
  try {
    await openCashDrawerRaw();
    res.json({ ok: true });
  } catch (e: any) {
    console.error("[cashdrawer] error:", e);
    res.status(500).json({ error: e?.message || "No se pudo abrir el cajón" });
  }
});

export default router;
