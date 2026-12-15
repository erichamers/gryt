// Projeção do trajeto GPS para coordenadas de tela (equirretangular corrigida pela latitude).

export type Projected = { points: [number, number][]; start: [number, number]; end: [number, number] };

/** Encaixa o trajeto em `width`×`height`, centralizado, com `pad` de folga. */
export function projectRoute(route: [number, number][], width: number, height: number, pad: number): Projected | null {
  if (route.length < 2 || width <= 0 || height <= 0) return null;
  const lat0 = (route.reduce((s, p) => s + p[0], 0) / route.length) * (Math.PI / 180);
  const xy = route.map(([lat, lon]) => [lon * Math.cos(lat0), -lat] as const);
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const spanX = Math.max(...xs) - minX || 1e-9;
  const spanY = Math.max(...ys) - minY || 1e-9;
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanY);
  const offX = (width - spanX * scale) / 2;
  const offY = (height - spanY * scale) / 2;
  const points = xy.map(([x, y]) => [offX + (x - minX) * scale, offY + (y - minY) * scale] as [number, number]);
  return { points, start: points[0], end: points[points.length - 1] };
}

export function toSvgPoints(points: [number, number][]): string {
  return points.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

/** Parte do trajeto entre duas frações da distância (0 a 1), medindo o caminho ponto a ponto. */
export function routeSegment(route: [number, number][], from: number, to: number): [number, number][] | undefined {
  if (route.length < 2 || !(to > from)) return undefined;
  const R = 6371000;
  const rad = Math.PI / 180;
  const acc = [0];
  for (let i = 1; i < route.length; i++) {
    const [a1, o1] = route[i - 1];
    const [a2, o2] = route[i];
    const x = (o2 - o1) * rad * Math.cos(((a1 + a2) / 2) * rad);
    const y = (a2 - a1) * rad;
    acc.push(acc[i - 1] + Math.sqrt(x * x + y * y) * R);
  }
  const total = acc[acc.length - 1];
  if (total <= 0) return undefined;
  const a = Math.max(0, from) * total;
  const b = Math.min(1, to) * total;
  const seg = route.filter((_, i) => acc[i] >= a && acc[i] <= b);
  return seg.length >= 2 ? seg : undefined;
}
