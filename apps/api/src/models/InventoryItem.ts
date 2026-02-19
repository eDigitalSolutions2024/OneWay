// apps/api/src/models/InventoryItem.ts
import { Schema, model } from "mongoose";

export const INVENTORY_UNITS = ["g","kg","ml","l","pz","oz"] as const;

const inventoryItemSchema = new Schema(
  {
    name: { type: String, required: true, unique: true, trim: true },
    unit: { type: String, default: "g", enum: INVENTORY_UNITS },

    stockQty: { type: Number, default: 0, min: 0 },
    minStockQty: { type: Number, default: 0, min: 0 },

    // ✅ NUEVO
    maxStockQty: { type: Number, default: 0, min: 0 },

    avgCost: { type: Number, default: 0, min: 0 },

    category: { type: String, default: "General", index: true, trim: true },
    active: { type: Boolean, default: true },
    notes: { type: String, default: "", trim: true },
  },
  { timestamps: true }
);

inventoryItemSchema.index({ name: 1 });

export default model("InventoryItem", inventoryItemSchema);
