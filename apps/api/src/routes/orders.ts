import { Router } from 'express'
import mongoose from 'mongoose'
import fs from 'fs'
import os from 'os'
import path from 'path'
import PDFDocument from 'pdfkit'
import printer from 'pdf-to-printer'
import { execFile } from 'child_process'
import { consumeInventoryForOrder } from '../utils/inventory.js'
import { consumeSuppliesForOrder } from '../utils/supplies.js'

import { LocalOrderModel, AtlasOrderModel } from '../models/Order.js'
import { LocalTableModel, AtlasTableModel } from '../models/Table.js'
import ProductModel from '../models/Product.js'
import { calcTotals } from '../utils/tax.js'
import { UserAtlas } from '../models/UserAtlas.js'



// ===================== CONFIG CAJÓN (ENV) =====================
const DRAWER_ON_PRINT_BILL = process.env.DRAWER_ON_PRINT_BILL === '1' ? true : false // default: false
const DRAWER_ON_PAY_CASH   = process.env.DRAWER_ON_PAY_CASH   === '0' ? false : true // default: true

// Reemplaza tu sendDrawerPulse por esta versión
async function sendDrawerPulse() {
  // ESC p m t1 t2  ->  1B 70 00 19 FA  (abre Drawer #1)
  const pulse = Buffer.from([0x1B, 0x70, 0x00, 0x19, 0xFA])

  // 1) Intento con paquete "printer" (RAW). Requiere: npm i printer
  try {
    const mod: any = await import('printer') // dinámico por si no está instalado
    const getDefault = (mod.getDefaultPrinterName || mod.getDefaultPrinter)?.bind(mod)
    const defaultName =
      (typeof getDefault === 'function' ? await getDefault() : undefined)?.name || undefined

    const target =
      process.env.PRINTER_DRAWER ||
      process.env.PRINTER_CUSTOMER ||
      defaultName // cae a la predeterminada

    await new Promise<void>((resolve, reject) =>
      mod.printDirect({
        data: pulse,
        type: 'RAW',
        printer: target, // si es undefined, node-printer usa la predeterminada
        success: () => resolve(),
        error: (e: any) => reject(e),
      })
    )
    return
  } catch (e) {
    // Si no existe el paquete "printer" o falló, probamos fallback Windows
  }

  // 2) Fallback Windows: copiar binario a la impresora compartida
  if (process.platform === 'win32') {
    try {
      const tmp = path.join(os.tmpdir(), `drawer-${Date.now()}.bin`)
      fs.writeFileSync(tmp, pulse)
      // Nombre de recurso compartido (Panel de control → Uso compartido de impresora)
      const share =
        process.env.PRINTER_DRAWER_SHARE || process.env.PRINTER_CUSTOMER_SHARE || ''
      if (!share) throw new Error('Define PRINTER_DRAWER_SHARE en el .env')

      await new Promise<void>((resolve, reject) =>
        execFile('cmd', ['/c', 'copy', '/b', tmp, `\\\\localhost\\${share}`], (err) =>
          err ? reject(err) : resolve()
        )
      )
      fs.unlink(tmp, () => {})
      return
    } catch (e: any) {
      console.error('[DRAWER] Fallback Windows falló:', e?.message)
    }
  }

  console.warn(
    '[DRAWER] No se pudo abrir el cajón. Instala "printer" (npm i printer) o configura PRINTER_DRAWER_SHARE.'
  )
}

// ===== Helper: imprimir SIEMPRE en la impresora predeterminada =====
async function printPDFDefault(pdfPath: string) {
  const opts: any = { scale: 'fit' }
  if (process.platform === 'win32') opts.silent = true // sin diálogos
  await printer.print(pdfPath, opts) // <-- sin 'printer:' -> usa la predeterminada
  fs.unlink(pdfPath, () => {})
}

// Lista de mensajes aleatorios
const farewellMsgs = [
  "¡Gracias por tu visita! Que tengas un excelente día!",
  "Esperamos verte pronto, disfruta tu día!",
  "Tu sonrisa es nuestra mejor propina!",
  "Gracias por elegirnos, vuelve pronto!",
  "¡Que tu día sea tan especial como tu visita!",
  "Aquí siempre tendrás un lugar para volver.",
  "Gracias por compartir un momento con nosotros.",
  "¡Sigue disfrutando cada instante de tu día! ",
  "Nos vemos pronto, con más café y sonrisas!",
  "El mejor momento es el que compartiste aquí.",
  "Keep calm and enjoy your coffee!",
  "Thanks a latte for visiting us!",
  "Que tu camino siga con sabor a Londres",
  "Cheers! Vuelve pronto por más momentos especiales",
  "London vibes, good coffee & great company",
]

const r = Router()
const ADMIN_KEY = 'London1213'

const getLocalOrder = () => LocalOrderModel()
const getAtlasOrder = () => AtlasOrderModel()
const getLocalTable = () => LocalTableModel()
const getAtlasTable = () => AtlasTableModel()

function pickMilkType(selectedOptions: any) {
  const milk = String(selectedOptions?.milk || '').trim()
  return milk || undefined
}

function pickTemp(selectedOptions: any) {
  const temp = String(selectedOptions?.temp || '').trim()
  return temp || undefined
}

function pickFlavors(selectedOptions: any) {
  return Array.isArray(selectedOptions?.flavors)
    ? selectedOptions.flavors.map((x: any) => String(x).trim()).filter(Boolean)
    : []
}

function buildModifiersFromSelectedOptions(selectedOptions: any) {
  const mods: Array<{ name: string; priceDelta: number }> = []

  const milk = String(selectedOptions?.milk || '').trim()
  if (milk) {
    mods.push({ name: `Leche: ${milk}`, priceDelta: 0 })
  }

  const temp = String(selectedOptions?.temp || '').trim()
  if (temp) {
    mods.push({ name: `Temp: ${temp}`, priceDelta: 0 })
  }

  if (Array.isArray(selectedOptions?.flavors)) {
    for (const fl of selectedOptions.flavors) {
      const label = String(fl || '').trim()
      if (!label) continue
      mods.push({ name: `Sabor: ${label}`, priceDelta: 0 })
    }
  }

  return mods
}
/*if (typeof (getOrder() as any)?.findOne !== 'function') {
  console.error('[BOOT] Order.findOne no existe. Revisa el modelo de ../models/Order.js')
}

/* =================== helpers =================== */

const mm = (n: number) => n * 2.83465 // mm -> pt

function normalize(s: string) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
}

function isDrinkItem(it: any) {
  const cat = normalize(it?.categorySnapshot || it?.category || "");
  if (/\bbebida(s)?\b|\bbebidas?\s*(frias|frías|calientes)?\b|\bdrinks?\b/.test(cat)) {
    return true;
  }
  const name = normalize(it?.nameSnapshot || it?.name || "");
  const words = [
    "cafe","capuch","latte","mocha","espresso","te","jugo","refresco",
    "soda","agua","frappe","frappe","chocolate caliente","malteada",
    "limonada","naranjada","matcha","chai"
  ];
  return words.some((w) => new RegExp(`\\b${w}\\b`).test(name));
}

/** Compacta items iguales (misma descripción) para cocina/bar */
function compactItemsForKitchen(items: any[]) {
  const map = new Map<string, number>()
  for (const it of items || []) {
    const key =
        `${String(it.nameSnapshot || 'Producto').trim()}|${String(it.milkType || '').trim()}|${String(it.temp || '').trim()}`
    const qty = Number(it.qty || 1)
    map.set(key, (map.get(key) || 0) + qty)
  }
  return Array.from(map.entries()).map(([name, qty]) => ({ name, qty   }))
}

/** Hash sencillo para detectar reimpresiones (estable y barato) */
function hashPayload(obj: any) {
  const base = JSON.stringify(obj)
  let h = 0
  for (let i = 0; i < base.length; i++) h = (h + base.charCodeAt(i) * 131) >>> 0
  return String(h)
}

// ===== Helper: midiendo altura real antes de renderizar =====
function measureCustomerTicketHeight(
  order: any,
  table: any,
  conf: {
    PAGE_W: number
    MARGIN: number
    titleFont: number
    normalFont: number
    smallFont: number
    COL_NAME_W: number
    COL_AMT_W: number
  }
) {
  // Creamos un doc “fantasma” solo para heightOfString
  const doc = new PDFDocument({
    size: [conf.PAGE_W, 100000], // alto muy grande para medir
    margins: { top: 0, bottom: 0, left: 0, right: 0 },
  }) as any

  const W = conf.PAGE_W - conf.MARGIN * 2
  let y = conf.MARGIN + 6 // similar a margen top real

  const hrGap = 0.25 * 12 // aprox 3pt
  const lineAfterHr = 1.0  // grosor 1pt

  const moveDown = (em: number) => { y += em * 12 } // 1em~12pt aprox

  // header
  doc.font('Helvetica-Bold').fontSize(conf.titleFont)
  y += doc.heightOfString('London Cafe POS', { width: W, align: 'center' })
  moveDown(0.08)

  doc.font('Helvetica').fontSize(conf.smallFont + 1)
  y += doc.heightOfString('Gracias por su preferencia', { width: W, align: 'center' })
  moveDown(0.55)

  doc.font('Helvetica').fontSize(conf.normalFont)
  y += doc.heightOfString(`Mesa: ${table?.name || order.tableId}`, { width: W })
  y += doc.heightOfString(`Fecha: ${new Date().toLocaleString()}`, { width: W })
  moveDown(0.55)

  // hr
  y += lineAfterHr
  y += hrGap

  // columnas
  doc.font('Helvetica-Bold').fontSize(conf.normalFont)
  y += Math.max(
    doc.heightOfString('Descripcion', { width: conf.COL_NAME_W }),
    doc.heightOfString('Importe', { width: conf.COL_AMT_W })
  )
  moveDown(0.1)
  // hr
  y += lineAfterHr
  y += hrGap

  // items
  doc.font('Helvetica').fontSize(conf.normalFont)
  const maxNameLen = 52
  for (const it of order.items || []) {
    const qty = Number(it.qty || 1)
    const name = String(it.nameSnapshot || it.name || 'Producto').trim()
    const line = `${qty} x ${name.length > maxNameLen ? name.slice(0, maxNameLen - 1) + '…' : name}`

    const hLeft = doc.heightOfString(line, { width: conf.COL_NAME_W })
    const hRight = doc.heightOfString('$0.00', { width: conf.COL_AMT_W }) // altura similar
    y += Math.max(hLeft, hRight)
    y += 0.02 * 12 // micro gap
  }
  moveDown(0.16)
  // hr
  y += lineAfterHr
  y += hrGap

  // totales/desc
  const subtotal = +(order?.totals?.subtotal ?? 0)
  const previewDisc = null
  const payDisc = Array.isArray(order?.payments) && order.payments[0]?.discount ? order.payments[0].discount : null
  const totalsDisc = order?.totals && (order.totals.discountAmount || order.totals.discountRate)
    ? { amount: Number(order.totals.discountAmount || 0), rate: Number(order.totals.discountRate || 0) }
    : null
  const disc = previewDisc || payDisc || totalsDisc || null
  const discountAmount = disc ? +(Number(disc.amount || (subtotal * Number(disc.rate || 0))).toFixed(2)) : 0

  doc.font('Helvetica').fontSize(conf.normalFont)
  y += Math.max(
    doc.heightOfString('Subtotal', { width: conf.COL_NAME_W }),
    doc.heightOfString('$0.00', { width: conf.COL_AMT_W })
  )

  if (discountAmount > 0) {
    y += 0.03 * 12
    y += Math.max(
      doc.heightOfString('- Descuento', { width: conf.COL_NAME_W }),
      doc.heightOfString('-$0.00', { width: conf.COL_AMT_W })
    )
  }

  // TOTAL
  y += 0.06 * 12
  doc.font('Helvetica-Bold').fontSize(conf.titleFont)
  y += Math.max(
    doc.heightOfString('TOTAL', { width: conf.COL_NAME_W }),
    doc.heightOfString('$0.00', { width: conf.COL_AMT_W })
  )
  moveDown(0.2)
  // hr
  y += lineAfterHr
  y += hrGap

  // propina sugerida
  doc.font('Helvetica-Bold').fontSize(conf.normalFont)
  y += doc.heightOfString('Propina sugerida', { width: W })
  moveDown(0.04)

  doc.font('Helvetica').fontSize(conf.normalFont)
  const tipRowH = Math.max(
    doc.heightOfString('10%', { width: conf.COL_NAME_W }),
    doc.heightOfString('$0.00', { width: conf.COL_AMT_W })
  )
  y += tipRowH + 0.015 * 12
  y += tipRowH + 0.015 * 12
  y += tipRowH

  moveDown(0.18)
  // hr
  y += lineAfterHr
  y += hrGap

  // mensaje final
  doc.font('Helvetica-Oblique').fontSize(conf.smallFont)
  y += doc.heightOfString('Gracias por tu visita', { width: W, align: 'center' })

  // colchón extra fijo por cualquier redondeo
  y += 8

  // margen inferior real
  y += 8

  return y
}


/* ===================  routes: admin void item =================== */
r.post('/:id/void-item', async (req, res) => {
   const Order = getLocalOrder()
const Table = getLocalTable()
  try {
    const { index, password } = req.body || {}
    if (password !== ADMIN_KEY) return res.status(401).json({ error: 'Clave inválida' })
    if (typeof index !== 'number') return res.status(400).json({ error: 'index requerido' })

    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' })
    if (!order.items?.[index]) return res.status(404).json({ error: 'Ítem no encontrado' })

    order.items.splice(index, 1)
    const tipRate = 0
    order.totals = calcTotals(order.items as any, tipRate)
    order.history?.push({ at: new Date(), action: 'void_item', by: 'admin' })

    await order.save()
    res.json(order)
  } catch (err) {
    console.error('POST /orders/:id/void-item error:', err)
    res.status(500).json({ error: 'No se pudo anular el ítem', details: (err as any)?.message })
  }
})

/* ===================  TICKET CLIENTE (80mm) =================== */
// ⬇️ acepta previewDiscount para imprimir descuento en la cuenta previa al pago
 
/* ===================  TICKET CLIENTE (80mm) — página única, alto fijo =================== */
/* ===================  TICKET CLIENTE (80mm) — ancho completo =================== */
async function buildCustomerTicket80mm(
  order: any,
  table: any,
  opts?: { previewDiscount?: { kind?: string; rate?: number; amount?: number; name?: string } }
): Promise<string> {
  const mm = (n: number) => n * 2.83465
  const PAGE_W = mm(80)
  const PAGE_H = mm(350)             // alto fijo para evitar cortes
  const MARGIN = mm(1)               // ⬅️ márgenes laterales mínimos (1 mm)
  const W = PAGE_W - MARGIN * 2

  // Columnas: más espacio al importe para cifras grandes
  const COL_AMT_W = mm(30)
  const COL_NAME_W = W - COL_AMT_W

  // Tipografías grandes
  const itemsCount = Array.isArray(order?.items) ? order.items.length : 0
  const compact = itemsCount >= 12 // compacta si hay muchos artículos

  const titleFont  = compact ? 18 : 20
  const normalFont = compact ? 15 : 16
  const smallFont  = compact ? 12 : 13

  const filePath = path.join(os.tmpdir(), `ticket-${order._id}-${Date.now()}.pdf`)
  const doc = new PDFDocument({
    size: [PAGE_W, PAGE_H],
    margins: { top: mm(6), bottom: mm(10), left: MARGIN, right: MARGIN },
    compress: true,
    bufferPages: false,
  })
  const stream = fs.createWriteStream(filePath)
  doc.pipe(stream)

  const hr = () => {
    doc.moveTo(MARGIN, doc.y).lineTo(PAGE_W - MARGIN, doc.y)
       .strokeColor('#000').lineWidth(0.8).stroke()
    doc.moveDown(compact ? 0.16 : 0.2)
  }

  // Encabezado
  doc.font('Helvetica-Bold').fontSize(titleFont)
    .text('London Cafe POS', MARGIN, undefined, { width: W, align: 'center' })
  doc.moveDown(0.06)
  doc.font('Helvetica').fontSize(smallFont + 1)
    .text('Gracias por su preferencia', MARGIN, undefined, { width: W, align: 'center' })
  doc.moveDown(compact ? 0.4 : 0.5)

  // Mesa/Fecha
  doc.font('Helvetica').fontSize(normalFont)
  doc.text(`Mesa: ${table?.name || order.tableId}`, MARGIN, undefined, { width: W, align: 'left' })
  doc.text(`Fecha: ${new Date().toLocaleString()}`, MARGIN, undefined, { width: W, align: 'left' })
  doc.moveDown(compact ? 0.4 : 0.5)
  hr()

  // Cabecera columnas
  doc.font('Helvetica-Bold').fontSize(normalFont)
  doc.text('Descripción', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text('Importe', MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })
  doc.moveDown(compact ? 0.06 : 0.08)
  hr()

  // Ítems (casi todo el ancho, poco espacio vertical)
  doc.font('Helvetica').fontSize(normalFont)
  const maxNameLen = compact ? 54 : 52
  for (const it of (order.items || [])) {
    const qty = Number(it.qty || 1);

    const name = String(it.nameSnapshot || it.name || 'Producto').trim();
    const milk = String(it.milkType || '').trim();
    //const milkSuffix = milk ? ` (${milk})` : '';

    const unitBase = Number(it.unitPrice || 0);
    const baseAmt = +(qty * unitBase).toFixed(2);

    const mods = Array.isArray(it.modifiersApplied) ? it.modifiersApplied : [];
    const milkExtraPerUnit = mods
      .filter((m: any) => String(m?.name || '').toLowerCase().startsWith('leche:'))
      .reduce((acc: number, m: any) => acc + (Number(m?.priceDelta) || 0), 0);

    const milkExtraAmt = +(qty * milkExtraPerUnit).toFixed(2);

    // ✅ Línea principal: base
    const line = `${qty} x ${name}`;   
    doc.text(line, MARGIN, doc.y, { width: COL_NAME_W, align: 'left', lineGap: -0.6 });
    doc.text(`$${baseAmt.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right', lineGap: -0.6 });

    // ✅ Línea chiquita: + leche (en dos columnas)
if (milkExtraAmt > 0) {
  doc.moveDown(0.02);
  doc.font('Helvetica-Oblique').fontSize(smallFont);

  const milkLabel = milk ? ` ${milk}` : '';
  const yPos = doc.y; // 👈 congela la Y para que ambos textos queden en el mismo renglón

  // Izquierda: concepto
  doc.text(`+ leche${milkLabel}`, MARGIN, yPos, {
    width: COL_NAME_W,
    align: 'left',
  });

  // Derecha: importe
  doc.text(`+ $${milkExtraAmt.toFixed(2)}`, MARGIN + COL_NAME_W, yPos, {
    width: COL_AMT_W,
    align: 'right',
  });

  doc.font('Helvetica').fontSize(normalFont);
}

    doc.moveDown(compact ? 0.02 : 0.04);
  }

  doc.moveDown(compact ? 0.14 : 0.18)
  hr()

  // Totales / descuento
  const subtotal = +(order?.totals?.subtotal ?? 0)
  const previewDisc = opts?.previewDiscount || null
  const payDisc = Array.isArray(order?.payments) && order.payments[0]?.discount ? order.payments[0].discount : null
  const totalsDisc = order?.totals && (order.totals.discountAmount || order.totals.discountRate)
    ? {
        amount: Number(order.totals.discountAmount || 0),
        rate: Number(order.totals.discountRate || 0),
        kind: order.totals.discountKind || undefined,
        name: order.totals.discountName || undefined,
      }
    : null
  const disc = previewDisc || payDisc || totalsDisc || null
  const discountAmount = disc ? +(Number(disc.amount || (subtotal * Number(disc.rate || 0))).toFixed(2)) : 0
  const discountRate = disc ? Number(disc.rate || 0) : 0
  const discountPctLabel = discountRate > 0 ? ` (${Math.round(discountRate * 100)}%)` : ''
  const discountWho = disc?.name ? ` · ${String(disc.name)}` : ''
  const discountLabel =
    (disc?.kind === 'employee' || totalsDisc?.kind === 'employee' || previewDisc?.kind === 'employee')
      ? `Descuento empleado${discountPctLabel}${discountWho}`
      : `Descuento${discountPctLabel}${discountWho}`

  const netTotal = Math.max(0, +(subtotal - discountAmount).toFixed(2))

  doc.font('Helvetica').fontSize(normalFont)
  doc.text('Subtotal', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text(`$${subtotal.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })

  if (discountAmount > 0) {
    doc.moveDown(compact ? 0.02 : 0.03)
    doc.fillColor('#a00')
    doc.text(`- ${discountLabel}`, MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
    doc.text(`-$${discountAmount.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })
    doc.fillColor('#000')
  }

  doc.moveDown(compact ? 0.06 : 0.08)
  doc.font('Helvetica-Bold').fontSize(titleFont)
  doc.text('TOTAL', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text(`$${netTotal.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })
  doc.moveDown(compact ? 0.18 : 0.22)
  hr()

  // Propina sugerida
  const tipBase = netTotal
  const tip10 = +(tipBase * 0.10).toFixed(2)
  const tip15 = +(tipBase * 0.15).toFixed(2)
  const tip20 = +(tipBase * 0.20).toFixed(2)

  doc.font('Helvetica-Bold').fontSize(normalFont)
    .text('Propina sugerida', MARGIN, undefined, { width: W, align: 'left' })
  doc.moveDown(compact ? 0.04 : 0.05)

  doc.font('Helvetica').fontSize(normalFont)
  doc.text('10%', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text(`$${tip10.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })
  doc.moveDown(compact ? 0.015 : 0.02)

  doc.text('15%', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text(`$${tip15.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })
  doc.moveDown(compact ? 0.015 : 0.02)

  doc.text('20%', MARGIN, doc.y, { width: COL_NAME_W, align: 'left' })
  doc.text(`$${tip20.toFixed(2)}`, MARGIN + COL_NAME_W, doc.y, { width: COL_AMT_W, align: 'right' })

  doc.moveDown(compact ? 0.16 : 0.2)
  hr()

  // Mensaje final y un poco de “cola” para corte limpio
  const msg = farewellMsgs[Math.floor(Math.random() * farewellMsgs.length)]
  doc.font('Helvetica-Oblique').fontSize(smallFont)
    .text(msg, MARGIN, undefined, { width: W, align: 'center' })
  doc.moveDown(0.8)

  doc.end()
  await new Promise<void>((res, rej) => {
    stream.on('finish', () => res())
    stream.on('error', rej)
  })
  return filePath
}





/* ===================  TICKET COCINA / BAR (80mm) =================== */
async function buildKitchenTicket80mm(
  order: any,
  tableLabel: string,
  opts?: { title?: string; itemsOverride?: any[]; generalNotes?: string }
): Promise<string> {
  const PAGE_W = mm(80)
  const MARGIN_X = mm(3)
  const COL_QTY_W = mm(12)

  const filePath = path.join(os.tmpdir(), `kitchen-${order._id}-${Date.now()}-${opts?.title || 'K'}.pdf`)
  const doc = new PDFDocument({
    size: [PAGE_W, mm(200)],
    margins: { top: mm(5), bottom: mm(6), left: MARGIN_X, right: MARGIN_X },
  })
  const stream = fs.createWriteStream(filePath)
  doc.pipe(stream)

  const titleFont = 12
  const normalFont = 10
  const smallFont = 8

  const hr = () => {
    doc
      .moveTo(MARGIN_X, doc.y)
      .lineTo(PAGE_W - MARGIN_X, doc.y)
      .strokeColor('#000')
      .lineWidth(0.6)
      .stroke()
    doc.moveDown(0.25)
  }

  const isTakeaway = order?.serviceType === 'takeaway' || /llevar/i.test(String(tableLabel))

  doc.font('Helvetica-Bold').fontSize(titleFont).text(opts?.title || (isTakeaway ? 'PARA LLEVAR' : 'COCINA'), {
    align: 'center',
  })

  if (isTakeaway && order?.customerName) {
    doc.moveDown(0.1)
    doc.font('Helvetica').fontSize(normalFont).text(`Cliente: ${order.customerName}`, { align: 'center' })
  }

  doc.moveDown(0.1)
  doc.font('Helvetica').fontSize(normalFont).text(`Mesa: ${tableLabel}`, { align: 'center' })
  doc.moveDown(0.1)
  doc.fontSize(smallFont).text(new Date().toLocaleString(), { align: 'center' })
  hr()

  // Notas generales
  const notes = ((opts?.generalNotes ?? (order as any)?.generalNotes) || '').trim()
  if (notes) {
    doc.font('Helvetica-Bold').fontSize(normalFont).text('Notas:', { align: 'left' })
    doc.font('Helvetica').fontSize(normalFont).text(notes, { align: 'left' })
    doc.moveDown(0.2)
    hr()
  }

  // Títulos
  doc.font('Helvetica-Bold').fontSize(normalFont)
  doc.text('Cant.', MARGIN_X, doc.y, { width: COL_QTY_W })
  doc.text('Producto', MARGIN_X + COL_QTY_W, doc.y, { width: PAGE_W - MARGIN_X * 2 - COL_QTY_W })
  doc.moveDown(0.2)
  hr()

  const srcItems = opts?.itemsOverride ?? order.items
  const anyItemHasExtra = (srcItems || []).some((it: any) =>
    String(it?.notes || '').trim() !== '' ||
    String(it?.milkType || '').trim() !== '' ||
    String(it?.temp ?? it?.tempType ?? it?.temperature ?? '').trim() !== ''
  )

  doc.font('Helvetica').fontSize(normalFont)

  function splitMilkFromName(rawName: string) {
    const s = String(rawName || "").trim();
    const m = s.match(/^(.*?)\|([^|]*)\|([^|]*)\|?$/); // nombre|milk|temp
    if (m) return { cleanName: m[1].trim(), milkFromName: m[2].trim(), tempFromName: m[3].trim() };
    return { cleanName: s, milkFromName: "", tempFromName: "" };
  }

  if (anyItemHasExtra) {
    for (const it of srcItems || []) {
      const qty = Number(it?.qty || 1)
      const name = String(it?.nameSnapshot || it?.name || 'Producto').trim()

      // ✅ 1) SIEMPRE imprime Cant + Producto
      doc.text(String(qty), MARGIN_X, doc.y, { width: COL_QTY_W })
      doc.text(name, MARGIN_X + COL_QTY_W, doc.y, {
        width: PAGE_W - MARGIN_X * 2 - COL_QTY_W
      })

      // ✅ 2) Ahora imprime extras debajo
      const n = String(it?.notes || '').trim()
      const milk = String(it?.milkType || '').trim()

      const tempRaw = String(it?.temp ?? it?.tempType ?? it?.temperature ?? '').trim()
      const tempNorm = tempRaw
        .toLowerCase()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .trim()

      const tempLabel =
        tempNorm === 'frio' ? 'Frío' :
        tempNorm === 'caliente' ? 'Caliente' :
        (tempRaw ? tempRaw : '')

      if (milk || tempLabel) {
        const line = `Leche: ${milk || '—'}${tempLabel ? ` / ${tempLabel}` : ''}`
        doc.moveDown(0.05)
        doc.font('Helvetica-Oblique').fontSize(smallFont).text(line, MARGIN_X + COL_QTY_W, doc.y, {
          width: PAGE_W - MARGIN_X * 2 - COL_QTY_W
        })
        doc.font('Helvetica').fontSize(normalFont)
      }

      if (n) {
        doc.moveDown(0.05)
        doc.font('Helvetica-Oblique').fontSize(smallFont).text(`Nota: ${n}`, MARGIN_X + COL_QTY_W, doc.y, {
          width: PAGE_W - MARGIN_X * 2 - COL_QTY_W
        })
        doc.font('Helvetica').fontSize(normalFont)
      }

      doc.moveDown(0.2)
    }
  } else {
    const compact = compactItemsForKitchen(srcItems)
    for (const row of compact) {
      doc.text(String(row.qty), MARGIN_X, doc.y, { width: COL_QTY_W })
      const { cleanName, milkFromName, tempFromName } = splitMilkFromName(row.name);

      doc.text(cleanName, MARGIN_X + COL_QTY_W, doc.y, {
        width: PAGE_W - MARGIN_X * 2 - COL_QTY_W
      });

      if (milkFromName || tempFromName) {
        function normTemp(t: string) {
          return String(t || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/\p{Diacritic}/gu, "")
            .trim();
        }

        const t = normTemp(tempFromName);
        const tempLabel =
          t === "frio" ? "frio" :
          t === "caliente" ? "caliente" :
          (tempFromName ? tempFromName : "");

        const line = `Leche: ${milkFromName || '—'}${tempLabel ? ` / ${tempLabel}` : ''}`;

        doc.moveDown(0.05);
        doc.font('Helvetica-Oblique').fontSize(smallFont).text(line, MARGIN_X + COL_QTY_W, doc.y, {
          width: PAGE_W - MARGIN_X * 2 - COL_QTY_W
        });
        doc.font('Helvetica').fontSize(normalFont);
      }

      doc.moveDown(0.1);
    }
  }

  doc.moveDown(0.25)
  hr()
  doc.fontSize(smallFont).text('— fin —', { align: 'center' })

  doc.end()
  await new Promise<void>((res, rej) => {
    stream.on('finish', () => res())
    stream.on('error', rej)
  })
  return filePath
}

/* --------------------------------- routes ---------------------------------- */

// GET /orders
r.get('/', async (req, res) => {
  const LocalOrder = getLocalOrder();
  const AtlasOrder = getAtlasOrder();
  const LocalTable = getLocalTable();
  const AtlasTable = getAtlasTable();

  try {
    const { status, tableId } = req.query as { status?: string; tableId?: string };

    const buildFilter = () => {
      const filter: any = {};
      if (tableId) filter.tableId = tableId;
      if (status) {
        filter.status =
          status === 'open'
            ? { $in: ['open', 'sent_to_kitchen', 'pending', 'preparing', 'ready'] }
            : status;
      }
      return filter;
    };

    const filter = buildFilter();

    const [localOrders, atlasOrders] = await Promise.all([
      LocalOrder.find(filter).sort({ createdAt: -1 }).lean(),
      AtlasOrder.find(filter).sort({ createdAt: -1 }).lean(),
    ]);

    const localTableIds = [...new Set(localOrders.map((o: any) => String(o.tableId)))].filter(Boolean);
    const atlasTableIds = [...new Set(atlasOrders.map((o: any) => String(o.tableId)))].filter(Boolean);

    const [localTables, atlasTables] = await Promise.all([
      LocalTable.find({ _id: { $in: localTableIds } }, { name: 1 }).lean(),
      AtlasTable.find({ _id: { $in: atlasTableIds } }, { name: 1 }).lean(),
    ]);

    const localTmap = new Map(localTables.map((t: any) => [String(t._id), t.name]));
    const atlasTmap = new Map(atlasTables.map((t: any) => [String(t._id), t.name]));

    const localWithTable = localOrders.map((o: any) => ({
      ...o,
      dbSource: 'local',
      tableName: localTmap.get(String(o.tableId)) || `Mesa ${String(o.tableId).slice(-4)}`,
      customerName: o.customerName || o?.customer?.name || '',
    }));

    const atlasWithTable = atlasOrders.map((o: any) => ({
      ...o,
      dbSource: 'atlas',
      tableName: atlasTmap.get(String(o.tableId)) || o.tableLabel || `Mesa ${String(o.tableId).slice(-4)}`,
      customerName: o.customerName || o?.customer?.name || '',
    }));

    const orders = [...localWithTable, ...atlasWithTable].sort(
      (a: any, b: any) => +new Date(b.createdAt) - +new Date(a.createdAt)
    );

    res.json(orders);
  } catch (err) {
    console.error('GET /orders error:', err);
    res.status(500).json({ error: 'Error fetching orders', details: (err as any)?.message });
  }
});


// GET /orders/my/:userId
r.get('/my/:userId', async (req, res) => {
  const Order = getAtlasOrder()

  try {
    const { userId } = req.params

    if (!userId) {
      return res.status(400).json({ ok: false, error: 'USER_ID_REQUIRED' })
    }

    const orders = await Order.find({
      appUserId: userId,
      channel: 'online',
    })
      .sort({ createdAt: -1 })
      .lean()

    return res.json({
      ok: true,
      orders,
    })
  } catch (err) {
    console.error('GET /orders/my/:userId error:', err)
    return res.status(500).json({
      ok: false,
      error: 'MY_ORDERS_FAILED',
      details: (err as any)?.message,
    })
  }
})



// GET /orders/:id
r.get('/:id', async (req, res) => {
  const LocalOrder = getLocalOrder();
  const AtlasOrder = getAtlasOrder();

  try {
    let o = await LocalOrder.findById(req.params.id);
    let dbSource = 'local';

    if (!o) {
      o = await AtlasOrder.findById(req.params.id);
      dbSource = 'atlas';
    }

    if (!o) return res.status(404).json({ error: 'Orden no encontrada' });

    res.json({ ...o.toObject(), dbSource });
  } catch (err) {
    console.error('GET /orders/:id error:', err);
    res.status(500).json({ error: 'Error fetching order', details: (err as any)?.message });
  }
});

// POST /orders (create / add items)
r.post('/', async (req, res) => {
  const Order = getLocalOrder()
const Table = getLocalTable()
  try {
    const { tableId, items, tipRate = 0, customerName, serviceType, generalNotes } = req.body || {}
    if (!tableId || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Datos incompletos' })
    }

    // 1) snapshot
    const snap = await Promise.all(
      items.map(async (it: any, idx: number) => {
        let p: any = null
        if (it.productId && mongoose.isValidObjectId(it.productId)) {
          try {
            p = await ProductModel.findById(it.productId).lean()
          } catch (e) {
            console.warn(`[ORDERS] Product.findById fallo idx=${idx}:`, (e as any)?.message)
          }
        }
        const qty = Number(it.qty || 1)
        const unitPrice = Number(it.unitPrice ?? p?.price ?? 0)
        return {
          productId: it.productId,
          nameSnapshot: it.nameSnapshot ?? p?.name ?? 'Producto',
          categorySnapshot: it.categorySnapshot ?? p?.category ?? 'General',
          qty: Number.isFinite(qty) && qty > 0 ? qty : 1,
          unitPrice: Number.isFinite(unitPrice) ? unitPrice : 0,
          modifiersApplied: Array.isArray(it.modifiersApplied) ? it.modifiersApplied : [],
          notes: it.notes || '',
          milkType: it.milkType || undefined,
          temp: it.temp || undefined,
        }
      })
    )

    // 2) inferir tipo por nombre mesa
    let inferredType: 'dine-in' | 'takeaway' = 'dine-in'
    try {
      const t = await Table.findById(tableId, { name: 1 }).lean()
      if (t?.name && /llevar/i.test(t.name)) inferredType = 'takeaway'
    } catch {}

    const extra = {
      serviceType: (serviceType as 'dine-in' | 'takeaway' | undefined) ?? inferredType,
      customerName: (customerName || '').trim() || undefined,
    }

    // 3) actualizar o crear
    let order = await Order.findOne({ tableId, status: { $in: ['open', 'sent_to_kitchen'] } })

    if (order) {
      order.items.push(...snap)
      order.totals = calcTotals(order.items as any, tipRate)
      if (!order.customerName && extra.customerName) order.customerName = extra.customerName as any
      if (!order.serviceType && extra.serviceType) order.serviceType = extra.serviceType as any
      if (generalNotes) {
        const prev = (order as any).generalNotes || ''
        ;(order as any).generalNotes = prev ? prev + '\n' + String(generalNotes) : String(generalNotes)
      }
      order.history?.push({ at: new Date(), action: 'add_items', by: 'system' })
      await order.save()
    } else {
      const totals = calcTotals(snap as any, tipRate)
      order = await Order.create({
        tableId,
        items: snap,
        totals,
        status: 'open',
        payments: [],
        history: [{ at: new Date(), action: 'created', by: 'system' }],
        generalNotes: generalNotes ? String(generalNotes) : undefined,
        ...extra,
      } as any)
    }

    if (mongoose.isValidObjectId(tableId)) {
      await Table.findByIdAndUpdate(tableId, { status: 'open', currentOrderId: order._id })
    }

    res.status(201).json(order)
  } catch (err) {
    console.error('POST /orders error:', (err as any)?.stack || err)
    res.status(500).json({ error: 'Error creando/actualizando orden', details: (err as any)?.message })
  }
})
/** nombre -> qty (desde lista compacta) */
function mapFromCompact(list: { name: string; qty: number }[]) {
  const m = new Map<string, number>();
  for (const it of list) m.set(it.name, (m.get(it.name) || 0) + Number(it.qty || 0));
  return m;
}

function toCountMap(src: any): Map<string, number> {
  if (src && typeof src.get === 'function' && typeof src.keys === 'function') {
    const out = new Map<string, number>();
    for (const k of src.keys()) out.set(String(k), Number(src.get(k)) || 0);
    return out;
  }
  if (src instanceof Map) {
    const out = new Map<string, number>();
    for (const [k, v] of src.entries()) out.set(String(k), Number(v) || 0);
    return out;
  }
  const out = new Map<string, number>();
  for (const [k, v] of Object.entries(src || {})) out.set(String(k), Number(v) || 0);
  return out;
}

function diffPositive(
  newMap: Map<string, number>,
  oldAny: any
): { name: string; qty: number }[] {
  const out: { name: string; qty: number }[] = [];
  const oldMap = toCountMap(oldAny);
  for (const [name, qty] of newMap.entries()) {
    const prev = oldMap.get(name) || 0;
    const delta = qty - prev;
    if (delta > 0) out.push({ name, qty: delta });
  }
  return out;
}


/** Devuelve itemsOverride preservando notas para el delta.
 *  IMPORTANTE: toma las notas desde el FINAL de srcItems,
 *  porque los nuevos productos se agregan al final del arreglo.
 */
function kitchenKeyFromItem(it: any) {
  const name = String(it?.nameSnapshot || it?.name || "Producto").trim();
  const milk = String(it?.milkType || "").trim();
  const temp = String(it?.temp || "").trim();
  return `${name}|${milk}|${temp}`; // 👈 MISMA forma que compactItemsForKitchen
}

function makeItemsOverrideWithNotes(
  srcItems: any[],
  delta: { name: string; qty: number }[]
) {
  // delta.name viene de compactItemsForKitchen => "Producto|Leche"
  const needed = new Map<string, number>(delta.map(d => [String(d.name), Number(d.qty || 0)]));
  const keysInDelta = new Set<string>(delta.map(d => String(d.name)));

  const anyExtra = srcItems.some(it => {
    const key = kitchenKeyFromItem(it);
    return keysInDelta.has(key) && (
      String(it?.notes || "").trim() !== "" ||
      String(it?.milkType || "").trim() !== "" ||
      String(it?.temp || "").trim() !== ""     // ✅ IMPORTANTE
    );
  });

 function splitKeyName(raw: string) {
  const [name, milk, temp] = String(raw || "").split("|");
  return {
    name: (name || "").trim(),
    milk: (milk || "").trim(),
    temp: (temp || "").trim(),
  };
}

if (!anyExtra) {
  return delta.map(d => {
    const { name, milk, temp } = splitKeyName(d.name); // d.name = "Producto|milk|temp"
    return {
      nameSnapshot: name,          // ✅ limpio (sin pipes)
      qty: d.qty,
      notes: "",
      milkType: milk || null,      // ✅
      temp: temp || null,          // ✅
    };
  });
}

  const tmp: any[] = [];

  // Recorre del final (más nuevos)
  for (let idx = srcItems.length - 1; idx >= 0; idx--) {
    const it = srcItems[idx];
    const key = kitchenKeyFromItem(it);

    let left = needed.get(key) || 0;
    if (left <= 0) continue;

    const qty = Math.min(Number(it.qty || 1), left);

    for (let i = 0; i < qty; i++) {
      tmp.push({
        // Para el ticket, mandamos el nombre limpio (sin |leche) y milk separado
        nameSnapshot: String(it?.nameSnapshot || it?.name || "Producto").trim(),
        qty: 1,
        notes: String(it?.notes || "").trim(),
        milkType: it?.milkType ?? null,
        temp: it?.temp ?? null,
      });
    }

    needed.set(key, left - qty);
  }

  const out = tmp.reverse();

  // Si quedaron unidades sin encontrar, agrégalas sin extras
  for (const [key, left] of needed.entries()) {
    if (left > 0) {
      out.push({
        nameSnapshot: key, // fallback: viene con |milk
        qty: left,
        notes: "",
        milkType: null,
        temp: null,
      });
    }
  }

  return out;
}



// POST /orders/online
// POST /orders/online
r.post('/online', async (req, res) => {
  const Order = getAtlasOrder()
  const Table = getAtlasTable()

  try {
    const {
      source,
      paymentIntentId,
      paymentStatus,
      total,
      currency,
      items,
      customerName,
      name,
      nombre,
      customer,
      generalNotes,
      customerPhone,
      userId, // 👈 AGREGAR
    } = req.body || {}

    const finalCustomerName = String(
      customerName ||
      name ||
      nombre ||
      customer?.name ||
      customer?.fullName ||
      ''
    ).trim()

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'ITEMS_REQUIRED' })
    }

    // Evitar duplicados por reintento del mismo pago
    const cleanPaymentIntentId = String(paymentIntentId || '').trim()
    if (cleanPaymentIntentId) {
      const existing = await Order.findOne({ paymentIntentId: cleanPaymentIntentId }).lean()
      if (existing?._id) {
        return res.status(200).json({
          ok: true,
          order: existing,
          reused: true,
        })
      }
    }

    const snap = items.map((it: any) => {
      const qty = Math.max(1, Number(it?.qty || 1))
      const unitPrice = Number(it?.unitPrice || 0)
      const lineTotal = Number(it?.lineTotal || unitPrice * qty)
      const selectedOptions = it?.selectedOptions || {}

      const milk = pickMilkType(selectedOptions)
      const temp = pickTemp(selectedOptions)
      const flavors = pickFlavors(selectedOptions)
      const modifiersApplied = buildModifiersFromSelectedOptions(selectedOptions)

      return {
        productId: mongoose.isValidObjectId(it?.productId) ? it.productId : undefined,
        nameSnapshot: String(it?.title || it?.name || 'Producto').trim(),
        categorySnapshot: String(it?.categorySnapshot || it?.category || 'General').trim(),
        qty,
        unitPrice,
        lineTotal,
        modifiersApplied,
        notes: String(it?.notes || '').trim(),
        milkType: milk,
        temp,
        flavors,
        selectedOptions,
      }
    })

    const subtotal = +snap.reduce((acc: number, it: any) => acc + Number(it.lineTotal || 0), 0).toFixed(2)
    const grandTotal = +(Number(total || subtotal)).toFixed(2)

    // Crear una mesa virtual nueva por cada pedido
    const shortId =
      cleanPaymentIntentId
        ? cleanPaymentIntentId.slice(-6)
        : Date.now().toString().slice(-6)

    const createdTable = await Table.create({
      name: finalCustomerName
        ? `Online - ${finalCustomerName} - ${shortId}`
        : `Online - ${shortId}`,
      type: 'virtual',
      status: 'open',
      serviceMode: 'pickup',
      onlineOrder: true,
      customerName: finalCustomerName || undefined,
      customerPhone: String(customerPhone || '').trim() || undefined,
      reference: cleanPaymentIntentId || undefined,
    } as any)

console.log("[POS] req.body.customerName:", req.body?.customerName);
console.log("[POS] finalCustomerName:", finalCustomerName);

    const order = await Order.create({
      tableId: createdTable._id,
      source: source || 'app',
      channel: 'online',

      appUserId: userId || undefined,
      tableLabel: createdTable.name,

      status: 'pending',
      paymentStatus: 'paid',
      paymentIntentId: cleanPaymentIntentId || undefined,
      currency: String(currency || 'mxn').trim().toLowerCase(),

      serviceType: 'pickup',
      customerName: finalCustomerName || undefined,
      generalNotes: String(generalNotes || '').trim() || undefined,

      items: snap,

      totals: {
        subtotal,
        tax: 0,
        tip: 0,
        grandTotal,
      },

      payments: [
  {
    method: 'Transferencia',
    amount: grandTotal,
    paidAt: new Date(),
    reference: cleanPaymentIntentId || undefined,
    status: 'paid',
    note: 'Pago desde app / Stripe',
  },
],

      paidAt: new Date(),

      history: [
        {
          at: new Date(),
          action: 'created_from_app',
          by: 'app',
        },
      ],
    } as any)


    // 🔥 IMPRIMIR AUTOMÁTICO PARA PEDIDOS ONLINE
/*try {
  const sendRes = await fetch(`${process.env.POS_URL}/orders/${order._id}/send`, {
    method: 'POST',
  });

  const sendBody = await sendRes.json().catch(() => null);

  if (!sendRes.ok) {
    console.error('[ONLINE] Error al imprimir comanda:', sendBody || sendRes.status);
  } else {
    console.log('[ONLINE] Comanda enviada automáticamente');
  }
} catch (err) {
  console.error('[ONLINE] Error llamando /send:', err);
}*/


    console.log("[POS] order.customerName guardado:", order.customerName);

    await Table.findByIdAndUpdate(createdTable._id, {
      status: 'open',
      currentOrderId: order._id,
    })

    return res.status(201).json({
      ok: true,
      order,
      table: createdTable,
    })
  } catch (err) {
    console.error('POST /orders/online error:', err)
    return res.status(500).json({
      error: 'ONLINE_ORDER_CREATE_FAILED',
      details: (err as any)?.message,
    })
  }
})
/* ===================  enviar a cocina  =================== */
r.post('/:id/send', async (req, res) => {
  const Order = getLocalOrder()
const Table = getLocalTable()
  try {
    let order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' });

    const drinks = (order.items || []).filter(isDrinkItem);
    const food   = (order.items || []).filter((it: any) => !isDrinkItem(it));

    const compactDrinks = compactItemsForKitchen(drinks)
      .sort((a, b) => (a.name + a.qty).localeCompare(b.name + b.qty));
    const compactFood = compactItemsForKitchen(food)
      .sort((a, b) => (a.name + a.qty).localeCompare(b.name + b.qty));

    const barNowMap     = mapFromCompact(compactDrinks);
    const kitchenNowMap = mapFromCompact(compactFood);

    const prevBarMap     = (order as any)._barTotalsMap || {};
    const prevKitchenMap = (order as any)._kitchenTotalsMap || {};

    const barDelta     = diffPositive(barNowMap, prevBarMap);
    const kitchenDelta = diffPositive(kitchenNowMap, prevKitchenMap);

    if (barDelta.length === 0 && kitchenDelta.length === 0) {
      if (order.status !== 'sent_to_kitchen') {
        order.status = 'sent_to_kitchen';
        order.history?.push({ at: new Date(), action: 'sent_to_kitchen', by: 'system' });
        await order.save();
      }
      return res.json({ ok: true, skipped: true, reason: 'no_delta' });
    }

    if (order.status !== 'sent_to_kitchen') {
      order.status = 'sent_to_kitchen';
      order.history?.push({ at: new Date(), action: 'sent_to_kitchen', by: 'system' });
      await order.save();
    }

    let tableLabel = String(order.tableId);
    try {
      if (order.tableId && mongoose.isValidObjectId(order.tableId)) {
        const tbl = await Table.findById(order.tableId).lean();
        if (tbl?.name) tableLabel = tbl.name;
      }
    } catch (e) {
      console.warn('[ORDERS] No se pudo obtener nombre de mesa:', (e as any)?.message);
    }

    if (barDelta.length > 0) {
      try {
        const itemsOverride = makeItemsOverrideWithNotes(drinks, barDelta);
        const pdfBar = await buildKitchenTicket80mm(order, tableLabel, {
          title: 'BEBIDAS',
          itemsOverride,
          generalNotes: (order as any)?.generalNotes,
        });
        await printPDFDefault(pdfBar);
        await Order.findByIdAndUpdate(order._id, {
          $set: {
            _barTotalsMap: Object.fromEntries(barNowMap.entries()),
            barPrintedAt: new Date(),
          },
          $inc: { barPrintCount: 1 },
        });
      } catch (err) {
        console.error('Error al imprimir ticket BEBIDAS:', err);
      }
    }

    if (kitchenDelta.length > 0) {
      try {
        const itemsOverride = makeItemsOverrideWithNotes(food, kitchenDelta);
        const pdfK = await buildKitchenTicket80mm(order, tableLabel, {
          title: 'COCINA',
          itemsOverride,
          generalNotes: (order as any)?.generalNotes,
        });
        await printPDFDefault(pdfK);
        await Order.findByIdAndUpdate(order._id, {
          $set: {
            _kitchenTotalsMap: Object.fromEntries(kitchenNowMap.entries()),
            kitchenPrintedAt: new Date(),
          },
          $inc: { kitchenPrintCount: 1 },
        });
      } catch (err) {
        console.error('Error al imprimir ticket COCINA:', err);
      }
    }

    res.json({
      ok: true,
      orderId: order._id,
      printed: { bar: barDelta.length > 0, kitchen: kitchenDelta.length > 0 },
    });
  } catch (err) {
    console.error('POST /orders/:id/send error:', err);
    res.status(500).json({ error: 'Error sending order to kitchen', details: (err as any)?.message });
  }
});

/* ===================  imprimir cuenta sin cerrar  =================== */
r.post('/:id/print', async (req, res) => {
  const Order = getLocalOrder()
const Table = getLocalTable()
  try {
    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' })

    let table: any = null
    if (order.tableId && mongoose.isValidObjectId(order.tableId)) {
      table = await Table.findById(order.tableId)
    }

    // 👇 descuento "preview" que envía el POS al imprimir la cuenta
    const { discount: previewDiscount } = (req.body || {}) as {
      discount?: { kind?: string; rate?: number; amount?: number; name?: string }
    }

    try {
      const pdfPath = await buildCustomerTicket80mm(order, table, { previewDiscount })
      await printPDFDefault(pdfPath) // <-- predeterminada

      if (DRAWER_ON_PRINT_BILL) {
        await sendDrawerPulse()
      }
    } catch (err) {
      console.error('Error al imprimir cuenta:', err)
      return res.status(500).json({ error: 'No se pudo imprimir la cuenta' })
    }

    res.json({ ok: true })
  } catch (err) {
    console.error('POST /orders/:id/print error:', err)
    res.status(500).json({ error: 'Error printing bill', details: (err as any)?.message })
  }
})

/* ===================  pagar  =================== */
r.post('/:id/pay', async (req, res) => {
  const Order = getLocalOrder()
const Table = getLocalTable()
  try {
    const { payments = [], discount, loyaltyUserId, buddyCoinsRedeemed = 0 } = req.body || {}

    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' })

    // Base: SUBTOTAL (sin propina)
    const subtotal = Number(order.totals?.subtotal ?? 0)

    let loyaltyUser: any = null
if (loyaltyUserId && mongoose.isValidObjectId(loyaltyUserId)) {
  const UserModel = UserAtlas()
  loyaltyUser = await UserModel.findById(loyaltyUserId)
}

    // Descuento recibido (opcional)
const discRate = discount ? Number(discount.rate || 0) : 0
const discAmountReq = discount ? Number(discount.amount || 0) : 0
const calcAmount = +(subtotal * discRate).toFixed(2)
const discountAmount = discount
  ? (discAmountReq > 0 ? discAmountReq : calcAmount)
  : 0

// subtotal después de descuento de empleado
const subtotalAfterDiscount = Math.max(0, +(subtotal - discountAmount).toFixed(2))

// BuddyCoins: 200 = $100  =>  2 BC = $1
const requestedBuddyCoins = Math.max(0, Math.floor(Number(buddyCoinsRedeemed || 0)))

let appliedBuddyCoins = 0
let buddyDiscountAmount = 0

if (loyaltyUser && requestedBuddyCoins > 0) {
  const availableBuddyCoins = Number(loyaltyUser.points || 0)
  const maxBuddyCoinsByTotal = Math.floor(subtotalAfterDiscount * 2)

  appliedBuddyCoins = Math.min(
    requestedBuddyCoins,
    availableBuddyCoins,
    maxBuddyCoinsByTotal
  )

  buddyDiscountAmount = +(appliedBuddyCoins / 2).toFixed(2)
}

const totalDue = Math.max(
  0,
  +(subtotalAfterDiscount - buddyDiscountAmount).toFixed(2)
)

// ✅ PUNTOS: total final / 10
const points = Math.floor(totalDue / 10)

    // Validación contra el neto
    const paid = payments.reduce((a: number, p: any) => a + (Number(p.amount) || 0), 0)
    if (paid < totalDue) {
      return res.status(400).json({ error: 'Pago insuficiente', totalDue, paid })
    }

    const paidAt = new Date()
    // Adjunta descuento en el primer pago para ticket
    const paymentsNorm = (payments as any[]).map((p, i) => ({
      method: p.method,
      amount: Number(p.amount) || 0,
      bank: p.bank,
      cardType: p.cardType,
      payerName: p.payerName,
      reference: p.reference,
      cashGiven: p.cashGiven,
      change: p.change,
      paidAt,
      ...(i === 0 && discount
        ? {
            discount: {
              kind: discount.kind || 'employee',
              rate: discRate,
              amount: discountAmount,
              name: (discount.name || '').trim() || undefined,
            },
          }
        : {}),
    }))

    order.payments = paymentsNorm
    order.status = 'paid'
    order.history?.push({ at: paidAt, action: 'paid', by: 'POS' })

    // Guarda info de descuento y neto en totals (para corte)
    order.totals = {
  ...(order.totals || {}),
  discountAmount: discountAmount > 0 ? discountAmount : undefined,
  discountRate: discountAmount > 0 ? discRate : undefined,
  discountKind: discountAmount > 0 ? (discount?.kind || 'employee') : undefined,
  discountName: discountAmount > 0 ? ((discount?.name || '').trim() || undefined) : undefined,

  subtotalAfterDiscount, // después del descuento empleado
  buddyCoinsRedeemed: appliedBuddyCoins > 0 ? appliedBuddyCoins : undefined,
  buddyDiscountAmount: buddyDiscountAmount > 0 ? buddyDiscountAmount : undefined,

  finalPaidTotal: totalDue,
} as any

    await order.save()

// ✅ CANJEAR + ABONAR PUNTOS AL USUARIO VINCULADO (idempotente)
try {
  if (loyaltyUser && loyaltyUserId && mongoose.isValidObjectId(loyaltyUserId)) {
    const already = (order as any).loyalty?.awarded === true

    if (!already) {
      const currentPoints = Number((loyaltyUser as any).points || 0)
      const currentLifetime = Number((loyaltyUser as any).lifetimePoints || 0)

      const nextPoints =
        currentPoints - appliedBuddyCoins + points

      ;(loyaltyUser as any).points = Math.max(0, nextPoints)
      ;(loyaltyUser as any).lifetimePoints = currentLifetime + points

      // historial de canje
      if (appliedBuddyCoins > 0) {
        ;(loyaltyUser as any).pointsHistory = Array.isArray((loyaltyUser as any).pointsHistory)
          ? (loyaltyUser as any).pointsHistory
          : []

        ;(loyaltyUser as any).pointsHistory.push({
          type: 'REDEEM',
          points: -appliedBuddyCoins,
          source: 'POS',
          ref: String(order._id),
          note: `Canje en caja por $${buddyDiscountAmount.toFixed(2)}`,
          createdAt: new Date(),
        })
      }

      // historial de abono
      if (points > 0) {
        ;(loyaltyUser as any).pointsHistory = Array.isArray((loyaltyUser as any).pointsHistory)
          ? (loyaltyUser as any).pointsHistory
          : []

        ;(loyaltyUser as any).pointsHistory.push({/*un tema*/
          type: 'EARN',
          points,
          source: 'POS',
          ref: String(order._id),
          note: 'Compra en caja',
          createdAt: new Date(),
        })
      }

      await loyaltyUser.save()

      ;(order as any).loyalty = {
        awarded: true,
        userId: loyaltyUserId,
        pointsEarned: points,
        buddyCoinsRedeemed: appliedBuddyCoins,
        buddyDiscountAmount,
        awardedAt: new Date(),
        baseTotal: totalDue,
      }

      await order.save()
    }
  }
} catch (e: any) {
  console.error('[LOYALTY] No se pudieron aplicar BuddyCoins / puntos:', e?.message)
}

    // Libera mesa
    if (order.tableId && mongoose.isValidObjectId(order.tableId)) {
      await Table.findByIdAndUpdate(order.tableId, { status: 'free', currentOrderId: null })
    }

    // 🔻 DESCONTAR INVENTARIO (idempotente)
    try {
      await consumeInventoryForOrder(String(order._id))
    } catch (e) {
      console.error('[INVENTORY] consumeInventoryForOrder falló:', (e as any)?.message)
    }

    try {
      await consumeSuppliesForOrder(String(order._id));
    } catch (e: any) {
      console.error("[SUPPLIES] consumeSuppliesForOrder falló:", e?.message);
    }

    // ✅ Abrir cajón SIEMPRE al pagar (si la env lo permite)
    if (DRAWER_ON_PAY_CASH) {
      try {
        await sendDrawerPulse()
      } catch (e: any) {
        console.error('[DRAWER] No se pudo abrir al pagar:', e?.message || e)
      }
    }

    res.json({ ok: true, orderId: order._id, totalDue })
  } catch (err) {
    console.error('POST /orders/:id/pay error:', err)
    res.status(500).json({ error: 'Error paying order', details: (err as any)?.message })
  }
})


/* ===================  entregar pedido online  =================== */
r.post('/:id/deliver', async (req, res) => {
  const Order = getAtlasOrder()
  const Table = getLocalTable()

  try {
    const order = await Order.findById(req.params.id)
    if (!order) return res.status(404).json({ error: 'Orden no encontrada' })

    const isOnline =
      order.channel === 'online' ||
      order.source === 'app' ||
      order.serviceType === 'pickup'

    if (!isOnline) {
      return res.status(400).json({ error: 'DELIVER_ONLY_FOR_ONLINE_ORDERS' })
    }

    if (order.status === 'delivered') {
      return res.json({
        ok: true,
        alreadyDelivered: true,
        orderId: order._id,
      })
    }

    order.status = 'delivered'
    ;(order as any).deliveredAt = new Date()
    order.history?.push({ at: new Date(), action: 'delivered', by: 'POS' })

    await order.save()

    if (order.tableId && mongoose.isValidObjectId(order.tableId)) {
      await Table.findByIdAndUpdate(order.tableId, {
        status: 'free',
        currentOrderId: null,
      })
    }

    res.json({
      ok: true,
      orderId: order._id,
      delivered: true,
    })
  } catch (err) {
    console.error('POST /orders/:id/deliver error:', err)
    res.status(500).json({
      error: 'Error delivering order',
      details: (err as any)?.message,
    })
  }
})

export default r
