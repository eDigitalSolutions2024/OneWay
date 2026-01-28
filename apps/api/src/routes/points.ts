import { Router } from "express";
import jwt from "jsonwebtoken";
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

/** intenta sacar token=... de un deep link */
function extractTokenParam(raw: string) {
  const s = String(raw || "").trim().replace(/\s+/g, "");
  const m = s.match(/token=([^&]+)/i);
  if (!m?.[1]) return "";
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

/** fallback: busca JWT desde eyJ... */
function extractJwtFromEyJ(raw: string) {
  let s = String(raw || "").trim().replace(/\s+/g, "");
  // si trae prefijos raros, corta desde eyJ
  const start = s.indexOf("eyJ");
  if (start >= 0) s = s.slice(start);

  const m = s.match(/\b(eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)\b/);
  return m?.[1] || "";
}

router.post("/pos/scan-qr", requirePosKey, async (req, res) => {
  try {
    const raw = String(req.body?.qrToken || "");
    if (!raw.trim()) return res.status(400).json({ ok: false, error: "QR_TOKEN_REQUIRED" });

    // 1) Preferir token=... (deep link correcto)
    let token = extractTokenParam(raw);

    // 2) Si no hubo token=..., intentar eyJ...
    if (!token) token = extractJwtFromEyJ(raw);

    if (!token) {
      console.log("[scan-qr] raw:", JSON.stringify(raw));
      return res.status(400).json({ ok: false, error: "QR_NOT_A_JWT" });
    }

    // 3) Detecta mutación típica: JWT válido (base64url) NO debe traer '/' '+' '='
    // (puede traer '=' si alguien te lo dio base64 normal, pero en JWT normal no)
    if (/[+/]/.test(token)) {
      console.log("[scan-qr] ⚠️ token seems mutated (contains + or /). raw:", JSON.stringify(raw));
      console.log("[scan-qr] token:", token);
      // aquí puedes decidir: seguir intentando o abortar con error más claro
      // Yo recomiendo abortar para obligar a arreglar el scanner:
      return res.status(400).json({ ok: false, error: "QR_SCANNER_MUTATED_TOKEN" });
    }

    const secret = String(process.env.QR_JWT_SECRET || "");
    if (!secret) return res.status(500).json({ ok: false, error: "QR_JWT_SECRET_NOT_SET" });

    let payload: any;
    try {
      payload = jwt.verify(token, secret, { algorithms: ["HS256"] });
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
