/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}", "../../packages/ui/src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        chalk: "#F4F6F2",
        ink: { 900: "#0F2A2E", 800: "#173A3F", 700: "#2B4F55", 500: "#5E7A7E", 400: "#8AA0A3" },
        pine: { DEFAULT: "#0E7C66", dark: "#0A5C4C" },
        coral: "#D9482A",
        marigold: "#F2B134",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "ui-rounded", "system-ui", "sans-serif"],
        sans: ['"IBM Plex Sans"', "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
