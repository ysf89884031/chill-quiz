// 匯出展開後的題庫給 tools/make_rounds.py：先 python3 -m http.server 8765，再 node tools/dump_bank.js <輸出.json>
const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage();
await p.goto('http://localhost:8765/index.html');await p.waitForFunction(()=>window.QUIZ&&QUIZ.bank&&Object.keys(QUIZ.bank).length>3);
await p.waitForTimeout(1500);
const d=await p.evaluate(()=>{const o={};for(const k in QUIZ.bank){if(k==='sample'||k.startsWith('topic:'))continue;o[k]=QUIZ.bank[k].filter(q=>q.status!=='off').map(q=>({id:q.id,play:q.play,level:q.level,tags:q.tags||[],group:q.group,element:q.element,type:q.type,set:q.set,setIndex:q.setIndex,imgopt:!!(q.answer&&typeof q.answer==='object'&&q.answer.image)}))}return o});
require('fs').writeFileSync(process.argv[2],JSON.stringify(d));await b.close();})();
