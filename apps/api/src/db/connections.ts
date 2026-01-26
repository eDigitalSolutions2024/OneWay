// src/db/connections.ts
import mongoose from "mongoose";

export let atlasConn: mongoose.Connection | null = null;


export function initAtlas(uri?: string) {
  if (!uri) {
    console.log("⚠️ MONGO_URI_ATLAS no definido, Promos NO usarán Atlas");
    atlasConn = null;
    return null;
  }

  atlasConn = mongoose.createConnection(uri);

  atlasConn.on("connected", () => console.log("✅ MongoDB (ATLAS) conectado"));
  atlasConn.on("error", (e) => console.log("❌ ATLAS error:", e));

  return atlasConn;
}

export function getConnForPromos() {
  return atlasConn ?? mongoose.connection;
}
