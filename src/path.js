import { PATH_RADIUS } from './config.js';

function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function catmullRomPoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * ((2 * p1.x) +
      (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * ((2 * p1.y) +
      (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3)
  };
}

export class Path {
  constructor(points, { curved = false, closed = false } = {}) {
    this.points = points.map(p => ({ ...p }));
    this.curved = curved;
    // Build dense samples for movement, rendering, and collision.
    this.samples = []; // {t, x, y, s}
    let s = 0;
    if (curved) {
      const ctrl = [
        points[0],
        ...points,
        points[points.length - 1]
      ];
      const segments = ctrl.length - 3;
      const stepsPerSeg = 24;
      for (let i = 0; i < segments; i++) {
        const p0 = ctrl[i], p1 = ctrl[i + 1], p2 = ctrl[i + 2], p3 = ctrl[i + 3];
        for (let j = 0; j < stepsPerSeg; j++) {
          const t = j / stepsPerSeg;
          const pt = catmullRomPoint(p0, p1, p2, p3, t);
          this.samples.push({ t: (i + t) / segments, x: pt.x, y: pt.y, s });
          s += dist(pt, this.samples[this.samples.length - 2] || pt);
        }
      }
      this.samples.push({ t: 1, x: points[points.length - 1].x, y: points[points.length - 1].y, s });
    } else {
      for (let i = 0; i < points.length; i++) {
        this.samples.push({ t: i / (points.length - 1), x: points[i].x, y: points[i].y, s });
        if (i + 1 < points.length) s += dist(points[i], points[i + 1]);
      }
    }
    this.totalLength = s;
    for (const sm of this.samples) sm.sRel = sm.s / this.totalLength;
    this.inlet = this.samples[0];
    this.collector = this.samples[this.samples.length - 1];
  }

  at(t) {
    // t in [0,1] parametric progress; return {x,y,angle,t}.
    if (!Number.isFinite(t)) t = 0;
    if (t <= 0) return { ...this.samples[0], angle: this.angleAt(0) };
    if (t >= 1) return { ...this.samples[this.samples.length - 1], angle: this.angleAt(1) };
    let lo = 0, hi = this.samples.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.samples[mid].t < t) lo = mid + 1;
      else hi = mid;
    }
    const b = this.samples[lo];
    const a = this.samples[Math.max(0, lo - 1)];
    const tt = a.t === b.t ? 0 : (t - a.t) / (b.t - a.t);
    const x = a.x + (b.x - a.x) * tt;
    const y = a.y + (b.y - a.y) * tt;
    return { x, y, angle: this.angleAt(t), t };
  }

  angleAt(t) {
    if (!Number.isFinite(t)) t = 0;
    if (this.samples.length < 2) return 0;
    const i = Math.min(this.samples.length - 2, Math.max(0, Math.floor(t * (this.samples.length - 1))));
    const a = this.samples[i], b = this.samples[i + 1];
    return Math.atan2(b.y - a.y, b.x - a.x);
  }

  distToPoint(px, py) {
    let best = Infinity;
    for (const s of this.samples) {
      const d = Math.hypot(s.x - px, s.y - py);
      if (d < best) best = d;
    }
    return best;
  }
}
