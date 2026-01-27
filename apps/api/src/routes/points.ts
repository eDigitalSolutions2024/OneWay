import { Router } from "express";
import jwt from "jsonwebtoken";
import { UserAtlas } from "../models/UserAtlas";

const router = Router();

function requirePosKey(req: any, res: any, next: any) {
  const got = String(req.headers["x-api-key"] || "");
  const expected = String(process.env.POS_API_KEY || "");
  if (!expected) return res.status(500).json({ ok: false, error: "POS_API_KEY_NOT_CONFIGURED" });
  if (!got || got !== expected) return res.status(401).json({ ok: false, error: "POS_API_KEY_INVALID" });
  next();
}

router.post("/pos/scan-qr", requirePosKey, async (req, res) => {
  try {
    const { qrToken } = req.body as { qrToken?: string };

    const raw = String(qrToken || "").trim();
    if (!raw) return res.status(400).json({ ok: false, error: "QR_TOKEN_REQUIRED" });

    // 1) Normaliza entrada (quita espacios/enters)
    const compact = raw.replace(/\s+/g, "");

    // 2) Si viene como URL: londoncafe://qr?token=...
    let candidate = compact;
    const mUrl = candidate.match(/token=([^&]+)/i);
    if (mUrl?.[1]) {
      try {
        candidate = decodeURIComponent(mUrl[1]);
      } catch {
        candidate = mUrl[1];
      }
    }

    // 3) Extrae "algo que parezca JWT" aunque venga con prefijos raros
    // Permitimos '?' porque tu scanner lo está metiendo, luego lo corregimos
    const mJwt = candidate.match(/[A-Za-z0-9\-_?]+?\.[A-Za-z0-9\-_?]+?\.[A-Za-z0-9\-_?]+/);
    if (!mJwt) {
      console.log("[scan-qr] raw token:", JSON.stringify(raw));
      console.log("[scan-qr] candidate:", JSON.stringify(candidate));
      return res.status(400).json({ ok: false, error: "QR_NOT_A_JWT" });
    }

    let token = mJwt[0];

    // 4) "Reparaciones" típicas de scanner/teclado wedge
    // - base64 -> base64url
    token = token.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
    // - tu scanner está usando '?' en vez de '_' o '-'
    token = token.replace(/\?/g, "_");

    console.log("[scan-qr] raw token:", JSON.stringify(raw));
    console.log("[scan-qr] extracted:", JSON.stringify(mJwt[0]));
    console.log("[scan-qr] repaired :", JSON.stringify(token));

    const secret = process.env.QR_JWT_SECRET || process.env.JWT_SECRET;
    if (!secret) return res.status(500).json({ ok: false, error: "MISSING_QR_SECRET" });

    let payload: any;
    try {
      payload = jwt.verify(token, secret); // ✅ ahora sí verifica algo “limpio”
    } catch (err: any) {
      console.log("[scan-qr] verify error:", err?.name, err?.message);
      return res.status(401).json({ ok: false, error: "QR_INVALID_OR_EXPIRED" });
    }

    const userId = payload?.uid || payload?.userId || payload?._id || payload?.id;
    if (!userId) return res.status(401).json({ ok: false, error: "QR_NO_USERID" });

    const User = UserAtlas();
    const user = await User.findById(userId).select("_id name username email avatarConfig");
    if (!user) return res.status(404).json({ ok: false, error: "USER_NOT_FOUND" });

    return res.json({ ok: true, user, exp: payload?.exp });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: "INTERNAL_ERROR" });
  }
});




export default router;
