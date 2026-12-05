"use client";

import { useEffect, useRef } from "react";

const title = "YOUR DEFI. YOUR MOVE.";
const glyphs = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export function HeroTitle() {
  const visual = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const node = visual.current;
    if (!node || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;

    const started = performance.now();
    const timer = window.setInterval(() => {
      const remaining = Math.max(0, title.length - Math.floor(((performance.now() - started) / 650) * title.length));
      node.textContent = Array.from(title, (letter, index) =>
        index < remaining && /[A-Z]/.test(letter) ? glyphs[Math.floor(Math.random() * glyphs.length)] : letter,
      ).join("");
      if (remaining === 0) window.clearInterval(timer);
    }, 55);

    return () => { window.clearInterval(timer); node.textContent = title; };
  }, []);

  return (
    <>
      <span className="sr-only">Your DeFi. Your move.</span>
      <span ref={visual} aria-hidden="true">{title}</span>
    </>
  );
}
