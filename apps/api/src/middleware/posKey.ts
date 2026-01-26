import { Request, Response, NextFunction } from "express";

export function requirePosKey(req: Request, res: Response, next: NextFunction) {
  const key = (req.header("x-api-key") || "").trim();

  const keys = [
    process.env.POS_API_KEY,
    ...(process.env.POS_API_KEYS ? process.env.POS_API_KEYS.split(",") : []),
  ]
    .filter(Boolean)
    .map((k) => String(k).trim())
    .filter((k) => k.length > 0);

  if (!key || !keys.includes(key)) {
    return res.status(401).json({ error: "INVALID_POS_KEY" });
  }

  next();
}
