{
const PAGE = document.documentElement.outerHTML; // 자료를 올리기 전의 앱 원본(나눠 줄 파일용)
const $ = id => document.getElementById(id), E = Engine, KEY = 'saenggibu-check-settings';
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = o => JSON.parse(JSON.stringify(o));
const SEV = { error: '수정 필요', warn: '확인 필요', info: '형식·표기', school: '학교 기준', book: '독서·ISBN' }, ORDER = Object.keys(SEV);
let cfg, keys = { kakao: '', google: '', auto: true }, preset = null, guideOpen = true, files = [], lib = [], libRaw = [], ckFilter = null, ckDone = new Set(), cache = new Map(), shown = 40, on = new Set(ORDER), seq = 0, runId = 0;
let tt; const toast = (m, ms = 4500) => { $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('toast').textContent = '', ms); };

/* 설정 저장: 학생 자료는 절대 넣지 않는다 */
const pack = () => ({ v: 1, level: cfg.level, limits: cfg.limits, format: cfg.format, school: cfg.school, off: cfg.rules.filter(r => r.on === false).map(r => r.id), sev: Object.fromEntries(cfg.rules.map(r => [r.id, r.sev])) });
function unpack(o) { o = JSON.parse(JSON.stringify(o).normalize('NFC'));
  const strs = a => Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 2000) : [];
  cfg = clone(DEFAULTS);
  const set = lv => { cfg.level = lv; cfg.limits = { ...cfg.limitsByLevel[lv].values }; for (const x of cfg.rules) { const b = x.by?.[lv]; if (b === 'off') x.on = false; else if (b) x.sev = b; } };
  set(cfg.limitsByLevel[o.level] ? o.level : cfg.level);
  for (const k in cfg.limits) if (o.limits && Number.isFinite(+o.limits[k]) && o.limits[k] !== null && +o.limits[k] >= 0) cfg.limits[k] = +o.limits[k];
  for (const k in cfg.format) if (typeof o.format?.[k] === 'boolean') cfg.format[k] = o.format[k];
  for (const k of ['identity', 'ban', 'allow']) if (o.school?.[k]) cfg.school[k] = strs(o.school[k]);
  if (Array.isArray(o.school?.replace)) cfg.school.replace = o.school.replace.filter(x => Array.isArray(x) && x.every(y => typeof y === 'string'));
  cfg.school.checklist = Checklist.valid(o.school?.checklist);
  for (const r of cfg.rules) { if (o.off) r.on = !strs(o.off).includes(r.id); if (['error', 'warn', 'info'].includes(o.sev?.[r.id])) r.sev = o.sev[r.id]; }
}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify({ ...pack(), keys, preset: preset?.id, guideOpen })); } catch { toast('이 브라우저에서는 기준을 저장할 수 없습니다. 기준 파일로 내보내 주세요.'); } };
unpack({});
try { preset = JSON.parse($('preset').textContent); if (preset) { unpack(preset); if (preset.kakao) keys.kakao = preset.kakao; } } catch {}
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o) { if (!preset || o.preset === preset.id) unpack(o); for (const k in keys) if (o.keys?.[k] !== undefined && (o.keys[k] !== '' || !preset || o.preset === preset.id)) keys[k] = o.keys[k]; guideOpen = o.guideOpen !== false; } } catch {}

/* ---------- 파일 읽기 ---------- */
const decode = u8 => { try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch { return new TextDecoder('euc-kr').decode(u8); } };
const localAll = (n, name) => [...n.getElementsByTagName('*')].filter(e => e.localName === name);
async function readRows(u8, ext) {
  const wb = ext === 'csv' ? XLSX.read(decode(u8), { type: 'string', raw: true }) : XLSX.read(u8, { type: 'array', codepage: 949, cellStyles: true });
  return wb.SheetNames.filter(n => wb.Sheets[n]?.['!ref']).map(n => { const s = wb.Sheets[n], e = XLSX.utils.decode_range(s['!ref']).e; // 줄·칸 번호가 엑셀과 같도록 A1부터 읽는다
    const rows = XLSX.utils.sheet_to_json({ ...s, '!ref': 'A1:' + XLSX.utils.encode_cell(e) }, { header: 1, raw: false, defval: '', blankrows: true });
    const s2 = strip(rows); if (!s2) return null;
    return { name: n, rows, geo: { merges: s['!merges'] || [], widths: (s['!cols'] || []).map(c => c && (c.width || c.wch)), heights: (s['!rows'] || []).map(r => r?.hpt) } }; }).filter(Boolean).map(t => { const m = t.rows.cut; if (m) t.geo.merges = t.geo.merges.filter(x => x.s.c < m); return t; });
}
/** 이 앱에서 받은 점검표를 다시 올렸을 때: 오른쪽 점검 칸은 지우고, 목록 시트는 건너뛴다(false) */
function strip(rows) {
  const q = rows.slice(0, 40).flatMap(r => r.map((c, i) => [E.squash(c), i])); if (q.some(x => x[0] === '점검사유') && q.some(x => x[0] === '해당표현')) return false;
  const c = q.find(x => x[0] === '점검사유→수정안')?.[1]; if (c) { for (const r of rows) for (let i = c; i < r.length; i++) r[i] = ''; rows.cut = c; } return true;
}
function readXmlDoc(u8, ext) {
  const z = fflate.unzipSync(u8, { filter: f => /Contents\/section\d+\.xml$|word\/document\.xml$/.test(f.name) && f.originalSize < 2e8 });
  const dec = new TextDecoder(), tables = [], lines = [], hw = ext === 'hwpx';
  const [T, R, C, P] = hw ? ['tbl', 'tr', 'tc', 'p'] : ['tbl', 'tr', 'tc', 'p'];
  const ptext = p => localAll(p, 't').map(t => t.textContent).join('');
  const inTable = (n, top) => { for (let x = n.parentNode; x && x !== top; x = x.parentNode) if (x.localName === T) return true; return false; };
  for (const n of Object.keys(z).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))) {
    const doc = new DOMParser().parseFromString(dec.decode(z[n]), 'application/xml');
    for (const t of localAll(doc, T)) if (!inTable(t)) tables.push(localAll(t, R).map(r => localAll(r, C).map(c => localAll(c, P).map(ptext).join('\n'))));
    for (const p of localAll(doc, P)) if (!inTable(p) && !localAll(p, T).length) lines.push({ text: ptext(p), page: 1 });
  }
  return { tables, lines };
}
class CMaps { async fetch({ name }) { const b = CMAP_DATA[name]; if (!b) throw Error('cmap ' + name); return { cMapData: Uint8Array.from(atob(b), c => c.charCodeAt(0)), compressionType: 1 }; } }
const join = ln => { let s = '', e = null; for (const i of [...ln].sort((a, b) => a.x - b.x)) { if (e !== null && i.x - e > i.h * .2) s += ' '; s += i.s; e = i.x + i.w; } return s; };
/** 표 밖의 한 줄을 넓은 빈 곳에서 나눈다: 쪽 번호 ‘1 / 5’, 학급, 사용자명 */
function loose(l) {
  const o = []; for (const i of [...l].sort((a, b) => a.x - b.x)) { const k = o.at(-1), e = k && Math.max(...k.map(x => x.x + x.w)); k && i.x - e < i.h * 1.5 ? k.push(i) : o.push([i]); }
  const c = o.map(x => join(x).trim()), m = /^(\d+)\s*\/\s*(\d+)(?:\s|$)/.exec(c.join(' ')); return m && c.join('').length < 40 ? [m[1], '/', m[2]] : c;
}
/** 칸 안에서 줄이 바뀐 자리를 표시해 둔다. wrap: [줄 끝이 남은 횟수, 전체]. 글자가 더 들어갈 자리가 남았는데 줄이 바뀌었으면 낱말 단위로 바꾼 문서다 */
function unwrap(ls, wrap) {
  const box = ls.map(l => { const t = join(l), a = Math.min(...l.map(x => x.x)), b = Math.max(...l.map(x => x.x + x.w)); return { w: b - a, b, h: l[0].h, n: [...t.trim()].reduce((n, c) => n + (c >= '\u1100' ? 1 : .5), 0) }; });
  if (ls.length > 1) { const right = Math.max(...box.map(x => x.b)), z = box.pop(); if (z.n > 5) wrap.last.push(z.w / z.n); wrap.full.push(...box.map(x => ({ ...x, gap: right - x.b }))); }
  return ls.map(join).join('\u0001');
}
/** 낱말 단위로 줄을 바꾼 문서인가. 양쪽 맞춤이면 벌어진 정도(마지막 줄의 글자 폭과 견줌)로 본다 */
function byWords({ last, full }) {
  if (full.length < 4) return true; const u = last.sort((a, b) => a - b)[last.length >> 1];
  return full.filter(x => x.gap > x.h * 1.05 || (u && x.w - x.n * u > x.h * 1.05)).length / full.length > .25;
}
async function readPdf(u8, info) {
  const pdf = await pdfjsLib.getDocument({ data: u8, isEvalSupported: false, CMapReaderFactory: CMaps, useWorkerFetch: false, disableFontFace: true, useSystemFonts: false }).promise, lines = [], wrap = { last: [], full: [] };
  for (let p = 1; p <= pdf.numPages; p++) {
    const page = await pdf.getPage(p), it = (await page.getTextContent()).items.filter(i => i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 9 }));
    if (it.reduce((n, i) => n + i.s.length, 0) < 5 || E.garbled(it.map(i => i.s).join(''))) { // 글자가 없거나 글자 정보가 깨진 쪽: 그림으로 바꾸어 인식
      const v = page.getViewport({ scale: 1 }), vp = page.getViewport({ scale: Math.min(4, 2200 / Math.max(v.width, 1)) }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; toast(`스캔한 쪽의 글자를 인식하고 있습니다… ${p} / ${pdf.numPages}쪽`, 6e5); lines.push(...(await ocr(c, info)).map(text => ({ text, page: p }))); c.width = 0; continue;
    }
    { const vp = page.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; let { cells, side, hor } = gridOf(c, info.grid ? 0 : 24); if (side) { if (side[0] > 60 && side[1] < 20) info.openL = true; if (side[1] > 60 && side[0] < 20) info.openR = true; } c.width = 0; const whole = it.slice();
      const read = () => { // 선으로 나눈 칸이 온전한가: 머리글의 번호와 성명이 따로 있고, 칸마다 글이 들어 있어야 한다
        const box = i => { const [x, y] = vp.convertToViewportPoint(i.x + Math.min(i.w, 4) / 2, i.y + i.h * .3); return cells.find(q => x >= q.x - 3 && x <= q.x + q.w + 3 && y >= q.y - 3 && y <= q.y + q.h + 3); }, V = it.map(i => ({ ...i, y: -i.y })), hd = V.filter(i => /^(?:번|번호|번 호)$/.test(i.s.trim())), nm = V.filter(i => /^(?:성|성명|성 {0,3}명|이름)$/.test(i.s.trim()));
        const inside = it.filter(box).length, ok = cells.length && inside > it.length * .6 && !(hd.length && nm.length && hd.some(a => nm.some(b => Math.abs(a.y - b.y) < 2 && box({ ...a, y: -a.y }) && box({ ...a, y: -a.y }) === box({ ...b, y: -b.y })))); if (ok) return null;
        const ys = []; for (const [y, a, b] of hor || []) { const v = vp.convertToPdfPoint(0, y)[1]; if (b - a > vp.width * .4) { const o = ys.find(o => Math.abs(o.y - v) < 2); if (o) o.a = Math.min(o.a, a / 2); else ys.push({ y: v, a: a / 2 }); } }
        return Layout.page(V, ys.map(o => ({ y: -o.y, a: o.a })), info.head, (ls, text) => text ? unwrap(ls, wrap) : ls.map(join).join(' ')); };
      const lay = info.grid ? null : read();
      if (lay) { info.head = lay.head; const say = l => l.map(i => i.s).join(' ').trim(); for (const l of lay.pre) { const s = join(l).trim(); if (/학교생활기록부\s*\S/.test(s) && s.length < 60) { if (info.tables.at(-1)?.title !== E.squash(s)) info.tables.push({ name: 'PDF', title: E.squash(s), rows: [[s]], pages: [p] }); } else { const m = /\d\s*학년\s*\d{1,2}\s*반/.exec(s); if (m && info.tables.at(-1)?.pages) { info.tables.at(-1).rows.push([m[0]]); info.tables.at(-1).pages.push(p); } } }
        if (!info.tables.at(-1)?.pages) info.tables.push({ name: 'PDF', rows: [], pages: [] }); const T = info.tables.at(-1); for (const r of [...lay.rows, ...lay.foot.map(l => loose(l))]) { T.rows.push(r); T.pages.push(p); } cells = []; info.openL = info.openR = false; info.lay = true; }
      if (p % 5 === 0) toast(`PDF의 표를 읽고 있습니다… ${p} / ${pdf.numPages}쪽`, 6e5);
      if (cells.length) { for (let i = it.length - 1; i >= 0; i--) { const [x, y] = vp.convertToViewportPoint(it[i].x + Math.min(it[i].w, 4) / 2, it[i].y + it[i].h * .3), z = cells.find(q => x >= q.x - 3 && x <= q.x + q.w + 3 && y >= q.y - 3 && y <= q.y + q.h + 3); if (z) (z.it = z.it || []).push(...it.splice(i, 1)); }
        const byLine = l => { const o = []; for (const i of l.sort((a, b) => b.y - a.y || a.x - b.x)) { const k = o.at(-1); k && Math.abs(k[0].y - i.y) <= i.h * .5 ? k.push(i) : o.push([i]); } return o; };
        for (const z of cells) z.text = info.grid ? byLine(z.it || []).map(join).join('\n') : unwrap(byLine(z.it || []), wrap);
        const ts = Grid.tables(cells); if (info.grid) info.tables.push(...ts.map(rows => ({ name: '표', rows })));
        else { // 학생 자료: 모든 쪽을 한 표로 이어 엑셀과 똑같이 읽는다. 표 밖의 제목·학급·쪽 번호 줄도 제자리에 넣는다
          const out = byLine(it.slice()).map(l => ({ y: vp.convertToViewportPoint(0, l[0].y)[1], rows: [loose(l)] })), all = [...out, ...ts.map(rows => ({ y: rows.top, rows }))].sort((a, b) => a.y - b.y);
          for (const b of all) for (const r of b.rows) {
            let row = r; if (b.rows.top === undefined) { // 표 밖: 제목이 바뀌면 새 표, 학급과 쪽 번호만 남긴다
              const s = r.join(' ').trim(), T = info.tables.at(-1); if (!s) continue;
              if (/학교생활기록부\s*\S/.test(s) && s.length < 60) { if (T?.title !== E.squash(s)) info.tables.push({ name: 'PDF', title: E.squash(s), rows: [[s]], pages: [p] }); continue; }
              const m = /\d\s*학년\s*\d{1,2}\s*반/.exec(s); if (m && s.length < 60) row = [m[0]]; else if (row[1] !== '/') { if (!/사용자명|^20[\d\s.년월일:]*$|출력/.test(s) && !E.areaOf(s) && s.length > 14) (info.stray = info.stray || new Set()).add(p); else if (E.areaOf(s) && s.length < 40) row = [s]; else continue; if (s.length > 14 && !E.areaOf(s)) continue; }
            }
            if (!info.tables.at(-1)?.pages) info.tables.push({ name: 'PDF', rows: [], pages: [] }); const T = info.tables.at(-1); T.rows.push(row); T.pages.push(p);
          } }
        if (!info.grid) it.splice(0, it.length, ...whole); } }
    it.sort((a, b) => b.y - a.y || a.x - b.x); let ln = [];
    const push = () => { if (!ln.length) return; lines.push({ text: join(ln), page: p }); ln = []; };
    for (const i of it) { if (ln.length && Math.abs(ln[0].y - i.y) > i.h * .5) push(); ln.push(i); } push();
  }
  if (!info.grid) { const cells = []; for (const t of info.tables) for (const r of t.rows) r.forEach((c, i) => { if (/\S/.test(c)) cells.push([r, i]); }); const byWord = byWords(wrap), out = E.unbreak(cells.map(([r, i]) => r[i]), byWord); cells.forEach(([r, i], n) => { r[i] = out[n] + (byWord ? ' ' : ''); }); } // 끝의 공백은 다음 쪽 글과 이을 때 쓰인다
  await pdf.destroy(); return lines;
}
/* 그림 글자 인식: 엔진과 한국어 자료가 이 파일 안에 들어 있어 그림이 밖으로 나가지 않는다 */
let ocrW = null;
function gridOf(canvas, short) { const { width: W, height: H } = canvas, p = canvas.getContext('2d').getImageData(0, 0, W, H).data, a = new Uint8Array(W * H); for (let i = 0; i < a.length; i++) a[i] = (p[i * 4] * 3 + p[i * 4 + 1] * 6 + p[i * 4 + 2]) / 10; return Grid.find(a, W, H, short); }
const b64 = id => fflate.gunzipSync(Uint8Array.from(atob($(id).textContent.trim()), c => c.charCodeAt(0)));
async function ocr(canvas, info) {
  if (!ocrW) {
    if (!WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 253, 98, 11]))) throw Error('이 브라우저는 그림 글자 인식을 지원하지 않습니다. 브라우저나 휴대폰을 최신 버전으로 올리거나(아이폰은 iOS 16.4 이상) 엑셀·한글 파일을 올려 주세요.');
    const url = URL.createObjectURL(new Blob([`const F0 = self.fetch; self.fetch = async (u, o) => !/traineddata/.test(u) ? F0(u, o) : new Response(Uint8Array.from(atob('${$('ocr-kor').textContent.trim()}'), c => c.charCodeAt(0)));\n`, b64('ocr-core'), '\n;', b64('ocr-worker')], { type: 'text/javascript' }));
    try { ocrW = await Promise.race([Tesseract.createWorker('kor', 1, { workerPath: url, workerBlobURL: false, corePath: 'inline.js', cacheMethod: 'none', errorHandler: () => {} }), new Promise((_, no) => setTimeout(no, 6e4))]); }
    catch { throw Error('그림 글자 인식을 시작하지 못했습니다. 브라우저를 최신 버전으로 올리거나 엑셀·한글 파일을 올려 주세요.'); } finally { URL.revokeObjectURL(url); }
  }
  info.ocr = true; info.conf = info.conf || [];
  const say = async (c, psm) => { await ocrW.setParameters({ tessedit_pageseg_mode: psm }); const { data } = await ocrW.recognize(c); const t = data.text.split('\n').map(x => x.replace(/^[|\s]+|[|\s]+$/g, '').replace(/모둘/g, '모둠').replace(/또령(?=한|하)/g, '또렷')).filter(Boolean); if (t.length) info.conf.push(data.confidence); if (data.confidence < 85) (info.low = info.low || []).push(...t.map(x => E.squash(x)).filter(x => x.length > 1)); return t.map(x => x.replace(/[“”"*‘’'`]([가-힣A-Za-z ]{1,12})[”"’'`]/g, '‘$1’')); };
  const W = canvas.width, H = canvas.height, g = canvas.getContext('2d'), { cells, wall, dark } = gridOf(canvas); if (!cells.length) return say(canvas, '6');
  const im = g.getImageData(0, 0, W, H), px = im.data; for (let i = 0; i < W * H; i++) if (wall[i]) px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = 255; g.putImageData(im, 0, 0);
  const c = document.createElement('canvas'), k = c.getContext('2d'); let n = 0; const hs = cells.filter(z => z.w > W * .25 && z.ink >= 25).flatMap(z => Grid.bands(dark, wall, W, z)).map(b => b[1]).sort((a, b) => a - b), typ = hs[hs.length >> 1] || 0;
  for (const z of cells) { z.text = ''; n++; if (z.ink < 25) continue; if (n % 10 === 0) toast(`표의 글자를 칸별로 인식하고 있습니다… ${n} / ${cells.length}칸`, 6e5); const bs = Grid.bands(dark, wall, W, z, typ), out = [];
    for (const [y, hh] of bs) { c.width = z.w + 40; c.height = hh + 40; k.fillStyle = '#fff'; k.fillRect(0, 0, c.width, c.height); k.drawImage(canvas, z.x, y, z.w, hh, 20, 20, z.w, hh); out.push(...await say(c, bs.length > 1 || (typ && hh < typ * 1.6) ? '7' : '6')); } if (!out.length && !info.grid && z.w < W * .12 && z.h > typ && typ) out.push(...await say(c, '10')); z.text = out.join('\n') || (!info.grid && z.w < W * .12 && z.ink > typ * 3 ? '?' : ''); if (!info.grid && z.text) { c.width = z.w; c.height = z.h; k.drawImage(canvas, z.x, z.y, z.w, z.h, 0, 0, z.w, z.h); z.crop = c.toDataURL('image/jpeg', .7); } }
  g.fillStyle = '#fff'; for (const z of cells) g.fillRect(z.x - 4, z.y - 4, z.w + 8, z.h + 8); info.tables.push(...Grid.tables(cells).map(rows => ({ name: `표 ${info.tables.length + 1}`, rows })));
  return say(canvas, '6');
}
/** 비스듬하거나 그늘진 사진을 반듯하고 하얗게 편다. 칸이 더 잘 나뉠 때만 바꾼다 */
function straighten(c, info) {
  const g = c.getContext('2d'), W = c.width, H = c.height, px = g.getImageData(0, 0, W, H).data, a = new Uint8ClampedArray(W * H); for (let i = 0; i < a.length; i++) a[i] = (px[i * 4] * 3 + px[i * 4 + 1] * 6 + px[i * 4 + 2]) / 10;
  const draw = (o, w, hh) => { c.width = w; c.height = hh; const im = g.createImageData(w, hh); for (let i = 0; i < o.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = o[i]; im.data[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); };
  const base = Layout.flat(a, W, H), n0 = Grid.find(base, W, H).cells.length, k = Math.min(1, 1300 / Math.max(W, H)), w = Math.round(W * k), hh = Math.round(H * k);
  const s = document.createElement('canvas'), sg = s.getContext('2d'); draw(base, W, H); s.width = w; s.height = hh; sg.drawImage(c, 0, 0, w, hh); const q0 = sg.getImageData(0, 0, w, hh).data, D = new Uint8Array(w * hh); for (let i = 0; i < D.length; i++) if (q0[i * 4] < 205) D[i] = 1;
  const q = Layout.corners(D, w, hh); if (!q) return; const r = Layout.warp(a, W, H, q.map(([x, y]) => [x / k, y / k]), Math.min(2600, Math.max(1800, Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) / k))); if (!r) return;
  const o = Layout.flat(r.gray, r.W, r.H); if (Grid.find(o, r.W, r.H).cells.length >= Math.max(4, n0)) { draw(o, r.W, r.H); info.fixed = true; }
}
async function readImage(file, info) {
  let bm; try { bm = await createImageBitmap(file); } catch { // 사파리의 HEIC 등은 img 로 한 번 더
    const u = URL.createObjectURL(file), im = new Image(); im.src = u; try { await im.decode(); bm = { width: im.naturalWidth, height: im.naturalHeight, im, close: () => URL.revokeObjectURL(u) }; } catch { URL.revokeObjectURL(u); throw Error('이 그림은 브라우저가 열 수 없습니다. PNG나 JPG로 저장해 올려 주세요.'); } }
  const k = Math.min(3, Math.max(1, 2000 / bm.width), 4500 / Math.max(bm.width, bm.height), Math.sqrt(12e6 / (bm.width * bm.height))), c = document.createElement('canvas'); c.width = bm.width * k; c.height = bm.height * k;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.filter = 'grayscale(1)'; g.imageSmoothingQuality = 'high'; g.drawImage(bm.im || bm, 0, 0, c.width, c.height); bm.close();
  toast('그림 속 글자를 인식하고 있습니다. 조금 걸릴 수 있습니다…', 6e5); await new Promise(r => setTimeout(r, 30)); straighten(c, info); return (await ocr(c, info)).map(text => ({ text, page: 1 }));
}
/** 어떤 파일이든 {tables, lines, ocr} 로 읽는다. 학생 자료·체크리스트·도서목록이 모두 이것을 쓴다 */
async function readAny(file, grid) {
  if (file.size > 1e8) throw Error('100MB보다 큰 파일은 나누어 올려 주세요.');
  let ext = (file.name || '').split('.').pop().toLowerCase(); const o = { tables: [], lines: [], ext, grid };
  if (/^image\//.test(file.type) || /^(png|jpe?g|webp|bmp|gif|heic|heif|tiff?)$/.test(ext)) { o.lines = await readImage(file, o); if (!o.lines.length && !o.tables.length) throw Error('그림에서 글자를 찾지 못했습니다. 더 크고 선명한 그림을 올려 주세요.'); return sure(o); }
  const u8 = new Uint8Array(await file.arrayBuffer()), zip = u8[0] === 0x50 && u8[1] === 0x4b;
  if (ext === 'hwp' && zip) ext = 'hwpx';
  if (['xlsx', 'xls', 'csv', 'html', 'htm'].includes(ext)) o.tables = await readRows(u8, ext);
  else if (ext === 'hwp') { const d = Hwp.read(u8, XLSX.CFB, fflate.inflateSync); o.tables = d.tables.map((rows, i) => ({ name: `표 ${i + 1}`, rows })); o.lines = d.lines; }
  else if (ext === 'hwpx' || ext === 'docx') { const d = readXmlDoc(u8, ext); o.tables = d.tables.map((rows, i) => ({ name: `표 ${i + 1}`, rows })); o.lines = d.lines; }
  else if (ext === 'pdf') { o.lines = await readPdf(u8, o); if (!o.lines.length && !o.tables.length) throw Error('PDF에서 글자를 찾지 못했습니다.'); }
  else if (ext === 'txt') o.lines = decode(u8).split(/\r?\n/).map(text => ({ text, page: 1 }));
  else throw Error('지원하지 않는 형식입니다. 한글, PDF, 엑셀, 워드, 그림, TXT 파일을 올려 주세요.');
  return sure(o);
}
/** 맥에서 만든 파일은 한글이 자음·모음으로 풀려 있을 수 있어 완성된 글자로 합친다 */
const nfc = s => typeof s === 'string' ? s.normalize('NFC') : s;
function sure(o) {
  for (const t of o.tables) { t.name = nfc(t.name); const cr = t.rows.crops; t.rows = t.rows.map(r => Array.from(r, nfc)); if (cr) t.rows.crops = cr; } for (const l of o.lines) l.text = nfc(l.text); if (o.low) o.low = o.low.map(nfc);
  if (o.ocr && confOf(o) < 45) throw Error('그림이 흐리거나 글자가 작아 제대로 읽지 못했습니다. 더 크고 선명한 그림이나 엑셀·한글 파일을 올려 주세요.');
  return o;
}
const confOf = o => o.conf?.length ? Math.round(o.conf.reduce((a, b) => a + b, 0) / o.conf.length) : 0;
const errMsg = e => /password|encrypt/i.test(e.message) ? '암호가 걸린 파일입니다. 암호를 푼 뒤 올려 주세요.' : /[가-힣]/.test(e.message) ? e.message : '파일을 읽지 못했습니다. 손상되었거나 형식이 다를 수 있습니다.';
const ocrNote = o => `그림에서 글자를 인식한 결과입니다(인식 신뢰도 약 ${confOf(o)}%). 잘못 읽은 글자가 있을 수 있으니 원본과 견주어 보세요.`;
async function load(file) {
  const f = { id: ++seq, name: nfc(file.name) || '붙여넣은 그림', tables: [], records: [], note: '' };
  try {
    const o = await readAny(file); f.tables = o.tables; f.lines = o.lines; f.ocr = o.ocr; f.low = o.low || []; f.poor = o.ocr && confOf(o) < 80;
    if (o.ocr) f.note = ocrNote(o) + ' 글자수·띄어쓰기는 점검하지 않습니다.'; else if (o.ext === 'pdf') f.note = 'PDF는 줄바꿈 자리의 띄어쓰기를 알 수 없어 글자수·띄어쓰기를 점검하지 않습니다. 정확한 점검은 나이스 엑셀을 쓰세요.' + (o.stray ? ` ${[...o.stray].join(', ')}쪽에는 표 밖에 있어 점검하지 못한 글이 있습니다.` : '') + (o.lay ? ' 표의 선이 온전하지 않아 글자의 자리로 학생을 나누었습니다. 번호와 글이 맞는지 한 번 보세요.' : ''); f.pdf = o.ext === 'pdf';
    build(f); if (f.pdf && f.records.length && (o.openL && o.openR || f.records.every(r => r.area === '기타'))) { f.records = []; f.map = false; f.tables = []; f.err = 'PDF에서 학생별 칸을 나누지 못했습니다. 표가 종이 폭을 넘어 잘렸거나 표의 선이 없는 PDF일 수 있습니다. 나이스에서 엑셀로 내려받아 올리면 가장 정확합니다. 엑셀을 PDF로 바꾸었다면 원래 엑셀을 그대로 올려 주세요.'; } if (f.blank && !f.records.length) f.map = false; if (!f.records.length && !f.map && !f.err) f.err = f.blank ? '인적사항 양식을 알아보았지만 학생 자료가 비어 있습니다. 나이스에서 학생 자료가 채워진 파일을 내려받아 올려 주세요.' : '점검할 기록을 찾지 못했습니다.'; if (f.records.some(r => r.person)) f.note = [f.note, '인적사항의 주민등록번호 뒷자리는 화면과 내려받는 파일에서 항상 가립니다.'].filter(Boolean).join(' ');
  } catch (e) { f.err = errMsg(e); }
  files.push(f);
}
function build(f) {
  let st = null; f.records = f.tables.flatMap(t => { const rs = E.tableToRecords(t.rows, `${f.name} ${t.name}`, st); st = rs.state; if (rs.blank) f.blank = true; t.heads = rs.heads; return rs.map(r => Object.assign(r, { tb: t, where: `${t.name} ${r.where}` })); });
  for (const r of f.records) { for (const p of r.parts || []) p.tb = f.tables.find(t => t.rows === p.src) || r.tb; if (r.tb.pages) { r.pdf = true; r.exact = false; r.where = [...new Set(r.parts.map(p => r.tb.pages[p.r]))].map(n => n + '쪽').join('·'); } }
  for (const r of f.records) r.crops = (r.parts || []).flatMap(p => (p.src || r.tb?.rows)?.crops?.[p.r + ',' + p.c] || []);
  if (!f.records.length && f.lines?.length) f.records = E.linesToRecords(f.lines).records;
  finish(f);
}
function finish(f) { if (f.ocr) for (const r of f.records) { r.exact = false; r.ocr = true; { const q = E.squash(r.text).replace(/[“”"*‘’'`]/g, ''); r.low = f.poor || f.low.some(x => q.includes(x.replace(/[“”"*‘’'`]/g, ''))); } r.text = r.text.replace(/\)\s*\n/g, ')\u0000').replace(/\n/g, ' ').replace(/\u0000/g, '\n'); } f.records.forEach(r => { r.id = ++seq; r.file = f.name; r.orig = r.text; r.done = new Set(); if (f.area) r.area = f.area; }); f.map = !f.records.length && f.tables.length > 0; }
const all = () => files.flatMap(f => f.records);
function recheck() { E.checkAll(all(), cfg); Must.extra(all(), E, cfg.format, cfg.level); if (cfg.format.must) Must.mark(all()); Identity.check(all()); for (const r of all()) { r.findings.push(...Checklist.check(r, cfg.school.checklist)); if (r.low) r.findings.push({ start: 0, end: 0, q: '', sev: 'warn', name: '글자 인식 불확실', msg: '그림이 흐리거나 글자가 작아 제대로 읽지 못했을 수 있습니다. 이 기록은 걸린 것이 없어도 원본을 직접 확인해 주세요.', basis: '' }); r.findings.sort((a, b) => a.start - b.start); } }

async function take(list) {
  $('sum').textContent = ''; toast('파일을 읽고 있습니다…'); await new Promise(r => setTimeout(r, 30));
  for (const x of list) await load(x); $('toast').textContent = ''; run();
}
function run() { ckFilter = null; recheck(); drawFiles(); applyBooks(); draw(true); if (all().some(r => r.area === '독서')) return lookup(); }

/* ---------- 도서 조회 ---------- */
const bkey = b => E.normT(b.title) + '|' + E.squash(b.author).toLowerCase();
const books = () => { const m = new Map(); for (const r of all()) for (const b of r.books || []) if (b.title && b.author) { const k = bkey(b); if (!m.has(k)) m.set(k, { k, title: b.title, author: b.author, recs: new Set() }); m.get(k).recs.add(r); } return [...m.values()]; };
const ST = { ok: ['ISBN 확인', 'ok'], manual: ['표지 ISBN 확인', 'ok'], author: ['저자 다름', 'chk'], title: ['도서명 다름', 'chk'], noisbn: ['ISBN 없음', 'bad'], none: ['찾지 못함', 'bad'], err: ['검색 실패', 'chk'], wait: ['검색 전', 'chk'] };
async function getJson(url, headers) {
  for (let i = 0; ; i++) {
    const r = await fetch(url, { headers, credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store' });
    if (r.ok) return r.json();
    if ((r.status === 429 || r.status >= 500) && i < 2) { await new Promise(s => setTimeout(s, 900 * 2 ** i)); continue; }
    throw Error(r.status === 401 || r.status === 403 ? 'key' : r.status === 429 ? 'quota' : 'net');
  }
}
const SRC = {
  async kakao(b) { const q = async u => (await getJson('https://dapi.kakao.com/v3/search/book?' + (u.includes('size=') ? '' : 'size=30&') + u, { Authorization: 'KakaoAK ' + keys.kakao })).documents.map(d => ({ title: d.title, author: (d.authors || []).join(', '), isbn: d.isbn, publisher: d.publisher }));
    const c = await q('target=title&query=' + encodeURIComponent(b.title.slice(0, 100))); if (E.matchBook(b, c).status === 'ok') return c;
    c.push(...await q('query=' + encodeURIComponent(`${b.title.split(/[:：]/)[0]} ${b.author}`.slice(0, 100)))); if (E.matchBook(b, c).status === 'ok') return c;
    return c.concat(await q('target=person&size=50&query=' + encodeURIComponent(b.author.split(/[,·]|\s외/)[0].trim().slice(0, 60)))); }, // 도서명 오타 대비
  async google(b) { const j = await getJson('https://www.googleapis.com/books/v1/volumes?maxResults=20&printType=books&q=' + encodeURIComponent('intitle:"' + b.title.slice(0, 100).replace(/"/g, '') + '"') + (keys.google ? '&key=' + encodeURIComponent(keys.google) : '')); return (j.items || []).map(({ volumeInfo: v }) => ({ title: v.title + (v.subtitle ? ' : ' + v.subtitle : ''), author: (v.authors || []).join(', '), isbn: (v.industryIdentifiers || []).filter(x => /ISBN/.test(x.type)).map(x => x.identifier).join(' '), publisher: v.publisher || '' })); },
};
const RANK = { ok: 5, noisbn: 2, author: 4, title: 3, none: 1, err: 0 };
async function lookupOne(b) {
  let best = null; const errs = [], pool = [];
  const use = (r, src) => { r.src = src; if (!best || RANK[r.status] > RANK[best.status]) best = r; };
  const own = lib.concat(E.rawMatch(b, libRaw)); pool.push(...own); if (own.length) use(E.matchBook(b, own), '학교도서관 목록');
  if (best?.status !== 'ok' && keys.auto) for (const s of ['kakao', 'google']) {
    if (s === 'kakao' && !keys.kakao) continue;
    try { const got = await SRC[s](b); pool.push(...got); use(E.matchBook(b, got), s === 'kakao' ? '카카오' : '구글 도서'); } catch (e) { errs.push([s, ['key', 'quota'].includes(e.message) ? e.message : 'net']); }
    if (best?.status === 'ok') break;
  }
  if (best && best.status !== 'ok') best.sug = E.suggest(b, pool);
  if (errs.length && best?.status !== 'ok') return { ...(best && best.status !== 'none' ? best : { status: 'err' }), errs };
  return best || { status: 'wait' };
}
let prog = null;
async function lookup(force) {
  const me = ++runId, todo = books().filter(b => { const c = cache.get(b.k); return c?.status !== 'manual' && (force || !c || ['err', 'wait'].includes(c.status)); });
  if (!todo.length) { drawBooks(); return; }
  prog = { n: 0, all: todo.length, errs: new Set() }; drawBooks(); const q = [...todo];
  await Promise.all([0, 1, 2].map(async () => { while (q.length && me === runId) { const b = q.shift(), r = await lookupOne(b); if (me !== runId) return; cache.set(b.k, r); (r.errs || []).forEach(e => prog.errs.add(e.join(':'))); prog.n++; drawProg(); } }));
  if (me !== runId) return; const errs = prog.errs; prog = { done: true, errs }; applyBooks(); draw(); drawBooks();
}
function applyBooks() {
  for (const r of all()) { if (!r.books) continue; r.findings = r.findings.filter(f => !f.isbn);
    for (const b of r.books) { const c = cache.get(bkey(b)); if (!c || ['ok', 'manual', 'wait'].includes(c.status)) continue;
      const msg = { author: '도서명은 같지만 저자가 다릅니다. 제목만 같은 다른 책은 아닌지 보고 고르세요.', title: '저자는 맞지만 도서명이 다릅니다. 아래 원래 도서명을 확인하세요.', noisbn: '책은 찾았지만 ISBN이 없습니다.', none: (c.sug?.length ? '같은 책을 찾지 못했습니다. 아래에 비슷한 책이 있습니다. ' : 'ISBN 등재 도서에서 찾지 못했습니다. 도서명 오타를 보세요. ') + '표지에 ISBN이 있으면 독서·ISBN 탭에 넣어 주세요.', err: '검색하지 못했습니다. 독서·ISBN 탭에서 다시 검색하세요.' }[c.status];
      r.findings.push({ start: b.start, end: b.end, q: `${b.title}(${b.author})`, sev: 'book', name: ST[c.status][0], msg, basis: '기재요령: ISBN 등재 도서만 입력', isbn: true, sug: c.sug || [], ask: true }); }
    r.findings.sort((a, b) => a.start - b.start); }
}
function drawProg() {
  const bs = books(), cnt = s => bs.filter(b => s.includes(cache.get(b.k)?.status || 'wait')).length; let t = '';
  if (!bs.length) { $('bookbar').innerHTML = $('bprog').innerHTML = ''; return; }
  if (prog && !prog.done) t = `<div class="row"><b>도서 ISBN 검색 중 ${prog.n} / ${prog.all}권</b></div><progress max="${prog.all}" value="${prog.n}"></progress>`;
  else { t = `<p><b>도서 ${bs.length}종</b> 가운데 <span class="st-ok">확인 ${cnt(['ok', 'manual'])}</span>, <span class="st-chk">도서명·저자 다름 ${cnt(['author', 'title'])}</span>, <span class="st-bad">못 찾음 ${cnt(['none', 'noisbn'])}</span>, 검색 못 함 ${cnt(['err', 'wait'])}</p>`;
    const er = [...(prog?.errs || [])], m = []; if (er.includes('kakao:key')) m.push('카카오 키가 맞지 않습니다. REST API 키인지, 카카오 앱에서 검색 사용이 허용됐는지 확인하세요.'); if (er.includes('google:key')) m.push('구글 키가 맞지 않습니다.'); if (er.includes('google:quota')) m.push('구글 도서의 무료 검색 한도를 넘었습니다. 독서·ISBN 탭에 카카오 키를 넣으면 해결됩니다.'); if (er.includes('kakao:quota')) m.push('카카오 하루 검색 한도를 넘었습니다.'); if (er.some(x => x.endsWith(':net'))) m.push('도서 검색 서버에 연결하지 못했습니다. 인터넷 또는 학교망 차단 여부를 확인하세요.');
    if (!keys.kakao && keys.auto) m.unshift('카카오 키가 없어 구글 도서에서만 찾았습니다. 국내 도서는 빠진 것이 많아 ‘못 찾음’이 실제보다 많이 나옵니다. 독서·ISBN 탭에 카카오 키를 한 번만 넣어 주세요.');
    if (m.length) t += `<div class="warnbox">${m.map(h).join('<br>')}</div>`; }
  $('bookbar').innerHTML = $('bprog').innerHTML = t;
}
function drawBooks() {
  drawProg(); const bs = books().filter(b => !$('bbad').checked || !['ok', 'manual'].includes(cache.get(b.k)?.status)).sort((a, b) => (RANK[cache.get(a.k)?.status] ?? 0) - (RANK[cache.get(b.k)?.status] ?? 0));
  $('btable').innerHTML = !books().length ? '<p class="sub">독서활동이 들어 있는 파일을 올리면 여기에 결과가 나옵니다.</p>' : !bs.length ? '<p class="st-ok">모든 책의 ISBN을 확인했습니다.</p>' : `<table><thead><tr><th>결과</th><th>생기부에 적힌 책</th><th>원래 도서명(저자)</th><th>ISBN</th><th>학생</th></tr></thead><tbody>${bs.slice(0, 500).map(b => { const c = cache.get(b.k) || { status: 'wait' }, s = ST[c.status], ok = s[1] === 'ok'; return `<tr><td class="st-${s[1]}">${s[0]}</td><td>${h(b.title)}(${h(b.author)})</td><td>${!ok && c.sug?.length ? sugHtml(c.sug, 0, b.k) : c.best ? `${h(c.best.title)}(${h(c.best.author)})<div class="sub">${h(c.best.publisher)} · ${h(c.src)}</div>` : ''}</td><td>${h(c.best?.isbn || c.isbn || '')}${ok ? '' : `<div class="row" style="flex-wrap:nowrap"><input type="text" inputmode="numeric" data-mi="${h(b.k)}" placeholder="표지 ISBN" aria-label="표지 ISBN" size="14"><button data-mb="${h(b.k)}">확인</button></div>`}</td><td>${b.recs.size}명</td></tr>`; }).join('')}</tbody></table>`;
}

/* ---------- 화면 ---------- */
// 과년도 자료는 지금 학급으로 표시하고, 어느 학년 기록인지는 따로 적는다
const past = r => r.hr && r.grade && r.hr !== r.grade ? `${r.grade}학년` : '', when = r => [past(r), r.term && `${r.term.replace(/학기/, '')}학기`].filter(Boolean).join(' ');
const label = r => { const n = $('mask').checked ? E.maskName(r.name) : r.name; return [r.grade && r.cls ? `${r.hr || r.grade}-${r.cls}` : '', r.no && `${r.no}번`, n].filter(Boolean).join(' ') || r.where; };
const ckHit = (it, r, f) => it.must ? !!f.must?.includes(it.id) : Checklist.hits(it, r, f);
const visF = r => r.findings.filter(f => on.has(f.sev) && (!ckFilter || ckHit(ckFilter, r, f)) && (!$('fname').value || f.name === $('fname').value));
/** 인적사항의 주민등록번호 뒷자리는 ‘성명 가리기’와 상관없이 늘 가린다 */
const hideId = s => Identity.mask(s, all().map(r => r.person?.rrnRaw).filter(Boolean));
const hideNames = s => { if (!$('mask').checked) return s; for (const n of new Set(all().map(r => r.name))) if (n && n.length > 2) s = s.replaceAll(n, E.maskName(n)); return s; };
function paint(r, fs) {
  const T = r.text, cut = new Set([0, T.length]), xs = fs.filter(f => f.end > f.start); xs.forEach(f => { cut.add(f.start); cut.add(f.end); });
  const p = [...cut].sort((a, b) => a - b); let o = '';
  for (let i = 0; i < p.length - 1; i++) { const c = xs.filter(f => f.start <= p[i] && f.end >= p[i + 1]).sort((a, b) => ORDER.indexOf(a.sev) - ORDER.indexOf(b.sev) || (a.end - a.start) - (b.end - b.start)), t = h(T.slice(p[i], p[i + 1])); o += c.length ? `<mark class="${c[0].sev}" title="${h(c.map(x => x.name).join(', '))}">${t}</mark>` : t; }
  return hideNames(o);
}
const cite = s => `${s.title}(${s.author})`;
const sugHtml = (sug, start, key) => (sug || []).map((s, i) => `<div class="sug"><div><b>${h(cite(s))}</b><span class="sub">${h([s.publisher, 'ISBN ' + s.isbn].filter(Boolean).join(' · '))}</span></div><button class="noprint" ${key === undefined ? `data-a="book" data-st="${start}"` : `data-bk="${h(key)}"`} data-i="${i}">${key === undefined ? '이 표기로 바꾸기' : '모두 바꾸기'}</button></div>`).join('');
/* 학교생활기록부 종합지원포털 검색: 포털이 결과를 직접 가져가는 것을 막아 두어 새 창으로 연다. 아래 정해 둔 말만 보내며 학생 글은 보내지 않는다 */
const STAR = { '공인어학시험': '어학시험', '강사명': '강사명', '논문·학회 발표': '논문', '소논문·산출물': '소논문', '대회 참가': '대회 참가', '도서 출간': '출간', '모의고사·성적': '모의고사', '방과후학교': '방과후학교', '부모의 사회·경제적 지위': '부모 직업', '사교육': '사교육', '생성형 AI 출력 흔적': '인공지능', '소년원학교 용어': '소년원학교', '수상 실적': '교외 수상', '영재교육 입력 위치': '영재교육', '인증시험·경시대회': '인증시험', '자격증': '자격증', '장학금·장학생': '장학금', '지식재산권': '특허', '특정 기관명': '기관명', '특정 대학명': '대학명', '특정 상호명': '상호명', '학교를 알 수 있는 내용': '학교명', '해외 활동': '해외 활동', 'K-MOOC 등 온라인 강좌': '온라인 강좌', '같은 칸에 중복된 도서': '중복 도서', '개인정보 노출': '개인정보', '교사 입장의 서술': '교사 관찰', '글자수 초과': '글자수', '독서 입력 형식': '도서명', '문단 번호': '특수문자', '문장 종결': '문장 종결', '미입력': '미입력', '영문 표기': '영문 표기', '외래어 표기': '외래어', '정기간행물 의심': '정기간행물', '결석 사유 확인': '출결 특기사항', '개근 확인': '개근', '자율동아리 기재': '자율동아리', '스포츠클럽 기재': '스포츠클럽', '방과후 스포츠클럽 기재': '방과후학교스포츠클럽', '임원 재임기간': '학급 회장', '봉사시간 초과': '봉사활동 시간', '봉사 인정 제외': '봉사활동 기부', '봉사 기관명': '봉사활동 주관기관', '단점 서술': '행동특성 단점', '교외상 의심': '교외상', '수상 기재 확인': '수상경력', '한자·일본어 표기': '한자', '중복 도서': '중복 도서', '특수문자': '특수문자', '희망분야 미입력': '희망분야' };
const starUrl = q => 'https://star.moe.go.kr/web/contents/webSearch.do?query=' + encodeURIComponent(q);
const starLink = f => Object.hasOwn(STAR, f.name) ? `<a class="star noprint" href="${h(starUrl(STAR[f.name]))}" target="_blank" rel="noopener noreferrer">포털에서 ‘${h(STAR[f.name])}’ 찾기</a>` : '';
const fk = f => f.name + '|' + f.q + (f.ck || !f.q ? '|' + f.msg : '');
const altOf = f => f.alt || (f.fix?.trim() && f.fix !== f.q ? f.fix.trim() : '');
const altHtml = (f, k) => altOf(f) ? `<div class="alt"><b>대안</b> ${!f.alt && f.q.trim() && f.q.length < 30 ? `${hideNames(h(f.q.trim()))} → ` : ''}${hideNames(h(altOf(f)))}${f.swap || f.fix ? ` <button class="noprint" data-a="alt" data-fk="${h(k)}" data-st="${f.start}">이렇게 바꾸기</button>` : ''}</div>` : '';
function recHtml(r) {
  const fs = visF(r), lim = cfg.limits[E.limKey(r)] * 3, over = r.exact && lim && r.bytes > lim, fixable = r.findings.some(f => f.fix !== undefined && !f.ask);
  return `<article class="rec ${r.findings.length ? '' : 'ok'}" data-r="${r.id}"><div class="hd"><b>${h(label(r))}</b><span>${h(E.AREA_NAME[r.area])}${r.subject ? ' · ' + h(r.subject) : ''}${when(r) ? ' · ' + h(when(r)) : ''}</span><span class="sub">${h(r.where)}</span>${r.exact && r.text && !r.person ? `<span class="cnt ${over ? 'over' : ''}">${r.bytes.toLocaleString()}${lim ? ' / ' + lim.toLocaleString() : ''} Byte</span>` : ''}</div>
  <div class="bd"><div class="tx">${r.person ? `<div class="sub">${h(Identity.line(r.person))}</div>` : ''}${r.text ? paint(r, fs) : '<span class="sub">(비어 있음)</span>'}${r.crops?.length ? `<div class="crop"><div class="sub">원본 그림(위 글과 견주어 보고, 다르면 ‘고쳐 쓰기’로 고치세요)</div>${r.crops.map(x => `<img alt="원본 그림의 이 칸" src="${x}">`).join('')}</div>` : ''}</div><ul class="nt">${fs.length ? fs.map(f => `<li class="${f.sev} ${r.done.has(fk(f)) ? 'done' : ''}"><label><input type="checkbox" data-done="${h(fk(f))}" ${r.done.has(fk(f)) ? 'checked' : ''}> 확인함</label>${f.need ? '<span class="tag need">필수</span> ' : ''}<span class="tag">${h(f.name)}</span> ${f.q ? `<q>${hideNames(h(f.q.length > 60 ? f.q.slice(0, 60) + '…' : f.q))}</q>` : ''}<div>${hideNames(h(f.msg))}</div>${altHtml(f, fk(f))}${sugHtml(f.sug, f.start)}${f.basis ? `<small>${h(f.basis)}</small>` : ''}${starLink(f)}</li>`).join('') : `<li class="st-ok">${r.ocr ? '읽은 글에서 걸린 것 없음 (원본과 견주어 보세요)' : '이상 없음'}</li>`}</ul></div>
  <div class="ft row noprint">${r.edit ? '' : `<button data-a="edit">고쳐 쓰기</button>`}${fixable ? '<button data-a="fix">맞춤법·띄어쓰기 자동 정리</button>' : ''}${r.text !== r.orig ? '<button class="pri" data-a="copy">고친 글 복사</button><button data-a="undo">원래대로</button>' : ''}${r.edit ? `<textarea data-a="ta" aria-label="고쳐 쓰기">${h(r.text)}</textarea><button class="pri" data-a="apply">다시 점검</button><button data-a="close">닫기</button>` : ''}</div></article>`;
}
function opts(el, first, list) { const v = el.value; el.innerHTML = `<option value="">${first}</option>` + list.map(x => `<option value="${h(x[0])}">${h(x[1])}</option>`).join(''); el.value = list.some(x => x[0] === v) ? v : ''; }
function draw(reset) {
  if ($('gbox').open) drawScope();
  if (reset) shown = 40; const rs = all(); $('result').hidden = !rs.length; if (!rs.length) return; $('reset').hidden = !touched();
  const n = Object.fromEntries(ORDER.map(s => [s, 0])), names = new Map(); rs.forEach(r => r.findings.forEach(f => { n[f.sev]++; names.set(f.name, (names.get(f.name) || 0) + 1); }));
  const bad = rs.filter(r => r.findings.length).length; $('sum').textContent = `기록 ${rs.length.toLocaleString()}건 중 ${bad.toLocaleString()}건에 살펴볼 곳이 있습니다`;
  $('chips').innerHTML = ORDER.map(s => `<button class="chip ${s}" data-s="${s}" aria-pressed="${on.has(s)}">${SEV[s]}<b>${n[s].toLocaleString()}</b></button>`).join('');
  opts($('farea'), '모든 영역', E.AREAS.filter(a => rs.some(r => r.area === a)).map(a => [a, E.AREA_NAME[a]])); opts($('fname'), '모든 점검 항목', [...names].sort((a, b) => b[1] - a[1]).map(([k, c]) => [k, `${k} (${c})`]));
  const q = $('fq').value.trim(), v = rs.filter(r => (!$('farea').value || r.area === $('farea').value) && (!q || [r.name, r.subject, r.no + '번', r.no].some(x => x && (x === q || (q.length > 1 && x.includes(q))))) && (visF(r).length || ($('fall').checked && !ckFilter && !r.findings.length))); drawCkBox();
  $('list').innerHTML = v.slice(0, shown).map(recHtml).join('') + (v.length > shown ? `<div class="row noprint" style="justify-content:center;margin-top:16px"><button id="more">더 보기 (${(v.length - shown).toLocaleString()}건 남음)</button></div>` : '') + (v.length ? '' : '<p class="block">조건에 맞는 기록이 없습니다.</p>');
}
function drawFiles() {
  $('files').innerHTML = !files.length ? '' : `<div class="scroll"><table><thead><tr><th>올린 파일</th><th>읽은 기록</th><th>영역</th><th></th></tr></thead><tbody>${files.map(f => `<tr><td>${h(f.name)}${f.err ? `<div class="st-bad">${h(f.err)}</div>` : ''}${f.note ? `<div class="sub">${h(f.note)}</div>` : ''}</td><td>${f.err ? '' : f.records.length + '건'}</td><td>${f.err ? '' : `<select data-fa="${f.id}" aria-label="영역 지정"><option value="">자동 구분</option>${E.AREAS.slice(0, -1).map(a => `<option value="${a}" ${f.area === a ? 'selected' : ''}>${E.AREA_NAME[a]}</option>`).join('')}</select>`}</td><td class="row">${(f.ocr || f.pdf) && f.records.length ? `<button data-conv="${f.id}">엑셀로 변환해 받기</button>` : ''}${f.tables.length ? `<button data-fm="${f.id}">열 지정</button>` : ''}<button data-fd="${f.id}">빼기</button></td></tr>${f.map ? `<tr><td colspan="4">${mapHtml(f)}</td></tr>` : ''}`).join('')}</tbody></table></div>`;
}
const COLS = [['', '사용 안 함'], ['번호', '번호'], ['성명', '성명'], ['학년', '학년'], ['반', '반'], ['과목', '과목'], ['영역', '영역'], ['학기', '학기'], ['내용', '점검할 내용']];
function mapHtml(f) {
  const t = f.tables.reduce((a, b) => b.rows.length > a.rows.length ? b : a), w = Math.min(20, Math.max(...t.rows.slice(0, 30).map(r => r.length), 1)); f.mt = t; f.mw = w;
  return `<p><b>열을 지정해 주세요.</b> 각 열이 무엇인지 고르면 이 서식을 바로 점검합니다. ‘점검할 내용’은 꼭 골라 주세요.</p><div class="scroll"><table><thead><tr>${[...Array(w)].map((_, i) => `<th><select data-mc="${i}" aria-label="${i + 1}열">${COLS.map(c => `<option value="${c[0]}">${c[1]}</option>`).join('')}</select></th>`).join('')}</tr></thead><tbody>${t.rows.filter(r => r.some(Boolean)).slice(0, 6).map(r => `<tr>${[...Array(w)].map((_, i) => `<td>${h(hideId(String(r[i] ?? '')).slice(0, 40))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="row" style="margin-top:8px"><button class="pri" data-mg="${f.id}">이대로 점검</button></div>`;
}
$('files').addEventListener('click', e => { const d = e.target.dataset, f = files.find(x => x.id == (d.fm || d.fd || d.mg)); if (!f) return;
  if (d.fd) { files = files.filter(x => x !== f); run(); if (!files.length) draw(); } else if (d.fm) { f.map = !f.map; drawFiles(); }
  else { const hd = Array(f.mw).fill(''); e.target.closest('td').querySelectorAll('[data-mc]').forEach(s => hd[s.dataset.mc] = s.value); if (!hd.includes('내용') || hd.filter(Boolean).length < 2) return toast('‘점검할 내용’과 번호 또는 성명 열을 골라 주세요.');
    f.records = E.tableToRecords([hd, ...f.mt.rows.filter(r => !r.some(c => /^(성명|번호|이름)$/.test(E.squash(c))))], f.name); finish(f); f.map = false; run(); } });
$('files').addEventListener('change', e => { const f = files.find(x => x.id == e.target.dataset.fa); if (f) { f.area = e.target.value; build(f); run(); } });
$('chips').onclick = e => { const s = e.target.closest('[data-s]')?.dataset.s; if (s) { on.has(s) ? on.delete(s) : on.add(s); draw(true); } };
$('list').addEventListener('click', async e => {
  if (e.target.id === 'more') { shown += 40; return draw(); }
  const a = e.target.dataset.a, el = e.target.closest('.rec'), r = el && all().find(x => x.id == el.dataset.r); if (!r) return;
  if (e.target.dataset.done !== undefined) { const k = e.target.dataset.done; e.target.checked ? r.done.add(k) : r.done.delete(k); return e.target.closest('li').classList.toggle('done', e.target.checked); }
  if (!a || a === 'ta') return;
  if (a === 'copy') { try { await navigator.clipboard.writeText(r.text); } catch { const t = document.createElement('textarea'); t.value = r.text; document.body.append(t); t.select(); document.execCommand('copy'); t.remove(); } return toast('고친 글을 복사했습니다. 나이스에 붙여넣으세요.'); }
  if (a === 'edit') r.edit = true; if (a === 'close') r.edit = false;
  if (a === 'apply') r.text = nfc(el.querySelector('textarea').value); if (a === 'undo') r.text = r.orig;
  if (a === 'fix') r.text = E.applyFixes(r.text, r.findings.filter(f => !f.ask));
  if (a === 'alt') { const f = r.findings.find(x => fk(x) === e.target.dataset.fk && x.start == e.target.dataset.st); if (!f) return; const [s, en, to] = f.swap || [f.start, f.end, f.fix]; r.text = (r.text.slice(0, s) + to + r.text.slice(en)).replace(/^\s+/, ''); r.edit = false; }
  if (a === 'book') { const f = r.findings.find(x => x.isbn && x.start == e.target.dataset.st), s = f?.sug[e.target.dataset.i]; if (!s) return; r.text = r.text.slice(0, f.start) + cite(s) + r.text.slice(f.end); r.edit = false; }
  if (['apply', 'undo', 'fix', 'book', 'alt'].includes(a)) { recheck(); applyBooks(); if (r.area === '독서') lookup(); }
  const y = el.getBoundingClientRect().top; draw(); drawBooks(); const n = document.querySelector(`[data-r="${r.id}"]`); if (n) scrollBy(0, n.getBoundingClientRect().top - y);
});
for (const i of ['farea', 'fname', 'fall', 'mask']) $(i).onchange = () => draw(true); $('fq').oninput = () => draw(true);
$('btable').addEventListener('click', e => {
  if (e.target.dataset.bk !== undefined) { const key = e.target.dataset.bk, s = cache.get(key)?.sug?.[e.target.dataset.i]; if (!s) return; let n = 0;
    for (const r of all()) { const hit = (r.books || []).filter(b => bkey(b) === key).sort((a, b) => b.start - a.start); for (const b of hit) r.text = r.text.slice(0, b.start) + cite(s) + r.text.slice(b.end); if (hit.length) n++; }
    recheck(); applyBooks(); draw(); lookup(); return toast(`${n}명의 기록을 ‘${cite(s)}’(으)로 바꾸었습니다. 점검 탭에서 고친 글을 복사하거나 엑셀로 내려받으세요.`); }
  const k = e.target.dataset.mb; if (!k) return; const v = [...document.querySelectorAll('[data-mi]')].find(x => x.dataset.mi === k).value; if (!E.checkIsbn(v)) return toast('ISBN 번호가 맞지 않습니다. 13자리(978·979) 또는 10자리를 다시 확인하세요.'); cache.set(k, { status: 'manual', isbn: E.validIsbn(v) }); applyBooks(); drawBooks(); draw(); });
$('bbad').onchange = drawBooks; $('rerun').onclick = () => lookup(true);
$('auto').checked = keys.auto; $('auto').onchange = () => { keys.auto = $('auto').checked; save(); if (keys.auto) lookup(); };
for (const [i, k] of [['kkey', 'kakao'], ['gkey', 'google']]) { $(i).value = keys[k]; $(i).addEventListener('paste', () => setTimeout(() => $(i).blur(), 0)); $(i).onchange = () => { keys[k] = $(i).value.trim(); save(); keyAsk(); lookup(true); }; }
$('lib').onclick = () => $('libf').click(); $('libf').onchange = async e => { const x = e.target.files[0]; if (!x) return; try { const o = await readAny(x); lib = o.tables.flatMap(t => E.tableToBooks(t.rows)); libRaw = lib.length ? [] : E.linesToBooks(o.lines); $('toast').textContent = ''; const n = lib.length + libRaw.length; $('libn').textContent = n ? `소장도서 ${n.toLocaleString()}권을 읽었습니다.` : '‘서명(자료명)’과 ‘저자’ 또는 ‘ISBN’ 열을 찾지 못했습니다. 엑셀 목록을 권합니다.'; lookup(true); } catch (er) { $('toast').textContent = ''; $('libn').textContent = errMsg(er); } e.target.value = ''; };

// 휴대폰: 아이폰은 accept 에 모르는 확장자(HWP)가 있으면 파일을 고르지 못하게 하므로 뺀다
const phone = matchMedia('(pointer: coarse)').matches; $('phone').hidden = !phone;
if (phone) for (const i of ['file', 'libf', 'ckfile', 'rfile']) $(i).removeAttribute('accept');
const inapp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(navigator.userAgent); $('inapp').hidden = !inapp;
if (/KAKAOTALK/i.test(navigator.userAgent)) { $('openout').hidden = false; $('openout').href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); }
$('pick').onclick = () => $('file').click(); $('file').onchange = e => { const l = [...e.target.files]; e.target.value = ''; take(l); };
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('on'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('on'); }); addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('on'); route([...e.dataTransfer.files]); });
addEventListener('paste', e => { const l = [...(e.clipboardData?.files || [])]; if (l.length) { e.preventDefault(); route(l); } });
function route(l) { if (!l.length) return; if (!$('t-rules').hidden) return importCk(l); if ($('t-check').hidden) document.querySelector('[data-t=check]').click(); take(l); }
$('parea').innerHTML = E.AREAS.map(a => `<option value="${a}">${E.AREA_NAME[a]}</option>`).join('');
$('starf').onsubmit = e => {
  e.preventDefault(); const q = nfc($('starq').value).trim(), z = E.squash(q); if (!q) return $('starq').focus();
  if (all().some(r => E.squash(r.name || '').length > 1 && z.includes(E.squash(r.name))) || /\d{6}-?\d{7}|01\d-?\d{3,4}-?\d{4}/.test(z)) return toast('학생 성명이나 개인정보가 들어 있어 검색하지 않았습니다. 빼고 다시 찾아 주세요.', 6000);
  const a = document.createElement('a'); a.href = starUrl(q); a.target = '_blank'; a.rel = 'noopener noreferrer'; a.click();
};
$('paste').onclick = () => { $('pastebox').hidden = !$('pastebox').hidden; if (!$('pastebox').hidden) $('ptext').focus(); };
$('pgo').onclick = () => { const text = nfc($('ptext').value.trim()); if (!text) return; const f = { id: ++seq, name: '붙여넣은 글', tables: [], records: [{ grade: '', cls: '', no: '', name: '', term: '', subject: '', area: $('parea').value, text, where: '붙여넣은 글', exact: true }] }; finish(f); files.push(f); run(); $('ptext').value = ''; };
$('sample').onclick = () => {
  const s = [['번호', '성명', '과목', '세부능력 및 특기사항'], ['1', '가나다', '공통국어1', '비유와 상징을 활용한 시 창작 활동에서 자신의 경험을 바탕으로 일상의 소재를 새롭게 해석함.  모둠 토의에서 다른 의견을 경청하고 근거를 들어 조율하는 태도가 돋보임.'], ['2', '라마바', '공통영어1', '토익 900점을 받을 만큼 뛰어난 실력을 갖추고 있으며 유튜브 영상을 활용하여 발표하였다. 의사인 아버지의 영향으로 의학 기사를 꾸준히 읽음.'], ['3', '사아자', '통합과학1', '산과 염기의 성질을 탐구하는 실험에서 변인을 정확히 통제함. 라마바 학생은 결과를 그래프로 정리하여 발표함.★']];
  const b = [['번호', '성명', '과목', '독서활동 상황'], ['1', '가나다', '공통국어1', '데미안(헤르만 헤세), 아몬드(손원평)'], ['2', '라마바', '통합과학1', '이기적 유전자(리처드 도킨스), 총, 균, 쇠(재레드 다이아몬드), 과학동아(동아사이언스)'], ['3', '사아자', '통합사회1', '정의란 무엇인가(마이클 센델), 책 읽기를 매우 좋아함']];
  const f = { id: ++seq, name: '가상 학생 예시', tables: [{ name: '세특', rows: s }, { name: '독서', rows: b }] }; build(f); files.push(f); run(); };
function wipe() { runId++; ckFilter = null; ckDone.clear(); ocrW?.terminate(); ocrW = null; files = []; prog = null; cache.clear(); $('fq').value = $('ptext').value = $('starq').value = ''; for (const i of ['list', 'chips', 'files', 'btable', 'bookbar', 'bprog', 'farea', 'fname', 'garea', 'gsubj', 'gitem', 'ckbox']) $(i).innerHTML = ''; $('gsplit').value = ''; $('sum').textContent = ''; $('result').hidden = true; }
/* 올린 자료는 그대로 두고 점검만 다시 한다. 찾지 못한 책은 다시 검색하고, 확인된 책은 다시 묻지 않는다 */
const nBad = () => all().filter(r => r.findings.length).length, touched = () => all().filter(r => r.text !== r.orig || r.done.size).length + ckDone.size;
async function again(msg) {
  const a = nBad(); for (const [k, c] of cache) if (!['ok', 'manual'].includes(c.status)) cache.delete(k);
  toast('다시 점검하고 있습니다…', 6e5); const n = files.length; try { await run(); } finally { $('toast').textContent = ''; } if (!files.length || n !== files.length) return; const b = nBad(); toast(`${msg} 살펴볼 기록 ${a.toLocaleString()}건 → ${b.toLocaleString()}건`, 6000);
}
$('again').onclick = () => {
  for (const el of document.querySelectorAll('#list textarea[data-a=ta]')) { const r = all().find(x => x.id == el.closest('[data-r]').dataset.r); if (r) r.text = nfc(el.value); } // 쓰던 글을 잃지 않는다
  again('올린 자료를 다시 점검했습니다.');
};
$('reset').onclick = () => {
  if (!confirm('앱에서 고쳐 쓴 글과 ‘확인함’ 표시를 모두 없애고, 처음 올린 상태로 다시 점검할까요?\n올린 파일은 그대로 남습니다.')) return;
  for (const r of all()) { r.text = r.orig; r.done.clear(); r.edit = false; } ckDone.clear(); again('처음 올린 상태로 되돌려 점검했습니다.');
};
$('wipe').onclick = () => { wipe(); toast('올린 자료를 모두 지웠습니다. 내려받은 원본 파일은 따로 지워 주세요.'); };
$('list').addEventListener('change', () => setTimeout(() => { $('reset').hidden = !touched(); })); $('ckbox').addEventListener('change', () => setTimeout(() => { $('reset').hidden = !touched(); }));
let idle = Date.now(); for (const ev of ['pointerdown', 'keydown', 'scroll', 'pointermove']) addEventListener(ev, () => idle = Date.now(), { passive: true }); setInterval(() => { if (files.length && Date.now() - idle > 18e5) { wipe(); toast('30분 동안 사용하지 않아 자료를 지웠습니다.'); } }, 3e4);
$('print').onclick = () => { shown = 1e9; draw(); print(); shown = 40; draw(); };
const idCols = r => [r.hr || r.grade, r.cls, r.no, $('mask').checked ? E.maskName(r.name) : r.name], ID = ['학년', '반', '번호', '성명'], IW = [5, 5, 5, 8];
/* 내려받는 모든 엑셀이 같은 색을 쓴다: 1 수정 필요(노랑), 2 확인 필요(주황), 3 띄어쓰기 두 칸(밑줄) */
const KIND = ['', '수정 필요', '확인 필요', '띄어쓰기 두 칸'], kindOf = f => f.name === '띄어쓰기 중복' ? 3 : f.sev === 'error' ? 1 : 2;
const fixOf = f => f.sug?.[0] ? cite(f.sug[0]) : f.name === '띄어쓰기 중복' ? '한 칸으로 수정' : f.alt || f.fix || '';
const INK = ['', 'err', 'chk', 'gap'], inks = fs => fs.filter(f => f.end > f.start).map(f => [f.start, f.end, INK[kindOf(f)]]);
/** 기록 하나의 지적을 짧은 글로: [수정 필요] "표현" : 까닭 → 고칠 말 */
function notesOf(r, fs) {
  const banned = new Set(cfg.rules.filter(x => x.sev === 'error').map(x => x.name));
  const notes = fs.map(f => { const fix = fixOf(f); return Note.line(f, { kind: kindOf(f), fix: fix && !(fix === f.q) ? fix.trim() : '', near: f.end > f.start && !f.q.trim() ? r.text.slice(Math.max(0, f.start - 6), f.end + 6).replace(/\n/g, ' ').trim() : '', banned: banned.has(f.name), noun: Context.toNoun, hide: hideNames }); });
  // 다른 학생과 같은 문장이 여럿이면 한 줄로 묶는다
  const dup = fs.map((f, i) => f.name === '학생 간 같은 내용' ? i : -1).filter(i => i >= 0); if (dup.length > 1) { const z = Note.many(dup.map(i => fs[i]), kindOf(fs[dup[0]]), hideNames); dup.forEach(i => notes[i] = z); }
  return notes;
}
/** 원본 파일에서의 자리: 시트가 여럿이면 시트 이름과 함께 칸 이름(F11)으로 */
function spot(r) {
  if (!r.tb?.geo || !r.parts?.length) return r.where; const f = files.find(x => x.tables?.includes(r.tb));
  return (f?.tables.length > 1 ? `${r.tb.name}\n` : '') + [...new Set(r.parts.map(p => Report.at(p.r, p.c)))].join(', ');
}
/* 골라 받기: 영역·과목·점검 항목 중 고른 것만 담는다. scope 가 없으면 전부 */
const openF = r => r.findings.filter(f => !r.done.has(fk(f)));
const inScope = (r, s) => !s || ((!s.area || r.area === s.area) && (!s.subject || r.subject === s.subject)), pickOf = s => s?.item ? r => openF(r).filter(f => f.name === s.item) : openF;
const scopeNow = () => ({ area: $('garea').value, subject: $('gsubj').value, item: $('gitem').value, split: $('gsplit').value });
function drawScope() {
  const s = scopeNow(), cnt = (rs, key) => { const m = new Map(); for (const r of rs) for (const k of key(r)) if (k) m.set(k, (m.get(k) || 0) + 1); return m; }, fill = (id, first, m, name = k => k) => { const l = [...m], v = $(id).value; $(id).innerHTML = `<option value="">${first}</option>` + l.map(([k, c]) => `<option value="${h(k)}">${h(name(k))} (${c})</option>`).join(''); $(id).value = m.has(v) ? v : ''; };
  const bad = all().filter(r => openF(r).length), a = cnt(bad, r => [r.area]);
  fill('garea', '모든 영역', new Map(E.AREAS.filter(k => a.has(k)).map(k => [k, a.get(k)])), k => E.AREA_NAME[k]); s.area = $('garea').value;
  fill('gsubj', '모든 과목', cnt(bad.filter(r => !s.area || r.area === s.area), r => [r.subject])); s.subject = $('gsubj').value;
  fill('gitem', '모든 점검 항목', new Map([...cnt(bad.filter(r => inScope(r, s)), r => new Set(openF(r).map(f => f.name)))].sort((x, y) => y[1] - x[1])));
}
/** 고른 기준대로 시트를 나눈다. 시트 이름에 쓸 수 없는 글자는 빼고, 겹치면 번호를 붙인다 */
function splitLists(rs, s) {
  const pick = pickOf(s); if (!s?.split) return [editList(rs, pick)];
  const g = new Map(), put = (k, r) => (g.get(k) || g.set(k, new Set()).get(k)).add(r), used = new Set();
  for (const r of rs) for (const f of pick(r)) put(s.split === 'item' ? f.name : s.split === 'subject' && r.subject || E.AREA_NAME[r.area], r);
  return [...g].map(([k, v]) => { const b = k.replace(/[\\/?*[\]:']/g, ' ').trim().slice(0, 26) || '기타'; let n = b, i = 2; while (used.has(n.toLowerCase())) n = `${b} (${i++})`; used.add(n.toLowerCase()); return { ...editList([...v], s.split === 'item' ? r => pick(r).filter(f => f.name === k) : pick), name: n }; });
}
/** 수정할 항목: 학생 글 하나에 한 줄. 전체 글에서 고칠 글자만 굵은 색 글자로 보인다 */
function editList(rs, pick = openF) {
  const rows = []; for (const r of rs) {
    const fs = pick(r).sort((a, b) => a.start - b.start || a.end - b.end); if (!fs.length) continue;
    const notes = [...new Set(notesOf(r, fs))].map((x, i, l) => l.length > 1 ? `${i + 1}. ${x}` : x), n = fs.filter(f => kindOf(f) === 1).length, m = fs.length - n, text = hideNames(r.text), note = notes.join('\n'), tags = [];
    for (const z of note.matchAll(/^(?:\d+\. )?(\[(수정|확인) 필요\])/gm)) { const e = z.index + z[0].length; tags.push([e - z[1].length, e, z[2] === '수정' ? 'err' : 'chk']); }
    rows.push({ kind: n ? 1 : 2, marks: { 9: text.length === r.text.length ? inks(fs) : [], 10: tags }, v: [...idCols(r), when(r), E.AREA_NAME[r.area], r.subject, spot(r), [n && `수정 ${n}곳`, m && `확인 ${m}곳`].filter(Boolean).join('\n'), text.trim() ? text : '(비어 있음)', note, r.file, [...new Set(fs.map(f => f.basis).filter(Boolean))].join('\n')] });
  }
  return { name: '수정할 항목', head: [...ID, '학기', '영역', '과목', '원본 위치', '고칠 곳', '전체 글 (빨강: 수정 필요, 주황: 확인 필요, 밑줄: 띄어쓰기)', '고칠 내용', '파일', '근거'], widths: [...IW, 8, 14, 11, 12, 10, 80, 60, 18, 30], center: [0, 1, 2, 3, 4, 5, 6, 7, 8], tint: [8, 8], rows };
}
/* 파일 이름은 영문으로: 맥에서 받은 한글 이름은 다른 기기에서 자음·모음이 풀려 보인다 */
const dated = n => { const d = new Date(), z = x => String(x).padStart(2, '0'); return `${n}_${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}_${z(d.getHours())}${z(d.getMinutes())}.xlsx`; };
function saveXlsx(u8, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([u8], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); }
function bookRows(s) {
  const o = []; for (const r of all()) if (inScope(r, s)) for (const f of pickOf(s)(r)) if (f.isbn) { const [s, ...more] = f.sug; o.push({ kind: kindOf(f), marks: { 8: [[0, f.q.length, INK[kindOf(f)]]] }, v: [...idCols(r), when(r), r.subject, KIND[kindOf(f)], f.name, f.q, s ? cite(s) : '', s?.title, s?.author, s?.publisher, s?.isbn, more.map(cite).join(' / '), f.msg, r.file, r.where] }); } return o; }
const bookList = s => ({ name: '도서 수정', head: [...ID, '학기', '과목', '구분', '결과', '지금 적힌 책', '바꿀 표기(확인 후 사용)', '원래 도서명', '원래 저자', '출판사', 'ISBN', '비슷한 다른 책', '설명', '파일', '위치'], widths: [...IW, 8, 12, 11, 12, 34, 34, 28, 18, 14, 16, 34, 44, 18, 12], center: [0, 1, 2, 3, 4, 5, 6, 7], tint: [6, 9], rows: bookRows(s) });
const NONE = '고른 범위에는 고칠 것이 없습니다.';
function saveList(s) {
  const rs = all().filter(r => inScope(r, s)), lists = splitLists(rs, s), bk = bookList(s); if (s && !lists.some(l => l.rows.length)) return toast(NONE);
  if (!s || bk.rows.length) lists.push(bk);
  if (!s && cfg.format.must) lists.push({ name: '필수 점검표', head: ['구분', '점검 내용', '결과'], widths: [16, 80, 26], center: [0, 2], tint: [2, 2], rows: mustItems().map(it => { const z = mustState(it); return { kind: z.n ? 1 : 0, v: [it.zone, it.text, z.label] }; }) });
  if (!s && cfg.school.checklist.length) lists.push({ name: '학교 체크리스트', head: ['항목', '영역', '점검 방법', '기준', '결과', '직접 확인함'], widths: [60, 22, 18, 24, 34, 12], center: [1, 2, 5], tint: [4, 4], rows: ckItems().map(it => { const z = ckState(it); return { kind: z.cls === 'bad' ? 1 : z.cls === 'chk' ? 2 : 0, v: [it.text, it.area ? E.AREA_NAME[it.area] : '전체', Checklist.TYPES[it.type], it.value, z.label + (z.note ? ` (${z.note})` : ''), it.type === 'manual' && ckDone.has(it.id) ? 'O' : ''] }; }) });
  const own = rs.filter(r => r.text !== r.orig && (!s?.item || pickOf(s)(r).length)); if (!s || own.length) lists.push({ name: '고친 글', head: [...ID, '영역', '과목', '학기', '고친 글(나이스에 붙여넣기)', '원래 글', 'Byte'], widths: [...IW, 18, 12, 6, 80, 80, 8], center: [0, 1, 2, 3, 4, 5, 6, 9], rows: own.map(r => ({ kind: 0, v: [...idCols(r), E.AREA_NAME[r.area], r.subject, past(r) ? when(r) : r.term, r.text, r.orig, E.bytes(r.text)] })) });
  saveXlsx(Report.build([], lists, x => x, fflate), dated(s ? 'saenggibu_edit_list_part' : 'saenggibu_edit_list')); toast('내려받았습니다. ‘확인함’으로 표시한 항목은 뺐습니다. 학생 자료이니 다 쓴 뒤 지워 주세요.');
}
$('xls').onclick = () => saveList();
/** 나이스 양식 그대로의 점검표. 원래 글을 기준으로 점검해 색칠하고, 오른쪽 칸에 짧은 사유와 수정안을 적는다 */
function saveForm(s) {
  const every = all(), pick = pickOf(s), now = new Map(every.map(r => [r, r.text])), items = new Map(), made = new Map();
  for (const r of every) r.text = r.orig; recheck(); applyBooks();
  try {
    const rs = every.filter(r => inScope(r, s) && (!s?.item || pick(r).length)), inn = new Set(rs), part1 = new Set(every.filter(r => !inn.has(r)).flatMap(r => [r.tb, ...(r.parts || []).map(p => p.tb)])); // part1: 일부만 담는 시트
    if (s && !rs.some(r => pick(r).length)) return toast(NONE);
    // 엑셀이 아닌 자료는 같은 모양의 표를 새로 만들어 담는다
    const own = r => !!r.tb?.geo && !!r.parts?.length, loose = new Map(); for (const r of rs) if (!own(r)) { const t = Report.NAME[r.area] || (r.person ? '인적사항' : E.AREA_NAME[r.area]), k = r.file + '|' + t; loose.has(k) ? loose.get(k)[1].push(r) : loose.set(k, [t, [r]]); }
    for (const [t, g] of loose.values()) { const x = Note.sheet(g, t, E.AREA_NAME, Report.lines); x.table.heads = x.heads; for (const [r, p] of x.where) made.set(r, [x.table, p]); }
    for (const r of rs) {
      const mk = made.get(r), ps = mk ? [mk[1]] : r.parts, fs = pick(r), fixed = now.get(r) !== r.orig, home = ps[!mk && r.hope && ps.length > 1 ? 1 : 0];
      const part = f => ps.find(p => f.end > f.start && f.start < p.at + p.len && f.end > p.at) || home;
      const notes = notesOf(r, fs);
      if (fixed) notes.push(`[앱에서 고친 글] ${hideNames(now.get(r))}`);
      const marks = inks(fs); // 쪽이 나뉜 글은 걸린 쪽에만 색칠한다
      for (const p of ps) { const mine = fs.map((f, i) => [f, notes[i]]).filter(([f]) => part(f) === p), tb = mk ? mk[0] : p.tb || r.tb; if (!items.has(tb)) items.set(tb, { table: tb, heads: tb.heads, area: r.person ? '' : r.area, items: [], only: !mk && part1.has(tb) }); items.get(tb).items.push({ parts: [p], kind: Math.min(9, ...mine.map(([f]) => Math.min(2, kindOf(f)))) % 9, marks, note: [...new Set([...mine.map(x => x[1]), ...(p === home ? notes.slice(fs.length) : [])])].join('\n') }); }
    }
    const one = new Set(every.map(r => r.name).filter(Boolean)), hide = s => { s = hideId(s); return !$('mask').checked ? s : one.has(s.trim()) ? E.maskName(s.trim()) : one.has(E.squash(s)) ? E.maskName(E.squash(s)) : hideNames(s); };
    saveXlsx(Report.build([...items.values()], [], hide, fflate), dated(s ? 'saenggibu_check_part' : 'saenggibu_check'));
    toast('나이스 양식에 점검 결과를 표시해 내려받았습니다. 학생 자료이니 다 쓴 뒤 지워 주세요.', 8000);
  } finally { for (const r of every) r.text = now.get(r); recheck(); applyBooks(); draw(); }
}
$('rep').onclick = () => saveForm(); $('grep').onclick = () => saveForm(scopeNow()); $('gxls').onclick = () => saveList(scopeNow());
$('gbox').ontoggle = $('garea').onchange = $('gsubj').onchange = $('gitem').onchange = drawScope;
/** 사진·PDF에서 읽은 결과를 엑셀로. 고쳐 쓴 글이 있으면 고친 글을 담는다 */
function saveConverted(f) {
  const rows = f.records.map(r => ({ kind: r.low ? 2 : 0, v: [r.grade, r.cls, r.no, $('mask').checked ? E.maskName(r.name) : r.name, E.AREA_NAME[r.area], r.subject, r.term, r.text, r.low ? '글자 인식 불확실: 원본 확인' : '', r.where] }));
  saveXlsx(Report.build([], [{ name: '변환한 자료', head: ['학년', '반', '번호', '성명', '영역', '과목', '학기', '특기사항', '비고', '위치'], widths: [6, 6, 6, 10, 20, 12, 6, 90, 26, 14], center: [0, 1, 2, 3, 4, 5, 6], tint: [8, 8], rows }], x => x, fflate), dated('saenggibu_converted')); toast('읽은 결과를 엑셀로 내려받았습니다. 학생 자료이니 다 쓴 뒤 지워 주세요.');
}
$('files').addEventListener('click', e => { const f = files.find(x => x.id == e.target.dataset.conv); if (f) saveConverted(f); });
$('bxls').onclick = () => { if (!bookRows().length) return toast('고칠 도서가 없습니다.'); saveXlsx(Report.build([], [bookList()], x => x, fflate), dated('saenggibu_books')); };

/* ---------- 학교 체크리스트 ---------- */
const ckItems = () => cfg.school.checklist.filter(x => x.on !== false);
const EXACT = ['글자수', '띄어쓰기', '문장부호'];
function ckState(it) {
  if (it.type === 'manual') return { label: ckDone.has(it.id) ? '확인함' : '선생님이 직접 확인', cls: ckDone.has(it.id) ? 'ok' : 'chk' };
  const rs = all().filter(r => r.text && (!it.area || r.area === it.area)), nm = Checklist.names(it);
  if (it.type === 'link' ? !nm.length : !it.value) return { label: '점검할 기준이 비어 있음', cls: 'chk' };
  if (it.type === 'link' && nm.every(n => cfg.rules.some(r => r.name === n && r.on === false))) return { label: '연결된 점검항목이 꺼져 있음', cls: 'chk' };
  if (it.type === 'link' && it.value.trim() === '독서·ISBN' ? !rs.some(r => r.area === '독서') : !rs.length) return { label: '올린 자료에 해당 기록 없음', cls: 'chk' };
  let n = 0; const who = new Set(); for (const r of all()) { const k = r.findings.filter(f => Checklist.hits(it, r, f)).length; if (k) { n += k; who.add(E.person(r)); } }
  const blind = ['max', 'min'].includes(it.type) || it.value.split(',').some(x => EXACT.includes(x.trim())) ? rs.filter(r => !r.exact).length : 0;
  return { label: n ? `${n.toLocaleString()}건 (${who.size}명)` : blind === rs.length && blind ? '확인하지 못함' : '걸린 것 없음', cls: n ? 'bad' : blind ? 'chk' : 'ok', n, note: [blind ? 'PDF·그림은 글자수·띄어쓰기를 볼 수 없음' : '', it.type === 'link' && it.value.includes('문맥') ? '자주 나오는 오류만 봅니다. 한 번 읽어 보세요' : ''].filter(Boolean).join(', ') };
}
/** 올린 자료에 있는 영역의 항목만 보여 준다 */
const mustItems = () => Must.ITEMS.filter(it => all().some(r => it.areas ? it.areas.includes(r.area) : r.text && !r.person));
function mustState(it) {
  let n = 0; const who = new Set(); for (const r of all()) { const k = r.findings.filter(f => f.must?.includes(it.id)).length; if (k) { n += k; who.add(E.person(r)); } }
  return { label: n ? `${n.toLocaleString()}건 (${who.size}명)` : '걸린 것 없음', cls: n ? 'bad' : 'ok', n };
}
function mustHtml() {
  if (!cfg.format.must || !mustItems().length) return ''; const st = mustItems().map(it => [it, mustState(it)]).sort((a, b) => !!b[1].n - !!a[1].n), bad = st.filter(x => x[1].n).length;
  return `<details class="guide" data-box="must" ${$('ckbox').querySelector('[data-box=must]')?.open === false ? '' : 'open'}><summary>필수 점검표 (${st.length}개 가운데 고칠 항목 ${bad}개)</summary><p class="sub" style="margin-top:8px">올린 자료에서 앱이 점검한 항목입니다. 걸린 것을 위에 모았습니다.</p>${ckFilter?.must ? `<p style="margin-top:8px"><b>‘${h(ckFilter.text)}’</b>에 걸린 것만 보고 있습니다. <button data-ckall>모두 보기</button></p>` : ''}<div class="scroll must" style="margin-top:8px"><table><thead><tr><th>결과</th><th>구분</th><th>점검 내용</th></tr></thead><tbody>${st.map(([it, z]) => `<tr><td>${z.n ? `<button class="st-bad" data-ckf="${it.id}">${z.label} 보기</button>` : `<span class="st-ok">${z.label}</span>`}</td><td>${h(it.zone)}</td><td>${h(it.text)}${it.note ? `<div class="sub">${h(it.note)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div></details>`;
}
function drawCkBox() {
  const its = ckItems(); if (!its.length) { $('ckbox').innerHTML = mustHtml() + '<p class="sub">학교 체크리스트를 넣으면 항목별 결과가 여기에 나옵니다. <button class="link" data-ckgo>체크리스트 넣기</button></p>'; return; }
  const open = $('ckbox').querySelector('[data-box=own]')?.open ?? true;
  $('ckbox').innerHTML = mustHtml() + `<details class="guide" data-box="own" ${open ? 'open' : ''}><summary>학교 체크리스트 결과 (${its.length}개 항목)</summary>${ckFilter && !ckFilter.must ? `<p style="margin-top:8px"><b>‘${h(ckFilter.text)}’</b>에 걸린 것만 보고 있습니다. <button data-ckall>모두 보기</button></p>` : ''}<div class="scroll" style="margin-top:8px"><table><thead><tr><th>결과</th><th>항목</th><th>영역</th></tr></thead><tbody>${its.map(it => { const z = ckState(it); return `<tr><td>${it.type === 'manual' ? `<label class="st-${z.cls}"><input type="checkbox" data-ckd="${it.id}" ${ckDone.has(it.id) ? 'checked' : ''}> ${z.label}</label>` : z.n ? `<button class="st-bad" data-ckf="${it.id}">${z.label} 보기</button>` : `<span class="st-${z.cls}">${z.label}</span>`}${z.note ? `<div class="sub">${z.note}</div>` : ''}</td><td>${h(it.text)}</td><td>${it.area ? h(E.AREA_NAME[it.area]) : '전체'}</td></tr>`; }).join('')}</tbody></table></div></details>`;
}
$('ckbox').addEventListener('click', e => { const d = e.target.dataset; if (d.ckgo !== undefined) { document.querySelector('[data-t=rules]').click(); scrollTo(0, 0); }
  if (d.ckf) { ckFilter = Must.ITEMS.concat(cfg.school.checklist).find(x => x.id === d.ckf); on = new Set(ORDER); $('farea').value = $('fname').value = $('fq').value = ''; draw(true); $('chips').scrollIntoView({ block: 'start' }); } if (d.ckall !== undefined) { ckFilter = null; draw(true); }
  if (d.ckd) { ckDone.has(d.ckd) ? ckDone.delete(d.ckd) : ckDone.add(d.ckd); drawCkBox(); } });
const VHINT = { ban: '최고, 천재적', must: '협력', replace: '학생자치회 → 학생회', max: '300', min: '150', link: '글자수, 띄어쓰기' };
function drawCk() {
  const L = cfg.school.checklist, bad = it => it.type !== 'manual' && (it.type === 'link' ? !Checklist.names(it).length : it.type === 'replace' ? !/\S\s*(→|->|=>)\s*\S/.test(it.value) : /max|min/.test(it.type) ? !(+it.value > 0) : !it.value.trim());
  $('ckn').textContent = L.length ? `${L.length}개 항목: 앱이 점검 ${L.filter(x => x.type !== 'manual' && !bad(x)).length}개, 선생님이 직접 확인 ${L.filter(x => x.type === 'manual').length}개` : '';
  $('ckempty').hidden = !!L.length; $('ckwrap').hidden = !L.length;
  $('cktab').innerHTML = L.map((it, i) => `<tr data-ci="${i}"><td><input type="checkbox" data-ck="on" aria-label="사용" ${it.on === false ? '' : 'checked'}></td><td><textarea data-ck="text" id="ckt-${i}" rows="2" aria-label="항목">${h(it.text)}</textarea></td><td><select data-ck="area" aria-label="영역"><option value="">전체</option>${E.AREAS.slice(0, -1).map(a => `<option value="${a}" ${it.area === a ? 'selected' : ''}>${E.AREA_NAME[a]}</option>`).join('')}</select></td><td><select data-ck="type" aria-label="점검 방법">${Object.entries(Checklist.TYPES).map(([k, v]) => `<option value="${k}" ${it.type === k ? 'selected' : ''}>${v}</option>`).join('')}</select>${it.type === 'manual' ? '' : `<input type="text" data-ck="value" aria-label="기준" placeholder="예: ${VHINT[it.type]}" ${it.type === 'link' ? 'list="cktopics"' : ''} value="${h(it.value)}" style="margin-top:4px;width:100%">`}${bad(it) ? '<div class="st-chk">기준을 적어 주세요.</div>' : ''}</td><td><button data-ckx="${i}">삭제</button></td></tr>`).join('');
}
const ckSave = () => { save(); drawCk(); if (files.length) { ckFilter = null; recheck(); applyBooks(); draw(true); } };
$('cktab').addEventListener('change', e => { const k = e.target.dataset.ck, it = cfg.school.checklist[e.target.closest('tr')?.dataset.ci]; if (!k || !it) return; it[k] = k === 'on' ? e.target.checked : e.target.value; if (k === 'type') it.value = Checklist.interpret(it.text).type === it.type ? Checklist.interpret(it.text).value : ''; ckSave(); });
$('cktab').addEventListener('click', e => { const i = e.target.dataset.ckx; if (i !== undefined) { cfg.school.checklist.splice(+i, 1); ckSave(); } });
$('ckadd').onclick = () => { cfg.school.checklist.push(...Checklist.valid([{ text: '새 항목', type: 'ban', value: '' }])); ckSave(); const t = $('ckt-' + (cfg.school.checklist.length - 1)); t.focus(); t.select(); };
let clr = 0; $('ckclear').onclick = () => { if (Date.now() - clr > 5000) { clr = Date.now(); return toast('한 번 더 누르면 체크리스트를 모두 지웁니다.'); } clr = 0; cfg.school.checklist = []; ckSave(); toast('체크리스트를 비웠습니다.'); };
async function importCk(list) {
  const msg = [], have = new Set(cfg.school.checklist.map(x => x.area + E.squash(x.text))); toast('체크리스트를 읽고 있습니다…', 6e5);
  for (const x of list) { try { const o = await readAny(x, true), it = Checklist.valid(Checklist.extract({ tables: o.tables.map(t => t.rows), lines: o.lines })).filter(y => { const k = y.area + E.squash(y.text); return !have.has(k) && have.add(k); }); cfg.school.checklist.push(...it); msg.push(`${x.name || '그림'}: ${it.length ? `새 항목 ${it.length}개를 읽었습니다. 아래에서 영역과 점검 방법이 맞는지 확인해 주세요.` : '새로 넣을 점검 항목을 찾지 못했습니다.'}${o.ocr ? ' ' + ocrNote(o) : ''}`); } catch (e) { msg.push(`${x.name}: ${errMsg(e)}`); } }
  $('toast').textContent = ''; $('ckmsg').textContent = msg.join('\n'); $('ckmsg').hidden = false; ckSave();
}
$('ckpick').onclick = () => $('ckfile').click(); $('ckfile').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) importCk(l); };
$('cktopics').innerHTML = Checklist.TOPICS.map(t => `<option value="${h(t[0])}">`).join('');

/* ---------- 기준 ---------- */
const FMT = { ending: '명사형 어미 종결', context: '문맥·맞춤법(조사, 오탈자, 되풀이, 앞뒤 호응)', spacing: '띄어쓰기·문장부호', special: '특수문자·문단 번호·괄호 짝', english: '영문 표기', duplicate: '학생 간 같은 내용(특기사항 전체가 똑같을 때만, 같은 영역끼리)', dupSentence: '문장 하나만 같아도 표시', must: '필수 점검표에 걸린 것은 모두 ‘수정 필요’로 표시', commonSum: '공통과목 1·2 합산 글자수', empty: '미입력' };
function drawRules() {
  const lv = cfg.limitsByLevel[cfg.level]; $('basis').textContent = `${cfg.version} 기재요령 · ${cfg.level}`; $('level').value = cfg.level; $('lvnote').textContent = `행동특성 ${cfg.limits['행동특성'] || '제한 없음'}${cfg.limits['행동특성'] ? '자' : ''}, 진로 ${cfg.limits['진로'] || '제한 없음'}${cfg.limits['진로'] ? '자' : ''} 등 ${cfg.version} 기재요령 ${lv.page}쪽 기준`;
  $('limnote').innerHTML = `<p class="sub">${cfg.version} ${cfg.level} 기재요령 ${lv.page}쪽 표의 값입니다. 0은 제한 없음입니다. 한글 1자는 3Byte, 영문·숫자·엔터는 1Byte로 셉니다.</p>`;
  drawCk();
  for (const k of ['identity', 'ban', 'allow']) $('s-' + k).value = cfg.school[k].join('\n'); $('s-replace').value = cfg.school.replace.map(x => x.join(' → ')).join('\n');
  $('lims').innerHTML = Object.entries(cfg.limits).map(([k, v]) => `<label>${E.AREA_NAME[k]}<input type="number" min="0" id="lim-${k}" value="${v}"></label>`).join('');
  $('fmts').innerHTML = Object.entries(FMT).map(([k, v]) => `<label style="justify-content:flex-start"><input type="checkbox" id="fmt-${k}" style="width:auto" ${cfg.format[k] ? 'checked' : ''}>${v}</label>`).join('');
  $('rtab').innerHTML = cfg.rules.map(r => `<tr><td><input type="checkbox" id="on-${r.id}" aria-label="${h(r.name)} 사용" ${r.on === false ? '' : 'checked'}></td><td><select id="sev-${r.id}" aria-label="표시">${['error', 'warn', 'info'].map(s => `<option value="${s}" ${r.sev === s ? 'selected' : ''}>${SEV[s]}</option>`).join('')}</select></td><td><span class="tag ${r.sev}">${h(r.name)}</span></td><td>${h(r.msg)}<div class="sub">${h(r.basis)}</div></td></tr>`).join('');
}
function readRules() {
  const ls = id => $(id).value.split('\n').map(x => x.trim()).filter(Boolean); for (const k of ['identity', 'ban', 'allow']) cfg.school[k] = ls('s-' + k); cfg.school.replace = ls('s-replace').map(x => x.split(/\s*(?:→|->|=>)\s*/)).filter(x => x.length === 2 && x[0] && x[1]);
  for (const k in cfg.limits) { const v = +$('lim-' + k).value; if (v >= 0) cfg.limits[k] = v; } for (const k in FMT) cfg.format[k] = $('fmt-' + k).checked; for (const r of cfg.rules) { r.on = $('on-' + r.id).checked; r.sev = $('sev-' + r.id).value; }
}
const applyRules = m => { save(); drawRules(); if (files.length) run(); toast(m); };
$('rsave').onclick = () => { readRules(); applyRules('저장했습니다.' + (files.length ? ' 새 기준으로 다시 점검했습니다.' : '')); };
$('rexp').onclick = () => { readRules(); save(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(pack(), null, 1)], { type: 'application/json' })); a.download = 'saenggibu_rules.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
$('rimp').onclick = () => $('rfile').click(); $('rfile').onchange = async e => { try { unpack(JSON.parse(await e.target.files[0].text())); applyRules('기준을 불러왔습니다.'); } catch { toast('점검기준 파일이 아닙니다.'); } e.target.value = ''; };
$('rreset').onclick = () => { unpack({ level: cfg.level, school: { checklist: cfg.school.checklist } }); applyRules('처음 값으로 되돌렸습니다. 학교 체크리스트는 그대로 두었습니다.'); };
$('level').onchange = e => { readRules(); const { school, format } = cfg; unpack({ level: e.target.value, school, format }); applyRules(`${cfg.level} 기준으로 바꾸었습니다.`); };
document.querySelector('nav').onclick = e => { const t = e.target.dataset.t; if (!t) return; document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b === e.target)); document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== 't-' + t); if (t === 'books') drawBooks(); };
drawRules();
function keyAsk() { $('keyask').hidden = !!keys.kakao; $('shkey').disabled = !keys.kakao; }
keyAsk(); $('keyhelp').open = !keys.kakao; $('gopriv').onclick = () => { document.querySelector('[data-t=priv]').click(); scrollTo(0, 0); }; $('gokey').onclick = () => { document.querySelector('[data-t=books]').click(); $('keyhelp').open = true; scrollTo(0, 0); };
$('guide').open = guideOpen; $('guide').ontoggle = () => { if (guideOpen !== $('guide').open) { guideOpen = $('guide').open; save(); } };
$('share').onclick = () => {
  readRules(); save(); const p = { ...pack(), id: Date.now() + '-' + Math.random().toString(36).slice(2) }; if ($('shkey').checked && keys.kakao) p.kakao = keys.kakao;
  const out = '<!DOCTYPE html>\n' + PAGE.replace(/(<script type="application\/json" id="preset">)[^<]*/, (_, a) => a + JSON.stringify(p).replace(/</g, '\\u003c'));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/html' })); a.download = 'saenggibu_check_app.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  toast(p.kakao ? '카카오 키가 들어 있습니다. 교내에서만 나누어 주세요.' : '나눠 줄 파일을 만들었습니다.');
};
}
