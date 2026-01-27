// src/models/UserAtlas.ts
import mongoose, { Schema } from "mongoose";
import { getAtlasConn } from "../db/connections";

const avatarSchema = new Schema(
  {
    skin: { type: String, default: "skin_01" },
    hair: { type: String, default: "hair_01" },
    top: { type: String, default: "top_01" },
    bottom: { type: String, default: "bottom_01" },
    shoes: { type: String, default: "shoes_01" },
    accessory: { type: String, default: null },
  },
  { _id: false }
);

const pointsHistorySchema = new Schema(
  {
    type: { type: String, enum: ["EARN", "REDEEM", "ADJUST"], default: "EARN" },
    points: { type: Number, required: true },
    source: { type: String, default: "QR" },
    ref: { type: String, default: null },
    note: { type: String, default: null },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      minlength: 3,
      maxlength: 20,
      match: /^[a-z0-9_]+$/,
      default: null,
    },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    isEmailVerified: { type: Boolean, default: false },

    avatarConfig: { type: avatarSchema, default: () => ({}) },

    points: { type: Number, default: 0 },
    lifetimePoints: { type: Number, default: 0 },
    pointsHistory: { type: [pointsHistorySchema], default: [] },
  },
  { timestamps: true }
);

// ✅ export NAMED: devuelve el Model usando la conexión ATLAS YA inicializada
export function UserAtlas() {
  const conn = getAtlasConn(); // aquí sí "obliga" atlas, pero solo cuando se use
  return (conn.models.User as mongoose.Model<any>) || conn.model("User", userSchema);
}
