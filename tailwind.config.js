/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#0B2A5B", 50: "#EEF3FB", 100: "#D8E4F5", 600: "#123E7D", 700: "#0B2A5B", 800: "#082145", 900: "#061733" },
        brand: { DEFAULT: "#1565C0", 50: "#E8F1FC", 100: "#CBE0F8", 500: "#1565C0", 600: "#0F55A5", 700: "#0D4A8F" },
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
    },
  },
  plugins: [],
};
