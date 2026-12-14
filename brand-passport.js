(function(){
'use strict';
function esc(s){return String(s||'').replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
var BLOCK={P:1,DIV:1,LI:1,UL:1,OL:1,SECTION:1,ARTICLE:1,HEADER:1,FOOTER:1,H1:1,H2:1,H3:1,H4:1,DL:1,DT:1,DD:1};
function readNode(node){
 if(!node)return'';
 if(node.nodeType===3)return node.nodeValue||'';
 if(node.nodeType!==1)return'';
 if(node.tagName==='BR')return'\n';
 var out='';Array.prototype.forEach.call(node.childNodes,function(ch){var val=readNode(ch);if(!val)return;var block=ch.nodeType===1&&BLOCK[ch.tagName];if(out&&block)out+='\n';else if(out&&!/[\s\n]$/.test(out)&&!/^\s/.test(val))out+=' ';out+=val;if(block)out+='\n'});
 return out;
}
function tidy(s){return String(s||'').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').replace(/\n{3,}/g,'\n\n').replace(/\s+([,.;:!?])/g,'$1').replace(/([([{])\s+/g,'$1').trim()}
function text(el){return tidy(readNode(el))}
function val(sel){var e=document.querySelector(sel);return e?(e.value||'').trim():''}
function lines(root){
 var title=document.querySelector('.page-hero h1')||document.querySelector('h1');
 var model=val('#model')||'Не указана';var age=val('#age');var usage=document.querySelector('#loads .sym.active');
 var symptoms=Array.from(document.querySelectorAll('#syms .sym.active')).map(text).filter(Boolean);
 var top=root.querySelector('.ov-top h3');
 var prices=Array.from(root.querySelectorAll('.ov-metric')).map(text).filter(Boolean);
 var causes=Array.from(root.querySelectorAll('.ov-cause')).map(text).filter(Boolean);
 var reasons=Array.from(root.querySelectorAll('.ov-reasons li')).map(text).filter(Boolean);
 var out=['ПАСПОРТ ПОЛОМКИ CHINIT','Предварительный разбор бытовой техники','','Техника: '+text(title),'Модель: '+model];
 if(age)out.push('Возраст: '+age+' лет');if(usage)out.push('Нагрузка: '+text(usage));
 out.push('Симптомы: '+(symptoms.length?symptoms.join('; '):'не выбраны'));
 if(top)out.push('','ВЕРДИКТ: '+text(top));
 if(prices.length)out.push('','ОЦЕНКА СТОИМОСТИ',prices.join('\n'));
 if(causes.length)out.push('','ВОЗМОЖНЫЕ ПРИЧИНЫ',causes.join('\n'));
 if(reasons.length)out.push('','ПОЧЕМУ ТАКОЙ ВЕРДИКТ',reasons.join('\n'));
 out.push('','ЧТО УТОЧНИТЬ У МАСТЕРА','1. Какая причина подтверждена диагностикой?','2. Сколько отдельно стоят детали, работа и выезд?','3. Какая гарантия действует на ремонт и установленную деталь?','4. Будет ли стоимость согласована до начала дополнительных работ?');
 out.push('','Это предварительная оценка, не технический диагноз. Окончательную причину и смету подтверждает мастер после осмотра.','chinit.pro · Решение по данным, а не наугад.');
 return tidy(out.join('\n'));
}
function copyText(value){if(navigator.clipboard&&navigator.clipboard.writeText)return navigator.clipboard.writeText(value);return new Promise(function(resolve,reject){try{var ta=document.createElement('textarea');ta.value=value;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.select();var ok=document.execCommand('copy');ta.remove();ok?resolve():reject(new Error('copy failed'))}catch(e){reject(e)}})}
function printText(value){var w=window.open('','_blank');if(!w)return false;w.document.open();w.document.write('<!doctype html><html lang="ru"><head><meta charset="utf-8"><base href="/"><title>Паспорт поломки CHINIT</title><style>@font-face{font-family:Inter;src:url("/fonts/inter-v20-cyrillic_latin-regular.woff2") format("woff2");font-weight:400}@font-face{font-family:Inter;src:url("/fonts/inter-v20-cyrillic_latin-700.woff2") format("woff2");font-weight:700}@font-face{font-family:Manrope;src:url("/fonts/manrope-v23-cyrillic_latin-800.woff2") format("woff2");font-weight:800}body{font:15px/1.65 Inter,Arial,sans-serif;color:#1B2A41;max-width:760px;margin:40px auto;padding:0 24px}.brand{display:flex;align-items:center;gap:14px}.brand img{width:64px;height:64px;object-fit:contain}.brand b{display:block;font:800 26px/1.1 Manrope,Inter,sans-serif}.brand small{display:block;margin-top:5px;color:#667085;font:13px/1.3 Inter,sans-serif}header{border-bottom:3px solid #E8622B;padding-bottom:18px;margin-bottom:24px}pre{white-space:pre-wrap;overflow-wrap:anywhere;font:15px/1.7 Inter,Arial,sans-serif}footer{margin-top:30px;padding-top:14px;border-top:1px solid #DDE3EA;color:#667085;font-size:12px}@media print{body{margin:10mm auto;padding:0}}</style></head><body><header><div class="brand"><img src="/brand/logo-concept-1-mark.png" alt=""><div><b>chinit.pro</b><small>Владимир и область</small></div></div></header><pre>'+esc(value)+'</pre><footer>Создано на chinit.pro · Предварительная оценка не заменяет диагностику.</footer></body></html>');w.document.close();return true}
document.addEventListener('click',function(e){var b=e.target.closest('[data-passport-copy],[data-passport-print]');if(!b)return;var root=document.getElementById('onsiteVerdict');if(!root)return;var value=lines(root),status=root.querySelector('.bp-status');if(b.hasAttribute('data-passport-copy')){copyText(value).then(function(){if(status)status.textContent='Паспорт скопирован. Его можно отправить мастеру.'}).catch(function(){if(status)status.textContent='Не удалось скопировать автоматически. Выделите текст результата и скопируйте вручную.'})}else{if(!printText(value)&&status)status.textContent='Браузер заблокировал окно печати. Разрешите всплывающие окна для chinit.pro.'}});
})();