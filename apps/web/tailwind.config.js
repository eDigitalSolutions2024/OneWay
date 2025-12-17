/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html","./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50:'#fff1f2',100:'#ffe4e6',200:'#fecdd3',300:'#fda4af',
          400:'#fb7185',500:'#f43f5e',600:'#e11d48',700:'#be123c',
          800:'#9f1239',900:'#881337'
        },
        ink: "#111218",      // <— agrega esto
        beige: "#f7f3ef",    // opcional
      },
      boxShadow: {
        soft: '0 10px 30px rgba(0,0,0,0.08)',
        card: '0 10px 25px rgba(17,18,24,.10)',
        cardHover: '0 16px 40px rgba(17,18,24,.15)',
      },
      borderRadius: { xl2: '1.25rem' }
    },
  },
  plugins: [],
}
