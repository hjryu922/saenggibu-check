/* 점검 결과를 나이스 내려받기 양식 그대로 그려 준다: 본문 색칠, 오른쪽 '점검 사유 → 수정안' */
const Report = (() => {
  const esc = s => String(s ?? '').normalize('NFC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').slice(0, 32000).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = n => (n >= 26 ? col(Math.floor(n / 26) - 1) : '') + String.fromCharCode(65 + n % 26), at = (r, c) => col(c) + (r + 1);
  const NAME = { '출결': '출결상황', '수상': '수상경력', '자율·자치': '창의적체험활동상황', '동아리': '창의적체험활동상황', '진로': '창의적체험활동상황', '봉사': '봉사활동상황', '독서': '과년도 독서활동 상황', '세특': '세부능력 및 특기사항', '행동특성': '행동특성 및 종합의견' };
  /* 서식 번호 */
  const FONT = ['<sz val="10"/><name val="굴림"/>', '<b/><sz val="20"/><name val="굴림"/>', '<sz val="10"/><name val="굴림체"/>', '<sz val="9"/><name val="맑은 고딕"/>', '<b/><sz val="10"/><name val="맑은 고딕"/>', '<sz val="10"/><name val="맑은 고딕"/>'];
  const FILL = ['', '', 'FFFFFF00', 'FFFFD59B', 'FFD9E1F2'];
  const XF = [], xf = (font, fill, border, h, v = 'center') => { const k = [font, fill, border, h, v].join(); let i = XF.indexOf(k); if (i < 0) i = XF.push(k) - 1; return i + 1; };
  const ST = { plain: xf(0, 0, 0, 'center'), left: xf(0, 0, 0, 'left'), right: xf(0, 0, 0, 'right'), title: xf(1, 0, 0, 'center'), cell: xf(0, 0, 1, 'center'), body: [0, 2, 3].map(f => xf(2, f, 1, 'left')), note: [0, 2, 3].map(f => xf(3, f, 1, 'left')), head: xf(4, 4, 1, 'center'), item: [0, 2, 3].map(f => xf(5, f, 1, 'left')), kind: [0, 2, 3].map(f => xf(5, f, 1, 'center')) };
  const styles = () => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="${FONT.length}">${FONT.map(f => `<font>${f}<charset val="129"/></font>`).join('')}</fonts><fills count="${FILL.length}">${FILL.map((c, i) => c ? `<fill><patternFill patternType="solid"><fgColor rgb="${c}"/><bgColor indexed="64"/></patternFill></fill>` : `<fill><patternFill patternType="${i ? 'gray125' : 'none'}"/></fill>`).join('')}</fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(x => `<${x} style="thin"><color auto="1"/></${x}>`).join('')}<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${XF.length + 1}"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>${XF.map(k => { const [f, l, b, h, v] = k.split(','); return `<xf numFmtId="0" fontId="${f}" fillId="${l}" borderId="${b}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="${v}" wrapText="1"/></xf>`; }).join('')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
  const run = (t, p) => t ? `<r><rPr>${p}</rPr><t xml:space="preserve">${esc(t)}</t></r>` : '';
  /** marks: [시작, 끝, 'err' 빨강|'chk' 주황|'gap' 주황 밑줄]. 겹치면 빨강이 먼저 */
  function rich(t, marks, font = '굴림체') {
    const cut = [...new Set([0, t.length, ...marks.flatMap(m => [m[0], m[1]])])].filter(x => x >= 0 && x <= t.length).sort((a, b) => a - b);
    return cut.slice(1).map((e, i) => { const s = cut[i], on = k => marks.some(m => m[2] === k && m[0] <= s && m[1] >= e); return run(t.slice(s, e), `<rFont val="${font}"/><charset val="129"/>${on('err') ? '<b/><color rgb="FFE00000"/>' : on('chk') || on('gap') ? '<b/><color rgb="FFE36C09"/>' : ''}<sz val="10"/>${on('gap') ? '<u/>' : ''}`); }).join('');
  }
  function cell(ref, s, v, marks, font) {
    if (v === undefined || v === null || v === '') return `<c r="${ref}" s="${s}"/>`;
    if (!marks?.length && /^(0|[1-9]\d{0,8})$/.test(String(v).trim())) return `<c r="${ref}" s="${s}"><v>${String(v).trim()}</v></c>`;
    return `<c r="${ref}" s="${s}" t="inlineStr"><is>${marks?.length ? rich(String(v), marks, font) : `<t xml:space="preserve">${esc(v)}</t>`}</is></c>`;
  }
  const width = s => [...s].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 2 : 1), 0), lines = (s, w) => String(s).split('\n').reduce((n, p) => n + Math.max(1, Math.ceil(width(p) / w)), 0);
  const page = (cols, rows, merges, extra, tail, brk = []) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>${extra || ''}<cols>${cols.map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${rows.join('')}</sheetData>${tail || ''}${merges.length ? `<mergeCells count="${merges.length}">${merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''}<pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>${brk.length ? `<rowBreaks count="${brk.length}" manualBreakCount="${brk.length}">${brk.map(b => `<brk id="${b}" max="16383" man="1"/>`).join('')}</rowBreaks>` : ''}</worksheet>`;
  /** t: {rows, geo:{merges, widths, heights}}, heads: 머리글 줄, items: [{parts, kind, marks:[[s,e,k]], note}]
      only: 일부만 골라 받을 때. 고르지 않은 줄은 글을 비우고 숨겨, 줄 번호는 원본과 같게 둔다 */
  function drawSheet(t, heads, items, hide, only) {
    const R = t.rows, M = t.geo.merges, W = Math.max(...R.map(r => { let n = r.length; while (n && !String(r[n - 1] ?? '').trim()) n--; return n; }), ...M.map(m => m.e.c + 1)), nc = W + 1;
    const owner = new Map(); for (const m of M) for (let r = m.s.r; r <= m.e.r; r++) for (let c = m.s.c; c <= m.e.c; c++) owner.set(r + ',' + c, m);
    const hs = new Set(heads), first = Math.min(...heads), inT = new Set(); let on = false, last = -1;
    R.forEach((r, i) => { const f = r.map(x => String(x ?? '').trim()), any = f.some(Boolean); if (hs.has(i)) on = true; else if (on && ((f.includes('/') && f.filter(Boolean).length <= 5) || (!any && !M.some(m => m.s.r <= i && m.e.r >= i)))) on = false; if (on) { inT.add(i); last = i; } });
    const hr = R[first].map((x, i) => String(x ?? '').trim() ? i : -1).filter(i => i >= 0), c0 = hr[0], c1 = Math.max(...hr.map(c => owner.get(first + ',' + c)?.e.c ?? c));
    const ti = R.findIndex((r, i) => i < first && r.some(x => /학교생활기록부/.test(x))), mark = new Map(), note = new Map();
    for (const x of items) {
      x.parts.forEach(p => { const k = p.r + ',' + p.c, o = mark.get(k) || { lv: 0, marks: [] }; if (x.kind && (!o.lv || x.kind < o.lv)) o.lv = x.kind; for (const [s, e, kd] of x.marks) { const a = Math.max(s, p.at), b = Math.min(e, p.at + p.len); if (b > a) o.marks.push([p.cs + a - p.at, p.cs + b - p.at, kd]); } mark.set(k, o); });
      const p0 = x.parts[0]; const n = note.get(p0.r) || { lv: 0, text: [] }; if (x.kind && (!n.lv || x.kind < n.lv)) n.lv = x.kind; if (x.note) n.text.push(x.note); note.set(p0.r, n);
    }
    const top = first + (hs.has(first + 1) ? 1 : 0), seen = new Set(), span = (r, c) => { const m = owner.get(r + ',' + c); return m ? [m.s.r, m.e.r] : [r, r]; };
    for (const x of items) for (const p of x.parts) { const [a, b] = span(p.r, p.c); for (let i = a; i <= b; i++) seen.add(i); }
    const off = i => only && i > top && !seen.has(i), gone = (i, m) => { if (!off(i)) return false; if (m) for (let k = m.s.r; k <= m.e.r; k++) if (!off(k)) return false; return true; };
    const fillOf = lv => lv === 1 ? 1 : lv === 2 ? 2 : 0, bodyCols = new Set(items.flatMap(x => x.parts.map(p => p.c))), merges = M.map(m => at(m.s.r, m.s.c) + ':' + at(m.e.r, m.e.c)), rows = [];
    for (let i = 0; i <= Math.max(last, R.length - 1); i++) {
      const cs = [], n = note.get(i), r = R[i] || [];
      for (let c = 0; c < W; c++) {
        const m = owner.get(i + ',' + c), v = (m && (m.s.r !== i || m.s.c !== c)) || gone(i, m) ? '' : r[c], k = mark.get(m ? m.s.r + ',' + m.s.c : i + ',' + c);
        let s = 0; if (inT.has(i) && c >= c0 && c <= c1) s = hs.has(i) ? ST.cell : k ? ST.body[fillOf(k.lv)] : bodyCols.has(m ? m.s.c : c) ? ST.body[0] : ST.cell; else if (String(v ?? '').trim()) s = i === ti ? ST.title : /사용자명|^\s*\d{2,4}\s*\./.test(v) ? ST.right : /학년.*반/.test(v) ? ST.left : ST.plain;
        if (s || (v ?? '') !== '') cs.push(cell(at(i, c), s, hide(String(v ?? '').replace(/\r\n?/g, '\n')), k && !(m && (m.s.r !== i || m.s.c !== c)) ? k.marks : null));
      }
      const L = v => cs.push(cell(at(i, nc), v[1], v[0]));
      if (off(i)) L(['', ST.note[0]]);
      else if (hs.has(i) && !hs.has(i - 1)) { L(['점검 사유 → 수정안', ST.head]); }
      else if (!hs.has(i) && inT.has(i)) { const s = hs.has(i) ? ST.head : ST.note[fillOf(n?.lv)]; L([n ? n.text.join('\n') : '', s]); }
      const h0 = t.geo.heights[i], need = n ? Math.min(409, lines(n.text.join('\n'), 76) * 12.5 + 6) : 0, h = Math.max(h0 || 0, need);
      if (cs.length || h || off(i)) rows.push(`<row r="${i + 1}"${off(i) ? ' hidden="1"' : ''}${h ? ` ht="${h.toFixed(2)}" customHeight="1"` : ''}>${cs.join('')}</row>`);
    }
    const cols = Array.from({ length: W }, (_, i) => t.geo.widths[i] || 9); cols.push(2, 72);
    // 쪽 번호 줄 다음에서 쪽을 나눈다(나이스와 같게)
    const foot = only ? [] : R.flatMap((r, i) => r.includes('/') && i < last ? [Math.max(i, ...M.filter(m => m.s.r === i).map(m => m.e.r)) + 1] : []);
    return page(cols, rows, merges, '', '', foot);
  }
  /** 목록 시트. t: {name, head, widths, center: [칸], tint: [처음, 끝], rows: [{v: [...], kind: 0~3, marks: {칸: [[시작, 끝, 종류]]}}]} */
  function drawList(t) {
    const W = t.widths, last = col(t.head.length - 1), [a, b] = t.tint || [0, -1], mid = new Set(t.center || []);
    const rows = [`<row r="1" ht="24" customHeight="1">${t.head.map((x, i) => cell(at(0, i), ST.head, x)).join('')}</row>`, ...t.rows.map((x, i) => { const h = Math.min(409, Math.max(30, ...x.v.map((s, c) => lines(s ?? '', W[c] - 1) * 14 + 4))), f = x.kind === 1 || x.kind === 2 ? x.kind : 0; return `<row r="${i + 2}" ht="${h}" customHeight="1">${x.v.map((s, c) => cell(at(i + 1, c), (mid.has(c) ? ST.kind : ST.item)[c >= a && c <= b ? f : 0], s, x.marks?.[c], '맑은 고딕')).join('')}</row>`; })];
    return page(W, rows, [], '<sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>', `<autoFilter ref="A1:${last}${Math.max(2, t.rows.length + 1)}"/>`);
  }
  /** sheets: [{table, heads, items, area}], lists: drawList 가 받는 목록들 */
  function build(sheets, lists, hide, lib) {
    const names = [], out = [], uniq = n => { n = n.replace(/[\\/?*[\]:]/g, ' ').slice(0, 26).trim() || '자료'; let x = n, i = 2; while (names.some(y => y.toLowerCase() === x.toLowerCase()) || lists.some(l => l.name === x)) x = `${n} (${i++})`; names.push(x); };
    for (const s of sheets) { uniq(NAME[s.area] || s.table.name || '자료'); out.push(drawSheet(s.table, s.heads, s.items, hide, s.only)); }
    const k = out.length; for (const l of lists) { names.push(l.name); out.push(drawList(l)); }
    const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', P = 'http://schemas.openxmlformats.org/', u = lib.strToU8, n = out.length, z = {
      '[Content_Types].xml': `${X}<Types xmlns="${P}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${out.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`,
      '_rels/.rels': `${X}<Relationships xmlns="${P}package/2006/relationships"><Relationship Id="rId1" Type="${P}officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${X}<workbook xmlns="${P}spreadsheetml/2006/main" xmlns:r="${P}officeDocument/2006/relationships"><sheets>${names.map((x, i) => `<sheet name="${esc(x)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${lists.length ? `<definedNames>${lists.map((l, i) => `<definedName name="_xlnm._FilterDatabase" localSheetId="${k + i}" hidden="1">'${l.name}'!$A$1:$${col(l.head.length - 1)}$${Math.max(2, l.rows.length + 1)}</definedName>`).join('')}</definedNames>` : ''}</workbook>`,
      'xl/_rels/workbook.xml.rels': `${X}<Relationships xmlns="${P}package/2006/relationships">${out.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${P}officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${n + 1}" Type="${P}officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': styles() }; out.forEach((s, i) => z[`xl/worksheets/sheet${i + 1}.xml`] = s);
    return lib.zipSync(Object.fromEntries(Object.entries(z).map(([k, v]) => [k, u(v)])), { level: 6 });
  }
  return { build, at, lines, NAME };
})();
if (typeof module !== 'undefined') module.exports = Report;
