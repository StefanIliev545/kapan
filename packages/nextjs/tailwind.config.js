const plugin = require("tailwindcss/plugin");

// ── App redesign (docs/redesign/HANDOFF.md, "Tokens") ─────────────────────────────────────────
// The values live as CSS variables in styles/kapan-app.css; these map them to Tailwind names
// (bg-k-card, text-k-muted, font-display, rounded-k-card, wide:grid ...).
const kapanAppExtend = {
  colors: {
    k: {
      bg: "var(--k-bg)", card: "var(--k-card)", menu: "var(--k-menu)", raised: "var(--k-raised)", segment: "var(--k-segment)",
      line: "var(--k-line)", "line-soft": "var(--k-line-soft)", axis: "var(--k-axis)", ring: "var(--k-ring)", track: "var(--k-track)",
      text: "var(--k-text)", muted: "var(--k-muted)",
      accent: "var(--k-accent)", "on-accent": "var(--k-on-accent)", "accent-tint": "var(--k-accent-tint)",
      "accent-line": "var(--k-accent-line)", "accent-dim": "var(--k-accent-dim)",
      risk: "var(--k-risk)", warn: "var(--k-warn)", "risk-tint": "var(--k-risk-tint)",
      "neutral-bar": "var(--k-neutral-bar)", "icon-plate": "var(--k-icon-plate)",
    },
  },
  fontFamily: { display: "var(--k-display)", body: "var(--k-body)" },
  borderRadius: { "k-card": "24px", "k-box": "20px", "k-tile": "18px", "k-dialog": "32px" },
};

// Second daisyUI theme for the redesigned app. The landing page keeps `kapan`, so don't edit that one.
// It keeps parts that aren't rebuilt yet from clashing with the new ones. No green: "success" is gold
// (better for the user) and "error" is the risk colour.
const kapanAppTheme = {
  "kapan-app": {
    "base-100": "#0E1110", "base-200": "#151918", "base-300": "#262C29", "base-content": "#ECEFEA",
    primary: "#F2C572", "primary-content": "#1A1406",
    secondary: "#98A19B", "secondary-content": "#0E1110",
    accent: "#F2C572", "accent-content": "#1A1406",
    neutral: "#262C29", "neutral-content": "#ECEFEA",
    info: "#ECEFEA", success: "#F2C572", warning: "#F2B0A4", error: "#F0A396",
    "--rounded-btn": "1.625rem", "--rounded-box": "1.5rem", "--rounded-badge": "1rem",
    ".tooltip": { "--tooltip-tail": "6px" },
    ".link": { textUnderlineOffset: "2px" },
  },
};

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}", "./utils/**/*.{js,ts,jsx,tsx}"],
  plugins: [
    require("daisyui"),
    // `kapp:` styles an element only inside the redesigned app. Use it on components the landing
    // page shares (wallet button, pending orders drawer) until they are rebuilt for the app alone.
    plugin(({ addVariant }) => addVariant("kapp", ".kapan-app &")),
  ],
  darkTheme: "kapan",
  darkMode: ["selector", "[data-theme='kapan'], [data-theme='kapan-app']"],
  daisyui: {
    themes: [
      // Kapan theme - minimal dark aesthetic (the only theme)
      {
        kapan: {
          "base-100": "#0a0a0a",      // Near-black main bg
          "base-200": "#101010",      // Slightly lighter surfaces
          "base-300": "#1a1a1a",      // Borders/accents
          "base-content": "#e5e5e5",  // Light text
          primary: "#ffffff",         // White as primary (clean CTAs)
          "primary-content": "#0a0a0a",
          secondary: "#71717a",       // Zinc-500 muted
          "secondary-content": "#e5e5e5",
          accent: "#3b82f6",          // Blue accent for highlights
          "accent-content": "#ffffff",
          neutral: "#27272a",
          "neutral-content": "#e5e5e5",
          info: "#38bdf8",
          success: "#4ade80",
          warning: "#fbbf24",
          error: "#f87171",
          "--rounded-btn": "0.625rem",
          "--rounded-box": "1rem",
          "--rounded-badge": "0.5rem",
          ".tooltip": { "--tooltip-tail": "6px" },
          ".link": { textUnderlineOffset: "2px" },
          ".link:hover": { opacity: "0.8" },
        },
      },
      kapanAppTheme,
    ],
    // Force kapan as the default
    darkTheme: "kapan",
  },
  theme: {
    // Set as theme.screens, not extend: Tailwind needs breakpoints in size order and anything added
    // through extend lands at the end. The standard ones are unchanged; tablet / wide / ultra are the
    // redesign's layout steps (760 / 1600 / 2200).
    screens: { sm: "640px", tablet: "760px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px", wide: "1600px", ultra: "2200px" },
    container: {
      center: true,
      padding: "0.5rem",
      screens: {
        lg: "1680px",
        xl: "1680px",
        "2xl": "2300px", // 2/3 of 3440px for ultra-wide screens
      },
    },
    extend: {
      colors: kapanAppExtend.colors,
      borderRadius: kapanAppExtend.borderRadius,
      fontFamily: {
        mono: ["var(--font-geist-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
        ...kapanAppExtend.fontFamily,
      },
      boxShadow: { center: "0 0 12px -2px rgb(0 0 0 / 0.05)" },
      animation: {
        "pulse-fast": "pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "gradient-x": "gradient-x 8s ease infinite",
      },
      keyframes: {
        "gradient-x": {
          "0%, 100%": { "background-position": "left center" },
          "50%": { "background-position": "right center" },
        },
      },
    },
  },
};
