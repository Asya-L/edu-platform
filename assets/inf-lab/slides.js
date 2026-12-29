(() => {
  const {lesson,title,topic} = document.body.dataset;
  const embedded=document.body.dataset.embedded==='board';
  const slides = [...document.querySelectorAll('.slide')];
  const byId = id => document.getElementById(id);
  const two = n => String(n).padStart(2,'0');
  const sections=['Информатика', 'Разминка', ...[1,2,3,4,5].map(i=>'Пример 0'+i),
    'РЕШУ ЕГЭ','Разбор задачи','Практика 01','Практика 02','Практика 03','Вопрос на выход'];
  const header = i => `<header><div class="brand"><span class="ornament" aria-hidden="true"></span>${sections[i]}</div>
    <div class="subject">${two(lesson)} <span>/</span> ${title}</div><span class="topic">${topic}</span></header>`;

  // Common engraving details for the five interactive title pages.
  const label=(x,y,text,size=46,color='#234737')=>
    `<text x="${x}" y="${y}" font-family="Georgia,serif" font-size="${size}" text-anchor="middle" fill="${color}" font-style="italic">${text}</text>`;
  const rivet=(x,y,r=6)=>`<g transform="translate(${x} ${y})">
    <circle r="${r}" fill="url(#brass)" stroke="#654c32"/><path d="M-3 -3L3 3" stroke="#674b31"/></g>`;
  const ticks=(x,y,r,count)=>Array.from({length:count},(_,i)=>
    `<path transform="translate(${x} ${y}) rotate(${i*360/count})" d="M0 -${r}v${i%5?7:15}" stroke="#755830" stroke-width="${i%5?.8:2}"/>`).join('');

  function ternaryDial(solved) {
    return `<g stroke="#665033" stroke-width="1.6">
      <circle cx="280" cy="278" r="189" fill="#6c603d" opacity=".14" stroke="none"/>
      <circle cx="280" cy="269" r="184" fill="url(#brass)"/>
      <circle cx="280" cy="269" r="174" fill="#264936"/>
      <circle cx="280" cy="269" r="168" fill="#fcf5e1"/>
      ${ticks(280,269,164,100)}
      <circle cx="280" cy="269" r="138" fill="none" stroke-width=".6"/>
      <circle cx="280" cy="269" r="61" fill="none" stroke-width=".7"/>
      <g transform="rotate(${solved?135:45} 280 269)">
        <path d="M280 130L294 271L280 314L266 271Z" fill="#ad502a"/>
        <path d="M280 130V314L266 271Z" fill="#d78b48"/>
      </g>
      ${rivet(280,269,17)}
    </g>
    ${label(207,357,0,49)}${label(207,214,1,49)}${label(353,214,2,49)}
    ${label(355,357,solved?'10':'?',49,'#953d20')}
    ${label(280,488,'0   ·   1   ·   2   ·   '+(solved?'10':'?'),30)}`;
  }

  function balance(solved) {
    const pan=(x,y,n)=>`<g transform="translate(${x} ${y})">
      <g stroke="#654722" stroke-width="1.8" fill="none">
        <path d="M-88 169L0 0L88 169"/>
        <path d="M-88 169Q0 245 88 169Z" fill="url(#brass)"/>
        <rect x="-92" y="165" width="184" height="9" rx="4" fill="url(#brass)"/>
        ${rivet(0,0,10)}
        <circle cy="123" r="41" fill="#fcf3dc"/>
        <circle cy="123" r="36" stroke-width=".75"/>
      </g>${label(0,138,n,43)}</g>`;
    return `<g fill="url(#brass)" stroke="#654722" stroke-width="1.6">
      <path d="M274 112H286L299 423H261Z"/>
      <path d="M204 450Q266 443 264 407H296Q294 443 356 450V462H204Z"/>
      <rect x="177" y="456" width="206" height="15" rx="6" fill="#32513c"/>
      <rect x="256" y="401" width="48" height="10" rx="4"/>
      <path d="M280 69Q248 103 280 118Q312 103 280 69Z"/>
      <rect x="263" y="114" width="34" height="11" rx="3"/>
      <g transform="rotate(${solved?-13:0} 280 173)">
        <path d="M122 171Q196 170 280 150Q364 170 438 171V177Q350 176 280 190Q210 176 122 177Z"/>
        <circle cx="280" cy="173" r="24" fill="#335644"/>
        ${rivet(280,173,13)}
      </g>
    </g>${pan(solved?126:122,solved?209:174,solved?27:6)}
    ${pan(solved?434:438,solved?138:174,solved?14:7)}`;
  }

  function odometer(solved) {
    const digits=solved?' 111':'1000';
    return `<g stroke="#594d38" stroke-width="1.6" fill="url(#brass)">
      <path d="M457 295H492V175" stroke="#604927" fill="none" stroke-width="12"/>
      <path d="M457 295H492V175" stroke="#d3b479" fill="none" stroke-width="7"/>
      <rect x="420" y="162" width="85" height="26" rx="12" fill="url(#wood)"/>
      <path d="M107 369H453L471 425H89Z" fill="#294a40"/>
      <rect x="76" y="414" width="408" height="21" rx="6" fill="url(#wood)"/>
      <rect x="88" y="193" width="384" height="203" rx="22" fill="#274b40"/>
      <rect x="98" y="203" width="364" height="183" rx="17"/>
      <rect x="121" y="226" width="318" height="137" rx="7" fill="#413c28"/>
      ${[111,449].map(x=>rivet(x,217)+rivet(x,371)).join('')}
      ${[0,1,2,3].map(i=>`<rect x="${126+78*i}" y="230" width="74" height="129" rx="5" fill="url(#wheel)"/>`).join('')}
    </g>
    ${[...digits].map((n,i)=>label(163+78*i,318,n,74,i===0?'#9b4c2b':'#234737')).join('')}
    <path d="M337 151H223M245 136L222 151L245 166" stroke="#9b4c2b" stroke-width="3" fill="none"/>
    ${label(280,131,'−1',37,'#9b4c2b')}`;
  }

  function paperTape(solved) {
    const tape=(y,list)=>`<g transform="translate(0 ${y})">
      <rect x="0" y="-35" width="560" height="79" fill="#453e2820"/>
      <path d="M0 -39H560V39H0Z" fill="#fff7df" stroke="#97855e"/>
      ${Array.from({length:25},(_,i)=>`<circle cx="${16+i*22}" cy="-29" r="4" fill="#c6d1bc"/><circle cx="${16+i*22}" cy="29" r="4" fill="#c6d1bc"/>`).join('')}
      ${list.map((n,i)=>label(280+(i-(list.length-1)/2)*54,12,n,38,solved&&n===6?'#a34b23':'#234737')).join('')}
    </g>`;
    return `<g fill="url(#brass)" stroke="#594d38">
      <rect x="150" y="124" width="260" height="297" rx="29" fill="#254c3f"/>
      <rect x="161" y="135" width="238" height="275" rx="21"/>
      ${[179,381].map(x=>rivet(x,156)+rivet(x,387)).join('')}
      <rect x="193" y="81" width="174" height="89" rx="42" fill="#234638"/>
      <circle cx="280" cy="112" r="50"/><circle cx="280" cy="112" r="43" fill="#fff4dd"/>
      ${ticks(280,112,40,40)}
      <path d="M280 112L301 96" stroke="#914322" stroke-width="4"/>${rivet(280,112,7)}
    </g>
    ${tape(220,[1,2,3,4,5,6,7,8])}
    <rect x="169" y="270" width="222" height="70" rx="4" stroke="#574730" fill="url(#wood)"/>
    ${label(280,318,'range(1, 8)',35,'#fff6d8')}
    ${tape(394,solved?[2,4,6]:['?'])}
    ${solved?'<circle cx="334" cy="394" r="22" fill="none" stroke="#a34b23" stroke-width="1.7"/>':''}`;
  }

  const bulb=(x,y,n)=>`<g transform="translate(${x} ${y})" class="bulb lamp${n}">
    <path d="M0 -490V-109" stroke="#484736" stroke-width="2.6"/>
    <path d="M-2 -490V-111" stroke="#a9814a" stroke-width=".7"/>
    <g class="flare">
      <circle r="137" cy="12" fill="url(#aura)"/>
      ${Array.from({length:60},(_,i)=>`<path d="M0 -74v-${i%5===0?22:i%2?7:13}" stroke="#c58d42" stroke-width="${i%5===0?1.4:.75}" transform="translate(0 11) rotate(${i*6})" />`).slice(6,55).join('')}
    </g>
    <g stroke="#594d38" stroke-width="1.5">
      <rect x="-9" y="-120" width="18" height="27" fill="url(#brass)" rx="4"/>
      <path d="M-30 -79Q-30 -99 0 -105Q30 -99 30 -79Z" fill="url(#brass)"/>
      <rect x="-29" y="-80" width="58" height="39" rx="3" fill="url(#brass)"/>
      ${Array.from({length:8},(_,i)=>`<path d="M-29 ${-76+i*4}h58" stroke-width=".85"/>`).join('')}
      <rect x="-33" y="-84" width="66" height="7" rx="2.5" fill="url(#brass)"/>
      <rect x="-33" y="-48" width="66" height="7" rx="2" fill="url(#brass)"/>
      <path class="glass" d="M-25 -41 C-26 -21 -58 -16 -58 18 A58 58 0 0 0 58 18 C58 -16 26 -21 25 -41Z" stroke-width="1.4"/>
      <path d="M-20 -39 C-22 -13 -53 -13 -53 21 A53 53 0 0 0 48 43M27 -28 Q62 7 52 33M-8 -40L-13 25M8 -40L13 25M-11 -37H11L8 -14H-8Z" fill="none" stroke-width="1"/>
      <path d="M-13 25L-20 1L-14 -4L-6 7L0 -4L6 7L14 -4L20 1L13 25" class="filament" fill="none" stroke-linejoin="round" stroke-width="2"/>
      <path d="M-45 19Q-43 -3 -28 -11" stroke="#fff" opacity=".8" fill="none" stroke-linecap="round" stroke-width="6"/>
      ${Array.from({length:17},(_,j)=>`<path d="M0 49v${3+Math.sin(j*.19)*4}" transform="translate(0 18) rotate(${j*5-80})" stroke-width=".7" opacity=".55"/>`).join('')}
    </g>
    <text x="0" y="146" text-anchor="middle" font-family="Georgia,serif" font-size="50" font-style="italic" fill="#305646">${n<2?'1':'<tspan class="original">0</tspan><tspan class="changed">1</tspan>'}</text>
  </g>`;

  function display(el,solved=false) {
    const pictures=[
      [()=>bulb(117,307,0)+bulb(280,226,1)+bulb(443,307,2), 'Лампы, 110', 'Лампы, 111'],
      [ternaryDial,'Счётчик, 0, 1, 2','Следующая запись — 10'],
      [balance,'Входы 6 и 7','Результаты 27 и 14'],
      [odometer,'Двоичный счётчик, 1000','После вычитания единицы — 111'],
      [paperTape,'Числа от 1 до 8','Вывод программы — 2, 4, 6']
    ];
    const [draw,initial,answer]=pictures[Number(lesson)-1];
    const caption=solved?answer:initial;
    el.innerHTML=`<svg class="engraving" viewBox="0 0 560 550" role="img" aria-label="${caption}">
    <defs>
     <radialGradient id="aura"><stop stop-color="#ffcd5a" stop-opacity=".85"/><stop offset="1" stop-color="#ffda74" stop-opacity="0"/></radialGradient>
     <linearGradient id="brass"><stop stop-color="#715734"/><stop offset=".23" stop-color="#cfad74"/><stop offset=".37" stop-color="#fff3c9"/><stop offset=".5" stop-color="#c2985b"/><stop offset=".83" stop-color="#78542f"/><stop offset="1" stop-color="#c2a878"/></linearGradient>
     <radialGradient id="warm"><stop stop-color="white"/><stop offset=".58" stop-color="#fff1b7"/><stop offset="1" stop-color="#edc371"/></radialGradient>
     <radialGradient id="clear"><stop stop-color="#fffdf3"/><stop offset="1" stop-color="#c9d4c8"/></radialGradient>
     <linearGradient id="wood" x2="0" y2="1"><stop stop-color="#563526"/><stop offset=".27" stop-color="#a96c3d"/><stop offset=".6" stop-color="#603923"/><stop offset="1" stop-color="#48291b"/></linearGradient>
     <linearGradient id="wheel" x2="0" y2="1"><stop stop-color="#897251"/><stop offset=".3" stop-color="#fff5db"/><stop offset=".65" stop-color="#fff9e6"/><stop offset="1" stop-color="#957952"/></linearGradient>
     <clipPath id="vault"><path d="M29 504V275A251 251 0 0 1 531 275V504Z"/></clipPath>
    </defs>
    <g stroke="#a7946c" stroke-width="1" fill="none"><path d="M23 504V275A257 257 0 0 1 537 275V504H23ZM8 512H552"/></g>
    <g clip-path="url(#vault)">
     <path d="M29 504V275A251 251 0 0 1 531 275V504Z" fill="#dfe6dc"/>
     ${Array.from({length:100},(_,i)=>`<path d="M0 ${i*5.2}h560" stroke="#718267" stroke-opacity=".16" stroke-width=".7"/>`).join('')}
     ${draw(solved)}
    </g></svg>`;
  }
  slides.forEach((s,i)=>{
    s.insertAdjacentHTML('afterbegin',header(i));
    if (s.querySelector('.device')) display(s.querySelector('.device'));
    const answers=s.querySelector('.answers');
    if(answers) {
      const buttons=[...answers.children], feedback=answers.nextElementSibling;
      const initial=feedback.textContent;
      function answer(j) {
        const b=buttons[j];
        const ok=j===+answers.dataset.right;
        buttons.forEach(x=>{x.removeAttribute('class'); x.disabled=ok;});
        if(b) b.className=ok?'right':'retry';
        feedback.textContent=b ? (ok?'Верно! '+answers.dataset.why:answers.dataset.hint) : initial;
        if(s.classList.contains('cover') && s.classList.contains('solved')!==ok) {
          s.classList.toggle('solved',ok);
          display(s.querySelector('.device'),ok);
        }
      }
      buttons.forEach((b,j)=>b.onclick=()=>answer(j));
      if(embedded) s.answer=answer;
    }
    const panel=s.querySelector('.python');
    if(panel) {
      const setCode=window.pythonEditor(panel);
      if(s.dataset.demo) window.makeModel(s,setCode);
      else {
        const open=s.querySelector('.scratch');
        const tasks=[...s.querySelectorAll('.task')];
        tasks.forEach(task=>{
          const label=task.querySelector('b');
          const mark=document.createElement('button');
          mark.className='done';
          mark.setAttribute('aria-pressed','false');
          mark.setAttribute('aria-label','Отметить задание '+label.textContent+' как выполненное');
          mark.title='Отметить как выполненное';
          mark.onclick=()=>mark.setAttribute('aria-pressed',String(mark.getAttribute('aria-pressed')!=='true'));
          task.append(mark);
        });
        open.setAttribute('aria-expanded','false');
        open.onclick=()=>{
          const active=s.classList.toggle('editing');
          open.setAttribute('aria-expanded',String(active));
          open.textContent=active?'Скрыть Python':'Открыть Python';
          if(active) panel.querySelector('textarea').focus();
        };
      }
    }
  });

  const deck=document.querySelector('.deck'),ui=byId('ui');
  const contents=document.createElement('dialog');
  contents.setAttribute('aria-label','Слайды урока');
  contents.innerHTML='<div class="toc"><strong>Слайды урока</strong><button aria-label="Закрыть">×</button></div>';
  contents.querySelector('button').onclick=()=>contents.close();
  slides.forEach((s,i)=>{
    const b=document.createElement('button');
    b.textContent=two(i+1)+'   '+s.querySelector('h1,h2').textContent;
    b.onclick=()=>{ contents.close(); go(i); };
    contents.append(b);
  });
  document.body.append(contents);
  const counter=document.createElement('button');
  counter.id='cnt';
  counter.title='Перейти к слайду';
  counter.setAttribute('aria-haspopup','dialog');
  counter.onclick=()=>{contents.showModal();contents.children[current+1].focus();};
  byId('cnt').replaceWith(counter);
  let current=0;
  function fit(){
    const mobile=matchMedia('(max-width: 760px) and (orientation:portrait)').matches;
    const scale=mobile?1:Math.min(innerWidth/1280,innerHeight/720);
    deck.style.transform=mobile?'none':`scale(${scale})`;
    ui.style.setProperty('--bottom',Math.max(0,(innerHeight-720*scale)/2)+'px');
    ui.style.setProperty('--width',1280*scale+'px');
  }
  function go(index) {
    current=Math.max(0,Math.min(slides.length-1,index));
    slides.forEach((s,i)=>s.classList.toggle('on',i===current));
    counter.textContent=`${current+1} / ${slides.length}`;
    counter.setAttribute('aria-label', 'Слайд '+(current+1)+' из '+slides.length+'. Открыть список');
    byId('prev').disabled=!current;
    byId('next').disabled=current===slides.length-1;
    ui.style.setProperty('--progress',((current+1)/slides.length*100)+'%');
    byId('stage').scrollTop=0;
    slides[current].scrollTop=0;
    if(embedded) window.boardDeck?.navigate(current+1);
    else try{history.replaceState(null,'','#'+(current+1));}catch{}
  }
  function fromHash(){go((parseInt(location.hash.slice(1),10)||1)-1);}
  byId('prev').onclick=()=>go(current-1);
  byId('next').onclick=()=>go(current+1);
  const fs=byId('fs'), root=document.documentElement;
  if(!root.requestFullscreen && !root.webkitRequestFullscreen) fs.hidden=true;
  fs.onclick=async()=>{
    try {
      if(document.fullscreenElement||document.webkitFullscreenElement) await (document.exitFullscreen||document.webkitExitFullscreen).call(document);
      else await (root.requestFullscreen||root.webkitRequestFullscreen).call(root);
    } catch { fs.hidden=true; }
  };
  window.addEventListener('keydown',e=>{
    if(contents.open||e.ctrlKey||e.altKey||e.metaKey||e.target.closest('textarea,input,select,[contenteditable]'))return;
    if(e.target.closest('button,a')&&[' ','Enter'].includes(e.key))return;
    if(['ArrowRight','PageDown',' ','Enter'].includes(e.key)) go(current+1);
    else if(['ArrowLeft','PageUp','Backspace'].includes(e.key)) go(current-1);
    else if(e.key==='Home') go(0);
    else if(e.key==='End') go(slides.length-1);
    else if(e.key==='f'||e.key==='а') fs.click();
    else return;
    e.preventDefault();
  });
  let touch=null;
  deck.addEventListener('touchstart',e=>{
    touch=e.target.closest('button,a,.python,.model')?null:e.touches[0];
  },{passive:true});
  deck.addEventListener('touchend',e=>{
    if(!touch)return;
    const dx=e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY;
    if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy)) go(current+(dx<0?1:-1));
    touch=null;
  },{passive:true});
  addEventListener('resize',fit);
  fit();
  if(embedded) {
    go(0);
    // The host can restore a board snapshot without replaying clicks or running code.
    let applying=false;
    window.boardDeck={
      navigate(n){ if(!applying) this.onPage?.(n); },
      apply(n,state={}) {
        applying=true;
        try {
          if(current!==n-1) { if(contents.open) contents.close(); go(n-1); }
          const slide=slides[current];
          slide.modelState?.apply(state.model);
          const answer=state.answer;
          slide.answer?.(Number.isInteger(answer) && answer>=0 && answer<slide.querySelectorAll('.answers button').length ? answer : -1);
          slide.querySelectorAll('.done').forEach((b,i)=>b.setAttribute('aria-pressed',String(state.done?.[i]===true)));
        } finally { applying=false; }
      }
    };
    slides.forEach((slide,i)=>{
      for(const group of slide.querySelectorAll('.answers,.model,.done')) {
        group.addEventListener('click',e=>{
          if(applying || current!==i || !e.target.closest('button')) return;
          const state={};
          if(slide.modelState) state.model=slide.modelState.read();
          if(slide.answer) state.answer=[...slide.querySelectorAll('.answers button')].findIndex(b=>b.classList.contains('right')||b.classList.contains('retry'));
          const marks=[...slide.querySelectorAll('.done')];
          if(marks.length) state.done=marks.map(b=>b.getAttribute('aria-pressed')==='true');
          window.boardDeck.onState?.(i+1,state);
        });
      }
    });
  } else {
    addEventListener('hashchange',fromHash);
    fromHash();
  }
})();
