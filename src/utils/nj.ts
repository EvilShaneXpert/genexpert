/**
 * Neighbour joining (Saitou & Nei 1987) over the FST matrix.
 *
 * This is the one tree-building method that suits these distances. FST here is
 * ancestry distance *plus* each population's own drift, and drift is a terminal
 * branch: it lengthens every distance involving one population and nothing
 * else. UPGMA would read that as "diverged earlier" and push drifted isolates
 * -- Kalash, Onge, Samaritans, Ju|'hoansi -- down to the root, inventing an
 * ancient split that never happened. Neighbour joining has no clock assumption
 * and puts drift where it belongs: on that population's own branch.
 *
 * The tree is therefore descriptive, not a dated phylogeny. Branch lengths are
 * in FST units; nothing here converts them to years, because that conversion
 * needs effective population sizes the dataset does not carry.
 */

export interface NjNode {
  id: string;
  /** Only leaves carry a population id. */
  popId?: string;
  name: string;
  children: NjNode[];
  /** Branch length to the parent, in FST units. Negative values are clamped. */
  length: number;
}

export interface NjInput {
  id: string;
  name: string;
}

/**
 * Build an unrooted NJ tree, returned rooted at the last join for drawing.
 *
 * `dist(i, j)` must be symmetric with a zero diagonal. Fewer than three taxa
 * has no interior structure, so those are returned as a flat node.
 */
export function neighbourJoin(
  taxa: NjInput[],
  dist: (a: string, b: string) => number,
): NjNode | null {
  const n = taxa.length;
  if (n === 0) return null;
  if (n === 1) {
    return { id: taxa[0].id, popId: taxa[0].id, name: taxa[0].name, children: [], length: 0 };
  }

  // Working matrix over active clusters.
  const nodes: NjNode[] = taxa.map((t) => ({
    id: t.id, popId: t.id, name: t.name, children: [], length: 0,
  }));
  const d: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (_, j) => (i === j ? 0 : dist(taxa[i].id, taxa[j].id))),
  );
  const active: number[] = nodes.map((_, i) => i);
  let nextId = 0;

  while (active.length > 2) {
    const m = active.length;
    // Net divergence of each cluster from all the others.
    const r = new Map<number, number>();
    for (const i of active) {
      let sum = 0;
      for (const j of active) if (i !== j) sum += d[i][j];
      r.set(i, sum);
    }

    // Q(i,j) = (m-2) d(i,j) - r(i) - r(j); the smallest Q is the pair to join.
    // Minimising Q rather than d is the whole point of NJ: it corrects for how
    // far each cluster sits from everything else, so a fast-drifting isolate is
    // not mistaken for an early branch.
    let bi = active[0];
    let bj = active[1];
    let best = Infinity;
    for (let x = 0; x < m; x++)
      for (let y = x + 1; y < m; y++) {
        const i = active[x];
        const j = active[y];
        const q = (m - 2) * d[i][j] - r.get(i)! - r.get(j)!;
        if (q < best) {
          best = q;
          bi = i;
          bj = j;
        }
      }

    // Split the joined distance between the two branches.
    const dij = d[bi][bj];
    const delta = (r.get(bi)! - r.get(bj)!) / (m - 2);
    // Negative branch lengths are a known NJ artefact on non-additive data, and
    // FST is not additive. Clamp to zero rather than drawing a branch that goes
    // backwards; the pairing itself is unaffected.
    const li = Math.max(0, (dij + delta) / 2);
    const lj = Math.max(0, (dij - delta) / 2);

    const a = nodes[bi];
    const b = nodes[bj];
    a.length = li;
    b.length = lj;
    const joined: NjNode = {
      id: `nj${nextId++}`,
      name: '',
      children: [a, b],
      length: 0,
    };

    // The new cluster takes bi's slot; bj leaves the active set.
    nodes[bi] = joined;
    for (const k of active) {
      if (k === bi || k === bj) continue;
      const nd = (d[bi][k] + d[bj][k] - dij) / 2;
      d[bi][k] = nd;
      d[k][bi] = nd;
    }
    active.splice(active.indexOf(bj), 1);
  }

  // Two clusters left: join them as the root.
  const [i, j] = active;
  const a = nodes[i];
  const b = nodes[j];
  const half = Math.max(0, d[i][j]) / 2;
  a.length = half;
  b.length = half;
  return { id: `nj${nextId}`, name: '', children: [a, b], length: 0 };
}

/** Every leaf, left to right. */
export function leaves(root: NjNode): NjNode[] {
  const out: NjNode[] = [];
  const walk = (n: NjNode) => {
    if (!n.children.length) out.push(n);
    else n.children.forEach(walk);
  };
  walk(root);
  return out;
}

/** Depth of a node from the root, in summed branch length. */
export function depths(root: NjNode): Map<string, number> {
  const out = new Map<string, number>();
  const walk = (n: NjNode, acc: number) => {
    const here = acc + n.length;
    out.set(n.id, here);
    n.children.forEach((c) => walk(c, here));
  };
  walk(root, 0);
  return out;
}

/** Tree height, for scaling the drawing. */
export function maxDepth(root: NjNode): number {
  let best = 0;
  for (const v of depths(root).values()) best = Math.max(best, v);
  return best;
}

/**
 * Patristic distance: the path length between two leaves through the tree.
 * Used to check how faithfully the tree reproduces the matrix it came from.
 */
export function patristic(root: NjNode, aId: string, bId: string): number | null {
  const pathTo = (target: string): NjNode[] | null => {
    const stack: Array<{ node: NjNode; trail: NjNode[] }> = [{ node: root, trail: [root] }];
    while (stack.length) {
      const { node, trail } = stack.pop()!;
      if (node.popId === target) return trail;
      for (const c of node.children) stack.push({ node: c, trail: [...trail, c] });
    }
    return null;
  };
  const pa = pathTo(aId);
  const pb = pathTo(bId);
  if (!pa || !pb) return null;
  let shared = 0;
  while (shared < pa.length && shared < pb.length && pa[shared] === pb[shared]) shared++;
  let total = 0;
  for (let i = shared; i < pa.length; i++) total += pa[i].length;
  for (let i = shared; i < pb.length; i++) total += pb[i].length;
  return total;
}
