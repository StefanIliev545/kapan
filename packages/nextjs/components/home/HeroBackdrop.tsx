"use client";

import { useEffect, useRef } from "react";
import styles from "./HeroBackdrop.module.css";

type Point = readonly [number, number, number];
type Edge = readonly [number, number];

const PHI = (1 + Math.sqrt(5)) / 2;
const FACES = [
  [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
  [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
  [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
  [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
];
const CORNERS: Point[] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
];

function normalize([x, y, z]: Point): Point {
  const scale = 2.7 / Math.hypot(x, y, z);
  return [x * scale, y * scale, z * scale];
}

// Subdivide each icosahedron face once, sharing its midpoint with its neighbour.
function createShell() {
  const points = CORNERS.map(normalize);
  const midpoints = new Map<string, number>();
  const edges = new Map<string, Edge>();
  const key = (a: number, b: number) => `${Math.min(a, b)},${Math.max(a, b)}`;

  function midpoint(a: number, b: number) {
    const id = key(a, b);
    const existing = midpoints.get(id);
    if (existing !== undefined) return existing;
    const p = points[a];
    const q = points[b];
    points.push(normalize([p[0] + q[0], p[1] + q[1], p[2] + q[2]]));
    const index = points.length - 1;
    midpoints.set(id, index);
    return index;
  }

  for (const [a, b, c] of FACES) {
    const ab = midpoint(a, b);
    const bc = midpoint(b, c);
    const ca = midpoint(c, a);
    for (const [first, second] of [[a, ab], [ab, b], [b, bc], [bc, c], [c, ca], [ca, a], [ab, bc], [bc, ca], [ca, ab]]) {
      edges.set(key(first, second), [first, second]);
    }
  }
  return { points, edges: [...edges.values()] };
}

const shell = createShell();
const layers = ["farWire", "nearWire", "nodes", "tail", "beam", "tip"] as const;
type Layer = (typeof layers)[number];
const cameraZ = 1.8;
const nearPlane = 0.1;
const focalLength = 450 / Math.tan(Math.PI / 6);

function cameraPoints(time: number): Point[] {
  const pitch = Math.PI / 4 + time * 0.012;
  const yaw = time * 0.018;
  const roll = time * 0.008;
  const cx = Math.cos(pitch), sx = Math.sin(pitch);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cz = Math.cos(roll), sz = Math.sin(roll);
  return shell.points.map(([x, y, z]) => {
    const tx = x * cz - y * sz;
    const ty = x * sz + y * cz;
    const tz = z * cy - tx * sy;
    return [tx * cy + z * sy, ty * cx - tz * sx, cameraZ - (ty * sx + tz * cx)];
  });
}

function interpolate(a: Point, b: Point, t: number): Point {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

function project([x, y, depth]: Point) {
  return [focalLength * x / depth, -focalLength * y / depth] as const;
}

// The camera sits inside the shell. Clip edges at the near plane before projection.
function segment(a: Point, b: Point) {
  if (a[2] <= nearPlane && b[2] <= nearPlane) return "";
  const start = a[2] < nearPlane ? interpolate(a, b, (nearPlane - a[2]) / (b[2] - a[2])) : a;
  const end = b[2] < nearPlane ? interpolate(b, a, (nearPlane - b[2]) / (a[2] - b[2])) : b;
  const [x, y] = project(start);
  const [u, v] = project(end);
  if (Math.min(x, u) > 1200 || Math.max(x, u) < -1200 || Math.min(y, v) > 450 || Math.max(y, v) < -450) return "";
  return `M${x.toFixed(1)} ${y.toFixed(1)}L${u.toFixed(1)} ${v.toFixed(1)}`;
}

function frame(time: number): Record<Layer, string> {
  const paths = { farWire: "", nearWire: "", nodes: "", tail: "", beam: "", tip: "" };
  const points = cameraPoints(time);
  for (const [from, to] of shell.edges) {
    const a = points[from], b = points[to];
    paths[(a[2] + b[2]) / 2 > 3.2 ? "farWire" : "nearWire"] += segment(a, b);
  }
  for (const point of points) {
    if (point[2] <= nearPlane) continue;
    const [x, y] = project(point);
    if (Math.abs(x) > 1208 || Math.abs(y) > 458) continue;
    const size = Math.min(12, 24 / point[2]);
    paths.nodes += `M${(x - size / 2).toFixed(1)} ${(y - size / 2).toFixed(1)}h${size.toFixed(1)}v${size.toFixed(1)}h-${size.toFixed(1)}Z`;
  }

  // Fourteen tracers drift independently, like the lights on the original wireframe.
  for (let i = 0; i < 14; i++) {
    const progress = time * (0.15 + (i % 6) * 0.026) + ((i * 13 + 5) % 17) / 11;
    const [from, to] = shell.edges[(i * 37 + Math.floor(progress / 1.6) * 31 + 9) % shell.edges.length];
    const phase = progress % 1.6;
    const head = interpolate(points[from], points[to], Math.min(phase, 1));
    const tail = interpolate(points[from], points[to], Math.max(0, phase - 0.6));
    const middle = interpolate(tail, head, 0.5);
    const bright = interpolate(tail, head, 0.82);
    paths.tail += segment(tail, middle);
    paths.beam += segment(middle, bright);
    paths.tip += segment(bright, head);
  }
  return paths;
}

const initialFrame = frame(0);

export function HeroBackdrop() {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || typeof IntersectionObserver === "undefined") return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const paths = svg.querySelectorAll("path");
    let visible = false;
    let elapsed = 0;
    let lastPaint = 0;
    let request = 0;

    function draw(now: number) {
      if (!lastPaint || now - lastPaint >= 1000 / 24) {
        if (lastPaint) elapsed += Math.min(now - lastPaint, 100) / 1000;
        lastPaint = now;
        const next = frame(elapsed);
        layers.forEach((layer, index) => paths[index].setAttribute("d", next[layer]));
      }
      request = requestAnimationFrame(draw);
    }

    function sync() {
      cancelAnimationFrame(request);
      lastPaint = 0;
      if (visible && !motion.matches && !document.hidden) request = requestAnimationFrame(draw);
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    observer.observe(svg);
    motion.addEventListener("change", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      cancelAnimationFrame(request);
      observer.disconnect();
      motion.removeEventListener("change", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);

  return (
    <div className={styles.backdrop} aria-hidden="true">
      <svg ref={svgRef} className={styles.scene} viewBox="-1200 -450 2400 900" preserveAspectRatio="xMidYMid slice" focusable="false">
        {layers.map(layer => <path key={layer} className={styles[layer]} d={initialFrame[layer]} />)}
      </svg>
    </div>
  );
}
