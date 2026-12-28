/* 그림에서 표의 선을 찾아 칸으로 나눈다. gray: 밝기(0~255) 배열 */
const Grid = (() => {
  function find(gray, W, H) {
    // 주변보다 어두운 점(그늘진 사진도 견디도록 구역 평균과 비교)
    const S = new Float64Array((W + 1) * (H + 1)); for (let y = 0; y < H; y++) for (let x = 0, r = 0; x < W; x++) { r += gray[y * W + x]; S[(y + 1) * (W + 1) + x + 1] = S[y * (W + 1) + x + 1] + r; }
    const D = new Uint8Array(W * H), R = 24;
    for (let y = 0; y < H; y++) { const a = Math.max(0, y - R), b = Math.min(H, y + R + 1); for (let x = 0; x < W; x++) { const l = Math.max(0, x - R), r = Math.min(W, x + R + 1), m = (S[b * (W + 1) + r] - S[a * (W + 1) + r] - S[b * (W + 1) + l] + S[a * (W + 1) + l]) / ((b - a) * (r - l)); if (gray[y * W + x] < m * .88 - 2) D[y * W + x] = 1; } }
    const wall = new Uint8Array(W * H), min = Math.max(80, Math.round(W * .045)); let count = 0;
    const scan = (n, m, at) => { for (let i = 0; i < n; i++) for (let j = 0, st = -1, gap = 0; j <= m; j++) { const on = j < m && D[at(i, j)]; if (on) { if (st < 0) st = j; gap = 0; } else if (st >= 0 && (++gap > 2 || j === m)) { const e = j - gap + 1; if (e - st >= min) { count++; for (let k = st; k < e; k++) wall[at(i, k)] = 1; } st = -1; gap = 0; } } };
    scan(H, W, (y, x) => y * W + x); scan(W, H, (x, y) => y * W + x);
    if (count < 4) return { cells: [], dark: D, wall };
    // 선을 조금 굵게 하여 모서리의 틈을 메운다
    const fat = new Uint8Array(wall); for (let y = 2; y < H - 2; y++) for (let x = 2; x < W - 2; x++) if (wall[y * W + x]) for (let d = -2; d <= 2; d++) { fat[y * W + x + d] = 1; fat[(y + d) * W + x] = 1; }
    const seen = new Uint8Array(fat), stack = new Int32Array(W * H), cells = [];
    for (let s = 0; s < W * H; s++) {
      if (seen[s]) continue; let n = 0, area = 0, x0 = W, x1 = 0, y0 = H, y1 = 0, ink = 0; stack[n++] = s; seen[s] = 1;
      while (n) { const p = stack[--n], x = p % W, y = (p / W) | 0; area++; ink += D[p]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        if (x && !seen[p - 1]) { seen[p - 1] = 1; stack[n++] = p - 1; } if (x < W - 1 && !seen[p + 1]) { seen[p + 1] = 1; stack[n++] = p + 1; } if (y && !seen[p - W]) { seen[p - W] = 1; stack[n++] = p - W; } if (y < H - 1 && !seen[p + W]) { seen[p + W] = 1; stack[n++] = p + W; } }
      const w = x1 - x0 + 1, h = y1 - y0 + 1; if (w > 18 && h > 18 && area > w * h * .7 && !(x0 === 0 || y0 === 0 || x1 === W - 1 || y1 === H - 1)) cells.push({ x: x0, y: y0, w, h, ink });
    }
    return { cells: cells.length >= 4 ? cells : [], dark: D, wall: fat };
  }
  /** 칸 안의 글을 줄로 나눈다 → [위, 높이] 목록 */
  function bands(dark, wall, W, z) {
    const o = []; let st = -1; for (let y = z.y; y <= z.y + z.h; y++) { let n = 0; if (y < z.y + z.h) for (let x = z.x; x < z.x + z.w; x++) { const p = y * W + x; if (dark[p] && !wall[p]) n++; } if (n > 1) { if (st < 0) st = y; } else if (st >= 0) { o.push([st, y - st]); st = -1; } }
    const big = Math.max(0, ...o.map(b => b[1])), r = []; for (const b of o) { const l = r[r.length - 1]; if (l && (b[1] < big * .5 || l[1] < big * .5) && b[0] - l[0] - l[1] < big * .25) l[1] = b[0] + b[1] - l[0]; else r.push([...b]); }
    const k = r.filter(b => b[1] > big * .4); return (k.length ? k : [[z.y, z.h]]).map(([y, h]) => { const a = Math.max(z.y, y - 4); return [a, Math.min(z.y + z.h, y + h + 4) - a]; });
  }
  /** 글이 채워진 칸(cell.text) → 표 목록 */
  function tables(cells) {
    const out = []; let group = [], bottom = -1;
    const flush = () => { if (!group.length) return; const uniq = k => group.map(c => c[k]).sort((a, b) => a - b).reduce((o, v) => (o.length && v - o.at(-1) < 9 ? o : [...o, v]), []), X = uniq('x'), Y = uniq('y'), ix = (A, v) => A.reduce((b, a, i) => Math.abs(a - v) < Math.abs(A[b] - v) ? i : b, 0); const rows = Y.map(() => X.map(() => '')); for (const c of group) { const r = ix(Y, c.y), k = ix(X, c.x); rows[r][k] = [rows[r][k], c.text].filter(Boolean).join('\n'); } out.push(rows); group = []; };
    for (const c of [...cells].sort((a, b) => a.y - b.y)) { if (group.length && c.y - bottom > 30) flush(); group.push(c); bottom = Math.max(group.length === 1 ? 0 : bottom, c.y + c.h); }
    flush(); return out;
  }
  return { find, bands, tables };
})();
if (typeof module !== 'undefined') module.exports = Grid;
