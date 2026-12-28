export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#14161b", panel: "#20232b", raised: "#292d36", line: "#363b46",
        ink: "#e8ecf3", muted: "#a0a8b7", accent: "#398bff",
        warn: "#e0b25a", bad: "#e5766f", good: "#6fcf9b",
      },
      fontFamily: { sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
