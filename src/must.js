/* 필수 점검표: 점검표의 항목과, 앱이 스스로 볼 수 있는 항목의 추가 점검(extra). 여기에 걸리면 ‘수정 필요’로 올린다(mark) */
const Must = (() => {
  const NM = '필수 점검표', PROSE = ['세특', '개인세특', '자율·자치', '동아리', '진로', '자유학기', '행동특성', '일상생활', '기타'], ALLIN = ['미입력'];
  // [항목, 점검 내용, 걸리는 점검 이름('RULES' = 기재요령 금지 항목 전부), 볼 영역, 덧붙이는 말]. 앱이 파일에서 볼 수 있는 항목만 둔다
  const ITEMS = [
    ['전 영역', '문장으로 서술하는 경우 명사형 종결어미와 마침표 사용(~함.)', ['문장 종결', '마침표 없음', '문장부호']],
    ['전 영역', '오타 및 현저한 문맥 이상 있는지 확인', ['맞춤법', '조사 확인', '되풀이', '문장 호응', '서술 시점', '외래어 표기']],
    ['전 영역', '한글 입력 원칙 준수(한자, 일어, 부득이한 경우 아닌 영문 입력 등 원칙적으로 불가)', ['영문 표기', '한자·일본어 표기'], null, '부득이한 영문은 ‘허용할 말’에 넣으면 빠집니다'],
    ['전 영역', '수상경력 이외의 영역에 ‘대회’ 용어 및 대회 참가 사실 기재하면 안 됨.', ['대회 참가', '수상 실적', '인증시험·경시대회']],
    ['전 영역', '생기부 기재 금지 내용 있는지 확인(2026 학교생활기록부 기재요령 참조)', ['RULES', '개인정보 노출', '다른 학생 이름', '본인 성명 포함', '우리 학교를 알 수 있는 내용', '글자수 초과', '공통과목 합산 초과', '학년 합산 글자수 초과', '특수문자', '문단 번호']],
    ['출결상황', '출결특기사항 ‘개근’ 입력의 적절성 여부 확인(수업일수가 다른 중도 입학·취학·편입학생의 경우 ‘개근’이 입력되지 않도록 유의)', ['개근 확인'], ['출결']],
    ['출결상황', '장기결석 5일 이상, 기타결석 1일 이상 출결특기사항에 사유 기재', ['결석 사유 확인'], ['출결']],
    ['수상경력', '교외상 입력 금지', ['교외상 의심'], ['수상']],
    ['수상경력', '교내상 수상실적 기재의 적절성 확인(수상명, 공동수상, 등급(위), 참가대상, 참가인원 등)', ['수상 기재 확인'], ['수상']],
    ['창체활동', '(자율)이수시간 확인(결시생), 모든 학생을 대상으로 특기사항 입력', [...ALLIN, '이수시간 확인'], ['자율·자치']],
    ['창체활동', '(자율)학급 학생자치회 회장/부회장, 전교 학생자치회 임원의 활동 기재 여부와 날짜 형식 확인', ['임원 재임기간', '날짜 형식'], ['자율·자치']],
    ['창체활동', '(동아리-창체동아리)이수시간 확인(결시생), 모든 학생을 대상으로 특기사항 입력', [...ALLIN, '이수시간 확인'], ['동아리']],
    ['창체활동', '(동아리-자율동아리)자율동아리명만 학년당 1개 기재, 이수시간·특기사항 입력 금지, 학기 중 구성된 경우 기재 불가', ['자율동아리 기재'], ['동아리']],
    ['창체활동', '(동아리-학교스포츠클럽)이수시간 확인(결시생), 모든 학생을 대상으로 특기사항 입력', ['스포츠클럽 기재'], ['동아리']],
    ['창체활동', '(동아리-방과후학교스포츠클럽)클럽명과 이수시간만 입력(담임교사→스포츠클럽정보가져오기)', ['방과후 스포츠클럽 기재'], ['동아리']],
    ['창체활동', '(진로)이수시간 확인(결시생), 모든 학생을 대상으로 특기사항 입력', [...ALLIN, '이수시간 확인'], ['진로']],
    ['창체활동', '(진로)희망분야: 모든 학생 기록, 진로희망 없는 경우 ‘현재 진로희망 없음’ 입력', ['희망분야 미입력'], ['진로']],
    ['창체활동', '(봉사)활동내용 중 특수문자(●♡ 등) 삭제(특히 ‘나눔포털’ 전송자료 확인)', ['특수문자'], ['봉사']],
    ['창체활동', '(봉사)‘장소 또는 주관기관명’에 ‘○○도 □□시’로 표기된 경우 실제 발급한 기관으로 변경(특히 ‘나눔포털’ 전송자료 확인), 실적연계사이트를 통한 반영 시 제외 사항 확인 후 반영', ['봉사 기관명'], ['봉사']],
    ['창체활동', '(봉사)인정시간 1일 최대 8시간 이내 준수(등교일은 ‘8-수업시간’을 초과하면 안됨.)', ['봉사시간 초과'], ['봉사']],
    ['창체활동', '(봉사)물품 및 현금의 단순기부, 해외에서 실시한 봉사활동, 결석생의 봉사활동, 동아리활동(자율동아리포함)으로 실시한 봉사활동 등의 실적 기재하면 안됨.', ['봉사 인정 제외', '해외 활동'], ['봉사']],
    ['교과학습', '전 교과 수강 학생의 20% 이상 입력', ['세특 입력 비율'], ['세특']],
    ['교과학습', '(1학년)자유학기: 전 교과 모든 학생을 대상으로 입력', ['미입력'], ['자유학기']],
    ['교과학습발달', '방과후학교 교육활동 실적, 연구보고서(소논문), K-MOOC, MOOC, KOCW 등 입력 불가 항목 준수 여부', ['방과후학교', '소논문·산출물', '논문·학회 발표', 'K-MOOC 등 온라인 강좌']],
    ['자유학기활동', '이수시간 확인(결시생), 모든 학생을 대상으로 특기사항 입력', ['미입력', '이수시간 확인'], ['자유학기']],
    ['독서활동', '‘도서명(저자)’의 형식으로만 입력(‘독서로’ 증빙자료를 근거로 기재)', ['독서 입력 형식'], ['독서']],
    ['독서활동', '전체학년 또는 여러 교과의 중복 입력 여부 확인(원서와 번역본 중복 입력 불가)', ['같은 칸에 중복된 도서', '중복 도서'], ['독서']],
    ['독서활동', '기재 불가: ISSN에 등재된 도서(정기간행물)', ['정기간행물 의심'], ['독서']],
    ['행·특 종합의견', '다른 학생과 동일한 내용 중복 기재 여부', ['학생 간 같은 내용'], ['행동특성']],
    ['행·특 종합의견', '단점은 변화 가능성과 함께 입력', ['단점 서술'], ['행동특성']],
  ].map(([zone, text, names, areas, note], i) => ({ id: 'm' + i, must: true, zone, text, names: names || null, areas: areas || null, note: note || '' }));
  /* 점검표가 ‘확인’하라고 한 것: 결시생처럼 맞는 경우가 있어 색은 올리지 않고 목록에만 잇는다 */
  const SOFT = new Set(['이수시간 확인']);

  const mode = a => { const m = new Map(); a.forEach(x => m.set(x, (m.get(x) || 0) + 1)); return [...m].sort((x, y) => y[1] - x[1])[0] || ['', 0]; };
  const group = (rs, key) => { const m = new Map(); for (const r of rs) { const k = key(r); m.has(k) ? m.get(k).push(r) : m.set(k, [r]); } return m; };
  const pad = n => String(n).padStart(2, '0'), num = v => /^\d+(\.\d+)?$/.test(String(v ?? '').trim()) ? +v : NaN;
  /** 단점만 적고 변화 가능성이 없는 문장 */
  const WEAK = /소극적|산만|부족|불성실|게으|충동적|무책임|고집이|이기적|다투|미흡|집중하지 못|집중력이 (?:낮|떨어|약)|서투|서툰|덤벙|지각이 잦|준비물을 (?:자주 )?(?:잊|챙기지)|예의가 없|거친 (?:말|언어|행동)/;
  const GROW = /지만|으나|이나 |했으나|더니|는데|벗어|극복|변화|변하|바뀌|점차|점점|차츰|나아|향상|개선|성장|발전|기대|노력|보완|채우|채워|줄어|가능성|바람직|좋아지|늘어|않|없/;
  const OTHERS = /^[가-힣]*\s(?:친구|급우|학생|학우|동료|점|부분|내용|자료|시간|일손|과목|환경|이웃|사람|물품|후배|조원|팀원|모둠원)/;

  /* 창체 이수시간은 고등학교만 적는다(훈령 제13조 ②항). 중·초는 점검표 문구에서도 뺀다. 자유학기는 중학교도 적는다 */
  function setLevel(level) { for (const it of ITEMS) { it.full = it.full || it.text; it.text = level === '고등학교' || it.zone !== '창체활동' ? it.full : it.full.replace('이수시간 확인(결시생), ', '').replace('클럽명과 이수시간만', '클럽명만'); } }
  function extra(records, E, fmt, level = '중학교') {
    setLevel(level);
    const put = (r, start, end, sev, name, msg, fix, alt) => r.findings.push({ start, end, q: r.text.slice(start, end), sev, name, msg, basis: '', fix, alt });
    const at = (r, m, ...x) => put(r, m.index, m.index + m[0].length, ...x);
    const by = a => records.filter(r => r.area === a);

    // 전 영역
    for (const r of records) if (r.area !== '독서' && r.text) {
      const T = r.text;
      for (const m of T.matchAll(/[一-龥々ぁ-んァ-ヶー]+/g)) if (/[一-龥ぁ-んァ-ヶ]/.test(m[0])) at(r, m, 'error', '한자·일본어 표기', '한글 입력이 원칙입니다. 한글로 바꾸어 적으세요.');
      if (!PROSE.includes(r.area)) continue;
      for (const m of T.matchAll(/(?:^|[^\d.])((20\d\d)\s?[.\-\/년]\s?(\d{1,2})\s?[.\-\/월]\s?(\d{1,2})(?:\s?일|\.(?!\d))?)(?!\d)/g)) {
        const ok = `${m[2]}.${pad(m[3])}.${pad(m[4])}.`; if (m[1] === ok || +m[3] > 12 || +m[4] > 31) continue; const s = m.index + m[0].indexOf(m[1]);
        put(r, s, s + m[1].length, 'warn', '날짜 형식', `날짜는 ‘${ok}’처럼 적습니다.`, ok);
      }
    }
    // 출결
    for (const g of group(by('출결'), r => [r.file, r.grade, r.cls, r.year].join('|')).values()) {
      const days = g.map(r => r.raw?.['수업일수']).filter(Boolean), [std, n] = mode(days), clean = g.filter(r => r.att && r.att.every(x => !(+x.v > 0))), anyGood = clean.filter(r => /개근/.test(r.text)).length > clean.length / 2; // 대부분 ‘개근’을 넣은 반에서만 빠진 학생을 알린다
      for (const r of g) {
        const d = r.raw?.['수업일수'], i = r.text.indexOf('개근'), odd = d && days.length > 3 && n / days.length > .5 && d !== std, none = r.att && r.att.every(x => !(+x.v > 0));
        if (i >= 0 && odd) put(r, i, i + 2, 'error', '개근 확인', `수업일수가 ${d}일로 다른 학생(${std}일)과 다릅니다. 중도 입학·취학·편입학생이면 ‘개근’을 지우세요.`, undefined, '‘개근’을 지우기');
        if (i < 0 && anyGood && none && !odd && !r.text.trim()) put(r, 0, 0, 'warn', '개근 입력 여부', '결석·지각·조퇴·결과가 없는데 특기사항이 비어 있습니다. ‘개근’을 넣을 학생인지 확인하세요.', undefined, '개근');
      }
    }
    // 수상
    for (const g of group(by('수상'), r => r.file).values()) {
      const has = k => g.some(r => r.raw?.[k]), key = re => [...new Set(g.flatMap(r => Object.keys(r.raw || {})))].find(k => re.test(k)), org = key(/수여기관/), who = key(/참가대상/), day = key(/수상연월일|수상일/);
      for (const r of g) if (r.text.trim()) {
        const o = org && r.raw?.[org]; if (o && !/학교장|교장|학교$/.test(o)) put(r, 0, r.text.length, 'error', '교외상 의심', `수여기관이 ‘${o}’입니다. 교외상은 입력할 수 없습니다.`, undefined, '교외상이면 이 수상을 지우기');
        const no = [[day, '수상연월일'], [org, '수여기관'], [who, '참가대상(참가인원)']].filter(([k]) => k && has(k) && !r.raw?.[k]).map(x => x[1]);
        if (no.length) put(r, 0, r.text.length, 'error', '수상 기재 확인', `${no.join(', ')} 칸이 비어 있습니다.`);
        else if (who && r.raw?.[who] && !/\d+\s?명/.test(r.raw[who])) put(r, 0, r.text.length, 'error', '수상 기재 확인', `참가대상에 참가인원이 없습니다. 지금: ‘${r.raw[who]}’`, undefined, `${r.raw[who]}(○○명)`);
      }
    }
    // 창체 이수시간
    for (const g of group(records.filter(r => (level === '고등학교' ? ['자율·자치', '동아리', '진로', '자유학기'] : ['자유학기']).includes(r.area) && !Number.isNaN(num(r.raw?.['시간'] ?? r.raw?.['이수시간']))), r => [r.file, r.area, r.grade, r.cls, r.term].join('|')).values()) {
      const v = r => num(r.raw['시간'] ?? r.raw['이수시간']), [std, n] = mode(g.map(v)); if (g.length < 5 || n / g.length < .6) continue;
      for (const r of g) if (v(r) !== std) put(r, 0, 0, 'warn', '이수시간 확인', `이수시간이 ${v(r)}시간으로 다른 학생(${std}시간)과 다릅니다. 결시한 시간이 맞게 빠졌는지 확인하세요.`);
    }
    // 자율: 임원
    const TERM = /\d{4}\.\d{1,2}\.\d{1,2}\.?\s?[-~∼～–]\s?\d{4}\.\d{1,2}\.\d{1,2}/;
    for (const r of by('자율·자치')) for (const m of r.text.matchAll(/(?:학생회|자치회|학급|전교|학년)\s?(?:정|부)?(?:회장|반장|임원|부장)|부회장|부반장/g)) {
      const s = r.text.slice(m.index + m[0].length, m.index + m[0].length + 60); if (/^\s?(?:선거|선출|후보|투표|입후보|을 선|를 선|이 이끄|과 함께|의 (?:안내|진행))/.test(s)) continue;
      if (!TERM.test(r.text.slice(Math.max(0, m.index - 40), m.index + 60))) { at(r, m, 'error', '임원 재임기간', '임원 활동에는 재임기간을 날짜로 함께 적습니다.', undefined, `${m[0]}(${'2026.03.02.-2026.08.15.'})처럼 실제 재임기간 넣기`); break; }
    }
    // 동아리
    for (const r of by('동아리')) {
      const T = r.text, auto = [...T.matchAll(/[(（][^()（）]*자율\s?동아리[^()（）]*[)）]/g)];
      if (auto.length > 1) at(r, auto[1], 'error', '자율동아리 기재', '자율동아리는 학년당 1개만 적습니다.', undefined, '하나만 남기고 지우기');
      for (const m of auto) { const t = /^\s*[(（]\s*\d+\s*시간\s*[)）]/.exec(T.slice(m.index + m[0].length)); if (t || /\d+\s*시간/.test(m[0])) put(r, m.index, m.index + m[0].length + (t ? t[0].length : 0), 'error', '자율동아리 기재', '자율동아리는 동아리명만 적고 이수시간은 적지 않습니다.', t ? m[0] : undefined); }
      if (r.exact) for (const m of auto) { // 소개는 동아리명과 공백을 포함해 30자까지
        const s = m.index + m[0].length, say = T.slice(s).split(/\n|[(（]/)[0].trimEnd(), intro = say.trim(), name = m[0].replace(/[()（）]/g, '').replace(/[:：,]?\s*자율\s?동아리\s*$/, '').trim(), n = [...(name && intro ? name + ' ' + intro : '')].length;
        if (n > 30) put(r, s + say.length - say.trimStart().length, s + say.length, 'warn', '자율동아리 소개 길이', `동아리명과 소개를 합쳐 공백 포함 ${n}자입니다. 30자 이내로 적습니다(중학교 기재요령 79쪽).`, undefined, '소개를 짧게 줄이기'); }
      for (const m of T.matchAll(/[(（][^()（）]*?(방과\s?후\s?학교\s?)?스포츠\s?클럽[^()（）]*[)）]/g)) {
        const rest = T.slice(m.index + m[0].length), h = /^\s*[(（]\s*\d+\s*시간\s*[)）]/.exec(rest), body = rest.slice(h ? h[0].length : 0).split(/\n|[(（][^()（）]*(?:클럽|동아리|반|부)[^()（）]*[)）]/)[0].replace(/^[\s,.]+/, ''), e = m.index + m[0].length + (h ? h[0].length : 0), name = m[1] ? '방과후 스포츠클럽 기재' : '스포츠클럽 기재';
        if (m[1] && /[가-힣]{2}/.test(body)) { const s = T.indexOf(body, e); put(r, s, s + body.trimEnd().length, 'error', name, '방과후학교스포츠클럽은 클럽명만 적고 특기사항은 적지 않습니다.', undefined, '이 특기사항을 지우기'); }
        if (!m[1] && !/[가-힣]{2}/.test(body) && !/[가-힣]{2}[함임음됨]\.?\s*$/.test(T.slice(0, m.index))) put(r, m.index, e, 'error', name, '학교스포츠클럽은 모든 학생에게 특기사항을 적습니다. 특기사항이 비어 있습니다.');
      }
    }
    // 진로 희망분야
    for (const r of by('진로')) if (r.hope) { const m = /^희망분야\s*[:：]\s*(없음|미정|모름|무|해당 ?없음|미결정|아직 없음|정하지 못함|-)\.?\s*(?:\n|$)/.exec(r.text); if (m) { const s = m[0].indexOf(m[1], 5); put(r, s, s + m[1].length, 'error', '희망분야 미입력', '진로희망이 없으면 ‘현재 진로희망 없음’으로 적습니다.', '현재 진로희망 없음'); } }
    // 봉사
    const K = (r, re) => { const k = Object.keys(r.raw || {}).find(x => re.test(x)); return k ? String(r.raw[k]) : ''; }, place = r => K(r, /장소|주관기관/).replace(/^[(（][^()（）]*[)）]\s*/, '').trim(), day = r => K(r, /일자|기간/), hour = r => num(r.raw?.['시간']);
    const SP = /[※★☆●◆◇■▲△▼▽▶▷◀◁→←↑↓♥♡♪♣♠①-⑳㉠-㉻\u{1F300}-\u{1FAFF}]/gu;
    for (const r of by('봉사')) {
      for (const m of r.text.matchAll(SP)) at(r, m, 'error', '특수문자', '활동내용의 특수문자는 지웁니다.', '');
      const p = place(r); if (SP.test(p)) put(r, 0, 0, 'error', '특수문자', `장소 또는 주관기관명에 특수문자가 있습니다: ‘${p}’`, undefined, p.replace(SP, '')); SP.lastIndex = 0;
      if (/^(?:[가-힣○◯□]{1,8}(?:특별시|광역시|특별자치시|특별자치도|도|시)\s*)?[가-힣○◯□]{1,6}(?:도|시|군|구)$/.test(p) && !/(?:복지|학교|센터|지도)$/.test(p)) put(r, 0, 0, 'error', '봉사 기관명', `장소 또는 주관기관명이 지역 이름(‘${p}’)으로만 되어 있습니다. 실제로 확인서를 발급한 기관으로 바꾸세요.`, undefined, `${p}청, ○○복지관처럼 실제 발급 기관명`);
      const m = /(?:물품|현금|금품|성금|도서|헌 ?옷|의류|생필품|쌀|연탄)?\s?(?:기부|기증|모금액|성금)(?!\s?(?:캠페인|행사|물품 ?(?:정리|분류)|안내|센터|단체|문화))/.exec(r.text) || /(?:자율)?동아리\s?(?:활동|봉사)/.exec(r.text);
      if (m) at(r, m, 'error', '봉사 인정 제외', /동아리/.test(m[0]) ? '동아리활동(자율동아리 포함)으로 한 봉사는 실적으로 적을 수 없습니다.' : '물품이나 현금의 단순 기부는 봉사 실적으로 적을 수 없습니다.', undefined, '실적에서 빼거나, 실제로 몸으로 한 봉사 내용으로 고치기');
    }
    for (const r of by('봉사')) for (const m of r.text.matchAll(/[~∼～]/g)) put(r, Math.max(0, r.text.lastIndexOf(' ', m.index) + 1), (r.text.indexOf(' ', m.index) + 1 || r.text.length + 1) - 1, 'warn', '물결표', '물결표(~)는 특수문자임.', undefined, '물결표를 빼고 풀어 쓰기');
    const one = d => (d.match(/\d{4}\.\s?\d{1,2}\.\s?\d{1,2}/g) || []).map(x => x.split('.').map(y => +y)), T0 = a => Date.UTC(a[0], a[1] - 1, a[2]) / 864e5;
    // 학급 공통 봉사: 거의 모두가 한 봉사가 빠진 학생, 끝난 날이 다른 학생
    for (const g of group(by('봉사').filter(r => r.no && r.text && one(day(r)).length), r => [r.file, r.grade, r.cls].join('|')).values()) {
      const who = new Map(); for (const r of g) { const k = E.person(r); who.has(k) ? who.get(k).push(r) : who.set(k, [r]); } if (who.size < 10) continue;
      const ev = new Map(), sp = new Map(), add = (M, k, r) => (M.get(k) || M.set(k, new Map()).get(k)).set(E.person(r), r); for (const r of g) { add(ev, day(r).replace(/\s/g, ''), r); const d = one(day(r)); if (d.length > 1) add(sp, d[0].join('.'), r); }
      const key = r => one(day(r))[0].reduce((s, x) => s * 100 + x, 0), odd = new Set();
      for (const m of sp.values()) { const n = new Map(); for (const r of m.values()) { const e = one(day(r))[1].join('.'); n.set(e, (n.get(e) || 0) + 1); } const [top, c] = [...n].sort((a, b) => b[1] - a[1])[0]; if (c >= 5 && c >= m.size * .7) for (const r of m.values()) if (n.get(one(day(r))[1].join('.')) === 1) { odd.add(E.person(r)); put(r, 0, 0, 'warn', '봉사 기간 확인', `끝난 날이 다른 학생(${top.split('.').map(x => x.padStart(2, '0')).join('.')}.)과 다름.`, undefined, '확인서와 견주어 보기'); } }
      for (const [d, m] of ev) if (m.size >= who.size * .8 && m.size < who.size) for (const [k, rs] of who) { if (m.has(k) || (d.match(/\d{4}/g) || []).length > 1 && odd.has(k)) continue; const r0 = [...m.values()][0], at = rs.find(r => key(r) >= key(r0)) || rs.at(-1); put(at, 0, 0, 'warn', '학급 공통 봉사 확인', `학급 공통 봉사(${d})가 없음.`, undefined, '결석하지 않고 참여했으면 추가 입력'); }
    }
    for (const g of group(by('봉사').filter(r => hour(r) > 0 && one(day(r)).length), r => E.person(r) + '|' + r.grade + '|' + one(day(r)).join('~')).values()) {
      const seen = new Map(); for (const r of g) { const k = r.text + '|' + place(r) + '|' + hour(r) + '|' + (r.raw['시간누계'] || ''); if (!seen.has(k)) seen.set(k, r); } // 같은 파일을 두 번 올린 경우
      const u = [...seen.values()], ds = one(day(u[0])), n = ds.length > 1 ? T0(ds[1]) - T0(ds[0]) + 1 : 1, sum = u.reduce((s, r) => s + hour(r), 0);
      if (n > 0 && sum > 8 * n) for (const r of g) put(r, 0, r.text.length, 'error', '봉사시간 초과', `${day(r)} 봉사가 모두 ${sum}시간입니다. 하루 최대 8시간(${n > 1 ? `${n}일 ${8 * n}시간` : '등교일은 8시간에서 수업시간을 뺀 만큼'})까지만 인정됩니다.`, undefined, `${8 * n}시간 이내로 고치기`);
    }
    // 세특 입력 비율
    for (const g of group(by('세특').filter(r => r.subject && !/^[<〈]/.test(r.subject.trim())), r => [r.file, r.grade, r.cls, r.term, E.squash(r.subject)].join('|')).values()) {
      const ppl = group(g, E.person), done = [...ppl.values()].filter(x => x.some(r => r.text.trim())).length, first = g.find(r => !r.text.trim());
      if (ppl.size >= 5 && first && done < ppl.size * .2) put(first, 0, 0, 'error', '세특 입력 비율', `${first.subject}: ${ppl.size}명 중 ${done}명만 입력되었습니다. 수강 학생의 20%(${Math.ceil(ppl.size * .2)}명) 이상 입력해야 합니다. 이 과목의 첫 빈칸에만 표시합니다.`);
    }
    // 독서: 다른 학년·과목·학기에 또 적은 책
    for (const g of group(by('독서').filter(r => r.books?.length && (r.name || r.no)), E.person).values()) {
      const seen = new Map();
      for (const r of g) for (const b of r.books) { const k = E.normT(b.title); if (!k || !b.author) continue; const p = seen.get(k); if (!p) { seen.set(k, r); continue; } if (p === r || (p.text === r.text && p.grade === r.grade && p.term === r.term && p.subject === r.subject)) continue;
        put(r, b.start, b.end, 'error', '중복 도서', `${[p.grade && `${p.grade}학년`, p.term && `${p.term.replace(/학기/, '')}학기`, p.subject].filter(Boolean).join(' ') || '다른 칸'}에 이미 적은 책입니다.`, undefined, '한 곳만 남기고 지우기'); }
    }
    // 행동특성: 단점만 적은 문장
    for (const r of by('행동특성')) { const S = E.sentences(r.text); S.forEach((x, i) => {
      const m = WEAK.exec(x.s); if (!m || OTHERS.test(x.s.slice(m.index + m[0].length)) || GROW.test(x.s) || /변화|나아|향상|개선|성장|발전|노력|점차|점점|차츰|가능성/.test(S[i + 1]?.s || '')) return;
      const core = x.s.replace(/[.!?\s]+$/, ''), st = CTX().stem(core); put(r, x.start, x.end, 'error', '단점 서술', '단점만 적혀 있습니다. 변화 가능성을 함께 적으세요.', undefined, st ? `${st}${/[^ㄱ-ㅎ]/.test(st) && CTX().closed(st) ? '으나' : '나'} 스스로 고치려고 노력하여 점차 나아지고 있음. (실제로 관찰한 변화로 바꾸어 쓰세요)` : '뒤에 실제로 관찰한 변화나 노력을 이어 적기'); }); }
    for (const r of records) r.findings.sort((a, b) => a.start - b.start);
    return records;
  }
  const CTX = () => typeof Context !== 'undefined' ? Context : require('./context.js');
  const hits = (it, r, f) => !!it.names && (!it.areas || it.areas.includes(r.area)) && f.sev !== 'school' && (it.names.includes(f.name) || (it.names.includes('RULES') && !!f.rule));
  /** 필수 점검표에 걸린 결과에 항목을 잇고 ‘수정 필요’로 올린다. 참고용(info) 문맥 항목은 ‘현저한’ 이상이 아니므로 올리지 않는다 */
  function mark(records) {
    const LIGHT = ['되풀이', '문장 호응'];
    for (const r of records) for (const f of r.findings) {
      if (LIGHT.includes(f.name) && f.sev === 'info') continue;
      const it = ITEMS.filter(x => hits(x, r, f)); f.must = it.map(x => x.id); if (!it.length) continue;
      if (f.name === '미입력') f.msg = '특기사항이 비어 있습니다. 모든 학생에게 입력합니다.';
      if (!SOFT.has(f.name)) { f.sev = 'error'; f.need = true; }
      f.basis = [f.basis, `${NM}: ${it[0].text}`].filter(Boolean).join(' / ');
    }
  }
  return { NAME: NM, ITEMS, extra, mark, hits };
})();
if (typeof module !== 'undefined') module.exports = Must;
