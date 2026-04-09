// src/routes/reports.ts
import { Router } from "express";
import { LocalOrderModel } from "../models/Order.js";
import Product from "../models/Product.js";

const r = Router();


/**
 * GET /reports/daily?start=YYYY-MM-DD&end=YYYY-MM-DD[&tz=America/Mexico_City]
 * Totales por día (local) y por método de pago.
 */
r.get("/daily", async (req, res) => {
 const Order = LocalOrderModel();
  try {
    const { start, end, tz } = req.query as {
      start?: string; end?: string; tz?: string;
    };
    if (!start || !end) {
      return res.status(400).json({ error: "start y end son requeridos (YYYY-MM-DD)" });
    }
    const timezone = tz || "America/Mexico_City";

    const pipeline: any[] = [
      { $match: { status: "paid" } },

      // Si no hay payments, crea uno sintético con el subtotal:
      {
        $addFields: {
          pays: {
            $cond: [
              { $gt: [{ $size: { $ifNull: ["$payments", []] } }, 0] },
              "$payments",
              [{
                method: "Efectivo",
                amount: { $ifNull: ["$totals.subtotal", 0] },
                paidAt: { $ifNull: ["$paidAt", "$$NOW"] },
              }],
            ],
          },
        },
      },
      { $unwind: "$pays" },

      // Día local como string (evita desfases UTC)
      {
        $addFields: {
          dayStr: {
            $dateToString: { format: "%Y-%m-%d", date: "$pays.paidAt", timezone }
          }
        }
      },

      // Filtro por rango de día local
      { $match: { dayStr: { $gte: start, $lte: end } } },

      // Normaliza
      {
        $project: {
          amount: { $toDouble: "$pays.amount" },
          method: "$pays.method",
          day: "$dayStr",
        }
      },

      // Suma por método y día
      { $group: { _id: { day: "$day", method: "$method" }, amount: { $sum: "$amount" } } },

      // Pivot por día
      {
        $group: {
          _id: "$_id.day",
          total: { $sum: "$amount" },
          byMethod: { $push: { k: "$_id.method", v: "$amount" } },
        }
      },
      { $addFields: { methods: { $arrayToObject: "$byMethod" } } },

      {
        $project: {
          _id: 0,
          day: "$_id",
          total: { $round: ["$total", 2] },
          efectivo:      { $round: [{ $ifNull: ["$methods.Efectivo", 0] }, 2] },
          tarjeta:       { $round: [{ $ifNull: ["$methods.Tarjeta", 0] }, 2] },
          transferencia: { $round: [{ $ifNull: ["$methods.Transferencia", 0] }, 2] },
        }
      },
      { $sort: { day: 1 } },
    ];

    const rows = await Order.aggregate(pipeline);
    res.json(rows);
  } catch (e) {
    console.error("GET /reports/daily error:", e);
    res.status(500).json({ error: "report failed" });
  }
});

/**
 * GET /reports/products?from=YYYY-MM-DD&to=YYYY-MM-DD[&tz=America/Mexico_City]
 * Ventas por producto + stock actual.
 *
 * Nota: este router se monta con app.use("/reports", r)
 * por eso la ruta AQUÍ es "/products" (NO "/reports/products").
 */
// GET /reports/products?from=YYYY-MM-DD&to=YYYY-MM-DD[&tz=America/Mexico_City]

// GET /reports/products?from=YYYY-MM-DD&to=YYYY-MM-DD[&tz=America/Mexico_City]
r.get("/products", async (req, res) => {
  const Order = LocalOrderModel();
  try {
    const { from: fromStr, to: toStr, tz } = req.query as any;
    if (!fromStr || !toStr) {
      return res.status(400).json({ error: "Parámetros from/to inválidos (YYYY-MM-DD)" });
    }
    const timezone = tz || "America/Mexico_City";

    const rows = await Order.aggregate([
      { $match: { status: "paid" } },

      // Fecha coalesce
      {
        $addFields: {
          saleAt: {
            $ifNull: [
              "$paidAt",
              { $ifNull: ["$closedAt", { $ifNull: ["$updatedAt", "$createdAt"] }] }
            ]
          }
        }
      },

      // Día local y filtro
      {
        $addFields: {
          dayStr: { $dateToString: { format: "%Y-%m-%d", date: "$saleAt", timezone } }
        }
      },
      { $match: { dayStr: { $gte: fromStr, $lte: toStr } } },

      // Desglosa items
      { $unwind: "$items" },

      // Normaliza id, qty y unitPrice
      {
        $project: {
          productIdStr: {
            $cond: [
              { $eq: [{ $type: "$items.productId" }, "objectId"] },
              { $toString: "$items.productId" },
              { $toString: "$items.productId" }
            ]
          },
          itemName: { $ifNull: ["$items.name", ""] },
          qty: {
            $toDouble: {
              $ifNull: ["$items.qty", { $ifNull: ["$items.quantity", 0] }]
            }
          },
          unitPrice: {
            $toDouble: {
              $ifNull: [
                "$items.finalPrice",
                {
                  $ifNull: [
                    "$items.price",
                    {
                      $ifNull: [
                        "$items.unitPrice",
                        {
                          $cond: [
                            { $gt: [{ $toDouble: { $ifNull: ["$items.qty", 0] } }, 0] },
                            {
                              $divide: [
                                { $toDouble: { $ifNull: ["$items.total", 0] } },
                                { $toDouble: { $ifNull: ["$items.qty", 1] } }
                              ]
                            },
                            0
                          ]
                        }
                      ]
                    }
                  ]
                }
              ]
            }
          },
          saleAt: "$saleAt"
        }
      },

      // Suma por producto
      {
        $group: {
          _id: "$productIdStr",
          itemName: { $last: "$itemName" },
          soldQty: { $sum: "$qty" },
          revenue: { $sum: { $multiply: ["$qty", "$unitPrice"] } },
          lastSaleAt: { $max: "$saleAt" }
        }
      },

      // === Lookup a products (por string) para obtener nombre/stock ===
      {
        $lookup: {
          from: "products",
          let: { pid: "$_id" },
          pipeline: [
            { $addFields: { _idStr: { $toString: "$_id" } } },
            { $match: { $expr: { $eq: ["$_idStr", "$$pid"] } } },
            { $project: { name: 1, stock: 1 } }
          ],
          as: "prod"
        }
      },

      // Nombre seguro y stock actual
      {
        $addFields: {
          name: {
            $cond: [
              { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ["$itemName", ""] } } } }, 0] },
              { $trim: { input: "$itemName" } },
              { $ifNull: [{ $arrayElemAt: ["$prod.name", 0] }, ""] }
            ]
          },
          currentStock: {
            $toDouble: { $ifNull: [{ $arrayElemAt: ["$prod.stock", 0] }, 0] }
          }
        }
      },

      // Salida
      {
        $project: {
          _id: 0,
          productId: "$_id",
          name: 1,
          soldQty: { $ifNull: ["$soldQty", 0] },
          revenue: { $round: [{ $ifNull: ["$revenue", 0] }, 2] },
          currentStock: 1,
          lastSaleAt: 1
        }
      },

      // Orden por última venta (más reciente primero)
      { $sort: { lastSaleAt: -1 } }
    ]);

    res.json(rows);
  } catch (e) {
    console.error("GET /reports/products error:", e);
    res.status(500).json({ error: "report failed" });
  }
});

/**
 * GET /reports/table-sales?start=YYYY-MM-DD&end=YYYY-MM-DD[&tz=America/Mexico_City]
 * Detalle por mesa: qué se vendió, cuánto y cómo se cobró
 */
r.get("/table-sales", async (req, res) => {
  const Order = LocalOrderModel();

  try {
    const { start, end, tz } = req.query as {
      start?: string;
      end?: string;
      tz?: string;
    };

    if (!start || !end) {
      return res.status(400).json({ error: "start y end son requeridos (YYYY-MM-DD)" });
    }

    const timezone = tz || "America/Mexico_City";

    const rows = await Order.aggregate([
      { $match: { status: "paid" } },

      // Fecha segura de pago
      {
        $addFields: {
          paidAtSafe: {
            $ifNull: ["$paidAt", "$updatedAt"]
          }
        }
      },

      // Día local para evitar desfase
      {
        $addFields: {
          dayStr: {
            $dateToString: {
              format: "%Y-%m-%d",
              date: "$paidAtSafe",
              timezone
            }
          }
        }
      },

      // Filtro por rango
      {
        $match: {
          dayStr: { $gte: start, $lte: end }
        }
      },

      // Si no hay payments, crea uno sintético
      {
        $addFields: {
          pays: {
            $cond: [
              { $gt: [{ $size: { $ifNull: ["$payments", []] } }, 0] },
              "$payments",
              [
                {
                  method: "Efectivo",
                  amount: {
                    $ifNull: ["$totals.grandTotal", "$totals.subtotal"]
                  },
                  paidAt: "$paidAtSafe"
                }
              ]
            ]
          }
        }
      },
        {
    $lookup: {
      from: "tables",
      localField: "tableId",
      foreignField: "_id",
      as: "tableDoc"
    }
  },

      {
        $project: {
          _id: 1,
          day: "$dayStr",

          tableName: {
  $cond: [
    {
      $gt: [
        {
          $strLenCP: {
            $trim: { input: { $ifNull: ["$tableLabel", ""] } }
          }
        },
        0
      ]
    },
    { $trim: { input: "$tableLabel" } },
    {
      $ifNull: [
        { $arrayElemAt: ["$tableDoc.name", 0] },
        "Mesa"
      ]
    }
  ]
},

          openedAt: "$createdAt",
          closedAt: "$paidAtSafe",

          total: {
  $round: [
    {
      $sum: {
        $map: {
          input: "$pays",
          as: "p",
          in: {
            $toDouble: {
              $ifNull: ["$$p.amount", 0]
            }
          }
        }
      }
    },
    2
  ]
},

          items: {
            $map: {
              input: { $ifNull: ["$items", []] },
              as: "it",
              in: {
                name: {
                  $ifNull: ["$$it.nameSnapshot", "Producto"]
                },
                qty: {
                  $toDouble: {
                    $ifNull: ["$$it.qty", 0]
                  }
                },
                total: {
                  $round: [
                    {
                      $toDouble: {
                        $ifNull: ["$$it.lineTotal", 0]
                      }
                    },
                    2
                  ]
                }
              }
            }
          },

          payments: {
            $map: {
              input: "$pays",
              as: "p",
              in: {
                method: "$$p.method",
                amount: {
                  $round: [
                    {
                      $toDouble: {
                        $ifNull: ["$$p.amount", 0]
                      }
                    },
                    2
                  ]
                }
              }
            }
          }
        }
      },

      { $sort: { day: 1, closedAt: 1, _id: 1 } }
    ]);

    res.json(rows);
  } catch (e) {
    console.error("GET /reports/table-sales error:", e);
    res.status(500).json({ error: "report failed" });
  }
});



export default r;
