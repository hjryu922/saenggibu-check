/* 선만으로 칸을 나눌 수 없는 PDF를 글자의 자리로 읽고, 비스듬한 사진을 반듯하게 편다 */
const Layout = (() => {
  const HEAD = ['번호', '성명', '이름', '학년도', '학년', '학기', '반', '과목', '영역', '이수시간', '시간', '수업일수', '학급', '성별', '주민등록번호'], TEXT = /특기사항|종합의견|독서활동상황|활동내용|세부능력|수상명|^주소$/;
  const sq = s => s.replace(/\s/g, '');
  const byLine = l => { const o = []; for (const i of [...l].sort((a, b) => a.y - b.y || a.x - b.x)) { const k = o.at(-1); k && Math.abs(k[0].y - i.y) <= i.h * .5 ? k.push(i) : o.push([i]); } o.forEach(k => k.sort((a, b) => a.x - b.x)); return o; };
  const xs = i => [i.x, i.x + i.w];
  /** 머리글 줄 → [{name, a, b}] 칸 이름과 가로 자리 */
  function headOf(line) {
    const ch = line.flatMap(i => { const t = [...i.s], w = i.w / t.length; return t.map((c, k) => ({ c, a: i.x + k * w, b: i.x + (k + 1) * w })); }).filter(x => /\S/.test(x.c)), s = ch.map(x => x.c).join('');
    if (!/번호/.test(s) || !/성명|이름/.test(s) || s.length > 70) return null; const out = []; let i = 0, rest = -1;
    const put = (p, q, name) => out.push({ name, a: ch[p].a, b: ch[q - 1].b });
    while (i < s.length) { const w = HEAD.find(x => s.startsWith(x, i)); if (w && rest < 0 && !(w === '반' && s.startsWith('반영', i))) { put(i, i + w.length, w); i += w.length; } else { if (rest < 0) rest = i; i++; if (HEAD.some(x => x.length > 1 && s.startsWith(x, i)) && !TEXT.test(s.slice(rest)) ) { put(rest, i, s.slice(rest, i)); rest = -1; } } }
    if (rest >= 0) put(rest, s.length, s.slice(rest)); return out.length >= 3 && out.some(x => TEXT.test(x.name)) ? out : null;
  }
  /** 한 쪽의 글자(y는 아래로 커짐)를 표로. rules: 가로선 [{y, a: 왼쪽 끝}], prev: 앞쪽의 칸. 못 나누면 null */
  function page(items, rules, prev, join) {
    const L = byLine(items), at = L.findIndex(l => headOf(l)), head = at >= 0 ? headOf(L[at]) : prev; if (!head) return null;
    const isFoot = l => /^\d+\/\d+/.test(sq(l.map(i => i.s).join(''))) || /사용자명/.test(l.map(i => i.s).join('')), pre = L.slice(0, Math.max(0, at)), rest = L.slice(at + 1), foot = rest.filter(isFoot), body = rest.filter(l => !isFoot(l)); if (!body.length) return null;
    // 본문 글자가 있는 가로 구간을 칸으로 삼아 머리글에 잇는다
    const iv = []; for (const [a, b] of body.flat().map(xs).sort((p, q) => p[0] - q[0])) { const k = iv.at(-1); k && a - k[1] < 3 ? k[1] = Math.max(k[1], b) : iv.push([a, b]); }
    const own = ([a, b]) => { let best = 0, d = 1e9; head.forEach((h, i) => { const ov = Math.min(b, h.b) - Math.max(a, h.a), g = ov > 0 ? -ov : Math.abs((a + b) / 2 - (h.a + h.b) / 2); if (g < d) { d = g; best = i; } }); return best; };
    const zone = iv.map(v => [v, own(v)]), col = i => zone.find(([v]) => i.x >= v[0] - 1 && i.x <= v[1] + 1)[1], C = head.map(() => []); for (const i of body.flat()) C[col(i)].push(i);
    const no = head.findIndex(h => h.name === '번호'), tx = head.reduce((b, h, i) => C[i].reduce((n, x) => n + x.s.length, 0) > C[b].reduce((n, x) => n + x.s.length, 0) ? i : b, 0); if (tx === no) return null;
    const mid = i => i.y - i.h * .35, nums = byLine(C[no]); if (!nums.length || !nums.every(l => /^\d{1,3}$/.test(sq(l.map(i => i.s).join(''))))) return null;
    const headY = at >= 0 ? L[at][0].y : -1e9, footY = foot.length ? foot[0][0].y : 1e9, RR = rules.filter(o => o.y > headY - 2 && o.y < footY + 2).sort((a, b) => a.y - b.y), R = RR.map(o => o.y); let cuts = null;
    if (R.length > nums.length) { const rows = R.slice(1).map((y, i) => [R[i], y]).filter(([a, b]) => b - a > 6), inside = i => rows.findIndex(([a, b]) => mid(i) > a && mid(i) <= b); if (body.flat().every(i => inside(i) >= 0)) cuts = inside; }
    if (!cuts) { // 가로선도 없다: 번호가 글의 가운데(또는 첫 줄)에 오도록 줄을 나눈다
      if (head.some((h, i) => i !== no && i !== tx && C[i].length && byLine(C[i]).length !== nums.length)) return null;
      const T = byLine(C[tx]).map(l => l[0].y), Y = nums.map(l => l[0].y), n = Y.length, m = T.length, step = Math.min(...T.slice(1).map((y, i) => y - T[i]), 1e9);
      const top = Y.filter(y => T.some(t => Math.abs(t - y) < 2)).length === n && Y.every((y, i) => { const nx = Y[i + 1] ?? 1e9, k = T.filter(t => t > y + 2 && t < nx - 2).length; return i === n - 1 || k || Y[i + 1] - y < step * 1.8; }) && T[0] >= Y[0] - 2;
      const cost = (i, a, b) => a >= b ? 1e4 : Math.abs((top ? T[a] : (T[a] + T[b - 1]) / 2) - Y[i]) - (b < m ? Math.min(20, T[b] - T[b - 1] - step) : 0);
      const F = [[0, ...Array(m).fill(1e9)]], B = []; for (let i = 0; i < n; i++) { const f = Array(m + 1).fill(1e9), g = []; for (let b = 1; b <= m; b++) for (let a = 0; a < b; a++) { const c = F[i][a] + cost(i, a, b); if (c < f[b]) { f[b] = c; g[b] = a; } } F.push(f); B.push(g); }
      if (F[n][m] > 1e8) return null; const E = Array(n); for (let i = n - 1, b = m; i >= 0; i--) { E[i] = [B[i][b], b]; if (Math.abs((top ? T[E[i][0]] : (T[E[i][0]] + T[b - 1]) / 2) - Y[i]) > step * .8) return null; b = B[i][b]; }
      cuts = i => C[tx].includes(i) ? E.findIndex(([a, b]) => { const k = T.findIndex(t => Math.abs(t - i.y) <= i.h * .5); return k >= a && k < b; }) : Y.reduce((b, y, k) => Math.abs(y - i.y) < Math.abs(Y[b] - i.y) ? k : b, 0);
    }
    const map = new Map(); C.forEach((l, c) => { for (const i of l) { const r = cuts(i); if (!map.has(r)) map.set(r, head.map(() => [])); map.get(r)[c].push(i); } });
    if (cuts.length === 1 && RR.length > nums.length) { // 번호·성명 칸이 여러 줄에 걸친 양식: 번호 칸까지 이어진 선으로 학생을 나누고, 가운데 적힌 번호를 첫 줄로 옮긴다
      const full = RR.filter(o => o.a < head[no].b).map(o => o.y), blk = new Map(); for (const [r, cs] of map) { const y = Math.min(...cs.flat().map(mid)), k = full.filter(v => v < y).length; blk.has(k) ? blk.get(k).push(r) : blk.set(k, [r]); }
      for (const rs of blk.values()) if (rs.length > 1) { rs.sort((a, b) => a - b); if (rs.filter(r => map.get(r)[no].length).length > 1) return null; head.forEach((h, c) => { if (['번호', '성명', '이름', '학년', '반'].includes(h.name)) { const got = rs.flatMap(r => map.get(r)[c].splice(0)); map.get(rs[0])[c].push(...(h.name === '번호' || h.name === '성명' || h.name === '이름' ? got : byLine(got)[0] || [])); } }); }
    }
    const rows = [...map].sort((a, b) => a[0] - b[0]).map(([, cs]) => cs.map((l, c) => l.length ? join(byLine(l), c === tx) : ''));
    return { head, pre, foot, rows: at >= 0 ? [head.map(h => h.name), ...rows] : rows };
  }

  /* ---------- 사진 펴기 ---------- */
  /** 네 점 → 네 점으로 보내는 투영 변환(반듯한 자리 → 사진의 자리) */
  function homo(P, Q) {
    const A = []; P.forEach(([x, y], i) => { const [u, v] = Q[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]); });
    for (let i = 0; i < 8; i++) { let p = i; for (let r = i; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; if (Math.abs(A[i][i]) < 1e-12) return null; for (let r = 0; r < 8; r++) if (r !== i) { const k = A[r][i] / A[i][i]; for (let c = i; c < 9; c++) A[r][c] -= k * A[i][c]; } }
    return A.map((r, i) => r[8] / r[i]);
  }
  /** 사진에서 가장 큰 표의 네 귀퉁이. 없으면 null */
  function corners(D, W, H) {
    const seen = new Uint8Array(W * H), st = new Int32Array(W * H); let best = null;
    for (let s = 0; s < W * H; s++) { if (!D[s] || seen[s]) continue; let n = 0, k = 0, x0 = W, x1 = 0, y0 = H, y1 = 0; const e = [[1e9, 0, 0], [-1e9, 0, 0], [-1e9, 0, 0], [1e9, 0, 0]]; st[n++] = s; seen[s] = 1;
      while (n) { const p = st[--n], x = p % W, y = (p / W) | 0; k++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; const a = x + y, b = x - y; if (a < e[0][0]) e[0] = [a, x, y]; if (b > e[1][0]) e[1] = [b, x, y]; if (a > e[2][0]) e[2] = [a, x, y]; if (b < e[3][0]) e[3] = [b, x, y];
        for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const u = x + dx, v = y + dy, q = v * W + u; if (u >= 0 && v >= 0 && u < W && v < H && D[q] && !seen[q]) { seen[q] = 1; st[n++] = q; } } }
      if ((x1 - x0) * (y1 - y0) > W * H * .06 && x1 - x0 > W * .3 && (!best || k > best.k)) best = { k, q: e.map(z => [z[1], z[2]]) }; }
    return best && best.q;
  }
  /** gray 사진을 네 귀퉁이가 반듯한 네모가 되게 편다. 표 위아래의 제목도 함께 남긴다 */
  function warp(gray, W, H, q, width) {
    const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), w0 = Math.max(d(q[0], q[1]), d(q[3], q[2])), h0 = Math.max(d(q[0], q[3]), d(q[1], q[2])), k = width / w0, w = Math.round(width), h = Math.round(h0 * k), mx = Math.round(w * .02) + 8;
    const M0 = homo([[0, 0], [w, 0], [w, h], [0, h]], q); if (!M0) return null; const up = Math.min(Math.round(w * .16), Math.round(q[0][1] * k), Math.round(q[1][1] * k)) + 8, dn = Math.min(Math.round(w * .06), Math.round((H - Math.max(q[2][1], q[3][1])) * k)) + 8, OW = w + mx * 2, OH = h + up + dn, o = new Uint8ClampedArray(OW * OH).fill(255), [a, b, c, e, f, g, i, j] = M0;
    for (let y = 0; y < OH; y++) for (let x = 0; x < OW; x++) { const X = x - mx, Y = y - up, z = i * X + j * Y + 1, u = (a * X + b * Y + c) / z, v = (e * X + f * Y + g) / z, ui = u | 0, vi = v | 0; if (u < 0 || v < 0 || ui >= W - 1 || vi >= H - 1) continue; const s = u - ui, t = v - vi, p = vi * W + ui; o[y * OW + x] = (gray[p] * (1 - s) + gray[p + 1] * s) * (1 - t) + (gray[p + W] * (1 - s) + gray[p + W + 1] * s) * t; }
    return { gray: o, W: OW, H: OH };
  }
  /** 그늘을 없앤다: 둘레의 종이 밝기로 나눈다 */
  function flat(gray, W, H, R = 40) {
    const w1 = W + 1, S = new Float64Array(w1 * (H + 1)); for (let y = 0; y < H; y++) for (let x = 0, r = 0; x < W; x++) { r += gray[y * W + x]; S[(y + 1) * w1 + x + 1] = S[y * w1 + x + 1] + r; }
    const N = new Float64Array(w1 * (H + 1)), T = new Float64Array(w1 * (H + 1)), box = (A, x0, y0, x1, y1) => A[y1 * w1 + x1] - A[y0 * w1 + x1] - A[y1 * w1 + x0] + A[y0 * w1 + x0];
    for (let y = 0; y < H; y++) for (let x = 0, n = 0, t = 0; x < W; x++) { const a = Math.max(0, x - R), b = Math.min(W, x + R + 1), c = Math.max(0, y - R), d = Math.min(H, y + R + 1), m = box(S, a, c, b, d) / ((b - a) * (d - c)), v = gray[y * W + x]; if (v >= m * .96) { n++; t += v; } N[(y + 1) * w1 + x + 1] = N[y * w1 + x + 1] + n; T[(y + 1) * w1 + x + 1] = T[y * w1 + x + 1] + t; }
    const o = new Uint8ClampedArray(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = Math.max(0, x - R), b = Math.min(W, x + R + 1), c = Math.max(0, y - R), d = Math.min(H, y + R + 1), n = box(N, a, c, b, d), g = n ? box(T, a, c, b, d) / n : 255, v = gray[y * W + x] / g; o[y * W + x] = Math.max(0, Math.min(255, (v - .35) / .58 * 255)); }
    return o;
  }
  return { page, headOf, corners, warp, flat, homo };
})();
if (typeof module !== 'undefined') module.exports = Layout;
