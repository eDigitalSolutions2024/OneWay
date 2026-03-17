import { Router } from "express";
import { AppMenuItemModel } from "../models/AppMenuItem.js";

const r = Router();

/*function uniqNonEmptyStrings(arr: any): string[] {
  if (!Array.isArray(arr)) return [];
  const clean = arr
    .map((x) => String(x ?? "").trim())
    .filter(Boolean);

  // quitar duplicados conservando orden
  return Array.from(new Set(clean));
}
*/

function normalizeExtraPrice(x: any): number {
  const n = Number(x ?? 0);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function normalizeChoice(x: any) {
  if (typeof x === "string") {
    const label = x.trim();
    if (!label) return null;
    return { label, extraPrice: 0 };
  }

  const label = String(x?.label ?? x?.name ?? "").trim();
  if (!label) return null;

  return {
    label,
    extraPrice: normalizeExtraPrice(
      x?.extraPrice ?? x?.price ?? x?.extra ?? x?.delta ?? 0
    ),
  };
}

function uniqNormalizedChoices(arr: any) {
  if (!Array.isArray(arr)) return [];

  const seen = new Set<string>();
  const out: Array<{ label: string; extraPrice: number }> = [];

  for (const raw of arr) {
    const choice = normalizeChoice(raw);
    if (!choice) continue;

    const key = choice.label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    out.push(choice);
  }

  return out;
}


function normalizeOptions(input: any, category: string) {
  const cat = String(category || "");

  // ---- Sabores (para cualquier categoría) ----
  const flavorsEnabled = !!input?.flavors?.enabled;
  const flavorsMultiple = !!input?.flavors?.multiple;
  const flavorsChoices = flavorsEnabled
  ? uniqNormalizedChoices(input?.flavors?.choices)
  : [];

  // ---- Bebidas: Leche/Temp ----
  const isBebidas = cat === "Bebidas";

  const milkEnabled = isBebidas && !!input?.milk?.enabled;
  const tempEnabled = isBebidas && !!input?.temp?.enabled;

  const milkChoices = milkEnabled ? uniqNormalizedChoices(input?.milk?.choices) : [];
const tempChoices = tempEnabled ? uniqNormalizedChoices(input?.temp?.choices) : [];

  const out: any = {
    flavors: { enabled: flavorsEnabled, choices: flavorsChoices, multiple: flavorsMultiple },
  };

  if (isBebidas) {
    out.milk = { enabled: milkEnabled, choices: milkChoices };
    out.temp = { enabled: tempEnabled, choices: tempChoices };
  }

  // ✅ si no hay nada habilitado, no guardes options
  const hasAny =
    (out.milk?.enabled || false) ||
    (out.temp?.enabled || false) ||
    (out.flavors?.enabled || false);

  return hasAny ? out : undefined;
}


function normalizeOptionsForResponse(options: any, category: string) {
  if (!options) return undefined;

  const isBebidas = String(category || "") === "Bebidas";

  const out: any = {
    flavors: options?.flavors
      ? {
          enabled: !!options.flavors.enabled,
          choices: uniqNormalizedChoices(options.flavors.choices),
          multiple: !!options.flavors.multiple,
        }
      : undefined,
  };

  if (isBebidas) {
    out.milk = options?.milk
      ? {
          enabled: !!options.milk.enabled,
          choices: uniqNormalizedChoices(options.milk.choices),
        }
      : undefined;

    out.temp = options?.temp
      ? {
          enabled: !!options.temp.enabled,
          choices: uniqNormalizedChoices(options.temp.choices),
        }
      : undefined;
  }

  const hasAny =
    (out.milk?.enabled || false) ||
    (out.temp?.enabled || false) ||
    (out.flavors?.enabled || false);

  return hasAny ? out : undefined;
}



r.get("/", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();

  const { q = "", category = "", active } = req.query as any;
  const filter: any = {};

  if (active === "false") filter.active = false;
  else if (active === "true" || active == null) filter.active = true;

  if (category) filter.category = String(category);

  const text = String(q || "").trim();
  if (text) {
    filter.$or = [
      { title: { $regex: text, $options: "i" } },
      { description: { $regex: text, $options: "i" } },
    ];
  }

  const items = await AppMenuItem.find(filter)
    .sort({
      category: 1,
      sortOrder: 1,
      title: 1,
    })
    .lean();

  const normalizedItems = items.map((item: any) => ({
    ...item,
    options: normalizeOptionsForResponse(item.options, item.category),
  }));

  res.json(normalizedItems);
});

r.post("/", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();

  const body = req.body || {};

  // ✅ options normalizadas (solo Bebidas)
  const options = normalizeOptions(body.options, body.category);

  const item = await AppMenuItem.create({
    ...body,
    options,
  });

  res.status(201).json(item);
});

r.put("/:id", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();

  const body = req.body || {};

  // Para poder decidir si borrar options cuando cambian categoría,
  // necesitamos saber la categoría actual si no viene en body.
  const existing = await AppMenuItem.findById(req.params.id);
  if (!existing) return res.status(404).json({ error: "NOT_FOUND" });

  const nextCategory = body.category ?? existing.category;

  const options = normalizeOptions(body.options, String(nextCategory));

  // ✅ armamos patch controlado
  const patch = {
    ...body,
    category: nextCategory,
    options, // si no es Bebidas => undefined (borra)
  };

  const updated = await AppMenuItem.findByIdAndUpdate(req.params.id, patch, { new: true });
  res.json(updated);
});

r.delete("/:id", async (req, res) => {
  const AppMenuItem = AppMenuItemModel();
  const deleted = await AppMenuItem.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: "NOT_FOUND" });
  res.json({ ok: true });
});

export default r;