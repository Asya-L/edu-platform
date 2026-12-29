// Manual experiments. Their Python counterparts run independently in python.js.
(() => {
  const bin = n => n.toString(2);
  const dec = s => parseInt(s, 2);
  const digits = (s,base=2) => [...s].map((x,i) => base ** (s.length-i-1));
  const buttons = (items,index,action='pick') =>
    '<div class="choices">'+items.map((label,i)=>`<button data-${action}="${i}" aria-pressed="${i===index}">${label}</button>`).join('')+'</div>';
  const sum = (s,base=2) => digits(s,base).flatMap((w,i) => +s[i] ? [w*s[i]] : []).join(' + ') || '0';
  const big = s => `<div class="value">${s}</div>`;
  const note = s => `<div class="note">${s}</div>`;
  const tag = s => `<mark>${s}</mark>`;
  const dots = (n,cls='') => `<span class="beads ${cls}">${'<i></i>'.repeat(n)}</span>`;
  function cells(s, labels=[], start=s.length, active=-1){
    return `<div class="cells ${s.length>7?'tiny':''}">` + [...s].map((ch,i)=>
      `<span><small>${labels[i]??''}</small><b class="${i>=start?'new':ch==='0'?'off':''} ${i===active?'active':''}">${ch}</b></span>`
    ).join('')+'</div>';
  }
  function next(k,max,label='Следующий шаг') {
    return `<div class="choices" data-steps="${max}"><button data-step="-1" aria-label="Шаг назад" ${k===0?'disabled':''}>←</button>
      <button data-step="${k>=max?-max:1}" class="primary">${k>=max?'↺ Сначала':label+' →'}</button>
      <small>${k+1} / ${max+1}</small></div>`;
  }
  function scenes(items,k) {
    const [formula,caption] = items[k];
    return (formula.includes('<div')?formula:big(formula))+note(caption)+next(k,items.length-1);
  }
  const stories = {
    exam1:[
      ['N → N · 4 + ?', 'Два новых места дважды удваивают N. Приписка 00 даёт ещё 0, а 11 даёт ещё 3.'],
      ['134 ÷ 4 ≈ 33', 'Проверим, хватит ли входа 32, и отдельно оценим все меньшие числа.'],
      ['4 · 32 + 3 = 131', 'При N ≤ 32 даже с самой большой прибавкой результат меньше 134.'],
      [cells('10000111',[],6)+big('4 · 33 + 3 = 135'), 'У 33 двоичная запись 100001. Число нечётное, дописываем 11. Первый подходящий вход равен 33.']
    ],
    exam2:[
      [big('30<sub>b</sub> = 18'), 'В разряде единиц стоит ноль. Сколько полных групп в разряде слева?'],
      [big('3 · b + 0 = 18'), 'Раздели все 18 фишек поровну между тремя коробками.'],
      [`<div class="groups">${dots(6).repeat(3)}</div>`+big('18 ÷ 3 = 6'), 'В каждой коробке шесть фишек. Цифра 3 допустима при основании 6.']
    ],
    exam3:[
      [cells('111'), 'Проверим на семёрке. В записи три единицы. Их число нечётно. Какой бит добавить?'],
      [cells('1111',[],3), 'Теперь единиц четыре. Если изначально их было чётное число, мы добавили бы 0. В обоих случаях число единиц стало чётным.'],
      [cells('11110',[],4), 'Вторым всегда идёт 0. Возможны концы 00 и 10, то есть прибавка 0 или 2.'],
      ['4 · 20 + 2 = 82', 'До 20 включительно результат не превысит 82. Проверим 21, в его записи 10101 три единицы.'],
      [cells('1010110',[],5)+big('4 · 21 + 2 = 86'), 'Впервые преодолели 85. Записываем вход 21.']
    ],
    exam4:[
      ['2³⁶ + 2³² − 2⁴', 'В числе 4¹⁶ шестнадцать пар двоек. Отдельно разберём разность 2³² − 2⁴.'],
      ['2⁴ · (2²⁸ − 1)', 'Вынесем общий множитель. Число 2²⁸ записывается единицей с 28 нулями.'],
      [big('111…111')+note('← 28 единиц →'), 'Вычитаем единицу из 2²⁸. Все 28 младших разрядов заполняются единицами.'],
      [big('111…111'+tag('0000')), 'Умножение на 2⁴ сдвигает запись на четыре места. Единицы заняли места с 31-го по 4-е.'],
      [big(tag('1')+'0000'+'111…111'+'0000'), 'Разряд 36 свободен. Степень 2³⁶ добавит одну единицу к прежним 28. Ответ 29.']
    ],
    exam5:[
      ['x = 0, 1, …, I','В обоих слагаемых x одинаков. Цифры от A до I соответствуют числам от 10 до 18.'],
      ['total % 18 = 0','Проходим по цифрам в порядке возрастания. Печатаем пару, только если остаток равен нулю.'],
      [big('6 → 469030538')+big('F → 469034148'),'Делимость выполнилась дважды. Сравни левые значения. Какая цифра больше?'],
      [tag('F = 15')+big('469034148'),'Берём последнюю подходящую строку. В ответ идёт её частное.']
    ],
    exit1:[['101₂ → 1010₂','Сравни вес каждой из двух единиц до и после сдвига.'],['5 · 2 = 10','Теперь сдвинь обе единицы ещё на одно место влево.'],['10100₂ = 20','Два удвоения подряд дают умножение на четыре.']],
    exit2:[['20₆ ↔ 60₆','Перечисли все допустимые цифры. Сколько весит место слева?'],['2 · 6 + 0 = 12','В системе с основанием 6 разрешены цифры от 0 до 5. Цифры 6 в ней нет.']],
    exit3:[[cells('1000100',[],4)+cells('100100',[],4),'Сравни количество новых битов в каждой записи.'],[big('8 · 8 + 4 = 68')+big('9 · 4 + 0 = 36'),'Три дополнительных места дали множитель 8. Два места дали только 4.']],
    exit4:[['1000₅ − 1','Какая последняя цифра перед переносом в пятеричной системе?'],[cells('444',[25,5,1]),'Проверка по весам даёт 4 · 25 + 4 · 5 + 4 = 124.']],
    exit5:[[cells('23456789'),'Какие числа на этой ленте на единицу больше числа, кратного трём?'],['4 → 7','Остаток снова будет равен единице через три шага. Правая граница 10 уже не попадёт в цикл.']]
  };

  window.makeModel = function(slide,setCode) {
    const name=slide.dataset.demo, el=slide.querySelector('.model');
    const template=slide.querySelector('textarea').value;
    let pick=['trios','append'].includes(name)?2:0,k=0,alt=0,shown=false;
    const setN=n=>setCode(template.replace(/^n = \d+/, 'n = '+n));
    function render() {
      if (stories[name]) return scenes(stories[name],k);
      switch (name) {
        case 'lights': case 'read': case 'make': {
          const start={lights:6,read:10,make:8}[name];
          const n=start ^ pick, s=bin(n).padStart(name==='lights'?3:4,'0');
          const weights=digits(s);
          if(name==='lights') setCode(`print(bin(${n}))`);
          if(name==='read') setCode(template.replace('1010',s));
          const switches = '<div class="switches">'+weights.map((w,i)=>
            `<button data-bit="${w}" aria-label="Разряд с весом ${w}" aria-pressed="${s[i]==='1'}"><small>${w}</small><i></i>${s[i]}</button>`).join('')+'</div>';
          let answer = big(sum(s).includes('+') ? sum(s)+' = '+n : 'Сумма — '+n);
          if(name==='read' && !shown) answer=`<button class="primary" data-show>Проверить сумму</button>`;
          if(name==='make') answer+=note(n===13?'Получилось! Прочитай биты слева направо.':n<13?'До цели ещё '+(13-n)+'.':'Лишних единиц — '+(n-13)+'.');
          if(name==='lights') answer+=note(n===5?'Готово! Вес 2 убрали, вес 1 добавили.':n===6?'Измени биты и проверь вывод Python.':n>5?'Сумма пока больше пяти.':'До пяти не хватает '+(5-n)+'.');
          return switches+answer;
        }
        case 'div2': case 'div3': {
          const base=name==='div2'?2:3;
          let n=base===2?13:34, rows='', s='';
          for(let i=0;i<=k;i++) {
            const r=n%base, q=Math.floor(n/base);
            s=r+s;
            rows+=`<div>${n} = ${base} · ${q} + ${tag(r)}</div>`;
            if(base===2)setN(n);
            n=q;
          }
          return `<div class="division">${rows}</div>`+cells(s.padStart(4,'·'),[],4,3-k)+next(k,3,'Разделить '+n);
        }
        case 'append': {
          const t=['','0','01','1'][pick], s='110'+t;
          setCode(t ? template.replace('"01"','"'+t+'"') : template.replace('s = s + "01"\n',''));
          return cells(s,digits(s),3)+big(sum(s)+' = '+dec(s))+buttons(['Без приписки','+ 0','+ 01','+ 1'],pick);
        }
        case 'limit14': case 'limit30': {
          const limit=name==='limit14'?14:30, end=limit===14?4:8;
          const n=end-1+pick, tail=n%2?'10':'01',s=bin(n)+tail,r=dec(s);
          setCode(template.replace(/^n = \d+/,'n = '+n).replace('r > ',alt?'r >= ':'r > '));
          return buttons([end-1,end].map(v=>'N = '+v),pick)+
            cells(s,[],s.length-2)+buttons(['R > '+limit,'R ≥ '+limit],alt,'alt')+
            note(`R = ${r}. ${r>limit||alt&&r===limit?'Подходит.':'Не подходит.'} До N = ${end-2} включительно R ≤ ${4*(end-2)+2}.`);
        }
        case 'base': {
          const b=[2,3,5][pick];setCode(template.replace('b = 2','b = '+b));
          return cells('100',[b*b,b,1])+big('1 · '+b+'² = '+b*b)+buttons(['Основание 2','3','5'],pick);
        }
        case 'trios': {
          const n=pick;
          setN(n);
          return `<div class="groups">${dots(3).repeat(Math.floor(n/3))}${dots(n%3,'loose')}</div>`+big(n+' → '+n.toString(3)+'₃')+
            buttons(['0','1','2','3','4','5','6'],pick);
        }
        case 'place3': {
          const s=['1021','1121','201'][pick];
          setCode(template.replace('1021',s));
          return cells(s,digits(s,3))+(!shown?'<button class="primary" data-show>Сложить веса</button>':big(sum(s,3)+' = '+parseInt(s,3)))+buttons(['1021₃','1121₃','201₃'],pick);
        }
        case 'legal': {
          const s=['203','204'][pick];
          setCode(template.replace('203',s));
          return cells(s,digits(s,4),3,pick?2:-1)+buttons(['203₄','204₄'],pick)+note(pick?'В четвёрке единиц уже целая группа. В одном разряде можно записать только 0, 1, 2 или 3.':'Цифры разрешены. Значение равно 2 · 16 + 3 = 35.');
        }
        case 'box': {
          const b=pick+3;setCode(template.replace('b = 3','b = '+b));
          return `<div class="groups">${dots(b)} + ${dots(2,'loose')}</div>`+big(`${b} + 2 = ${b+2}`)+buttons([3,4,5,6].map(x=>'b = '+x),pick)+note(b===5?'Ровно семь. Основание найдено.':b<5?'Пока меньше семи.':'Вышло больше семи.');
        }
        case 'odd': case 'parity': {
          const ns=name==='odd'?[6,7,8,11]:[7,8,9,10],n=ns[pick],s=bin(n);
          setN(n);
          return cells(s,digits(s),s.length-1)+big(n+' = 2 · '+Math.floor(n/2)+' + '+tag(n%2))+buttons(ns.map(x=>'n = '+x),pick);
        }
        case 'edit': {
          const t=['11','1110','110110'][pick];
          setCode(template.replace('s[:-2]',['s[:-2]','s[:-2] + "10"','s + "10"'][pick]));
          return big('1101₂ → '+dec(t))+cells(t,[],pick===2?4:2)+buttons(['Удалить 2 бита','Заменить на 10','Дописать 10'],pick);
        }
        case 'branch': case 'mod3': {
          const mod=name==='branch'?2:3, n=mod===2?6+pick:8+pick;
          const tails=mod===2?['11','0']:['00','10','100'];
          const r=n%mod, s=bin(n)+tails[r];
          setN(n);
          return buttons((mod===2?[6,7,8]:[8,9,10,11]).map(x=>'N = '+x),pick)+
            `<div class="routes">${tails.map((t,i)=>`<span class="${r===i?'taken':''}">${mod===2?['чётное','нечётное'][i]:'остаток '+i} → ${t}</span>`).join('')}</div>`+
            cells(s,[],bin(n).length)+note(`${n} · ${2**tails[r].length} + ${dec(tails[r])} = ${dec(s)}`);
        }
        case 'bars': {
          const list=[68,36,42,92,48,54];
          return `<div class="chart">${list.map((r,i)=>`<div class="${r>50?'above':''} ${(pick===1&&i===0)||(pick===2&&i===5)?'chosen':''}"><b>${r}</b><i style="height:${r*1.35}px"></i>N=${i+8}</div>`).join('')}</div>`+
            buttons(['R > 50','Минимум N','Минимум R'],pick)+note(['Какой из выделенных столбцов самый низкий?','Первый подходящий вход равен 8. Его результат равен 68.','Наименьший результат выше границы равен 54. Его дал вход 13.'][pick]);
        }
        case 'pow': {
          setCode(template.replace('k = 0','k = '+pick));
          return cells(bin(2**pick).padStart(6,'0'),[5,4,3,2,1,0],6,5-pick)+big(`2<sup>${pick}</sup> = ${2**pick}`)+buttons(['k = 0','1','2','3','4','5'],pick);
        }
        case 'powers': case 'zeros': {
          const first=name==='powers', terms=first?[4,2,0]:[8,5,2], size=terms[0]+1;
          const values=Array.from({length:size},(_,i)=>size-i-1);
          const s=values.map(v=>+terms.slice(0,k+1).includes(v)).join('');
          const labels=values.map(x=>`2<sup>${x}</sup>`);
          return cells(s,labels)+note(k<2?`Сейчас отмечено ${k+1} из 3 слагаемых.`:`Всего ${size} разрядов. Из них три единицы, осталось ${size-3} нулей.`)+next(k,2,'Добавить '+(2**(terms[k+1]??0)));
        }
        case 'carry':
          return `<div class="groups">${pick?dots(9):dots(3).repeat(3)}</div>`+
            big(pick?'27 + 9 + 1':'27 + 3 · 3 + 1')+
            buttons(['Три тройки','Сделать перенос'],pick)+note(pick?'Теперь есть одна девятка. Троек не осталось. Получилось 1101₃.':'Цифры 3 в троичной системе нет. Сколько девяток можно собрать?');
        case 'back': {
          const n=27-pick,s=n.toString(3);
          setCode(template.replace('3**3','3**3'+(pick?' - '+pick:'')));
          return cells(s,digits(s,3))+big(sum(s,3).includes('+') ? sum(s,3)+' = '+n : '3³ = 27')+buttons(['3³','3³ − 1','3³ − 2','3³ − 3'],pick);
        }
        case 'digit': {
          const n=77+5*pick;
          setCode(template.replace('x = 0','x = '+pick));
          return cells('3'+pick+'2',[25,5,1],3,1)+big(n+' = 4 · '+Math.floor(n/4)+' + '+tag(n%4))+buttons([0,1,2,3,4].map(x=>'x = '+x),pick)+note(n%4?'Остаток ещё не ноль.':'Делится без остатка. Цифра найдена.');
        }
        case 'pens': {
          const n=[17,20,19][pick];setCode(template.replaceAll('17',n));
          return `<div class="groups pencils">${dots(5).repeat(Math.floor(n/5))}${dots(n%5,'loose')}</div>`+
            big(n+' = 5 · '+Math.floor(n/5)+' + '+tag(n%5))+buttons(['17 штук','20 штук','19 штук'],pick);
        }
        case 'vars': case 'if': {
          const vars=name==='vars', inputs=vars?[14,13]:[6,7,9], n=inputs[pick], q=Math.floor(n/3), r=4*n+(n%2?2:1);
          setN(n);
          const lines=vars?[0,1,2,3]:[0,1,n%2?4:2,5];
          slide.querySelectorAll('.source .line').forEach((row,i)=>row.classList.toggle('running',i===lines[k]));
          const values=vars?[['n',n],['q',k>=1?q:'?'],['digit',k>=2?n%3:'?']]:[['n',n],['n % 2',k>=1?n%2:'?'],['r',k>=2?r:'?']];
          const captions=vars?['Запомнили число под именем n.','Считаем полные тройки.','Находим остаток от деления на 3.',`Вывод программы — ${q} ${n%3}.`]:['Сначала задаём число.',n%2?'Остаток равен 1. Переходим к else.':'Условие истинно. Идём по ветке if.',n%2?'Выполняем 4 · n + 2.':'Выполняем 4 · n + 1.',`На экране появится ${r}.`];
          return buttons(inputs.map(x=>'n = '+x),pick)+
            `<div class="registers">${values.map(([label,val])=>`<span>${label}<b>${val}</b></span>`).join('')}</div>`+
            note(captions[k])+next(k,3,'Ещё строка');
        }
        case 'loop': {
          const stop=8+pick;
          setCode(template.replace('1, 8','1, '+stop));
          return `<div class="tape">${Array.from({length:stop},(_,i)=>`<span class="${i+1===stop?'excluded':i%2?'even':''}">${i+1}</span>`).join('')}</div>`+
            note('Зачёркнутое число уже за границей цикла.')+buttons(['range(1, 8)','range(1, 9)'],pick);
        }
        case 'pairs': {
          setCode(template.replace('r > ',pick?'r >= ':'r > '));
          return `<div class="pairgrid"><b>n</b>${[1,2,3,4,5,6,7,8].map(n=>`<b>${n}</b>`).join('')}<b>r</b>${[6,9,14,17,22,25,30,33].map(r=>`<span class="${r>30||pick&&r===30?'match':''}">${r}</span>`).join('')}</div>`+buttons(['r > 30','r ≥ 30'],pick)+note(pick?'Теперь на границе добавилась пара (7, 30).':'Проверь, почему при n = 7 строка print пропускается.');
        }
        default: throw new Error('Unknown experiment '+name);
      }
    }
    function draw() { el.innerHTML=render(); }
    // Board participants share only the four controls of this experiment.
    // Restrict choices to those actually offered on this slide.
    if (document.body.dataset.embedded === 'board') {
      const read=()=>[pick,k,alt,Number(shown)];
      const start=read();
      slide.modelState={read, apply(value=start) {
        if (!Array.isArray(value) || value.length!==4 || !value.every(Number.isInteger)) return;
        const [p,step,a,revealed]=value;
        const mask=[...el.querySelectorAll('[data-bit]')].reduce((m,b)=>m|Number(b.dataset.bit),0);
        if (p!==start[0] && !(mask && p>=0 && p<=mask) && !el.querySelector('[data-pick="'+p+'"]')) return;
        if (step<0 || step>Number(el.querySelector('[data-steps]')?.dataset.steps || 0)) return;
        if (a!==0 && (a!==1 || !el.querySelector('[data-alt="1"]'))) return;
        if (revealed!==0 && revealed!==1) return;
        if (read().every((n,i)=>n===value[i])) return;
        pick=p; k=step; alt=a; shown=!!revealed;
        draw();
      }};
    }
    el.addEventListener('click',e=>{
      const target=e.target.closest('button');
      if(!target) return;
      const d=target.dataset, index=[...el.querySelectorAll('button')].indexOf(target);
      if('pick' in d){pick=+d.pick;k=0;shown=false;}
      if('bit' in d){pick^=+d.bit;shown=true;}
      if('step' in d) k+=+d.step;
      if('alt' in d) alt=+d.alt;
      if('show' in d) shown=true;
      draw();
      if(!e.detail) el.querySelectorAll('button')[index]?.focus({preventScroll:true});
    });
    draw();
  };
})();
