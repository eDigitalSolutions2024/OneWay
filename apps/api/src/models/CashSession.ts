// models/CashSession.ts
import mongoose from "mongoose";

const DenominationSchema = new mongoose.Schema(
  {
    value: { type: Number, required: true }, // 1000, 500, 200 ... 0.1
    qty:   { type: Number, default: 0 },
    total: { type: Number, default: 0 },
  },
  { _id: false }
);

const CashSessionSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ["open", "closed"], default: "open" },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    // Inicio de turno
    openingFloat: { type: Number, default: 0 },
    openingBreakdown: [DenominationSchema],
    openedAt: { type: Date, default: Date.now },

    // Cierre de turno
    closingCashCount: { type: Number, default: 0 },
    closingBreakdown: [DenominationSchema],
    closedAt: { type: Date },
    // ☑️ Declaración ingresada en la UI para conciliar
  closingDeclared: {
    tarjeta: { type: Number, default: 0 },
    transferencia: { type: Number, default: 0 },
  },
  gastos: [{ concepto: String, monto: Number }],


    // Totales de ventas (calculados al cerrar)
    totals: {
      gross: { type: Number, default: 0 },        // total general (sin propina o como manejes)
      byMethod: {
        efectivo: { type: Number, default: 0 },
        tarjeta: { type: Number, default: 0 },
        transferencia: { type: Number, default: 0 },
      },
      orders: [
        {
          tableName: String,
          orderId:   String,
          amount:    Number,
          paidAt:    Date,
        },
      ],
    },

    // Observaciones opcionales
    notes: String,
  },
  { timestamps: true }
);

export default mongoose.model("CashSession", CashSessionSchema);
