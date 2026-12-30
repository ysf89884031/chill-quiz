"""2026-12-30 V26：老大 12-30 編輯頁核准的台詞影片，補到既有台詞卡的原音與指定空格（公布時播原音）。
老大：「剛核准的素材出新題都優先放進去」、卡片「先出題不組關」；空格照老大寫的素材主體 [ ]。
pic-106 犀利人妻（M-0393-02）、pic-107 無間道（M-0394-03）、pic-110 熱血男兒（M-0395-02）、pic-121 後宮甄嬛傳（M-0390-03）。
用法：python3 -I tests/命題員/台詞原音補上_1230.py [--write]"""
import json, sys
W = '--write' in sys.argv
V = 'assets/video/素材/'
CH = {
 'pic-106': dict(audio={'audio': V + 'M-0393.mp4', 'start': 12.7, 'end': 17.7}, text='在愛情的世界裡，不被愛的那個，才是第三者',
                 blanks='在愛情的世界裡，［不被愛的那個］，才是第三者', note='也接受：不被愛的才是第三者。'),
 'pic-107': dict(audio={'audio': V + 'M-0394.mp4', 'start': 116.2, 'end': 121.2}, text='我以前沒得選擇，現在我想做一個好人',
                 blanks='我以前沒得選擇，［現在我想做一個好人］', note='也接受：現在我想做個好人。'),
 'pic-110': dict(audio={'audio': V + 'M-0395.mp4', 'start': 26.5, 'end': 28.3}, text='食屎啦你',
                 blanks='［食屎啦你］', note='粵語，意思是「吃屎啦你」。也接受：吔屎啦你。'),
 'pic-121': dict(audio={'audio': V + 'M-0390.mp4', 'start': 244.4, 'end': 247.4}),
}
p = 'bank/pic.js'; lines = open(p, encoding='utf-8').read().split('\n'); done = []
for k, l in enumerate(lines):
    s = l.strip()
    for pid, ch in CH.items():
        if s.startswith('{"id": "%s"' % pid):
            q = json.loads(s.rstrip(',')); qq = q['quote']; old = dict(qq)
            if 'blanks' in ch: qq.pop('fill', None)
            new = {'audio': ch['audio']}
            for key in ('text', 'blanks', 'hintBefore', 'hint', 'note'):
                if key in ch: new[key] = ch[key]
                elif key in qq: new[key] = qq[key]
            for key in qq:
                if key not in new and key != 'fill': new[key] = qq[key]
            q['quote'] = new
            lines[k] = '  ' + json.dumps(q, ensure_ascii=False) + (',' if l.rstrip().endswith(',') else '')
            print(pid, '舊', json.dumps(old, ensure_ascii=False)); print(pid, '新', json.dumps(new, ensure_ascii=False)); done.append(pid)
assert sorted(done) == sorted(CH), done
if W: open(p, 'w', encoding='utf-8').write('\n'.join(lines)); print('已寫入')
