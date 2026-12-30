'use strict';
// Export the elements and grid captured at click time. The board session can
// change both while images are loading and while the PNG is being encoded.
window.createBoardExport = function({snapshot,bounds,background,paint,toast}) {
  const button=document.getElementById('bdExport');
  const label=button.title;
  let active=null;

  function setBusy(session) {
    active=session;
    button.disabled=!!session;
    button.title=session ? 'Готовлю PNG…' : label;
    button.setAttribute('aria-busy',String(!!session));
  }

  function render({elements,grid,viewport}) {
    const rect=elements.reduce((b,e)=>{
      const q=bounds(e);
      return [Math.min(b[0],q[0]),Math.min(b[1],q[1]),Math.max(b[2],q[2]),Math.max(b[3],q[3])];
    },elements.length ? [Infinity,Infinity,-Infinity,-Infinity] : viewport);
    const pad=30, x=rect[0]-pad, y=rect[1]-pad;
    const w=rect[2]-rect[0]+2*pad, h=rect[3]-rect[1]+2*pad;
    const scale=Math.min(2,4000/Math.max(w,h));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(w*scale));
    canvas.height=Math.max(1,Math.round(h*scale));
    const c=canvas.getContext('2d');
    c.fillStyle='#fff';
    c.fillRect(0,0,canvas.width,canvas.height);
    c.setTransform(scale,0,0,scale,-x*scale,-y*scale);
    background(c,x,y,w,h,scale,grid);
    for (const element of elements) paint(c,element);
    return new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  }

  function save(blob) {
    const a=document.createElement('a'), today=new Date();
    const date=[today.getDate(),today.getMonth()+1,today.getFullYear()].map(v=>String(v).padStart(2,'0')).join('-');
    a.download='doska-'+date+'.png';
    a.href=URL.createObjectURL(blob);
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }

  async function download() {
    if (active) return;
    const data=snapshot(), images=data.images;
    if (!images || images.closed) return;
    if (images.uploading) return toast('Дождитесь загрузки фото и снова нажмите «Скачать».');
    setBusy(images);
    try {
      if (data.elements.some(e=>e.t==='img' && !images.has(e.src))) toast('Загружаю изображения для PNG…');
      const complete=await images.ready(data.elements);
      if (images.closed) return;
      if (!complete && !window.confirm('Часть изображений недоступна. Скачать PNG с пустыми рамками на их месте? Нажмите «Отмена», чтобы повторить загрузку на доске.')) {
        images.retry();
        return;
      }
      const blob=await render(data);
      if (images.closed) return;
      if (!blob) throw Error('PNG encoding failed');
      save(blob);
      toast('PNG готов');
    } catch {
      if (!images.closed) toast('Не удалось создать PNG. Попробуйте скачать доску ещё раз.');
    } finally {
      if (active===images) setBusy(null);
    }
  }
  button.addEventListener('click',download);
  return {download,reset:()=>setBusy(null)};
};
