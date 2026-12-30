/* 학교 체크리스트: 문서에서 항목을 뽑고(extract), 자동으로 볼 수 있는 방식으로 풀이한다(interpret). */
const Checklist = (() => {
  const TYPES = { link: '앱 점검항목과 연결', ban: '쓰면 안 되는 말', must: '꼭 들어갈 말', replace: '바꿔 쓸 말', max: '최대 글자수', min: '최소 글자수', manual: '직접 확인' };
  const BOOK = ['저자 다름', '도서명 다름', '찾지 못함', 'ISBN 없음', '검색 실패', '독서 입력 형식', '정기간행물 의심'];
  // [이름, 체크리스트 문구에서 찾을 말, 연결할 점검 결과 이름]
  const TOPICS = [
    ['글자수', /글자\s?수|바이트|byte|분량\s?초과/i, ['글자수 초과', '공통과목 합산 초과', '학년 합산 글자수 초과']],
    ['문맥·맞춤법', /문맥|맞춤법|오탈자|오타|비문|어법|호응|주술|문장\s?(?:이|의)?\s?(?:자연|매끄|흐름)|표준어/, ['맞춤법', '조사 확인', '되풀이', '문장 호응', '서술 시점', '긴 문장', '앞뒤 내용']],
    ['띄어쓰기', /띄어\s?쓰기|공백/, ['띄어쓰기 중복', '띄어쓰기', '띄어쓰기 오류', '표기 불일치', '외래어 표기']],
    ['문장부호', /문장\s?부호|마침표|온점|괄호|따옴표/, ['문장부호', '마침표 없음', '괄호·따옴표 짝']],
    ['문장 종결', /명사형|종결|어미/, ['문장 종결']],
    ['특수문자', /특수\s?문자|특수\s?기호|문단\s?번호|글머리/, ['특수문자', '문단 번호']],
    ['영문 표기', /영문|영어\s?(?:표기|약어)|외국어\s?표기|로마자/, ['영문 표기']],
    ['학생 간 같은 문장', /(?:동일|같은|중복|유사)(?:한|된|되는)?\s?(?:문장|문구|내용|기재|기록)|복사|붙여\s?넣/, ['학생 간 같은 문장']],
    ['미입력', /미입력|미기재|누락|빈\s?칸|빠진|빠짐|공란/, ['미입력']],
    ['학생 이름', /(?:다른|타)\s?학생|학생(?:의)?\s?(?:이름|성명|실명)/, ['다른 학생 이름', '본인 성명 포함']],
    ['개인정보', /개인\s?정보|주민\s?(?:등록)?번호|전화번호|연락처/, ['개인정보 노출']],
    ['공인어학시험', /어학\s?(?:시험|성적)|토익|토플|TOEIC|TOEFL/i, ['공인어학시험']],
    ['인증시험·경시대회', /인증\s?시험|경시\s?대회/, ['인증시험·경시대회']],
    ['수상·대회', /수상\s?(?:실적|사실|내용|관련)|교외상|표창|대회/, ['수상 실적', '대회 참가', '인증시험·경시대회']],
    ['모의고사·성적', /모의\s?고사|학력\s?평가|석차|백분위|등급|성적\s?관련/, ['모의고사·성적']],
    ['논문', /논문|학회|연구\s?보고서/, ['논문·학회 발표', '소논문·산출물']],
    ['도서 출간', /출간|출판/, ['도서 출간']],
    ['지식재산권', /특허|지식\s?재산|실용신안/, ['지식재산권']],
    ['해외 활동', /해외|어학\s?연수/, ['해외 활동']],
    ['부모 지위', /부모|학부모|친인척|가족|사회.{0,2}경제적/, ['부모의 사회·경제적 지위']],
    ['장학금', /장학/, ['장학금·장학생']],
    ['자격증', /자격증/, ['자격증']],
    ['사교육', /사교육|학원/, ['사교육']],
    ['방과후학교', /방과\s?후/, ['방과후학교']],
    ['온라인 강좌', /MOOC|KOCW|무크/i, ['K-MOOC 등 온라인 강좌']],
    ['영재교육', /영재/, ['영재교육 입력 위치']],
    ['대학명', /대학/, ['특정 대학명']],
    ['기관명', /기관\s?명|기관\s?이름|단체\s?명|기관[,·]|기관의/, ['특정 기관명']],
    ['상호명', /상호|업체|상표|브랜드|회사\s?명/, ['특정 상호명']],
    ['강사명', /강사/, ['강사명']],
    ['학교명', /학교\s?명|학교\s?이름|학교를\s?알\s?수|축제\s?명|별칭/, ['학교를 알 수 있는 내용', '우리 학교를 알 수 있는 내용']],
    ['생성형 AI', /AI|인공지능|챗\s?GPT/i, ['생성형 AI 출력 흔적']],
    ['독서·ISBN', /ISBN|도서|저자|독서|책\s?(?:제목|이름)/i, BOOK],
  ];
  const NEG = /금지|않|안\s?(?:됨|되|쓰)|말\s?것|말기|마세요|마시오|지양|삭제|제외|불가|없는|없음|없이|없도록|피하|피할|빼기|자제/, POS = /포함|반드시|꼭|들어가|들어\s?있|명시|있는지|있는가|기재(?:했|하였|되)|작성(?:했|하였|되)|적(?:었|혀)/;
  const words = s => String(s).split(/[,，、/·\n]|\s(?:및|또는|이나)\s/).map(x => x.replace(/^['"‘’“”「」\s]+|['"‘’“”「」\s]+$|\s*등$/g, '')).filter(Boolean);
  const topicOf = s => TOPICS.filter(t => t[1].test(s)).map(t => t[0]);
  function areaOf(text) {
    text = String(text).replace(/개세특/g, '개인별세부');
    const m = [[/행동\s?특성|종합\s?의견|행특|행발/, '행동특성'], [/개인별\s?세부|개세특/, '개인세특'], [/세부\s?능력|세특|교과\s?학습/, '세특'], [/자유\s?학기/, '자유학기'], [/자율\s?(?:활동|[·∙,ㆍ]?\s?자치)|자치\s?활동/, '자율·자치'], [/동아리/, '동아리'], [/진로\s?(?:활동|특기|희망)/, '진로'], [/봉사/, '봉사'], [/독서/, '독서'], [/일상\s?생활/, '일상생활'], [/수상\s?경력/, '수상']].filter(x => x[0].test(text)).map(x => x[1]);
    return m.length === 1 ? m[0] : '';
  }
  function interpret(text) {
    const t = text.replace(/\s+/g, ' ').trim(), q = [...t.matchAll(/['‘"“「『]([^'’"”」』‘“]{1,40})['’"”」』]/g)].map(m => m[1].trim()).filter(Boolean);
    let m;
    if ((m = /^(?:.*?[:：]\s*)?['‘"“]?([^'’"”→]{1,20}?)['’"”]?\s*(?:→|⇒|➔|->|=>)\s*['‘"“]?([^'’"”→(]{1,20}?)['’"”]?(?:\s*\(.*\)|\s*(?:으?로)?\s*(?:통일|수정|변경|표기).*)?$/.exec(t))) return { type: 'replace', value: `${m[1].trim()} → ${m[2].trim()}` };
    if (q.length === 2 && (/['’"”]\s?대신/.test(t) || (/통일|수정|변경|바꾸|바꿔|고쳐/.test(t) && !NEG.test(t)))) return { type: 'replace', value: `${q[0]} → ${q[1]}` };
    if ((m = /([\d,]{2,6})\s*(자|글자|바이트|byte)\s*(?:를|을|가)?\s*(이내|이하|까지|미만|초과|넘|이상)/i.exec(t))) { let n = +m[1].replace(/,/g, ''); if (/바이트|byte/i.test(m[2])) n = Math.floor(n / 3); return { type: m[3] === '이상' ? 'min' : 'max', value: String(n) }; }
    const quotedTopic = q.length && q.every(x => topicOf(x).length);
    if (q.length && !quotedTopic) { if (NEG.test(t)) return { type: 'ban', value: q.join(', ') }; if (POS.test(t)) return { type: 'must', value: q.join(', ') }; }
    const tp = topicOf(t); if (tp.length) return { type: 'link', value: tp.join(', ') };
    if (NEG.test(t) && (m = /^(.{2,60}?)\s*(?:등(?:의|과 같은)?\s*)?(?:과장\s?|추상\s?|상투\s?)?(?:표현|단어|용어|낱말)/.exec(t))) { const w = words(m[1]); if (w.length > 1 && w.every(x => x.length <= 10)) return { type: 'ban', value: w.join(', ') }; }
    return { type: 'manual', value: '' };
  }
  const BUL = /^\s*(?:[□☐☑■▢▣◦●○•‣▪▫◇◆✓✔※*·∙ㆍ-]|\(?\d{1,2}[.)]|[①-⑳]|[가-하][.)]|\(\d{1,2}\)|\(?[ivx]+[.)]|\d{1,2}\s+(?=[가-힣'‘"“]))\s*(?=\S)/;
  const clean = s => { let x = s.replace(/\s+/g, ' ').trim(), y; do { y = x; x = x.replace(BUL, '').trim(); } while (x !== y); return x.replace(/\s*(?:[□☐○◯O]\s*(?:예|네|아니오|아니요|확인|양호|미흡|적합|부적합|X|×)?\s*[/,]?\s*){1,4}$/u, '').replace(/\s*\((?:예|O)\s?[/,]\s?(?:아니오|아니요|X)\)$/, '').trim(); };
  const noise = s => s.length < 5 || !/[가-힣]{2}/.test(s) || /^(?:점검\s?(?:자|일|일자|항목|내용|사항|결과|표)|확인(?:자|란)?|비고|담당|작성자|결재|학년도?|일시|연번|순번|구분|영역|서명)[\s:：()\d.년월일인]*$/.test(s) || /(?:체크\s?리스트|점검표|점검\s?항목표|안내문?)\s*$/.test(s) || /^\d{4}\s?학년도[^.]{0,30}$/.test(s) || /^-?\s?\d+\s?-?$/.test(s) || /^(?:담임|담당|점검)\s?(?:교사|자)\s*[:：(]/.test(s);
  const make = (text, area) => ({ text: text.slice(0, 200), area: area || areaOf(text), ...interpret(text), on: true });
  function split(cell) { const p = cell.split('\n').map(x => x.trim()).filter(Boolean); if (p.length < 2) return p; if (p.some(x => BUL.test(x))) { const o = []; for (const x of p) BUL.test(x) || !o.length ? o.push(x) : o[o.length - 1] += ' ' + x; return o; } return [p.join(' ')]; }
  function fromTable(rows) {
    const sq = s => String(s ?? '').replace(/\s/g, ''); let col = -1, zone = -1, start = 0;
    for (let r = 0; r < Math.min(rows.length, 12) && col < 0; r++) { const c = rows[r].map(sq); const f = re => c.findIndex(x => x.length < 16 && re.test(x)); col = f(/^(세부)?(점검|확인|검토|체크)(내용|항목|사항|요소|리스트|관점|포인트)|^(내용|항목|유의사항|세부내용)$/); if (col >= 0) { zone = c.findIndex((x, i) => i !== col && /^(영역|구분|항목|분야|대상|기재영역)$/.test(x)); const d = c.findIndex(x => /^(세부)?(점검|확인|검토)(내용|사항)|^세부내용$/.test(x)); if (d >= 0 && d !== col) { zone = zone < 0 ? col : zone; col = d; } start = r + 1; } }
    if (col < 0) { const w = Math.max(0, ...rows.map(r => r.length)), avg = [...Array(w)].map((_, i) => rows.reduce((n, r) => n + (sq(r[i]).length >= 6 ? sq(r[i]).length : 0), 0)); col = avg.indexOf(Math.max(...avg)); zone = col > 0 ? 0 : -1; if (!(avg[col] > 0)) return []; }
    let z = ''; const out = [];
    for (const row of rows.slice(start)) { if (zone >= 0 && sq(row[zone])) z = String(row[zone]); for (const s of split(String(row[col] ?? ''))) { const t = clean(s); if (!noise(t)) out.push(make(t, areaOf(z))); } }
    return out;
  }
  function fromLines(lines) {
    const L = lines.map(x => (x.text ?? x).trim()).filter(Boolean), bul = L.filter(x => BUL.test(x)).length >= 2, out = []; let z = '', cur = null;
    for (const s of L) {
      const b = BUL.test(s), t = clean(s), short = t.replace(/\s/g, '').length <= 18;
      if (short && areaOf(t) && !NEG.test(t) && !POS.test(t) && !/[가요까음함임]\??$|→|:/.test(t)) { z = areaOf(t); cur = null; continue; }
      if (bul && !b) { if (cur && cur.t.length < 160 && !/[.?!]$/.test(cur.t) && (t.length < 5 || !noise(t))) cur.t += ' ' + t; continue; }
      if (noise(t)) { cur = null; continue; } cur = { t, z }; out.push(cur);
    }
    return out.map(x => make(clean(x.t), x.z));
  }
  function extract({ tables = [], lines = [] }) {
    const seen = new Set(), all = [...tables.flatMap(fromTable), ...fromLines(lines)].filter(x => { const k = x.area + x.text.replace(/\s/g, ''); return !seen.has(k) && seen.add(k); });
    return all.slice(0, 300);
  }
  const names = it => TOPICS.filter(t => String(it.value).split(',').map(x => x.trim()).includes(t[0])).flatMap(t => t[2]);
  const PROSE = ['세특', '개인세특', '자율·자치', '동아리', '진로', '자유학기', '행동특성', '일상생활', '기타'];
  const inArea = (it, rec) => it.area ? it.area === rec.area : it.type === 'link' || PROSE.includes(rec.area);
  /** 한 기록에 대한 체크리스트 결과 */
  function check(rec, items) {
    const f = [], T = rec.text; if (!T.trim()) return f;
    const add = (it, start, end, msg, fix) => f.push({ start, end, q: T.slice(start, end), sev: 'school', name: '학교 체크리스트', msg: `${msg} — ${it.text}`, basis: '우리 학교 체크리스트', ck: it.id, fix });
    for (const it of items) {
      if (it.on === false || !inArea(it, rec)) continue;
      const find = w => { const o = []; for (let i = T.indexOf(w); i >= 0; i = T.indexOf(w, i + w.length)) o.push(i); return o; };
      if (it.type === 'ban') for (const w of words(it.value)) for (const i of find(w)) add(it, i, i + w.length, '쓰지 않기로 한 말');
      if (it.type === 'must') { const no = words(it.value).filter(w => !T.includes(w)); if (no.length) add(it, 0, 0, `‘${no.join(', ')}’이(가) 없음`); }
      if (it.type === 'replace') { const [a, b] = String(it.value).split(/\s*(?:→|->|=>)\s*/); if (a && b) for (const i of find(a)) { const k = b.indexOf(a); if (k >= 0 && T.substr(i - k, b.length) === b) continue; add(it, i, i + a.length, `‘${b}’(으)로 바꾸기`, b); } }
      const n = +it.value, len = Math.ceil((rec.bytes || 0) / 3);
      if (rec.exact && n > 0 && it.type === 'max' && len > n) add(it, 0, 0, `${len}자로 ${n}자를 넘음`);
      if (rec.exact && n > 0 && it.type === 'min' && len < n) add(it, 0, 0, `${len}자로 ${n}자보다 적음`);
    }
    return f;
  }
  const hits = (it, rec, f) => f.ck === it.id || (it.type === 'link' && inArea(it, rec) && names(it).includes(f.name));
  const valid = a => (Array.isArray(a) ? a : []).slice(0, 500).filter(x => x && typeof x.text === 'string' && TYPES[x.type]).map((x, i) => ({ id: 'c' + i + '-' + Math.random().toString(36).slice(2, 7), text: x.text.slice(0, 200), area: typeof x.area === 'string' ? x.area : '', type: x.type, value: String(x.value ?? '').slice(0, 400), on: x.on !== false }));
  return { TYPES, TOPICS, extract, interpret, check, hits, names, valid, areaOf };
})();
if (typeof module !== 'undefined') module.exports = Checklist;
