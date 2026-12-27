// 探路：4 組進第 1 個題組，第 1 關（選擇題）玩 1 題，把投影、主持人手機、各組手機每一步的文字印出來（給後面的腳本對照畫面用）
const T = require('./20_共用');
(async () => {
  const s = await T.session('探路', 4);
  await s.toGroup(0);
  console.log('片頭', await s.projTxt()); await s.shot('探路_01片頭');
  console.log('主持', await s.hostTxt());
  for (let i = 0; i < 6 && (await s.scr()) !== 'q'; i++) { await s.hostNext(); console.log(i, await s.scr(), '|', (await s.projTxt()).slice(0, 300)); await s.shot('探路_02_' + i); }
  console.log('題目', await s.projTxt()); console.log('主持', await s.hostTxt()); console.log('組1', await s.phoneTxt(0));
  await s.shot('探路_03題目'); await s.shot('探路_03題目_主持', s.host); await s.shot('探路_03題目_組1', s.phones[0]);
  await s.hostNext(); console.log('下一步後', await s.projTxt(), '\n主持', await s.hostTxt(), '\n組1', await s.phoneTxt(0), await s.pstate(0));
  await s.shot('探路_04'); await s.shot('探路_04_主持', s.host); await s.shot('探路_04_組1', s.phones[0]);
  await s.choice([0, 1]);
  console.log('公布', await s.projTxt(), '\n主持', await s.hostTxt(), '\n組1', await s.phoneTxt(0), await s.scores());
  await s.shot('探路_05公布'); await s.shot('探路_05_主持', s.host); await s.shot('探路_05_組1', s.phones[0]);
  console.log(T.errors); await s.close(); await T.close();
})().catch((e) => { console.error(e); process.exit(2); });
