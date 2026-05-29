/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  corePlugins: {
    preflight: false,
  },
  theme: {
    extend: {
      keyframes: {
        "risk-threat-breathe": {
          "0%, 100%": {
            opacity: "1",
            boxShadow: "0 0 0 0 rgba(239, 68, 68, 0.12)",
          },
          "50%": {
            opacity: "0.9",
            boxShadow: "0 0 14px 2px rgba(239, 68, 68, 0.22)",
          },
        },
      },
      animation: {
        "risk-threat-breathe":
          "risk-threat-breathe 2.8s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
