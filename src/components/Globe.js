import { useEffect, useRef } from "react";
import { isLand } from "@/lib/land";
import { prefersReducedMotion } from "@/lib/motion";

const SIZE = 960;
const C = SIZE / 2;
const R = SIZE * 0.4;
const RAD = Math.PI / 180;
const TILT = 22 * RAD;
const TURN_SECONDS = 40;
const RIYADH = [46.7, 24.7];
const CITIES = [[-0.1, 51.5], [77.2, 28.6], [103.8, 1.35], [36.8, -1.3], [116.4, 39.9], [-74, 40.7]];

const vec = ([lon, lat]) => [
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
];

/* evenly spread points on the sphere, keeping the ones on land */
function landDots(n) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const lat = Math.asin(1 - (2 * (i + 0.5)) / n) / RAD;
    const lon = ((i * 137.50776) % 360) - 180;
    if (isLand(lon, lat)) out.push(vec([lon, lat]));
  }
  return out;
}

/* great-circle path from a to b, lifted off the surface in the middle */
function arc(a, b) {
  const w = Math.acos(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
  return Array.from({ length: 49 }, (_, i) => {
    const t = i / 48;
    const p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w);
    const lift = 1 + 0.12 * w * Math.sin(Math.PI * t);
    return a.map((v, k) => (v * p + b[k] * q) * lift);
  });
}

/* Rotating dotted Earth, starting with Saudi Arabia in front. */
export default function Globe() {
  const ref = useRef(null);

  useEffect(() => {
    const cv = ref.current;
    const ctx = cv.getContext("2d");
    const dots = landDots(11000);
    const home = vec(RIYADH);
    const arcs = CITIES.map((c) => arc(home, vec(c)));

    const glow = ctx.createRadialGradient(C, C, R * 0.95, C, C, R * 1.24);
    glow.addColorStop(0, "rgba(60,192,251,.5)");
    glow.addColorStop(0.3, "rgba(60,192,251,.16)");
    glow.addColorStop(1, "rgba(60,192,251,0)");
    const ocean = ctx.createRadialGradient(C - R * 0.35, C - R * 0.4, R * 0.1, C, C, R);
    ocean.addColorStop(0, "#17558f");
    ocean.addColorStop(0.55, "#0d2a5e");
    ocean.addColorStop(1, "#0a0f38");

    const disc = (x, y, r, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fill();
    };

    function draw(t) {
      const a = -RIYADH[0] * RAD + (t / TURN_SECONDS) * 2 * Math.PI;
      const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(TILT), st = Math.sin(TILT);
      const project = ([x, y, z]) => {
        const x1 = x * ca + z * sa, z1 = z * ca - x * sa;
        return [C + R * x1, C - R * (y * ct - z1 * st), y * st + z1 * ct];
      };
      const visible = ([x, y, z]) => z > 0 || Math.hypot(x - C, y - C) > R;

      ctx.clearRect(0, 0, SIZE, SIZE);
      disc(C, C, R * 1.24, glow);
      disc(C, C, R, ocean);

      ctx.fillStyle = "#7fdcff";
      for (const d of dots) {
        const [x, y, z] = project(d);
        if (z <= 0) continue;
        ctx.globalAlpha = 0.25 + 0.75 * z;
        const s = 2 + 2.6 * z;
        ctx.fillRect(x - s / 2, y - s / 2, s, s);
      }
      ctx.globalAlpha = 1;

      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "rgba(255,170,70,.75)";
      arcs.forEach((path, n) => {
        const pts = path.map(project);
        ctx.beginPath();
        pts.forEach((p, i) => {
          if (i && visible(p) && visible(pts[i - 1])) {
            ctx.moveTo(pts[i - 1][0], pts[i - 1][1]);
            ctx.lineTo(p[0], p[1]);
          }
        });
        ctx.stroke();
        const end = pts[48];
        if (end[2] > 0) disc(end[0], end[1], 5, "#ffb454");
        const dot = pts[Math.floor(((t / 3 + n / arcs.length) % 1) * 49)];
        if (visible(dot)) disc(dot[0], dot[1], 5.5, "#ffe36b");
      });

      const [hx, hy, hz] = project(home);
      if (hz > 0) {
        const p = (t / 2) % 1;
        disc(hx, hy, 10 + 26 * p, `rgba(255,227,107,${0.45 * (1 - p)})`);
        disc(hx, hy, 8, "#ffe36b");
      }
    }

    draw(0);
    if (prefersReducedMotion()) return;

    /* only runs while on screen */
    let raf = 0, last = 0, t = 0;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      if (now - last < 30) return;
      t += Math.min(now - last, 100) / 1000;
      last = now;
      draw(t);
    };
    const io = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(raf);
      if (e.isIntersecting) {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    });
    io.observe(cv);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  return <canvas className="globe" ref={ref} width={SIZE} height={SIZE} role="img" aria-label="Rotating Earth with lines connecting Riyadh to cities around the world" />;
}
