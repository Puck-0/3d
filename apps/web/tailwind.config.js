export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        base: "rgb(var(--c-base) / <alpha-value>)", panel: "rgb(var(--c-panel) / <alpha-value>)", raised: "rgb(var(--c-raised) / <alpha-value>)", line: "rgb(var(--c-line) / <alpha-value>)",
        ink: "rgb(var(--c-ink) / <alpha-value>)", muted: "rgb(var(--c-muted) / <alpha-value>)", accent: "rgb(var(--c-accent) / <alpha-value>)",
        warn: "rgb(var(--c-warn) / <alpha-value>)", bad: "rgb(var(--c-bad) / <alpha-value>)", good: "rgb(var(--c-good) / <alpha-value>)",
      },
      fontFamily: { sans: ['"IBM Plex Sans"', "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};
