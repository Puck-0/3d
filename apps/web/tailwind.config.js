export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "#15171c", panel: "#1b1e25", raised: "#242832", line: "#2e3340",
        ink: "#e7e9ee", muted: "#8a91a0", accent: "#9db0ff",
        warn: "#e0b25a", bad: "#e5766f", good: "#6fcf9b",
      },
      fontFamily: { sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
