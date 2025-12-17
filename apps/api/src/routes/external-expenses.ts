import { Router } from "express";
import ExternalExpense from "../models/ExternalExpense.js";

const r = Router();

// Crear
r.post("/", async (req, res) => {
  try {
    const { date, concepto, monto, notes } = req.body || {};
    if (!date || !concepto || !(Number(monto) >= 0))
      return res.status(400).json({ error: "date, concepto y monto requeridos" });

    const doc = await ExternalExpense.create({
      date: new Date(date),
      concepto: String(concepto).trim(),
      monto: Number(monto) || 0,
      notes: (notes || "").trim() || undefined,
    });
    res.json(doc);
  } catch (e:any) {
    res.status(500).json({ error: e.message || "create failed" });
  }
});

// Listar por rango (incluye un solo día si start==end)
r.get("/", async (req, res) => {
  try {
    const { start, end } = req.query as { start?: string; end?: string };
    if (!start) return res.status(400).json({ error: "start requerido (YYYY-MM-DD)" });

    const from = new Date(start + "T00:00:00.000Z");
    const to   = new Date((end || start) + "T23:59:59.999Z");

    const rows = await ExternalExpense.find({ date: { $gte: from, $lte: to } })
      .sort({ date: 1, createdAt: 1 })
      .lean();

    res.json(rows);
  } catch (e:any) {
    res.status(500).json({ error: e.message || "list failed" });
  }
});

// Borrar (por id)
r.delete("/:id", async (req, res) => {
  try {
    await ExternalExpense.findByIdAndDelete(req.params.id);
    res.json({ ok: true });
  } catch (e:any) {
    res.status(500).json({ error: e.message || "delete failed" });
  }
});

export default r;
