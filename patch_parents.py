# -*- coding: utf-8 -*-
"""Dashed lines from a simulated child back to its two parents."""
import io

# ------------------------------------------------------------------- store
p = 'src/store/useAtlas.ts'
s = io.open(p, encoding='utf-8').read()
old = "export interface UserSample extends CoordSample {"
new = """export interface UserSample extends CoordSample {
  /**
   * For a simulated child, the two populations it was bred from, so the views
   * can draw it joined to them. Absent for samples the user pasted in.
   */
  parents?: [string, string];"""
assert old in s, 'UserSample'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('store: parents on UserSample')

# --------------------------------------------------------- OffspringModal
p = 'src/components/OffspringModal.tsx'
s = io.open(p, encoding='utf-8').read()
old = """        origin: 'model',
        isG25: false,
      },"""
new = """        origin: 'model',
        isG25: false,
        parents: [dad.id, mum.id],
      },"""
assert old in s, 'addUserSamples'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('modal: records parents')

# ----------------------------------------------------------- ScatterCanvas
p = 'src/components/ScatterCanvas.tsx'
s = io.open(p, encoding='utf-8').read()
old = """  /** Set for the user's own samples, which are drawn with a glowing ring. */
  user?: boolean;"""
new = """  /** Set for the user's own samples, which are drawn with a glowing ring. */
  user?: boolean;
  /** Ids this point was bred from; drawn as dashed lines back to them. */
  parents?: [string, string];"""
assert old in s, 'PlotPoint'
s = s.replace(old, new, 1)

# Draw the links underneath the points.
old = """    const ordered = [...visible].sort("""
new = """    // Dashed lines from a simulated child to the two populations it came from,
    // drawn before the dots so they pass behind them.
    const at = new Map(visible.map((v) => [v.p.id, v]));
    for (const v of visible) {
      if (!v.p.parents) continue;
      for (const pid of v.p.parents) {
        const par = at.get(pid);
        if (!par) continue;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(232,121,249,0.55)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(v.sx, v.sy);
        ctx.lineTo(par.sx, par.sy);
        ctx.stroke();
        ctx.restore();
      }
    }

    const ordered = [...visible].sort("""
assert old in s, 'ordered'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('scatter: dashed parent links')

# ---------------------------------------------------------------- PcaPlot
p = 'src/components/PcaPlot.tsx'
s = io.open(p, encoding='utf-8').read()
old = "        user: true,"
new = "        user: true,\n        parents: u.parents,"
assert old in s, 'pca user point'
s = s.replace(old, new, 1)
io.open(p, 'w', encoding='utf-8').write(s)
print('pca: passes parents through')
