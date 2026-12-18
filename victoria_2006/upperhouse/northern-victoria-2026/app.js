const data = ELECTION, candidates = data.candidates, counts = data.counts;
const $ = selector => document.querySelector(selector);
const fmt = n => Number(n).toLocaleString('en-AU');
const escapeHtml = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const scale = Math.max(data.quota, ...counts.flatMap(c => c.totals));
let current = 0, playing = false, timer = null;
$('#formal').textContent = fmt(data.formal);
$('#informal').textContent = fmt(data.informal);
$('#quota').textContent = fmt(data.quota);
$('#quota-label').textContent = 'Quota ' + fmt(data.quota);
$('#turnout').textContent = data.turnout;
$('#count').max = counts.length;

function stateAt(index) {
  const elected = new Set(), excluded = new Set();
  for (let i = 0; i <= index; i++) {
    counts[i].elected.forEach(id => elected.add(id));
    if (counts[i].kind === 'exclusion' &&
        (i === counts.length - 1 || counts[i+1].kind !== 'exclusion' || counts[i+1].source !== counts[i].source)) {
      excluded.add(counts[i].source);
    }
  }
  return { elected, excluded };
}
function render() {
  const step = counts[current], status = stateAt(current);
  const order = candidates.map((_,i) => i).sort((a,b) =>
    Number(status.excluded.has(a))-Number(status.excluded.has(b)) || step.totals[b]-step.totals[a] || a-b);
  $('#count').value = current+1;
  $('#count-label').textContent = fmt(current+1) + ' of ' + fmt(counts.length);
  $('#prev').disabled = current === 0;
  $('#next').disabled = current === counts.length-1;
  $('#play').textContent = playing ? '❚❚ Pause' : current === counts.length-1 ? '↻ Replay' : '▶ Play';
  $('#board').innerHTML = order.map(id => {
    const c = candidates[id], total = step.totals[id], elected = status.elected.has(id), excluded = status.excluded.has(id);
    const transferring = current>0 && step.source===id && step.kind==='exclusion' && !excluded;
    const badge = elected ? '<span class="badge elected">Elected</span>' :
      excluded ? '<span class="badge">Excluded</span>' : transferring ? '<span class="badge">Transferring</span>' : '';
    return '<div class="candidate '+(excluded?'excluded ':'')+(transferring?'transferring':'')+'" style="--party:'+c.color+';--width:'+(100*total/scale)+'%;--quota:'+(100*data.quota/scale)+'%">' +
      '<div class="bar"></div><div class="quota-line"></div><div class="candidate-inner"><div class="who"><div class="party">'+escapeHtml(c.party)+' '+badge+'</div><div class="name">'+escapeHtml(c.name)+'</div></div>'+
      '<div class="numbers"><strong>'+fmt(total)+'</strong><small>'+(total/data.quota).toFixed(2)+' quotas</small></div></div></div>';
  }).join('');
  let heading, description;
  if (current === 0) {
    heading='First preferences';
    description='<p>A candidate normally needs a quota of <b>'+fmt(data.quota)+'</b> vote value to be elected. Five members are elected.</p>'+
      '<p>Brooks and Tyrrell each reached a quota on first preferences. Their surplus values are distributed before candidates with the fewest votes are excluded.</p>';
  } else {
    const source=candidates[step.source], kind=step.kind==='surplus'?'Surplus':'Exclusion';
    heading=kind+' of '+escapeHtml(source.name);
    description='<p>'+escapeHtml(step.detail)+'.</p><p><b>'+fmt(step.ballots)+'</b> ballot papers in this parcel · transfer value <b>'+step.transferValue.toFixed(8)+'</b>.</p>';
    if (step.elected.length) description+='<p><b>Elected at this count:</b> '+step.elected.map(i=>escapeHtml(candidates[i].name)).join(', ')+'.</p>';
    if (current === counts.length-1) description+='<p>The final remaining seat is filled by the highest remaining candidate, even though they have not reached a quota.</p>';
  }
  $('#caption').innerHTML='<div class="count-title">Count '+(current+1)+' of '+counts.length+'</div><h2>'+heading+'</h2>'+description;
  let flowHtml='';
  if (current>0) {
    const destinations=step.changes.map((v,i)=>({v,i,papers:step.paperTransfers[i]})).filter(x=>x.v>0 || (x.papers>0 && x.i!==step.source)).sort((a,b)=>b.v-a.v || b.papers-a.papers);
    const max=Math.max(1,...destinations.map(x=>x.v));
    flowHtml='<div class="count-title">Transfers in this count</div><ul class="flowlist">'+destinations.map(x=>{
      const c=candidates[x.i];
      return '<li><span class="dest"><span class="dot" style="background:'+c.color+'"></span>'+escapeHtml(c.name)+' · '+escapeHtml(c.party)+'</span><span class="v">+'+fmt(x.v)+'<br><small>'+fmt(x.papers)+' papers</small></span><span class="track"><span class="fill" style="display:block;width:'+(100*x.v/max)+'%;background:'+candidates[step.source].color+'"></span></span></li>';
    }).join('')+'</ul>';
    if (!destinations.length) flowHtml+='<p>No vote value was transferred to another candidate in this count.</p>';
    const exhausted=step.exhausted-counts[current-1].exhausted, rounding=step.gainLoss-counts[current-1].gainLoss;
    flowHtml+='<div class="accounting"><p>Exhausted this count: <b>'+fmt(exhausted)+'</b> vote value <small>('+fmt(step.paperExhausted)+' papers)</small></p><p>Rounding adjustment: <b>'+(rounding>0?'+':'')+fmt(rounding)+'</b></p></div>';
  }
  flowHtml+='<div class="accounting"><p>Exhausted to date: <b>'+fmt(step.exhausted)+'</b></p><p>Cumulative rounding adjustment: <b>'+fmt(step.gainLoss)+'</b></p><p><small>Vote values and ballot papers are different measures. Fractional transfer values and rounding account for the difference.</small></p></div>';
  $('#flows').innerHTML=flowHtml;
}
function stop(){ playing=false; clearTimeout(timer); timer=null; }
function tick(){
  if (!playing) return;
  if (current>=counts.length-1){stop();render();return;}
  current++; render();
  timer=setTimeout(tick,1200/Number($('#speed').value));
}
$('#play').onclick=()=>{ if(playing){stop();render();return;} if(current===counts.length-1) current=0; playing=true;render();timer=setTimeout(tick,1200/Number($('#speed').value)); };
$('#restart').onclick=()=>{stop();current=0;render();};
$('#prev').onclick=()=>{stop();current=Math.max(0,current-1);render();};
$('#next').onclick=()=>{stop();current=Math.min(counts.length-1,current+1);render();};
$('#count').oninput=e=>{stop();current=Number(e.target.value)-1;render();};
document.addEventListener('keydown',e=>{
  if (['INPUT','SELECT','BUTTON'].includes(e.target.tagName)) return;
  if(e.key==='ArrowRight') $('#next').click();
  else if(e.key==='ArrowLeft') $('#prev').click();
  else if(e.key==='Home') $('#restart').click();
  else if(e.key===' '){e.preventDefault();$('#play').click();}
});
render();
