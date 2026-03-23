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
// ✅ conexión LOCAL (la principal)
export function getLocalConn() {
  return mongoose.connection;
}

// ✅ NUEVO: OBLIGA Atlas (sin fallback)
export function getAtlasConn() {
  if (!atlasConn) throw new Error("ATLAS_CONN_NOT_INITIALIZED");
  return atlasConn;
}