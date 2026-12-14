/* ===== chinit.pro: умный поиск на главной (v3: модель и симптомы — в одном окне).
   Только главная страница, под блоком «2 вида техники · 31 типовая поломка · 0 ₽ · 3 шага».
   Вставьте в конец site-ui.js. Без внешних библиотек. Расчёт, buildParams и правила вердикта не меняются:
   выбор «нажимает» те же функции калькулятора, что и пользователь (setType / pickModel / toggleSym / поле кода). ===== */
(function(){
'use strict';
var CFG={
  calc:'#calculator',
  homePaths:[],                    /* доп. адреса главной, например ['/ru/'] */
  pages:[ /* страницы сайта: {title:'Таблица неисправностей стиральных машин',url:'/tablitsa-stiralnye',text:'цены запчасти работа'} */ ],
  quick:{fridge:['fs_warm_running','fs_freezer_warm','fs_ice','fs_loud','fs_dead'],washer:['ws_no_drain','ws_spin_noise','ws_leak_bottom','ws_no_heat','ws_no_spin_only']}
};
var CATS=[
  {id:'washer',title:'Стиральные машины',text:'стиральная машина стиралка стирка автомат барабан'},
  {id:'fridge',title:'Холодильники',text:'холодильник морозилка морозильная камера no frost'}];
var AL={
ws_spin_noise:'гудит воет шумит шум отжим гул рев',ws_drum_play:'люфт болтается барабан ржавчина подшипник',ws_knock:'стучит стук прыгает скачет бьётся отжим',
ws_leak_bottom:'течёт течет вода лужа снизу под машиной',ws_leak_door:'течёт течет люк дверца манжета спереди',ws_no_drain:'не сливает сливается слив помпа вода остаётся стоит',
ws_pump_hum:'медленно сливает помпа гудит слив',ws_no_fill:'не набирает заливает наливает вода не идёт',ws_no_heat:'не греет нагрев холодная вода тэн',ws_rcd_trip:'выбивает автомат узо пробки замыкание',
ws_no_spin:'барабан не крутится стоит',ws_door:'люк замок блокировка не открывается не закрывается дверь',ws_dead:'не включается мёртвая мигает ошибка не реагирует',
ws_no_spin_only:'не отжимает отжим стирает',ws_endless:'бесконечно набирает сливает вода циклично',ws_no_powder:'порошок лоток не забирает',ws_smell:'запах плесень манжета вонь',ws_burnt:'запах гари горелым пахнет дым',ws_long_cycle:'долго стирает затягивается висит',
fs_warm_running:'не холодит не морозит тёплый тепло компрессор не отключается',fs_click:'компрессор не запускается щёлкает реле клац',fs_hot_comp:'горячий компрессор гудит отключается',fs_loud:'шумит гудит трещит вибрация гул',fs_ice:'шуба наледь лёд иней испаритель',
fs_fridge_warm:'морозилка морозит камера тёплая',fs_overfreeze:'перемораживает замерзает не отключается',fs_water:'вода течёт течет лужа ящики овощи',fs_seal:'дверь не закрывается неплотно конденсат уплотнитель',fs_dead:'не включается не горит нет света мёртвый',
fs_freezer_warm:'морозилка плохо морозит не морозит слабо',fs_frequent:'часто включается выключается',fs_light:'лампочка подсветка не горит',fs_icemaker:'ледогенератор лёд не работает',fs_error:'ошибка дисплей пищит сигнал'};
var TN={washer:'Стиральная машина',fridge:'Холодильник'};
function nrm(s){return String(s||'').toLowerCase().replace(/ё/g,'е')}
function words(s){return nrm(s).split(/[^a-zа-я0-9]+/).filter(Boolean)}
function stem(w){return w.length>5?w.slice(0,5):w}
function key(s){return nrm(s).replace(/[^a-zа-я0-9]/g,'')}
function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})}
function lev1(a,b){if(a===b)return true;var la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;var i=0;while(i<la&&i<lb&&a[i]===b[i])i++;
  if(la===lb)return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  return la>lb?a.slice(i+1)===b.slice(i):b.slice(i+1)===a.slice(i)}
function onReady(f){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',f);else f()}
function isHome(){var p=location.pathname.replace(/\/index(\.html)?$/,'/').replace(/\/+$/,'');return p===''||(CFG.homePaths||[]).indexOf(location.pathname)>=0}
function findAnchor(){
  var need=['видатехники','типоваяполомка','зарасчет','шагадорезультата'];
  var all=document.body.querySelectorAll('section,div,ul,ol,dl,p');var best=null;
  for(var i=0;i<all.length;i++){var k=key(all[i].textContent);if(need.every(function(n){return k.indexOf(n)>=0})&&k.length<400){if(!best||best.contains(all[i]))best=all[i]}}
  return best}
/* не даём странице «убегать» к калькулятору, пока человек вводит данные в окне поиска */
function holdScroll(ids,ms){ids.forEach(function(id){var e=document.getElementById(id);if(!e)return;e.scrollIntoView=function(){};setTimeout(function(){delete e.scrollIntoView},ms)})}
function init(){
  if(!isHome()||document.getElementById('homeSearch')||typeof KB==='undefined')return;
  var live=typeof st!=='undefined'&&typeof setType==='function'&&typeof toggleSym==='function'&&typeof pickModel==='function';
  var models=typeof MODELS!=='undefined'?MODELS:KB.models.map(function(m){var b=KB.brands.find(function(x){return x.id===m.brand})||{name:'',aliases:[]};return{id:m.id,type:m.category,label:m.title,al:[b.name].concat(b.aliases||[],[m.pattern])}});
  var wrap=document.createElement('section');wrap.id='homeSearch';wrap.className='hs';wrap.setAttribute('aria-label','Поиск по сайту');
  wrap.innerHTML='<div class="hs-in"><label class="hs-lbl hs-sr" for="hsQ">Найдите свою технику и опишите поломку</label>'+
  '<div class="hs-box"><div class="hs-field" id="hsField"><svg class="hs-ico" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg><span id="hsChips" class="hs-chips"></span><input id="hsQ" type="search" role="combobox" aria-expanded="false" aria-controls="hsList" aria-autocomplete="list" autocomplete="off" enterkeyhint="search"></div>'+
  '<div id="hsList" class="hs-list" role="listbox" hidden></div></div>'+
  '<p class="hs-note" id="hsNote">Напишите технику и бренд, например «холодильник самсунг», выберите модель и добавьте поломку: «не морозит». Затем останется указать возраст и нагрузку, это займёт меньше минуты. Расчёт ориентировочный: точную цену называет мастер после диагностики.</p>'+
  '<div id="hsQuick" class="hs-quick" hidden></div><div id="hsMsg" class="hs-msg" role="status" aria-live="polite"></div><button type="button" id="hsGo" class="hs-go" hidden>Продолжить: возраст и нагрузка →</button></div>';
  var anchor=findAnchor();if(anchor)anchor.insertAdjacentElement('afterend',wrap);else return;
  var q=document.getElementById('hsQ'),list=document.getElementById('hsList'),msg=document.getElementById('hsMsg'),chips=document.getElementById('hsChips'),quick=document.getElementById('hsQuick'),go=document.getElementById('hsGo');
  var symById=function(id){return KB.symptoms.find(function(s){return s.id===id})};
  /* ---- индекс ---- */
  var docs=[];
  CATS.forEach(function(c){docs.push({kind:'cat',group:'Категории',title:c.title,id:c.id,t:words(c.title).map(stem),x:words(c.text).map(stem)})});
  KB.symptoms.forEach(function(s){docs.push({kind:'sym',group:'Проблемы',title:s.name,sub:TN[s.category]+' · '+s.group,s:s,t:words(s.name).map(stem),x:words(s.group+' '+(AL[s.id]||'')+' '+Object.keys(s.faults||{}).map(function(id){var f=KB.faults.find(function(z){return z.id===id});return f?f.name:''}).join(' ')).map(stem),text:nrm(s.name+' '+(AL[s.id]||''))})});
  (CFG.pages||[]).forEach(function(p){docs.push({kind:'page',group:'Страницы сайта',title:p.title,url:p.url,t:words(p.title).map(stem),x:words(p.text||'').map(stem)})});
  var modelKeys=models.map(function(m){return{m:m,k:key(m.label+' '+m.al.join(' ')),w:words(m.label+' '+m.al.join(' '))}});
  function mTok(x,t){return x.w.some(function(w){return w.indexOf(t)===0})||(t.length>=4&&x.k.indexOf(t)>=0)}
  function tokScore(k,d){if(d.t.indexOf(k)>=0)return 3;if(d.x.indexOf(k)>=0)return 1.5;if(k.length>=4){if(d.t.some(function(w){return lev1(k,w)}))return 1.2;if(d.x.some(function(w){return lev1(k,w)}))return .6}return 0}
  function parseQ(raw){var type=null,rest=[];words(raw).forEach(function(w){if(/^холодильн|^морозильн/.test(w))type='fridge';else if(/^стиральн|^стиралк/.test(w))type='washer';else rest.push(w)});return{type:type,rest:rest}}
  function good(w){return w.length>=3||/\d/.test(w)}
  /* ---- состояние калькулятора ---- */
  function ctx(){return live?{type:st.type||null,hasModel:!!st.model||(st.customText||'').trim().length>=2}:{type:null,hasModel:false}}
  function find(raw){
    var c=ctx(),pq=parseQ(raw),type=pq.type||c.type,out=[],ws=words(raw),all=ws.filter(good).map(stem),rest=pq.rest.filter(good).map(stem);
    var neg=[];ws.forEach(function(w,i){if(w==='не'&&ws[i+1])neg.push('не '+stem(ws[i+1]))});
    docs.forEach(function(d){var qs;
      if(d.kind==='cat'){if(c.type||c.hasModel)return;qs=all}
      else if(d.kind==='sym'){if(type&&d.s.category!==type)return;qs=rest}
      else{if(c.type||c.hasModel)return;qs=all}
      if(!qs.length)return;var sc=0,ok=true;qs.forEach(function(k){var s=tokScore(k,d);if(!s)ok=false;sc+=s});if(!ok)return;
      neg.forEach(function(n){if(d.text&&d.text.indexOf(n)>=0)sc+=2});out.push({d:d,sc:sc/qs.length})});
    var foundModel=false;
    if(!c.hasModel){var toks=pq.rest.map(key).filter(function(k){return k.length>=2});
      if(toks.length){modelKeys.forEach(function(x){if(type&&x.m.type!==type)return;if(toks.every(function(t){return mTok(x,t)})){foundModel=true;out.push({d:{kind:'model',group:'Модели',title:x.m.label,sub:TN[x.m.type],m:x.m},sc:4-Math.min(Math.max(0,x.k.indexOf(toks[0])),20)/10})}})}}
    var mk=key(raw);
    if(typeof CODES!=='undefined'&&mk.length>=2&&mk.length<=4&&(!type||type==='washer')){var cd=mk.toUpperCase();if(typeof LOOK!=='undefined')cd=cd.replace(/[А-Я]/g,function(z){return LOOK[z]||z});
      CODES.filter(function(r){return r.c.indexOf(cd)>=0}).slice(0,3).forEach(function(r){var b=KB.brands.find(function(z){return z.id===r.b});out.push({d:{kind:'code',group:'Коды ошибок',title:'Код '+cd+(b?' · '+b.name:'')+': '+r.t,code:cd},sc:5})})}
    if(!c.hasModel&&type&&!foundModel&&/\d/.test(raw)&&mk.length>=4)out.push({d:{kind:'custom',group:'Моей модели нет в списке',title:'Использовать «'+raw.trim()+'» как модель',text:raw.trim(),type:type},sc:.1});
    out.sort(function(a,b){return b.sc-a.sc});
    var cap={cat:2,model:6,sym:5,code:3,page:4,custom:1},cnt={},res=[];
    out.forEach(function(r){var k=r.d.kind;cnt[k]=(cnt[k]||0)+1;if(cnt[k]<=cap[k])res.push(r.d)});
    var order=['Модели','Категории','Проблемы','Коды ошибок','Страницы сайта','Моей модели нет в списке'];
    res.sort(function(a,b){return order.indexOf(a.group)-order.indexOf(b.group)});return res.slice(0,12)}
  /* ---- показ результатов ---- */
  var cur=[],hl=-1;
  function showList(){var raw=q.value.trim();hl=-1;
    if(raw.length<2){cur=[];list.hidden=true;q.setAttribute('aria-expanded','false');return}
    cur=find(raw);var h='',g='';
    if(!cur.length)h='<div class="hs-empty">Ничего не нашли. Попробуйте другими словами: «шум», «течёт», «не греет», «не морозит».</div>';
    cur.forEach(function(d,i){if(d.group!==g){g=d.group;h+='<div class="hs-g">'+esc(g)+'</div>'}
      h+='<div class="hs-it" role="option" id="hsO'+i+'" data-i="'+i+'"><b>'+esc(d.title)+'</b>'+(d.sub?'<small>'+esc(d.sub)+'</small>':'')+'</div>'});
    list.innerHTML=h;list.hidden=false;q.setAttribute('aria-expanded','true')}
  function mark(){var its=list.querySelectorAll('.hs-it');its.forEach(function(e,i){e.classList.toggle('on',i===hl);e.setAttribute('aria-selected',i===hl)});
    if(its[hl]){its[hl].scrollIntoView({block:'nearest'});q.setAttribute('aria-activedescendant',its[hl].id)}}
  /* ---- фишки (выбранное) и подсказки ---- */
  function renderState(){
    var c=ctx(),h='';
    if(live){
      if(st.model)h+='<span class="hs-chip hs-m"><span>'+esc(st.model.label)+'</span><button type="button" data-rm="model" aria-label="Убрать модель">×</button></span>';
      else if((st.customText||'').trim().length>=2&&st.type)h+='<span class="hs-chip hs-m"><span>'+esc(st.customText.trim())+'</span><button type="button" data-rm="model" aria-label="Убрать модель">×</button></span>';
      else if(st.type)h+='<span class="hs-chip hs-t"><span>'+esc(TN[st.type])+'</span></span>';
      st.syms.forEach(function(id){var s=symById(id);if(s)h+='<span class="hs-chip hs-s"><span>'+esc(s.name)+'</span><button type="button" data-rm="sym" data-id="'+id+'" aria-label="Убрать симптом">×</button></span>'});
      if(st.errCode)h+='<span class="hs-chip hs-s"><span>Код '+esc(st.errCode)+'</span><button type="button" data-rm="code" aria-label="Убрать код">×</button></span>'}
    chips.innerHTML=h;
    q.placeholder=!c.type?'Например: холодильник самсунг':!c.hasModel?'Добавьте модель: Samsung, Bosch KGN39…':(live&&st.syms.length)?'Добавьте ещё симптом или нажмите «Продолжить»':'Опишите проблему: не морозит, шумит, течёт…';
    var qh='';
    if(c.type&&c.hasModel){var ids=(CFG.quick[c.type]||[]).filter(function(id){return st.syms.indexOf(id)<0});
      qh=ids.length?'<span class="hs-ql">Частые поломки:</span>'+ids.map(function(id){var s=symById(id);return s?'<button type="button" class="hs-qb" data-q="'+id+'">'+esc(s.name.split(/[,/(]/)[0].trim())+'</button>':''}).join(''):''}
    quick.innerHTML=qh;quick.hidden=!qh;
    go.hidden=!(c.hasModel&&live&&(st.syms.length||st.errCode))}
  function pick(d){
    if(d.kind==='page'){location.href=d.url;return}
    if(!live){location.href=(CFG.calc.charAt(0)==='#'?'/':'')+CFG.calc;return}
    holdScroll(['s2','s3','gate'],450);
    if(d.kind==='cat'){setType(d.id);msg.textContent='Выбрано: '+d.title+'. Теперь добавьте модель, например бренд.'}
    else if(d.kind==='model'){pickModel(d.m);msg.textContent='Модель выбрана. Теперь опишите проблему: например «не морозит».'}
    else if(d.kind==='custom'){if(st.type!==d.type)setType(d.type);pickCustom(d.text);msg.textContent='Модель добавлена как введённая вручную. Теперь опишите проблему.'}
    else if(d.kind==='sym'){if(st.type!==d.s.category)setType(d.s.category);if(st.syms.indexOf(d.s.id)<0)toggleSym(d.s.id);msg.textContent=(st.model||(st.customText||'').length>1)?'Симптом добавлен. Можно добавить ещё или продолжить.':'Симптом добавлен. Теперь добавьте модель: бренд или код.'}
    else if(d.kind==='code'){setType('washer');var inp=document.getElementById('errCode');if(inp){inp.value=d.code;inp.dispatchEvent(new Event('input',{bubbles:true}))}msg.textContent='Код '+d.code+' учтён как симптом.'}
    q.value='';list.hidden=true;q.setAttribute('aria-expanded','false');setTimeout(function(){renderState();q.focus({preventScroll:true})},60)}
  function remove(btn){
    holdScroll(['s2','s3','gate'],450);var r=btn.dataset.rm;
    if(r==='model'){var cl=document.getElementById('clear');if(cl)cl.click()}
    else if(r==='sym'){toggleSym(btn.dataset.id)}
    else if(r==='code'){var inp=document.getElementById('errCode');if(inp){inp.value='';inp.dispatchEvent(new Event('input',{bubbles:true}))}}
    setTimeout(renderState,60)}
  q.addEventListener('input',showList);q.addEventListener('focus',function(){if(q.value.trim().length>=2)showList()});
  q.addEventListener('keydown',function(e){var n=cur.length;
    if(e.key==='ArrowDown'&&n){e.preventDefault();hl=(hl+1)%n;mark()}
    else if(e.key==='ArrowUp'&&n){e.preventDefault();hl=(hl-1+n)%n;mark()}
    else if(e.key==='Enter'){e.preventDefault();if(n&&!list.hidden)pick(cur[hl>=0?hl:0])}
    else if(e.key==='Escape'){list.hidden=true;q.setAttribute('aria-expanded','false')}
    else if(e.key==='Backspace'&&!q.value){var b=chips.querySelectorAll('button[data-rm]');if(b.length)remove(b[b.length-1])}});
  list.addEventListener('mousedown',function(e){e.preventDefault()});
  list.addEventListener('click',function(e){var it=e.target.closest('.hs-it');if(it)pick(cur[Number(it.dataset.i)])});
  chips.addEventListener('click',function(e){var b=e.target.closest('button[data-rm]');if(b)remove(b)});
  quick.addEventListener('click',function(e){var b=e.target.closest('button[data-q]');if(!b)return;var s=symById(b.dataset.q);if(s)pick({kind:'sym',s:s})});
  go.addEventListener('click',function(){['s2','s3','gate'].forEach(function(id){var e=document.getElementById(id);if(e)delete e.scrollIntoView});var t=document.getElementById('s2');var el=(t&&!t.classList.contains('hidden'))?t:document.querySelector(CFG.calc);if(el)el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'})});
  document.addEventListener('click',function(e){if(!wrap.contains(e.target)){list.hidden=true;q.setAttribute('aria-expanded','false')}
    var c=document.querySelector(CFG.calc);if(c&&c.contains(e.target))setTimeout(renderState,80)});
  var cal=document.querySelector(CFG.calc);if(cal)['input','change'].forEach(function(ev){cal.addEventListener(ev,function(){setTimeout(renderState,80)})});
  renderState();
}
onReady(init);
})();
