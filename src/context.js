/* 문맥·표현 점검: 조사, 틀리기 쉬운 말, 되풀이, 앞뒤 호응. 모두 이 파일 안의 규칙으로만 보며 글을 밖으로 보내지 않는다 */
const Context = (() => {
  const ko = c => c >= '가' && c <= '힣';
  const jong = c => { const n = c.charCodeAt(0) - 0xac00; return n >= 0 && n < 11172 ? n % 28 : -1; };
  /* 받침 뒤 ‘는·가·로’, 모음 뒤 ‘은·이·과’는 다른 낱말과 겹치므로 생활기록부에 자주 나오는 이름씨에서만 본다 */
  const N = '학생|학급|학년|학교|학기|교실|수업|시간|활동|체험|봉사|동아리|진로|진학|직업|과목|교과|국어|영어|수학|과학|사회|역사|도덕|음악|미술|체육|기술|가정|정보|한문|발표|토론|토의|모둠|조원|부원|팀원|친구|친구들|학생들|급우|급우들|동료|선배|후배|선생님|부모님|책임감|자신감|성실함|배려심|협동심|이해심|리더십|집중력|표현력|창의력|사고력|이해력|관찰력|탐구력|문제|방법|과정|내용|주제|자료|보고서|작품|결과물|책|글|소설|그림|노래|영상|실험|관찰|조사|탐구|연구|의견|생각|마음|태도|자세|습관|능력|역할|노력|관심|흥미|호기심|꿈|목표|계획|규칙|질서|환경|문화|행사|축제|대회|경기|운동|연습|훈련|학습|공부|숙제|과제|질문|대답|설명|소감|감상|느낌|경험|기회|도움|협력|배려|존중|사랑|갈등|소통|대화|관계|공동체|모습|점|장점|단점|강점|특징|성격|성품|인성|재능|소질|지식|개념|원리|이론|현상|사례|문장|단어|어휘|표현|의미|인물|사건|배경|줄거리|교내|캠페인|프로그램|프로젝트'.split('|'), NS = new Set(N);
  const swap = { 을: '를', 를: '을', 은: '는', 는: '은', 이: '가', 가: '이', 과: '와', 와: '과', 으로: '로', 로: '으로' };
  const OK_EUL = /(?:가을|마을|노을|고을|지을|나을|이을|부을|그을|저을|들를)$/;
  /* 뒤에 붙어 다른 낱말이 되는 말: 이론가, 국어과 */
  const WORD = /^(?:음악|미술|체육|이론|소설|운동|활동|연구|탐구|작품|문장|역사|사회|국어|영어|수학|과학|기술|환경|교과|사랑|학습|연습|실험)(?:가|과)$/;
  /** [찾을 말, 바른 말, 앞뒤 조건] */
  const TYPO = [[/됬/g, '됐'], [/됌/g, '됨'], [/됀/g, '된'], [/돼(?=어|었|고|며|는|면|도록|기 |기를|지 ?않|지 ?못|지만|려고|므로|게|거나)/g, '되'], [/좋와/g, '좋아'], [/않되/g, '안 되'], [/않됨/g, '안 됨'], [/않함/g, '안 함'], [/낳은 (?=점수|성적|결과를 위)/g, '나은 '], [/가르켜/g, '가리켜'], [/가르킴/g, '가리킴'], [/바램(?=을 |이 |은 |으로 )/g, '바람'], [/치루(?=고|며|는|기)/g, '치르'], [/치루어|치뤄/g, '치러'], [/치루었|치뤘/g, '치렀'], [/잠궜/g, '잠갔'], [/담궜/g, '담갔'], [/어줍잖/g, '어쭙잖'], [/눈쌀/g, '눈살'], [/구지 (?=않|말)/g, '굳이 '], [/몇 일(?= |간|동)/g, '며칠'], [/그럴듯히/g, '그럴듯이'], [/생각컨대/g, '생각건대'], [/익숙치/g, '익숙지'], [/넉넉치/g, '넉넉지'], [/깔끔이(?= )/g, '깔끔히'], [/열심이(?= (?:하|노력|참여|공부|활동|임|수행|연습))/g, '열심히'], [/되(?=[서요](?![가-힣])|서[도는])/g, '돼'], [/역활/g, '역할'], [/몇일/g, '며칠', 1], [/웬지/g, '왠지'], [/어떻해/g, '어떡해'], [/금새(?![가-힣])/g, '금세', 1], [/오랫만/g, '오랜만'], [/오랜동안/g, '오랫동안'], [/설레임/g, '설렘'], [/문안(?=하게|한 |히 )/g, '무난'], [/뒤쳐(?=지|져|진|짐)/g, '뒤처'], [/깨닳/g, '깨닫'], [/틈틈히/g, '틈틈이'], [/꾸준이/g, '꾸준히'], [/솔직이/g, '솔직히'], [/깨끗히/g, '깨끗이'], [/곰곰히/g, '곰곰이'], [/일일히/g, '일일이'], [/꼼꼼이/g, '꼼꼼히'], [/묵묵이/g, '묵묵히'], [/성실이(?= )/g, '성실히'], [/희안(?=한|하)/g, '희한'], [/왠만/g, '웬만'], [/어의(?=없| 없)/g, '어이'], [/서슴치/g, '서슴지'], [/삼가하/g, '삼가'], [/알맞는/g, '알맞은'], [/걸맞는/g, '걸맞은'], [/통채/g, '통째'], [/널직/g, '널찍'], [/짧막/g, '짤막'], [/짜집기/g, '짜깁기'], [/함으로서/g, '함으로써'], [/하므로써/g, '함으로써'], [/있으므로써/g, '있음으로써'], [/([하되치기르리우보주두놓잊잃먹읽쓰])지 안(?=고 |는 |음|아 |았|으며|으려|은 )/g, '$1지 않'], [/않 (?=하|한|함|해|했|되|된|됨|돼)/g, '안 ', 1], [/([할갈올볼될알낼쓸줄풀이룰])수 ?(?=있|없)/g, '$1 수 ', 1], [/할려고/g, '하려고'], [/할려는/g, '하려는'], [/도와줌으로서/g, '도와줌으로써'], [/뿐만아니라/g, '뿐만 아니라'], [/적극적으러/g, '적극적으로'], [/북돋아주/g, '북돋아 주'], [/뛰여나/g, '뛰어나'], [/재빨르/g, '재빠르'], [/잠재력를/g, '잠재력을']];
  const REDUP = /^(한|두|세|네|하나|둘|셋|매우|아주|더|또|점점|서로|조금|차근|하루|매일|명|개|번|번째|걸음|발|뚝|꼭|참|너무|자꾸|빨리|천천히|다시|계속|그|이|저|각|각각|구석|마디|하나씩|뭐니|정말|진짜|그때|고루|한다|조목|차곡|또박|따로|이런|저런|그런|어떤|누가|굽이|송이|집집|글자|줄|장|권|편|차례|순간)$/;
  /** [앞말, 뒤에 와야 하는 말, 설명] */
  const PAIR = [
    [/(?:^|[\s,])(비록) /g, /지만|더라도|라도|으나|나 |나,|도 |도,|는데|을지언정|망정|언정|나마|만 /, '‘~지만, ~더라도’'],
    [/(?:^|[\s,])(왜냐하면|왜냐면) /g, /때문|까닭|이유|니까|거든/, '‘~때문임’'],
    [/(?:^|[\s,])(결코|도저히|좀처럼|여간) /g, /않|없|못|아니|아닌|아닐|아님|아닙|안 |안[되된됨돼]|말|모르|불가|어렵|힘들|금/, '‘~않다, ~없다’처럼 아니라는 말'],
    [/(?:^|[\s,])(아무리) /g, /도|들|지만|한들|라고|봤자|듯/, '‘~해도, ~더라도’'],
    [/(?:^|[\s,])(마치) /g, /처럼|듯|같|양 |인 양|비슷|마냥|만큼|느낌|기분|착각|비유|상통|다름|것과/, '‘~처럼, ~듯이’']];
  const OPP = [['소극적', '적극적'], ['내성적', '외향적'], ['불성실', '성실'], ['산만', '집중력이 (?:좋|뛰어|높)'], ['무책임', '책임감이 (?:강|투철|있)'], ['과묵', '수다']];
  const TURN = /지만|으나|하나 |이나 |했으나|였으나|더니|에서 벗어|극복|변화|변하|바뀌|점차|점점|차츰|처음|학기 초|초반|하였는데|는데|반면|때로|아니라|않|없|보다|도 하/;
  const quoted = T => { const q = []; for (const m of T.matchAll(/‘[^’\n]{0,80}’|“[^”\n]{0,120}”|"[^"\n]{0,120}"|'[^'\n]{0,80}'|『[^』\n]*』|「[^」\n]*」|《[^》\n]*》|<[^>\n]*>/g)) q.push([m.index, m.index + m[0].length]); return q; };

  /* ---------- 대안 만들기 ---------- */
  const setJong = (c, n) => String.fromCharCode(c.charCodeAt(0) - Math.max(0, jong(c)) + n), closed = s => jong(s.at(-1)) > 0;
  const BU = /(?:답|롭|렵|렴|깝|겁|럽|업|쉽|맙|돕|둡|눕|굽|줍|맵|곱|볍)$/;
  /** 줄기 → 명사형: 하→함, 있→있음, 돕→도움, 만들→만듦 */
  function noun(st) {
    if (/했$/.test(st)) return st.slice(0, -1) + '함'; if (/하였$/.test(st)) return st.slice(0, -2) + '함'; if (/됐$/.test(st)) return st.slice(0, -1) + '됨'; if (/되었$/.test(st)) return st.slice(0, -2) + '됨';
    const c = st.at(-1), j = jong(c); if (j < 0) return ''; if (j === 0) return st.slice(0, -1) + setJong(c, 16); if (j === 8) return st.slice(0, -1) + setJong(c, 10);
    if (BU.test(st) && !/(?:잡|입|뽑|씹|접)$/.test(st)) return st.slice(0, -1) + setJong(c, 0) + '움'; return st + '음';
  }
  /** 명사형 → 줄기: 함→하, 있음→있, 어려움→어렵. 모르면 '' */
  function stem(s) {
    const c = s.at(-1), p = s.at(-2) || ''; if (c === '음') return jong(p) > 0 ? s.slice(0, -1) : '';
    if (c === '움' && p) return /[배채키싸세비깨치피태지띄외끼]/.test(p) ? s.slice(0, -1) + '우' : jong(p) === 0 ? s.slice(0, -2) + setJong(p, 17) : '';
    const j = jong(c); return j === 16 ? s.slice(0, -1) + setJong(c, 0) : j === 10 ? s.slice(0, -1) + setJong(c, 8) : '';
  }
  /** 풀이말 끝 → 명사형 어미: 하였다→함, 있습니다→있음, 먹는다→먹음. 모르면 '' */
  function toNoun(w) {
    let m; if ((m = /^(.*?)(?:습니다|습니까)$/.exec(w)) && m[1]) return noun(m[1]);
    if ((m = /^(.+)(?:니다|니까)$/.exec(w)) && jong(m[1].at(-1)) === 17) return m[1].slice(0, -1) + setJong(m[1].at(-1), 16);
    if ((m = /^(.*?)(?:했어요|했지요|했죠|해요)$/.exec(w))) return m[1] + '함'; if (!/.다$/.test(w)) return '';
    const s = w.slice(0, -1); if (/[가-힣]는$/.test(s) && jong(s.at(-2)) > 0) return noun(s.slice(0, -1)); if (/.든$/.test(s)) return s.slice(0, -1) + '듦'; if (/이끈$/.test(s)) return s.slice(0, -1) + '끎'; if (/^[안산논운든건분문연돈둔끈]$/.test(s)) return ''; // 알다·살다처럼 ㄹ이 빠진 말은 가리기 어렵다
    if (jong(s.at(-1)) === 0 && !/[하되이나지리가오보주기치히키우르내서크쓰느뜨끄타켜펴자사두누추꾸배세떼메매대재새깨애개쉬뛰휘띄프쁘시비디티미러터]$/.test(s)) return s + '임'; // 이름씨 + 다: 문화다
    return jong(s.at(-1)) === 4 ? s.slice(0, -1) + setJong(s.at(-1), 16) : noun(s);
  }
  const ADJ = /(?:강|성실|우수|탁월|풍부|다양|온화|차분|활발|정확|꼼꼼|친절|세심|분명|뚜렷|원만|명랑|쾌활|침착|신중|투철|겸손|정직|훌륭|능숙|적합|철저|진지|순수|솔직|유연|예리|섬세|건강|특별|충분|부족|유능)하$|(?:뛰어나|좋|높|많|깊|넓|크|있|없|밝|바르|빠르|이)$/;
  /** 줄기 → ‘~다는’: 하→한다는, 강하→강하다는, 먹→먹는다는 */
  const quote = st => ADJ.test(st) ? st + '다는' : closed(st) ? (jong(st.at(-1)) === 8 ? st.slice(0, -1) + setJong(st.at(-1), 4) + '다는' : st + '는다는') : st.slice(0, -1) + setJong(st.at(-1), 4) + '다는';
  /** 긴 문장을 가운데에 가까운 ‘~며, ~고’에서 둘로 나눈다 */
  function splitAt(s) {
    let best = null; for (const m of s.matchAll(/([가-힣]+?)(으며|며|고)(,? )(?=[가-힣])/g)) {
      if (/^(?:그리|라|다|이라|하라|한다|보)$/.test(m[1]) || /(?:다|라|자|냐)$/.test(m[1]) || m.index < 25 || s.length - m.index < 25) continue; const st = m[1], n = /^이$/.test(st) ? '임' : m[2] === '고' && [17, 7, 19].includes(jong(st.at(-1))) ? '' : noun(st); if (!n) continue;
      const d = Math.abs(m.index - s.length / 2); if (!best || d < best.d) best = { d, i: m.index, len: m[0].length, n };
    } return best && { i: best.i, len: best.len, to: best.n + '. ' };
  }
  const SYN = { 통해: '‘~(으)로’, ‘~하면서’', 활동에: '‘과정에’, ‘일에’', 활동을: '‘과제를’, ‘일을’', 친구들과: '‘급우들과’, ‘함께’', 친구들의: '‘급우들의’', 친구들에게: '‘급우들에게’', 자신의: '‘스스로의’, 또는 빼기', 적극적으로: '‘앞장서서’, ‘능동적으로’', 성실하게: '‘꾸준히’, ‘빠짐없이’', 다양한: '‘여러’, ‘갖가지’', 매우: '‘무척’, 또는 빼기', 태도를: '‘자세를’, ‘모습을’', 모습을: '‘태도를’, ‘자세를’', 노력을: '‘힘씀을’, ‘애씀을’', 대해: '‘~을/를’, ‘~에 관해’', 위해: '‘~하려고’, ‘~하도록’' };

  /** add(시작, 끝, 심각도, 이름, 설명, 근거, 고칠 말, 대안). 대안은 글(문자열)이거나 { s, e, to, show } 로 그 자리를 바꾼다 */
  function check(T, S, add, exact = true) {
    const Q = quoted(T), inQ = i => Q.some(q => i >= q[0] && i < q[1]), hit = new Set();
    const put = (s, e, ...x) => { if (inQ(s) || hit.has(s)) return; hit.add(s); add(s, e, ...x); };
    const ko = c => c >= '가' && c <= '힣';
    for (const [re, to, head] of TYPO) for (const m of T.matchAll(re)) {
      let s = m.index, e = s + m[0].length; if (head && s && ko(T[s - 1])) continue; if (/^금세/.test(to) && ko(T[e])) continue;
      const mid = to.replace('$1', m[1]), a = s, b = e; while (s && ko(T[s - 1])) s--; if (!/ $/.test(m[0])) while (e < T.length && ko(T[e])) e++; // 낱말 전체를 보여 준다
      const fix = T.slice(s, a) + mid + T.slice(b, e); put(s, e, 'warn', '맞춤법', `‘${fix.trim()}’ 표기가 맞는지 확인하세요.`, '', fix);
    }
    const pairAlt = (w, i, s, x, core) => {
      if (/^왜냐/.test(w)) { const st = stem(core); return st && x.start + core.length ? { s: x.start + core.length - 1 - (/[음움]$/.test(core) ? 1 : 0), e: x.start + core.length, to: st.slice(core.length - 1 - (/[음움]$/.test(core) ? 1 : 0)) + '기 때문임', show: `…${(st + '기 때문임').slice(-18)}` } : '문장 끝을 ‘~하기 때문임’으로 고치기'; }
      const rest = s.slice(i + w.length + 1); if (w === '비록') { const m = /([가-힣]+)(고|며) /.exec(rest); if (m && !/[다라자]$/.test(m[1])) { const p = i + w.length + 1 + m.index; return { s: x.start + p, e: x.start + p + m[0].length - 1, to: m[1] + '지만', show: `비록 ${rest.slice(0, m.index).slice(-20)}${m[1]}지만 …` }; } }
      return { s: x.start + i, e: x.start + i + w.length + 1, to: '', show: `‘${w}’을(를) 빼고 “${rest.slice(0, 24)}${rest.length > 24 ? '…' : ''}”` };
    };
    const topicAlt = (w, s, x, core) => { const st = stem(core); if (!st) return '문장 끝을 ‘~라는 점임’으로 고치기'; const to = /이유|까닭|계기/.test(w) ? st + '기 때문임' : /꿈|목표|희망/.test(w) ? st + (closed(st) ? '는' : '는') + ' 것임' : quote(st) + ' 점임'; let k = 0; while (k < core.length && core[k] === to[k]) k++; return { s: x.start + k, e: x.start + core.length, to: to.slice(k), show: `${core.length > 26 ? '…' : ''}${to.slice(-26)}` }; };
    const meAlt = (w, s) => { const own = /의$/.test(w), n = w === '저희' ? '모둠원들이' : own ? '자신의' : ''; return n ? { s, e: s + w.length, to: n, show: n } : { s, e: s + w.length + 1, to: '', show: `‘${w}’를 빼고 “${T.slice(s + w.length + 1, s + w.length + 21)}…”` }; };
    const longAlt = (w, s) => { const to = w.replace(/([가-힣]{2}(?:을|를|에서|으로|하고|하며|하여|하는|있는|적인|에게|통해|위해|에))(?=[가-힣]{2})/g, '$1 '); return to === w ? '낱말 사이를 띄어 쓰기' : { s, e: s + w.length, to, show: to }; };
    const cutAlt = (s, x) => { const c = splitAt(s); return c ? { s: x.start + c.i, e: x.start + c.i + c.len, to: c.to, show: `…${s.slice(Math.max(0, c.i - 14), c.i)}${c.to}${s.slice(c.i + c.len, c.i + c.len + 14)}…` } : '이어진 내용을 두세 문장으로 나누기'; };
    // 조사
    for (const m of T.matchAll(/[가-힣]{2,}/g)) {
      const w = m[0], e = m.index + w.length; let p = '', st = '';
      if (w.endsWith('으로') && w.length > 2) { st = w.slice(0, -2); const j = jong(st.at(-1)); if (j === 0 || j === 8) p = '으로'; }
      else { const c = w.at(-1); st = w.slice(0, -1); const j = jong(st.at(-1));
        if (c === '를' && j > 0 && !OK_EUL.test(w)) p = c; else if (c === '을' && j === 0 && !OK_EUL.test(w)) p = c; else if (c === '와' && j > 0 && (st.length > 1 || NS.has(st))) p = c;
        else if (((c === '은' || c === '이' || c === '과') && j === 0 || (c === '는' || c === '가') && j > 0 || c === '로' && j > 0 && j !== 8) && NS.has(st) && !WORD.test(w)) p = c; }
      if (p) put(m.index, e, 'warn', '조사 확인', `받침에 맞는 조사는 ‘${st + swap[p]}’입니다.`, '', st + swap[p]);
    }
    for (const m of T.matchAll(/([가-힣]*(?:[가-힣]을을|를를|에서에서|에게에게|으로으로|하며하며|하고하고|함함|했했|였였))(?=[\s.,]|$)/g)) if (!/[가마노고]을을$|포함함$/.test(m[0])) put(m.index, m.index + m[0].length, 'warn', '되풀이', '같은 글자가 두 번 들어간 것 같습니다.', '', m[0].replace(/(을)을$|(를)를$|(에서)에서$|(에게)에게$|(으로)으로$|(하며)하며$|(하고)하고$|(함)함$|(했)했$|(였)였$/, (x, ...g) => g.slice(0, 10).find(Boolean)));
    // 이어서 두 번 적은 말
    for (const m of T.matchAll(/([가-힣]{2,})(\s+)(?=([가-힣]+))/g)) if (m[1] === m[3] && !REDUP.test(m[1])) put(m.index, m.index + m[0].length + m[3].length, 'warn', '되풀이', `‘${m[1]}’이(가) 이어서 두 번 적혀 있습니다.`, '', m[1]);
    for (const m of T.matchAll(/([가-힣]+)를 ([가-힣]+)[을를] (?=[가-힣])/g)) if (NS.has(m[1]) && NS.has(m[2])) put(m.index, m.index + m[0].length - 1, 'info', '문장 호응', '‘~을/를’이 잇달아 나옵니다. 하나를 ‘의’나 다른 말로 바꿀지 확인하세요.', '', undefined, { s: m.index, e: m.index + m[1].length + 1, to: m[1] + '의', show: `${m[1]}의 ${m[0].slice(m[1].length + 2).trim()}` });
    const seen = new Map();
    for (const x of S) {
      const s = x.s, core = s.replace(/[.!?\s"'”’」』)\]]+$/, ''), key = core.replace(/\s/g, '');
      if (key.length >= 12) { if (seen.has(key)) put(x.start, x.start + core.length, 'warn', '되풀이', '앞에 나온 문장과 똑같습니다.', '', undefined, { s: x.start, e: x.end ?? x.start + s.length, to: '', show: '되풀이된 이 문장을 지우기' }); seen.set(key, 1); }
      for (const [re, need, how] of PAIR) for (const m of s.matchAll(re)) { const i = m.index + m[0].indexOf(m[1]); if (!need.test(s.slice(i + m[1].length))) put(x.start + i, x.start + i + m[1].length, 'warn', '문장 호응', `‘${m[1]}’ 뒤에 어울리는 ${how}이 보이지 않습니다.`, '', undefined, pairAlt(m[1], i, s, x, core)); }
      const t = /(?:^|\s)((?:장점|단점|강점|특징|꿈|목표|장래 ?희망|이유|까닭|계기)(?:은|는))\s/.exec(s);
      if (t && !/[,;]/.test(core) && core.length < 90 && /(?:함|됨|김|침|줌|남|강함|뛰어남|높음|많음|좋음)$/.test(core) && !/(?:것|점|데|때문|위함|있음|없음|같음|다름|다양함|분명함|뚜렷함|확고함)[가-힣]{0,2}$/.test(core)) put(x.start + t.index + t[0].indexOf(t[1]), x.start + t.index + t[0].indexOf(t[1]) + t[1].length, 'info', '문장 호응', `‘${t[1]}’으로 시작한 문장은 보통 ‘~라는 점임, ~인 것임, ~임’으로 끝납니다. 앞뒤가 맞는지 확인하세요.`, '', undefined, topicAlt(t[1], s, x, core));
      for (const m of s.matchAll(/(?:^|\s)(저는|제가|저의|내가|나의|저희)(?=\s)/g)) put(x.start + m.index + m[0].indexOf(m[1]), x.start + m.index + m[0].length, 'warn', '서술 시점', '학생이 스스로를 가리키는 말입니다. 교사가 관찰해 쓴 글로 바꿔야 하는지 확인하세요.', '', undefined, meAlt(m[1], x.start + m.index + m[0].indexOf(m[1])));
      const cut = /^(을|를|은|는|의|에|에서|으로|에게|하고|하며|하여|하는|했으며|하였으며|되어|되며) /.exec(s); if (exact && cut) put(x.start, x.start + cut[1].length, 'warn', '문장 호응', '문장 앞부분이 잘린 것처럼 보입니다. 붙여넣을 때 빠진 말이 있는지 확인하세요.', '', undefined, { s: x.start, e: x.start + cut[0].length, to: '', show: `앞에 빠진 말을 넣거나, ‘${cut[1]}’을(를) 지우고 “${s.slice(cut[0].length, cut[0].length + 20)}…”로 시작하기` });
      const cnt = new Map(); for (const m of s.matchAll(/[가-힣]{2,}/g)) if (!/^(있는|하는|대한|위한|통해|위해|또한|그리고|것을|것이|학년|학기|시간|모든|여러|다른|함께|관한|대해|하고|하여|있고|있으며|있음을|이해하여|이해하고|활용하여)$/.test(m[0]) || /^(통해|위해)$/.test(m[0])) { const n = (cnt.get(m[0]) || 0) + 1; cnt.set(m[0], n); if (n === 3) put(x.start + m.index, x.start + m.index + m[0].length, 'info', '되풀이', `한 문장에 ‘${m[0]}’이(가) 세 번 이상 나옵니다. 다른 말로 바꾸거나 문장을 나눌지 확인하세요.`, '', undefined, `두 번째부터는 ${SYN[m[0]] || '빼거나 ‘이’, ‘그’처럼 받는 말'}(으)로 바꾸기`); }
      if (exact) for (const m of s.matchAll(/[가-힣]{16,}/g)) put(x.start + m.index, x.start + m.index + m[0].length, 'info', '띄어쓰기', '띄어쓰기 없이 길게 이어진 말입니다.', '', undefined, longAlt(m[0], x.start + m.index));
      if (core.length > 200) put(x.start, x.start + Math.min(20, core.length), 'info', '긴 문장', `한 문장이 ${core.length}자입니다. 나누어 쓰면 뜻이 분명해집니다.`, '', undefined, cutAlt(s, x));
    }
    for (const [a, b] of OPP) { const i = T.search(new RegExp(a)), n = new RegExp((a === '불성실' ? '(?:^|[^불])' : '') + b).exec(T); if (i >= 0 && n && !TURN.test(T)) put(i, i + a.length, 'info', '앞뒤 내용', `같은 글에 ‘${n[0].trim()}’이라는 내용도 있어 서로 어긋나 보입니다.`, '', undefined, `둘 가운데 하나를 지우거나 ‘처음에는 ${a}이었으나 점차 달라짐.’처럼 변화를 함께 적기`); }
  }
  /* ---------- 걸린 말이 문맥에서도 그 뜻인지 가리기 ---------- */
  /* 성씨와 같은 글자로 시작하는 보통 낱말. ‘지시와 선수’의 ‘지시와’처럼 이름으로 잘못 읽는 것을 막는다 */
  const COMMON = new Set(('강의 강조 강점 강화 고객 고민 고생 고전 고집 고통 공감 공간 공개 공격 공공 공기 공동 공부 공식 공연 공유 공정 구간 구단 구분 구상 구성 구역 구조 구현 국가 국경 국내 국민 국어 국제 국회 권리 권한 금메 금지 금융 기간 기계 기관 기구 기능 기대 기록 기본 기사 기술 기억 기업 기존 기준 기초 기호 기회 기후 길이 나눔 남녀 남성 남자 남학 노래 노력 노동 노인 도구 도덕 도시 도움 도전 도입 도중 도착 마음 마을 마지 마련 명령 명예 모두 모둠 모든 모델 모범 모습 모임 모집 목표 문과 문단 문맥 문법 문서 문자 문장 문제 문학 문화 민족 민주 반대 반복 반응 반장 반칙 방과 방법 방송 방식 방안 방어 방향 배경 배구 배려 배역 배움 백제 변경 변화 서로 서양 서울 석차 선거 선발 선배 선생 선수 선정 선택 선행 설명 설정 성격 성공 성과 성실 성장 성적 성취 소감 소개 소년 소녀 소리 소비 소설 소속 소식 소재 소통 손님 송구 수비 신뢰 신문 신분 신앙 신입 신체 신화 신호 심리 심사 심판 안내 안전 안정 양보 양상 양성 양식 어른 여러 여성 여자 여행 연구 연결 연기 연령 연설 연습 연주 연출 염려 오늘 오전 오후 왕자 용기 우리 우선 우수 우승 우정 우주 원리 원인 원칙 위기 위로 위원 위치 위험 유명 유의 유지 유럽 유학 유형 육상 은행 이것 이념 이동 이론 이름 이번 이상 이용 이웃 이유 이전 이해 이후 인간 인공 인권 인기 인도 인류 인물 인사 인상 인생 인성 인식 인원 인정 임무 임원 장기 장난 장래 장르 장면 장소 장애 장점 장치 전개 전교 전국 전기 전략 전문 전반 전설 전술 전시 전자 전쟁 전체 전통 전학 전후 정규 정답 정당 정도 정리 정보 정부 정상 정서 정식 정신 정의 정책 정치 정확 제시 제안 제작 제출 제품 제한 조건 조별 조사 조상 조언 조율 조작 조장 조직 조합 조화 주관 주도 주말 주민 주변 주심 주역 주연 주요 주위 주의 주인 주자 주장 주전 주제 주체 지각 지구 지금 지능 지도 지리 지방 지시 지식 지역 지원 지위 지적 지정 지지 지혜 지휘 진로 진리 진출 진행 차례 차이 채점 책임 천재 최고 최근 최선 최초 추구 추천 추첨 축구 탁구 편지 표면 표시 표정 표준 표현 하나 하루 학급 학교 한국 한글 한복 현대 현상 현실 현장 현재 황금 후보 후배').split(' '));
  /** 세 글자가 사람 이름이 아니라 ‘낱말+토’이거나 보통 낱말인가 */
  function plain(x) {
    const st = x.slice(0, -1), e = x.at(-1); if (/[를와의에는된할될던과적들님등측씩께팀편급측했였]$/.test(e)) return true;
    if (COMMON.has(st) && /[은이가도로한인만을자부별생원권성력용형화체간팬장단]/.test(e)) return true;
    return /^(?:지도자|전문가|한국인|주인공|연예인|장애인|유망주|공격수|수비수|남학생|여학생|전교생|신입생|유명한|우수한|성실한|이러한|노련한|유능한|이처럼|어린이|어떤가|여러분|모서리|마지막|우리나|한마디|진정한|최우수|구체적|정치인|기업인|국회의|원하는|공정한|강인한|고독한|위대한|현명한|안전한|정확한|주요한|신중한|함께한|노리던|이끄는|이기는|모든일)$/.test(x);
  }
  /** 규칙에 걸린 말이 그 뜻으로 쓰였으면 true. id: 규칙 이름, T: 글, a~b: 걸린 자리 */
  function fits(id, T, a, b) {
    const q = T.slice(a, b), L = T.slice(Math.max(0, a - 12), a), R = T.slice(b, b + 24), prev = T[a - 1] || '', st = Math.max(T.lastIndexOf('.', a - 1), T.lastIndexOf('\n', a - 1)) + 1, en = T.slice(b).search(/[.\n]/), S = T.slice(st, en < 0 ? T.length : b + en);
    if (/^[A-Za-z]/.test(q) && /[A-Za-z]/.test(prev) || /[A-Za-z]$/.test(q) && /^[a-z]/.test(R)) return false; // 다른 영어 낱말의 일부: permit 속의 MIT
    if (id === 'lecturer') {
      const m = /^([가-힣]{3})(\s?)(강사|교수|박사|작가|감독|변호사|대표|소장|선수)$/.exec(q); if (!m) return true; const [, x, , w] = m, said = /^(?:님|께|의 (?:강연|특강|강의))/.test(R);
      if (plain(x) && !(said && /[은이가도로한인만을]$/.test(x) && !/^(?:유명한|우수한|성실한|이러한|노련한|유능한)$/.test(x))) return false;
      if (/^(?:권|단|촌|들|\s?(?:교체|선발|선출|명단|배치|등록|구성|대기|역할|생활|보호|입장))/.test(R) && /선수|대표/.test(w)) return false;
      if (w === '교수' && /^(?:·|법|\s?학습)/.test(R) || w === '대표' && /^(?:적|하[는여며고]|되|성|자|작|곡)/.test(R) || w === '감독' && /^(?:하|관|상)/.test(R) || w === '작가' && /^(?:주의|론)/.test(R) || w === '박사' && /^\s?과정/.test(R) || w === '소장' && /^(?:품|하|한 |된)/.test(R)) return false;
      // 강사가 아닌 유명인·저자를 다룬 글은 강사명이 아니다: 강연을 듣거나 만난 문맥일 때만 본다
      return w === '강사' || /강연|강의|특강|초청|초빙|멘토|북\s?토크|만남|만나|세미나|질의|강사|연수|워크숍|상담|직업인|지도(?:를 받|로 )|듣[고는]|들음|들으|들은|들어 |배우고|배우며|배움|의 (?:수업|이야기|설명)/.test(S);
    }
    if (id === 'parent') {
      if (/학$/.test(prev) && /^부모/.test(q) || /[가-힣]/.test(prev) && /^(?:이모|고모|삼촌|아빠|엄마)/.test(q) || /^이모(?:티콘|저모|작)|^아빠진/.test(q)) return false; // 학부모, 사고모형, 이모티콘
      const k = /(?:의사|교수|변호사|판사|검사|약사|간호사|회계사|세무사|공무원|경찰|군인|대표|사장|임원|직업|직장|회사|사업|병원|근무|운영|종사|재직|교사)$/.exec(q)?.[0], mid = k ? q.slice(0, -k.length) : '', near = mid.slice(-1);
      if (!k) return true;
      if (k === '의사' && /^(?:소통|결정|표현|를 (?:존중|묻|물|표현|전달|밝|확인)|가 (?:있|우선))/.test(R)) return false;
      if (k === '판사' && near === '출' || k === '사장' && /[공농행]$/.test(near) || k === '회사' && near === '사' || k === '사업' && near === '봉') return false;
      if (k === '검사' && (/^(?:지|를 (?:하|받|실시|해)|결과|함)/.test(R) || /(?:시력|건강|성격|적성|심리|신체) ?$/.test(mid))) return false;
      if (k === '병원' && /^(?:에 (?:입원|모시|다니|가|계)|에서 (?:치료|진료)|놀이|비)/.test(R)) return false;
      if (k === '대표' && /^(?:로|적|하|해)/.test(R) || k === '임원' && /(?:학급|학생회|자치회|학교) ?$/.test(mid) || k === '운영' && /(?:학급|모둠|부스|동아리|행사|프로그램)[을를]? ?$/.test(mid)) return false;
      if (k === '직업' && /^ ?(?:체험|탐색|탐구|조사|카드|박람회|관|흥미|윤리)/.test(R) && !/^부모님?의? ?직업/.test(q)) return false;
      if (k === '교사' && /(?:와|과|,|·|및) ?(?:담임 ?|상담 ?)?$/.test(mid)) return false; // 부모와 교사
      return true;
    }
    if (id === 'award') return !(/^수상한/.test(q) && /^ ?(?:사람|소리|점|행동|남자|여자|그녀|물건|손님|기운|분위기|집|이웃|흔적)/.test(R) || q === '상장' && (/[비무]$/.test(prev) || /^ ?(?:기업|회사|주식|종목|예정|된|됐|되|폐지|은 신주)/.test(R)) || q === '입상' && (/여래 ?$|석불 ?$|청동 ?$/.test(L) || /^(?:과|을 (?:조각|만들)| ?\()/.test(R)) || /수상함$/.test(q) && /(?:이|가|함을) ?$/.test(L) && /느끼|느낌/.test(R));
    if (id === 'org' && q === '나사') return !/조이|조여|풀|못|드라이버|볼트|너트|구멍|돌리|돌려|나무|목공|부품|공구/.test(S);
    if (id === 'brand' && q === '애플') return !/^ ?(?:파이|망고|민트|주스|수박)/.test(R);
    if (id === 'private') return !(q === '인강' && prev === '라' || q === '학원' && /^ ?도시/.test(R));
    if (id === 'lang' && q === '토플') return !/^(?:러|라)/.test(R);
    if (id === 'univ' && /대$/.test(q)) return !/^로(?![ ,.]*(?:진학|입학|가|견학|탐방))/.test(R);
    if (id === 'patent' && q === '특허') return !/^(?:청| ?제도| ?법| ?권의 (?:개념|의미)|의 (?:개념|의미|뜻))/.test(R);
    if (id === 'mock' && q === '내신') return prev !== '국';
    return true;
  }
  /** 명단의 이름이 글에 이름으로 나온 자리들. 보통 낱말과 겹쳐 가리기 어려우면 sure = false */
  const SUF = /^(?:이|가|은|는|을|를|의|와|과|도|만|께|야|아|님|군|양|랑|에게|한테|보다|처럼|하고|부터|까지|이가|이는|이를|이와|이의|이도|이에게|이랑|으로|로| ?학생[가-힣]{0,3})?(?![가-힣])/;
  function named(T, n) {
    const o = []; for (let i = T.indexOf(n); i >= 0; i = T.indexOf(n, i + n.length)) if (!(i && ko(T[i - 1])) && SUF.test(T.slice(i + n.length))) o.push({ i, sure: !(n.length === 3 && COMMON.has(n.slice(0, 2)) && /[은이가도로한인만을라]$/.test(n)) }); return o;
  }

  return { check, fits, named, plain, noun, stem, toNoun, closed, splitAt, NAMES: ['맞춤법', '조사 확인', '되풀이', '문장 호응', '서술 시점', '긴 문장', '앞뒤 내용'] };
})();
if (typeof module !== 'undefined') module.exports = Context;
