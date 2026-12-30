const {test} = require('node:test');
const assert = require('node:assert/strict');
const {create,fit,storagePath} = require('../assets/board-images.js');

test('only private paths from the current board can be requested or removed',()=>{
  const board=create({boardId:'a'});
  const refs=['st:a/first.jpg','st:a/first.jpg','st:a/other-2.png','st:b/photo.jpg','st:aa/photo.jpg',
    'st:a/../b/photo.jpg','st:a/%2e%2e%2fb.jpg','sl:a/1','fig:one.svg',null];
  assert.deepEqual(board.paths(refs.map(src=>({t:'img',src}))),['a/first.jpg','a/other-2.png']);
  assert.equal(storagePath('a','st:a/photo.jpg?token=hidden'),null);
  board.close();
});

test('JPEG and canvas sizes preserve proportions, including portrait and narrow images',()=>{
  assert.deepEqual(fit(3200,2400,1600),{w:1600,h:1200});
  assert.deepEqual(fit(800,1600,520),{w:260,h:520});
  assert.deepEqual(fit(1,8000,1600),{w:1,h:1600});
  assert.deepEqual(fit(240,320,520),{w:240,h:320});
});

const file={type:'image/png'};
function setup(prepareFile,storage) {
  const calls=[];
  const session=create({boardId:'first',prepareFile,storage,redraw(){},
    place:()=>calls.push('placed'),toast:msg=>calls.push(msg)});
  return {session,calls};
}

test('switch during decoding stops the upload before storage is contacted',async()=>{
  let finish;
  const {session,calls}=setup(()=>new Promise(resolve=>{finish=resolve;}),{upload:()=>calls.push('uploaded')});
  const pending=session.upload(file);
  assert.equal(session.uploading,1);
  session.close();
  finish({blob:{},w:100,h:200});
  await pending;
  assert.equal(session.uploading,0);
  assert.deepEqual(calls,[]);
});

test('a late successful upload only cleans up the new file from its original board',async()=>{
  let finish, started, path;
  const removed=[];
  const sent=new Promise(resolve=>{started=resolve;});
  const {session,calls}=setup(async()=>({blob:{},w:100,h:200}),{
    upload(key,blob,options) {
      path=key;
      assert.equal(options.upsert,false);
      started();
      return new Promise(resolve=>{finish=resolve;});
    },
    remove:async paths=>removed.push(...paths)
  });
  const pending=session.upload(file);
  await sent;
  session.close();
  finish({error:null});
  await pending;
  assert.match(path,/^first\/[a-f0-9-]+\.jpg$/);
  assert.deepEqual(removed,[path]);
  assert.deepEqual(calls,[]);
});

test('upload exceptions clear pending state and give a retry message', async()=>{
  const {session,calls}=setup(async()=>({blob:{}}),{upload:async()=>{throw Error('offline');}});
  await session.upload(file);
  assert.equal(session.uploading,0);
  assert.match(calls[0],/не загрузилась/);
});
