(function(){
'use strict';
var CAT_NAMES={washer:'Стиральная машина',fridge:'Холодильник',dishwasher:'Посудомоечная машина',dryer:'Сушильная машина',microwave:'Микроволновая печь',oven:'Электроплита / духовой шкаф',water_heater:'Водонагреватель',ac:'Кондиционер'};
function clean(el){return el?String(el.innerText||el.textContent||'').replace(/\s+/g,' ').trim():''}
function payload(){
 var cid=document.body.getAttribute('data-chinit-category')||'washer';
 var model=(document.getElementById('model')||{}).value||'';
 var newPrice=Number((document.getElementById('price')||{}).value)||0;
 var age=(document.getElementById('age')||{}).value||'';
 var load=document.querySelector('#loads .sym.active');
 var syms=Array.from(document.querySelectorAll('#syms .sym.active')).map(clean);
 var top=document.querySelector('#onsiteVerdict .ov-top h3');
 var verdict=clean(top)||clean(document.getElementById('causeName'))||'Предварительная оценка';
 var sum=clean(document.getElementById('gateSum'));
 var cause=clean(document.getElementById('causeName'));
 var metrics=Array.from(document.querySelectorAll('#onsiteVerdict .ov-metric')).map(clean);
 var estimated=metrics.length?metrics[0]:clean(document.getElementById('minVal'));
 var parts=clean(document.querySelector('#onsiteVerdict .ov-breakdown div:nth-child(1) b'));
 var labor=clean(document.querySelector('#onsiteVerdict .ov-breakdown div:nth-child(2) b'));
 var causes=Array.from(document.querySelectorAll('#onsiteVerdict .ov-cause strong')).map(clean).join('; ');
 return {categoryId:cid,categoryName:CAT_NAMES[cid]||'Бытовая техника',model:model.trim(),newPrice:newPrice,age:age,usage:clean(load),symptoms:syms,summary:sum,verdict:verdict,estimatedTotal:estimated,estimatedParts:parts,estimatedLabor:labor,fault:cause,causes:causes};
}
function addButton(){
 var gate=document.getElementById('gate');
 if(!gate||gate.classList.contains('hidden'))return;
 var data=payload();
 var signature=JSON.stringify(data);
 var existing=gate.querySelector('[data-journal-save]');
 if(existing){
  if(existing.getAttribute('data-payload-signature')!==signature){
   existing.setAttribute('data-payload-signature',signature);
   existing.disabled=false;
   existing.textContent='＋ Сохранить расчёт в историю техники';
   var oldStatus=existing.nextElementSibling;
   if(oldStatus&&oldStatus.classList.contains('journal-save-status'))oldStatus.textContent='';
  }
  return;
 }
 var b=document.createElement('button');
 b.type='button';b.className='journal-save-btn';b.setAttribute('data-journal-save','');b.setAttribute('data-payload-signature',signature);
 b.textContent='＋ Сохранить расчёт в историю техники';
 var status=document.createElement('p');status.className='journal-save-status';status.setAttribute('role','status');
 var target=document.getElementById('onsiteVerdict');
 if(target){target.insertAdjacentElement('afterend',b)}
 else{var sum=document.getElementById('gateSum');(sum||gate.lastElementChild).insertAdjacentElement('afterend',b)}
 b.insertAdjacentElement('afterend',status);
 b.addEventListener('click',function(){
  if(!window.CHINITJournal){status.textContent='Журнал не загрузился. Обновите страницу.';return}
  var current=payload();
  var result=window.CHINITJournal.addEstimate(current);
  status.textContent=result.message;
  if(result.ok){
   b.setAttribute('data-payload-signature',JSON.stringify(current));
   b.textContent='✓ Расчёт сохранён';b.disabled=true;
   var a=document.createElement('a');a.href='journal.html';a.className='journal-open-link';a.textContent='Открыть историю техники';
   status.appendChild(document.createTextNode(' '));status.appendChild(a);
  }
 });
}
function init(){
 var gate=document.getElementById('gate');if(!gate)return;
 var observer=new MutationObserver(addButton);
 observer.observe(gate,{attributes:true,attributeFilter:['class'],childList:true,subtree:true});
 ['change','input','click'].forEach(function(ev){gate.addEventListener(ev,function(){setTimeout(addButton,80)},true)});
 document.addEventListener('change',function(){setTimeout(addButton,80)},true);
 setTimeout(addButton,500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
