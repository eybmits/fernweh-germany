export interface ScreenPoint {
  x: number;
  y: number;
}

function perpDistSq(p: ScreenPoint, a: ScreenPoint, b: ScreenPoint): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    return (p.x - a.x) ** 2 + (p.y - a.y) ** 2;
  }
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq));
  const projX = a.x + t * dx;
  const projY = a.y + t * dy;
  return (p.x - projX) ** 2 + (p.y - projY) ** 2;
}

/**
 * Ramer-Douglas-Peucker simplification in screen pixels to remove micro-jitter
 * while keeping the exact organic silhouette of the user's hand-drawn shape.
 */
export function simplifyScreenPoints(points: ScreenPoint[], epsilonPx = 3.5): ScreenPoint[] {
  if (points.length <= 3) return points;
  const epsSq = epsilonPx * epsilonPx;

  const simplifySlice = (start: number, end: number, out: ScreenPoint[]) => {
    let maxDistSq = 0;
    let index = start;
    for (let i = start + 1; i < end; i++) {
      const dSq = perpDistSq(points[i], points[start], points[end]);
      if (dSq > maxDistSq) {
        maxDistSq = dSq;
        index = i;
      }
    }
    if (maxDistSq > epsSq) {
      simplifySlice(start, index, out);
      out.pop();
      simplifySlice(index, end, out);
    } else {
      out.push(points[start], points[end]);
    }
  };

  const result: ScreenPoint[] = [];
  simplifySlice(0, points.length - 1, result);
  return result;
}

/**
 * Closed Chaikin corner-cutting subdivision: turns a raw hand-drawn polygon into
 * a natural, silky C1-continuous closed curve (including smoothly rounding the closing seam).
 */
export function smoothClosedLoop(points: ScreenPoint[], iterations = 2): ScreenPoint[] {
  if (points.length < 3) return points;
  let current = points;

  // Drop duplicated closing point so the seam curves naturally without a kink
  if (current.length > 3) {
    const first = current[0];
    const last = current[current.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 16) {
      current = current.slice(0, -1);
    }
  }

  for (let iter = 0; iter < iterations; iter++) {
    const next: ScreenPoint[] = [];
    const n = current.length;
    for (let i = 0; i < n; i++) {
      const p0 = current[i];
      const p1 = current[(i + 1) % n];
      next.push(
        { x: 0.75 * p0.x + 0.25 * p1.x, y: 0.75 * p0.y + 0.25 * p1.y },
        { x: 0.25 * p0.x + 0.75 * p1.x, y: 0.25 * p0.y + 0.75 * p1.y }
      );
    }
    current = next;
  }

  return current;
}

/**
 * Full pipeline: simplify noisy raw pointer points -> closed Chaikin smooth loop.
 */
export function finalizeFreehandLoop(rawPoints: ScreenPoint[]): ScreenPoint[] {
  if (rawPoints.length < 3) return rawPoints;
  const simplified = simplifyScreenPoints(rawPoints, 4.0);
  if (simplified.length < 3) return rawPoints;
  return smoothClosedLoop(simplified, 2);
}

/**
 * Builds a silky closed quadratic Bézier SVG path (`d` attribute) through midpoints
 * of an organic loop of control points.
 */
export function buildSmoothClosedSvgPath(points: ScreenPoint[]): string {
  const n = points.length;
  if (n < 3) return '';

  const mid = (a: ScreenPoint, b: ScreenPoint) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });

  const start = mid(points[n - 1], points[0]);
  const parts: string[] = [`M ${start.x.toFixed(1)} ${start.y.toFixed(1)}`];

  for (let i = 0; i < n; i++) {
    const ctrl = points[i];
    const nextMid = mid(points[i], points[(i + 1) % n]);
    parts.push(
      `Q ${ctrl.x.toFixed(1)} ${ctrl.y.toFixed(1)} ${nextMid.x.toFixed(1)} ${nextMid.y.toFixed(1)}`
    );
  }
  parts.push('Z');
  return parts.join(' ');
}

/**
 * Renders a buttery quadratic-Bézier freehand ink stroke onto a live HiDPI HTML5 canvas
 * with soft interior fill preview, clean white halo, terracotta ink, and start-anchor snap cue.
 */
export function renderLiveFreehandStroke(
  ctx: CanvasRenderingContext2D,
  points: ScreenPoint[],
  width: number,
  height: number
): void {
  ctx.clearRect(0, 0, width, height);
  if (points.length === 0) return;

  const traceSmoothOpenPath = () => {
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    if (points.length === 2) {
      ctx.lineTo(points[1].x, points[1].y);
    } else if (points.length > 2) {
      for (let i = 1; i < points.length - 1; i++) {
        const midX = (points[i].x + points[i + 1].x) / 2;
        const midY = (points[i].y + points[i + 1].y) / 2;
        ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
      }
      const last = points[points.length - 1];
      ctx.lineTo(last.x, last.y);
    }
  };

  // Soft interior tint preview (fill only — NO harsh straight closing border line!)
  if (points.length >= 6) {
    traceSmoothOpenPath();
    ctx.closePath();
    ctx.fillStyle = 'rgba(184, 82, 51, 0.11)';
    ctx.fill();
  }

  // Crisp white halo underneath so ink stays legible on both OSM maps & satellite imagery
  if (points.length >= 2) {
    traceSmoothOpenPath();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.lineWidth = 6.2;
    ctx.stroke();

    // Warm terracotta fountain-pen ink stroke
    traceSmoothOpenPath();
    ctx.strokeStyle = '#B85233';
    ctx.lineWidth = 2.8;
    ctx.stroke();
  }

  // Start anchor ring — gently expands when pen approaches start to signal closing the loop
  const start = points[0];
  const tail = points[points.length - 1];
  const nearClose =
    points.length >= 12 && Math.hypot(tail.x - start.x, tail.y - start.y) <= 32;

  if (nearClose) {
    ctx.beginPath();
    ctx.arc(start.x, start.y, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(184, 82, 51, 0.18)';
    ctx.fill();
  }

  ctx.beginPath();
  ctx.arc(start.x, start.y, nearClose ? 5.8 : 4.2, 0, Math.PI * 2);
  ctx.fillStyle = '#B85233';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#FFFFFF';
  ctx.stroke();
}
