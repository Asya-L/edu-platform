// One image session per open board. A board reference contains a path only,
// never a signed URL, file data or a handle to the current user's local file.
(function(root,factory){
  if (typeof module==='object' && module.exports) module.exports=factory();
  else root.EDU_BOARD_IMAGES=factory();
})(globalThis,function(){
  'use strict';
  function storagePath(boardId,src) {
    if (!boardId || typeof src!=='string' || !src.startsWith('st:'+boardId+'/')) return null;
    const file=src.slice(boardId.length+4);
    return /^[a-z0-9_-]+\.(?:jpe?g|png|webp)$/i.test(file) ? boardId+'/'+file : null;
  }

  function fit(w,h,max) {
    const scale=Math.min(1,max/Math.max(w,h));
    return {w:Math.max(1,Math.round(w*scale)),h:Math.max(1,Math.round(h*scale))};
  }

  async function decodeFile(file) {
    const url=URL.createObjectURL(file);
    try {
      const img=new Image();
      img.src=url;
      await img.decode();
      return img;
    } finally { URL.revokeObjectURL(url); }
  }

  async function prepare(file) {
    const img=await decodeFile(file);
    const {w,h}=fit(img.naturalWidth,img.naturalHeight,1600);
    const canvas=document.createElement('canvas');
    canvas.width=w;
    canvas.height=h;
    const c=canvas.getContext('2d');
    c.fillStyle='#fff';
    c.fillRect(0,0,w,h);
    c.drawImage(img,0,0,w,h);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.86));
    if (!blob) throw Error('Cannot encode image');
    return {blob,w,h};
  }

  function create({boardId,storage,library,redraw,place,toast,prepareFile=prepare,timeout=20000}) {
    const cache=new Map(), queued=new Map(), uploads=new Set(), failed=new Set();
    let closed=false, timer=null;

    function start(entry,url) {
      if (closed || entry.done) return;
      if (!url) return entry.finish(false);
      entry.img.onload=()=>entry.finish(true);
      entry.img.onerror=()=>entry.finish(false);
      entry.img.src=url;
    }

    async function sign() {
      timer=null;
      const batch=new Map(queued);
      queued.clear();
      try {
        const {data}=await storage.createSignedUrls([...batch.keys()],6*3600);
        const urls=new Map((data || []).map(row=>[row.path,row.signedUrl]));
        // A missing row is also a failed image, not a pending request.
        for (const [path,entry] of batch) start(entry,urls.get(path));
      } catch {
        for (const entry of batch.values()) entry.finish(false);
      }
    }

    function get(src,localBlob) {
      if (cache.has(src)) return cache.get(src);
      if (closed) return {err:true};
      const entry={img:new Image(),ok:false,err:false};
      cache.set(src,entry);
      let objectURL;
      entry.ready=new Promise(resolve=>{
        const expiry=setTimeout(()=>entry.finish(false),timeout);
        entry.finish=ok=>{
          if (entry.done) return;
          entry.done=true;
          clearTimeout(expiry);
          entry.img.onload=entry.img.onerror=null;
          if (objectURL) URL.revokeObjectURL(objectURL);
          if (!ok) entry.img.removeAttribute('src');
          entry.ok=ok;
          entry.err=!ok;
          if (!ok && !closed) failed.add(src);
          resolve(ok);
          if (!closed) redraw();
        };
      });
      const path=storagePath(boardId,src);
      if (path && localBlob) {
        objectURL=URL.createObjectURL(localBlob);
        start(entry,objectURL);
      } else if (path) {
        entry.img.crossOrigin='anonymous';
        queued.set(path,entry);
        if (timer===null) timer=setTimeout(sign,30);
      } else if (/^fig:[a-z0-9._-]+\.(?:png|svg|jpe?g|webp)$/i.test(src)) {
        // Questions also use drawings outside the board's figure picker.
        start(entry,'assets/fig/'+src.slice(4));
      } else {
        start(entry,typeof src==='string' ? library.slideURL(src) : '');
      }
      return entry;
    }

    function retry() {
      if (closed) return;
      for (const src of failed) cache.delete(src);
      failed.clear();
      redraw();
    }
    function sources(elements) {
      return new Set(elements.filter(e=>e.t==='img').map(e=>e.src));
    }
    function failures(elements) {
      if (!failed.size) return 0;
      let count=0;
      for (const src of sources(elements)) if (failed.has(src)) count++;
      return count;
    }
    async function ready(elements) {
      const results=await Promise.all([...sources(elements)].map(src=>get(src).ready));
      return !closed && results.every(Boolean);
    }

    async function upload(file,at) {
      if (closed || !file || !file.type.startsWith('image/')) return;
      const request=crypto.randomUUID();
      uploads.add(request);
      redraw();
      try {
        let photo;
        try { photo=await prepareFile(file); }
        catch {
          if (uploads.has(request)) toast('Не удалось открыть картинку. Попробуйте JPG или PNG.');
          return;
        }
        if (!uploads.has(request)) return;
        const path=boardId+'/'+request+'.jpg';
        const result=await storage.upload(path,photo.blob,{contentType:'image/jpeg',upsert:false});
        if (result.error) throw result.error;
        if (!uploads.has(request)) {
          // A switch during upload invalidates the insertion. Only clean up
          // this newly created, unreferenced file, never an existing image.
          await storage.remove([path]);
          return;
        }
        const src='st:'+path;
        get(src,photo.blob);
        const size=fit(photo.w,photo.h,520);
        place(src,size.w,size.h,at);
        toast('Картинка на доске');
      } catch {
        if (uploads.has(request)) toast('Картинка не загрузилась. Проверьте соединение и попробуйте ещё раз.');
      } finally {
        if (uploads.delete(request)) redraw();
      }
    }
    function cancel() {
      uploads.clear();
      if (!closed) redraw();
    }
    function close() {
      closed=true;
      cancel();
      clearTimeout(timer);
      queued.clear();
      for (const entry of cache.values()) entry.finish(false);
      cache.clear();
      failed.clear();
    }
    function paths(elements) {
      return [...sources(elements)].map(src=>storagePath(boardId,src)).filter(Boolean);
    }
    return {get,ready,retry,upload,cancel,failures,paths,close,has:src=>!!cache.get(src)?.ok,
      get closed(){return closed;},get uploading(){return uploads.size;}};
  }
  return {create,fit,storagePath};
});
