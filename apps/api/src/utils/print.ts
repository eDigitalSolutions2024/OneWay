// apps/api/src/utils/print.ts
import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";

export async function openCashDrawerRaw() {
  const share = process.env.PRINTER_SHARE || "POS80"; // <-- comparte tu impresora con este nombre
  const unc = `\\\\localhost\\${share}`;

  const pulses: Buffer[] = [
    Buffer.from([0x1b, 0x70, 0x00, 0x19, 0xfa]), // Drawer #1
    Buffer.from([0x1b, 0x70, 0x01, 0x19, 0xfa]), // Drawer #2
  ];

  for (const pulse of pulses) {
    const tmp = path.join(os.tmpdir(), `open-drawer-${Date.now()}.bin`);
    fs.writeFileSync(tmp, pulse);
    try {
      await new Promise<void>((resolve, reject) => {
        execFile(
          "cmd",
          ["/c", "copy", "/b", tmp, unc],
          { windowsHide: true },
          (err /*, stdout, stderr */) => {
            // ✅ Si no hubo error, damos por bueno (independiente del idioma del mensaje)
            if (err) return reject(err);
            return resolve();
          }
        );
      });
      try { fs.unlinkSync(tmp); } catch {}
      return; // éxito: salimos sin error
    } catch {
      try { fs.unlinkSync(tmp); } catch {}
      // probar siguiente pulso
    }
  }

  throw new Error(
    `No se pudo enviar el pulso RAW a ${unc}. ` +
    `Verifica que la impresora esté compartida y accesible.`
  );
}
