import { Schema, model } from "mongoose";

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

export default model("Promo", PromoSchema);
