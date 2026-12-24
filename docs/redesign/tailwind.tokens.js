// For packages/nextjs/tailwind.config.js (Tailwind 3.4, daisyUI 4).
// Needs tokens.css to be loaded. See "Tokens" in HANDOFF.md for how the two fit together.

/** Merge into theme.extend. Gives bg-k-card, text-k-muted, wide:grid and so on. */
const extend = {
  colors: {
    k: {
      bg: "var(--k-bg)", card: "var(--k-card)", menu: "var(--k-menu)", raised: "var(--k-raised)", segment: "var(--k-segment)",
      line: "var(--k-line)", "line-soft": "var(--k-line-soft)", axis: "var(--k-axis)", ring: "var(--k-ring)", track: "var(--k-track)",
      text: "var(--k-text)", muted: "var(--k-muted)",
      accent: "var(--k-accent)", "on-accent": "var(--k-on-accent)", "accent-tint": "var(--k-accent-tint)",
      risk: "var(--k-risk)", warn: "var(--k-warn)", "risk-tint": "var(--k-risk-tint)",
    },
  },
  fontFamily: { display: "var(--k-display)", body: "var(--k-body)" },
  borderRadius: { "k-card": "24px", "k-box": "20px", "k-tile": "18px", "k-dialog": "32px" },
};

/**
 * Use as theme.screens, not theme.extend.screens. Tailwind 3 needs breakpoints in size order,
 * and anything added through extend lands at the end. The standard ones are unchanged.
 */
const screens = {
  sm: "640px", tablet: "760px", md: "768px", lg: "1024px", xl: "1280px", "2xl": "1536px", wide: "1600px", ultra: "2200px",
};

/** A second daisyUI theme. It keeps parts that aren't rebuilt yet from clashing with the new ones. */
const kapanApp = {
  "kapan-app": {
    "base-100": "#0E1110", "base-200": "#151918", "base-300": "#262C29", "base-content": "#ECEFEA",
    primary: "#F2C572", "primary-content": "#1A1406",
    secondary: "#98A19B", "secondary-content": "#0E1110",
    accent: "#F2C572", "accent-content": "#1A1406",
    neutral: "#262C29", "neutral-content": "#ECEFEA",
    info: "#ECEFEA", success: "#F2C572", warning: "#F2B0A4", error: "#F0A396",
    "--rounded-btn": "1.625rem", "--rounded-box": "1.5rem", "--rounded-badge": "1rem",
  },
};

module.exports = { extend, screens, kapanApp };
