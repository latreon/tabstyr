// The stats dashboard. Colors and shapes follow assets/theme.css. The token stays in this browser tab only.
export const ADMIN_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TabStyr usage</title>
<style>
:root{color-scheme:light;--accent:#6d5cf0;--accent-from:#7c3aed;--accent-to:#0279be;--surface:#f4f5fa;--surface-glow:radial-gradient(ellipse 90% 55% at 50% -12%,rgba(99,102,241,.08),transparent 70%);--card:#fff;--border:#cdd0dd;--divider:rgba(17,18,38,.1);--text:#16161a;--text-2:#44444c;--text-3:#6e6e78;--warn:#c2410c;--warn-bg:#fff7ed;--warn-border:#fed7aa;--bar-track:rgba(17,18,38,.08);--row-hover:rgba(17,18,38,.04);--tile-shadow:0 1px 2px rgba(25,25,34,.04),0 12px 32px -14px rgba(25,25,34,.16);--ring-track:#d9dbe6;--bar:#7c6cf2}
@media (prefers-color-scheme:dark){:root{color-scheme:dark;--accent:#8b8bfa;--surface:#17171f;--surface-glow:radial-gradient(ellipse 80% 50% at 50% -10%,rgba(99,102,241,.2),transparent);--card:rgba(255,255,255,.065);--border:rgba(255,255,255,.15);--divider:rgba(255,255,255,.12);--text:#f1f1f7;--text-2:#d2d2df;--text-3:#adadbf;--warn:#fb923c;--warn-bg:rgba(251,146,60,.1);--warn-border:rgba(251,146,60,.28);--bar-track:rgba(255,255,255,.13);--row-hover:rgba(255,255,255,.06);--tile-shadow:inset 0 1px 0 rgba(255,255,255,.06);--ring-track:#4b4b63;--bar:#8b8bfa}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;font:15px/1.5 system-ui,-apple-system,sans-serif;color:var(--text);background:var(--surface-glow),var(--surface);background-repeat:no-repeat}
::selection{background:rgba(124,58,237,.3)}
button,input{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.wrap{max-width:1200px;min-height:100vh;margin:0 auto;padding:28px 24px 64px;display:flex;flex-direction:column}
header{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:24px}
header h1{font-size:20px;font-weight:700;letter-spacing:-.02em;margin:0;margin-right:auto}
.brand{display:flex;align-items:center;gap:10px}
.btn{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--border);background:var(--card);border-radius:8px;padding:7px 14px;cursor:pointer;font-size:13px;font-weight:500}
.btn:hover{background:var(--row-hover)}
.btn:disabled{cursor:progress;opacity:.75}
.btn svg{width:14px;height:14px;flex-shrink:0}
.btn.primary{background:linear-gradient(90deg,var(--accent-from),var(--accent-to)) border-box;border-color:transparent;color:#fff}
.btn.primary:hover{filter:brightness(1.08)}
.btn.danger{color:var(--warn);background:var(--warn-bg);border-color:var(--warn-border)}
.spinner{display:none;width:13px;height:13px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:spin .7s linear infinite}
.btn.is-loading .spinner{display:block}
.btn.is-loading .icon{display:none}
@keyframes spin{to{transform:rotate(360deg)}}
@media (prefers-reduced-motion:reduce){.spinner{animation-duration:2.4s}}
.updated{font-size:12px;color:var(--text-3);font-variant-numeric:tabular-nums}
.segmented{display:inline-flex;padding:3px;border:1px solid var(--border);border-radius:999px;background:var(--card)}
.segmented button{border:0;background:none;border-radius:999px;padding:5px 12px;font-size:13px;color:var(--text-2);cursor:pointer}
.segmented button[aria-pressed=true]{background:var(--accent);color:#fff}
.card{background:var(--card);border:1px solid var(--border);border-radius:14px;box-shadow:var(--tile-shadow)}
.login{margin:auto 0;padding:40px}
.login h2{font-size:24px;margin:0 0 6px;letter-spacing:-.02em}
.login p{margin:0 0 22px;color:var(--text-3);font-size:14px}
.login form{display:flex;gap:10px}
.login .btn{padding:12px 24px;font-size:15px}
.login input{flex:1;min-width:0;border:1px solid var(--border);background:transparent;border-radius:8px;padding:12px 14px;font-size:15px}
.error{color:var(--warn);font-size:13px;margin-top:10px}
.error:empty{display:none}
.stats{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.stat{text-align:left;padding:14px 16px;cursor:pointer;border-radius:14px}
.stat:hover{border-color:var(--accent)}
.stat[aria-selected=true]{border-color:var(--accent);box-shadow:0 0 0 1px var(--accent),var(--tile-shadow)}
.stat .label{font-size:13px;color:var(--text-2)}
.stat .value{display:block;font-size:26px;font-weight:700;letter-spacing:-.02em;font-variant-numeric:tabular-nums;margin:2px 0}
.stat .helper{font-size:12px;color:var(--text-3)}
.main-chart{margin-top:12px;padding:18px}
.sections{display:flex;gap:4px;border-bottom:1px solid var(--divider);margin:28px 0 16px;overflow-x:auto}
.sections button,.tabs button{border:0;background:none;padding:10px 14px;font-size:14px;font-weight:500;color:var(--text-3);cursor:pointer;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.sections button[aria-selected=true],.tabs button[aria-selected=true]{color:var(--text);border-bottom-color:var(--accent)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}
.chart-card{padding:16px 18px;min-width:0}
.chart-card.wide{grid-column:span 2}
.chart-card.full{grid-column:1/-1}
.chart-card h3{font-size:14px;font-weight:600;margin:0;letter-spacing:-.01em}
.chart-card .note{font-size:12px;color:var(--text-3);margin:2px 0 14px}
.chart-head{display:flex;justify-content:space-between;align-items:baseline;gap:12px;margin-bottom:12px;font-size:13px;color:var(--text-2)}
.vbars{position:relative;display:flex;align-items:flex-end;gap:4px;height:150px}
.vbar{flex:1;min-width:0;height:100%;display:flex;flex-direction:column;justify-content:flex-end;align-items:stretch}
.vbar .stack{display:flex;flex-direction:column-reverse;border-radius:3px 3px 0 0;overflow:hidden}
.vbar .stack i{display:block}
.vbar .top{font-size:11px;color:var(--text-3);text-align:center;font-variant-numeric:tabular-nums;margin-bottom:3px}
.vbars .avg{position:absolute;left:0;right:0;border-top:1px dashed var(--text-3);pointer-events:none}
.xlabels{display:flex;gap:4px;margin-top:6px}
.xlabels span{flex:1;min-width:0;font-size:11px;color:var(--text-3);text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.axis{display:flex;justify-content:space-between;font-size:12px;color:var(--text-3);margin-top:6px}
.hbars{display:grid;gap:8px}
.hbar{display:grid;grid-template-columns:minmax(80px,40%) 1fr auto;align-items:center;gap:10px;font-size:13px}
.hbar .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-2)}
.hbar .track{height:8px;border-radius:999px;background:var(--bar-track);overflow:hidden;display:flex}
.hbar .track i{display:block;height:100%}
.hbar .num{font-variant-numeric:tabular-nums;color:var(--text-3);font-size:12px;min-width:36px;text-align:right}
.donut-body{display:flex;align-items:center;gap:16px}
.donut-wrap{position:relative;flex-shrink:0}
.donut{display:block;width:96px;height:96px;transform:rotate(-90deg)}
.donut-track{fill:none;stroke:var(--bar-track);stroke-width:5}
.donut-center{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.1;pointer-events:none}
.donut-total{font-size:15px;font-weight:700;font-variant-numeric:tabular-nums}
.donut-center small{font-size:11px;color:var(--text-3)}
.legend{list-style:none;margin:0;padding:0;font-size:12px;display:grid;gap:5px;min-width:0;flex:1}
.legend li{display:flex;align-items:center;gap:7px}
.swatch{width:8px;height:8px;border-radius:2px;flex-shrink:0;display:inline-block}
.legend .name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text-2)}
.legend .pct{margin-left:auto;font-variant-numeric:tabular-nums;color:var(--text-3)}
.keys{display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--text-2);margin-bottom:10px}
.keys span{display:inline-flex;align-items:center;gap:6px}
.funnel{display:grid;gap:12px}
.funnel-row{display:grid;grid-template-columns:140px 1fr 90px;gap:12px;align-items:center;font-size:13px}
.funnel-row .track{height:14px;border-radius:999px;background:var(--bar-track);overflow:hidden;display:flex}
.funnel-row .track i{display:block;height:100%}
.funnel-row .rate{font-variant-numeric:tabular-nums;text-align:right;color:var(--text-2)}
.heat{width:100%;border-collapse:collapse;font-size:12px}
.heat th{font-weight:500;color:var(--text-3);text-align:left;padding:6px 8px}
.heat td{padding:6px 8px;font-variant-numeric:tabular-nums;border-top:1px solid var(--divider)}
.heat td.cell{text-align:center;border-radius:4px}
.muted{font-size:12px;color:var(--text-3);padding:24px 0;text-align:center}
.tables{padding:0}
.tabs{display:flex;gap:4px;border-bottom:1px solid var(--divider);overflow-x:auto}
.tabs button{font-size:13px}
.panel .note{font-size:13px;color:var(--text-3);padding:12px 18px 0;margin:0}
table.rows{width:100%;border-collapse:collapse;font-size:13px}
table.rows th{font-weight:500;color:var(--text-3);text-align:left;padding:10px 18px;border-bottom:1px solid var(--divider)}
table.rows td{padding:9px 18px;border-bottom:1px solid var(--divider)}
table.rows tr:last-child td{border-bottom:0}
table.rows tbody tr:hover{background:var(--row-hover)}
.num{text-align:right;font-variant-numeric:tabular-nums}
.empty{padding:36px 18px;text-align:center;color:var(--text-3);font-size:13px}
.empty strong{display:block;color:var(--text-2);font-size:15px;margin-bottom:4px}
.danger-zone{margin-top:28px;padding:18px;display:flex;align-items:center;gap:16px;border-color:var(--warn-border)}
.danger-zone div{margin-right:auto}
.danger-zone h3{margin:0;font-size:15px}
.danger-zone p{margin:2px 0 0;font-size:13px;color:var(--text-3)}
/* Motion */
:root{--ease:cubic-bezier(.2,.7,.2,1);--popover:#fff;--lift:0 14px 34px -16px rgba(79,70,229,.35)}
@media (prefers-color-scheme:dark){:root{--popover:#23232d;--lift:0 14px 34px -14px rgba(99,102,241,.45)}}
body{overflow-x:clip}
header{position:sticky;top:0;z-index:5;margin:-28px calc(50% - 50vw) 20px;padding:16px max(24px,calc(50vw - 576px));border-bottom:1px solid transparent;transition:background .2s,border-color .2s}
header.is-stuck{background:color-mix(in srgb,var(--surface) 82%,transparent);border-bottom-color:var(--divider);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
.card{transition:border-color .18s,box-shadow .2s var(--ease),transform .2s var(--ease)}
.chart-card:hover,.stat:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--accent) 45%,var(--border));box-shadow:var(--lift)}
.chart-card.tables:hover{transform:none}
.btn{transition:background .15s,border-color .15s,transform .12s var(--ease),filter .15s}
.btn:active{transform:scale(.97)}
.segmented button{transition:background .2s var(--ease),color .2s}
.sections button,.tabs button{transition:color .15s}
.sections button:hover,.tabs button:hover{color:var(--text-2)}
.sections{position:relative}
.sections button[aria-selected=true]{border-bottom-color:transparent}
.sections .indicator{position:absolute;bottom:0;left:0;height:2px;border-radius:2px;background:linear-gradient(90deg,var(--accent-from),var(--accent-to));transition:transform .35s var(--ease),width .35s var(--ease)}
@keyframes rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes grow-y{from{transform:scaleY(0)}}
@keyframes reveal-x{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0 0 0 0)}}
@keyframes draw{to{stroke-dashoffset:0}}
@keyframes shimmer{to{background-position:-200% 0}}
.login,.grid>*,.stats>*{animation:rise .45s var(--ease) backwards;animation-delay:calc(var(--i,0)*45ms)}
.vbar .stack{transform-origin:bottom;animation:grow-y .6s var(--ease) backwards;animation-delay:calc(120ms + var(--i,0)*14ms);transition:filter .15s,opacity .15s}
.vbars:hover .vbar .stack{opacity:.5}
.vbars .vbar:hover .stack{opacity:1;filter:brightness(1.15)}
.hbar .track,.funnel-row .track{animation:reveal-x .7s var(--ease) backwards;animation-delay:calc(120ms + var(--i,0)*35ms)}
.hbar,.funnel-row{transition:opacity .15s}
.hbars:hover .hbar,.funnel:hover .funnel-row{opacity:.55}
.hbars .hbar:hover,.funnel .funnel-row:hover{opacity:1}
.hbar:hover .name{color:var(--text)}
.donut .slice{transition:stroke-dasharray .9s var(--ease),opacity .15s}
.legend li{transition:opacity .15s;cursor:default}
.donut-body:hover .legend li{opacity:.55}
.donut-body .legend li:hover{opacity:1}
.stat{position:relative;overflow:hidden}
.spark{position:absolute;right:14px;bottom:12px;width:84px;height:30px;opacity:.9;pointer-events:none}
.spark path.line{fill:none;stroke:var(--accent);stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1;stroke-dashoffset:1;animation:draw 1s var(--ease) .25s forwards}
.spark path.area{fill:var(--accent);opacity:.12}
.heat td.cell{transition:transform .15s var(--ease)}
.heat td.cell:hover{transform:scale(1.04)}
#dashboard{transition:opacity .2s}
#dashboard.is-busy .stats,#dashboard.is-busy .main-chart,#dashboard.is-busy #section{opacity:.55;transition:opacity .2s}
.skeleton{display:block;border-radius:6px;background:linear-gradient(90deg,var(--bar-track) 25%,color-mix(in srgb,var(--bar-track) 40%,transparent) 50%,var(--bar-track) 75%);background-size:200% 100%;animation:shimmer 1.3s linear infinite}
#tip{position:fixed;z-index:20;pointer-events:none;padding:6px 10px;border-radius:8px;font-size:12px;background:var(--popover);color:var(--text);border:1px solid var(--border);box-shadow:0 8px 24px rgba(0,0,0,.25);opacity:0;transform:translate(-50%,calc(-100% - 6px)) translateY(4px);transition:opacity .12s,transform .12s var(--ease);white-space:nowrap;font-variant-numeric:tabular-nums}
#tip.is-shown{opacity:1;transform:translate(-50%,calc(-100% - 6px))}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;animation-delay:0ms!important;transition-duration:.01ms!important}.spark path.line{stroke-dashoffset:0}}
[hidden]{display:none!important}
@media (max-width:1000px){.grid{grid-template-columns:repeat(2,1fr)}.chart-card.wide{grid-column:1/-1}}
@media (max-width:700px){.stats{grid-template-columns:repeat(2,1fr)}.grid{grid-template-columns:1fr}.danger-zone{flex-direction:column;align-items:flex-start}.funnel-row{grid-template-columns:90px 1fr 70px}.spark{display:none}header{position:static}}
</style></head><body><div class="wrap">
<header>
  <div class="brand">
    <svg width="28" height="28" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="ring" x1=".1" y1="0" x2=".95" y2="1"><stop offset="0" stop-color="#7c3aed"/><stop offset="1" stop-color="#0279be"/></linearGradient></defs><circle cx="32" cy="32" r="22" fill="none" stroke="var(--ring-track)" stroke-width="9"/><path d="M 32 10 A 22 22 0 1 1 13.4 43" fill="none" stroke="url(#ring)" stroke-width="9" stroke-linecap="round"/><line x1="32" y1="32" x2="32" y2="19" stroke="#818cf8" stroke-width="6" stroke-linecap="round"/><line x1="32" y1="32" x2="41" y2="37" stroke="#818cf8" stroke-width="6" stroke-linecap="round"/></svg>
  </div>
  <h1>TabStyr usage</h1>
  <div class="segmented" id="range" role="group" aria-label="Time range" hidden>
    <button type="button" data-days="7">7 days</button><button type="button" data-days="30">30 days</button><button type="button" data-days="90">90 days</button>
  </div>
  <span class="updated" id="updated" aria-live="polite" hidden></span>
  <button class="btn" id="refresh" type="button" hidden><span class="spinner" aria-hidden="true"></span><svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-2.6-6.4M21 4v5h-5"/></svg><span>Refresh</span></button>
  <button class="btn" id="sign-out" type="button" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H3"/></svg><span>Sign out</span></button>
</header>

<section class="card login" id="login">
  <h2>Open the stats</h2>
  <p>Enter the admin token you saved with wrangler secret put.</p>
  <form id="login-form"><input id="token" type="password" placeholder="Admin token" autocomplete="current-password" aria-label="Admin token" required><button class="btn primary" type="submit">Open</button></form>
  <div class="error" id="login-error" role="alert"></div>
</section>

<main id="dashboard" hidden>
  <div class="stats" role="tablist" aria-label="Key numbers" id="stats"></div>
  <section class="card main-chart" id="main-chart"></section>
  <nav class="sections" role="tablist" aria-label="Report sections" id="sections"></nav>
  <div id="section"></div>
  <section class="card danger-zone">
    <div><h3>Wipe all stats</h3><p>Deletes every stored event for every user. This can't be undone.</p></div>
    <button class="btn danger" id="wipe" type="button">Wipe all stats</button>
  </section>
</main>
</div>
<div id="tip" role="tooltip"></div>
<script>
const VIEWS=['overview','daily','breakdown','settings','funnels','attention','load','retention','repeated','features','errors'];
const PALETTE=['#8b8bfa','#7dd3fc','#c4b5fd','#34d399','#f472b6','#fbbf24','#94a3b8'];
const SURFACE_COLORS={dashboard:'#8b8bfa',popup:'#7dd3fc',sidepanel:'#c4b5fd'};
const STEP_COLORS={done:'#34d399',cancel:'#fbbf24',fail:'#f472b6'};
const ORDERS={
  ms:['<1s','1-3s','3-10s','10-30s','30-60s','1-3m','3m+'],
  days:['0','1-7','8-30','31-60','61-90'],
  count:['0','1-2','3-5','6-10','11-20','21+'],
  scroll:['25','50','75','100'],
  viewport:['xs','sm','md','lg'],
  focus:['10-30','35-50','55-70','75-90'],
  backup:['off','weekly','biweekly','monthly']
};
const WEEKDAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const METRICS=[
  {key:'users',label:'Active users',helper:function(o){return formatNumber(o.new_users)+' new'}},
  {key:'new_users',label:'New users',helper:function(o){return percent(o.new_users,o.users)+' of active users'}},
  {key:'opens',label:'App opens',helper:function(o){return ratio(o.opens,o.users)+' per user'}},
  {key:'sessions',label:'Sessions',helper:function(o){return ratio(o.sessions,o.users)+' per user'}},
  {key:'clicks',label:'Clicks',helper:function(o){return ratio(o.clicks,o.opens)+' per open'}},
  {key:'errors',label:'Errors',helper:function(o){return ratio(o.errors*100,o.opens)+' per 100 opens'}},
  {key:'rage_clicks',label:'Rage clicks',helper:function(o){return ratio(o.rage_clicks*100,o.clicks)+' per 100 clicks'}},
  {key:'dead_clicks',label:'Dead clicks',helper:function(o){return ratio(o.dead_clicks*100,o.clicks)+' per 100 clicks'}}
];
const SECTIONS=[
  {key:'overview',label:'Overview'},{key:'engagement',label:'Engagement'},{key:'features',label:'Features'},{key:'flows',label:'Flows'},
  {key:'speed',label:'Speed and errors'},{key:'audience',label:'Audience'},{key:'settings',label:'Settings'},{key:'tables',label:'Tables'}
];
const SETTINGS=[
  {key:'theme',label:'Theme'},{key:'stale',label:'Stale tab after (days)',order:'days'},{key:'focus',label:'Focus target %',order:'focus'},
  {key:'backup',label:'Scheduled backup',order:'backup'},{key:'categories',label:'Custom categories',order:'count'},{key:'excluded',label:'Excluded sites',order:'count'},
  {key:'budgets',label:'Category budgets',order:'count'},{key:'audio',label:'Count audio tabs'},{key:'notify',label:'Notifications'},
  {key:'page_toast',label:'Alerts on the page'},{key:'paused',label:'Tracking paused'}
];
const TABLES=[
  {view:'features',label:'Features',note:'Which marked buttons people click, per surface.'},
  {view:'funnels',label:'Flows',note:'Steps of flows like export, restore and wipe.'},
  {view:'attention',label:'Attention',note:'How long people hover or look at marked tiles.'},
  {view:'repeated',label:'Repeated clicks',note:'Rage clicks (3 fast clicks) and clicks on things that do nothing.'},
  {view:'errors',label:'Errors',note:'Error codes by version and browser.'},
  {view:'load',label:'Load',note:'How fast pages open, by how much history people have.'},
  {view:'retention',label:'Retention',note:'People by first day, and how many came back after 1 and 7 days.'}
];
const COLUMN_LABELS={element:'Element',surface:'Surface',clicks:'Clicks',users:'Users',event:'Event',time:'Time',total:'Total',flow:'Flow',step:'Step',code:'Code',v:'Version',browser:'Browser',history:'History',load:'Load time',cohort:'First day',day1:'Back day 1',day7:'Back day 7'};
const state={token:sessionStorage.getItem('token')||'',days:Number(sessionStorage.getItem('days'))||30,metric:'users',section:'overview',table:'features',data:{}};

const byId=function(id){return document.getElementById(id)};
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const formatNumber=function(value){return Number(value||0).toLocaleString('en-US')};
const ratio=function(top,bottom){return bottom?(top/bottom).toFixed(1):'0'};
const percent=function(top,bottom){return bottom?Math.round(top/bottom*100)+'%':'0%'};
const pretty=function(text){return String(text).replace(/_/g,' ')};
const sum=function(list,pick){return list.reduce(function(total,item){return total+Number(pick(item)||0)},0)};

function el(tag,attrs,children){
  const node=document.createElement(tag);
  for(const key in attrs||{}){if(key==='text')node.textContent=attrs[key];else node.setAttribute(key,attrs[key])}
  for(const child of children||[])if(child)node.append(child);
  return node;
}
function swatch(color){const node=el('span',{class:'swatch'});node.style.background=color;return node}
function muted(text){return el('div',{class:'muted',text:text})}
function card(title,note,body,size){
  return el('section',{class:'card chart-card'+(size?' '+size:'')},[el('h3',{text:title}),el('p',{class:'note',text:note}),body]);
}
function dimension(key,order){
  const rows=(state.data.breakdown||[]).filter(function(row){return row.dimension===key&&row.value!=null});
  const items=rows.map(function(row){return {name:String(row.value),value:Number(row.total||0),users:Number(row.users||0)}});
  if(order)items.sort(function(a,b){return order.indexOf(a.name)-order.indexOf(b.name)});
  else items.sort(function(a,b){return b.value-a.value});
  return items;
}

// Charts
function vbars(items,options){
  options=options||{};
  if(!items.length||!sum(items,function(item){return item.value}))return muted('No data yet');
  const max=Math.max(1,...items.map(function(item){return item.value}));
  const wrap=el('div',{class:'vbars'});
  for(const [index,item] of items.entries()){
    const stack=el('div',{class:'stack'});
    const segments=item.segments||[{value:item.value,color:options.color||'var(--bar)'}];
    for(const segment of segments){const piece=el('i');piece.style.height=(segment.value/max*(options.labels?128:146))+'px';piece.style.background=segment.color;stack.append(piece)}
    const column=el('div',{class:'vbar','data-tip':item.name+': '+formatNumber(item.value)},[options.labels?el('span',{class:'top',text:formatNumber(item.value)}):null,stack]);
    column.style.setProperty('--i',index);
    wrap.append(column);
  }
  if(options.average){
    const average=sum(items,function(item){return item.value})/items.length;
    const line=el('div',{class:'avg'});line.style.bottom=(average/max*146)+'px';wrap.append(line);
  }
  const box=el('div',{},[wrap]);
  if(options.labels)box.append(el('div',{class:'xlabels'},items.map(function(item){return el('span',{text:item.label||item.name})})));
  else if(items.length)box.append(el('div',{class:'axis'},[el('span',{text:items[0].name}),el('span',{text:items[items.length-1].name})]));
  return box;
}
function keys(series){return el('div',{class:'keys'},series.map(function(item){return el('span',{},[swatch(item.color),document.createTextNode(item.name)])}))}
function hbars(items,options){
  options=options||{};
  if(!items.length)return muted(options.empty||'No data yet');
  const max=options.max||Math.max(1,...items.map(function(item){return item.value}));
  return el('div',{class:'hbars'},items.slice(0,options.limit||10).map(function(item,index){
    const track=el('span',{class:'track'});
    const segments=item.segments||[{value:item.value,color:options.color||'linear-gradient(90deg,var(--accent-from),var(--accent-to))'}];
    for(const segment of segments){const piece=el('i');piece.style.width=(segment.value/max*100)+'%';piece.style.background=segment.color;track.append(piece)}
    const row=el('div',{class:'hbar','data-tip':pretty(item.name)+': '+(item.text||formatNumber(item.value))},[el('span',{class:'name',text:pretty(item.name)}),track,el('span',{class:'num',text:item.text||formatNumber(item.value)})]);
    row.style.setProperty('--i',index);
    return row;
  }));
}
function donut(items,unit,measure){
  measure=measure||'value';
  const sorted=items.slice().sort(function(a,b){return b[measure]-a[measure]});
  const slices=sorted.slice(0,5).map(function(item){return {name:item.name,value:item[measure]}});
  const rest=sum(sorted.slice(5),function(item){return item[measure]});
  if(rest)slices.push({name:'other',value:rest});
  const total=sum(slices,function(item){return item.value});
  if(!total)return muted('No data yet');
  const ns='http://www.w3.org/2000/svg';
  const circle=function(attrs){const node=document.createElementNS(ns,'circle');for(const key in attrs)node.setAttribute(key,attrs[key]);return node};
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','donut');svg.setAttribute('viewBox','0 0 42 42');svg.setAttribute('aria-hidden','true');
  svg.append(circle({class:'donut-track',cx:21,cy:21,r:15.9155}));
  const gap=slices.length>1?.8:0;
  let offset=0;
  const arcs=slices.map(function(item,index){
    const share=item.value/total*100;
    const arc=circle({class:'slice',cx:21,cy:21,r:15.9155,fill:'none',stroke:PALETTE[index%PALETTE.length],'stroke-width':5,'stroke-dashoffset':-offset,'data-dash':Math.max(share-gap,.1)+' '+(100-share+gap),'data-tip':pretty(item.name)+': '+formatNumber(item.value)+' ('+percent(item.value,total)+')'});
    arc.style.strokeDasharray='0 100';
    offset+=share;
    svg.append(arc);
    return arc;
  });
  const focus=function(index){arcs.forEach(function(arc,arcIndex){arc.style.opacity=index===null||arcIndex===index?'':'.25'})};
  return el('div',{class:'donut-body'},[
    el('div',{class:'donut-wrap'},[svg,el('div',{class:'donut-center'},[el('span',{class:'donut-total',text:formatNumber(total)}),el('small',{text:unit})])]),
    el('ul',{class:'legend'},slices.map(function(item,index){
      const row=el('li',{},[swatch(PALETTE[index%PALETTE.length]),el('span',{class:'name',text:pretty(item.name)}),el('span',{class:'pct',text:percent(item.value,total)})]);
      row.onmouseenter=function(){focus(index)};row.onmouseleave=function(){focus(null)};
      return row;
    }))
  ]);
}
function timeSeries(key,color){
  const points=(state.data.daily||[]).map(function(row){return {name:row.day,value:Number(row[key]||0)}});
  if(points.length<4)return muted(points.length?'The chart shows once there are 4 days of data.':'No data yet');
  return vbars(points,{average:true,color:color});
}
function stackedSeries(series){
  const rows=state.data.daily||[];
  if(rows.length<4)return muted(rows.length?'The chart shows once there are 4 days of data.':'No data yet');
  const items=rows.map(function(row){
    const segments=series.map(function(item){return {value:Number(item.pick(row)||0),color:item.color}});
    return {name:row.day,value:sum(segments,function(segment){return segment.value}),segments:segments};
  });
  return el('div',{},[keys(series),vbars(items)]);
}

// Header numbers and main chart
function countUp(node,target){
  if(reduceMotion.matches||!target){node.textContent=formatNumber(target);return}
  const startedAt=performance.now();
  const step=function(now){
    const progress=Math.min(1,(now-startedAt)/700);
    node.textContent=formatNumber(Math.round(target*(1-Math.pow(1-progress,3))));
    if(progress<1)requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function sparkline(key){
  const points=(state.data.daily||[]).map(function(row){return Number(row[key]||0)});
  if(points.length<4)return null;
  const max=Math.max(1,...points);
  const coords=points.map(function(value,index){return (index/(points.length-1)*84).toFixed(1)+' '+(28-value/max*26).toFixed(1)});
  const ns='http://www.w3.org/2000/svg';
  const svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class','spark');svg.setAttribute('viewBox','0 0 84 30');svg.setAttribute('aria-hidden','true');
  const area=document.createElementNS(ns,'path');area.setAttribute('class','area');area.setAttribute('d','M0 30L'+coords.join('L')+'L84 30Z');
  const line=document.createElementNS(ns,'path');line.setAttribute('class','line');line.setAttribute('pathLength','1');line.setAttribute('d','M'+coords.join('L'));
  svg.append(area,line);
  return svg;
}
function renderStats(){
  const overview=state.data.overview;
  byId('stats').replaceChildren(...METRICS.map(function(metric,index){
    const value=el('span',{class:'value',text:'0'});
    const tile=el('button',{class:'card stat',type:'button',role:'tab','aria-selected':String(metric.key===state.metric)},[
      el('span',{class:'label',text:metric.label}),value,el('span',{class:'helper',text:metric.helper(overview)}),sparkline(metric.key)
    ]);
    tile.style.setProperty('--i',index);
    countUp(value,overview[metric.key]);
    tile.onclick=function(){
      state.metric=metric.key;
      for(const other of byId('stats').children)other.setAttribute('aria-selected',String(other===tile));
      renderMainChart();
    };
    return tile;
  }));
}
function renderSkeleton(){
  const block=function(width,height){const node=el('span',{class:'skeleton'});node.style.width=width;node.style.height=height+'px';return node};
  byId('stats').replaceChildren(...METRICS.map(function(){return el('div',{class:'card stat'},[block('55%',12),el('div',{style:'margin:10px 0 8px'},[block('40%',24)]),block('70%',10)])}));
  byId('main-chart').replaceChildren(block('100%',170));
}
function renderMainChart(){
  const metric=METRICS.find(function(item){return item.key===state.metric});
  const points=(state.data.daily||[]).map(function(row){return Number(row[metric.key]||0)});
  const average=points.length?sum(points,function(value){return value})/points.length:0;
  byId('main-chart').replaceChildren(
    el('div',{class:'chart-head'},[el('span',{text:metric.label+' per day'}),el('span',{text:'Average '+average.toFixed(1)})]),
    timeSeries(metric.key)
  );
}

// Sections
const RENDERERS={
  overview:function(){
    const overview=state.data.overview;
    return [
      card('App opens per day by surface','Where people open TabStyr each day.',stackedSeries([
        {name:'dashboard',color:SURFACE_COLORS.dashboard,pick:function(row){return row.opens_dashboard}},
        {name:'popup',color:SURFACE_COLORS.popup,pick:function(row){return row.opens_popup}},
        {name:'side panel',color:SURFACE_COLORS.sidepanel,pick:function(row){return row.opens_sidepanel}}
      ]),'wide'),
      card('New and returning users','Share of active users in this range.',donut([{name:'returning',value:Math.max(0,overview.users-overview.new_users)},{name:'new',value:overview.new_users}],'users')),
      card('New and returning users per day','People on their first day, and people who came back.',stackedSeries([
        {name:'returning',color:'#8b8bfa',pick:function(row){return row.users-row.new_users}},
        {name:'new',color:'#34d399',pick:function(row){return row.new_users}}
      ]),'wide'),
      card('Event types','Every recorded event, by type.',donut(dimension('event'),'events')),
      card('Opens by weekday','Which days people open TabStyr.',vbars(WEEKDAYS.map(function(day,index){const found=dimension('weekday').find(function(item){return item.name===String(index)});return {name:day,value:found?found.value:0}}),{labels:true,average:true})),
      card('Clicks per day','All tracked clicks.',timeSeries('clicks','#7dd3fc'),'wide')
    ];
  },
  engagement:function(){
    const retention=state.data.retention||[];
    return [
      card('Session length','How long a page stays open.',vbars(dimension('session',ORDERS.ms),{labels:true})),
      card('Scroll depth','How far down people scroll, in percent.',vbars(dimension('scroll',ORDERS.scroll).map(function(item){return {name:item.name+'%',value:item.value}}),{labels:true})),
      card('Time to first action','Time from opening a page to the first click.',vbars(dimension('first_after',ORDERS.ms),{labels:true})),
      card('First thing people click','The first click after a page opens.',hbars(dimension('first_id'))),
      card('History size at open','How many days of data people have.',vbars(dimension('history',ORDERS.days).map(function(item){return {name:item.name+' d',value:item.value}}),{labels:true})),
      card('Sessions per day','Pages opened and closed.',timeSeries('sessions','#c4b5fd')),
      card('Retention','Share of each first-day group that came back after 1 and 7 days.',retentionTable(retention),'full')
    ];
  },
  features:function(){
    const features=state.data.features||[];
    const byElement={};
    for(const row of features){
      const item=byElement[row.element]||(byElement[row.element]={name:row.element,value:0,segments:{}});
      item.value+=row.clicks;item.segments[row.surface]=(item.segments[row.surface]||0)+row.clicks;
    }
    const elements=Object.values(byElement).sort(function(a,b){return b.value-a.value}).map(function(item){
      return {name:item.name,value:item.value,segments:Object.keys(SURFACE_COLORS).map(function(surface){return {value:item.segments[surface]||0,color:SURFACE_COLORS[surface]}})};
    });
    const attention=state.data.attention||[];
    const attentionFor=function(event){
      const totals={};
      for(const row of attention)if(row.event===event)totals[row.element]=(totals[row.element]||0)+row.total;
      return Object.keys(totals).map(function(name){return {name:name,value:totals[name]}}).sort(function(a,b){return b.value-a.value});
    };
    const repeated=state.data.repeated||[];
    const repeatedFor=function(event){return repeated.filter(function(row){return row.event===event}).map(function(row){return {name:row.element,value:row.total}})};
    return [
      card('Most clicked','Top buttons, split by surface.',el('div',{},[keys([{name:'dashboard',color:SURFACE_COLORS.dashboard},{name:'popup',color:SURFACE_COLORS.popup},{name:'side panel',color:SURFACE_COLORS.sidepanel}]),hbars(elements,{limit:15})]),'wide'),
      card('Clicks by surface','Which page people click on.',donut(dimension('surface'),'clicks')),
      card('Most hovered','How often people rest the pointer on a tile.',hbars(attentionFor('hover'))),
      card('Most viewed tiles','How often a tile is on screen for 1 second or more.',hbars(attentionFor('view'))),
      card('Users per feature','How many people used each button.',hbars(features.slice().sort(function(a,b){return b.users-a.users}).map(function(row){return {name:row.element+' · '+row.surface,value:row.users}}))),
      card('Rage clicks','3 fast clicks on the same thing. Often a sign that it feels broken.',hbars(repeatedFor('rage_click'),{empty:'No rage clicks'})),
      card('Dead clicks','Clicks on things that do nothing.',hbars(repeatedFor('dead_click'),{empty:'No dead clicks'})),
      card('Rage clicks per day','',timeSeries('rage_clicks','#f472b6'))
    ];
  },
  flows:function(){
    const funnels=state.data.funnels||[];
    const flows={};
    for(const row of funnels){(flows[row.flow]||(flows[row.flow]={}))[row.step]=row.total}
    const names=Object.keys(flows).sort(function(a,b){return (flows[b].start||0)-(flows[a].start||0)});
    const rows=names.map(function(name,index){
      const steps=flows[name];const started=steps.start||0;const done=steps.done||0;const cancel=steps.cancel||0;const fail=steps.fail||0;
      const base=Math.max(started,done+cancel+fail,1);
      const track=el('span',{class:'track'});
      for(const [value,color] of [[done,STEP_COLORS.done],[cancel,STEP_COLORS.cancel],[fail,STEP_COLORS.fail]]){const piece=el('i');piece.style.width=(value/base*100)+'%';piece.style.background=color;track.append(piece)}
      const row=el('div',{class:'funnel-row','data-tip':pretty(name)+': '+started+' started, '+done+' done, '+cancel+' cancelled, '+fail+' failed'},[el('span',{class:'name',text:pretty(name)}),track,el('span',{class:'rate',text:percent(done,started||done+cancel+fail)+' done'})]);
      row.style.setProperty('--i',index);
      return row;
    });
    const success=names.map(function(name){const steps=flows[name];const finished=(steps.done||0)+(steps.cancel||0)+(steps.fail||0);return {name:name,value:finished?Math.round((steps.done||0)/finished*100):0,text:finished?Math.round((steps.done||0)/finished*100)+'%':'-'}});
    return [
      card('Flow results','Started flows and how they ended. The empty part never finished.',rows.length?el('div',{},[keys([{name:'done',color:STEP_COLORS.done},{name:'cancelled',color:STEP_COLORS.cancel},{name:'failed',color:STEP_COLORS.fail}]),el('div',{class:'funnel'},rows)]):muted('No flows yet'),'full'),
      card('Results across all flows','Every finished flow.',donut(dimension('flow_result'),'flows')),
      card('Most started flows','',hbars(names.map(function(name){return {name:name,value:flows[name].start||0}}),{empty:'No flows yet'})),
      card('Success rate','Done out of all finished.',hbars(success,{empty:'No flows yet',color:STEP_COLORS.done,max:100}))
    ];
  },
  speed:function(){
    const load=state.data.load||[];
    const histories=ORDERS.days.filter(function(day){return load.some(function(row){return row.history===day})});
    const loadColors=['#34d399','#7dd3fc','#8b8bfa','#c4b5fd','#fbbf24','#fb923c','#f472b6'];
    const byHistory=histories.map(function(history){
      const rows=load.filter(function(row){return row.history===history});
      return {name:history+' days',value:sum(rows,function(row){return row.total}),segments:ORDERS.ms.map(function(bucket,index){const found=rows.find(function(row){return row.load===bucket});return {value:found?found.total:0,color:loadColors[index]}})};
    });
    return [
      card('Load time','How long pages take to open.',vbars(dimension('load',ORDERS.ms),{labels:true})),
      card('Load time by history size','More data can make pages slower.',byHistory.length?el('div',{},[keys(ORDERS.ms.slice(0,5).map(function(bucket,index){return {name:bucket,color:loadColors[index]}})),hbars(byHistory)]):muted('No data yet'),'wide'),
      card('Errors per day','',timeSeries('errors','#f472b6'),'wide'),
      card('Errors by type','',donut(dimension('error_code'),'errors')),
      card('Errors by version','',hbars(dimension('error_version'),{empty:'No errors'})),
      card('Errors by browser','',donut(dimension('error_browser'),'errors')),
      card('Dead clicks per day','',timeSeries('dead_clicks','#fbbf24'))
    ];
  },
  audience:function(){
    return [
      card('Browsers','People per browser.',donut(dimension('browser'),'users','users')),
      card('Systems','People per operating system.',donut(dimension('os'),'users','users')),
      card('Window size','People per window width.',donut(dimension('viewport'),'users','users')),
      card('Languages','People per browser language.',donut(dimension('lang'),'users','users')),
      card('Versions','People per extension version.',hbars(dimension('version').map(function(item){return {name:item.name,value:item.users}}))),
      card('Active users per day','',timeSeries('users'))
    ];
  },
  settings:function(){
    const rows=state.data.settings||[];
    if(!rows.length)return [card('Settings','Each person\\u2019s latest settings.',muted('No settings snapshots yet'),'full')];
    return SETTINGS.map(function(setting){
      const items=rows.filter(function(row){return row.setting===setting.key}).map(function(row){return {name:String(row.value),value:row.users}});
      if(setting.order)items.sort(function(a,b){return ORDERS[setting.order].indexOf(a.name)-ORDERS[setting.order].indexOf(b.name)});
      return card(setting.label,'',donut(items,'users'));
    });
  },
  tables:function(){
    const wrap=el('section',{class:'card tables chart-card full'});
    const tabs=el('div',{class:'tabs',role:'tablist','aria-label':'Tables'});
    const panel=el('div',{class:'panel',role:'tabpanel'});
    const show=function(){
      const report=TABLES.find(function(item){return item.view===state.table});
      tabs.replaceChildren(...TABLES.map(function(item){const tab=el('button',{type:'button',role:'tab','aria-selected':String(item.view===state.table),text:item.label});tab.onclick=function(){state.table=item.view;show()};return tab}));
      panel.replaceChildren(el('p',{class:'note',text:report.note}),rowsTable(state.data[report.view]||[]));
    };
    show();wrap.append(tabs,panel);
    return [wrap];
  }
};
function retentionTable(rows){
  if(!rows.length)return muted('No data yet');
  const cell=function(value,users){const share=users?value/users:0;const node=el('td',{class:'cell',text:percent(value,users)});node.style.background='rgba(139,139,250,'+(.08+share*.6)+')';return node};
  return el('table',{class:'heat'},[
    el('thead',{},[el('tr',{},[el('th',{text:'First day'}),el('th',{text:'People'}),el('th',{text:'Back day 1'}),el('th',{text:'Back day 7'})])]),
    el('tbody',{},rows.slice(-14).map(function(row){return el('tr',{},[el('td',{text:row.cohort}),el('td',{text:formatNumber(row.users)}),cell(row.day1,row.users),cell(row.day7,row.users)])}))
  ]);
}
function rowsTable(rows){
  if(!rows.length)return el('div',{class:'empty'},[el('strong',{text:'Nothing here yet'}),document.createTextNode('Rows show up when people use the extension.')]);
  const columns=Object.keys(rows[0]);
  const numeric=columns.filter(function(key){return rows.every(function(row){return typeof row[key]==='number'})});
  return el('table',{class:'rows'},[
    el('thead',{},[el('tr',{},columns.map(function(key){return el('th',{class:numeric.includes(key)?'num':'',text:COLUMN_LABELS[key]||key})}))]),
    el('tbody',{},rows.map(function(row){return el('tr',{},columns.map(function(key){return el('td',{class:numeric.includes(key)?'num':'',text:numeric.includes(key)?formatNumber(row[key]):String(row[key]==null?'':row[key])})}))}))
  ]);
}
function moveIndicator(){
  const tab=byId('sections').querySelector('[aria-selected=true]');
  const indicator=byId('sections').querySelector('.indicator');
  if(!tab||!indicator)return;
  indicator.style.width=tab.offsetWidth+'px';
  indicator.style.transform='translateX('+tab.offsetLeft+'px)';
}
function renderSection(){
  const nav=byId('sections');
  if(!nav.children.length){
    nav.append(...SECTIONS.map(function(section){
      const tab=el('button',{type:'button',role:'tab','data-section':section.key,text:section.label});
      tab.onclick=function(){state.section=section.key;sessionStorage.setItem('section',section.key);renderSection()};
      return tab;
    }),el('span',{class:'indicator','aria-hidden':'true'}));
  }
  for(const tab of nav.querySelectorAll('button'))tab.setAttribute('aria-selected',String(tab.dataset.section===state.section));
  const cards=RENDERERS[state.section]();
  cards.forEach(function(item,index){item.style.setProperty('--i',index)});
  byId('section').replaceChildren(el('div',{class:'grid'},cards));
  requestAnimationFrame(function(){
    moveIndicator();
    for(const arc of document.querySelectorAll('.donut .slice[data-dash]'))arc.style.strokeDasharray=arc.dataset.dash;
  });
}

// Data
async function api(view){
  const response=await fetch('/v1/report?view='+view+'&days='+state.days,{headers:{authorization:'Bearer '+state.token}});
  if(response.status===401){signOut('That token is not right.');throw new Error('unauthorized')}
  if(!response.ok)throw new Error('Error '+response.status);
  return (await response.json()).rows;
}
function signOut(message){
  sessionStorage.removeItem('token');state.token='';
  byId('dashboard').hidden=true;byId('login').hidden=false;
  for(const id of ['range','refresh','sign-out','updated'])byId(id).hidden=true;
  byId('login-error').textContent=message||'';
}
async function load(){
  byId('login').hidden=true;byId('dashboard').hidden=false;
  for(const id of ['range','refresh','sign-out','updated'])byId(id).hidden=false;
  for(const button of byId('range').querySelectorAll('button'))button.setAttribute('aria-pressed',String(Number(button.dataset.days)===state.days));
  const refresh=byId('refresh');
  if(state.data.overview)byId('dashboard').classList.add('is-busy');else renderSkeleton();
  refresh.classList.add('is-loading');refresh.disabled=true;refresh.setAttribute('aria-busy','true');
  try{
    const results=await Promise.all(VIEWS.map(api));
    VIEWS.forEach(function(view,index){state.data[view]=results[index]});
    state.data.overview=results[0][0]||{};
    for(const metric of METRICS)state.data.overview[metric.key]=Number(state.data.overview[metric.key]||0);
    renderStats();renderMainChart();renderSection();
    byId('updated').textContent='Updated '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});
  }catch(error){if(error.message!=='unauthorized')byId('section').replaceChildren(el('div',{class:'empty',text:error.message}))}
  finally{byId('dashboard').classList.remove('is-busy');refresh.classList.remove('is-loading');refresh.disabled=false;refresh.removeAttribute('aria-busy')}
}

byId('login-form').onsubmit=function(event){
  event.preventDefault();
  state.token=byId('token').value.trim();
  sessionStorage.setItem('token',state.token);
  byId('login-error').textContent='';
  load();
};
byId('range').onclick=function(event){
  const days=Number(event.target.dataset&&event.target.dataset.days);
  if(!days)return;
  state.days=days;sessionStorage.setItem('days',String(days));load();
};
byId('refresh').onclick=load;
const tip=byId('tip');
document.addEventListener('pointermove',function(event){
  const target=event.target instanceof Element?event.target.closest('[data-tip]'):null;
  if(!target){tip.classList.remove('is-shown');return}
  tip.textContent=target.getAttribute('data-tip');
  tip.style.left=Math.min(Math.max(event.clientX,tip.offsetWidth/2+8),innerWidth-tip.offsetWidth/2-8)+'px';
  tip.style.top=(event.clientY-8)+'px';
  tip.classList.add('is-shown');
});
addEventListener('scroll',function(){
  tip.classList.remove('is-shown');
  document.querySelector('header').classList.toggle('is-stuck',scrollY>4);
},{passive:true});
addEventListener('resize',moveIndicator);
byId('sign-out').onclick=function(){signOut('')};
byId('wipe').onclick=async function(){
  if(!confirm("Delete every stored usage event for every user? This can't be undone."))return;
  const response=await fetch('/v1/admin/events',{method:'DELETE',headers:{authorization:'Bearer '+state.token}});
  if(response.status===401){signOut('That token is not right.');return}
  if(response.ok)load();
};
state.section=SECTIONS.some(function(section){return section.key===sessionStorage.getItem('section')})?sessionStorage.getItem('section'):'overview';
if(state.token)load();
</script></body></html>`;
