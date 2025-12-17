import mongoose from "mongoose";

const ExternalExpenseSchema = new mongoose.Schema(
  {
    date:   { type: Date, required: true },            // ⬅ fecha del gasto
    concepto: { type: String, required: true, trim: true },
    monto:  { type: Number, required: true, min: 0 },
    // opcional: quién lo capturó
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    notes:  { type: String, trim: true },
  },
  { timestamps: true }
);

ExternalExpenseSchema.index({ date: 1 });

export default mongoose.model("ExternalExpense", ExternalExpenseSchema);
