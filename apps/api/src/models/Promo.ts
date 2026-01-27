import mongoose, { Schema } from "mongoose";
import { getConnForPromos } from "../db/connections.js";// ✅ porque Promo.ts está en src/models y index.ts en src/

const PromoSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    tag: { type: String, default: "" },
    imageUrl: { type: String, default: "" },

    active: { type: Boolean, default: true },
    startsAt: { type: Date, default: null },
    endsAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// ✅ En vez de fijar conn al importar, lo decides cuando lo pidas
export function PromoModel() {
  const conn = getConnForPromos();
  return conn.models.Promo ?? conn.model("Promo", PromoSchema);
}