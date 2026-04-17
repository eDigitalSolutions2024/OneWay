import { Router } from "express";
import { UserAtlas } from "../models/UserAtlas";

const router = Router();

/** POS API KEY */
function requirePosKey(req: any, res: any, next: any) {
  const got = String(req.headers["x-api-key"] || "");
  const expected = String(process.env.POS_API_KEY || "");
  if (!expected) return res.status(500).json({ ok: false, error: "POS_API_KEY_NOT_CONFIGURED" });
  if (!got || got !== expected) return res.status(401).json({ ok: false, error: "POS_API_KEY_INVALID" });
  next();
}

/** Extrae uid desde un QR fijo tipo lc_user:USER_ID */
function extractUidFromQr(raw: string) {
  let s = String(raw || "").trim();

  if (!s) return "";

  // quita espacios, enters, tabs
  s = s.replace(/\s+/g, "");

  // intenta decode por si el scanner mete algo codificado
  try {
    s = decodeURIComponent(s);
  } catch {}

  // formato directo
  if (s.startsWith("lc_user:")) {
    return s.replace("lc_user:", "").trim();
  }

  // fallback: si el scanner pegó basura antes del valor
  const idx = s.indexOf("lc_user:");
  if (idx >= 0) {
    const clean = s.slice(idx).split("&")[0].trim();
    return clean.replace("lc_user:", "").trim();
  }

  return "";
}

router.post("/pos/scan-qr", requirePosKey, async (req, res) => {
  try {
    const raw = String(req.body?.qrToken || "");
    if (!raw.trim()) {
      return res.status(400).json({ ok: false, error: "QR_TOKEN_REQUIRED" });
    }

    const userId = extractUidFromQr(raw);

    if (!userId) {
      console.log("[scan-qr] raw inválido:", JSON.stringify(raw));
      return res.status(400).json({ ok: false, error: "QR_INVALID" });
    }

    const User = UserAtlas();
    
const user = await User.findById(userId).select(
  "_id name username email avatarConfig points lifetimePoints pointsHistory"
);
    if (!user) {
      return res.status(404).json({ ok: false, error: "USER_NOT_FOUND" });
    }

    return res.json({ ok: true, user });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});

export default router;