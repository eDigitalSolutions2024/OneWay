// apps/api/src/models/Order.ts
import { Schema, model } from 'mongoose'

const orderItem = new Schema(
  {
    productId: { type: Schema.Types.ObjectId, ref: 'Product' },
    nameSnapshot: String,
    categorySnapshot: { type: String, default: 'General' },
    qty: { type: Number, default: 1 },
    unitPrice: Number,
    modifiersApplied: [{ name: String, priceDelta: Number }],
    notes: String,
    milkType: { type: String, enum: ['entera', 'deslactosada', 'soya', 'almendra', 'coco'] },
    temp: { type: String, enum: ['caliente', 'frio'], default: null }
  },
  { _id: false }
)

const totals = new Schema(
  {
    subtotal: { type: Number, default: 0 },
    tax: { type: Number, default: 0 },
    tip: { type: Number, default: 0 },
    grandTotal: { type: Number, default: 0 }
  },
  { _id: false }
)

const payment = new Schema(
  {
    method: { type: String, enum: ['Efectivo', 'Tarjeta', 'Transferencia'], required: true },
    amount: { type: Number, required: true },
    paidAt: { type: Date },
    cashGiven: Number,
    change: Number,
    bank: String,
    cardType: { type: String, enum: ['Débito', 'Crédito'] },
    reference: String,
    payerName: String
  },
  { _id: false }
)

const orderSchema = new Schema(
  {
    tableId: { type: Schema.Types.ObjectId, ref: 'Table' },
    status: { type: String, enum: ['open', 'sent_to_kitchen', 'paid'], default: 'open' },

    items: [orderItem],
    totals,
    payments: [payment],

    serviceType: { type: String, enum: ['dine-in', 'takeaway'] },
    customerName: { type: String, trim: true },
    generalNotes: { type: String, trim: true },

    // control de impresión y métricas
    _kitchenHashLastPrinted: { type: String },
    kitchenPrintedAt: { type: Date },
    kitchenPrintCount: { type: Number, default: 0 },
    _barHashLastPrinted: { type: String },
    barPrintedAt: { type: Date },
    barPrintCount: { type: Number, default: 0 },

    // Acumulados para delta-print
    _barTotalsMap:     { type: Map, of: Number, default: {} },
    _kitchenTotalsMap: { type: Map, of: Number, default: {} },

    paidAt: { type: Date },

    // ✅ nuevo: por separado
    inventoryDoneProducts: { type: Boolean, default: false },
    inventoryDoneSupplies: { type: Boolean, default: false },

    inventoryMovements: {
      type: [
        {
          product: String,     // nombre del platillo vendido
          ingredient: String,  // si se descontó ingrediente por receta
          qty: Number,         // negativo en consumo (ej. -2)
          at: Date,
        },
      ],
      default: [],
    },

    suppliesMovements: {
      type: [
        {
          itemId: { type: Schema.Types.ObjectId, ref: "InventoryItem" },
          itemName: String,
          qty: Number, // negativo en consumo
          at: Date,
        },
      ],
      default: [],
    },

    history: [{ at: Date, action: String, by: String }]
  },
  { timestamps: true }
)

orderSchema.index({ status: 1, paidAt: 1 })
orderSchema.index({ 'payments.method': 1, 'payments.paidAt': 1 })
orderSchema.index({ inventoryDoneProducts: 1 })
orderSchema.index({ inventoryDoneSupplies: 1 })

export default model('Order', orderSchema)
