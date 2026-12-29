const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const catalog = require('../assets/catalogs.js');
const media = require('../assets/board-media.js');
const createLibrary = require('../assets/board-library.js');
const library = createLibrary(catalog,media);
const root = path.join(__dirname,'..');

test('board tasks include every quiz, exam, and published maths sheet with journal titles', () => {
  const sheets = fs.readdirSync(root).filter(f => /^ws(?:a|ma|mg|e)?\d+\.html$/.test(f)).map(f => f.slice(0,-5));
  const ids = [...Object.keys(catalog.quizzes),...sheets];
  assert.deepEqual(library.tasks.map(t=>t.id).sort(),ids.sort());
  for (const id of ids) {
    const task = library.task(id);
    assert.equal(task.title,catalog.quizzes[id] || catalog.worksheets[id]);
    assert.equal(task.kind,id.startsWith('ws')?'worksheet':id.startsWith('kr-')?'exam':'quiz',id);
    assert(library.programs.includes(task.group));
  }
  assert(!createLibrary({...catalog, worksheets:{ws9999:'Reserved'}},media).task('ws9999'));
});

test('static slides, live presentations and figures resolve to published files', () => {
  const exists = file => assert(fs.existsSync(path.join(root,file)),file);
  for (const deck of library.decks) {
    assert.equal(library.resolveDeck(deck.id,deck.g),deck);
    for(let n=1;n<=deck.n;n++) exists(library.slideURL(library.slideRef(deck.id,n)));
    if(library.interactive(deck.id)) exists(library.interactive(deck.id));
  }
  for(const pack of Object.values(catalog.lessonPacks)) {
    const deck = library.resolveDeck(pack.id);
    assert.equal(deck.id,pack.id);
    assert.equal(deck.n,pack.count);
  }
  for(const group of library.figures) for(const item of group.items) exists('assets/fig/'+item.f);
  assert.equal(library.slideURL('sl:ma26/01'),'assets/slides/ma26/01.png');
  assert.equal(library.slideURL('sl:../abc/02'),'');
  assert.equal(library.interactive('https://example.org'),null);
  for(let n=1;n<=5;n++) {
    const id = 'infstart'+n;
    assert.equal(library.interactive(library.resolveDeck(id+'-steps').id),'s'+id+'.html');
  }
});
