// apps/api/src/routes/uploads.ts
import { Router } from "express";
import multer from "multer";
import path from "path";
import fs from "fs";
import { fileURLToPath } from "url";
import { requirePosKey } from "../middleware/posKey";

const router = Router();

// ✅ ESM-safe __dirname
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// ✅ Siempre guarda en apps/api/uploads/promos (no depende de process.cwd())
const promosDir = path.resolve(__dirname, "../../uploads/promos");
fs.mkdirSync(promosDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, promosDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const safeExt = [".jpg", ".jpeg", ".png", ".webp"].includes(ext) ? ext : ".jpg";
    const name = `promo_${Date.now()}_${Math.random().toString(16).slice(2)}${safeExt}`;
    cb(null, name);
  },
});

function fileFilter(_req: any, file: any, cb: any) {
  if (!file.mimetype?.startsWith("image/")) return cb(new Error("ONLY_IMAGES"));
  cb(null, true);
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
});

/**
 * POST /api/uploads/promo-image
 * Header: x-api-key
 * Body: form-data { image: File }
 */
router.post("/promo-image", requirePosKey, upload.single("image"), (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: "NO_FILE" });

  // ✅ URL pública (se sirve desde index.ts con /uploads static)
  const imageUrl = `/uploads/promos/${file.filename}`;
  res.json({ ok: true, imageUrl });
});

export default router;
