
(function(){
'use strict';
var CFG = window.APP_CONFIG || {};
var READY = !!(CFG.supabaseUrl && CFG.supabaseKey && window.supabase);
var TEACHER_PAGES = [
  "index",
  "math",
  "geometry",
  "algebra",
  "ege-math",
  "ege-inf",
  "library",
  "g1",
  "g2",
  "g3",
  "g4",
  "g5",
  "ws1",
  "ws2",
  "ws3",
  "ws4",
  "ws5",
  "test-geo1",
  "test-geo2",
  "test-alg1",
  "test-alg2",
  "algebra-m",
  "geometry-m",
  "test-malg1",
  "test-mgeo1",
  "kr-a1",
  "kr-a2",
  "kr-a3",
  "kr-ma1",
  "kr-ma2",
  "kr-ma3",
  "kr-g1",
  "kr-g2",
  "kr-g3",
  "kr-mg1",
  "kr-mg2",
  "kr-mg3",
  "kr-mg4",
  "a1",
  "a2",
  "a3",
  "a4",
  "a5",
  "a6",
  "a7",
  "a8",
  "a9",
  "a10",
  "a11",
  "a12",
  "a13",
  "a14",
  "a15",
  "a16",
  "a17",
  "wsa1",
  "wsa2",
  "wsa3",
  "wsa4",
  "wsa5",
  "wsa6",
  "wsa7",
  "wsa8",
  "wsa9",
  "wsa10",
  "wsa11",
  "wsa12",
  "wsa13",
  "wsa14",
  "wsa15",
  "wsa16",
  "wsa17",
  "el1",
  "el2",
  "el3",
  "el4",
  "el5",
  "el6",
  "el7",
  "el8",
  "el9",
  "el10",
  "el11",
  "el12",
  "el13",
  "el14",
  "el15",
  "el16",
  "el17",
  "el18",
  "el19",
  "el20",
  "wse1",
  "wse2",
  "wse3",
  "wse4",
  "wse5",
  "wse6",
  "wse7",
  "wse8",
  "wse9",
  "wse10",
  "wse11",
  "wse12",
  "wse13",
  "wse14",
  "wse15",
  "wse16",
  "wse17",
  "wse18",
  "wse19",
  "wse20",
  "g6",
  "g7",
  "g8",
  "g9",
  "g10",
  "g11",
  "g12",
  "g13",
  "g14",
  "g15",
  "g16",
  "g17",
  "g18",
  "g19",
  "g20",
  "ws6",
  "ws7",
  "ws8",
  "ws9",
  "ws10",
  "ws11",
  "ws12",
  "ws13",
  "ws14",
  "ws15",
  "ws16",
  "ws17",
  "ws18",
  "ws19",
  "ws20",
  "ma1",
  "ma2",
  "ma3",
  "ma4",
  "ma5",
  "ma6",
  "ma7",
  "ma8",
  "ma9",
  "ma10",
  "ma11",
  "ma12",
  "ma13",
  "ma14",
  "ma15",
  "ma16",
  "ma17",
  "ma18",
  "ma19",
  "ma20",
  "ma21",
  "ma22",
  "ma23",
  "ma24",
  "ma25",
  "wsma1",
  "wsma2",
  "wsma3",
  "wsma4",
  "wsma5",
  "wsma6",
  "wsma7",
  "wsma8",
  "wsma9",
  "wsma10",
  "wsma11",
  "wsma12",
  "wsma13",
  "wsma14",
  "wsma15",
  "wsma16",
  "wsma17",
  "wsma18",
  "wsma19",
  "wsma20",
  "wsma21",
  "wsma22",
  "wsma23",
  "wsma24",
  "wsma25",
  "mg1",
  "mg2",
  "mg3",
  "mg4",
  "mg5",
  "mg6",
  "mg7",
  "mg8",
  "mg9",
  "mg10",
  "mg11",
  "mg12",
  "mg13",
  "mg14",
  "mg15",
  "mg16",
  "mg17",
  "mg18",
  "mg19",
  "mg20",
  "mg21",
  "mg33",
  "mg22",
  "mg23",
  "mg34",
  "wsmg1",
  "wsmg2",
  "wsmg3",
  "wsmg4",
  "wsmg5",
  "wsmg6",
  "wsmg7",
  "wsmg8",
  "wsmg9",
  "wsmg10",
  "wsmg11",
  "wsmg12",
  "wsmg13",
  "wsmg14",
  "wsmg15",
  "wsmg16",
  "wsmg17",
  "wsmg18",
  "wsmg19",
  "wsmg20",
  "wsmg21",
  "wsmg33",
  "wsmg22",
  "wsmg23",
  "wsmg34",
  "a18",
  "wsa18",
  "ma26",
  "wsma26",
  "g21",
  "ws21",
  "mg24",
  "wsmg24",
  "inf4",
  "inf5",
  "infstart1",
  "infstart2",
  "infstart3",
  "infstart4",
  "infstart5",
  "a19",
  "wsa19",
  "a20",
  "wsa20"
];
var root = document.documentElement;
var page = root.dataset.page || '';
var K = window.KABINET = {ready: READY, teacherPages: TEACHER_PAGES};
var sb = READY ? window.supabase.createClient(CFG.supabaseUrl, CFG.supabaseKey,
  {auth: {persistSession: true, autoRefreshToken: true, detectSessionInUrl: true}}) : null;
K.sb = sb;

function reveal(){ root.classList.remove('auth-wait'); }
function flag(){ try { return sessionStorage.getItem('asStudent') === '1'; } catch(e){ return false; } }
function setFlag(v){ try { v ? sessionStorage.setItem('asStudent','1') : sessionStorage.removeItem('asStudent'); } catch(e){} }
function here(){ return (location.pathname.split('/').pop() || 'index.html') + location.hash; }
K.esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); };

var NAV_T = [['t.html#index','Главная','index'],['t.html#geometry','Геометрия','geometry'],['t.html#algebra','Алгебра','algebra'],
  ['t.html#ege-math','ЕГЭ','ege-math'],['t.html#ege-inf','Информатика','ege-inf'],['reference.html','Справочник','reference'],
  ['t.html#library','Материалы','library'],['journal.html','Журнал','journal'],['board.html','Доска','board'],['progress.html','Успеваемость','progress'],['students.html','Ученики','students']];
var NAV_S = [['index.html','Главная','index'],['homework.html','Домашка','homework'],['board.html','Доска','board'],['geometry.html','Геометрия','geometry'],['algebra.html','Алгебра','algebra'],
  ['ege-math.html','ЕГЭ','ege-math'],['ege-inf.html','Информатика','ege-inf'],['reference.html','Справочник','reference'],['library.html','Материалы','library'],['help.html','Помощь','help']];

K.renderNav = function(state, current){
  var nav = document.querySelector('.top .nav'); if (!nav) return;
  var cur = current || page;
  var group = {g21:'geometry',ws21:'geometry',g1:'geometry',g2:'geometry',g3:'geometry',g4:'geometry',g5:'geometry',ws1:'geometry',ws2:'geometry',ws3:'geometry',ws4:'geometry',ws5:'geometry',
    'test-geo1':'geometry','test-geo2':'geometry','quiz-geo1':'geometry','test-alg1':'algebra','test-alg2':'algebra','algebra-m':'algebra','test-malg1':'algebra','geometry-m':'geometry','test-mgeo1':'geometry','ege-14':'ege-math',math:'index'}[cur] || (/^(mg|smg|wsmg)\d+$|^quiz-mg\d/.test(cur) ? 'geometry' : /^(ma|sma|wsma)\d+$|^quiz-ma\d/.test(cur) ? 'algebra' : /^quiz-g\d/.test(cur) ? 'geometry' : /^(a|sa|wsa)\d+$|^quiz-a\d/.test(cur) ? 'algebra' : /^(el|sel|wse)\d+$|^quiz-el\d/.test(cur) ? 'ege-math' : /^(inf|sinf|wsinf)(start)?\d+$|^quiz-inf(start)?\d/.test(cur) ? 'ege-inf' : cur);
  var teacherView = state.role === 'teacher' && !state.asStudent;
  var items = teacherView ? NAV_T : NAV_S;
  var h = items.map(function(i){ return '<a href="'+i[0]+'" class="'+(i[2]===group?'on':'')+'">'+i[1]+'</a>'; }).join('');
  if (state.role === 'teacher') {
    h += state.asStudent
      ? '<a href="#" data-k="teacher" class="as-student">← Режим учителя</a>'
      : '<a href="#" data-k="student" class="as-student">Глазами ученика</a>';
  }
  if (state.session) h += '<a href="#" data-k="out" class="acct" title="'+K.esc(state.email)+'">Выйти</a>';
  nav.innerHTML = h;
  nav.querySelectorAll('[data-k]').forEach(function(a){ a.addEventListener('click', function(ev){ ev.preventDefault();
    var k = a.getAttribute('data-k');
    if (k === 'student') { setFlag(true); location.href = 'index.html'; }
    else if (k === 'teacher') { setFlag(false); location.href = 't.html#index'; }
    else if (k === 'out') { setFlag(false); (sb ? sb.auth.signOut() : Promise.resolve()).finally(function(){ location.href = 'login.html'; }); }
  }); });
  var brand = document.querySelector('.brand .sub'); if (brand) brand.textContent = teacherView ? 'учителя' : 'математики';
};

K.state = (async function(){
  if (!READY) { reveal(); return {session: null, role: 'guest'}; }
  var res = await sb.auth.getSession(); var session = res.data && res.data.session;
  if (!session) {
    if (page !== 'login' && page !== 'help') { location.replace('login.html?next=' + encodeURIComponent(here())); return null; }
    var clear = function(){ var n = document.querySelector('.top .nav'); if (n) n.innerHTML = page === 'help' ? '<a href="login.html">Войти</a>' : ''; };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function(){ clear(); reveal(); }); else { clear(); reveal(); }
    return {session: null, role: 'guest'};
  }
  var role = 'student';
  try { var r = await sb.from('edu_profiles').select('role').eq('user_id', session.user.id).maybeSingle(); if (r.data && r.data.role) role = r.data.role; } catch(e){}
  var st = {session: session, role: role, email: session.user.email, asStudent: role === 'teacher' && flag()};
  if (role === 'teacher' && page === 't' && st.asStudent) { setFlag(false); st.asStudent = false; }  // учительская страница — всегда режим учителя
  if (page === 'login') { location.replace(role === 'teacher' ? 't.html#index' : 'index.html'); return null; }
  if (role === 'teacher' && !st.asStudent && TEACHER_PAGES.indexOf(page) >= 0) {
    location.replace('t.html#' + page + (location.hash ? '/' + location.hash.slice(1) : '')); return null; }
  if (role !== 'teacher' && (page === 't' || page === 'students' || page === 'journal' || page === 'progress')) { location.replace('index.html'); return null; }
  document.addEventListener('DOMContentLoaded', function(){ K.renderNav(st); });
  if (document.readyState !== 'loading') K.renderNav(st);
  if (page !== 't') reveal();
  if (role !== 'teacher') track(page);
  return st;
})();
// посещения ученика: открытая страница и активные минуты (раз в минуту, если в последние 2 минуты были клики, ввод или прокрутка)
function track(pg){
  var last = Date.now(), bump = function(){ last = Date.now(); };
  ['pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'].forEach(function(e){ addEventListener(e, bump, {passive: true, capture: true}); });
  var busy = false, warned = false;
  var ping = async function(p, a){
    if (busy) return;
    busy = true;
    try {
      var r = await sb.rpc('edu_ping', {p_page: p, p_active: a});
      if (r.error) throw r.error;
      warned = false;
    } catch(e) {
      // Не выводим ответ сервера: в нём могут быть данные аккаунта.
      if (!warned) console.warn('Не удалось записать посещение. Повторим при следующем обновлении активности.');
      warned = true;
    } finally { busy = false; }
  };
  ping(/^[a-z0-9-]{1,40}$/.test(pg) ? pg : null, true);
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') { bump(); ping(null, true); } });
  addEventListener('online', function(){ if (document.visibilityState === 'visible') ping(null, Date.now() - last < 120000); });
  setInterval(function(){ if (document.visibilityState === 'visible' && Date.now() - last < 120000) ping(null, true); }, 60000);
}
})();
