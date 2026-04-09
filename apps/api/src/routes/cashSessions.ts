// apps/api/src/routes/cashsessions.ts
import { Router } from 'express'
import CashSession from '../models/CashSession.js'
import { LocalOrderModel } from "../models/Order.js";
import { LocalTableModel } from '../models/Table.js'

const router = Router()

const getOrder = () => LocalOrderModel()
const getTable = () => LocalTableModel()

/** Normaliza número */
function n(v: any) {
  const x = Number(v)
  return Number.isFinite(x) ? x : 0
}

/**
 * Monto "real" de la orden si NO hay payments:
 * - Usa totals.grandTotal si existe
 * - si no, subtotal + tax + tip
 * Nota: si NO quieres incluir propina en el corte, cambia:
 *   const grand = grandTotal || (subtotal + tax)   // sin tip
 */
function getOrderGrandTotal(o: any) {
  const subtotal = n(o?.totals?.subtotal)
  const tax = n(o?.totals?.tax)
  const tip = n(o?.totals?.tip)
  const grandTotal = n(o?.totals?.grandTotal)

  const grand = grandTotal > 0 ? grandTotal : (subtotal + tax + tip)
  return +grand.toFixed(2)
}

/** paidAt fallback robusto */
function getPaidAtFallback(o: any) {
  return (
    o?.paidAt ||
    (Array.isArray(o?.history) ? o.history.find((h: any) => h?.action === 'paid')?.at : null) ||
    new Date()
  )
}

/** Detecta si un pago cae dentro del rango */
function inRange(d: any, start: Date, end: Date) {
  if (!d) return false
  const dt = new Date(d)
  return dt >= start && dt <= end
}

/** Clasifica método */
function methodBucket(method: any) {
  const m = String(method || '').toLowerCase()
  if (m.includes('efect')) return 'efectivo'
  if (m.includes('tarj')) return 'tarjeta'
  if (m.includes('trans')) return 'transferencia'
  return 'efectivo'
}

// ---------------------------------------------------------------------------
// Iniciar turno
// ---------------------------------------------------------------------------
router.post('/start', async (req, res) => {
  const Order = getOrder()
  const Table = getTable()
  const { openingBreakdown = [], openingFloat = 0 } = req.body || {}

  await CashSession.updateMany({ status: 'open' }, { status: 'closed', closedAt: new Date() })

  const session = await CashSession.create({
    status: 'open',
    openingFloat: n(openingFloat),
    openingBreakdown,
    openedAt: new Date(),
  })

  res.json(session)
})

// ---------------------------------------------------------------------------
// Sesión abierta (o null)
// ---------------------------------------------------------------------------
router.get('/current', async (_req, res) => {
  const Order = getOrder()
  const Table = getTable()
  const s = await CashSession.findOne({ status: 'open' }).sort({ openedAt: -1 }).lean()
  res.json(s || null)
})

// ---------------------------------------------------------------------------
// Resumen en vivo del turno abierto
// ---------------------------------------------------------------------------
router.get('/current/summary', async (_req, res) => {
  const Order = getOrder()
  const Table = getTable()
  try {
    const open = await CashSession.findOne({ status: 'open' }).sort({ openedAt: -1 }).lean()
    if (!open) return res.json(null)

    const start = new Date(open.openedAt)
    const end = new Date()

    const orders = await Order.find({
      status: 'paid',
      $or: [
        { paidAt: { $gte: start, $lte: end } },
        { 'payments.paidAt': { $gte: start, $lte: end } },
        { history: { $elemMatch: { action: 'paid', at: { $gte: start, $lte: end } } } },
      ],
    }).lean()

    const tableIds = [...new Set(orders.map((o: any) => String(o.tableId)))].filter(Boolean)
    const tables = await Table.find({ _id: { $in: tableIds } }, { name: 1 }).lean()
    const tmap = new Map(tables.map((t: any) => [String(t._id), t.name]))

    let gross = 0, efectivo = 0, tarjeta = 0, transferencia = 0
    const rows: Array<{ tableName: string; orderId: string; amount: number; paidAt: Date; method?: string }> = []

    for (const o of orders as any[]) {
      const name = tmap.get(String(o.tableId)) || `Mesa ${String(o.tableId || '').slice(-4)}`
      const paidAtFallback = getPaidAtFallback(o)

      const paysInRange = (Array.isArray(o.payments) ? o.payments : [])
        .filter((p: any) => inRange(p?.paidAt, start, end))

      const payments = paysInRange.length
        ? paysInRange
        : [{
            method: 'Efectivo',
            amount: getOrderGrandTotal(o),
            paidAt: paidAtFallback,
          }]

      for (const p of payments as any[]) {
        const amt = n(p.amount)
        const when = (p as any).paidAt || paidAtFallback

        gross += amt

        const bucket = methodBucket(p.method)
        if (bucket === 'efectivo') efectivo += amt
        else if (bucket === 'tarjeta') tarjeta += amt
        else if (bucket === 'transferencia') transferencia += amt

        rows.push({
          tableName: name,
          orderId: String(o._id),
          amount: +amt.toFixed(2),
          paidAt: new Date(when),
          method: p.method,
        })
      }
    }

    rows.sort((a, b) => +new Date(a.paidAt) - +new Date(b.paidAt))

    res.json({
      gross: +gross.toFixed(2),
      byMethod: {
        efectivo: +efectivo.toFixed(2),
        tarjeta: +tarjeta.toFixed(2),
        transferencia: +transferencia.toFixed(2),
      },
      orders: rows,
    })
  } catch (err) {
    console.error('GET /cash-sessions/current/summary error:', err)
    res.status(500).json({ error: 'summary failed' })
  }
})

// ---------------------------------------------------------------------------
// Cerrar turno
// ---------------------------------------------------------------------------
router.post('/:id/close', async (req, res) => {
  const Order = getOrder()
  const Table = getTable()
  try {
    const { id } = req.params
    const {
      closingBreakdown = [],
      closingCashCount = 0,
      declared = {},
      gastos = [],
    } = req.body || {}

    const session: any = await CashSession.findById(id)
    if (!session || session.status !== 'open') {
      return res.status(400).json({ error: 'Sesión no encontrada o ya cerrada' })
    }

    const start = new Date(session.openedAt)
    const end = new Date()

    const orders = await Order.find({
      status: 'paid',
      $or: [
        { paidAt: { $gte: start, $lte: end } },
        { 'payments.paidAt': { $gte: start, $lte: end } },
        { history: { $elemMatch: { action: 'paid', at: { $gte: start, $lte: end } } } },
      ],
    }).lean()

    const tableIds = [...new Set(orders.map((o: any) => String(o.tableId)))].filter(Boolean)
    const tables = await Table.find({ _id: { $in: tableIds } }, { name: 1 }).lean()
    const tmap = new Map(tables.map((t: any) => [String(t._id), t.name]))

    let gross = 0, efectivo = 0, tarjeta = 0, transferencia = 0
    const rows: Array<{ tableName: string; orderId: string; amount: number; paidAt: Date; method?: string }> = []

    for (const o of orders as any[]) {
      const name = tmap.get(String(o.tableId)) || `Mesa ${String(o.tableId || '').slice(-4)}`
      const paidAtFallback = getPaidAtFallback(o)

      const paysInRange = (Array.isArray(o.payments) ? o.payments : [])
        .filter((p: any) => inRange(p?.paidAt, start, end))

      const payments = paysInRange.length
        ? paysInRange
        : [{
            method: 'Efectivo',
            amount: getOrderGrandTotal(o),
            paidAt: paidAtFallback,
          }]

      for (const p of payments as any[]) {
        const amt = n(p.amount)
        const when = (p as any).paidAt || paidAtFallback

        gross += amt

        const bucket = methodBucket(p.method)
        if (bucket === 'efectivo') efectivo += amt
        else if (bucket === 'tarjeta') tarjeta += amt
        else if (bucket === 'transferencia') transferencia += amt

        rows.push({
          tableName: name,
          orderId: String(o._id),
          amount: +amt.toFixed(2),
          paidAt: new Date(when),
          method: p.method,
        })
      }
    }

    rows.sort((a, b) => +new Date(a.paidAt) - +new Date(b.paidAt))

    session.status = 'closed'
    session.closedAt = new Date()
    session.closingBreakdown = closingBreakdown
    session.closingCashCount = n(closingCashCount)
    session.closingDeclared = {
      tarjeta: n((declared as any).tarjeta),
      transferencia: n((declared as any).transferencia),
    }

    session.gastos = (Array.isArray(gastos) ? gastos : [])
      .map((g: any) => ({
        concepto: String(g?.concepto || '').trim(),
        monto: n(g?.monto),
      }))
      .filter((g: any) => g.concepto || g.monto > 0)

    session.totals = {
      gross: +gross.toFixed(2),
      byMethod: {
        efectivo: +efectivo.toFixed(2),
        tarjeta: +tarjeta.toFixed(2),
        transferencia: +transferencia.toFixed(2),
      },
      orders: rows,
    }

    await session.save()
    res.json(session)
  } catch (err) {
    console.error('POST /cash-sessions/:id/close error:', err)
    res.status(500).json({ error: 'close failed' })
  }
})

// ---------------------------------------------------------------------------
// ADMIN: Purgar "mesas fantasma"
// ---------------------------------------------------------------------------
router.post('/cash-sessions/purge-ghost', async (req, res) => {
  const Order = getOrder()
  const Table = getTable()
  try {
    const {
      password,
      scope = 'all',
      orderId,
      tableId,
      hard = false,
      force = false,
    } = req.body || {}

    if (password !== 'Nahomiliam2013') {
      return res.status(401).json({ error: 'Clave incorrecta' })
    }

    const statusFilter = { status: { $in: ['open', 'sent_to_kitchen'] } }
    const baseFilter: any = { ...statusFilter }

    if (!force) {
      baseFilter.$or = [
        { items: { $size: 0 } },
        { 'totals.subtotal': { $lte: 0 } },
        { 'totals.grandTotal': { $lte: 0 } },
      ]
    }

    if (scope === 'order') {
      if (!orderId) return res.status(400).json({ error: 'orderId requerido' })
      baseFilter._id = orderId
    }

    if (scope === 'table') {
      if (!tableId) return res.status(400).json({ error: 'tableId requerido' })
      baseFilter.tableId = tableId
    }

    const matches = await Order.find(baseFilter).lean()
    if (!matches.length) {
      return res.json({ ok: true, matched: 0, affected: 0, hard, force, scope })
    }

    const ids = matches.map((m: any) => m._id)
    let affected = 0

    if (hard) {
      const del = await Order.deleteMany({ _id: { $in: ids } })
      affected = del.deletedCount || 0
    } else {
      const upd = await Order.updateMany(
        { _id: { $in: ids } },
        {
          $set: {
            status: 'void',
            voidedAt: new Date(),
            voidReason: force ? 'admin-force' : 'purge-ghost',
          },
          $push: {
            history: { action: force ? 'void-order' : 'void', at: new Date(), by: 'admin' },
          },
        }
      )
      affected = upd.modifiedCount || 0
    }

    const tablesUpd = await Table.updateMany(
      { currentOrderId: { $in: ids } },
      { $unset: { currentOrderId: "" }, $set: { status: 'free' } }
    )

    return res.json({
      ok: true,
      matched: matches.length,
      affected,
      hard,
      force,
      scope,
      tablesReleased: tablesUpd.modifiedCount || 0,
    })
  } catch (err) {
    console.error('POST /cash-sessions/purge-ghost error:', err)
    res.status(500).json({ error: 'purge failed' })
  }
})


// ---------------------------------------------------------------------------
// Obtener corte por día
// ---------------------------------------------------------------------------
router.get('/by-day', async (req, res) => {
  try {
    const { day } = req.query;

    if (!day) {
      return res.status(400).json({ error: 'Falta parámetro day (YYYY-MM-DD)' });
    }

const [y, m, d] = String(day).split('-').map(Number);

const start = new Date(y, m - 1, d, 0, 0, 0, 0);
const end = new Date(y, m - 1, d, 23, 59, 59, 999);

    // Rango del día completo
    /*const start = new Date(`${day}T00:00:00.000Z`);
    const end = new Date(`${day}T23:59:59.999Z`);*/

    const sessions = await CashSession.find({
      status: 'closed',
      closedAt: { $gte: start, $lte: end },
    }).sort({ closedAt: -1 });

    if (!sessions.length) {
      return res.json(null);
    }

    res.json(sessions);
  } catch (err) {
    console.error('GET /cash-sessions/by-day error:', err);
    res.status(500).json({ error: 'by-day failed' });
  }
});

export default router