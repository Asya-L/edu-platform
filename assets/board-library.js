// Derive the board menu from the same public titles as homework and the journal.
(function(root, create) {
  if (typeof module === 'object' && module.exports) module.exports = create;
  else root.EDU_BOARD_LIBRARY = create(root.EDU_CATALOG, root.EDU_BOARD_MEDIA);
})(globalThis, function createLibrary(catalog, media) {
  'use strict';
  const courses = {
    a:'Алгебра · Алимов', ma:'Алгебра · Мерзляк', g:'Геометрия · Атанасян',
    mg:'Геометрия · Мерзляк', el:'ЕГЭ', inf:'Информатика'
  };
  const tasks = [];
  const programs = Object.values(courses);
  function add(id, title, prefix, kind) {
    const group = courses[prefix];
    if (group) tasks.push({id,title,group,kind});
  }
  for (const [id,title] of Object.entries(catalog.quizzes)) {
    const match = /^(?:quiz-|kr-)([a-z]+)\d/.exec(id);
    if (!match) continue;
    const prefix = {geo:'g',infstart:'inf'}[match[1]] || match[1];
    add(id,title,prefix,id.startsWith('kr-') ? 'exam' : 'quiz');
  }
  for (const [id,title] of Object.entries(catalog.worksheets)) {
    // The journal reserves future worksheet names before the lesson exists.
    const match = /^ws(ma|mg|a|e)?(\d+)$/.exec(id);
    if (!match) continue;
    const prefix = match[1] === 'e' ? 'el' : match[1] || 'g';
    if (catalog.topics[prefix + match[2]]) add(id,title,prefix,'worksheet');
  }
  const taskById = new Map(tasks.map(t=>[t.id,t]));
  const byId = new Map(media.decks.map(d=>[d.id,d]));
  for (const p of Object.values(catalog.lessonPacks || {})) {
    byId.set(p.id,{id:p.id, g:p.group, t:p.title, n:p.count});
  }
  const decks = [...byId.values()];
  const groups = [...new Set(decks.map(d=>d.g))];

  function resolveDeck(id, group) {
    // Keep saved selections from earlier informatics editions usable.
    if (id === 'inf4' || id === 'inf4-lesson') id = 'inf4-basics';
    if (['inf5','inf5-90','inf5-lesson'].includes(id)) id = 'inf5-basics';
    if (/^infstart[1-5](?:-guided|-exam|-steps)?$/.test(id)) id = id.split('-')[0] + '-lab';
    const match = byId.get(id);
    if (match && (!group || match.g === group)) return match;
    return decks.find(d=>d.g === group) || decks[0];
  }

  // sl: references are stored in the user's board. Use the same resolver for
  // thumbnails, the canvas and exports, including decks absent from the menu.
  function slideRef(id, n) { return 'sl:' + id + '/' + String(n).padStart(2,'0'); }
  function slideURL(ref) {
    const match = /^sl:([a-zA-Z0-9_-]+)\/(\d+)$/.exec(ref);
    if (!match) return '';
    return 'assets/slides/' + ref.slice(3) + '.' + (byId.get(match[1])?.ext || 'jpg');
  }
  function interactive(id) {
    const match = /^infstart([1-5])-lab$/.exec(id);
    return match && byId.has(id) ? 'sinfstart' + match[1] + '.html' : null;
  }
  return {decks,groups,figures:media.figures,resolveDeck,slideRef,slideURL,interactive,
    tasks,programs,task:id=>taskById.get(id),topic:id=>catalog.topics[id] || id || ''};
});
