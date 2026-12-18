/* CHILL 益智問答：離線快取（service worker）
   VERSION 與 ASSETS 由 tools/build.py 自動產生；版本變了，瀏覽器就會在背景下載新版。 */
/* BUILD:START */
<<<<<<< HEAD
const VERSION = '2026.12.18-ad3a82';
=======
const VERSION = '2026.12.18-7d91e1';
>>>>>>> d03f549 (浮誇舞台師：2026-12-18 新增系列關卡「航海王 推進城篇」（OPID），司法島篇改名)
const ASSETS = [
  "./",
  "js/version.js",
  "assets/audio/anime/movie_conan27_soushisouai.mp3",
  "assets/audio/anime/op_aot_guren.mp3",
  "assets/audio/anime/op_bleach_rasen.mp3",
  "assets/audio/anime/op_conan_theme.mp3",
  "assets/audio/anime/op_dbkai_dragonsoul.mp3",
  "assets/audio/anime/op_fma_again.mp3",
  "assets/audio/anime/op_major_kokoroe.mp3",
  "assets/audio/anime/op_mashle_bbbb.mp3",
  "assets/audio/anime/op_naruto_heros.mp3",
  "assets/audio/anime/op_onepiece_share.mp3",
  "assets/audio/anime/op_oshinoko_idol.mp3",
  "assets/audio/anime/op_reborn_boysgirls.mp3",
  "assets/audio/ksong/s01-1.mp3",
  "assets/audio/ksong/s01-2.mp3",
  "assets/audio/ksong/s01-3.mp3",
  "assets/audio/ksong/s02-1.mp3",
  "assets/audio/ksong/s02-2.mp3",
  "assets/audio/ksong/s03-1.mp3",
  "assets/audio/ksong/s03-2.mp3",
  "assets/audio/ksong/s03-3.mp3",
  "assets/audio/ksong/s04-1.mp3",
  "assets/audio/ksong/s04-2.mp3",
  "assets/audio/ksong/s04-3.mp3",
  "assets/audio/ksong/s05-1.mp3",
  "assets/audio/ksong/s05-2.mp3",
  "assets/audio/ksong/s06-1.mp3",
  "assets/audio/ksong/s06-2.mp3",
  "assets/audio/ksong/s07-1.mp3",
  "assets/audio/ksong/s07-2.mp3",
  "assets/audio/ksong/s07-3.mp3",
  "assets/audio/ksong/s08-1.mp3",
  "assets/audio/ksong/s08-2.mp3",
  "assets/audio/ksong/s08-3.mp3",
  "assets/audio/ksong/s09-1.mp3",
  "assets/audio/ksong/s09-2.mp3",
  "assets/audio/ksong/s09-3.mp3",
  "assets/audio/ksong/s10-1.mp3",
  "assets/audio/ksong/s10-2.mp3",
  "assets/audio/ksong/s10-3.mp3",
  "assets/audio/ksong/s11-1.mp3",
  "assets/audio/ksong/s11-2.mp3",
  "assets/audio/ksong/s11-3.mp3",
  "assets/audio/ksong/s12-1.mp3",
  "assets/audio/ksong/s12-2.mp3",
  "assets/audio/ksong/s13-1.mp3",
  "assets/audio/ksong/s13-2.mp3",
  "assets/audio/ksong/s14-1.mp3",
  "assets/audio/ksong/s14-2.mp3",
  "assets/audio/ksong/s14-3.mp3",
  "assets/audio/ksong/s15-1.mp3",
  "assets/audio/ksong/s15-2.mp3",
  "assets/audio/ksong/s15-3.mp3",
  "assets/audio/ksong/s15-4.mp3",
  "assets/audio/ksong/s16-1.mp3",
  "assets/audio/ksong/s16-2.mp3",
  "assets/audio/ksong/s17-1.mp3",
  "assets/audio/ksong/s17-2.mp3",
  "assets/audio/ksong/s17-3.mp3",
  "assets/audio/ksong/s18-1.mp3",
  "assets/audio/ksong/s18-2.mp3",
  "assets/audio/ksong/s18-3.mp3",
  "assets/audio/ksong/s18-4.mp3",
  "assets/audio/ksong/s19-1.mp3",
  "assets/audio/ksong/s19-2.mp3",
  "assets/audio/ksong/s20-1.mp3",
  "assets/audio/ksong/s20-2.mp3",
  "assets/audio/ksong/s20-3.mp3",
  "assets/audio/ksong/s21-1.mp3",
  "assets/audio/ksong/s21-2.mp3",
  "assets/audio/ksong/s21-3.mp3",
  "assets/audio/ksong/s21-4.mp3",
  "assets/audio/ksong/s22-1.mp3",
  "assets/audio/ksong/s22-2.mp3",
  "assets/audio/ksong/s22-3.mp3",
  "assets/audio/ksong/s23-1.mp3",
  "assets/audio/ksong/s23-2.mp3",
  "assets/audio/ksong/s23-3.mp3",
  "assets/audio/ksong/s24-1.mp3",
  "assets/audio/ksong/s24-2.mp3",
  "assets/audio/ksong/s24-3.mp3",
  "assets/audio/ksong/s24-4.mp3",
  "assets/audio/ksong/s25-1.mp3",
  "assets/audio/ksong/s25-2.mp3",
  "assets/audio/ksong/s26-1.mp3",
  "assets/audio/ksong/s26-2.mp3",
  "assets/audio/ksong/s26-3.mp3",
  "assets/audio/ksong/s27-1.mp3",
  "assets/audio/ksong/s27-2.mp3",
  "assets/audio/ksong/s28-1.mp3",
  "assets/audio/ksong/s28-2.mp3",
  "assets/audio/ksong/s29-1.mp3",
  "assets/audio/ksong/s29-2.mp3",
  "assets/audio/ksong/s30-1.mp3",
  "assets/audio/ksong/s30-2.mp3",
  "assets/audio/ksong/s30-3.mp3",
  "assets/audio/ksong/s31-1.mp3",
  "assets/audio/ksong/s31-2.mp3",
  "assets/audio/ksong/s31-3.mp3",
  "assets/audio/ksong/s32-1.mp3",
  "assets/audio/ksong/s32-2.mp3",
  "assets/audio/ksong/s33-1.mp3",
  "assets/audio/ksong/s33-2.mp3",
  "assets/audio/ksong/s33-3.mp3",
  "assets/audio/ksong/s34-1.mp3",
  "assets/audio/ksong/s34-2.mp3",
  "assets/audio/ksong/s35-1.mp3",
  "assets/audio/ksong/s35-2.mp3",
  "assets/audio/ksong/s35-3.mp3",
  "assets/audio/ksong/s36-1.mp3",
  "assets/audio/ksong/s36-2.mp3",
  "assets/audio/ksong/s36-3.mp3",
  "assets/audio/ksong/s37-1.mp3",
  "assets/audio/ksong/s37-2.mp3",
  "assets/audio/ksong/s37-3.mp3",
  "assets/audio/ksong/s38-1.mp3",
  "assets/audio/ksong/s38-2.mp3",
  "assets/audio/ksong/s39-1.mp3",
  "assets/audio/ksong/s39-2.mp3",
  "assets/audio/ksong/s39-3.mp3",
  "assets/audio/ksong/s40-1.mp3",
  "assets/audio/ksong/s40-2-rev.mp3",
  "assets/audio/ksong/s40-2.mp3",
  "assets/audio/ksong/s41-1.mp3",
  "assets/audio/ksong/s41-2-rev.mp3",
  "assets/audio/ksong/s41-2.mp3",
  "assets/audio/ksong/s42-1.mp3",
  "assets/audio/ksong/s42-2.mp3",
  "assets/audio/ksong/s43-1.mp3",
  "assets/audio/ksong/s43-2.mp3",
  "assets/audio/ksong/s44-1.mp3",
  "assets/audio/ksong/s44-2.mp3",
  "assets/audio/ksong/s45-1.mp3",
  "assets/audio/ksong/s45-2.mp3",
  "assets/audio/ksong/s46-1.mp3",
  "assets/audio/ksong/s46-2.mp3",
  "assets/audio/ksong/s47-1.mp3",
  "assets/audio/ksong/s47-2.mp3",
  "assets/audio/ksong/s48-1.mp3",
  "assets/audio/ksong/s48-2.mp3",
  "assets/audio/ksong/s49-1.mp3",
  "assets/audio/ksong/s49-2.mp3",
  "assets/audio/ksong/s50-1.mp3",
  "assets/audio/ksong/s50-2.mp3",
  "assets/audio/ksong/s51-1.mp3",
  "assets/audio/ksong/s51-2.mp3",
  "assets/audio/ksong/s51-3.mp3",
  "assets/audio/ksong/s52-1.mp3",
  "assets/audio/ksong/s52-2.mp3",
  "assets/audio/ksong/s52-3.mp3",
  "assets/audio/ksong/s53-1.mp3",
  "assets/audio/ksong/s53-2.mp3",
  "assets/audio/ksong/s54-1.mp3",
  "assets/audio/ksong/s54-2.mp3",
  "assets/audio/ksong/s54-3.mp3",
  "assets/audio/ksong/s55-1.mp3",
  "assets/audio/ksong/s55-2.mp3",
  "assets/audio/ksong/s55-3.mp3",
  "assets/audio/ksong/s56-1.mp3",
  "assets/audio/ksong/s56-2.mp3",
  "assets/audio/ksong/s57-1.mp3",
  "assets/audio/ksong/s57-2.mp3",
  "assets/audio/ksong/s58-1.mp3",
  "assets/audio/ksong/s58-2.mp3",
  "assets/audio/ksong/s58-3.mp3",
  "assets/audio/ksong/s59-1.mp3",
  "assets/audio/ksong/s59-2.mp3",
  "assets/audio/ksong/s60-1.mp3",
  "assets/audio/ksong/s60-2.mp3",
  "assets/audio/ksong/s60-3.mp3",
  "assets/audio/ksong/s61-1.mp3",
  "assets/audio/ksong/s61-2.mp3",
  "assets/audio/ksong/s61-3.mp3",
  "assets/audio/ksong/s62-1.mp3",
  "assets/audio/ksong/s62-2.mp3",
  "assets/audio/ksong/s62-3.mp3",
  "assets/audio/ksong/s62-4.mp3",
  "assets/audio/ksong/s63-1.mp3",
  "assets/audio/ksong/s63-2.mp3",
  "assets/audio/ksong/s63-3.mp3",
  "assets/audio/ksong/s64-1.mp3",
  "assets/audio/ksong/s64-2.mp3",
  "assets/audio/ksong/s64-3.mp3",
  "assets/audio/ksong/s65-1.mp3",
  "assets/audio/ksong/s65-2.mp3",
  "assets/audio/ksong/s65-3.mp3",
  "assets/audio/ksong/s66-1.mp3",
  "assets/audio/ksong/s66-2.mp3",
  "assets/audio/ksong/s66-3.mp3",
  "assets/audio/ksong/s67-1.mp3",
  "assets/audio/ksong/s67-2.mp3",
  "assets/audio/ksong/s67-3.mp3",
  "assets/audio/ksong/s67-4.mp3",
  "assets/audio/ksong/s68-1.mp3",
  "assets/audio/ksong/s68-2.mp3",
  "assets/audio/ksong/s68-3.mp3",
  "assets/audio/ksong/s69-1.mp3",
  "assets/audio/ksong/s69-2.mp3",
  "assets/audio/ksong/s69-3.mp3",
  "assets/audio/ksong/s70-1.mp3",
  "assets/audio/ksong/s70-2.mp3",
  "assets/audio/ksong/s70-3.mp3",
  "assets/audio/ksong/s71-1.mp3",
  "assets/audio/ksong/s71-2.mp3",
  "assets/audio/ksong/s71-3.mp3",
  "assets/audio/ksong/s71-4.mp3",
  "assets/audio/ksong/s72-1.mp3",
  "assets/audio/ksong/s72-2.mp3",
  "assets/audio/ksong/s72-3.mp3",
  "assets/audio/ksong/s72-4.mp3",
  "assets/audio/ksong/s73-1.mp3",
  "assets/audio/ksong/s73-2.mp3",
  "assets/audio/ksong/s73-3.mp3",
  "assets/audio/ksong/s73-4.mp3",
  "assets/audio/ksong/s74-1.mp3",
  "assets/audio/ksong/s74-2.mp3",
  "assets/audio/ksong/s74-3.mp3",
  "assets/audio/ksong/s75-1.mp3",
  "assets/audio/ksong/s75-2.mp3",
  "assets/audio/ksong/s75-3.mp3",
  "assets/audio/ksong/s76-1.mp3",
  "assets/audio/ksong/s76-2.mp3",
  "assets/audio/ksong/s76-3.mp3",
  "assets/audio/series/BLEACH_ibull.mp3",
  "assets/audio/series/FMA_truth.mp3",
  "assets/audio/series/NA_silhouette.mp3",
  "assets/audio/series/OP_brand_new_world.mp3",
  "assets/audio/series/OP_kaze_wo_sagashite.mp3",
  "assets/audio/series/S01_heros_come_back.mp3",
  "assets/audio/series/S02_share_the_world.mp3",
  "assets/audio/series/S03_boys_and_girls.mp3",
  "assets/audio/series/S04_conan_main_theme.mp3",
  "assets/audio/series/S05_hongyanjie.mp3",
  "assets/fonts/display-800-0.woff2",
  "assets/fonts/tc-500-0.woff2",
  "assets/fonts/tc-500-1.woff2",
  "assets/fonts/tc-500-2.woff2",
  "assets/fonts/tc-500-3.woff2",
  "assets/fonts/tc-500-4.woff2",
  "assets/fonts/tc-500-5.woff2",
  "assets/fonts/tc-500-6.woff2",
  "assets/fonts/tc-500-7.woff2",
  "assets/fonts/tc-700-0.woff2",
  "assets/fonts/tc-700-1.woff2",
  "assets/fonts/tc-700-2.woff2",
  "assets/fonts/tc-700-3.woff2",
  "assets/fonts/tc-700-4.woff2",
  "assets/fonts/tc-700-5.woff2",
  "assets/fonts/tc-700-6.woff2",
  "assets/fonts/tc-700-7.woff2",
  "assets/fonts/tc-900-0.woff2",
  "assets/fonts/tc-900-1.woff2",
  "assets/fonts/tc-900-2.woff2",
  "assets/fonts/tc-900-3.woff2",
  "assets/fonts/tc-900-4.woff2",
  "assets/fonts/tc-900-5.woff2",
  "assets/fonts/tc-900-6.woff2",
  "assets/fonts/tc-900-7.woff2",
  "assets/icon.svg",
  "assets/img/anime/anime-059_deidara.jpg",
  "assets/img/anime/anime-060_sasori.jpg",
  "assets/img/anime/badges/anime-103_garrison.png",
  "assets/img/anime/badges/anime-103_hogwarts.png",
  "assets/img/anime/badges/anime-103_konoha.png",
  "assets/img/anime/badges/anime-103_mp.png",
  "assets/img/anime/badges/anime-103_strawhat.png",
  "assets/img/anime/badges/anime-103_survey.png",
  "assets/img/anime/badges/anime-103_training.png",
  "assets/img/anime/m09_ssj_goku.jpg",
  "assets/img/anime/naruto_scene_01.jpg",
  "assets/img/brand/adidas-cut.webp",
  "assets/img/brand/adidas-logo.webp",
  "assets/img/brand/asus-cut.webp",
  "assets/img/brand/asus-logo.webp",
  "assets/img/brand/chanel-cut.webp",
  "assets/img/brand/chanel-logo.webp",
  "assets/img/brand/dezheng-cut.webp",
  "assets/img/brand/dezheng-logo.webp",
  "assets/img/brand/ferrari-cut.webp",
  "assets/img/brand/ferrari-logo.webp",
  "assets/img/brand/giant-cut.webp",
  "assets/img/brand/giant-logo.webp",
  "assets/img/brand/gucci-cut.webp",
  "assets/img/brand/gucci-logo.webp",
  "assets/img/brand/hermes-cut.webp",
  "assets/img/brand/hermes-logo.webp",
  "assets/img/brand/kfc-cut.webp",
  "assets/img/brand/kfc-logo.webp",
  "assets/img/brand/lamborghini-cut.webp",
  "assets/img/brand/lamborghini-logo.webp",
  "assets/img/brand/lv-cut.webp",
  "assets/img/brand/lv-logo.webp",
  "assets/img/brand/mazda-cut.webp",
  "assets/img/brand/mazda-logo.webp",
  "assets/img/brand/mizuno-cut.webp",
  "assets/img/brand/mizuno-logo.webp",
  "assets/img/brand/pepsi-cut.webp",
  "assets/img/brand/pepsi-logo.webp",
  "assets/img/brand/porsche-cut.webp",
  "assets/img/brand/porsche-logo.webp",
  "assets/img/brand/puma-cut.webp",
  "assets/img/brand/puma-logo.webp",
  "assets/img/brand/redbull-cut.webp",
  "assets/img/brand/redbull-logo.webp",
  "assets/img/brand/swarovski-cut.webp",
  "assets/img/brand/swarovski-logo.webp",
  "assets/img/brand/tsmc-cut.webp",
  "assets/img/brand/tsmc-logo.webp",
  "assets/img/brand/zwilling-cut.webp",
  "assets/img/brand/zwilling-logo.webp",
  "assets/img/movie/chow-01.jpg",
  "assets/img/movie/chow-02.jpg",
  "assets/img/movie/chow-03.jpg",
  "assets/img/movie/chow-04.jpg",
  "assets/img/movie/chow-05.jpg",
  "assets/img/movie/chow-06.jpg",
  "assets/img/movie/chow-07.jpg",
  "assets/img/movie/chow-08.jpg",
  "assets/img/movie/chow-09.jpg",
  "assets/img/movie/chow-10.jpg",
  "assets/img/movie/chow-11.jpg",
  "assets/img/movie/chow-12.jpg",
  "assets/img/movie/chow-13.jpg",
  "assets/img/movie/chow-14.jpg",
  "assets/img/movie/chow-15.jpg",
  "assets/img/pic/pic-001.jpg",
  "assets/img/pic/pic-002.jpg",
  "assets/img/pic/pic-003.jpg",
  "assets/img/pic/pic-004.jpg",
  "assets/img/pic/pic-005.jpg",
  "assets/img/pic/pic-006.jpg",
  "assets/img/pic/pic-007.jpg",
  "assets/img/pic/pic-008.jpg",
  "assets/img/pic/pic-009.jpg",
  "assets/img/pic/pic-011.jpg",
  "assets/img/pic/pic-012.jpg",
  "assets/img/pic/pic-013.jpg",
  "assets/img/pic/pic-014.jpg",
  "assets/img/pic/pic-015.jpg",
  "assets/img/pic/pic-016.jpg",
  "assets/img/pic/pic-017.jpg",
  "assets/img/pic/pic-018.jpg",
  "assets/img/pic/pic-019.jpg",
  "assets/img/pic/pic-020.jpg",
  "assets/img/pic/pic-021.jpg",
  "assets/img/pic/pic-022.jpg",
  "assets/img/pic/pic-023.jpg",
  "assets/img/pic/pic-024.jpg",
  "assets/img/pic/pic-025.jpg",
  "assets/img/pic/pic-026.jpg",
  "assets/img/pic/pic-027.jpg",
  "assets/img/pic/pic-028.jpg",
  "assets/img/pic/pic-029.jpg",
  "assets/img/pic/pic-030.jpg",
  "assets/img/pic/pic-031.jpg",
  "assets/img/pic/pic-032.jpg",
  "assets/img/pic/pic-033.jpg",
  "assets/img/pic/pic-034.jpg",
  "assets/img/pic/pic-035.jpg",
  "assets/img/pic/pic-036.jpg",
  "assets/img/pic/pic-037.jpg",
  "assets/img/pic/pic-038.jpg",
  "assets/img/pic/pic-039.jpg",
  "assets/img/pic/pic-040.jpg",
  "assets/img/pic/pic-041.jpg",
  "assets/img/pic/pic-042.jpg",
  "assets/img/pic/pic-043.jpg",
  "assets/img/pic/pic-044.jpg",
  "assets/img/pic/pic-045.jpg",
  "assets/img/pic/pic-046.jpg",
  "assets/img/pic/pic-047.jpg",
  "assets/img/pic/pic-048.jpg",
  "assets/img/pic/pic-049.jpg",
  "assets/img/pic/pic-050.jpg",
  "assets/img/pic/pic-051.jpg",
  "assets/img/pic/pic-052.jpg",
  "assets/img/pic/pic-053.jpg",
  "assets/img/pic/pic-054.jpg",
  "assets/img/pic/pic-055.jpg",
  "assets/img/pic/pic-056.jpg",
  "assets/img/pic/pic-057.jpg",
  "assets/img/pic/pic-058.jpg",
  "assets/img/pic/pic-059.jpg",
  "assets/img/pic/pic-060.jpg",
  "assets/img/pic/pic-061.jpg",
  "assets/img/pic/pic-062.jpg",
  "assets/img/pic/pic-063.jpg",
  "assets/img/pic/pic-064.jpg",
  "assets/img/pic/zhenhuan_guojunwang.jpg",
  "assets/img/series/NA-07_madara_chest.jpg",
  "assets/img/series/NA_jiraiya_sage.jpg",
  "assets/img/series/OP-07_buster_call.jpg",
  "assets/img/who/who-001.jpg",
  "assets/img/who/who-002.jpg",
  "assets/img/who/who-003.jpg",
  "assets/video/anime-019_leviosa.mp4",
  "assets/video/anime-024_ironman.mp4",
  "assets/video/series/CONAN_kurogane_trailer.mp4",
  "assets/video/series/CONAN_kurogane_trailer_v2.mp4",
  "bank/anime.js",
  "bank/brand.js",
  "bank/cold.js",
  "bank/ksong.js",
  "bank/pic.js",
  "bank/rounds.json",
  "bank/tags.json",
  "bank/who.js",
  "css/app.css",
  "css/fonts.css",
  "css/presenter.css",
  "index.html",
  "js/app.js",
  "js/core.js",
  "js/display.js",
  "js/editor-image.js",
  "js/editor-image2.js",
  "js/editor-labels.js",
  "js/editor-live.js",
  "js/editor-media.js",
  "js/editor-review.js",
  "js/editor-series.js",
  "js/editor-zoom.js",
  "js/editor.js",
  "js/figure.js",
  "js/media.js",
  "js/presenter.js",
  "js/sound.js",
  "js/types/choice.js",
  "js/types/fill.js",
  "js/types/open.js",
  "js/types/truefalse.js",
  "js/vendor/qrcode.js",
  "manifest.webmanifest",
  "presenter.html",
  "samples/demo/demo.js",
  "samples/media/anim-life.webm",
  "samples/media/b04a.jpg",
  "samples/media/b04q.jpg",
  "samples/media/b09a.jpg",
  "samples/media/b13a.jpg",
  "samples/media/g-twinkle.mp3",
  "samples/media/h-naruto.mp4",
  "samples/media/logo-ferrari.jpg",
  "samples/media/logo-ferrari.png",
  "samples/media/logo-giant.jpg",
  "samples/media/logo-hermes.jpg",
  "samples/media/logo-kfc.jpg",
  "samples/media/logo-lambo.jpg",
  "samples/media/logo-mazda.jpg",
  "samples/media/logo-porsche.jpg",
  "samples/media/logo-puma.jpg",
  "samples/media/p03a.jpg",
  "samples/media/p08a.jpg",
  "samples/samples.js",
  "templates.html",
  "themes/anime.js",
  "themes/brand.js",
  "themes/cold.js",
  "themes/ksong.js",
  "themes/pic.js",
  "themes/topic.js",
  "themes/who.js"
];
/* BUILD:END */

const CACHE = 'chillquiz-' + VERSION;

// 下載進度：每存好一個檔，就（約每 300ms 一次＋最後一次）通知所有頁面，開始畫面用來顯示進度條
const tellProgress = (done, total) => self.clients.matchAll({ includeUncontrolled: true, type: 'window' })
  .then((cs) => cs.forEach((c) => c.postMessage({ type: 'dl', version: VERSION, done, total }))).catch(() => {});
self.addEventListener('install', (e) => {
  let done = 0, last = 0;
  const total = ASSETS.length;
  const step = () => {
    done++;
    const now = Date.now();
    if (done >= total || now - last >= 300) { last = now; return tellProgress(done, total); }
  };
  tellProgress(0, total);
  e.waitUntil(caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) =>
    fetch(new Request(u, { cache: 'reload' })).then((r) => { if (r.ok) return c.put(u, r); }).catch(() => null).then(step)
  ))));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('chillquiz-') && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('message', (e) => {
  const d = e.data || {};
  if (d.type === 'skipWaiting') self.skipWaiting();
  if (d.type === 'status' && e.ports[0]) {
    caches.open(CACHE).then((c) => Promise.all(ASSETS.map((u) => c.match(u)))).then((hits) => {
      e.ports[0].postMessage({ version: VERSION, total: ASSETS.length, cached: hits.filter(Boolean).length });
    });
  }
});

// 先用快取（離線、不受網速影響），快取沒有才連網
// 例外：題庫編輯頁與它的預覽（editor.html、js/editor*.js、editor 開的頁面、?preview=）、版型展示頁 templates.html 與它載入的檔案（老大 2026-12-02）一律先連網讀最新版，離線才用快取
const isEditorUrl = (u) => /\/(editor|templates)\.html$|\/js\/editor[^/]*\.js$/.test(new URL(u).pathname) || /[?&]preview=/.test(u);
// 影音的 Range 請求（播放器要跳到指定秒數）：快取或網路拿整個檔案，切出要的位元組回 206，否則 currentTime 設了也跳不過去
// 整檔 Blob 記在記憶體裡（最多 4 個）；Blob 由瀏覽器管理、slice 不會複製資料，大影片也不會爆記憶體
const blobMemo = new Map();
const memoBlob = (key, blob, type, ttl) => {
  blobMemo.delete(key); blobMemo.set(key, { blob, type, until: ttl ? Date.now() + ttl : Infinity });
  while (blobMemo.size > 4) blobMemo.delete(blobMemo.keys().next().value);
};
const rangeResponse = (blob, type, header) => {
  const total = blob.size;
  const m = /^bytes=(\d*)-(\d*)/.exec(header || '');
  let start, end;
  if (!m || (m[1] === '' && m[2] === '')) { start = 0; end = total - 1; }
  else if (m[1] === '') { start = Math.max(0, total - Number(m[2])); end = total - 1; }
  else { start = Number(m[1]); end = m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1); }
  if (start >= total || start > end) {
    return new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */' + total, 'Accept-Ranges': 'bytes' } });
  }
  const part = blob.slice(start, end + 1);
  return new Response(part, { status: 206, statusText: 'Partial Content', headers: {
    'Content-Type': type || blob.type || 'application/octet-stream',
    'Content-Range': 'bytes ' + start + '-' + end + '/' + total,
    'Content-Length': String(part.size),
    'Accept-Ranges': 'bytes',
  } });
};
const fullBlob = async (res) => ({ blob: await res.blob(), type: res.headers.get('Content-Type') || '' });
async function serveRange(req, c, fresh) {
  const url = req.url, header = req.headers.get('Range');
  const key = (fresh ? 'fresh:' : 'cache:') + url;
  const memo = blobMemo.get(key);
  if (memo && memo.until > Date.now()) return rangeResponse(memo.blob, memo.type, header);
  if (fresh) {
    // 編輯頁／預覽：先連網讀最新的整個檔案（不帶 Range，不寫進快取），離線才用快取
    try {
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok && r.status === 200) { const f = await fullBlob(r); memoBlob(key, f.blob, f.type, 30000); return rangeResponse(f.blob, f.type, header); }
      if (r.ok) return r;
    } catch (err) { /* 離線：往下用快取 */ }
    const hit = await c.match(url, { ignoreSearch: true });
    if (!hit) return Response.error();
    const f = await fullBlob(hit);
    return rangeResponse(f.blob, f.type, header);
  }
  let hit = await c.match(url, { ignoreSearch: true });
  if (!hit) {
    try {
      const r = await fetch(url);
      if (!r.ok || r.status !== 200) return r;
      await c.put(url, r.clone());
      hit = r;
    } catch (err) { return Response.error(); }
  }
  const f = await fullBlob(hit);
  memoBlob(key, f.blob, f.type, 0);
  return rangeResponse(f.blob, f.type, header);
}
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    let fresh = isEditorUrl(req.url) || req.cache === 'no-store';
    if (!fresh && e.clientId) { const cl = await self.clients.get(e.clientId); fresh = !!cl && isEditorUrl(cl.url); }
    if (req.headers.has('Range')) return serveRange(req, c, fresh);
    if (fresh) {
      try { return await (req.mode === 'navigate' ? fetch(req) : fetch(req.url, { cache: 'no-store' })); }
      catch (err) { return (await c.match(req, { ignoreSearch: true })) || (req.mode === 'navigate' ? c.match('index.html') : Response.error()); }
    }
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try {
      const r = await fetch(req);
      if (r.ok && new URL(req.url).pathname.endsWith('/')) c.put(req, r.clone());
      return r;
    } catch (err) { return req.mode === 'navigate' ? c.match('index.html') : Response.error(); }
  })());
});
