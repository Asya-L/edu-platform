/* Durable per-board operation queue. Browser and Node share the same controller. */
(function(root, factory){
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.EDU_BOARD_SYNC = factory();
})(typeof globalThis === 'object' ? globalThis : this, function(){
  'use strict';
  function clone(v){ return JSON.parse(JSON.stringify(v)); }
  function uuid(){
    if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c){ var n = Math.floor(Math.random()*16); return (c === 'x' ? n : (n&3)|8).toString(16); });
  }
  function applyOps(data, ops){
    var out = clone(data || {els:[],bg:'grid'}); out.els = out.els || [];
    ops.forEach(function(op){
      if (op.k === 'add') op.els.forEach(function(e){ if (!out.els.some(function(x){ return x.id === e.id; })) out.els.push(clone(e)); });
      else if (op.k === 'upd') op.els.forEach(function(e){ out.els = out.els.map(function(x){ return x.id === e.id ? clone(e) : x; }); });
      else if (op.k === 'del') out.els = out.els.filter(function(e){ return op.ids.indexOf(e.id) < 0; });
      else if (op.k === 'bg') out.bg = op.bg;
      else throw new Error('Unsupported board operation');
    });
    return out;
  }
  function create(options){
    var o = options, key = 'edu.board.pending:' + o.userId + ':' + o.boardId + ':' + (o.clientId || 'main');
    var base = clone(o.initialData || {els:[],bg:'grid'}), revision = Number(o.initialRevision || 0);
    var updatedAt = o.initialUpdatedAt, refreshing = null, delay = o.delay == null ? 160 : o.delay;
    var pending = [], batch = null, running = null, timer = null, closed = false, hints = new Map(), storageError = false;
    var confirmed = new Set(), receivedAt = new Map(), reader = null;
    function confirm(ids){
      var changed = false;
      (ids || []).forEach(function(id){
        confirmed.add(id); receivedAt.delete(id);
        if (hints.delete(id)) changed = true;
      });
      while (confirmed.size > 1000) confirmed.delete(confirmed.values().next().value);
      return changed;
    }
    try {
      var saved = o.storage && JSON.parse(o.storage.getItem(key) || 'null');
      if (saved && saved.version === 1 && Array.isArray(saved.pending)) {
        pending = saved.pending; batch = saved.batch || null;
      }
    } catch(e){ storageError = true; }
    function dirty(){ return pending.length > 0; }
    function view(){ return applyOps(base, Array.from(hints.values()).concat(pending.map(function(p){ return p.op; }))); }
    function state(s){ if (!closed && o.onStatus) o.onStatus(s || (dirty() ? 'pending' : hints.size ? 'remote-pending' : 'saved')); }
    function render(){ if (!closed && o.onState) o.onState(view()); }
    function persist(){
      try {
        if (o.storage) {
          if (pending.length) o.storage.setItem(key, JSON.stringify({version:1,pending:pending,batch:batch}));
          else o.storage.removeItem(key);
        }
        storageError = false;
      } catch(e){ storageError = true; state('storage-error'); }
    }
    function schedule(ms){
      // Start the window at the first stroke so continuous writing cannot postpone saves.
      if (!closed && !running && timer === null && dirty()) timer = setTimeout(flush, ms);
    }
    function hydrate(b){
      var rev = Number(b.revision == null ? b.data && b.data._revision || 0 : b.revision);
      var changed = confirm(b.confirmed);
      if (rev < revision || (rev === revision && (!b.updated_at || b.updated_at === updatedAt))) return changed;
      if (b.patch && b.patch.from <= revision) {
        // Remove all touched IDs, then insert their final values at server positions.
        // This is safe even if a concurrent response covered some of these revisions.
        var touched = new Set(b.patch.ids);
        var els = (base.els || []).filter(function(e){ return !touched.has(e.id); });
        b.patch.items.forEach(function(pair){ els.splice(pair[0],0,pair[1]); });
        base = {els:els,bg:b.patch.bg};
      } else if (b.data) {
        base = clone(b.data); delete base._revision;
      } else throw new Error('Incomplete board changes');
      revision = rev; updatedAt = b.updated_at;
      return true;
    }
    function request(name,args,ids){
      var timeout, read = name === 'edu_board_get', controller = new AbortController();
      if (read) reader = controller;
      return Promise.race([
        Promise.resolve().then(function(){ return o.rpc(name,args,updatedAt,revision,ids,controller.signal); }),
        new Promise(function(resolve,reject){
          timeout = setTimeout(function(){ controller.abort(); reject(new Error('Board request timeout')); },
            read ? o.readTimeout || 4000 : o.timeout || 12000);
        })
      ]).finally(function(){ clearTimeout(timeout); if (reader === controller) reader = null; });
    }
    function refresh(){
      if (closed) return Promise.resolve(false);
      if (refreshing) return refreshing;
      refreshing = request('edu_board_get',{p_board:o.boardId})
        .then(function(r){
          if (closed || r.error || !Array.isArray(r.data)) return false;
          var b = r.data[0], changed = b && hydrate(b);
          // Old tabs may never send a save acknowledgement. A preview is not permanent.
          receivedAt.forEach(function(at,id){
            if (Date.now()-at > 20000) { receivedAt.delete(id); hints.delete(id); changed = true; }
          });
          if (changed) { render(); if (!dirty()) state(); }
          return !!(b || updatedAt);
        }).catch(function(){ return false; }).finally(function(){ refreshing = null; });
      return refreshing;
    }
    function flush(){
      clearTimeout(timer); timer = null;
      if (running) return running;
      if (!dirty()) return Promise.resolve(true);
      if (!batch) batch = {id:uuid(),items:clone(pending.slice(0,200))};
      persist(); state('saving');
      var sent = clone(batch);
      var rejected = false;
      running = (async function(){
        try {
          var ids = sent.items.map(function(p){ return p.id; });
          var r = await request('edu_board_apply',{p_board:o.boardId,p_batch:sent.id,p_ops:sent.items.map(function(p){ return p.op; })},ids);
          if (r.error) {
            rejected = ['22023','42501','P0002','PGRST202'].indexOf(r.error.code) >= 0;
            throw new Error(r.error.message || 'Board save rejected');
          }
          if (!r.data || (!r.data.data && !r.data.patch && !(r.data.revision > 0 && r.data.revision <= revision))) throw new Error('Board save rejected');
          hydrate(r.data);
          pending = pending.filter(function(p){ return ids.indexOf(p.id) < 0; }); batch = null;
          persist(); render(); state();
          if (!closed && o.onSaved) o.onSaved(ids, revision);
          return true;
        } catch(e){
          persist(); state(storageError ? 'storage-error' : rejected ? 'rejected' : 'offline'); return false;
        } finally {
          running = null;
          if (dirty() && !rejected) schedule(batch ? (o.retry || 5000) : 0);
        }
      })();
      return running;
    }
    function enqueue(op){
      if (closed) throw new Error('Board session is closed');
      // Validate before writing a potentially unreplayable draft.
      applyOps({els:[]}, [op]);
      var item = {id:uuid(),op:clone(op)}; pending.push(item); persist(); render();
      state(storageError ? 'storage-error' : 'pending'); schedule(delay);
      return item.id;
    }
    function receive(op, id){ if (closed || !id || confirmed.has(id)) return; receivedAt.set(id,Date.now()); hints.set(id,clone(op)); render(); state(); }
    async function ack(ids, rev){
      if (rev && rev <= revision) { if (confirm(ids)) { render(); state(); } return true; }
      // An in-flight poll may have started before the peer's save.
      if (refreshing) await refreshing;
      var ok = await refresh();
      if (ok && (!rev || revision >= rev) && confirm(ids)) render();
      state(); return ok;
    }
    function close(){ closed = true; clearTimeout(timer); if (reader) reader.abort(); }
    render(); state(storageError ? 'storage-error' : null);
    if (dirty()) schedule(delay);
    return {enqueue:enqueue,flush:flush,refresh:refresh,receive:receive,ack:ack,close:close,dirty:dirty,view:view,render:render};
  }
  return {create:create,applyOps:applyOps};
});
