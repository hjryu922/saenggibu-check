{
const PAGE = document.documentElement.outerHTML; // 자료를 올리기 전의 앱 원본(나눠 줄 파일용)
const $ = id => document.getElementById(id), E = Engine, KEY = 'saenggibu-check-settings';
const h = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const clone = o => JSON.parse(JSON.stringify(o));
const SEV = { error: '기재 불가·오류', warn: '확인 필요', info: '형식·표기', school: '학교 기준', book: '독서·ISBN' }, ORDER = Object.keys(SEV);
let cfg, keys = { kakao: '', google: '', auto: true }, preset = null, guideOpen = true, files = [], lib = [], cache = new Map(), shown = 40, on = new Set(ORDER), seq = 0, runId = 0;
let tt; const toast = m => { $('toast').textContent = m; clearTimeout(tt); tt = setTimeout(() => $('toast').textContent = '', 4500); };

/* 설정 저장: 학생 자료는 절대 넣지 않는다 */
const pack = () => ({ v: 1, level: cfg.level, limits: cfg.limits, format: cfg.format, school: cfg.school, off: cfg.rules.filter(r => r.on === false).map(r => r.id), sev: Object.fromEntries(cfg.rules.map(r => [r.id, r.sev])) });
function unpack(o) {
  const strs = a => Array.isArray(a) ? a.filter(x => typeof x === 'string').slice(0, 2000) : [];
  cfg = clone(DEFAULTS);
  const set = lv => { cfg.level = lv; cfg.limits = { ...cfg.limitsByLevel[lv].values }; for (const x of cfg.rules) { const b = x.by?.[lv]; if (b === 'off') x.on = false; else if (b) x.sev = b; } };
  set(cfg.limitsByLevel[o.level] ? o.level : cfg.level);
  for (const k in cfg.limits) if (o.limits && Number.isFinite(+o.limits[k]) && o.limits[k] !== null && +o.limits[k] >= 0) cfg.limits[k] = +o.limits[k];
  for (const k in cfg.format) if (typeof o.format?.[k] === 'boolean') cfg.format[k] = o.format[k];
  for (const k of ['identity', 'ban', 'allow']) if (o.school?.[k]) cfg.school[k] = strs(o.school[k]);
  if (Array.isArray(o.school?.replace)) cfg.school.replace = o.school.replace.filter(x => Array.isArray(x) && x.every(y => typeof y === 'string'));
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
  const wb = ext === 'csv' ? XLSX.read(decode(u8), { type: 'string', raw: true }) : XLSX.read(u8, { type: 'array', codepage: 949 });
  return wb.SheetNames.map(n => ({ name: n, rows: XLSX.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: false, defval: '', blankrows: true }) }));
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
async function readPdf(u8) {
  const pdf = await pdfjsLib.getDocument({ data: u8, isEvalSupported: false, CMapReaderFactory: CMaps, useWorkerFetch: false, disableFontFace: true, useSystemFonts: false }).promise, lines = [];
  for (let p = 1; p <= pdf.numPages; p++) {
    const it = (await (await pdf.getPage(p)).getTextContent()).items.filter(i => i.str.trim()).map(i => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width, h: Math.abs(i.transform[3]) || 9 }));
    it.sort((a, b) => b.y - a.y || a.x - b.x); let ln = [];
    const push = () => { if (!ln.length) return; ln.sort((a, b) => a.x - b.x); let s = '', e = null; for (const i of ln) { if (e !== null && i.x - e > i.h * .2) s += ' '; s += i.s; e = i.x + i.w; } lines.push({ text: s, page: p }); ln = []; };
    for (const i of it) { if (ln.length && Math.abs(ln[0].y - i.y) > i.h * .5) push(); ln.push(i); } push();
  }
  await pdf.destroy(); return lines;
}
async function load(file) {
  const ext = file.name.split('.').pop().toLowerCase(), f = { id: ++seq, name: file.name, tables: [], records: [], note: '' };
  try {
    if (file.size > 1e8) throw Error('100MB보다 큰 파일은 나누어 올려 주세요.');
    if (ext === 'hwp') throw Error('HWP는 읽을 수 없습니다. 한글에서 ‘다른 이름으로 저장 → HWPX’로 바꾸거나 나이스에서 엑셀로 내려받아 주세요.');
    const u8 = new Uint8Array(await file.arrayBuffer());
    if (['xlsx', 'xls', 'csv', 'html', 'htm'].includes(ext)) f.tables = await readRows(u8, ext);
    else if (ext === 'hwpx' || ext === 'docx') { const d = readXmlDoc(u8, ext); f.tables = d.tables.map((rows, i) => ({ name: `표 ${i + 1}`, rows })); f.lines = d.lines; }
    else if (ext === 'pdf') { f.lines = await readPdf(u8); f.note = 'PDF는 줄바꿈이 섞여 글자수·띄어쓰기를 점검하지 않습니다. 정확한 점검은 나이스 엑셀을 쓰세요.'; if (!f.lines.length) throw Error('글자가 없는 PDF(스캔본)입니다. 나이스에서 엑셀로 내려받아 주세요.'); }
    else if (ext === 'txt') f.lines = decode(u8).split(/\r?\n/).map(text => ({ text, page: 1 }));
    else throw Error('지원하지 않는 형식입니다.');
    build(f);
  } catch (e) { f.err = /password|encrypt|암호/i.test(e.message) ? '암호가 걸린 파일입니다. 암호를 푼 뒤 올려 주세요.' : /[가-힣]/.test(e.message) ? e.message : '파일을 읽지 못했습니다. 손상되었거나 형식이 다를 수 있습니다.'; }
  files.push(f);
}
function build(f) {
  f.records = f.tables.flatMap(t => E.tableToRecords(t.rows, `${f.name} ${t.name}`).map(r => ({ ...r, where: `${t.name} ${r.where}` })));
  if (!f.records.length && f.lines?.length) f.records = E.linesToRecords(f.lines).records;
  finish(f);
}
function finish(f) { f.records.forEach(r => { r.id = ++seq; r.file = f.name; r.orig = r.text; r.done = new Set(); if (f.area) r.area = f.area; }); f.map = !f.records.length && f.tables.length > 0; }
const all = () => files.flatMap(f => f.records);

async function take(list) {
  $('sum').textContent = ''; toast('파일을 읽고 있습니다…'); await new Promise(r => setTimeout(r, 30));
  for (const x of list) await load(x); run();
}
function run() { E.checkAll(all(), cfg); drawFiles(); applyBooks(); draw(true); if (all().some(r => r.area === '독서')) lookup(); }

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
  pool.push(...lib); if (lib.length) use(E.matchBook(b, lib), '학교도서관 목록');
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
const label = r => { const n = $('mask').checked ? E.maskName(r.name) : r.name; return [r.grade && r.cls ? `${r.grade}-${r.cls}` : '', r.no && `${r.no}번`, n].filter(Boolean).join(' ') || r.where; };
const visF = r => r.findings.filter(f => on.has(f.sev) && (!$('fname').value || f.name === $('fname').value));
const hideNames = s => { if (!$('mask').checked) return s; for (const n of new Set(all().map(r => r.name))) if (n && n.length > 2) s = s.replaceAll(n, E.maskName(n)); return s; };
function paint(r, fs) {
  const T = r.text, cut = new Set([0, T.length]), xs = fs.filter(f => f.end > f.start); xs.forEach(f => { cut.add(f.start); cut.add(f.end); });
  const p = [...cut].sort((a, b) => a - b); let o = '';
  for (let i = 0; i < p.length - 1; i++) { const c = xs.filter(f => f.start <= p[i] && f.end >= p[i + 1]).sort((a, b) => ORDER.indexOf(a.sev) - ORDER.indexOf(b.sev) || (a.end - a.start) - (b.end - b.start)), t = h(T.slice(p[i], p[i + 1])); o += c.length ? `<mark class="${c[0].sev}" title="${h(c.map(x => x.name).join(', '))}">${t}</mark>` : t; }
  return hideNames(o);
}
const cite = s => `${s.title}(${s.author})`;
const sugHtml = (sug, start, key) => (sug || []).map((s, i) => `<div class="sug"><div><b>${h(cite(s))}</b><span class="sub">${h([s.publisher, 'ISBN ' + s.isbn].filter(Boolean).join(' · '))}</span></div><button class="noprint" ${key === undefined ? `data-a="book" data-st="${start}"` : `data-bk="${h(key)}"`} data-i="${i}">${key === undefined ? '이 표기로 바꾸기' : '모두 바꾸기'}</button></div>`).join('');
const fk = f => f.name + '|' + f.q;
function recHtml(r) {
  const fs = visF(r), lim = cfg.limits[E.limKey(r)] * 3, over = r.exact && lim && r.bytes > lim, fixable = r.findings.some(f => f.fix !== undefined && !f.ask);
  return `<article class="rec ${r.findings.length ? '' : 'ok'}" data-r="${r.id}"><div class="hd"><b>${h(label(r))}</b><span>${h(E.AREA_NAME[r.area])}${r.subject ? ' · ' + h(r.subject) : ''}${r.term ? ` · ${h(r.term.replace(/학기/, ''))}학기` : ''}</span><span class="sub">${h(r.where)}</span>${r.exact && r.text ? `<span class="cnt ${over ? 'over' : ''}">${r.bytes.toLocaleString()}${lim ? ' / ' + lim.toLocaleString() : ''} Byte</span>` : ''}</div>
  <div class="bd"><div class="tx">${r.text ? paint(r, fs) : '<span class="sub">(비어 있음)</span>'}</div><ul class="nt">${fs.length ? fs.map(f => `<li class="${f.sev} ${r.done.has(fk(f)) ? 'done' : ''}"><label><input type="checkbox" data-done="${h(fk(f))}" ${r.done.has(fk(f)) ? 'checked' : ''}> 확인함</label><span class="tag">${h(f.name)}</span> ${f.q ? `<q>${hideNames(h(f.q.length > 60 ? f.q.slice(0, 60) + '…' : f.q))}</q>` : ''}<div>${h(f.msg)}</div>${sugHtml(f.sug, f.start)}${f.basis ? `<small>${h(f.basis)}</small>` : ''}</li>`).join('') : '<li class="st-ok">이상 없음</li>'}</ul></div>
  <div class="ft row noprint">${r.edit ? '' : `<button data-a="edit">고쳐 쓰기</button>`}${fixable ? '<button data-a="fix">띄어쓰기·용어 자동 정리</button>' : ''}${r.text !== r.orig ? '<button class="pri" data-a="copy">고친 글 복사</button><button data-a="undo">원래대로</button>' : ''}${r.edit ? `<textarea data-a="ta" aria-label="고쳐 쓰기">${h(r.text)}</textarea><button class="pri" data-a="apply">다시 점검</button><button data-a="close">닫기</button>` : ''}</div></article>`;
}
function opts(el, first, list) { const v = el.value; el.innerHTML = `<option value="">${first}</option>` + list.map(x => `<option value="${h(x[0])}">${h(x[1])}</option>`).join(''); el.value = list.some(x => x[0] === v) ? v : ''; }
function draw(reset) {
  if (reset) shown = 40; const rs = all(); $('result').hidden = !rs.length; if (!rs.length) return;
  const n = Object.fromEntries(ORDER.map(s => [s, 0])), names = new Map(); rs.forEach(r => r.findings.forEach(f => { n[f.sev]++; names.set(f.name, (names.get(f.name) || 0) + 1); }));
  const bad = rs.filter(r => r.findings.length).length; $('sum').textContent = `기록 ${rs.length.toLocaleString()}건 중 ${bad.toLocaleString()}건에 살펴볼 곳이 있습니다`;
  $('chips').innerHTML = ORDER.map(s => `<button class="chip ${s}" data-s="${s}" aria-pressed="${on.has(s)}">${SEV[s]}<b>${n[s].toLocaleString()}</b></button>`).join('');
  opts($('farea'), '모든 영역', E.AREAS.filter(a => rs.some(r => r.area === a)).map(a => [a, E.AREA_NAME[a]])); opts($('fname'), '모든 점검 항목', [...names].sort((a, b) => b[1] - a[1]).map(([k, c]) => [k, `${k} (${c})`]));
  const q = $('fq').value.trim(), v = rs.filter(r => (!$('farea').value || r.area === $('farea').value) && (!q || [r.name, r.subject, r.no + '번', r.no].some(x => x && (x === q || (q.length > 1 && x.includes(q))))) && (visF(r).length || ($('fall').checked && !r.findings.length)));
  $('list').innerHTML = v.slice(0, shown).map(recHtml).join('') + (v.length > shown ? `<div class="row noprint" style="justify-content:center;margin-top:16px"><button id="more">더 보기 (${(v.length - shown).toLocaleString()}건 남음)</button></div>` : '') + (v.length ? '' : '<p class="block">조건에 맞는 기록이 없습니다.</p>');
}
function drawFiles() {
  $('files').innerHTML = !files.length ? '' : `<div class="scroll"><table><thead><tr><th>올린 파일</th><th>읽은 기록</th><th>영역</th><th></th></tr></thead><tbody>${files.map(f => `<tr><td>${h(f.name)}${f.err ? `<div class="st-bad">${h(f.err)}</div>` : ''}${f.note ? `<div class="sub">${h(f.note)}</div>` : ''}</td><td>${f.err ? '' : f.records.length + '건'}</td><td>${f.err ? '' : `<select data-fa="${f.id}" aria-label="영역 지정"><option value="">자동 구분</option>${E.AREAS.slice(0, -1).map(a => `<option value="${a}" ${f.area === a ? 'selected' : ''}>${E.AREA_NAME[a]}</option>`).join('')}</select>`}</td><td class="row">${f.tables.length ? `<button data-fm="${f.id}">열 지정</button>` : ''}<button data-fd="${f.id}">빼기</button></td></tr>${f.map ? `<tr><td colspan="4">${mapHtml(f)}</td></tr>` : ''}`).join('')}</tbody></table></div>`;
}
const COLS = [['', '사용 안 함'], ['번호', '번호'], ['성명', '성명'], ['학년', '학년'], ['반', '반'], ['과목', '과목'], ['영역', '영역'], ['학기', '학기'], ['내용', '점검할 내용']];
function mapHtml(f) {
  const t = f.tables.reduce((a, b) => b.rows.length > a.rows.length ? b : a), w = Math.min(20, Math.max(...t.rows.slice(0, 30).map(r => r.length), 1)); f.mt = t; f.mw = w;
  return `<p><b>열을 지정해 주세요.</b> 각 열이 무엇인지 고르면 이 서식을 바로 점검합니다. ‘점검할 내용’은 꼭 골라 주세요.</p><div class="scroll"><table><thead><tr>${[...Array(w)].map((_, i) => `<th><select data-mc="${i}" aria-label="${i + 1}열">${COLS.map(c => `<option value="${c[0]}">${c[1]}</option>`).join('')}</select></th>`).join('')}</tr></thead><tbody>${t.rows.filter(r => r.some(Boolean)).slice(0, 6).map(r => `<tr>${[...Array(w)].map((_, i) => `<td>${h(String(r[i] ?? '').slice(0, 40))}</td>`).join('')}</tr>`).join('')}</tbody></table></div><div class="row" style="margin-top:8px"><button class="pri" data-mg="${f.id}">이대로 점검</button></div>`;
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
  if (a === 'apply') r.text = el.querySelector('textarea').value; if (a === 'undo') r.text = r.orig;
  if (a === 'fix') r.text = E.applyFixes(r.text, r.findings.filter(f => !f.ask));
  if (a === 'book') { const f = r.findings.find(x => x.isbn && x.start == e.target.dataset.st), s = f?.sug[e.target.dataset.i]; if (!s) return; r.text = r.text.slice(0, f.start) + cite(s) + r.text.slice(f.end); r.edit = false; }
  if (['apply', 'undo', 'fix', 'book'].includes(a)) { E.checkAll(all(), cfg); applyBooks(); if (r.area === '독서') lookup(); }
  const y = el.getBoundingClientRect().top; draw(); drawBooks(); const n = document.querySelector(`[data-r="${r.id}"]`); if (n) scrollBy(0, n.getBoundingClientRect().top - y);
});
for (const i of ['farea', 'fname', 'fall', 'mask']) $(i).onchange = () => draw(true); $('fq').oninput = () => draw(true);
$('btable').addEventListener('click', e => {
  if (e.target.dataset.bk !== undefined) { const key = e.target.dataset.bk, s = cache.get(key)?.sug?.[e.target.dataset.i]; if (!s) return; let n = 0;
    for (const r of all()) { const hit = (r.books || []).filter(b => bkey(b) === key).sort((a, b) => b.start - a.start); for (const b of hit) r.text = r.text.slice(0, b.start) + cite(s) + r.text.slice(b.end); if (hit.length) n++; }
    E.checkAll(all(), cfg); applyBooks(); draw(); lookup(); return toast(`${n}명의 기록을 ‘${cite(s)}’(으)로 바꾸었습니다. 점검 탭에서 고친 글을 복사하거나 엑셀로 내려받으세요.`); }
  const k = e.target.dataset.mb; if (!k) return; const v = [...document.querySelectorAll('[data-mi]')].find(x => x.dataset.mi === k).value; if (!E.checkIsbn(v)) return toast('ISBN 번호가 맞지 않습니다. 13자리(978·979) 또는 10자리를 다시 확인하세요.'); cache.set(k, { status: 'manual', isbn: E.validIsbn(v) }); applyBooks(); drawBooks(); draw(); });
$('bbad').onchange = drawBooks; $('rerun').onclick = () => lookup(true);
$('auto').checked = keys.auto; $('auto').onchange = () => { keys.auto = $('auto').checked; save(); if (keys.auto) lookup(); };
for (const [i, k] of [['kkey', 'kakao'], ['gkey', 'google']]) { $(i).value = keys[k]; $(i).addEventListener('paste', () => setTimeout(() => $(i).blur(), 0)); $(i).onchange = () => { keys[k] = $(i).value.trim(); save(); keyAsk(); lookup(true); }; }
$('lib').onclick = () => $('libf').click(); $('libf').onchange = async e => { try { const x = e.target.files[0]; if (!x) return; lib = (await readRows(new Uint8Array(await x.arrayBuffer()), x.name.split('.').pop().toLowerCase())).flatMap(s => E.tableToBooks(s.rows)); $('libn').textContent = lib.length ? `소장도서 ${lib.length.toLocaleString()}권을 읽었습니다.` : '‘서명(자료명)’과 ‘저자’ 또는 ‘ISBN’ 열을 찾지 못했습니다.'; lookup(true); } catch { $('libn').textContent = '목록 파일을 읽지 못했습니다.'; } e.target.value = ''; };

$('pick').onclick = () => $('file').click(); $('file').onchange = e => { const l = [...e.target.files]; e.target.value = ''; take(l); };
addEventListener('dragover', e => { e.preventDefault(); $('drop').classList.add('on'); }); addEventListener('dragleave', e => { if (!e.relatedTarget) $('drop').classList.remove('on'); }); addEventListener('drop', e => { e.preventDefault(); $('drop').classList.remove('on'); if (e.dataTransfer.files.length) take([...e.dataTransfer.files]); });
$('parea').innerHTML = E.AREAS.map(a => `<option value="${a}">${E.AREA_NAME[a]}</option>`).join('');
$('paste').onclick = () => { $('pastebox').hidden = !$('pastebox').hidden; if (!$('pastebox').hidden) $('ptext').focus(); };
$('pgo').onclick = () => { const text = $('ptext').value.trim(); if (!text) return; const f = { id: ++seq, name: '붙여넣은 글', tables: [], records: [{ grade: '', cls: '', no: '', name: '', term: '', subject: '', area: $('parea').value, text, where: '붙여넣은 글', exact: true }] }; finish(f); files.push(f); run(); $('ptext').value = ''; };
$('sample').onclick = () => {
  const s = [['번호', '성명', '과목', '세부능력 및 특기사항'], ['1', '가나다', '공통국어1', '비유와 상징을 활용한 시 창작 활동에서 자신의 경험을 바탕으로 일상의 소재를 새롭게 해석함.  모둠 토의에서 다른 의견을 경청하고 근거를 들어 조율하는 태도가 돋보임.'], ['2', '라마바', '공통영어1', '토익 900점을 받을 만큼 뛰어난 실력을 갖추고 있으며 유튜브 영상을 활용하여 발표하였다. 의사인 아버지의 영향으로 의학 기사를 꾸준히 읽음.'], ['3', '사아자', '통합과학1', '산과 염기의 성질을 탐구하는 실험에서 변인을 정확히 통제함. 라마바 학생은 결과를 그래프로 정리하여 발표함.★']];
  const b = [['번호', '성명', '과목', '독서활동 상황'], ['1', '가나다', '공통국어1', '데미안(헤르만 헤세), 아몬드(손원평)'], ['2', '라마바', '통합과학1', '이기적 유전자(리처드 도킨스), 총, 균, 쇠(재레드 다이아몬드), 과학동아(동아사이언스)'], ['3', '사아자', '통합사회1', '정의란 무엇인가(마이클 센델), 책 읽기를 매우 좋아함']];
  const f = { id: ++seq, name: '가상 학생 예시', tables: [{ name: '세특', rows: s }, { name: '독서', rows: b }] }; build(f); files.push(f); run(); };
function wipe() { runId++; files = []; prog = null; cache.clear(); $('fq').value = $('ptext').value = ''; for (const i of ['list', 'chips', 'files', 'btable', 'bookbar', 'bprog', 'farea', 'fname']) $(i).innerHTML = ''; $('sum').textContent = ''; $('result').hidden = true; }
$('wipe').onclick = () => { wipe(); toast('올린 자료를 모두 지웠습니다. 내려받은 원본 파일은 따로 지워 주세요.'); };
let idle = Date.now(); for (const ev of ['pointerdown', 'keydown', 'scroll', 'pointermove']) addEventListener(ev, () => idle = Date.now(), { passive: true }); setInterval(() => { if (files.length && Date.now() - idle > 18e5) { wipe(); toast('30분 동안 사용하지 않아 자료를 지웠습니다.'); } }, 3e4);
$('print').onclick = () => { shown = 1e9; draw(); print(); shown = 40; draw(); };
const sheet = (wb, name, head, rows, w) => { const ws = XLSX.utils.aoa_to_sheet([head, ...rows.map(r => r.map(x => String(x ?? '').slice(0, 32000)))]); ws['!cols'] = w.map(wch => ({ wch })); ws['!autofilter'] = { ref: ws['!ref'] }; XLSX.utils.book_append_sheet(wb, ws, name); };
const idCols = r => [r.grade, r.cls, r.no, $('mask').checked ? E.maskName(r.name) : r.name], ID = ['학년', '반', '번호', '성명'], IW = [5, 5, 5, 8];
function bookRows() {
  const o = []; for (const r of all()) for (const f of r.findings) if (f.isbn && !r.done.has(fk(f))) { const [s, ...more] = f.sug; o.push([...idCols(r), r.subject, f.name, f.q, s ? cite(s) : '', s?.title, s?.author, s?.publisher, s?.isbn, more.map(cite).join(' / '), f.msg, r.file, r.where]); } return o; }
const bookSheet = wb => sheet(wb, '도서 수정', [...ID, '과목', '결과', '지금 적힌 책', '바꿀 표기(확인 후 사용)', '원래 도서명', '원래 저자', '출판사', 'ISBN', '비슷한 다른 책', '설명', '파일', '위치'], bookRows(), [...IW, 12, 12, 34, 34, 28, 18, 14, 16, 34, 44, 18, 12]);
$('xls').onclick = () => {
  const wb = XLSX.utils.book_new(), rs = all(), m = $('mask').checked ? hideNames : s => s, rows = [];
  for (const r of rs) for (const f of r.findings) if (!r.done.has(fk(f))) rows.push([...idCols(r), E.AREA_NAME[r.area], r.subject, SEV[f.sev], f.name, m(f.q), f.sug?.[0] ? cite(f.sug[0]) : f.fix === undefined ? '' : f.fix.trim() ? f.fix : '한 칸으로 줄이기', f.msg, f.basis, r.file, r.where]);
  sheet(wb, '수정할 항목', [...ID, '영역', '과목', '구분', '점검 항목', '고칠 부분', '이렇게 바꾸기', '설명', '근거', '파일', '위치'], rows, [...IW, 22, 14, 13, 16, 38, 34, 48, 30, 18, 12]);
  bookSheet(wb);
  sheet(wb, '고친 글', [...ID, '영역', '과목', '학기', '고친 글(나이스에 붙여넣기)', '원래 글', 'Byte'], rs.filter(r => r.text !== r.orig).map(r => [...idCols(r), E.AREA_NAME[r.area], r.subject, r.term, r.text, r.orig, E.bytes(r.text)]), [...IW, 22, 14, 6, 80, 80, 8]);
  XLSX.writeFile(wb, '생기부 수정할 항목.xlsx'); toast('내려받았습니다. ‘확인함’으로 표시한 항목은 뺐습니다. 학생 자료이니 다 쓴 뒤 지워 주세요.');
};
$('bxls').onclick = () => { if (!bookRows().length) return toast('고칠 도서가 없습니다.'); const wb = XLSX.utils.book_new(); bookSheet(wb); XLSX.writeFile(wb, '도서 수정 목록.xlsx'); };

/* ---------- 기준 ---------- */
const FMT = { ending: '명사형 어미 종결', spacing: '띄어쓰기·문장부호', special: '특수문자·문단 번호·괄호 짝', english: '영문 표기', duplicate: '학생 간 같은 문장', commonSum: '공통과목 1·2 합산 글자수', empty: '미입력' };
function drawRules() {
  const lv = cfg.limitsByLevel[cfg.level]; $('basis').textContent = `${cfg.version} 기재요령 · ${cfg.level}`; $('level').value = cfg.level; $('lvnote').textContent = `행동특성 ${cfg.limits['행동특성'] || '제한 없음'}${cfg.limits['행동특성'] ? '자' : ''}, 진로 ${cfg.limits['진로'] || '제한 없음'}${cfg.limits['진로'] ? '자' : ''} 등 ${cfg.version} 기재요령 ${lv.page}쪽 기준`;
  $('limnote').innerHTML = `<p class="sub">${cfg.version} ${cfg.level} 기재요령 ${lv.page}쪽 표의 값입니다. 0은 제한 없음입니다. 한글 1자는 3Byte, 영문·숫자·엔터는 1Byte로 셉니다.</p>`;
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
$('rexp').onclick = () => { readRules(); save(); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(pack(), null, 1)], { type: 'application/json' })); a.download = '생기부 점검기준.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
$('rimp').onclick = () => $('rfile').click(); $('rfile').onchange = async e => { try { unpack(JSON.parse(await e.target.files[0].text())); applyRules('기준을 불러왔습니다.'); } catch { toast('점검기준 파일이 아닙니다.'); } e.target.value = ''; };
$('rreset').onclick = () => { const lv = cfg.level; unpack({ level: lv }); applyRules('처음 값으로 되돌렸습니다.'); };
$('level').onchange = e => { readRules(); const { school, format } = cfg; unpack({ level: e.target.value, school, format }); applyRules(`${cfg.level} 기준으로 바꾸었습니다.`); };
document.querySelector('nav').onclick = e => { const t = e.target.dataset.t; if (!t) return; document.querySelectorAll('nav button').forEach(b => b.setAttribute('aria-selected', b === e.target)); document.querySelectorAll('main>section').forEach(s => s.hidden = s.id !== 't-' + t); if (t === 'books') drawBooks(); };
drawRules();
function keyAsk() { $('keyask').hidden = !!keys.kakao; $('shkey').disabled = !keys.kakao; }
keyAsk(); $('keyhelp').open = !keys.kakao; $('gopriv').onclick = () => { document.querySelector('[data-t=priv]').click(); scrollTo(0, 0); }; $('gokey').onclick = () => { document.querySelector('[data-t=books]').click(); $('keyhelp').open = true; scrollTo(0, 0); };
$('guide').open = guideOpen; $('guide').ontoggle = () => { if (guideOpen !== $('guide').open) { guideOpen = $('guide').open; save(); } };
$('share').onclick = () => {
  readRules(); save(); const p = { ...pack(), id: Date.now() + '-' + Math.random().toString(36).slice(2) }; if ($('shkey').checked && keys.kakao) p.kakao = keys.kakao;
  const out = '<!DOCTYPE html>\n' + PAGE.replace(/(<script type="application\/json" id="preset">)[^<]*/, (_, a) => a + JSON.stringify(p).replace(/</g, '\\u003c'));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([out], { type: 'text/html' })); a.download = '생기부_자체점검.html'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  toast(p.kakao ? '카카오 키가 들어 있습니다. 교내에서만 나누어 주세요.' : '나눠 줄 파일을 만들었습니다.');
};
}
