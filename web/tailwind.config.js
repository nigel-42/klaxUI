/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#0b0d10",
        panel: "#14181e",
        raised: "#1b2129",
        line: "#2a313c",
        ink: "#e8edf4",
        mute: "#8b97a8",
        mint: "#3ee0b0",
        info: "#7aa2ff",
        warning: "#f0c14a",
        danger: "#ff8a4c",
        critical: "#ff5d73",
      },
      fontFamily: {
        sans: ["IBM Plex Sans", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["IBM Plex Mono", "ui-monospace", "SFMono-Regular", "monospace"],
      },
    },
  },
  plugins: [],
};
