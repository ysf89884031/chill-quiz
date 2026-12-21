const { chromium } = require('playwright');
const D=__dirname+'/';
const P=[['p0','00_投影_選擇題只有題目'],['p1','01_投影_倒數'],['p2','02_投影_搶答順序'],['p3','03_投影_搶答回答中'],['p4','04_投影_選擇題作答中']];
const M=[['t1','05_各組_等待中'],['t2','06_各組_搶答'],['t3','07_各組_搶答已送出'],['t4','08_各組_選擇題'],['t5','09_各組_選擇題已送出'],['h1','10_主持人_開始頁'],['h2','11_主持人_分組連線'],['h3','12_主持人_選題組'],['h3b','12b_主持人_選擇關卡_選主題'],['h3c','12c_主持人_選擇關卡_動漫'],['h4','13_主持人_選關卡'],['h5','14_主持人_念題開始'],['h5c','14b_主持人_選擇題_顯示選項'],['h5d','14c_主持人_選擇題_開始倒數'],['h5e','14d_主持人_音樂題_播放音樂'],['h6','15_主持人_搶答判對錯'],['h7','16_主持人_選擇題'],['h8','17_主持人_關卡結算'],['h9','18_主持人_更多']];
(async()=>{const b=await chromium.launch();
for(const [v,n] of P){const p=await (await b.newContext({viewport:{width:1920,height:1080}})).newPage();await p.goto('file://'+D+'m.html?v='+v);await p.waitForTimeout(400);await p.screenshot({path:D+n+'.png'});}
for(const [v,n] of M){const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2})).newPage();await p.goto('file://'+D+'m.html?v='+v);await p.waitForTimeout(300);await p.screenshot({path:D+n+'.png'});}
await b.close();})();
