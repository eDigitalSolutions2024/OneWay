import { Schema, model } from "mongoose";

const inventoryMovementSchema = new Schema(
  {
    itemId: {
      type: Schema.Types.ObjectId,
      ref: "InventoryItem",
      required: true, // 👈 era "require"
    },

    type: {
      type: String,
      enum: ["in", "out", "adjust"],
      required: true,
    },

    qty: {
      type: Number,
      required: true,
    },

    // ✅ NUEVO: costo unitario (para ENTRADAS)
    unitCost: {
      type: Number,
      default: 0,
    },

    // ✅ NUEVO: subtotal (qty * unitCost)
    subtotal: {
      type: Number,
      default: 0,
    },

    ref: { type: String, default: "" },

    at: { type: Date, default: Date.now },

    by: { type: String, default: "" },
  },
  { timestamps: true }
);

inventoryMovementSchema.index({ itemId: 1, at: -1 });

export default model("InventoryMovement", inventoryMovementSchema);
