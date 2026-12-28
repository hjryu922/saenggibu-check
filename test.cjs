const E=require('./src/engine.js'),B=require('./src/rules.js'),D={...B,level:'고등학교',limits:B.limitsByLevel['고등학교'].values},a=require('assert');
const chk=(area,text,x={})=>E.checkAll([{grade:'1',cls:'1',no:'1',name:'홍길동',area,text,exact:true,subject:'',...x}],D)[0].findings.map(f=>f.name);
a.equal(E.bytes('가a\n'),5);
a(E.checkIsbn('9788936434120'));a(!E.checkIsbn('9788936434121'));
let b=E.parseBooks('총, 균, 쇠(재레드 다이아몬드), 이기적 유전자(40주년 기념판)(리처드 도킨스), 데미안(헤르만 헤세)');
a.deepEqual(b.books.map(x=>x.title),['총, 균, 쇠','이기적 유전자(40주년 기념판)','데미안']);a.equal(b.bad.length,0);
a.deepEqual(E.parseBooks('(1학기) 아몬드(손원평), 책을 좋아함').bad.map(x=>x.raw),['책을 좋아함']);
const m=(t,au,c)=>E.matchBook({title:t,author:au},c).status, C=[{title:'아몬드',author:'손원평 지음',isbn:'8936434268 9788936434267'}];
a.equal(m('아몬드','손원평',C),'ok');a.equal(m('아몬드','김영하',C),'author');a.equal(m('없는 책 이름','손원평',C),'none');
for(const [t,n] of [['토익 점수를 취득함.','공인어학시험'],['서울대학교 탐방에 참여함.','특정 대학명'],['의사인 아버지와 어머니의 직업을 조사함.','부모의 사회·경제적 지위'],['발표를 하였다.','문장 종결'],['김철수 교수의 강연을 듣고 정리함.','강사명']])a(chk('세특',t).includes(n),t+chk('세특',t));
a.deepEqual(chk('세특','대학원 수준의 탐구를 하여 인근 중학교 학생에게 설명함. 원주율 3.14를 활용하여 넓이를 구함.'),[]);
a(chk('행동특성','가'.repeat(299)+'함.').includes('글자수 초과'));a(!chk('행동특성','가'.repeat(297)+'함.').includes('글자수 초과'));
// 쪽 나뉨 + 머리글 반복 + 성명 병합
let r=E.tableToRecords([['1학년 3반'],['번 호','성 명','영역','특기사항'],['1','김하나','자율활동','앞 문장이 이어'],['번 호','성 명','영역','특기사항'],['','','','짐.'],['','','진로활동','탐색함.'],['2','박두리','동아리활동','참여함.']],'창체');
a.deepEqual(r.map(x=>[x.cls,x.no,x.name,x.area,x.text]),[['3','1','김하나','자율·자치','앞 문장이 이어짐.'],['3','1','김하나','진로','탐색함.'],['3','2','박두리','동아리','참여함.']]);
const two=E.checkAll([{no:'1',name:'가나다',area:'세특',text:'라마바는 잘함.',exact:true},{no:'2',name:'라마바',area:'세특',text:'성실히 참여함.',exact:true}],D);a(two[0].findings.some(f=>f.name==='다른 학생 이름'));
const cs=['공통국어1','공통국어2'].map(subject=>({no:'1',name:'가나다',subject,area:'세특',text:'가'.repeat(300)+'함.',exact:true}));E.checkAll(cs,D);a(cs[0].findings.some(f=>f.name==='공통과목 합산 초과'));

a(chk('세특','의사인 아버지의 영향으로 의학 기사를 읽음.').includes('부모의 사회·경제적 지위'));a(chk('행동특성','방과후학교 수업에 참여함.').includes('방과후학교'));a.deepEqual(chk('자율·자치','교육청 주관 행사에 참여함.'),[]);
a(chk('독서','가'.repeat(260)+'(나)',{subject:'국어'}).includes('글자수 초과'));a(!chk('독서','가'.repeat(260)+'(나)',{subject:'공통'}).includes('글자수 초과'));
r=E.tableToRecords([['번호','성명','세부능력 및 특기사항'],['1','김하나','(1학기)국어: 시를 읽고 해석함.\n(2학기)수학: 비율 3:1을 탐구함.']],'1학년 2반');a.deepEqual(r.map(x=>[x.term,x.subject,x.text]),[['1','국어','시를 읽고 해석함.'],['2','수학','비율 3:1을 탐구함.']]);
a.equal(E.areaOf('주제선택활동'),'자유학기');
const M=B.limitsByLevel['중학교'].values;a.deepEqual([M['자유학기'],M['행동특성'],M['진로'],M['독서'],M['독서공통']],[1000,300,500,250,500]);
const yy=['1','2'].map(term=>({no:'1',name:'가나다',grade:'1',term,subject:'',area:'행동특성',text:'가'.repeat(200)+'함.',exact:true}));E.checkAll(yy,D);a(yy[0].findings.some(f=>f.name==='학년 합산 글자수 초과'));
const sg=E.suggest({title:'정의란 무엇인가',author:'마이클 센델'},[{title:'정의란 무엇인가',author:'마이클 샌델',isbn:'9788937834790'},{title:'정의란 무엇인가',author:'마이클 샌델',isbn:'9788937834790'},{title:'완벽에 대한 반론',author:'마이클 샌델',isbn:'9788936434267'},{title:'정의란 무엇인가',author:'아무개',isbn:''}]);a.deepEqual(sg.map(x=>x.author),['마이클 샌델']);
a.equal(E.suggest({title:'이기적 유전쟈',author:'리처드 도킨스'},[{title:'만들어진 신',author:'리처드 도킨스',isbn:'9788936434267'},{title:'이기적 유전자',author:'리처드 도킨스',isbn:'9788932473901'}])[0].title,'이기적 유전자');
a(chk('세특','DSH 시험을 준비함.').includes('공인어학시험'));a(chk('세특','수학학원에서 배움.').includes('사교육'));a(!chk('세특','대학원 과정을 조사함.').includes('사교육'));
console.log('ok');
