// apps/api/src/routes/uploads.ts
import { Router } from "express";
import multer from "multer";
import path from "path";

import { requirePosKey } from "../middleware/posKey";
import * as ftp from "basic-ftp"
import { Readable } from "stream";

const router = Router();

// ✅ Base pública donde se verán las imágenes (sin slash al final)
const PUBLIC_BASE_URL = (process.env.PUBLIC_BASE_URL || "http://localhost:4000").replace(/\/+$/, "");

// ✅ FTP creds (desde .env)
const FTP_HOST = process.env.FTP_HOST || "";
const FTP_USER = process.env.FTP_USER || "";
const FTP_PASS = process.env.FTP_PASS || "";
const FTP_PORT = Number(process.env.FTP_PORT || "21");
const FTP_SECURE = String(process.env.FTP_SECURE || "false").toLowerCase() === "true";

// ✅ Directorio remoto relativo al root del usuario FTP.
// En tu caso el usuario está encerrado en /public_html/uploads/promos, así que "/" está perfecto.
const FTP_REMOTE_DIR = (process.env.FTP_REMOTE_DIR || "/").replace(/\/+$/, "") || "/";

// Aviso en logs si falta algo
if (!FTP_HOST || !FTP_USER || !FTP_PASS) {
  console.warn("[uploads] Missing FTP env vars (FTP_HOST/FTP_USER/FTP_PASS). Uploads will fail.");
}

function fileFilter(_req: any, file: any, cb: any) {
  if (!file.mimetype?.startsWith("image/")) return cb(new Error("ONLY_IMAGES"));
  cb(null, true);
}

const upload = multer({
  storage: multer.memoryStorage(), // ✅ en memoria para mandarlo por FTP
  limits: { fileSize: 30 * 1024 * 1024 }, // 30MB
  fileFilter: (_req: any, file: any, cb: any) => {
    if (!file.mimetype?.startsWith("image/")) return cb(new Error("ONLY_IMAGES"));
    cb(null, true);
  },
});

function safeImageExt(originalName: string, mime: string) {
  const ext = path.extname(originalName || "").toLowerCase();
  const ok = [".jpg", ".jpeg", ".png", ".webp"];
  if (ok.includes(ext)) return ext;

  // fallback por mimetype
  if (mime === "image/png") return ".png";
  if (mime === "image/webp") return ".webp";
  return ".jpg";
}

async function uploadBufferToFtp(buffer: Buffer, remoteFilename: string) {
  const client = new ftp.Client(20_000);
  client.ftp.verbose = false;

  try {
    await client.access({
      host: FTP_HOST,
      user: FTP_USER,
      password: FTP_PASS,
      port: FTP_PORT,
      secure: FTP_SECURE,
    });

    // Si tu user FTP está encerrado en /public_html/uploads/promos,
    // entonces FTP_REMOTE_DIR="/" y no hace falta cd.
    if (FTP_REMOTE_DIR && FTP_REMOTE_DIR !== "/") {
      await client.ensureDir(FTP_REMOTE_DIR);
      await client.cd(FTP_REMOTE_DIR);
    }

    // ✅ Buffer -> Stream (evita el error source.once is not a function)
    const stream = Readable.from([buffer]);
    await client.uploadFrom(stream, remoteFilename);
  } finally {
    client.close();
  }
}

router.post("/promo-image", requirePosKey, upload.single("image"), async (req, res) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: "NO_FILE" });

    const ext = safeImageExt(file.originalname, file.mimetype);
    const rand = Math.random().toString(36).slice(2);
    const filename = `promo_${Date.now()}_${rand}${ext}`;

    // ✅ Subir a cPanel por FTP (tu user ya está encerrado en /uploads/promos)
    await uploadBufferToFtp(file.buffer, filename);

    // ✅ URL pública absoluta (esto es lo que guardas en Atlas)
    const imageUrl = `${PUBLIC_BASE_URL}/uploads/promos/${filename}`;

    return res.json({ ok: true, imageUrl });
  } catch (err: any) {
  console.error("[uploads] FTP upload error:", err);
  return res.status(500).json({
    error: "UPLOAD_FAILED",
    detail: err?.message || String(err),
    code: err?.code,
    name: err?.name,
  });
}
});


export default router;
