/**
 * Geometry for the map view: great circles, and fanning out markers that land
 * on top of each other.
 *
 * Kept apart from the component because both are easy to get subtly wrong and
 * worth testing directly. The spiderfy pass in particular has to be stable
 * frame to frame -- a ring that reshuffles as you pan is unusable -- so it is
 * written to depend only on its input, never on iteration order or timing.
 */
import { geoInterpolate } from 'd3-geo';

/** [longitude, latitude], the order d3-geo takes. */
export type LonLat = [number, number];

/**
 * Points along the great circle between two places.
 *
 * A straight line on a projected map is not the shortest path on a globe, and
 * for long links the difference is the whole point: the steppe-to-South-Asia
 * route reads completely differently drawn as a geodesic. Sampling and letting
 * the projection bend each segment gives the real arc.
 */
export function greatCircle(a: LonLat, b: LonLat, steps = 48): LonLat[] {
  const interp = geoInterpolate(a, b);
  const out: LonLat[] = [];
  for (let i = 0; i <= steps; i++) out.push(interp(i / steps) as LonLat);
  return out;
}

/**
 * Great-circle distance in degrees, for deciding how finely to sample.
 *
 * Haversine rather than the shorter acos-of-dot-product form, which loses all
 * its precision exactly where this is used most: for two nearby points the dot
 * product rounds to just under 1, and acos turns that rounding into a distance
 * of about a millionth of a degree between a point and itself.
 */
export function angularDistance(a: LonLat, b: LonLat): number {
  const toRad = Math.PI / 180;
  const lat1 = a[1] * toRad;
  const lat2 = b[1] * toRad;
  const dLat = lat2 - lat1;
  const dLon = (b[0] - a[0]) * toRad;
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return (2 * Math.asin(Math.min(1, Math.sqrt(h))) * 180) / Math.PI;
}

// ------------------------------------------------------------------ spiderfy

export interface Marker {
  id: string;
  /** Projected screen position. */
  sx: number;
  sy: number;
}

export interface PlacedMarker {
  id: string;
  /** Where to draw it. */
  x: number;
  y: number;
  /** Where it actually is, for the leader line. */
  ax: number;
  ay: number;
  /** True when it was moved off its real position to make room. */
  fanned: boolean;
  /** How many markers share this spot, including this one. */
  groupSize: number;
}

export interface SpiderfyOptions {
  /** Markers closer than this on screen are treated as one spot. */
  radius?: number;
  /** Ring spacing per member. */
  spacing?: number;
  /** Below this group size, never fan: just draw them stacked. */
  minGroup?: number;
}

/**
 * Fan overlapping markers into a ring around the spot they share.
 *
 * Endogamous communities of one region sit at nearly the same coordinates --
 * the Levantine groups are within a degree of each other, and so are the
 * Dravidian ones -- so without this the map silently hides most of them behind
 * whichever happened to draw last.
 *
 * Grouping is single-linkage on screen distance, which is what the eye does:
 * if two pins touch they belong to the same pile, even when the pile is a
 * chain. Members are ordered by id so the ring is identical on every frame.
 */
export function spiderfy(markers: Marker[], opts: SpiderfyOptions = {}): PlacedMarker[] {
  const radius = opts.radius ?? 13;
  const spacing = opts.spacing ?? 15;
  const minGroup = opts.minGroup ?? 2;
  const n = markers.length;
  if (!n) return [];

  // Union-find over pairs within the radius.
  const parent = new Array(n).fill(0).map((_, i) => i);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (i: number, j: number) => {
    const a = find(i);
    const b = find(j);
    if (a !== b) parent[Math.max(a, b)] = Math.min(a, b);
  };

  // A grid keyed on the radius keeps this near-linear instead of n^2; at 245
  // markers either works, but the map re-runs it on every pan.
  const cell = Math.max(1, radius);
  const buckets = new Map<string, number[]>();
  const key = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  markers.forEach((m, i) => {
    const k = key(m.sx, m.sy);
    const list = buckets.get(k);
    if (list) list.push(i);
    else buckets.set(k, [i]);
  });
  markers.forEach((m, i) => {
    const cx = Math.floor(m.sx / cell);
    const cy = Math.floor(m.sy / cell);
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++) {
        for (const j of buckets.get(`${cx + dx},${cy + dy}`) ?? []) {
          if (j <= i) continue;
          const d = Math.hypot(markers[i].sx - markers[j].sx, markers[i].sy - markers[j].sy);
          if (d <= radius) union(i, j);
        }
      }
  });

  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const r = find(i);
    const g = groups.get(r);
    if (g) g.push(i);
    else groups.set(r, [i]);
  }

  const out: PlacedMarker[] = new Array(n);
  for (const members of groups.values()) {
    if (members.length < minGroup) {
      for (const i of members)
        out[i] = {
          id: markers[i].id,
          x: markers[i].sx, y: markers[i].sy,
          ax: markers[i].sx, ay: markers[i].sy,
          fanned: false, groupSize: members.length,
        };
      continue;
    }

    // Centre on the group, then ring the members around it.
    let cx = 0;
    let cy = 0;
    for (const i of members) {
      cx += markers[i].sx / members.length;
      cy += markers[i].sy / members.length;
    }
    const ordered = [...members].sort((a, b) => (markers[a].id < markers[b].id ? -1 : 1));
    const count = ordered.length;
    // Enough circumference for every member, and never tighter than the radius.
    const ringR = Math.max(radius, (spacing * count) / (2 * Math.PI));
    // Start at twelve o'clock so a pair reads as above/below, not left/right.
    const start = -Math.PI / 2;
    ordered.forEach((i, k) => {
      const angle = start + (k / count) * Math.PI * 2;
      out[i] = {
        id: markers[i].id,
        x: cx + Math.cos(angle) * ringR,
        y: cy + Math.sin(angle) * ringR,
        ax: markers[i].sx,
        ay: markers[i].sy,
        fanned: true,
        groupSize: count,
      };
    });
  }
  return out;
}
