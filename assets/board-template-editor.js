'use strict';
// The editor owns the local draft. Only an explicit insert/save changes the
// shared board, and saving uses the latest position and size of the plane.
window.createBoardTemplateEditor = function({templates,stage,find,insert,update,closePops}) {
  const byId = id=>document.getElementById(id);
  const panel = byId('bdTpl'), editor = byId('bdGraph'), input = byId('bdGraphF');
  let original = null;

  function preview(canvas,element) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    canvas.width = w*2;
    canvas.height = h*2;
    if (element.err || !w || !h) return;
    const c = canvas.getContext('2d');
    const scale = Math.min((w-26)/element.ww,(h-26)/element.hh);
    c.scale(2,2);
    c.translate((w-element.ww*scale)/2,(h-element.hh*scale)/2);
    c.scale(scale,scale);
    templates.draw(c,{...element,x:0,y:0});
  }

  function showResult(box,canvas,button,message,element) {
    message.hidden = !element.err;
    message.textContent = element.err || '';
    button.disabled = !!element.err;
    box.classList.toggle('has-error',!!element.err);
    preview(canvas,element);
  }

  function readCard(kind) {
    if (kind==='coord') return templates.create(kind,{
      x0:byId('tcX0').valueAsNumber, x1:byId('tcX1').valueAsNumber,
      y0:byId('tcY0').valueAsNumber, y1:byId('tcY1').valueAsNumber,
      n:byId('tcN').checked, functions:byId('tcF').value
    });
    if (kind==='numline') return templates.create(kind,{a:byId('tnA').valueAsNumber,b:byId('tnB').valueAsNumber});
    return templates.create(kind,{m:byId('tuM').value});
  }
  function refreshCard(card) {
    const button = card.querySelector('[data-tpl]');
    const element = readCard(button.dataset.tpl);
    showResult(card,card.querySelector('canvas'),button,card.querySelector('[role=status]'),element);
    return element;
  }
  function refreshEditor() {
    if (!original) return;
    const current = find(original.id);
    let next;
    if (!current || current.kind!=='coord') {
      next = {err:'Эту плоскость удалили с доски.'};
    } else if (JSON.stringify(current.o.f)!==JSON.stringify(original.o.f)) {
      next = {err:'Другой участник изменил графики. Скопируйте свой вариант и откройте плоскость заново.'};
    } else {
      next = templates.withGraphs(current,input.value);
    }
    showResult(editor,byId('bdGraphPv'),byId('bdGraphOk'),byId('bdGraphErr'),next);
    input.setAttribute('aria-invalid',String(!!next.err));
    return next;
  }

  function open(element,point) {
    original = element;
    input.value = (element.o.f || []).map(g=>g.s).join('\n');
    editor.hidden = false;
    editor.scrollTop = 0;
    // Keep the original curve visible next to the draft if there is room.
    const side = Math.max(point.x,stage.clientWidth-point.right);
    const beside = side>=364;
    editor.style.width = beside ? Math.min(side-24,420)+'px' : '';
    const left = !beside ? point.x : side===point.x ? point.x-editor.offsetWidth-16 : point.right+16;
    refreshEditor();
    editor.style.left = Math.max(8,Math.min(stage.clientWidth-editor.offsetWidth-8,left))+'px';
    editor.style.top = Math.max(8,Math.min(stage.clientHeight-editor.offsetHeight-8,point.y))+'px';
    input.focus({preventScroll:true});
  }
  function close() {
    original = null;
    input.value = '';
    editor.hidden = true;
  }
  function reset() {
    close();
    panel.hidden = true;
    panel.querySelectorAll('form').forEach(form=>form.reset());
  }
  function save() {
    const next = refreshEditor();
    if (!next || next.err) return;
    const current = find(next.id);
    close();
    if (JSON.stringify(next.o.f)!==JSON.stringify(current.o.f)) update(current,next);
  }

  byId('bdTplBtn').onclick = event=>{
    event.stopPropagation();
    const show = panel.hidden;
    closePops();
    if (show) {
      close();
      panel.hidden = false;
      panel.querySelectorAll('form').forEach(refreshCard);
    }
  };
  panel.querySelector('[data-x]').onclick = closePops;
  panel.addEventListener('keydown',event=>{
    if (event.key==='Escape') { closePops(); byId('bdTplBtn').focus(); }
    event.stopPropagation();
  });
  for (const card of panel.querySelectorAll('form')) {
    card.oninput = ()=>refreshCard(card);
    card.onsubmit = event=>{
      event.preventDefault();
      const element = refreshCard(card);
      if (!element.err) insert(element);
    };
  }
  byId('bdGraphOk').onclick = save;
  byId('bdGraphX').onclick = close;
  input.oninput = refreshEditor;
  editor.addEventListener('wheel',event=>event.stopPropagation());
  editor.addEventListener('keydown',event=>{
    if (event.key==='Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); save(); }
    if (event.key==='Escape') close();
    event.stopPropagation();
  });
  return {open,close,reset};
};
