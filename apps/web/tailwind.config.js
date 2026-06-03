/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html","./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50:'#eff4ff',100:'#dbe8fe',200:'#bfd3fe',300:'#93b4fc',
          400:'#5a8ef8',500:'#1a5fd4',600:'#0449BF',700:'#02338f',
          800:'#022570',900:'#011a57'
        },
        ink: "#111218",
        beige: "#f7f3ef",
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
