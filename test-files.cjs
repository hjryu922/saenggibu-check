/* 체크리스트 해석 시험 */
const C=require('./src/checklist.js'),a=require('assert'),t=(s,ty,v)=>{const r=C.interpret(s);a.equal(r.type,ty,s+JSON.stringify(r));if(v!==undefined)a.equal(r.value,v,s)};
t('‘최고’, ‘천재적’ 등 과장된 표현을 사용하지 않았는가?','ban','최고, 천재적');
t('뛰어난, 탁월한, 완벽한 등의 표현 사용 지양','ban','뛰어난, 탁월한, 완벽한');
t('학생자치회 → 학생회','replace','학생자치회 → 학생회');t("'선생님' 대신 '교사'로 표기",'replace','선생님 → 교사');
t('행동특성은 250자 이상 작성하였는가?','min','250');t('1,500Byte 이내로 작성','max','500');
t('특정 대학명, 기관명, 상호명을 기재하지 않았는가?','link','대학명, 기관명, 상호명');t('글자수를 초과하지 않았는가','link','글자수');
t('도서명과 저자가 정확한가?','link','독서·ISBN');t('학생의 성장 과정이 구체적으로 드러나는가?','manual');t('‘학급자치’ 활동 내용이 포함되어 있는가?','must','학급자치');
t('맞춤법에 맞게 작성하였는가?','link','문맥·맞춤법');
let r=C.extract({tables:[[['2026학년도 생기부 점검 체크리스트','','',''],['연번','영역','점검 내용','확인'],['1','행동특성 및 종합의견','부정적 표현에 근거가 있는가?','□'],['2','','250자 이상 작성하였는가?','□'],['3','진로활동',"‘진로캠프’ 내용이 포함되어 있는가?",'□']]]});
a.deepEqual(r.map(x=>[x.area,x.type,x.value]),[['행동특성','manual',''],['행동특성','min','250'],['진로','must','진로캠프']]);
r=C.extract({lines:['2026학년도 생활기록부 점검 체크리스트','1. 세부능력 및 특기사항','□ 다른 학생의 이름이 들어가지 않았','는가? (예 / 아니오)','□ 같은 문장이 여러 학생에게 쓰이지 않았는가?','2. 독서활동','□ ISBN이 등재된 도서인가?','점검자: 홍길동 (인)'].map(text=>({text}))});
a.deepEqual(r.map(x=>[x.area,x.value]),[['세특','학생 이름'],['세특','학생 간 같은 내용'],['독서','독서·ISBN']]);a.equal(r[0].text.replace(/\s/g,''),'다른학생의이름이들어가지않았는가?');
const it=C.valid([{text:'x',type:'must',value:'협력',area:'행동특성'},{text:'y',type:'ban',value:'최고',area:''}]),k=(area,text)=>C.check({area,text,exact:true,bytes:9},it).map(f=>f.msg);
a.equal(k('행동특성','최고의 학생임.').length,2);a.equal(k('독서','최고의 책(가)').length,0);
console.log('체크리스트 ok');
