/* 한글(HWP 5.x) 본문과 표를 읽는다. CFB(복합 문서)와 inflate 는 밖에서 받는다. */
const Hwp = (() => {
  const EXT = new Set([1, 2, 3, 11, 12, 14, 15, 16, 17, 18, 21, 22, 23]), INL = new Set([4, 5, 6, 7, 8, 9, 19, 20]);
  function paraText(b) {
    let s = ''; const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    for (let i = 0; i + 1 < b.length; i += 2) {
      const c = dv.getUint16(i, true);
      if (c >= 32) s += String.fromCharCode(c); else if (EXT.has(c)) i += 14; else if (INL.has(c)) { if (c === 9) s += ' '; i += 14; }
      else if (c === 10) s += '\n'; else if (c === 24) s += '-'; else if (c === 30 || c === 31) s += ' ';
    }
    return s;
  }
  function section(u8, tables, lines) {
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), st = []; // 열려 있는 표와 버릴 영역
    for (let p = 0; p + 4 <= u8.length;) {
      const h = dv.getUint32(p, true); p += 4; const tag = h & 0x3ff, lv = (h >>> 10) & 0x3ff; let n = h >>> 20;
      if (n === 0xfff) { if (p + 4 > u8.length) break; n = dv.getUint32(p, true); p += 4; }
      if (p + n > u8.length) break; const d = u8.subarray(p, p + n); p += n;
      while (st.length && lv <= st.at(-1).lv) st.pop();
      const top = st.at(-1);
      if (tag === 71 && n >= 4) {
        const id = String.fromCharCode(d[3], d[2], d[1], d[0]);
        if (id === 'tbl ') { const t = { lv, rows: [], cell: null }; st.push(t); tables.push(t.rows); }
        else if (/^(head|foot|secd|cold|pgnp)$/.test(id)) st.push({ lv, skip: true });
      } else if (tag === 72 && top?.rows && lv === top.lv + 1 && n >= 16) {
        const v = new DataView(d.buffer, d.byteOffset, n), c = v.getUint16(8, true), r = v.getUint16(10, true);
        if (r < 20000 && c < 500) { while (top.rows.length <= r) top.rows.push([]); top.rows[r][c] = ''; top.cell = [r, c]; }
      } else if (tag === 67 && !top?.skip) {
        const t = paraText(d).trim(); if (!t) continue;
        if (top?.cell) { const [r, c] = top.cell; top.rows[r][c] += (top.rows[r][c] ? '\n' : '') + t; } else lines.push(...t.split('\n').map(text => ({ text, page: 1 })));
      }
    }
  }
  function read(u8, CFB, inflate) {
    if (!(u8[0] === 0xd0 && u8[1] === 0xcf)) throw Error('오래된 한글(97 이전) 문서이거나 손상된 파일입니다. 한글에서 다시 저장해 올려 주세요.');
    const z = CFB.read(u8, { type: 'array' }), get = re => { const i = z.FullPaths.findIndex(x => re.test(x)); return i < 0 ? null : new Uint8Array(z.FileIndex[i].content); };
    const fh = get(/FileHeader$/); if (!fh || String.fromCharCode(...fh.slice(0, 17)) !== 'HWP Document File') throw Error('한글 문서가 아닙니다.');
    const fl = fh[36]; if (fl & 2) throw Error('암호가 걸린 한글 문서입니다. 암호를 풀고 다시 저장해 올려 주세요.');
    if (fl & 4) throw Error('배포용 한글 문서는 읽을 수 없습니다. 편집할 수 있는 문서로 다시 저장해 올려 주세요.');
    const tables = [], lines = [];
    z.FullPaths.map((x, i) => [/BodyText\/Section(\d+)$/.exec(x)?.[1], i]).filter(x => x[0] !== undefined).sort((a, b) => a[0] - b[0]).forEach(([, i]) => { const c = new Uint8Array(z.FileIndex[i].content); section(fl & 1 ? inflate(c) : c, tables, lines); });
    return { tables: tables.map(t => t.map(r => Array.from(r, c => c ?? ''))).filter(t => t.length), lines };
  }
  return { read };
})();
if (typeof module !== 'undefined') module.exports = Hwp;
