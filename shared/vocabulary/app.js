/* TOEIC EVERYDAY Vocabulary — all classes use the same UI.
   The page loads the same synchronous auth.js as shared/practice/practice.html.
   This module does not define a separate password or authentication mechanism. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  let started = false;
  let classId = '', all = [], deck = [], index = 0, known = new Set();
  let direction = 'en', mode = 'flash', flipped = false, reviewed = false;
  let score = 0, attempts = 0, request = 0;
  const normalize = str => String(str).normalize('NFKC').trim().toLocaleLowerCase().replace(/\s+/g,' ');
  const keyFor = row => JSON.stringify([normalize(row.word), normalize(row.meaning)]);
  const saveKey = () => 'toeic-vocabulary-known-v1:' + classId;
  const saveKnown = () => {
    try { localStorage.setItem(saveKey(), JSON.stringify([...known])); }
    catch { setStatus('Không thể lưu tiến độ trên trình duyệt này.', true); }
  };
  function readKnown() {
    try {
      const saved = JSON.parse(localStorage.getItem(saveKey()) || '[]');
      return new Set(Array.isArray(saved) ? saved.filter(x => typeof x === 'string') : []);
    } catch { return new Set(); }
  }
  function setStatus(text, error=false) {
    $('status').textContent = text;
    $('status').classList.toggle('error',error);
  }
  function shuffled(items) {
    const copy = [...items];
    for (let i=copy.length-1; i>0; i--) {
      const j=Math.floor(Math.random()*(i+1));
      [copy[i],copy[j]]=[copy[j],copy[i]];
    }
    return copy;
  }
  function parseVocabulary(csv) {
    if (typeof Papa === 'undefined') throw Error('Không tải được thư viện đọc CSV.');
    const parsed = Papa.parse(csv,{delimiter:',',skipEmptyLines:'greedy'});
    if (parsed.errors.length) throw Error('Dữ liệu CSV không hợp lệ.');
    const unique = new Map();
    for (const row of parsed.data) {
      const word=String(row[0]||'').trim(), example=String(row[1]||'').trim(), meaning=String(row[2]||'').trim();
      if (!word || !meaning || /^([A-Z])\1\1$/.test(word)) continue;
      const data={word,example,meaning};
      data.key=keyFor(data);
      if (!unique.has(data.key)) unique.set(data.key,data);
    }
    return [...unique.values()];
  }
  function buildLetters() {
    const previous=$('letter').value;
    $('letter').replaceChildren(new Option('Tất cả A–Z',''));
    const counts=new Map();
    for (const row of all) {
      const first=row.word.charAt(0).toUpperCase();
      const group=/^[A-Z]$/.test(first)?first:'Khác';
      counts.set(group,(counts.get(group)||0)+1);
    }
    [...counts].sort(([a],[b])=>a.localeCompare(b)).forEach(([group,count])=>{
      $('letter').add(new Option(group+' ('+count+')',group));
    });
    if ([...$('letter').options].some(o=>o.value===previous)) $('letter').value=previous;
  }
  function buildDeck(random=false,preserveKey=null) {
    const group=$('letter').value, scope=$('scope').value;
    deck=all.filter(item=>{
      const first=item.word.charAt(0).toUpperCase();
      const category=/^[A-Z]$/.test(first)?first:'Khác';
      return (!group || group===category) &&
        (scope==='all' || (scope==='known' ? known.has(item.key) : !known.has(item.key)));
    });
    if(random) deck=shuffled(deck);
    index=preserveKey ? Math.max(0,deck.findIndex(item=>item.key===preserveKey)) : 0;
    flipped=false; reviewed=false; score=0; attempts=0;
    render();
  }
  async function load() {
    const thisRequest=++request, chosen=$('classSelect').value;
    const classes=typeof VOCAB_CLASSES==='undefined'?[]:VOCAB_CLASSES;
    const cls=classes.find(c=>String(c.id)===chosen);
    $('study').hidden=true;
    $('reload').disabled=true;
    setStatus('Đang đồng bộ từ vựng...');
    if(!cls){setStatus('Chưa tìm thấy cấu hình của lớp.',true);$('reload').disabled=false;return;}
    try {
      const response=await fetch(cls.csvUrl,{cache:'no-store'});
      if(!response.ok) throw Error('HTTP '+response.status);
      const csv=await response.text();
      const data=parseVocabulary(csv);
      if(thisRequest!==request) return;
      classId=chosen; all=data; known=readKnown();
      buildLetters();
      deck=[]; $('scope').value='all';
      buildDeck();
      $('study').hidden=false;
      setStatus('Đã đồng bộ '+all.length+' từ vựng · '+new Date().toLocaleTimeString('vi-VN',{hour:'2-digit',minute:'2-digit'}));
      try { localStorage.setItem('toeic-vocabulary-last-class',classId); } catch {}
    } catch(error) {
      if(thisRequest===request) setStatus('Không thể tải từ vựng: '+error.message+'. Hãy kiểm tra đường dẫn CSV và thử lại.',true);
    } finally { if(thisRequest===request) $('reload').disabled=false; }
  }
  function stats() {
    const n=all.reduce((sum,item)=>sum+(known.has(item.key)?1:0),0);
    const pct=all.length?Math.round(n/all.length*100):0;
    $('total').textContent=all.length;
    $('knownCount').textContent=n;
// Cập nhật danh sách từ đã nhớ
const remembered = all
  .filter(item => known.has(item.key))
  .sort((a, b) => a.word.localeCompare(b.word, 'en'));

const knownList = $('knownWordList');

if (knownList) {
  $('knownListCount').textContent = remembered.length;

  const className =
    $('classSelect').selectedOptions[0]?.textContent || classId;

  $('knownListMeta').textContent =
    className + ' · ' + remembered.length + ' từ đã nhớ';

  $('knownListEmpty').hidden = remembered.length > 0;

  knownList.replaceChildren();

  remembered.forEach(item => {
    const li = document.createElement('li');
    li.textContent = item.word;
    knownList.appendChild(li);
  });
}
     
    $('remaining').textContent=all.length-n;
    $('percent').textContent=pct+'%';
    $('progressBar').style.width=pct+'%';
    $('progressBar').parentElement.setAttribute('aria-valuenow',pct);
  }
  function clearFeedback(id) {
    $(id).textContent=''; $(id).classList.remove('good','bad');
  }
  function render() {
    stats();
    const item=deck[index];
    $('empty').hidden=!!item;
    $('navigation').hidden=!item;
    $('speak').hidden=!item || !('speechSynthesis' in window);
    $('speak').disabled=!item || (mode!=='flash' && !reviewed);
    $('position').textContent=item?(index+1)+' / '+deck.length:'0 / 0';
    $('sessionLabel').textContent=mode==='flash'? (item&&known.has(item.key)?'Đã nhớ':'') : 'Đúng '+score+' / '+attempts;
    $('flashView').hidden=!(item&&mode==='flash');
    $('quizView').hidden=!(item&&mode==='quiz');
    $('typingView').hidden=!(item&&mode==='typing');
    $('previous').hidden=mode!=='flash';
    $('previous').disabled=deck.length<2;
    $('next').disabled=mode!=='flash'&&!reviewed;
    $('next').textContent=index===deck.length-1?'Về đầu →':'Tiếp →';
    if(!item) return;
    if(mode==='flash') renderCard(item);
    if(mode==='quiz') renderQuiz(item);
    if(mode==='typing') renderTyping(item);
  }
  function renderCard(item) {
    const showWord=direction==='en'?!flipped:flipped;
    $('sideLabel').textContent=showWord?'TIẾNG ANH':'NGHĨA TIẾNG VIỆT';
    $('cardWord').textContent=showWord?item.word:item.meaning;
    $('cardExample').textContent=item.example;
    $('cardExample').hidden=!flipped || !item.example;
    $('card').classList.toggle('flipped',flipped);
  }
  function setRating(value) {
    const item=deck[index];
    if(!item) return;
    if(value) known.add(item.key);else known.delete(item.key);
    saveKnown();
    if($('scope').value!=='all' &&
       ($('scope').value==='known'?!value:value)) {
      deck.splice(index,1); index=deck.length?index%deck.length:0;
    } else { index=(index+1)%deck.length; }
    flipped=false;render();
  }
  function navigate(delta) {
    if(!deck.length) return;
    index=(index+delta+deck.length)%deck.length;
    flipped=false;reviewed=false;render();
  }
  function renderQuiz(item) {
    clearFeedback('quizFeedback');
    $('choices').replaceChildren();
    const correct=direction==='en'?item.meaning:item.word;
    const question=direction==='en'?item.word:item.meaning;
    $('quizPrompt').textContent=(direction==='en'?'Chọn nghĩa tiếng Việt: ':'Chọn từ tiếng Anh: ')+question;
    const field=direction==='en'?'meaning':'word';
    const pool=new Map();
    const promptField=direction==='en'?'word':'meaning';
    for (const candidate of all) {
      if(normalize(candidate[promptField])!==normalize(item[promptField]) && normalize(candidate[field])!==normalize(correct))
        pool.set(normalize(candidate[field]),candidate[field]);
    }
    const options=shuffled([correct,...shuffled([...pool.values()]).slice(0,3)]);
    if(options.length<2){
      $('quizFeedback').textContent='Cần ít nhất hai đáp án khác nhau để tạo câu hỏi.';
      $('next').disabled=false;
      return;
    }
    for (const option of options) {
      const b=document.createElement('button');
      b.type='button';b.className='choice';b.textContent=option;
      b.addEventListener('click',()=>{
        if(reviewed)return;reviewed=true;attempts++;
        const good=option===correct;if(good)score++;
        for(const child of $('choices').children) {
          child.disabled=true;
          if(child.textContent===correct)child.classList.add('correct');
        }
        if(!good)b.classList.add('incorrect');
        $('quizFeedback').textContent=(good?'Chính xác! ':'Đáp án đúng: '+correct+'. ')+(item.example?'Ví dụ: '+item.example:'');
        $('quizFeedback').classList.add(good?'good':'bad');
        $('sessionLabel').textContent='Đúng '+score+' / '+attempts;
        $('next').disabled=false;$('speak').disabled=false;
      });
      $('choices').append(b);
    }
  }
  function renderTyping(item) {
    clearFeedback('typingFeedback');
    $('typingPrompt').textContent=item.meaning;
    $('answer').value='';$('answer').disabled=false;$('check').disabled=false;
  }
  function checkTyping(event) {
    event.preventDefault();
    const item=deck[index];if(!item||reviewed)return;
    const answer=normalize($('answer').value);
    if(!answer){$('typingFeedback').textContent='Hãy nhập câu trả lời.';return;}
    const raw=normalize(item.word);
    const withoutTrailing=normalize(item.word.replace(/\s*\([^)]*\)\s*$/,''));
    const good=answer===raw || (withoutTrailing && answer===withoutTrailing);
    reviewed=true;attempts++;if(good)score++;
    $('answer').disabled=true;$('check').disabled=true;
    $('typingFeedback').textContent=(good?'Chính xác! ':'Đáp án đúng: '+item.word+'. ')+(item.example?'Ví dụ: '+item.example:'');
    $('typingFeedback').classList.add(good?'good':'bad');
    $('sessionLabel').textContent='Đúng '+score+' / '+attempts;
    $('next').disabled=false;$('speak').disabled=false;
  }
  function speak() {
    const item=deck[index];if(!item || !('speechSynthesis' in window))return;
    const utterance=new SpeechSynthesisUtterance(item.word.replace(/\s*\([^)]*\)\s*$/,''));
    utterance.lang='en-US';utterance.rate=.9;
    window.speechSynthesis.cancel();window.speechSynthesis.speak(utterance);
  }
  function start() {
    if(started)return;started=true;
    $('authNotice').hidden=true;$('app').hidden=false;
    $('logout').hidden=false;
    $('logout').addEventListener('click',()=>logoutToeic());
    const classes=typeof VOCAB_CLASSES==='undefined'?[]:VOCAB_CLASSES;
    if(!classes.length){setStatus('Không tìm thấy VOCAB_CLASSES trong classes.js.',true);return;}
    for(const cls of classes) $('classSelect').add(new Option(cls.name,String(cls.id)));
    try {
      const last=localStorage.getItem('toeic-vocabulary-last-class');
      if([...$('classSelect').options].some(o=>o.value===last))$('classSelect').value=last;
    }catch{}
    $('classSelect').addEventListener('change',load);$('reload').addEventListener('click',load);
    $('letter').addEventListener('change',()=>buildDeck());$('scope').addEventListener('change',()=>buildDeck());
    $('direction').addEventListener('change',()=>{direction=$('direction').value;buildDeck();});
    $('shuffle').addEventListener('click',()=>buildDeck(true));
    document.querySelectorAll('[data-mode]').forEach(b=>b.addEventListener('click',()=>{
      mode=b.dataset.mode;
      $('direction').disabled=mode==='typing';
      document.querySelectorAll('[data-mode]').forEach(other=>{
        other.classList.toggle('active',other===b);
        other.setAttribute('aria-pressed',String(other===b));
      });
      buildDeck();
    }));
    $('card').addEventListener('click',()=>{if(deck[index]){flipped=!flipped;renderCard(deck[index]);}});
    $('knownBtn').addEventListener('click',()=>setRating(true));
    $('unknownBtn').addEventListener('click',()=>setRating(false));
    $('previous').addEventListener('click',()=>navigate(-1));
    $('next').addEventListener('click',()=>navigate(1));
    $('speak').addEventListener('click',speak);
    $('typingView').addEventListener('submit',checkTyping);
     // Phím tắt dành cho Flashcard
let standaloneModifier = null;

function canUseShortcuts(e) {
  const target = e.target;

  return mode === 'flash' &&
    deck.length > 0 &&
    !(
      target instanceof Element &&
      (target.closest('input, textarea, select') ||
       target.isContentEditable)
    );
}

document.addEventListener('keydown', e => {
  if (e.repeat) return;

  if (!canUseShortcuts(e)) {
    standaloneModifier = null;
    return;
  }

  if (e.key === 'Control' || e.key === 'Shift') {
    standaloneModifier =
      !e.altKey && !e.metaKey &&
      !(e.ctrlKey && e.shiftKey)
        ? e.key
        : null;
    return;
  }

  standaloneModifier = null;

  if (e.ctrlKey || e.shiftKey || e.altKey || e.metaKey)
    return;

  if (e.key === 'ArrowLeft') {
    e.preventDefault();
    $('previous').click();
  }

  if (e.key === 'ArrowRight') {
    e.preventDefault();
    $('next').click();
  }
});

document.addEventListener('keyup', e => {
  if (e.key !== standaloneModifier) return;

  standaloneModifier = null;

  if (!canUseShortcuts(e)) return;

  if (e.key === 'Control') {
    e.preventDefault();
    $('card').click();
  }

  if (e.key === 'Shift') {
    e.preventDefault();
    $('speak').click();
  }
});

window.addEventListener('blur', () => {
  standaloneModifier = null;
});
    load();
  }
  document.addEventListener('DOMContentLoaded',()=>{
    // The existing auth.js handles its own session check/redirect, just as on Practice.
    if(typeof logoutToeic!=='function'){
      $('authNotice').querySelector('p').textContent='Không tải được chức năng đăng nhập. Hãy quay về trang chủ rồi thử lại.';
      return;
    }
    start();
  });
})();
