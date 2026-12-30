/* 점검 엔진: 화면·네트워크와 무관한 순수 함수만 둔다. (node 에서 그대로 시험 가능) */
const Engine = (() => {
  const AREAS = ['세특', '개인세특', '자율·자치', '동아리', '봉사', '진로', '자유학기', '행동특성', '독서', '일상생활', '수상', '자격증', '학적', '출결', '기타'];
  const AREA_NAME = {
    '세특': '과목별 세부능력 및 특기사항', '개인세특': '개인별 세부능력 및 특기사항', '자율·자치': '자율·자치활동', '동아리': '동아리활동',
    '봉사': '봉사활동', '진로': '진로활동', '행동특성': '행동특성 및 종합의견', '독서': '독서활동상황', '수상': '수상경력',
    '자격증': '자격증', '학적': '인적·학적사항', '자유학기': '자유학기활동상황', '일상생활': '일상생활 활동상황', '출결': '출결상황', '독서공통': '독서활동상황(공통)', '기타': '영역 미지정',
  };
  const squash = s => String(s ?? '').replace(/\s+/g, '');
  const bytes = s => { let n = 0; for (const c of s.replace(/\r\n?/g, '\n')) n += c.codePointAt(0) < 128 ? 1 : c.codePointAt(0) > 0xffff ? 4 : 3; return n; };
  const maskName = n => !n ? '' : n.length < 2 ? n : n.length === 2 ? n[0] + '*' : n[0] + '*'.repeat(n.length - 2) + n.at(-1);

  /* ---------- 표 → 기록 ---------- */
  function areaOf(text) {
    const t = squash(text);
    if (!t) return null;
    if (/개인별세부능력/.test(t)) return '개인세특';
    if (/세부능력|세특|교과학습발달/.test(t)) return '세특';
    if (/자유학기|주제선택|예술.?체육활동|진로탐색활동/.test(t)) return '자유학기';
    if (/일상생활/.test(t)) return '일상생활';
    if (/출결/.test(t)) return '출결';
    if (/행동특성|종합의견|행특|행발/.test(t)) return '행동특성';
    if (/독서/.test(t)) return '독서';
    if (/자율|자치/.test(t) && !/자율동아리/.test(t)) return '자율·자치';
    if (/동아리/.test(t)) return '동아리';
    if (/봉사/.test(t)) return '봉사';
    if (/진로/.test(t)) return '진로';
    if (/수상/.test(t)) return '수상';
    if (/자격증/.test(t)) return '자격증';
    if (/학적|인적/.test(t)) return '학적';
    return null;
  }
  const ID_COL = { 학년: 'grade', 반: 'cls', 번호: 'no', 번: 'no', 성명: 'name', 이름: 'name', 학생명: 'name', 학생성명: 'name', 학기: 'term',
    과목: 'subject', 과목명: 'subject', 교과목: 'subject', '과목(영역)': 'subject', '교과(과목)': 'subject', 영역: 'zone', 활동영역: 'zone', 구분: 'zone', '과목또는영역': 'subject', '반/번호': 'clsno', 반번호: 'clsno', 학번: 'sid', 학년도: 'year', '학년(학기)': 'gterm' };
  function headerMap(row) {
    const ids = {}, texts = [];
    row.forEach((c, i) => {
      const t = squash(c);
      if (!t || t.length > 25) return;
      if (ID_COL[t]) { if (!(ID_COL[t] in ids)) ids[ID_COL[t]] = i; return; }
      const a = areaOf(t);
      if (/시간|일자|날짜|연월일|기관|이수|누계|등급|점수/.test(t)) return;
      if (/^(특기사항|내용|활동내용|종합의견|기재내용|특기사항내용)$/.test(t)) texts.push({ i, area: a });
      else if (a && !/명$|부서/.test(t)) texts.push({ i, area: a });
      else if (/^(수상명|자격증명|명칭)/.test(t)) texts.push({ i, area: a });
    });
    const q = row.map(squash), ad = q.indexOf('주소'); if (!texts.length && ad >= 0 && (q.includes('주민등록번호') || q.includes('성별')) && ('name' in ids || 'no' in ids)) texts.push({ i: ad, area: '학적', info: { sex: q.indexOf('성별'), rrn: q.indexOf('주민등록번호') } }); // 인적사항 양식
    return Object.keys(ids).length >= 1 && texts.length ? { ids, texts } : null;
  }
  /** rows: 문자열 2차원 배열. hint: 시트명·파일명 */
  /* prev: 같은 파일의 앞 표에서 받은 state. 쪽마다 시트(표)가 나뉜 자료의 글을 잇는다 */
  function tableToRecords(rows, hint = '', prev = null) {
    const out = []; let map = null, cur = {}, last = {}, pre = hint, ctx = {}, paged = false, pend = null, cols = [], att = null;
    const heads = [], CARRY = ['grade', 'cls', 'no', 'term', 'subject', 'zone', 'year'];
    const note = s => { const m = /(\d)\s*학년\s*(\d{1,2})\s*반/.exec(s); if (m) ctx = { grade: m[1], cls: m[2] }; };
    note(hint); let cross = false;
    const LIST = ['봉사', '수상', '출결'], open = x => !!x && !!x.text && !/[.!?]["'”’」』)\]]*$/.test(x.text);
    /** 앞 기록과 이 줄이 한 글인가. 독서는 책 이름 중간에서 잘렸을 때만 잇는다 */
    const goesOn = (x, v) => { if (!x || LIST.includes(x.area)) return false; if (x.area !== '독서' || !x.text) return true; const a = parseBooks(x.text).bad.length + parseBooks(v).bad.length, b = parseBooks(x.text + x.tail + v).bad.length; return !/[)）]\s*$/.test(x.text) || /^\s*[,(（]/.test(v) || b < a; };
    // 앞쪽 끝과 뒤쪽 처음의 공백은 원문 그대로 살려서 잇는다
    const join = (rec, more, r) => {
      const add = String(more).replace(/\r\n?/g, '\n'), c = rec.col;
      const before = rec.text && rec.text + rec.tail + ((rec.area === '독서' && /[)）]\s*$/.test(rec.text) && !/^\s*[,(（]/.test(add)) || (rec.hope && !rec.text.includes('\n')) ? '\n' : ''), lead = !before || /[ \n]$/.test(before) ? /^[ \n]*/.exec(add)[0].length : 0;
      rec.text = (before + add.slice(lead)).trimEnd(); rec.parts.push({ r, c, src: rows, at: before.length, cs: lead, len: Math.max(0, rec.text.length - before.length) });
      rec.tail = /\s*$/.exec(add)[0]; rec.where = rec.where.replace(/행.*$/, '') + `·${r + 1}행`;
    };
    rows.forEach((raw, r) => {
      const row = raw.map(c => String(c ?? '').replace(/\r\n?/g, '\n').trim());
      if (!row.some(Boolean)) return;
      if (row.includes('/') && row.filter(Boolean).length <= 5 && row.filter(c => /^\d+$/.test(c)).length >= 2) { paged = !!map; return; } // 쪽 번호 줄
      if (row.filter(Boolean).length === 1 && /^[<〈【].{1,40}[>〉】]$/.test(row.find(Boolean))) return; // ‘< 체육·예술(음악/미술) >’ 같은 갈래 제목
      let h = headerMap(row);
      // 머리글이 두 줄인 서식(창의적 체험활동): 윗줄의 번호·성명과 아랫줄의 영역·특기사항을 합친다
      if (!h) { const ids = {}; row.forEach((c, i) => { const k = ID_COL[squash(c)]; if (k && !(k in ids)) ids[k] = i; }); if (Object.keys(ids).length > 1) { pend = { ids, row }; heads.push(r); return; } }
      if (h) { heads.push(r); if (pend) h.ids = { ...pend.ids, ...h.ids }; cols = row.map((c, i) => squash(c) || squash(pend?.row[i])); pend = null; att = null; }
      else if (map && !att && row.filter(c => /^(질병|미인정|무단|기타|출석인정)$/.test(squash(c))).length > 2) { let top = ''; att = []; cols.forEach((c, i) => { if (/^(결석|지각|조퇴|결과)/.test(c)) top = c.slice(0, 2); else if (c && !row[i]) top = ''; if (top && row[i]) att.push({ i, top, sub: squash(row[i]) }); }); heads.push(r); return; }
      if (h) { const sig = m => JSON.stringify([Object.keys(m.ids), m.texts.map(t => t.area)]), same = m => !!m && sig(h) === sig(m), move = (m, l) => Object.fromEntries(h.texts.map((t, i) => [t.i, l[m.texts[i].i]]).filter(x => x[1])); if (!map && prev && same(prev.map) && (!ctx.grade || !prev.ctx.grade || (ctx.grade === prev.ctx.grade && ctx.cls === prev.ctx.cls))) { cross = true; cur = { ...prev.cur }; last = move(prev.map, prev.last); if (!areaOf(pre)) pre = prev.pre; if (!ctx.grade) ctx = prev.ctx; } if (same(map)) last = move(map, last); paged = cross || same(map); map = h; return; }
      if (!map || (row.filter(Boolean).length === 1 && row.find(Boolean).length < 60 && (areaOf(row.find(Boolean)) || /학년\s*\d*\s*반$/.test(row.find(Boolean))) && !map.texts.some(t => row[t.i]) && !('zone' in map.ids && /^(자율|자치|동아리|봉사|진로)[가-힣·･ㆍ]*활동$/.test(squash(row[map.ids.zone]))))) { // 영역 칸에만 말이 있으면 특기사항이 빈 줄이다(시간 칸이 없는 양식)
        const s = row.join(' '); note(s); if (areaOf(s)) { pre = s; paged = false; } return;
      }
      const id = {}; let has = false;
      for (const k in map.ids) { id[k] = row[map.ids[k]] || ''; if (id[k]) has = true; }
      if ('gterm' in map.ids) { const i = map.ids.gterm, d = s => s.match(/\d/g) || [], a = d(id.gterm), b = cols[i + 1] ? [] : d(row[i + 1] || ''); delete id.gterm; id.grade = a[0] || ''; id.term = a[1] || b[0] || ''; if (b[0]) has = true; }
      if (id.clsno) { const m = /(\d+)\s*[\/\-반]\s*(\d+)/.exec(id.clsno); if (m) { id.cls = m[1]; id.no = m[2]; } }
      if (id.sid) { const m = /^(\d)(\d{2})(\d{2})$/.exec(id.sid); if (m) { id.grade = m[1]; id.cls = String(+m[2]); id.no = String(+m[3]); } }
      // 나이스 내려받기 양식: 쪽이 바뀌면 머리글이 되풀이되고, 나뉜 글의 나머지가 같은 번호로 이어진다
      const newPage = paged, over = cross; if (has || map.texts.some(t => row[t.i])) paged = cross = false;
      const sameWho = !!(cur.no || cur.name) && (!id.no || id.no === cur.no) && (!id.name || squash(id.name) === cur.name) && Object.keys(id).every(k => !id[k] || ['name', 'clsno', 'sid'].includes(k) || id[k] === cur[k]);
      const near = map.texts.filter(t => row[t.i]).map(t => last[t.i]);
      // 쪽 표시가 지워진 자료: 같은 학생·같은 칸이 되풀이되고 앞 글이 끝나지 않았으면 이어진 글이다
      const loose = !newPage && sameWho && !!(id.no || id.name) && near.length > 0 && near.every(x => open(x) && x.area !== '독서');
      if (sameWho && (newPage ? !over || near.every(x => open(x)) : loose)) {
        const ts = map.texts.filter(t => row[t.i]), l0 = last[map.texts[0].i];
        if (l0 && !ts.length && !LIST.includes(l0.area) && l0.area !== '독서') return; // 나뉜 글의 나머지가 다음 줄에 있는 경우
        if (ts.length && ts.every(t => goesOn(last[t.i], row[t.i]))) { ts.forEach(t => join(last[t.i], raw[t.i], r)); return; }
      }
      const newStudent = (id.name && squash(id.name) !== cur.name) || (id.no && id.no !== cur.no);
      if (newStudent) { cur = { grade: cur.grade, cls: cur.cls, term: cur.term, subject: cur.subject, year: cur.year }; last = {}; }
      for (const k of CARRY) if (id[k]) cur[k] = id[k];
      if (id.name) cur.name = squash(id.name);
      if (map.texts[0].info && !squash(id.name) && !row[map.texts[0].i] && !row[map.texts[0].info.rrn] && !row[map.texts[0].info.sex]) { out.blank = true; return; } // 번호만 있는 빈 줄
      map.texts.forEach(t => {
        let v = row[t.i] || '', hope = false, col = t.i, src = String(raw[t.i] ?? '').replace(/\r\n?/g, '\n');
        // 진로활동의 '희망분야' 칸: 이름표 오른쪽에 값이 있다
        if (squash(v) === '희망분야') { const i = row.findIndex((c, i) => i > t.i && c); hope = true; col = i < 0 ? t.i : i; v = `희망분야: ${row[i] || ''}`.trim(); }
        else if (/^희망분야\s*[:：]/.test(v)) hope = true; else if (/^희망분야\s+\S/.test(v) && v.length < 60) { hope = true; v = v.replace(/^희망분야\s+/, '희망분야: '); }
        if (!has && !(cols[t.i] && row.some((c, i) => c && i !== t.i && !map.ids[cols[i]] && /^(일자|장소|시간|수상|등급)/.test(cols[i] || '')))) { // 쪽이 나뉘어 이어지는 줄
          if (v && last[t.i]) join(last[t.i], raw[t.i], r);
          return;
        }
        const area = areaOf(pre) === '자유학기' ? '자유학기' : areaOf(cur.zone) || t.area || areaOf(pre) || ('subject' in map.ids ? '세특' : '기타');
        // 나이스 학생부 출력 서식: 한 칸에 "(1학기)국어: … (2학기)국어: …" 로 묶인 경우 과목별로 나눈다
        if (area === '세특' && !('subject' in map.ids)) {
          const re = /(?:^|\n)[ \t]*(?:\(\s*([12])\s*학기\s*\)[ \t]*)?([가-힣A-Za-zⅠⅡ0-9·, ]{1,24}(?:\([가-힣 ]{1,8}\))?)[ \t]*[:：][ \t]*/g, ms = [...v.matchAll(re)];
          if (ms.length && !v.slice(0, ms[0].index).trim()) {
            ms.forEach((m, i) => out.push({ grade: cur.grade || ctx.grade || '', cls: cur.cls || ctx.cls || '', no: cur.no || '', name: cur.name || '', term: m[1] || '', subject: m[2].trim(), area, text: v.slice(m.index + m[0].length, ms[i + 1]?.index).trim(), where: `${r + 1}행`, exact: true, col, parts: [], tail: i === ms.length - 1 ? /\s*$/.exec(String(raw[t.i] ?? ''))[0] : '' }));
            const lead = src.length - src.trimStart().length; ms.forEach((m, i) => { const x = out[out.length - ms.length + i], st = m.index + m[0].length, body = v.slice(st, ms[i + 1]?.index); x.parts.push({ r, c: col, at: 0, cs: lead + st + body.length - body.trimStart().length, len: x.text.length }); });
            last[t.i] = out.at(-1); return;
          }
        }
        const rec = { grade: cur.grade || ctx.grade || '', cls: cur.cls || ctx.cls || '', no: cur.no || '', name: cur.name || '', term: cur.term || '',
          subject: ['세특', '독서'].includes(area) ? cur.subject || '' : '', area, text: v, where: `${r + 1}행`, exact: true, tail: /\s*$/.exec(String(raw[t.i] ?? '').replace(/\r\n?/g, '\n'))[0], col: t.i, year: cur.year || '', hope,
          parts: [hope && col !== t.i ? { r, c: col, at: 6, cs: 0, len: Math.max(0, v.length - 6) } : { r, c: t.i, at: 0, cs: src.length - src.trimStart().length, len: hope && col === t.i && squash(src) === '희망분야' ? 0 : v.length }] };
        if (t.info) rec.person = { has: { name: 'name' in map.ids, sex: t.info.sex >= 0, rrn: t.info.rrn >= 0 }, name: String(raw[map.ids.name] ?? ''), sex: squash(row[t.info.sex]), rrn: squash(row[t.info.rrn]), rrnRaw: String(raw[t.info.rrn] ?? '').trim() };
        if (!v && !rec.no && !rec.name) return;
        if (['출결', '수상', '봉사', '자율·자치', '동아리', '진로'].includes(area)) { rec.raw = {}; cols.forEach((c, i) => { if (c && row[i] && !ID_COL[c] && i !== t.i) rec.raw[c] = row[i]; }); if (att) rec.att = att.map(a => ({ top: a.top, sub: a.sub, v: row[a.i] })); }
        // 과년도 자료: 기록의 학년과 지금 학급의 학년이 다르다
        if (ctx.grade && !('cls' in map.ids) && !('clsno' in map.ids) && !('sid' in map.ids)) rec.hr = ctx.grade;
        out.push(rec); last[t.i] = rec;
      });
    });
    out.heads = heads; out.state = map ? { map, cur, last, ctx, pre } : prev; return out;
  }
  /** PDF에서 줄이 바뀐 자리(\u0001)를 잇는다. byWord: 낱말 단위로 줄을 바꾼 문서. 아니면 같은 문서에 나온 낱말로 띄어 쓸지 가린다 */
  function unbreak(texts, byWord) {
    if (byWord) return texts.map(t => t.replace(/\s*\u0001\s*/g, ' '));
    const words = new Map(), bare = w => w.replace(/^[^가-힣A-Za-z0-9]+|[^가-힣A-Za-z0-9]+$/g, '');
    for (const t of texts) for (const w of t.split(/\s+/)) if (w && !w.includes('\u0001')) { const k = bare(w); if (k) words.set(k, (words.get(k) || 0) + 1); }
    const END = /(?:[을를은는의에도와과며고로]|하여|에서|까지|부터|처럼|보다|하게|있는|하는|적인|[.,!?])$/;
    return texts.map(t => { const ps = t.split('\u0001'); let s = ps[0]; for (const n of ps.slice(1)) {
      const l = /(\S*)$/.exec(s)[1], r = /^\S*/.exec(n)[0], L = bare(l), R = bare(r);
      const gap = /\s$/.test(s) || /^\s/.test(n) || !l || /[.,!?]$/.test(l) || (!words.has(bare(l + r)) && ((words.has(L) && (words.has(R) || L.length > 1)) || (R.length > 1 && words.has(R) && L.length > 1) || (END.test(l) && L.length > 1)));
      s = gap ? s.trimEnd() + ' ' + n.trimStart() : s + n; } return s; });
  }
  /** 글자 정보가 깨진 PDF인가: 한글·영문·숫자·문장부호가 아닌 글자가 많다 */
  const garbled = s => { const t = String(s).replace(/\s/g, ''), bad = t.replace(/[가-힣ㄱ-ㆎ\u1100-\u11ff一-龥\x21-\x7e·‘’“”「」『』《》〈〉○◯□…–—~※℃%①-⑳Ⅰ-Ⅻ～：，．（）]/g, '').length; return t.length > 20 && bad / t.length > .25; };
  /** 표가 없는 문서(PDF·줄글): 영역 제목을 기준으로 나눈다. */
  function linesToRecords(lines) {
    const out = []; let area = '기타', cur = null, name = '', sect = false;
    for (const { text, page } of lines) {
      const s = text.trim(), q = squash(s); if (!q) continue;
      const nm = /성명[:：]?\s*([가-힣]{2,5})(?=\s|$|성별)/.exec(s); if (nm) name = nm[1];
      const isHead = q.length < 26 && (/^(\d{1,2}[.．]|[<〈【\[])?(인적|학적|출결|수상경력|자격증|창의적체험활동|봉사활동실적|교과학습발달|독서활동|행동특성)/.test(q) || /^(과목)?세부능력및특기사항$/.test(q));
      if (isHead) { area = areaOf(q) || (/출결/.test(q) ? '출결' : '기타'); cur = null; sect = true; continue; }
      if (area === '출결') continue;
      if (/^(학년|영역|시간|특기사항|과목|구분|이수시간|희망분야|독서활동상황|학기|\d+\/\d+|-?\d+-?)+$/.test(q)) continue;
      if (!cur || cur.page !== page || cur.area !== area) { cur = { grade: '', cls: '', no: '', name, term: '', subject: '', area, text: s, page, where: `${page}쪽`, exact: false }; out.push(cur); }
      else cur.text += (area === '독서' && /\)\s*,?$/.test(cur.text) ? '\n' : ' ') + s;
    }
    return { records: out, sect };
  }

  /* ---------- 독서 ---------- */
  function parseBooks(text) {
    const books = [], bad = []; let depth = 0, st = 0, open = -1;
    const flush = (end, author) => {
      let raw = text.slice(st, end), off = st;
      const lead = /^[\s,;]*(\(\s*\d\s*학기\s*\)\s*)?/.exec(raw)[0].length; raw = raw.slice(lead); off += lead;
      if (!raw.trim()) return;
      if (author === null) { bad.push({ start: off, end: off + raw.trimEnd().length, raw: raw.trim() }); return; }
      const title = text.slice(off, open).replace(/\s+/g, ' ').trim();
      books.push({ start: off, end, title, author: author.replace(/\s+/g, ' ').trim() });
    };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '(' || c === '（') { if (depth++ === 0) open = i; }
      else if ((c === ')' || c === '）') && depth) {
        if (--depth === 0) {
          const rest = /^[ \t]*([,;\n]|$)/.exec(text.slice(i + 1));
          const inner = text.slice(open + 1, i);
          if (rest && !(/^\s*\d\s*학기\s*$/.test(inner))) { flush(i + 1, inner); st = i + 1; }
        }
      }
    }
    flush(text.length, null);
    return { books, bad };
  }
  const normT = s => String(s).toLowerCase().replace(/[(（\[][^)）\]]*[)）\]]/g, '').replace(/[^0-9a-z가-힣一-龥]/g, '');
  const shortT = s => normT(String(s).split(/[:：]|\s[-–—]\s/)[0]);
  const normA = s => String(s).toLowerCase().replace(/(지음|지은이|옮김|옮긴이|엮음|글|그림|저자|공저)/g, ' ').split(/[,·;\/|&]|\s외\s?\d*명?|\s{2,}/).map(x => x.replace(/[^0-9a-z가-힣一-龥]/g, '')).filter(x => x.length > 1);
  function dice(a, b) {
    if (a === b) return 1; if (a.length < 2 || b.length < 2) return 0;
    const m = new Map(); for (let i = 0; i < a.length - 1; i++) { const g = a.slice(i, i + 2); m.set(g, (m.get(g) || 0) + 1); }
    let hit = 0; for (let i = 0; i < b.length - 1; i++) { const g = b.slice(i, i + 2); if (m.get(g) > 0) { hit++; m.set(g, m.get(g) - 1); } }
    return 2 * hit / (a.length + b.length - 2);
  }
  /** cands: [{title, author, isbn, publisher}] → {status, best} */
  function matchBook(book, cands) {
    let best = null;
    const bt = normT(book.title), bs = shortT(book.title), ba = normA(book.author);
    for (const c of cands) {
      const ct = normT(c.title), cs = shortT(c.title);
      const t = !bt || !ct ? 0 : bt === ct ? 1 : bs === cs && bs ? .97 : bt.length > 1 && ct.startsWith(bt) ? .9 : dice(bt, ct);
      const ca = normA(c.author), a = ba.some(x => ca.some(y => x === y || (Math.min(x.length, y.length) > 2 && (x.includes(y) || y.includes(x))) || dice(x, y) >= .75));
      const isbn = validIsbn(c.isbn);
      const score = t + (a ? .5 : 0) + (isbn ? .05 : 0);
      if (t >= .6 && (!best || score > best.score)) best = { ...c, isbn, t, a, score };
    }
    if (!best) return { status: 'none' };
    if (best.t >= .9 && best.a) return { status: best.isbn ? 'ok' : 'noisbn', best };
    if (best.t >= .9) return { status: 'author', best };
    if (best.a && best.t >= .7) return { status: 'title', best };
    return { status: 'none' };
  }
  /** 이상이 있는 책에 대해 보여 줄 비슷한 책(최대 3권). ISBN 이 있는 것만 */
  function suggest(book, cands) {
    const bt = normT(book.title), ba = normA(book.author), seen = new Map();
    for (const c of cands) {
      const isbn = validIsbn(c.isbn), ct = normT(c.title); if (!isbn || !ct || !c.author) continue;
      const ca = normA(c.author), a = Math.max(0, ...ba.flatMap(x => ca.map(y => x === y || (Math.min(x.length, y.length) > 2 && (x.includes(y) || y.includes(x))) ? 1 : dice(x, y))));
      const t = Math.max(dice(bt, ct), shortT(book.title) === shortT(c.title) ? .97 : 0);
      if (!(t >= .6 || (a >= .5 && t >= .3))) continue;
      const k = ct + '|' + ca.join(), score = t + a * .5; if (!seen.has(k) || seen.get(k).score < score) seen.set(k, { title: c.title, author: c.author, publisher: c.publisher || '', isbn, score });
    }
    return [...seen.values()].sort((x, y) => y.score - x.score).slice(0, 3);
  }
  function checkIsbn(s) {
    const d = String(s ?? '').toUpperCase().replace(/[^0-9X]/g, '');
    if (/^(978|979)\d{10}$/.test(d)) return [...d].reduce((n, c, i) => n + c * (i % 2 ? 3 : 1), 0) % 10 === 0;
    if (/^\d{9}[\dX]$/.test(d)) return [...d].reduce((n, c, i) => n + (c === 'X' ? 10 : +c) * (10 - i), 0) % 11 === 0;
    return false;
  }
  function validIsbn(s) { // "10자리 13자리" 처럼 붙어 오는 값에서 유효한 것 하나
    const parts = String(s ?? '').split(/[^0-9Xx-]+/).filter(Boolean).filter(checkIsbn).map(x => x.replace(/-/g, ''));
    return parts.find(x => x.length === 13) || parts[0] || '';
  }
  /** 도서관 소장목록 표 → 후보 목록 */
  function tableToBooks(rows) {
    let m = null; const out = [];
    for (const raw of rows) {
      const row = raw.map(c => String(c ?? '').trim());
      if (!m) {
        const f = re => row.findIndex(c => re.test(squash(c)));
        const t = f(/^(서명|도서명|자료명|책제목|제목|본표제|표제)/), a = f(/^(저자|지은이|저작자)/), i = f(/isbn/i), p = f(/^(출판사|발행처|발행자)/);
        if (t >= 0 && (a >= 0 || i >= 0)) m = { t, a, i, p };
        continue;
      }
      if (row[m.t]) out.push({ title: row[m.t], author: row[m.a] || '', isbn: row[m.i] || '', publisher: row[m.p] || '' });
    }
    return out;
  }

  /** 표가 아닌 목록(PDF·그림): 유효한 ISBN 이 있는 줄만 쓴다 */
  function linesToBooks(lines) {
    return lines.flatMap(({ text }) => { const m = /(?:97[89][-\s]?(?:\d[-\s]?){9}\d)/.exec(text), isbn = m && validIsbn(m[0].replace(/\s/g, '')); return isbn ? [{ raw: normT(text.replace(m[0], '')), isbn }] : []; });
  }
  /** 줄 목록에서 도서명과 저자가 모두 들어 있는 줄을 후보로 */
  const rawMatch = (book, raws) => { const t = normT(book.title), au = normA(book.author); return t.length < 2 ? [] : raws.filter(r => r.raw.includes(t) && au.some(x => r.raw.includes(x))).map(r => ({ title: book.title, author: book.author, isbn: r.isbn, publisher: '' })); };

  /* ---------- 점검 ---------- */
  const limKey = r => r.area === '독서' && (!r.subject || squash(r.subject) === '공통') ? '독서공통' : r.area;
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const jong = c => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? n % 28 : -1; };
  const CTX = typeof Context !== 'undefined' ? Context : require('./context.js');
  const SPELL = typeof Spell !== 'undefined' ? Spell : require('./spell.js');
  function sentences(text) {
    const out = []; const re = /[^.!?\n]+(?:\.(?=\d)[^.!?\n]*)*[.!?]*/g; let m;
    while ((m = re.exec(text))) { const lead = /^\s*/.exec(m[0])[0].length, s = m[0].trim(); if (s) out.push({ s, start: m.index + lead, end: m.index + lead + s.length }); }
    return out;
  }
  function compile(rules, school) {
    const list = rules.filter(r => r.on !== false).map(r => ({ ...r, re: new RegExp(r.pattern, 'g' + (r.i ? 'i' : '')) }));
    const words = (arr, o) => arr.filter(Boolean).forEach((w, i) => list.push({ id: o.id + i, sev: o.sev, name: o.name, basis: '우리 학교 기준', msg: o.msg, skip: o.skip, re: new RegExp(esc(w), 'gi') }));
    words(school.identity || [], { id: 'sch-id', sev: 'error', name: '우리 학교를 알 수 있는 내용', msg: '학교명·재단명·별칭·축제명입니다. 고등학교는 학적·수상기관·봉사 주관기관 외에는 입력할 수 없습니다.', skip: ['학적', '수상', '봉사', '독서'] });
    words(school.ban || [], { id: 'sch-ban', sev: 'warn', name: '학교 지정 점검어', msg: '우리 학교에서 점검하기로 한 표현입니다.' });
    (school.replace || []).forEach(([a, b], i) => a && list.push({ id: 'sch-rep' + i, sev: 'info', name: '학교 용어 통일', basis: '우리 학교 기준', msg: `‘${b}’(으)로 통일`, re: new RegExp(esc(a), 'g'), unless: b }));
    return list;
  }
  function checkRecord(rec, ctx) {
    const { compiled, limits, fmt, allow, roster } = ctx, f = [], T = rec.text;
    const add = (start, end, sev, name, msg, basis, fix, alt) => f.push({ start, end, sev, name, msg, basis: basis || '', fix, alt: typeof alt === 'string' ? alt : alt?.show, swap: alt && typeof alt !== 'string' ? [alt.s, alt.e, alt.to] : undefined, q: T.slice(start, end) });
    if (rec.att) {
      const n = k => rec.att.filter(k).reduce((s, x) => s + (+x.v || 0), 0), all = n(() => 1), etc = n(x => x.top === '결석' && x.sub === '기타'), gg = T.indexOf('개근');
      if (gg >= 0 && all) add(gg, gg + 2, 'error', '개근 확인', '결석·지각·조퇴·결과가 있는데 ‘개근’으로 적혀 있습니다.', '', undefined, '‘개근’을 지우고 사유 적기');
      if (etc && !T.trim()) add(0, 0, 'warn', '결석 사유 확인', `기타결석 ${etc}일의 사유가 비어 있습니다.`);
      else if (!T.trim()) for (const s of new Set(rec.att.map(x => x.sub))) { const d = n(x => x.top === '결석' && x.sub === s); if (d >= 5) add(0, 0, 'warn', '결석 사유 확인', `${s} 결석이 ${d}일입니다. 5일 이상 이어서 결석했다면 사유를 적었는지 확인하세요.`); }
    }
    if (!T.trim() && ['출결', '수상', '봉사'].includes(rec.area)) return f;
    if (rec.hope) { const i = T.indexOf('\n'), l = i < 0 ? T : T.slice(0, i); if (/[:：]\s*$/.test(l)) add(0, 0, 'warn', '희망분야 미입력', '희망분야가 비어 있습니다. 진로희망이 없으면 ‘현재 진로희망 없음’으로 적습니다.', '', undefined, '현재 진로희망 없음'); if ((i < 0 || !T.slice(i).trim()) && fmt.empty) add(0, 0, 'info', '미입력', '진로활동 특기사항이 비어 있습니다. 입력 대상인지 확인하세요.'); }
    if (!T.trim()) { if (fmt.empty) add(0, 0, 'info', '미입력', '내용이 비어 있습니다. 입력 대상인지 확인하세요.'); return f; }
    const allowed = []; for (const w of allow) { let i = -1; while ((i = T.indexOf(w, i + 1)) >= 0) allowed.push([i, i + w.length]); }
    const isAllowed = (a, b) => allowed.some(([x, y]) => x <= a && y >= b);
    for (const r of compiled) {
      if (r.only && !r.only.includes(rec.area)) continue;
      if ((r.skip || ['독서']).includes(rec.area)) continue;
      r.re.lastIndex = 0; let m;
      while ((m = r.re.exec(T))) {
        if (!m[0]) { r.re.lastIndex++; continue; }
        if (r.notAfter && m.index && new RegExp(r.notAfter, 'i').test(T[m.index - 1])) { r.re.lastIndex = m.index + 1; continue; }
        const a = m.index, b = a + m[0].length;
        if (isAllowed(a, b)) continue;
        if (!CTX.fits(r.id, T, a, b)) { r.re.lastIndex = a + 1; continue; } // 앞뒤 말을 보아 다른 뜻이면 뺀다
        if (r.unless && T.slice(Math.max(0, a - r.unless.length), b + r.unless.length).includes(r.unless)) continue;
        add(a, b, r.id.startsWith('sch') ? 'school' : r.sev, r.name, r.msg, r.basis, r.unless); if (!r.id.startsWith('sch') && !(r.id === 'mock' && r.sev !== 'error')) f.at(-1).rule = true; // 성적 표현은 고등학교 기준이라 다른 학교급에서는 올리지 않는다
      }
    }
    // 글자수: 원문 셀을 그대로 읽은 경우에만 계산
    const lim = limits[limKey(rec)];
    rec.bytes = bytes(rec.hope ? T.replace(/^[^\n]*\n?/, '') : T); // 희망분야는 특기사항과 다른 칸
    if (rec.exact && lim && rec.bytes > lim * 3) add(0, 0, 'error', '글자수 초과', `${rec.bytes.toLocaleString()}Byte / 최대 ${(lim * 3).toLocaleString()}Byte (${lim}자)`, '기재요령 영역별 입력 가능 최대 글자수');
    // 다른 학생 이름
    if (rec.area !== '독서') for (const n of roster) {
      const at = CTX.named(T, n); if (!at.length) continue; const { i, sure } = at.find(x => x.sure) || at[0];
      if (!sure) { add(i, i + n.length, 'warn', '이름과 같은 낱말', '명단의 학생 이름과 같은 글자입니다. 보통 낱말로 쓴 것이면 넘어가세요.'); continue; }
      if (n === rec.name) add(i, i + n.length, 'warn', '본인 성명 포함', '서술 내용에 학생 성명이 들어 있습니다.');
      else add(i, i + n.length, 'error', '다른 학생 이름', '같은 명단의 다른 학생 이름입니다. 잘못 붙여넣었는지 확인하세요.');
    }
    const pii = [[/\d{6}\s?-\s?[1-8]\d{6}/g, '주민등록번호'], [/01[016-9][-.\s]?\d{3,4}[-.\s]?\d{4}/g, '휴대전화번호'], [/[\w.+-]+@[\w-]+\.[\w.]+/g, '전자우편 주소']];
    for (const [re, n] of pii) for (const m of T.matchAll(re)) add(m.index, m.index + m[0].length, 'error', '개인정보 노출', `${n}로 보이는 값입니다.`, '개인정보 보호');
    if (rec.area === '독서') {
      const { books, bad } = parseBooks(T); rec.books = books;
      for (const b of bad) add(b.start, b.end, 'error', '독서 입력 형식', '‘도서명(저자)’ 형식이 아닙니다. 감상·독서 성향은 입력할 수 없습니다.', '기재요령 독서활동상황');
      const seen = new Set();
      for (const b of books) {
        if (!b.title || !b.author) add(b.start, b.end, 'error', '독서 입력 형식', '도서명 또는 저자가 빠졌습니다.', '기재요령 독서활동상황');
        if (/^(월간|주간|계간)|저널$|매거진|잡지|신문$|과학동아|뉴턴\s?\d|내셔널\s?지오그래픽/.test(b.title)) add(b.start, b.end, /신문$/.test(b.title) ? 'warn' : 'error', '정기간행물 의심', 'ISSN으로 등재된 정기간행물은 입력할 수 없습니다.', '기재요령 독서활동상황');
        const br = /^[(（\[]([^)）\]]+)[)）\]]\s*(?=\S)/.exec(b.title); if (br && T.slice(b.start, b.start + br[0].length) === br[0]) add(b.start, b.start + br[0].length, 'warn', '도서명 표기', '서점 등록 도서명에는 앞 괄호가 없는 것이 많음.', '', undefined, { s: b.start, e: b.start + br[0].length, to: br[1] + ' ', show: b.title.replace(br[0], br[1] + ' ') });
        const k = normT(b.title); if (seen.has(k)) add(b.start, b.end, 'info', '같은 칸에 중복된 도서', '같은 도서가 두 번 적혀 있습니다.'); seen.add(k);
      }
      return f.sort((a, b) => a.start - b.start);
    }
    if (rec.area === '봉사' && fmt.spacing) for (const [a, b] of [['리더쉽', '리더십'], ['캠패인', '캠페인']]) { const i = T.indexOf(a); if (i >= 0) add(i, i + a.length, 'warn', '외래어 표기', `표준 표기는 ‘${b}’입니다.`, '', b); }
    if (rec.area === '봉사' && fmt.spacing && rec.exact) for (const m of T.matchAll(/ {2,}/g)) add(m.index, m.index + m[0].length, 'info', '띄어쓰기 중복', '공백이 두 칸 이상입니다.', '', ' ');
    if (['수상', '자격증', '학적', '봉사', '출결'].includes(rec.area)) return f.sort((a, b) => a.start - b.start);
    if (fmt.ending) for (const m of T.matchAll(/(지도|안내|격려|독려|교육)(함|하였음|했음)(?=[.\s,]|$)/g)) if (m[1] === '지도' || /(록|게) $/.test(T.slice(0, m.index))) add(m.index, m.index + m[0].length, 'warn', '교사 입장의 서술', '교사가 한 일로 읽힐 수 있습니다. 학생이 한 활동으로 바꿔 쓰는지 확인하세요.');
    if (fmt.ending) for (const x of sentences(T)) {
      // 끝에 붙은 괄호 표기 ‘(축구부: 방과후학교스포츠클럽)(34시간)’는 문장이 아니므로 떼고 본다
      let body = x.s, tag = ''; for (let m; (m = /[\s,.]*[(（][^()（）]*[)）][\s,.]*$/.exec(body)); body = body.slice(0, m.index)) tag = m[0] + tag;
      const core = body.replace(/[.!?\s"'”’」』)\]]+$/, ''), club = /스포츠\s?클럽/.test(tag); if (core.length < (/[다요까죠]$/.test(core) ? 4 : 6) || (rec.hope && x.start === 0) || /스포츠\s?클럽(?:\s?\d+\s?시간)?$/.test(core) || (tag && core.split(/\s+/).length < 3 && !/[다요까죠]$/.test(core))) continue;
      const e = core.at(-1), j = jong(e), pos = x.start + core.length;
      if (/[다요까죠]$/.test(core)) { const w = /[가-힣]+$/.exec(core)?.[0] || '', n = w && CTX.toNoun(w), a = n ? pos - w.length : Math.max(x.start, pos - 4); add(a, pos, 'warn', '문장 종결', '명사형 어미(~함, ~임, ~음)로 끝나지 않습니다.', '기재요령 서술형 항목 입력', n ? n + (pos === x.end ? '.' : '') : undefined, n ? undefined : '문장 끝을 ‘~함.’, ‘~임.’으로 고치기'); }
      else if (club) continue;
      else if (rec.area === '동아리' && (/동아리$/.test(core) || /[(（][^()（）]*자율\s?동아리\s*[)）][^.!?()（）]*$/.test(core))) continue; // 자율동아리 소개 ‘(위드유: 자율동아리) 소외 계층을 위한 봉사동아리’는 문장이 아니다(중학교 기재요령 79쪽)
      else if (j >= 0 && ![16, 10].includes(j) && rec.exact) { const w = /[가-힣]+$/.exec(core)?.[0]; add(Math.max(x.start, pos - 4), pos, 'info', '문장 종결', '명사형 어미로 끝나는지 확인하세요.', '기재요령 서술형 항목 입력', undefined, w && !/[소오가네지자라]$/.test(w) ? `${w}함. / ${w}임.` : '~함. / ~임.'); }
      else if (rec.exact && !/[.!?]["'”’」』)\]]*$/.test(x.s)) add(Math.max(x.start, pos - 2), pos, 'info', '마침표 없음', '문장 끝에 마침표가 없습니다.', '', pos === x.end ? T.slice(Math.max(x.start, pos - 2), pos) + '.' : undefined);
    }
    if (fmt.spacing && rec.exact) {
      for (const m of T.matchAll(/ {2,}/g)) add(m.index, m.index + m[0].length, 'info', '띄어쓰기 중복', '공백이 두 칸 이상입니다.', '', ' ');
      for (const m of T.matchAll(/([가-힣]*[가-힣])( )(함|됨)(?=[.\s,]|$)/g)) if (m[1].length === 2 && !/[을를이가은는도만고게지록히로에와과야서써면아어여]$|^(모두|함께|매우|아주|가장|항상|역할|최선|노력|열심|스스|많이|조금|자주|다시|먼저)$/.test(m[1])) add(m.index, m.index + m[0].length, 'info', '띄어쓰기', `‘${m[1]}${m[3]}’처럼 붙여 쓰는 말인지 확인하세요.`, '', m[1] + m[3]);
      for (const m of T.matchAll(/\.{2,}|,,|\s+[.,](?=\s|$)/g)) add(m.index, m.index + m[0].length, 'info', '문장부호', '문장부호가 겹치거나 앞에 공백이 있습니다.', '', m[0].trim()[0]);
      for (const m of T.matchAll(/[가-힣]\.(?=[가-힣])/g)) add(m.index, m.index + m[0].length, 'info', '띄어쓰기', '마침표 뒤에 공백이 없습니다.', '', m[0] + ' ');
    }
    if (rec.exact && rec.area !== '인적사항') SPELL.check(T, (s, e, sev, name, ...x) => { if (!fmt[/띄어쓰기|외래어/.test(name) ? 'spacing' : 'context'] || isAllowed(s, e) || f.some(y => y.start < e && y.end > s && !y.rule && y.name !== '영문 표기' && (y.name !== '문장 종결' || name === '맞춤법'))) return; add(s, e, sev, name, ...x); });
    if (fmt.context) CTX.check(T, sentences(T).filter(x => !(rec.hope && x.start === 0)), (s, e, ...x) => { if (!isAllowed(s, e) && !f.some(y => y.fix !== undefined && y.start < e && y.end > s)) add(s, e, ...x); }, rec.exact);
    if (fmt.special) {
      for (const m of T.matchAll(/[※★☆●○◎◆◇■□▲△▼▽▶▷◀◁→←↑↓♥♡♪①-⑳㉠-㉻\u{1F300}-\u{1FAFF}]/gu)) add(m.index, m.index + m[0].length, 'warn', '특수문자', '특수문자·문단 구분 기호 입력은 지양합니다.', '기재요령 서술형 항목 입력');
      for (const m of T.matchAll(/(^|\n)\s*(\d{1,2}[.)]|[가-하][.)]|[-•*])\s/g)) add(m.index + m[1].length, m.index + m[0].length, 'warn', '문단 번호', '문단 구분 기호(번호) 입력은 지양합니다.', '기재요령 서술형 항목 입력');
      const pair = [['(', ')'], ['「', '」'], ['『', '』'], ['“', '”'], ['‘', '’']];
      for (const [o, c] of pair) if (T.split(o).length !== T.split(c).length && rec.exact) { const i = Math.max(T.lastIndexOf(o), T.lastIndexOf(c)); add(i, i + 1, 'info', '괄호·따옴표 짝', `${o} ${c} 의 짝이 맞지 않습니다.`); }
    }
    if (fmt.english) for (const m of T.matchAll(/[A-Za-z][A-Za-z.&'-]*[A-Za-z]/g)) if (!isAllowed(m.index, m.index + m[0].length) && !f.some(x => x.start <= m.index && x.end >= m.index + m[0].length)) add(m.index, m.index + m[0].length, 'info', '영문 표기', '한글 입력이 원칙입니다. 부득이한 경우(고유명사·단위 등)인지 확인하세요.', '기재요령 문자 입력 원칙');
    return f.sort((a, b) => a.start - b.start);
  }
  const who = r => [r.grade, r.cls, r.no, r.name].join('|'), person = r => [r.hr || r.grade, r.cls, r.no, r.name].join('|');
  function checkAll(records, cfg) {
    const roster = [...new Set(records.map(r => r.name).filter(n => n && n.length >= 3))];
    const ctx = { compiled: compile(cfg.rules, cfg.school), limits: cfg.limits, fmt: cfg.format, allow: (cfg.school.allow || []).filter(Boolean), roster };
    for (const r of records) { r.findings = checkRecord(r, ctx); if (r.person) r.findings = []; } // 인적사항은 identity.js에서 따로 본다
    // 공통과목1·2 합산
    if (cfg.format.commonSum && cfg.level === '고등학교' && cfg.limits['세특']) {
      const g = new Map();
      for (const r of records) if (r.area === '세특' && r.grade !== '3' && r.exact && r.text && /^(공통|통합사회|통합과학|한국사|과학탐구실험)/.test(squash(r.subject)) && /[12ⅠⅡ]$/.test(squash(r.subject))) {
        const k = who(r) + '|' + squash(r.subject).slice(0, -1); g.has(k) ? g.get(k).push(r) : g.set(k, [r]);
      }
      const max = cfg.limits['세특'] * 3;
      for (const rs of g.values()) { const n = rs.reduce((s, r) => s + r.bytes, 0); if (rs.length > 1 && n > max) rs.forEach(r => r.findings.unshift({ start: 0, end: 0, q: '', sev: 'error', name: '공통과목 합산 초과', msg: `1·2 과목 합산 ${n.toLocaleString()}Byte / 최대 ${max.toLocaleString()}Byte`, basis: '기재요령 영역별 입력 가능 최대 글자수' })); }
    }
    // 창체·독서·행특은 학년 단위로 합산
    const y = new Map();
    for (const r of records) if (r.exact && r.text && r.term && (r.name || r.no) && ['자율·자치', '동아리', '진로', '행동특성', '독서'].includes(r.area)) { const k = [who(r), r.area, squash(r.subject), r.file].join('|'); y.has(k) ? y.get(k).push(r) : y.set(k, [r]); }
    for (const rs of y.values()) { const max = cfg.limits[limKey(rs[0])] * 3, n = rs.reduce((s, r) => s + r.bytes, 0); if (new Set(rs.map(r => r.term)).size > 1 && n > max && rs.every(r => r.bytes <= max)) rs.forEach(r => r.findings.unshift({ start: 0, end: 0, q: '', sev: 'error', name: '학년 합산 글자수 초과', msg: `1·2학기 합산 ${n.toLocaleString()}Byte / 최대 ${max.toLocaleString()}Byte`, basis: '기재요령 영역별 입력 가능 최대 글자수(학년 단위)' })); }
    // 학생 사이의 표기 불일치: 같은 말을 띄어 쓴 학생과 붙여 쓴 학생
    if (cfg.format.context) { const use = records.filter(r => r.exact && r.text && !['독서', '수상', '자격증', '학적', '출결'].includes(r.area) && !r.person), allow = (cfg.school.allow || []).filter(Boolean);
      for (const v of SPELL.variants(use)) { const q = v.r.text.slice(v.start, v.end); if (allow.some(w => w.includes(q)) || v.r.findings.some(f => f.start < v.end && f.end > v.start && f.end - f.start < 40)) continue; const at = [...new Set(v.who.filter(r => r !== v.r && person(r) !== person(v.r)).map(r => +r.no).filter(Boolean))].sort((a, b) => a - b).map(n => `${n}번`), same = v.who.includes(v.r);
        v.r.findings.push({ start: v.start, end: v.end, q, sev: 'warn', name: '표기 불일치', msg: `표기 불일치(${same ? '같은 글에 ' : at.length ? `${at.slice(0, 3).join(', ')}${at.length > 3 ? ' 등' : ''}은 ` : ''}‘${v.other}’${same ? '도 있음' : ''}).`, basis: '', alt: v.other, swap: [v.start, v.end, v.other] }); v.r.findings.sort((a, b) => a.start - b.start); } }
    // 따옴표 안의 긴 글(표어, 작품 문구)이 두세 학생에게 똑같은 경우
    if (cfg.format.duplicate && cfg.format.dupSentence) { const g = new Map(); for (const r of records) if (r.exact && ['자율·자치', '동아리', '진로', '세특', '자유학기', '행동특성'].includes(r.area)) for (const m of r.text.matchAll(/['‘"“]([^'’"”‘“\n]{18,90})['’"”]/g)) { const k = squash(m[1]); (g.get(k) || g.set(k, []).get(k)).push([r, m]); }
      for (const v of g.values()) { const who = [...new Map(v.map(([r]) => [person(r), r.no])).entries()]; if (who.length < 2 || who.length > 3) continue; for (const [r, m] of v) r.findings.push({ start: m.index, end: m.index + m[0].length, q: m[0], sev: 'warn', name: '같은 문구', msg: `${who.filter(x => x[0] !== person(r)).map(x => `${x[1]}번`).join(', ')}과 문구가 글자까지 같음.`, basis: '', alt: '함께 만든 것인지 확인하고, 아니면 각자 내용으로 고치기' }); } }
    // 학생 간 같은 내용: 특기사항 전체가 똑같을 때만(희망분야 줄은 빼고 견준다). 설정에서 문장 하나만 같아도 보게 할 수 있다
    const whole = r => { const a = r.hope ? r.text.indexOf('\n') + 1 : 0, t = r.text.slice(a); return { s: r.hope && !a ? '' : t.trim(), start: a + t.length - t.trimStart().length, end: r.text.trimEnd().length }; };
    if (cfg.format.duplicate) {
      const g = new Map();
      for (const r of records) if (!['독서', '수상', '자격증', '학적', '봉사', '출결'].includes(r.area)) for (const x of cfg.format.dupSentence ? sentences(r.text) : [whole(r)]) {
        const s = x.s.replace(cfg.format.dupSentence ? /[^가-힣0-9a-z]/gi : /[(（][^()（）]*[)）]|[^가-힣0-9a-z]/gi, ''), k = r.area + '|' + s; if (s.length < 25) continue; // 같은 영역끼리만 견준다
        g.has(k) ? g.get(k).push([r, x]) : g.set(k, [[r, x]]);
      }
      const many = new Set(records.filter(r => r.no && r.cls).map(r => `${r.hr || r.grade}-${r.cls}`)).size > 1; // 한 반만 올렸으면 번호만 적는다
      const no = r => r.no ? `${r.cls && many ? `${r.hr || r.grade}-${r.cls} ` : ''}${r.no}번` : r.name ? '이름만 있는 학생' : r.where;
      for (const v of g.values()) { const who = new Map(v.map(([r]) => [person(r), no(r)])), n = who.size; if (n > 1) v.forEach(([r, x]) => { const o = [...who].filter(([k]) => k !== person(r)).map(y => y[1]); r.findings.push({ start: x.start, end: x.end, q: x.s, sev: 'warn', name: '학생 간 같은 내용', msg: `${cfg.format.dupSentence ? '같은 영역에 똑같은 문장이 있는 학생' : '이 영역의 특기사항이 완전히 똑같은 학생'}이 있습니다: ${o.slice(0, 8).join(', ')}${o.length > 8 ? ` 등 ${o.length}명` : ''}`, basis: '', alt: '이 학생에게서 실제로 관찰한 모습으로 바꾸어 쓰기' }); }); }
    }
    return records;
  }
  /** 기계적으로 고칠 수 있는 항목만 반영한 글 */
  function applyFixes(text, findings) {
    let end = Infinity, t = text;
    for (const x of findings.filter(x => x.fix !== undefined && x.end > x.start).sort((a, b) => b.start - a.start)) if (x.end <= end) { t = t.slice(0, x.start) + x.fix + t.slice(x.end); end = x.start; }
    return t.trim();
  }
  return { unbreak, garbled, applyFixes, person, limKey, AREAS, AREA_NAME, bytes, maskName, areaOf, tableToRecords, linesToRecords, parseBooks, matchBook, suggest, linesToBooks, rawMatch, checkIsbn, validIsbn, tableToBooks, checkAll, sentences, normT, squash };
})();
if (typeof module !== 'undefined') module.exports = Engine;
