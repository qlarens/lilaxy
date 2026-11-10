import { esc } from './model.js';

const pad = number => String(number).padStart(2,'0');

export function formatTime(value,lang) {
  if(!value||lang!=='en')return value;
  const [hour,minute]=value.split(':').map(Number);
  return `${hour%12||12}:${pad(minute)} ${hour>=12&&hour<24?'PM':'AM'}`;
}

export function timeField(name,value,t,lang,attributes='') {
  const [hour,minute]=value.split(':').map(Number);
  const twelve=lang==='en';
  const options=(count,selected,start=0)=>Array.from({length:count},(_,i)=>{
    const number=i+start;
    return `<option value="${number}" ${number===selected?'selected':''}>${start?number:pad(number)}</option>`;
  }).join('');
  return `<span class="life-time-picker" data-time-field role="group" aria-label="${esc(t(name))}">
    <select data-time-hour aria-label="${esc(t(name)+' · '+t('hourUnit'))}">${twelve?options(12,hour%12||12,1):options(24,hour)}</select>
    <span aria-hidden="true">:</span>
    <select data-time-minute aria-label="${esc(t(name)+' · '+t('minuteUnit'))}">${options(60,minute)}</select>
    ${twelve?`<select data-time-period aria-label="${esc(t(name)+' · AM/PM')}"><option value="0" ${hour<12?'selected':''}>AM</option><option value="12" ${hour>=12?'selected':''}>PM</option></select>`:''}
    <input type="hidden" name="${name}" value="${esc(value)}" ${attributes}></span>`;
}

export function updateTimeField(select) {
  const picker=select.closest('[data-time-field]');
  const hour=picker.querySelector('[data-time-hour]');
  const minute=picker.querySelector('[data-time-minute]');
  const period=picker.querySelector('[data-time-period]');
  const input=picker.querySelector('input');
  input.value=pad(period?Number(hour.value)%12+Number(period.value):Number(hour.value))+':'+pad(minute.value);
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
}
