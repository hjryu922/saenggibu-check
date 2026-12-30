/* 점검표 오른쪽 칸에 적을 짧은 글: [수정 필요] "표현" : 까닭 → 고칠 말 */
const Note = (() => {
  const KIND = ['', '수정 필요', '확인 필요', '확인 필요'];
  const SAY = { '조사 확인': '조사 오류', '외래어 표기': '외래어 표기', '띄어쓰기 중복': '띄어쓰기 두 칸', '띄어쓰기 오류': '띄어쓰기', '문장 종결': '문장 끝이 ‘~함, ~임’이 아님', '마침표 없음': '마침표 없음', '영문 표기': '영문 표기(한글이 원칙)', '한자·일본어 표기': '한글이 아닌 표기', '특수문자': '특수문자', '문단 번호': '문단 번호', '본인 성명 포함': '학생 본인의 성명이 들어 있음', '다른 학생 이름': '다른 학생의 이름', '서술 시점': '학생이 자신을 가리키는 말', '교사 입장의 서술': '교사가 한 일로 읽힘', '날짜 형식': '날짜 형식', '글자수 초과': '' };
  const cut = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
  /** 설명을 첫 문장과 나머지로 나눈다. 날짜나 숫자의 점에서는 나누지 않는다 */
  const halves = m => { const i = m.search(/[가-힣)’]\.\s/); return i < 0 ? [m, ''] : [m.slice(0, i + 1), m.slice(i + 2).trim()]; };
  /** ‘~입니다.’를 ‘~임’처럼 줄인다 */
  const brief = (s, noun) => s.trim().replace(/\.$/, '').replace(/([가-힣]+)$/, w => noun(w) || w);
  const ask = (s, noun) => /(?:하세요|해 주세요)\.?$/.test(s.trim()) ? s.trim().replace(/(?:하세요|해 주세요)\.?$/, '') : brief(s, noun);
  /** o: {kind, fix, near: 빈칸이 걸렸을 때 보여 줄 앞뒤 말, banned: 기재하면 안 되는 표현 규칙인가, noun: 종결어미를 명사형으로 바꾸는 함수, hide} */
  function line(f, o) {
    const noun = o.noun || (() => ''), hide = o.hide || (s => s), same = f.name === '학생 간 같은 내용', q = f.q.trim() ? `"${hide(cut(f.q.trim(), same ? 24 : 40))}" : ` : o.near ? `"${hide(o.near)}" : ` : '';
    let why, to = o.fix || ''; const [a, b] = halves(f.msg);
    if (same) { const n = f.msg.split(': ').at(-1), one = /문장/.test(f.msg); why = one ? `${n}과 같은 문장이 있음` : `${n}과 특기사항 전체가 똑같음`; to = one ? '한 학생의 문장을 다르게 작성' : '학생마다 다르게 작성'; }
    else if (f.isbn) why = f.name;
    else if (o.banned) { why = `기재할 수 없는 내용(${f.name})`; to = to || '빼거나 다른 말로 고치기'; }
    else if (SAY[f.name] && f.q) why = SAY[f.name];
    else { why = brief(a, noun); if (!to && b && b.length <= 60) to = ask(b, noun); if (why.length > 70) why = f.name; }
    if (!to) to = /비어 있/.test(why) ? '내용 입력' : o.kind === 1 ? '고치기' : '확인 후 그대로 두거나 고치기';
    return `[${KIND[o.kind]}] ${q}${hide(why)} → ${hide(to)}`;
  }
  /** 같은 문장 여러 개를 한 줄로: 번호가 많으면 앞의 몇만 적는다 */
  function many(fs, kind, hide = s => s) {
    const no = [...new Set(fs.flatMap(f => f.msg.split(': ').at(-1).match(/(?:\d+-\d+ )?\d+번/g) || []))], q = fs.slice(0, 3).map(f => `"${hide(cut(f.q.trim(), 18))}"`).join(', ');
    return `[${KIND[kind]}] ${q}${fs.length > 3 ? ' 등' : ''} : ${no.slice(0, 5).join(', ')}${no.length > 5 ? ' 등' : ''}과 같은 문장이 ${fs.length}개 있음 → 한 학생의 문장을 다르게 작성`;
  }
  /** 표가 없는 자료(PDF·그림·한글 등)를 나이스와 같은 모양의 표로 만든다. → {table, heads, where: Map(기록 → part)} */
  function sheet(rs, title, areaName, lines) {
    const any = k => rs.some(r => r[k]), raws = [...new Set(rs.flatMap(r => Object.keys(r.raw || {})))].slice(0, 6), areas = new Set(rs.map(r => r.area));
    const cols = [areas.size > 1 && ['영역', 14, r => areaName[r.area]], any('subject') && ['과목', 13, r => r.subject], any('grade') && ['학년', 6, r => r.grade], any('term') && ['학기', 6, r => r.term], any('no') && ['번 호', 6, r => r.no], any('name') && ['성  명', 11, r => r.name],
      rs.some(r => r.person) && ['성 별', 6, r => r.person?.sex], rs.some(r => r.person && r.person.has?.rrn !== false) && ['주민등록번호', 17, r => r.person?.rrnRaw], ...raws.map(k => [k, 13, r => r.raw?.[k]]), [rs.some(r => r.person) ? '주 소' : title, 78, r => r.text]].filter(Boolean);
    const n = cols.length, cl = rs.find(r => r.grade && r.cls), rows = [[], ['', `학교생활기록부 ${title}`], [], ['', cl && rs.every(r => r.cls === cl.cls) ? `${cl.hr || cl.grade}학년 ${cl.cls}반` : ''], ['', ...cols.map(c => c[0])]], heads = [4], heights = [8, 30, 8, 16, 30], where = new Map();
    for (const r of rs) { where.set(r, { r: rows.length, c: n, at: 0, cs: 0, len: r.text.length }); rows.push(['', ...cols.map(c => String(c[2](r) ?? ''))]); heights.push(Math.min(409, Math.max(28, lines(r.text, 76) * 13 + 8))); }
    const merges = [{ s: { r: 1, c: 1 }, e: { r: 1, c: n } }, { s: { r: 3, c: 1 }, e: { r: 3, c: n } }];
    cols.forEach(([k], c) => { if (!['과목', '학년'].includes(k)) return; for (let i = 5, j; i < rows.length; i = j) { for (j = i + 1; j < rows.length && rows[j][c + 1] === rows[i][c + 1] && (k === '과목' || rows[j][1] === rows[i][1]); j++) rows[j][c + 1] = ''; if (j - i > 1) merges.push({ s: { r: i, c: c + 1 }, e: { r: j - 1, c: c + 1 } }); } });
    return { table: { name: title, rows, geo: { merges, widths: [3, ...cols.map(c => c[1])], heights } }, heads, where };
  }
  return { line, many, sheet };
})();
if (typeof module !== 'undefined') module.exports = Note;
