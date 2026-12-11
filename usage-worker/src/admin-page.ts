// A small page that reads the saved reports. The token stays in this browser tab only.
export const ADMIN_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>TabStyr usage</title>
<style>
body{font:14px system-ui,sans-serif;margin:24px;background:#14141a;color:#eee}
input,select,button{font:inherit;padding:6px 10px;margin-right:8px;background:#23232d;color:#eee;border:1px solid #444;border-radius:6px}
table{border-collapse:collapse;margin-top:16px}th,td{border-bottom:1px solid #333;padding:6px 12px;text-align:left}
#message{margin-top:12px;color:#f59e0b}
</style></head><body>
<h1>TabStyr usage</h1>
<input id="token" type="password" placeholder="Admin token">
<select id="view"></select>
<input id="days" type="number" value="30" min="1" max="400" style="width:80px">
<button id="load">Load</button>
<div id="message"></div><table id="table"></table>
<script>
const views=['retention','features','attention','funnels','repeated','errors','load'];
const select=document.getElementById('view');
for(const name of views){const option=document.createElement('option');option.value=name;option.textContent=name;select.append(option)}
const token=document.getElementById('token');token.value=sessionStorage.getItem('token')||'';
document.getElementById('load').onclick=async()=>{
  sessionStorage.setItem('token',token.value);
  const message=document.getElementById('message');const table=document.getElementById('table');
  message.textContent='';table.replaceChildren();
  const response=await fetch('/v1/report?view='+select.value+'&days='+document.getElementById('days').value,{headers:{authorization:'Bearer '+token.value}});
  if(!response.ok){message.textContent='Error '+response.status;return}
  const {rows}=await response.json();
  if(!rows.length){message.textContent='No rows yet.';return}
  const keys=Object.keys(rows[0]);
  const head=table.insertRow();for(const key of keys){const cell=document.createElement('th');cell.textContent=key;head.append(cell)}
  for(const row of rows){const line=table.insertRow();for(const key of keys){line.insertCell().textContent=String(row[key]??'')}}
};
</script></body></html>`;
