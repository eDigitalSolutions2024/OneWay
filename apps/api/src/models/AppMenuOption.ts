import mongoose, { Schema, Model, InferSchemaType } from "mongoose";

const AppMenuOptionSchema = new Schema(
  {
    kind: {
      type: String,
      enum: ["milk", "temp", "flavor"],
      required: true,
      index: true,
    },
    label: { type: String, required: true, trim: true },
    active: { type: Boolean, default: true, index: true },
    sortOrder: { type: Number, default: 0 },
    extraPrice: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true }
);

// único kind + label
AppMenuOptionSchema.index({ kind: 1, label: 1 }, { unique: true });

export type AppMenuOption = InferSchemaType<typeof AppMenuOptionSchema>;

export const AppMenuOptionModel: Model<AppMenuOption> =
  (mongoose.models.AppMenuOption as Model<AppMenuOption>) ||
  mongoose.model<AppMenuOption>("AppMenuOption", AppMenuOptionSchema);