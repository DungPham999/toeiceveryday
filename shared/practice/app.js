(()=>{
const D=window.PRACTICE_DATA,$=id=>document.getElementById(id), audio=$("audio"),canvas=$("waveform"),ctx=canvas.getContext("2d");
const exercises=[];(D.sections||[]).forEach(s=>(s.exercises||[]).forEach(e=>exercises.push({...e,_section:s.label})));
if(!exercises.length)throw new Error("Unit chưa có Exercise.");
const parts=[...new Set(exercises.map(e=>+e.part))].sort((a,b)=>a-b);
const base=D.storageKey||"toeic-practice",K={
 a:base+"-answers",
 c:base+"-checked",
 m:base+"-marked",
 w:base+"-p7-width",
 da:base+"-dictation-answers",
 ds:base+"-dictation-status",
 dd:base+"-dictation-done",
 dr:base+"-dictation-revealed",
 dt:base+"-dictation-attempts",
 dl:base+"-dictation-locked"
};
const load=(k,f)=>{try{return JSON.parse(sessionStorage.getItem(k)||JSON.stringify(f))}catch{return f}};
let answers=load(K.a,{}),
    checked=new Set(load(K.c,[])),
    marked=new Set(load(K.m,[])),
    dictationAnswers=load(K.da,{}),
    dictationStatus=load(K.ds,{}),
    dictationDone=new Set(load(K.dd,[])),
    dictationRevealed=new Set(load(K.dr,[])),
    dictationAttempts=load(K.dt,{}),
    dictationLocked=new Set(load(K.dl,[])),
    p7width=+localStorage.getItem(K.w)||52;
let dictationOpen=new Set();
let part=parts[0],exIndex=0,itemIndex=0,focus=null,currentEx,currentItem,speedIndex=1;const speeds=[.75,1,1.25];
$("unitTitle").textContent=D.title||"Practice Unit";$("paletteKicker").textContent=(D.title||"Practice Unit").toUpperCase();

const exs=p=>exercises.filter(e=>+e.part===+p), nq=(q,i=0)=>({...q,n:q.number??q.n??i+1});
function items(e){
 const p=+e.part;
 if(p===5) return [{id:(e.id||"p5")+"-all",questions:(e.questions||[]).map(nq),wholeExercise:true}];
 if([1,2].includes(p)) return (e.questions||[]).map((q,i)=>({id:`${e.id||"ex"}-q-${q.number??i+1}`,start:q.start,end:q.end,image:q.image,graphic:q.graphic,script:q.script,questions:[nq(q,i)]}));
 if((e.sets||[]).length) return e.sets.map((s,i)=>({...s,id:s.id||`${e.id||"ex"}-set-${i+1}`,questions:(s.questions||[]).map(nq)}));
 return [{id:(e.id||"ex")+"-set",passageHtml:e.passageHtml,script:e.script,questions:(e.questions||[]).map(nq)}];
}
const all=[];exercises.forEach(e=>items(e).forEach(it=>it.questions.forEach(q=>all.push({e,it,q}))));
const answered=q=>Object.prototype.hasOwnProperty.call(answers,q.n);
const itemDone=it=>it.questions.every(answered);
const qChecked=(q,it,e)=>[1,2,5].includes(+e.part)?answered(q):checked.has(it.id);
const correct=(q,it,e)=>qChecked(q,it,e)&&answers[q.n]===q.answer, wrong=(q,it,e)=>qChecked(q,it,e)&&answers[q.n]!==q.answer;
const esc=s=>String(s??"").replace(/[&<>'"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"}[c]));

const normalizeDictation=s=>String(s??"")
 .trim()
 .toLowerCase()
 .replace(/[’‘]/g,"'")
 .replace(/[.,!?;:"“”]/g,"")
 .replace(/\s+/g," ");

function parseDictation(text){
 const parts=[],re=/\{\{(.*?)\}\}/g;
 let last=0,m,blankIndex=0;
 while((m=re.exec(text||""))!==null){
   if(m.index>last)parts.push({type:"text",value:text.slice(last,m.index)});
   parts.push({type:"blank",answer:m[1],index:blankIndex++});
   last=re.lastIndex;
 }
 if(last<(text||"").length)parts.push({type:"text",value:text.slice(last)});
 return parts;
}

function makeHint(answer){
 return String(answer||"").split(" ").map(word=>{
   if(!word)return "";
   const first=word[0];
   return first+"_".repeat(Math.max(0,word.length-1));
 }).join(" ");
}

const dictationKey=target=>target?.n!=null?String(target.n):`set:${String(target?.id??"")}`;

function dictationState(target,keyOverride){
 if(!target?.dictation?.text)return null;
 const key=keyOverride||dictationKey(target);
 if(dictationDone.has(key))return "correct";
 if(dictationLocked.has(key))return "wrong";
 const st=dictationStatus[key]||[];
 if(st.some(x=>x==="wrong"))return "wrong";
 if((dictationAnswers[key]||[]).some(x=>String(x||"").trim()))return "started";
 return "todo";
}

function collectDictationUnits(){
 const units=[];
 exercises.forEach(e=>items(e).forEach(it=>{
   if(it?.dictation?.text)units.push({target:it,key:dictationKey(it),e,it});
   (it.questions||[]).forEach(q=>{if(q?.dictation?.text)units.push({target:q,key:dictationKey(q),e,it})});
 }));
 return units;
}

function saveDictation(){
 sessionStorage.setItem(K.da,JSON.stringify(dictationAnswers));
 sessionStorage.setItem(K.ds,JSON.stringify(dictationStatus));
 sessionStorage.setItem(K.dd,JSON.stringify([...dictationDone]));
 sessionStorage.setItem(K.dr,JSON.stringify([...dictationRevealed]));
 sessionStorage.setItem(K.dt,JSON.stringify(dictationAttempts));
 sessionStorage.setItem(K.dl,JSON.stringify([...dictationLocked]));
}

(function injectDictationStyles(){
 if(document.getElementById("dictationStyles"))return;
 const s=document.createElement("style");
 s.id="dictationStyles";
 s.textContent=`
 .dictation-actions-top{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
 .dictation-start-btn,.dictation-reveal-btn,.dictation-check-btn,.dictation-lock-btn{
   border:1px solid #e0b35c;border-radius:10px;padding:10px 14px;font-weight:700;cursor:pointer
 }
 .dictation-start-btn,.dictation-check-btn{background:#f59e0b;color:#fff}
 .dictation-reveal-btn{background:#fffaf3;color:#7a4a0a}
 .dictation-lock-btn{background:#fff;color:#a33b2f;border-color:#d9a29a}
 .dictation-box{margin-top:14px;padding:16px;border:1px solid #ead7b5;border-radius:14px;background:#fffaf3}
 .dictation-title{font-weight:800;color:#8b4b00;margin-bottom:6px}
 .dictation-note{font-size:13px;color:#796957;margin-bottom:14px}
 .dictation-script{font-size:17px;line-height:2.35;white-space:pre-wrap}
 .dictation-blank-wrap{display:inline-flex;flex-direction:column;vertical-align:middle;margin:0 4px;min-width:105px}
 .dictation-inline-input{width:100%;min-width:105px;box-sizing:border-box;border:0;border-bottom:2px solid #c6a66e;background:transparent;
   text-align:center;font-size:16px;padding:2px 5px;outline:none}
 .dictation-inline-input.correct{border-bottom-color:#16835f;color:#16835f;font-weight:700}
 .dictation-inline-input.wrong{border-bottom-color:#c54335;color:#b33125}
 .dictation-hint{font-size:11px;color:#c26a00;text-align:center;margin-top:2px;line-height:1.2}
 .dictation-bottom-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:16px}
 .dictation-complete{margin-top:12px;font-weight:800;color:#16835f}
 .dictation-palette-stats{padding:12px 16px;border-bottom:1px solid #eadfd2;background:#fffaf4;font-size:13px;line-height:1.55}
 .dictation-badge{display:block;margin-top:3px;font-size:10px;font-weight:800}
 .dictation-badge.correct{color:#0d7c59}.dictation-badge.wrong{color:#b33125}.dictation-badge.todo{color:#8a8178}
 `;
 document.head.appendChild(s);
})();


function save(){
  sessionStorage.setItem(K.a,JSON.stringify(answers));
  sessionStorage.setItem(K.c,JSON.stringify([...checked]));
  sessionStorage.setItem(K.m,JSON.stringify([...marked]));
  saveDictation();

  progress();
  palette();
}
 
function tabs(){
 $("partTabs").innerHTML="";parts.forEach(p=>{let b=document.createElement("button");b.textContent=`Part ${p}`;b.classList.toggle("active",p===part);b.onclick=()=>{part=p;exIndex=0;itemIndex=0;focus=null;render()};$("partTabs").appendChild(b)});
 $("exerciseTabs").innerHTML="";exs(part).forEach((e,i)=>{let b=document.createElement("button");b.textContent=e.label||`Exercise ${i+1}`;b.classList.toggle("active",i===exIndex);b.onclick=()=>{exIndex=i;itemIndex=0;focus=null;render()};$("exerciseTabs").appendChild(b)})
}
function render(){
 currentEx=exs(part)[exIndex]||exs(part)[0];const list=items(currentEx);if(itemIndex>=list.length)itemIndex=0;currentItem=list[itemIndex];
 focus=currentItem.questions.some(q=>q.n===focus)?focus:currentItem.questions[0]?.n;
 $("partBadge").textContent=`Part ${part}`;$("groupLabel").textContent=currentEx.label||`Exercise ${exIndex+1}`;
 tabs();layoutMode();source();questions();dots();palette();
 $("prevBtn").disabled=itemIndex===0&&exIndex===0&&parts.indexOf(part)===0;
 if(part!==5)window.scrollTo({top:0,behavior:"smooth"});
}


function layoutMode(){
 const m=$("mainLayout"),sp=$("splitter"),src=$("sourcePanel"),nav=$("navRow");

 m.className="layout";
 sp.classList.add("hidden");
 src.classList.remove("hidden");
 nav.classList.remove("hidden");

 if(part===5){
   m.classList.add("part5");
   src.classList.add("hidden");
   m.style.removeProperty("--left");
 }

 else if([3,4,6,7].includes(part)){
   m.classList.add("split-layout");
   sp.classList.remove("hidden");
   m.style.setProperty("--left",p7width+"%");
 }

 else{
   m.style.removeProperty("--left");
 }
}

 
 
function source(){
 $("visualWrap").innerHTML="";$("passageWrap").classList.add("hidden");$("audioCard").classList.add("hidden");$("scriptBox").classList.add("hidden");
 if(part<=4){
   $("audioCard").classList.remove("hidden");
   const src=currentItem.image||currentItem.graphic;if(src){const im=document.createElement("img");im.src=src;im.alt="TOEIC visual";$("visualWrap").appendChild(im)}
   if(currentEx.audio&&audio.getAttribute("src")!==currentEx.audio)audio.src=currentEx.audio;
const b=bounds();

if(
  audio.readyState>=1 &&
  (
    audio.currentTime < b.start ||
    audio.currentTime > b.end
  )
){
  audio.currentTime=b.start;
}

$("duration").textContent=fmt(Math.max(0,b.end-b.start));
drawWave();
  
   if([1,2].includes(part)&&currentItem.questions.every(answered)){
     const q=currentItem.questions[0];
     const key=String(q?.n??"");
     // Trong lúc đang làm Dictation thì ẩn full script để tránh nhìn chép.
     // Riêng khi Dictation đã bị khóa, giữ phần bài làm Dictation trên màn hình
     // và đồng thời hiện full script để học viên đối chiếu chỗ sai.
     if(
       dictationLocked.has(key) ||
       (!dictationOpen.has(key) && (!q?.dictation?.text || dictationDone.has(key) || dictationRevealed.has(key)))
     )showScript();
   }else if([3,4].includes(part)&&checked.has(currentItem.id)){
     const key=dictationKey(currentItem);
     const hasDictation=!!currentItem?.dictation?.text;
     // Part 3–4: một Dictation cho cả conversation/talk. Khi đang làm thì ẩn full script.
     // Nếu không có Dictation, hoặc đã bỏ qua/hoàn thành/khóa, script hoạt động như bình thường.
     if(
       !hasDictation ||
       dictationLocked.has(key) ||
       (!dictationOpen.has(key) && (dictationDone.has(key) || dictationRevealed.has(key)))
     )showScript();
   }
} else if([6,7].includes(part)){
  $("passageWrap").classList.remove("hidden");

  const passageTitle =
    currentItem.passageTitle ||
    currentEx.passageTitle ||
    "";

  const passageContent =
    currentItem.passageHtml ||
    currentEx.passageHtml ||
    "<p>Passage unavailable.</p>";

  $("passageHtml").innerHTML =
    (passageTitle
      ? `<div class="passage-title">${esc(passageTitle)}</div>`
      : "")
    + passageContent;
}
}

function renderDictation(target,card,keyOverride){
 if(!target?.dictation?.text)return;
 const key=keyOverride||dictationKey(target);
 const dictation=target.dictation;

 const topActions=document.createElement("div");
 topActions.className="dictation-actions-top";

 const start=document.createElement("button");
 start.className="dictation-start-btn";
 const isLocked=dictationLocked.has(key);
 start.textContent=isLocked?"🔒 Dictation đã khóa":(dictationOpen.has(key)?"▲ Đóng chép chính tả":"🎧 Luyện chép chính tả");
 start.disabled=isLocked;
 start.onclick=()=>{
   if(dictationLocked.has(key))return;
   dictationOpen.has(key)?dictationOpen.delete(key):dictationOpen.add(key);
   // Cập nhật cả source panel: mở Dictation thì ẩn script, đóng thì có thể hiện lại.
   source();
   questions();
 };

 const reveal=document.createElement("button");
 reveal.className="dictation-reveal-btn";
 if(dictationLocked.has(key)){
   reveal.textContent="Script đã mở để đối chiếu";
   reveal.disabled=true;
 }else if(dictationOpen.has(key)){
   reveal.textContent="Script tạm ẩn khi Dictation";
   reveal.disabled=true;
 }else{
   reveal.textContent=dictationRevealed.has(key)?"Script đã mở":"Xem Script / Bỏ qua Dictation";
   reveal.disabled=dictationRevealed.has(key);
 }
 reveal.onclick=()=>{
   dictationRevealed.add(key);
   saveDictation();
   source();
   questions();
 };

 topActions.append(start,reveal);
 card.appendChild(topActions);

 if(!dictationOpen.has(key))return;

 const box=document.createElement("div");
 box.className="dictation-box";

 const title=document.createElement("div");
 title.className="dictation-title";
 title.textContent="🎧 LISTENING DICTATION";

 const note=document.createElement("div");
 note.className="dictation-note";
 note.textContent="Nghe lại và điền các cụm từ bị khuyết. Có thể điền và check nhiều lần đến khi đúng.";

 const script=document.createElement("div");
 script.className="dictation-script";

 const parts=parseDictation(dictation.text);
 if(!dictationAnswers[key])dictationAnswers[key]=[];
 if(!dictationStatus[key])dictationStatus[key]=[];

 parts.forEach(part=>{
   if(part.type==="text"){
     script.appendChild(document.createTextNode(part.value));
     return;
   }

   const wrap=document.createElement("span");
   wrap.className="dictation-blank-wrap";
   // Cụm P3–P4 có thể dài hơn keyword P1–P2, nên nới ô vừa đủ nhưng không chiếm cả dòng.
   wrap.style.minWidth=Math.max(105,Math.min(280,part.answer.length*9+24))+"px";

   const input=document.createElement("input");
   input.type="text";
   input.className="dictation-inline-input";
   input.autocomplete="off";
   input.spellcheck=false;
   input.value=dictationAnswers[key][part.index]||"";

   const status=dictationStatus[key][part.index];
   if(status==="correct"){
     input.classList.add("correct");
     input.disabled=true;
   }else if(status==="wrong"){
     input.classList.add("wrong");
   }
   if(dictationLocked.has(key))input.disabled=true;

   input.oninput=()=>{
     dictationAnswers[key][part.index]=input.value;
     saveDictation();
   };

   wrap.appendChild(input);

   if(status==="wrong"){
     const hint=document.createElement("span");
     hint.className="dictation-hint";
     hint.textContent=dictation.hints?.[part.answer]||makeHint(part.answer);
     wrap.appendChild(hint);
   }

   script.appendChild(wrap);
 });

 box.append(title,note,script);

 const controls=document.createElement("div");
 controls.className="dictation-bottom-actions";

 const check=document.createElement("button");
 check.className="dictation-check-btn";
 check.textContent=dictationDone.has(key)?"✓ Dictation hoàn thành":(dictationLocked.has(key)?"🔒 Dictation đã khóa":"Check Dictation");
 check.disabled=dictationDone.has(key)||dictationLocked.has(key);

 check.onclick=()=>{
   const blanks=parts.filter(x=>x.type==="blank");
   let allCorrect=true;

   blanks.forEach(part=>{
     const user=dictationAnswers[key][part.index]||"";
     const ok=normalizeDictation(user)===normalizeDictation(part.answer);
     dictationStatus[key][part.index]=ok?"correct":"wrong";
     if(!ok)allCorrect=false;
   });

   if(allCorrect && blanks.length){
     dictationDone.add(key);
     dictationRevealed.add(key);
   }else{
     dictationAttempts[key]=(dictationAttempts[key]||0)+1;
   }

   saveDictation();
   questions();
   source();
 };

 controls.append(check);

 if(!dictationDone.has(key) && !dictationLocked.has(key) && (dictationAttempts[key]||0)>=2){
   const lock=document.createElement("button");
   lock.className="dictation-lock-btn";
   lock.textContent="🔒 Khóa Dictation & xem Script";
   lock.onclick=()=>{
     const blanks=parts.filter(x=>x.type==="blank");

     // Chấm lại lần cuối theo đúng nội dung học viên đang để trong từng ô,
     // để khi khóa vẫn thấy rõ ô nào đúng và ô nào sai.
     blanks.forEach(part=>{
       const user=dictationAnswers[key][part.index]||"";
       const ok=normalizeDictation(user)===normalizeDictation(part.answer);
       dictationStatus[key][part.index]=ok?"correct":"wrong";
     });

     dictationLocked.add(key);
     dictationOpen.add(key);
     dictationRevealed.add(key);
     saveDictation();
     questions();
     source();
     palette();
   };
   controls.append(lock);
 }

 box.appendChild(controls);

 if(dictationDone.has(key)){
   const done=document.createElement("div");
   done.className="dictation-complete";
   done.textContent="✓ Hoàn thành Dictation";
   box.appendChild(done);
 }

 card.appendChild(box);
}

function questions(){
 const area=$("questionArea");area.innerHTML="";
 currentItem.questions.forEach(q=>{
   const qc=qChecked(q,currentItem,currentEx),card=document.createElement("div");card.className="question-card";card.id="q-"+q.n;if(q.n===focus)card.classList.add("focused");
   const top=document.createElement("div");top.className="q-title-row";
   const title=document.createElement("div");title.className="q-title";
   title.textContent=q.prompt?`${q.n}. ${q.prompt}`:`${q.n}. Select the best answer.`;
   const star=document.createElement("button");star.className=`mark-btn ${marked.has(q.n)?"marked":""}`;star.textContent=marked.has(q.n)?"★":"☆";star.onclick=()=>{marked.has(q.n)?marked.delete(q.n):marked.add(q.n);focus=q.n;save();questions()};
   top.append(title,star);card.appendChild(top);
   const choices=document.createElement("div");choices.className="choices";
   (q.choices||[]).forEach((c,i)=>{const b=document.createElement("button");b.className="choice";
     if(!qc&&answers[q.n]===i)b.classList.add("selected");
     if(qc){b.classList.add("locked");if(i===q.answer)b.classList.add("correct");if(i===answers[q.n]&&i!==q.answer)b.classList.add("wrong")}
     const hide=[1,2].includes(part)&&!qc;
     b.innerHTML=`<span class="radio"></span><span class="${hide?"hidden-choice":""}"><b>(${String.fromCharCode(65+i)})</b>${hide?"":" "+esc(c)}</span>`;
     b.onclick=()=>choose(q,i);choices.appendChild(b)});
   card.appendChild(choices);
   if(qc&&q.explanation){let e=document.createElement("div");e.className="explanation";e.style.whiteSpace="pre-line";e.innerHTML=`<b>Explanation:</b> ${esc(q.explanation)}`;card.appendChild(e)}
   if(qc&&q.dictation?.text)renderDictation(q,card);
   area.appendChild(card)
 });

 // Part 3–4: sau khi Check 3 câu trắc nghiệm, hiện một Dictation duy nhất cho toàn bộ conversation/talk.
 if([3,4].includes(part)&&checked.has(currentItem.id)&&currentItem?.dictation?.text){
   const card=document.createElement("div");
   card.className="question-card dictation-set-card";
   const top=document.createElement("div");top.className="q-title-row";
   const title=document.createElement("div");title.className="q-title";
   title.textContent=part===3?"Listening Dictation – Conversation":"Listening Dictation – Talk";
   top.appendChild(title);card.appendChild(top);
   renderDictation(currentItem,card,dictationKey(currentItem));
   area.appendChild(card);
 }

 if([3,4,6,7].includes(part)&&!checked.has(currentItem.id)){
   const w=document.createElement("div");w.className="check-wrap";const b=document.createElement("button");b.className="check-btn";b.disabled=!itemDone(currentItem);b.textContent=itemDone(currentItem)?"Check":`Chọn đủ ${currentItem.questions.length} câu để Check`;
   b.onclick=()=>{if(itemDone(currentItem)){checked.add(currentItem.id);save();questions();source();dots()}};w.appendChild(b);area.appendChild(w)
 }
}
function choose(q,i){
 if(qChecked(q,currentItem,currentEx))return;answers[q.n]=i;focus=q.n;
 // Parts 1,2,5 check immediately. Parts 3,4,6,7 wait for Check.
 save();questions();if([1,2].includes(part))source();dots()
}
function showScript(){
 const s=currentItem.script||currentEx.script;if(!s)return;$("scriptBox").classList.remove("hidden");$("scriptLines").innerHTML=(Array.isArray(s)?s:[s]).map(x=>`<div class="script-line">${esc(x)}</div>`).join("")
}
function dots(){
 $("dots").innerHTML="";if(part===5)return;
 items(currentEx).forEach((it,i)=>{let d=document.createElement("span");d.className="dot";if(i===itemIndex)d.classList.add("active");let done=[1,2].includes(part)?it.questions.every(answered):checked.has(it.id);if(done)d.classList.add("done");$("dots").appendChild(d)})
}
function progress(){const n=Object.keys(answers).length,t=all.length;$("progressText").textContent=`${n} / ${t} answered`;$("progressBar").style.width=`${t?n/t*100:0}%`}
function palette(){
 let c=0,w=0;all.forEach(x=>{if(correct(x.q,x.it,x.e))c++;else if(wrong(x.q,x.it,x.e))w++});
 $("correctCount").textContent=c;$("wrongCount").textContent=w;$("todoCount").textContent=all.length-c-w;
 const totalChecked=c+w, accuracy=totalChecked?(c/totalChecked)*100:0;
 const accuracyText=$("accuracyText"),accuracyBar=$("accuracyBar");
 if(accuracyText)accuracyText.textContent=`Tỷ lệ đúng: ${accuracy.toFixed(2).replace(".",",")}% (${c}/${totalChecked} câu đã kiểm tra)`;
 if(accuracyBar)accuracyBar.style.width=accuracy+"%";

 const dictUnits=collectDictationUnits();
 if(dictUnits.length){
   let ds=$("dictationStats");
   if(!ds){
     ds=document.createElement("div");
     ds.id="dictationStats";
     ds.className="dictation-palette-stats";
     $("paletteSections").parentNode.insertBefore(ds,$("paletteSections"));
   }
   let dc=0,dw=0;
   dictUnits.forEach(x=>{
     const state=dictationState(x.target,x.key);
     if(state==="correct")dc++;
     else if(state==="wrong")dw++;
   });
   const attempted=dc+dw;
   const da=attempted?dc/attempted*100:0;
   ds.innerHTML=`<b>DICTATION</b><br>✓ ${dc} đúng · ✗ ${dw} sai · ${dictUnits.length-attempted} chưa hoàn thành<br>Tỷ lệ đúng: ${da.toFixed(2).replace(".",",")}%`;
 }else{
   $("dictationStats")?.remove();
 }

 const box=$("paletteSections");box.innerHTML="";
 parts.forEach(p=>{let sec=document.createElement("section");sec.className="palette-section";sec.innerHTML=`<h3>Part ${p}</h3>`;
   exs(p).forEach((e,ei)=>{let lab=document.createElement("div");lab.className="palette-exercise";lab.textContent=e.label||`Exercise ${ei+1}`;sec.appendChild(lab);let grid=document.createElement("div");grid.className="palette-grid";
     items(e).forEach((it,ii)=>it.questions.forEach((q,qi)=>{
       let b=document.createElement("button");b.className="palette-tile";
       const num=document.createElement("span");num.textContent=q.n;b.appendChild(num);
       if(correct(q,it,e))b.classList.add("correct");else if(wrong(q,it,e))b.classList.add("wrong");else b.classList.add("todo");
       if(marked.has(q.n))b.classList.add("marked");
       // P1–P2: badge theo câu. P3–P4: một Dictation/set, badge đặt ở câu đầu của nhóm.
       const dictTarget=q?.dictation?.text?q:(qi===0&&it?.dictation?.text?it:null);
       if(dictTarget){
         const d=document.createElement("span"),state=dictationState(dictTarget,dictationKey(dictTarget));
         d.className="dictation-badge "+(state==="correct"?"correct":state==="wrong"?"wrong":"todo");
         d.textContent=state==="correct"?"D✓":state==="wrong"?"D✗":"D";
         b.appendChild(d);
       }
       b.onclick=()=>{part=p;exIndex=ei;itemIndex=ii;focus=q.n;closePalette();render();setTimeout(()=>document.getElementById("q-"+q.n)?.scrollIntoView({behavior:"smooth",block:"center"}),80)};
       grid.appendChild(b)
     }));sec.appendChild(grid)});box.appendChild(sec)})
}
function move(dir){
 const es=exs(part),list=items(currentEx);
 if(part===5){if(dir>0&&exIndex<es.length-1){exIndex++;itemIndex=0}else if(dir<0&&exIndex>0){exIndex--;itemIndex=0}else return}
 else if(dir>0){if(itemIndex<list.length-1)itemIndex++;else if(exIndex<es.length-1){exIndex++;itemIndex=0}else{let pi=parts.indexOf(part);if(pi<parts.length-1){part=parts[pi+1];exIndex=0;itemIndex=0}else return}}
 else{if(itemIndex>0)itemIndex--;else if(exIndex>0){exIndex--;itemIndex=items(es[exIndex]).length-1}else{let pi=parts.indexOf(part);if(pi>0){part=parts[pi-1];let pe=exs(part);exIndex=pe.length-1;itemIndex=items(pe[exIndex]).length-1}else return}}
 focus=null;render()
}
$("prevBtn").onclick=()=>move(-1);$("nextBtn").onclick=()=>move(1);
const openPalette=()=>{$("paletteOverlay").classList.remove("hidden");palette()},closePalette=()=>$("paletteOverlay").classList.add("hidden");
$("paletteBtn").onclick=openPalette;$("paletteClose").onclick=closePalette;$("paletteOverlay").onclick=e=>{if(e.target===$("paletteOverlay"))closePalette()};
$("resetBtn").onclick=()=>{
 if(!confirm("Bạn có chắc muốn làm lại toàn bộ Practice Unit?"))return;
 answers={};checked=new Set();marked=new Set();
 dictationAnswers={};dictationStatus={};dictationDone=new Set();dictationRevealed=new Set();dictationAttempts={};dictationLocked=new Set();dictationOpen=new Set();
 [K.a,K.c,K.m,K.da,K.ds,K.dd,K.dr,K.dt,K.dl].forEach(k=>sessionStorage.removeItem(k));
 part=parts[0];exIndex=0;itemIndex=0;focus=null;progress();render()
};

// Audio
function fmt(s){if(!isFinite(s))return"00:00";return`${String(Math.floor(s/60)).padStart(2,"0")}:${String(Math.floor(s%60)).padStart(2,"0")}`}
function bounds(){let st=+(currentItem?.start??0),en=currentItem?.end==null?(audio.duration||st):+currentItem.end;return{start:st,end:en}}
function drawWave(){if(!currentItem||part>4)return;const r=canvas.getBoundingClientRect(),w=r.width||500,h=82;ctx.clearRect(0,0,w,h);let peaks=currentItem.peaks||Array.from({length:85},(_,i)=>.18+.62*Math.abs(Math.sin(i*.71))*Math.abs(Math.cos(i*.17)));let b=bounds(),pr=Math.max(0,Math.min(1,(audio.currentTime-b.start)/Math.max(.01,b.end-b.start))),gap=3,bw=Math.max(2,(w-(peaks.length-1)*gap)/peaks.length),mid=h/2;peaks.forEach((v,i)=>{let x=i*(bw+gap),bh=Math.max(7,v*(h-12));ctx.fillStyle=i/peaks.length<=pr?"#d97706":"#d5c5b1";ctx.fillRect(x,mid-bh/2,bw,bh)})}
$("playBtn").onclick=()=>{let b=bounds();if(audio.paused){if(audio.currentTime<b.start||audio.currentTime>=b.end-.05)audio.currentTime=b.start;audio.play()}else audio.pause()};
audio.onplay=()=>$("playBtn").textContent="❚❚";audio.onpause=()=>$("playBtn").textContent="▶";
audio.onloadedmetadata=()=>{let b=bounds();$("duration").textContent=fmt(b.end-b.start);drawWave()};
audio.ontimeupdate=()=>{let b=bounds();if(audio.currentTime>=b.end){audio.pause();audio.currentTime=b.end}$("currentTime").textContent=fmt(Math.max(0,audio.currentTime-b.start));drawWave()};
$("back3").onclick=()=>{let b=bounds();audio.currentTime=Math.max(b.start,audio.currentTime-3)};$("back5").onclick=()=>{let b=bounds();audio.currentTime=Math.max(b.start,audio.currentTime-5)};
$("speedBtn").onclick=()=>{speedIndex=(speedIndex+1)%speeds.length;audio.playbackRate=speeds[speedIndex];$("speedBtn").textContent=speeds[speedIndex]+"x"};
canvas.onclick=e=>{let r=canvas.getBoundingClientRect(),b=bounds(),f=(e.clientX-r.left)/r.width;audio.currentTime=b.start+Math.max(0,Math.min(1,f))*(b.end-b.start)};

// Part 7 resizable split
let dragging=false;
$("splitter").addEventListener("mousedown",e=>{dragging=true;document.body.classList.add("resizing");e.preventDefault()});
addEventListener("mousemove",e=>{if(!dragging||![3,4,6,7].includes(part))return;
                                 
                                    let r=$("mainLayout").getBoundingClientRect(),pct=(e.clientX-r.left)/r.width*100;p7width=Math.max(30,Math.min(70,pct));$("mainLayout").style.setProperty("--left",p7width+"%")});
addEventListener("mouseup",()=>{if(dragging){dragging=false;document.body.classList.remove("resizing");localStorage.setItem(K.w,p7width)}});

 addEventListener("keydown",e=>{

  // Không chạy liên tục khi giữ phím
  if(e.repeat)return;

  // ESC: đóng Question List
  if(e.key==="Escape"){
    closePalette();
    return;
  }

  // CTRL: Phát / Dừng audio
  if(e.key==="Control" && part<=4){
    e.preventDefault();
    $("playBtn").click();
    return;
  }

  // MŨI TÊN TRÁI (←): Tua lại 3 giây
  if(e.key==="ArrowLeft" && part<=4){
    e.preventDefault();
    $("back3").click();
    return;
  }

  // MŨI TÊN PHẢI (→): Tua nhanh 3 giây, kể cả khi nhập Dictation
  if(e.key==="ArrowRight" && part<=4){
    e.preventDefault();
    const b=bounds();
    if(Number.isFinite(b.end))audio.currentTime=Math.min(b.end,Math.max(b.start,audio.currentTime+3));
    return;
  }

  // MŨI TÊN LÊN/XUỐNG: dùng cùng điều hướng với nút Trước/Tiếp
  if(e.key==="ArrowUp" || e.key==="ArrowDown"){
    e.preventDefault();
    move(e.key==="ArrowUp"?-1:1);
    return;
  }

  // Phím 1–4: chọn A–D
  if(["1","2","3","4"].includes(e.key)){
    const index=+e.key-1;

    // Ưu tiên câu đang focus
    let q=currentItem?.questions.find(
      x=>x.n===focus && !answered(x)
    );

    // Nếu không có thì lấy câu chưa trả lời tiếp theo
    if(!q){
      q=currentItem?.questions.find(x=>!answered(x));
    }

    if(q && index<(q.choices||[]).length){
      choose(q,index);
    }
  }

});

 
// Đồng bộ nhãn phím tắt trên giao diện nếu practice.html đang hiển thị keyboard-hints.
document.querySelectorAll(".keyboard-hints span").forEach(span=>{
  const kbd=span.querySelector("kbd");
  if(kbd && kbd.textContent.trim()==="Shift"){
    kbd.textContent="←";
    const textNodes=[...span.childNodes].filter(n=>n.nodeType===Node.TEXT_NODE);
    if(textNodes.length) textNodes[textNodes.length-1].textContent=" Tua lại 3s";
  }
});

// Bổ sung hướng dẫn phím tắt mà không cần sửa practice.html.
document.querySelectorAll(".keyboard-hints").forEach(box=>{
  box.style.flexWrap="wrap";
  [["→","Tua nhanh 3s"],["↑","Câu trước"],["↓","Câu tiếp theo"]].forEach(([key,label])=>{
    if([...box.querySelectorAll("kbd")].some(k=>k.textContent.trim()===key))return;
    const span=document.createElement("span"),kbd=document.createElement("kbd");
    kbd.textContent=key;
    span.append(kbd,document.createTextNode(" "+label));
    box.appendChild(span);
  });
});

progress();render();
})();
