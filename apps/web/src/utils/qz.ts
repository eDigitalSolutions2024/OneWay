// apps/web/src/utils/qz.ts
import qz from "qz-tray";

let _connecting: Promise<void> | null = null;

export async function ensureQzConnected() {
  if (qz.websocket.isActive()) return;
  if (_connecting) return _connecting;

  async function tryConnect(opts: any) {
    try { await qz.websocket.connect(opts); return true; } catch { return false; }
  }

  _connecting = (async () => {
    // Fuerza IPv4
    if (await tryConnect({ host: "127.0.0.1", port: 8182, useSecure: false })) return;
    // Alternativas por si tu versión usa otras claves
    if (await tryConnect({ host: null,        port: 8182, useSecure: false })) return;
    if (await tryConnect({ host: "localhost", port: 8182, secure:    false })) return;
    throw new Error("No se pudo conectar con QZ Tray (puerto 8182).");
  })();

  await _connecting.finally(() => { _connecting = null; });
}


/** prueba varias combinaciones de pulso */
export async function qzOpenDrawerAuto(printerName?: string): Promise<boolean> {
  await ensureQzConnected();
  const cfg = await qz.configs.create(printerName || null); // null = impresora por defecto

  const tries = [
    "1B700019FA", // Drawer 1
    "1B70013232", // Drawer 2
    "1B70001919",
    "1B70010064",
  ];

  for (const hex of tries) {
    try {
      await qz.print(cfg, [{ type: "raw", format: "hex", data: hex }]);
      return true;
    } catch (e) {
      console.warn("[QZ] intento falló:", hex, e);
    }
  }
  return false;
}

export async function listPrinters(): Promise<string[]> {
  await ensureQzConnected();
  return qz.printers.find();
}
