import React from "react"

type TabKey = 'mesas' | 'orden' | 'cobro' | 'inventario' | 'clientes' | 'corte' | 'reportes' | 'promos'

type Props = {
  value: TabKey
  onChange: (t: TabKey) => void
}

const TABS: { key: TabKey; label: string }[] = [
  { key: 'mesas',       label: 'MESAS' },
  { key: 'orden',       label: 'ORDEN' },
  { key: 'cobro',       label: 'COBRO' },
  { key: 'inventario',  label: 'INVENTARIO' },
  { key: 'clientes',    label: 'CLIENTES' },
  { key: 'corte',       label: 'CORTE' },
  { key: 'promos',      label: 'PROMOS'},
  { key: 'reportes',    label: 'REPORTES' },
]

export default function Header({ value, onChange }: Props) {
  return (
    <header className="sticky top-0 z-40 border-b border-gray-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3">
        {/* Branding */}
        <div className="flex items-center gap-3">
          <img
            src="/logo.png"
            alt="LondonCafé"
            className="h-9 w-9 rounded-full ring-1 ring-gray-200 shadow-sm"
            loading="eager"
          />
          <h1 className="text-xl font-extrabold tracking-tight">LondonCafé POS</h1>
        </div>

        {/* Tabs píldora */}
        <nav className="hidden md:flex gap-2 rounded-2xl border border-gray-200 bg-white p-1 shadow-sm">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => onChange(t.key)}
              className={[
                "px-4 py-2 text-sm font-semibold rounded-xl transition",
                value === t.key
                  ? "bg-black text-white"
                  : "text-gray-600 hover:text-gray-900"
              ].join(" ")}
            >
              {t.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tabs móviles */}
      <nav className="md:hidden border-t border-gray-200 bg-white">
        <div className="mx-auto max-w-[1200px] px-3 py-2 flex flex-wrap gap-2">
          {TABS.map(t => (
            <button
              key={t.key}
              onClick={() => onChange(t.key)}
              className={[
                "px-4 py-2 text-sm font-semibold rounded-xl border",
                value === t.key
                  ? "bg-black text-white border-black"
                  : "bg-white text-gray-700 border-gray-200"
              ].join(" ")}
            >
              {t.label}
            </button>
          ))}
        </div>
      </nav>
    </header>
  )
}
