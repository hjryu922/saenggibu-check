/* 인적사항(번호·성명·성별·주민등록번호·주소) 점검. 주민등록번호는 계산에만 쓰고 뒷자리는 화면과 파일에 내보내지 않는다 */
const Identity = (() => {
  const B = '기재요령 인적·학적사항 ‘학생정보’(중학교 37쪽)';
  const SIDO = '서울특별시|부산광역시|대구광역시|인천광역시|광주광역시|대전광역시|울산광역시|세종특별자치시|경기도|강원특별자치도|강원도|충청북도|충청남도|전북특별자치도|전라북도|전라남도|경상북도|경상남도|제주특별자치도';
  const SHORT = { 서울: '서울특별시', 부산: '부산광역시', 대구: '대구광역시', 인천: '인천광역시', 광주: '광주광역시', 대전: '대전광역시', 울산: '울산광역시', 세종: '세종특별자치시', 경기: '경기도', 강원: '강원특별자치도', 충북: '충청북도', 충남: '충청남도', 전북: '전북특별자치도', 전남: '전라남도', 경북: '경상북도', 경남: '경상남도', 제주: '제주특별자치도' };
  const digits = s => String(s ?? '').replace(/[\s\-–—]/g, '');
  /** 뒷자리를 가린다. 붙임표 없는 13자리는 ISBN일 수 있어 known에 있는 값만 가린다 */
  const mask = (s, known = []) => { s = String(s ?? ''); for (const k of known) if (k && k.length >= 13) s = s.split(k).join(hideOne(k)); return s.replace(/(^|\D)(\d{6})(\s?[-–—]\s?)(\d)\d{6}(?!\d)/g, '$1$2$3$4******'); };
  const hideOne = v => { const d = digits(v); return d.length === 13 ? `${d.slice(0, 6)}-${d[6]}******` : '*'.repeat(6); };
  const line = p => `성별 ${p.sex || '(비어 있음)'} · 주민등록번호 ${p.rrn ? hideOne(p.rrn) : '(비어 있음)'}`;

  /** → {y, sex} 또는 {bad: 까닭} */
  function parse(v, today = new Date()) {
    const d = digits(v); if (!/^\d{6}[\d*]{7}$/.test(d)) return { bad: '숫자 13자리(앞 6자리-뒤 7자리)가 아닙니다.' };
    const g = d[6]; if (g === '*') return { hidden: true }; if (g === '9' || g === '0') return { bad: '뒤 첫 자리는 1~8이어야 합니다.' };
    const y = ('1256'.includes(g) ? 1900 : 2000) + +d.slice(0, 2), m = +d.slice(2, 4), dd = +d.slice(4, 6), t = new Date(y, m - 1, dd);
    if (t.getMonth() !== m - 1 || t.getDate() !== dd) return { bad: '앞 6자리가 없는 날짜입니다.' }; if (t > today) return { bad: '생년월일이 오늘보다 뒤입니다. 앞 6자리와 뒤 첫 자리를 확인하세요.' };
    const given = /^[34]00000\d$/.test(d.slice(6)), sum = [2, 3, 4, 5, 6, 7, 8, 9, 2, 3, 4, 5].reduce((s, w, i) => s + w * +d[i], 0);
    return { y, sex: +g % 2 ? '남' : '여', odd: '1234'.includes(g) && !given && !d.includes('*') && (11 - sum % 11) % 10 !== +d[12] };
  }

  function check(records) {
    const rs = records.filter(r => r.person); if (!rs.length) return;
    const put = (r, sev, name, msg, start = 0, end = 0, x = {}) => r.findings.push({ start, end, q: r.text.slice(start, end), sev: r.ocr && sev === 'error' ? 'warn' : sev, name, msg, basis: B, ...x });
    const cls = new Map(); for (const r of rs) { const k = [r.file, r.grade, r.cls].join('|'); cls.has(k) ? cls.get(k).push(r) : cls.set(k, [r]); }
    const seen = new Map();
    for (const r of rs) {
      const p = r.person, nm = p.name.trim(), T = r.text;
      const has = p.has || { name: true, sex: true, rrn: true }; // 성명이나 주민등록번호 칸이 없는 양식이면 그 칸은 보지 않는다
      if (!has.name) { /* 칸 없음 */ } else if (!nm) put(r, 'error', '성명 확인', '성명이 비어 있습니다.');
      else { if (r.exact && /[가-힣]\s+[가-힣]/.test(nm)) put(r, 'error', '성명 확인', '성과 이름 사이를 띄지 않고 붙여 적습니다.'); if (/[^가-힣A-Za-z\s\-'’.,·()]/.test(nm)) put(r, 'warn', '성명 확인', '성명에 숫자나 기호가 섞여 있습니다. 주민등록표 등본(외국인은 여권 등)과 같은지 확인하세요.'); }
      if (!has.sex) { /* 칸 없음 */ } else if (!p.sex) put(r, 'error', '성별 확인', '성별이 비어 있습니다.'); else if (!/^[남여]$/.test(p.sex)) put(r, 'error', '성별 확인', '성별은 ‘남’ 또는 ‘여’로 적습니다.');
      if (!has.rrn) { /* 칸 없음 */ } else if (!p.rrn) put(r, 'error', '주민등록번호 확인', '주민등록번호가 비어 있습니다. 없는 학생은 외국인등록번호나 국내거소신고번호를 적고, 그것도 없으면 생년월일-3000000(남), 생년월일-4000000(여)으로 적습니다.');
      else {
        const z = p.z = parse(p.rrn);
        if (z.bad) put(r, 'error', '주민등록번호 확인', z.bad);
        else {
          if (z.sex && /^[남여]$/.test(p.sex) && z.sex !== p.sex) put(r, 'error', '성별과 주민등록번호 다름', `성별은 ‘${p.sex}’인데 주민등록번호 뒤 첫 자리는 ‘${z.sex}’에 해당합니다. 둘 중 하나가 잘못되었습니다.`);
          if (z.odd) put(r, 'warn', '주민등록번호 확인', '번호의 검증 숫자가 맞지 않습니다. 잘못 적힌 숫자가 없는지 등본과 견주어 보세요. 2020년 10월 이후 새로 받은 번호라면 맞을 수 있습니다.');
        }
        const d = digits(p.rrn); if (/^\d{13}$/.test(d)) seen.has(d) ? seen.get(d).push(r) : seen.set(d, [r]);
      }
      address(r, put);
    }
    for (const g of seen.values()) for (const r of g) { const o = g.find(x => x !== r && (x.no !== r.no || x.name !== r.name || x.cls !== r.cls)); if (o) put(r, 'error', '주민등록번호 중복', `${o.no}번 학생과 주민등록번호가 같습니다. 동성 쌍둥이에게 임시 번호를 적었다면 끝자리를 1, 2로 나눕니다.`); }
    for (const g of cls.values()) {
      const nos = g.map(r => +r.no), ys = g.map(r => r.person.z?.y).filter(Boolean), cnt = {}; ys.forEach(y => cnt[y] = (cnt[y] || 0) + 1); const top = +Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0];
      g.forEach((r, i) => {
        if (!r.no) put(r, 'error', '번호 확인', '번호가 비어 있습니다.'); else if (nos.indexOf(nos[i]) !== i) put(r, 'error', '번호 확인', `${r.no}번이 두 번 있습니다.`);
        else if (i && nos[i - 1] && nos[i] > nos[i - 1] + 1) put(r, 'warn', '번호 확인', `앞 학생이 ${nos[i - 1]}번입니다. 사이 번호는 전출한 학생인지, 빠진 학생인지 확인하세요.`);
        const y = r.person.z?.y; if (ys.length >= 5 && y && Math.abs(y - top) >= 2) put(r, 'warn', '출생 연도 확인', `${y}년생입니다. 학급에서 가장 많은 ${top}년생과 두 해 이상 차이 납니다.`);
      });
    }
  }
  function address(r, put) {
    const T = r.text; if (!T.trim()) return put(r, 'error', '주소 확인', '주소가 비어 있습니다.');
    if (r.exact) for (const m of T.matchAll(/[^\S\n]{2,}/g)) put(r, 'info', '띄어쓰기 중복', '공백이 두 칸 이상입니다.', m.index, m.index + m[0].length, { fix: ' ', basis: '' });
    let at = 0; const was = new Map();
    for (const raw of r.exact ? T.split('\n') : [T]) {
      const s = at + raw.length - raw.trimStart().length, L = raw.trim(), end = s + L.length; at += raw.length + 1; if (!L) continue; const say = (msg, x) => put(r, 'warn', '주소 확인', msg, s, end, x);
      const key = L.replace(/[\s,()·.\-]/g, ''), old = was.get(key); if (old) { const same = old === L; put(r, same ? 'error' : 'warn', '주소 중복', same ? '같은 주소가 두 번 적혀 있습니다.' : '같은 주소가 띄어쓰기나 쉼표만 다르게 두 번 있음.', s, end, { alt: '주소 변동이 아니면 한 건만 남길지 등본과 견주어 보기' }); continue; } was.set(key, L);
      const gap = /(?:로|길)\s*\d+(?:-\d+)?(\s+)(?=(?:제?\d+|[가-하A-Za-z])\s*(?:동|호|층))/.exec(L); if (gap) put(r, 'warn', '주소 확인', '건물 번호와 동·호수 사이에 쉼표가 없음.', s + gap.index, s + gap.index + gap[0].length, { alt: '등본의 표기와 견주어 보기' });
      const head = L.replace(/^[\d.\-\s()]*(?=[가-힣])/, ''), ab = new RegExp(`^(${Object.keys(SHORT).join('|')})(?:시|광역시|특별시|도)?(?=\\s)`).exec(head);
      if (!new RegExp(`^(?:${SIDO})`).test(head)) { if (ab) { const a = s + L.indexOf(head); put(r, 'warn', '주소 확인', '시·도 이름을 줄여 적었습니다. 등본과 같게 적습니다.', a, a + ab[0].length, { alt: SHORT[ab[1]], fix: SHORT[ab[1]], ask: true }); } else say('시·도 이름으로 시작하지 않습니다. 등본의 주소와 같은지 확인하세요.'); }
      const out = L.replace(/\([^)]*\)?/g, ' '), road = /[가-힣A-Za-z\d·.]+(?:로|길)\s*(?:지하\s*)?\d+/.test(out), lot = /[가-힣\d]+(?:동|리|가)\s+(?:산\s*)?\d+(?:-\d+)?(?:번지)?(?!\d|\s*[동호층])/.test(out);
      if (road && lot) say('도로명주소와 지번주소가 함께 있습니다. 등본의 주소와 같은지 확인하세요.'); else if (lot) say('지번주소로 보입니다. 등본의 도로명주소와 같은지 확인하세요.'); else if (!road) say('도로명과 건물번호가 보이지 않습니다. 주소가 끝까지 적혔는지 확인하세요.');
      if (/아파트|빌라|오피스텔|연립|다세대/.test(L) && !/\d\s*호/.test(L)) say('공동주택인데 호수가 보이지 않습니다. 동·호수까지 적혔는지 확인하세요.');
      if ((L.match(/\(/g) || []).length !== (L.match(/\)/g) || []).length) say('괄호의 짝이 맞지 않습니다. 주소가 중간에 잘렸는지 확인하세요.');
    }
  }
  return { check, parse, mask, hideOne, line };
})();
if (typeof module !== 'undefined') module.exports = Identity;
