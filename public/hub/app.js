(function(){"use strict";
const STILL=/[?&]still=1/.test(location.search);
const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const inr=n=>"₹"+Number(n).toLocaleString("en-IN");
let uid=0;
function ballSVG(){const id="bg"+(++uid),N=34,R=44,ga=Math.PI*(3-Math.sqrt(5));let h="";
  for(let i=0;i<N;i++){const r=R*Math.sqrt((i+.6)/N),th=i*ga,x=50+r*Math.cos(th),y=50+r*Math.sin(th),k=Math.max(.28,Math.sqrt(1-(r/48)**2));
    h+=`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(3.4*k).toFixed(2)}" ry="3.4" transform="rotate(${(th*180/Math.PI).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"/>`}
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><defs><radialGradient id="${id}" cx="36%" cy="30%" r="78%"><stop offset="0" stop-color="#F6FF9C"/><stop offset=".55" stop-color="#DDF33B"/><stop offset="1" stop-color="#9FB312"/></radialGradient></defs><circle cx="50" cy="50" r="48" fill="url(#${id})"/><g fill="#7E8F0B" opacity=".6">${h}</g></svg>`}
function courtSVG(){return `<svg viewBox="-7 -7 58 34" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="position:absolute;inset:0;width:100%;height:100%"><rect x="-7" y="-7" width="58" height="34" fill="#15389C"/><rect width="44" height="20" fill="#1F4FD1"/><rect x="15" width="14" height="20" fill="#2C60E6"/><g fill="none" stroke="#fff" stroke-width=".28"><rect width="44" height="20"/><path d="M15 0V20M29 0V20M0 10H15M29 10H44"/></g><path d="M22 -1V21" stroke="#0A0F1E" stroke-width=".5"/></svg>`}

const I={
 home:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5V21h-6v-6H9v6H3z"/></svg>',
 back:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m15 5-7 7 7 7"/></svg>',
 chev:'<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m9 5 7 7-7 7"/></svg>',
 bell:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>',
 play:'<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>',
 cup:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v2a3 3 0 0 0 3 3M17 6h3v2a3 3 0 0 1-3 3M12 14v4M8 21h8"/></svg>',
 grid:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="5" width="18" height="14"/><path d="M12 5v14M3 12h18"/></svg>',
 user:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
 users:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><circle cx="17" cy="9" r="2.5"/><path d="M16 14a5 5 0 0 1 5.5 5"/></svg>',
 cal:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16"/><path d="M3 10h18M8 3v4M16 3v4"/></svg>',
 today:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2" stroke-linecap="round"/></svg>',
 money:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2.5" y="6" width="19" height="12"/><circle cx="12" cy="12" r="2.5"/></svg>',
 gear:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/></svg>',
 shield:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z"/><path d="m9 12 2 2 4-4"/></svg>',
 info:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/></svg>',
 tick:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
 plus:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
 undo:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg>',
 time:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M9 2h6"/></svg>',
 court:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="5" width="20" height="14"/><path d="M12 5v14M8 5v14M16 5v14"/></svg>',
 video:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m10 9 5 3-5 3z" fill="currentColor"/></svg>',
 key:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M16 7l3 3"/></svg>',
 whistle:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><circle cx="9" cy="14" r="5"/><path d="M13 11h8v4h-5M9 9V5"/></svg>',
 move:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9h14l-4-4M19 15H5l4 4"/></svg>',
 flag:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 21V4h11l-2 4 2 4H5"/></svg>',
 wifi:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M2 8.5a15 15 0 0 1 20 0M5.5 12a10 10 0 0 1 13 0M9 15.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19" r="1" fill="currentColor"/></svg>'
};

/* data */
const FLX=window.__FLX||{};
const P=FLX.P||{
 as:{n:"Aarav Sen",c:"Salt Lake",pl:41,w:31,ti:2,r:"4.21",g:"M"}, km:{n:"Kabir Mehta",c:"New Town",pl:37,w:26,ti:1,r:"4.08",g:"M"},
 vr:{n:"Vikram Rao",c:"Ballygunge",pl:44,w:33,ti:3,r:"4.35",g:"M"}, an:{n:"Arjun Nair",c:"Behala",pl:39,w:27,ti:2,r:"4.16",g:"M"},
 rk:{n:"Riya Kapoor",c:"Alipore",pl:36,w:28,ti:2,r:"4.02",g:"F"}, ab:{n:"Ananya Bose",c:"Salt Lake",pl:33,w:23,ti:2,r:"3.96",g:"F"},
 ts:{n:"Tanvi Shah",c:"Park Street",pl:30,w:19,ti:0,r:"3.88",g:"F"}, mi:{n:"Meera Iyer",c:"Rajarhat",pl:28,w:17,ti:0,r:"3.81",g:"F"},
 rd:{n:"Rohan Das",c:"Dum Dum",pl:35,w:24,ti:1,r:"3.94",g:"M"}, dm:{n:"Dev Malhotra",c:"Howrah",pl:31,w:20,ti:0,r:"3.90",g:"M"},
 sq:{n:"Sana Qureshi",c:"Park Circus",pl:26,w:15,ti:0,r:"3.62",g:"F"}, ir:{n:"Ishita Roy",c:"Tollygunge",pl:32,w:22,ti:1,r:"3.74",g:"F"},
 nb:{n:"Neel Banerjee",c:"Lake Town",pl:40,w:30,ti:2,r:"4.11",g:"M"}, pg:{n:"Pooja Gupta",c:"Bhowanipore",pl:24,w:13,ti:0,r:"3.55",g:"F"},
 aj:{n:"Aditya Jain",c:"Salt Lake",pl:29,w:18,ti:0,r:"3.70",g:"M"}, kp:{n:"Kavya Pillai",c:"New Town",pl:27,w:16,ti:0,r:"3.66",g:"F"}
};
const last=id=>P[id].n.split(" ").slice(-1)[0];
const pair=ids=>ids.map(last).join(" / ");
function avatar(id,cls){const n=P[id].n.split(" ");const bg=["var(--court)","var(--green)","#111"][id.charCodeAt(0)%3];return `<span class="av ${cls||""}" style="background:${bg}">${n[0][0]}${n[1][0]}</span>`}
const T=FLX.T||[
 {id:"kol26",name:"Kolkata Open",yr:2026,status:"live",d:"30",mo:"SEP",dates:"28 Sep to 1 Oct",day:"Day 3 of 4",venue:"Flexon Arena, Salt Lake",courts:4,entries:96,
  cats:["Men's doubles open","Women's doubles","Mixed doubles 3.5","Men's singles"],fmt:"Groups, then knockout"},
 {id:"diwali",name:"Diwali Doubles Bash",yr:2026,status:"upcoming",reg:true,d:"24",mo:"OCT",dates:"24 to 25 Oct",venue:"Flexon Arena, Salt Lake",courts:4,entries:58,cap:80,closes:"18 Oct",
  cats:["Men's doubles 3.5","Women's doubles 3.5","Mixed doubles open","Mixed doubles 3.0"],fmt:"Groups, then knockout",fee:1400,unit:"per pair"},
 {id:"league1",name:"Flexon Team League",yr:2026,status:"upcoming",reg:true,d:"7",mo:"NOV",dates:"7 to 15 Nov",venue:"Flexon Arena, Salt Lake",courts:4,entries:5,cap:8,closes:"25 Oct",
  cats:["Teams of 8 players"],fmt:"Round robin, then playoffs",fee:9600,unit:"per team"},
 {id:"summer",name:"Summer Slam",yr:2026,status:"done",d:"12",mo:"JUN",dates:"12 to 14 Jun",venue:"Flexon Arena, Salt Lake",courts:4,entries:84,
  cats:["Men's doubles open","Women's doubles","Mixed doubles open","Men's singles"],fmt:"Groups, then knockout",
  champs:[["Men's doubles open","vr","an"],["Women's doubles","rk","ab"],["Mixed doubles open","rd","ir"],["Men's singles","nb"]]},
 {id:"inv25",name:"Flexon Invitational",yr:2025,status:"done",d:"5",mo:"DEC",dates:"5 to 7 Dec 2025",venue:"Flexon Arena, Salt Lake",courts:3,entries:64,
  cats:["Men's doubles open","Women's doubles","Mixed doubles open"],fmt:"Groups, then knockout",
  champs:[["Men's doubles open","as","km"],["Women's doubles","rk","ab"],["Mixed doubles open","vr","ir"]]}
];
const tById=id=>T.find(t=>t.id===id);
const SO={type:"sideout",to:11,bo:3,dbl:true}, RS={type:"rally",to:15,bo:1,dbl:false};
const M=FLX.M||[
 {id:"m101",t:"kol26",cat:"Men's doubles open",stage:"Quarter-final 1",court:1,time:"11:00 AM",status:"live",A:["as","km"],B:["vr","an"],fmt:SO,seed:11,g:1,x:22,bias:.47,ref:"S. Ghosh"},
 {id:"m102",t:"kol26",cat:"Women's doubles",stage:"Quarter-final 2",court:2,time:"11:00 AM",status:"live",A:["rk","ab"],B:["ts","mi"],fmt:SO,seed:5,g:0,x:17,bias:.56,ref:"P. Dutta"},
 {id:"m103",t:"kol26",cat:"Men's singles",stage:"Group B",court:3,time:"11:20 AM",status:"live",A:["rd"],B:["dm"],fmt:RS,seed:21,g:0,x:19,bias:.52,ref:"A. Paul"},
 {id:"m104",t:"kol26",cat:"Mixed doubles 3.5",stage:"Group A",court:4,time:"12:30 PM",status:"upcoming",A:["aj","kp"],B:["sq","pg"],fmt:SO,ref:"R. Sarkar"},
 {id:"m105",t:"kol26",cat:"Men's doubles open",stage:"Quarter-final 3",court:1,time:"1:15 PM",status:"upcoming",A:["nb","dm"],B:["rd","aj"],fmt:SO,ref:"S. Ghosh"},
 {id:"m106",t:"kol26",cat:"Women's doubles",stage:"Quarter-final 4",court:2,time:"1:15 PM",status:"upcoming",A:["ir","sq"],B:["kp","pg"],fmt:SO,ref:"P. Dutta"},
 {id:"m107",t:"kol26",cat:"Men's singles",stage:"Group B",court:3,time:"2:00 PM",status:"upcoming",A:["nb"],B:["aj"],fmt:RS,ref:"A. Paul"},
 {id:"m090",t:"kol26",cat:"Mixed doubles 3.5",stage:"Group A",court:4,time:"10:00 AM",status:"done",A:["rd","ir"],B:["aj","kp"],fmt:SO,games:[[11,7],[11,9]],ref:"R. Sarkar"},
 {id:"m091",t:"kol26",cat:"Men's doubles open",stage:"Quarter-final 2",court:1,time:"9:30 AM",status:"done",A:["vr","nb"],B:["dm","aj"],fmt:SO,games:[[11,4],[9,11],[11,8]],ref:"S. Ghosh"},
 {id:"m092",t:"kol26",cat:"Women's doubles",stage:"Quarter-final 1",court:2,time:"9:30 AM",status:"done",A:["ir","ab"],B:["sq","pg"],fmt:SO,games:[[11,6],[11,3]],ref:"P. Dutta"},
 {id:"m093",t:"kol26",cat:"Men's singles",stage:"Group B",court:3,time:"10:15 AM",status:"done",A:["nb"],B:["rd"],fmt:RS,games:[[15,12]],ref:"A. Paul"}
];
const mById=id=>M.find(m=>m.id===id);
const GROUP=[["Das / Roy",2,2,0,4,11,4],["Jain / Pillai",3,1,2,-1,-3,2],["Qureshi / Gupta",2,1,1,0,2,2],["Malhotra / Bose",3,1,2,-3,-10,2]];

/* scoring engine: each rally is an event; the score is replayed from the log */
function rng(s){return()=>{s=(s*1664525+1013904223)%4294967296;return s/4294967296}}
function replay(m){const f=m.fmt,need=Math.ceil(f.bo/2),start=()=>f.type==="sideout"&&f.dbl?2:1;
  let games=[],sc=[0,0],srv=0,num=start(),gw=[0,0],done=false,winner=null,ev=[];
  for(const e of m.log||[]){if(done)break;const w=e.w;let note;
    if(f.type==="rally"){sc[w]++;if(w!==srv){srv=w;num=1;note="Side out, point"}else note="Point"}
    else{if(w===srv){sc[w]++;note="Point"}else if(f.dbl&&num===1){num=2;note="Second server"}else{srv=1-srv;num=1;note="Side out"}}
    if(Math.max(sc[0],sc[1])>=f.to&&Math.abs(sc[0]-sc[1])>=2){const gwn=sc[0]>sc[1]?0:1;games.push([sc[0],sc[1]]);gw[gwn]++;
      ev.push({w,t:e.t,sc:[...sc],srv,num,ge:gwn,gi:games.length});
      if(gw[gwn]>=need){done=true;winner=gwn}else{sc=[0,0];srv=games.length%2;num=start()}}
    else ev.push({w,t:e.t,sc:[...sc],srv,num,note})}
  return {games,sc,srv,num,gw,done,winner,ev}}
function st(m){if(m.status==="done"){const gw=[0,0];m.games.forEach(x=>gw[x[0]>x[1]?0:1]++);return{games:m.games,sc:[0,0],srv:0,num:1,gw,done:true,winner:gw[0]>gw[1]?0:1,ev:[]}}return replay(m)}
M.forEach(m=>{if(m.status!=="live"||m.log)return;const r=rng(m.seed);m.log=[];let t=0,x=m.x;
  for(let i=0;i<600;i++){const s=replay(m);if(s.done){m.log.pop();break}if(s.games.length>=m.g){if(x--<=0)break}m.log.push({w:r()<m.bias?0:1,t:t+=.4+r()*.5})}});
const clock=(m,t)=>{const [h,rest]=m.time.split(":");let H=(+h%12)+(/PM/.test(m.time)?12:0),mm=+rest.slice(0,2)+Math.round(t);H+=Math.floor(mm/60);mm%=60;return `${((H+11)%12)+1}:${String(mm).padStart(2,"0")} ${H>=12?"PM":"AM"}`};
function callOf(m,s){if(s.done)return"Final";const a=s.sc[s.srv],b=s.sc[1-s.srv];return m.fmt.type==="sideout"&&m.fmt.dbl?`${a}–${b}–${s.num}`:`${a}–${b}`}
function serveLine(m,s){if(s.done)return `${pair(s.winner?m.B:m.A)} won ${s.gw[s.winner]}–${s.gw[1-s.winner]}`;
  return `Game ${s.games.length+1}. ${pair(s.srv?m.B:m.A)} serving${m.fmt.type==="sideout"&&m.fmt.dbl?(s.num===2?", second server":", first server"):""}`}
function fmtText(m){return m.fmt.type==="rally"?`${m.fmt.bo===1?"1 game":"Best of "+m.fmt.bo} to ${m.fmt.to}, rally scoring`:`Best of ${m.fmt.bo} games to ${m.fmt.to}, side-out scoring`}

/* shared renderers */
function mrow(m,href){const s=st(m),live=m.status==="live",done=m.status==="done";href=href||`#/match/${m.id}`;
  if(m.status==="upcoming")return `<a class="mrow up" href="${href}" data-m="${m.id}"><div class="mrow-m"><b>Court ${m.court}</b><span>${esc(m.cat)}, ${esc(m.stage)}</span></div><div class="tm"><span class="nm"><span>${esc(pair(m.A))}</span></span><span class="when">${m.time.replace(" ","&nbsp;")}</span></div><div class="tm"><span class="nm"><span>${esc(pair(m.B))}</span></span><span></span></div></a>`;
  const rows=[0,1].map(i=>{const c=[];for(let k=0;k<3;k++){const g=s.games[k];
      if(g)c.push(`<span class="g ${g[i]>g[1-i]?"won":""}">${g[i]}</span>`);else if(live&&k===s.games.length)c.push(`<span class="g cur">${s.sc[i]}</span>`);else c.push(`<span class="g x">0</span>`)}
    return `<div class="tm ${done&&s.winner===i?"w":""}"><span class="nm">${live&&s.srv===i?'<i class="srv"></i>':""}<span>${esc(pair(i?m.B:m.A))}</span></span>${c.join("")}</div>`}).join("");
  return `<a class="mrow" href="${href}" data-m="${m.id}"><div class="mrow-m">${live?'<span class="st">Live</span>':"<b>Result</b>"}<b>Court ${m.court}</b><span>${esc(m.cat)}, ${esc(m.stage)}</span></div>${rows}</a>`}
function scoreboard(m){const s=st(m);
  const side=i=>{const ids=i?m.B:m.A;return `<div class="side"><div><div class="pl"><span class="tcol" style="background:${i?"#fff":"var(--court-3)"}"></span><span>${ids.map(x=>esc(P[x].n)).join("<br>")}</span>${m.status==="live"&&s.srv===i?'<i class="srv" title="Serving"></i>':""}</div>${s.games.length?`<div class="gms">${s.games.map(g=>`<span class="${g[i]>g[1-i]?"w":""}">${g[i]}</span>`).join("")}</div>`:""}</div><div class="big" style="${m.status==="live"?"color:var(--ball)":""}">${m.status==="upcoming"?"–":m.status==="done"?s.gw[i]:s.sc[i]}</div></div>`};
  return `<div class="sb">${side(0)}${side(1)}</div>${m.status==="live"?`<div class="call"><span>${esc(serveLine(m,s))}</span><b>${callOf(m,s)}</b></div>`:m.status==="done"?`<div class="call"><span>${esc(serveLine(m,s))}</span></div>`:""}`}
function standings(rows,cap){return `<div class="tbl"><table><caption class="sr">${cap}</caption><thead><tr><th>${cap}</th><th>P</th><th>W</th><th>L</th><th>Games</th><th>Points</th><th>Pts</th></tr></thead><tbody>${rows.map((r,i)=>`<tr class="${i<2?"q":""}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${r[3]}</td><td>${r[4]>0?"+":""}${r[4]}</td><td>${r[5]>0?"+":""}${r[5]}</td><td class="num" style="font-size:18px">${r[6]}</td></tr>`).join("")}</tbody></table></div>`}
function backLink(href,label){return `<a class="back" href="${href}">${I.back}${esc(label)}</a>`}
function seg(items,cur,base){return `<nav class="seg">${items.map(([k,l])=>`<a href="${base}${k}" ${k===cur?'aria-current="page"':""}>${l}</a>`).join("")}</nav>`}
function tabs(items,cur,base){return `<nav class="tabs">${items.map(([k,l])=>`<a href="${base}${k}" ${k===cur?'aria-current="page"':""}>${l}</a>`).join("")}</nav>`}
function row(o){const tg=o.btn?"button":o.href?"a":"div";return `<${tg} ${o.btn?'type="button"':""} class="row" ${o.href?`href="${o.href}"`:""} ${o.act?`data-act="${o.act}"`:""} ${o.data||""}>${o.left||""}<div><div class="t">${o.t}</div>${o.m?`<div class="m">${o.m}</div>`:""}</div><div class="r">${o.right||""}${o.noChev||tg==="div"?"":I.chev}</div></${tg}>`}

/* shell */
const App={views:{},tabOf:{},home:""};
function parse(){const h=location.hash.replace(/^#\/?/,"");const [path,qs]=h.split("?");const q={};(qs||"").split("&").filter(Boolean).forEach(p=>{const [k,v]=p.split("=");q[k]=decodeURIComponent(v||"")});const parts=(path||"").split("/").filter(Boolean);return{name:parts[0]||App.home,arg:parts[1],q}}
function render(){const r=parse();if($(".scrim"))$("#sheet").innerHTML="";const v=App.views[r.name]||App.views[App.home];
  $("#app").innerHTML=(App.gate&&!App.gate(r))?App.gateView():v(r.q,r.arg);const tab=App.tabOf[r.name]||r.name;
  $$(".tabbar a").forEach(a=>a.dataset.tab===tab?a.setAttribute("aria-current","page"):a.removeAttribute("aria-current"));
  otpWire();App.after&&App.after(r)}
function otpWire(){$$("[data-otp]").forEach((inp,i,all)=>{inp.addEventListener("input",()=>{inp.value=inp.value.replace(/\D/g,"").slice(-1);if(inp.value&&all[i+1])all[i+1].focus()});inp.addEventListener("paste",e=>{const d=(e.clipboardData||window.clipboardData).getData("text").replace(/\D/g,"").slice(0,all.length);if(d.length>1){e.preventDefault();fillOtp(d);all[Math.min(d.length,all.length)-1].focus()}});inp.addEventListener("keydown",e=>{if(e.key==="Backspace"&&!inp.value&&all[i-1])all[i-1].focus()})})}
function otpBoxes(n){return `<div class="otp" style="grid-template-columns:repeat(${n},1fr)">${Array.from({length:n},(_,i)=>`<input inputmode="numeric" maxlength="1" aria-label="Digit ${i+1}" data-otp="${i}">`).join("")}</div>`}
function fillOtp(code){code.split("").forEach((d,i)=>{const x=$$("[data-otp]")[i];if(x)x.value=d})}
function otpFull(){return $$("[data-otp]").every(i=>i.value)}
function toast(msg){const t=$("#toast");t.innerHTML=`<div>${esc(msg)}</div>`;clearTimeout(toast.h);toast.h=setTimeout(()=>t.innerHTML="",2600)}
function sheet(html){$("#sheet").innerHTML=`<div class="scrim" data-act="close"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>${html}</div></div>`}
function closeSheet(){$("#sheet").innerHTML=""}
const Acts={close:(a,e)=>{if(e.target===a)closeSheet()},toast:a=>toast(a.dataset.msg),"fill-otp":()=>fillOtp("482913")};
document.addEventListener("click",e=>{const a=e.target.closest("[data-act]");if(!a)return;const f=Acts[a.dataset.act];if(!f)return;if(a.dataset.act==="close"&&e.target!==a)return;e.preventDefault();f(a,e)});
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&$(".scrim"))closeSheet()});
window.addEventListener("hashchange",()=>{const was=App.lastName;render();const r=parse();if(!(r.name===was&&/(tab|s)=/.test(location.hash)))scrollTo(0,0);App.lastName=r.name;$("#app").focus({preventScroll:true})});
window.FLXApp={App,Acts,M,T,P,render,toast,parse,st,mById:id=>M.find(m=>m.id===id)};
function boot(){$$(".logo i").forEach(el=>el.innerHTML=ballSVG());App.lastName=parse().name;render()}

function courtArt(o){o=o||{};const m=o.m==null?5:o.m,sur=o.sur||"#15389C",play=o.play||"#1F4FD1",kit=o.kit||"#2C60E6",lw=o.lw||.28;
  return `<svg viewBox="${-m} ${-m} ${44+2*m} ${20+2*m}" preserveAspectRatio="${o.par||"xMidYMid slice"}" aria-hidden="true" ${o.abs?'style="position:absolute;inset:0;width:100%;height:100%"':""}><rect x="${-m}" y="${-m}" width="${44+2*m}" height="${20+2*m}" fill="${sur}"/><rect width="44" height="20" fill="${play}"/><rect x="15" width="14" height="20" fill="${kit}"/><g fill="none" stroke="#fff" stroke-width="${lw}"><rect width="44" height="20"/><path d="M15 0V20M29 0V20M0 10H15M29 10H44"/></g><path d="M22 -1.2V21.2" stroke="#0A0F1E" stroke-width="${lw*1.8}" opacity=".85"/></svg>`}
const GREY={sur:"#2A2D2E",play:"#3B3F40",kit:"#484C4D"};
function stripCard(m,href){const s=st(m),live=m.status==="live",done=m.status==="done";
  const rows=[0,1].map(i=>`<div class="sc-t"><span class="nm">${esc(pair(i?m.B:m.A))}${live&&s.srv===i?'<i class="srv"></i>':""}</span><span style="display:flex;gap:6px">${live?s.games.map(g=>`<span class="g">${g[i]}</span>`).join(""):""}</span>${live?`<span class="c">${s.sc[i]}</span>`:done?`<span class="c" style="background:transparent;color:var(--on-slab-2)">${s.gw[i]}</span>`:i?"":`<span class="when">${m.time}</span>`}</div>`).join("");
  return `<a class="sc" href="${href||`#/match/${m.id}`}" data-m="${m.id}" data-k="sc"><div class="sc-h">${live?'<span class="st">Live</span>':done?"<b>Result</b>":"<b>Next</b>"}<span>Court ${m.court}</span><span>${esc(m.cat)}</span></div>${rows}<div class="sc-f">${esc(live||done?serveLine(m,s):m.stage)}</div></a>`}
function tourTile(t,href,foot){const g=t.status==="done"?GREY:{};
  const lbl=t.status==="live"?'<span class="lbl tag" style="background:var(--live);color:#fff">Live now</span>':t.reg?'<span class="lbl tag open">Entries open</span>':t.status==="done"?'<span class="lbl tag">Completed</span>':'<span class="lbl tag">Upcoming</span>';
  return `<a class="tile" href="${href}"><div class="art">${courtArt({...g,m:3,abs:true})}${lbl}<span class="dt">${t.d}<small>${t.mo}</small></span></div><div class="body"><h3>${esc(t.name)} ${t.yr}</h3><div class="meta">${esc(t.dates)}, ${esc(t.venue)}</div>${foot!==undefined?foot:t.reg?`<div class="pbar"><i style="width:${Math.round(t.entries/t.cap*100)}%"></i></div><div class="pbar-l">${t.cap-t.entries} of ${t.cap} places left, closes ${t.closes}</div>`:t.status==="live"?`<div class="pbar-l" style="margin-top:10px">${t.day}, ${t.courts} courts, ${t.entries} entries</div>`:`<div class="pbar-l" style="margin-top:10px">${t.entries} entries, ${t.champs?t.champs.length+" champions":""}</div>`}</div></a>`}
function recCard(t,href){return `<a class="rec" href="${href||`#/t/${t.id}`}"><span class="tag line">${t.mo} ${t.yr}</span><h3>${esc(t.name)}</h3><div class="muted" style="font-size:12.5px">${t.entries} entries</div><ul>${t.champs.slice(0,3).map(c=>`<li><span>${esc(c[0])}</span><b>${esc(pair(c.slice(1)))}</b></li>`).join("")}</ul></a>`}
function pcard(id){const p=P[id];return `<a class="pcard" href="#/p/${id}">${avatar(id)}<b>${esc(p.n)}</b><span>${Math.round(p.w/p.pl*100)}%</span><small>matches won</small></a>`}
function streamBox(m){const s=st(m);return `<button type="button" class="stream" data-act="play" aria-label="Play Court ${m.court} stream">${courtArt({m:7,abs:true})}<span class="rb"></span><span class="yt">Court ${m.court} on YouTube</span><span class="pb">${I.play}</span>${m.status!=="upcoming"?`<span class="bug"><span>${esc(pair(m.A))}</span><b>${s.sc[0]}–${s.sc[1]}</b><span>${esc(pair(m.B))}</span></span>`:""}</button>`}
function crest(name,bg){return `<span class="crest" style="background:${bg}">${name.split(" ").map(w=>w[0]).slice(0,2).join("")}</span>`}

App.home="home";
App.tabOf={match:"matches",t:"sports",enter:"sports",p:"players",tournaments:"sports",pickleball:"sports",formats:"sports",alerts:"home"};
const FM={kol26:["singles","doubles"],diwali:["doubles"],league1:["league"],summer:["singles","doubles"],inv25:["doubles"]};
const followedT={};const alerts=[
 {id:1,unread:1,k:"Schedule change",t:"Quarter-final 3 moved to 3:00 PM, Court 2",m:"Kolkata Open 2026, Men's doubles open",href:"#/match/m105",at:"12:05 PM"},
 {id:2,unread:1,k:"Court change",t:"Group B singles moved to Court 3",m:"Kolkata Open 2026, Men's singles",href:"#/match/m107",at:"11:40 AM"},
 {id:3,unread:0,k:"Entries closing",t:"Diwali Doubles Bash closes on 18 Oct",m:"22 places left",href:"#/t/diwali",at:"Yesterday"}];
const SPORTS=[["Pickleball",1],["Padel",0],["Badminton",0],["Tennis",0],["Table tennis",0],["Squash",0]];
App.views.sports=()=>`<div class="page"><h1 class="title">Sports</h1><p class="sub">Pick a sport to see its tournaments.</p><div class="spg">${SPORTS.map(([n,on])=>on?`<a class="spc on" href="#/pickleball"><span class="spb">${ballSVG()}</span><b>${n}</b><span class="tag open">Live now</span></a>`:`<div class="spc" aria-disabled="true"><span class="spb off"></span><b>${n}</b><span class="tag line">Coming soon</span></div>`).join("")}</div></div>`;
App.views.pickleball=()=>`<div class="page">${backLink("#/sports","Sports")}<h1 class="title">Pickleball</h1><p class="sub">Play in a tournament or practise.</p>
 <a class="bigc" href="#/formats"><div class="art">${courtArt({m:3,abs:true})}</div><div class="bd"><b>Tournaments</b><span>${T.filter(t=>t.status!=="done").length} coming up or live, ${T.filter(t=>t.status==="done").length} past</span></div>${I.chev}</a>
 <div class="bigc off" aria-disabled="true"><div class="art">${courtArt({...GREY,m:3,abs:true})}</div><div class="bd"><b>Practice mode</b><span>Coming soon</span></div></div></div>`;
App.views.formats=()=>`<div class="page">${backLink("#/pickleball","Pickleball")}<h1 class="title">Tournaments</h1><p class="sub">Choose a format.</p>
 ${[["singles","Singles","One player a side"],["doubles","Doubles","Two players a side"],["league","League","Teams play ties across several days"]].map(([f,l,d])=>{const n=T.filter(t=>FM[t.id]&&FM[t.id].includes(f)).length;return `<a class="role" href="#/tournaments?f=${f}"><span class="ri" style="background:${f==="league"?"var(--green)":f==="singles"?"#111":"var(--court)"};font:700 22px/1 var(--display)">${f==="singles"?"1":f==="doubles"?"2":"T"}</span><span><b>${l}</b><small>${d}. ${n} tournament${n===1?"":"s"}</small></span>${I.chev}</a>`}).join("")}
 <p style="margin:6px 0 0"><a class="lnk" href="#/tournaments">See all tournaments</a></p></div>`;
let loginRole=null;
App.views.home=()=>{const live=M.filter(m=>m.status==="live"),next=M.filter(m=>m.status==="upcoming").slice(0,2);
  const top=Object.keys(P).sort((a,b)=>P[b].w/P[b].pl-P[a].w/P[a].pl).slice(0,8);
  return `<section class="hero"><div class="cw">${courtArt({m:4,par:"xMidYMid meet",lw:.22})}</div><div class="ballfly" aria-hidden="true"><i>${ballSVG()}</i><b></b></div>
   <div class="in"><div class="kick"><span class="st">Live</span><span>${(T.find(t=>t.id==="kol26")||T[0]).day}, quarter-finals on 4 courts</span></div><h1>Kolkata<br>Open</h1>
   <p>Follow every rally from Flexon Arena, Salt Lake. Scores update the moment the referee taps.</p>
   <div class="cta"><a class="btn img" href="#/matches">Live matches</a><a class="btn ghost" href="#/t/kol26">Tournament page</a></div></div>${(()=>{const lm=live.find(m=>m.t==="kol26")||live[0];return lm?`<a class="courtpill" href="#/match/${lm.id}"><i></i>Court ${lm.court}, live</a>`:""})()}</section>
  <section class="band"><div class="hd"><h2>On court now</h2><a href="#/matches">All matches</a></div><div class="rail">${live.concat(next).map(m=>stripCard(m)).join("")}</div></section>
  <section class="sec"><div class="hd"><h2 class="sh">Tournaments</h2><a href="#/tournaments">See all</a></div><div class="rail">${T.filter(t=>t.status!=="done").sort((a,b)=>(b.reg?1:0)-(a.reg?1:0)).map(t=>tourTile(t,`#/t/${t.id}`)).join("")}</div></section>
  <section class="sec"><div class="hd"><h2 class="sh">Champions</h2><a href="#/tournaments?s=done">Past events</a></div><div class="rail">${T.filter(t=>t.status==="done").map(t=>recCard(t)).join("")}</div></section>
  <section class="sec"><div class="hd"><h2 class="sh">Top players</h2><a href="#/players">All players</a></div><div class="rail">${top.map(pcard).join("")}</div></section>
  <section class="sec"><div class="hd"><h2 class="sh">FLEXON Ecosystem</h2></div>
    <div class="fx-grid">
      <div class="fx-card play">
        <div class="fx-card-top"><span class="fx-pill"><i></i>Live hub</span><a class="fx-arrow" href="#/tournaments" aria-label="Enter FLEXON Play">→</a></div>
        <div class="fx-card-body"><div><h3 class="fx-title"><span class="fx-badge">FLEXON</span>PLAY</h3><p class="fx-desc">Tournaments, live court scores, draws and player ratings.</p></div><a class="fx-cta" href="#/tournaments">Enter PLAY →</a></div>
      </div>
      <div class="fx-card builds">
        <div class="fx-card-top"><span class="fx-pill"><i></i>Taking enquiries</span><a class="fx-arrow" href="/builds" aria-label="FLEXON Builds">→</a></div>
        <div class="fx-card-body"><div><h3 class="fx-title"><span class="fx-badge">FLEXON</span>BUILDS</h3><p class="fx-desc">Sports court construction, design, flooring, lighting and infrastructure.</p></div><a class="fx-cta" href="/builds">Explore Builds →</a></div>
      </div>
      <div class="fx-card events">
        <div class="fx-card-top"><span class="fx-pill"><i></i>Taking enquiries</span><a class="fx-arrow" href="/events" aria-label="FLEXON Events">→</a></div>
        <div class="fx-card-body"><div><h3 class="fx-title"><span class="fx-badge">FLEXON</span>EVENTS</h3><p class="fx-desc">Tournament planning, leagues, competitions and sports events.</p></div><a class="fx-cta" href="/events">Plan an Event →</a></div>
      </div>
      <div class="fx-card venues">
        <div class="fx-card-top"><span class="fx-pill"><i></i>Coming soon</span><a class="fx-arrow" href="/venues" aria-label="FLEXON Venues">→</a></div>
        <div class="fx-card-body"><div><h3 class="fx-title"><span class="fx-badge">FLEXON</span>VENUES</h3><p class="fx-desc">Venue listings, court discovery, bookings and venue partnerships.</p></div><a class="fx-cta" href="/venues">View Venues →</a></div>
      </div>
    </div>
    <div class="fx-ticker"><div class="fx-ticker-track"><b>${esc(T[0].name)}</b> · ${esc(T[0].day)} · Live court scoring &amp; open categories</div><a class="lnk" href="#/tournaments" style="white-space:nowrap;color:#d7f933">View draws</a></div>
    <form class="fx-enq" id="fx-enq-form">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"><b style="font-size:17px">Start an enquiry</b><span class="muted" style="font-size:12.5px">Builds · Events</span></div>
      <div class="fx-pills" role="group" aria-label="Enquiry pillar">
        <button type="button" data-fx-biz="builds" aria-pressed="true">Builds</button>
        <button type="button" data-fx-biz="events" aria-pressed="false">Events</button>
      </div>
      <input type="hidden" id="fx-biz" value="builds">
      <div class="two" style="margin-bottom:10px">
        <input id="fx-name" class="inp" required minlength="2" maxlength="80" placeholder="Your name">
        <input id="fx-phone" class="inp" required minlength="7" maxlength="24" placeholder="Phone / WhatsApp">
      </div>
      <textarea id="fx-msg" class="inp" required minlength="5" maxlength="1500" rows="2" placeholder="Tell us about your court build or event..." style="height:auto;padding:10px 12px;margin-bottom:10px"></textarea>
      <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap">
        <button class="btn ball" type="submit" id="fx-enq-btn">Send enquiry</button>
        <span class="muted" style="font-size:12px">Flexon uses these details only to answer your enquiry. <a class="lnk" href="/privacy" style="color:#d7f933">Privacy</a></span>
      </div>
      <div id="fx-enq-res" style="margin-top:8px;font-size:13.5px"></div>
    </form>
  </section>
  <p class="ftr">Team owner? <a href="/owner">Log in here</a> · <a href="/privacy">Privacy &amp; Data Policy</a></p>`};
if(!window.__fxEnqBound){window.__fxEnqBound=true;
  document.addEventListener("click",e=>{const b=e.target.closest&&e.target.closest("[data-fx-biz]");if(!b)return;$$("[data-fx-biz]").forEach(x=>x.setAttribute("aria-pressed",x===b?"true":"false"));const h=$("#fx-biz");if(h)h.value=b.getAttribute("data-fx-biz")||"builds"});
  document.addEventListener("submit",async e=>{if(!e.target||e.target.id!=="fx-enq-form")return;e.preventDefault();const btn=$("#fx-enq-btn"),out=$("#fx-enq-res");if(btn)btn.disabled=true;if(out)out.textContent="";
    try{const r=await fetch("/api/enquiries",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({business_key:($("#fx-biz")||{}).value||"builds",name:($("#fx-name")||{}).value||"",phone:($("#fx-phone")||{}).value||"",message:($("#fx-msg")||{}).value||""})});
      const d=await r.json();if(!r.ok)throw new Error(d.error||"Could not submit");
      if(out){out.style.color="#d7f933";out.textContent="Enquiry received. Our team will contact you shortly."}e.target.reset()}
    catch(err){if(out){out.style.color="#ff8080";out.textContent=err.message||"Could not submit"}}
    finally{if(btn)btn.disabled=false}});
}
const followed=new Set(); let loggedIn=false; const myEntries=[];
const reg={step:1,cat:null,n:"",p:"",e:"",dob:"",tshirt:"M",gender:"M",dupr:"",lastReceipt:null,skipOtp:false};
let loginMode="phone",loginSent=false,pwBy="phone",loginTouched=false;
window.__FLX_STATE={get loggedIn(){return loggedIn},set loggedIn(v){loggedIn=v},myEntries,reg,get loginSent(){return loginSent},set loginSent(v){loginSent=v}};

App.views.matches=(q)=>{const s=q.s||"live";const set={live:M.filter(m=>m.status==="live"),up:M.filter(m=>m.status==="upcoming"),done:M.filter(m=>m.status==="done")}[s];
  return `<div class="page"><h1 class="title">Matches</h1>
  <a class="sub" href="#/t/kol26" style="display:flex;gap:8px;align-items:center"><span class="st">Live</span><span>Kolkata Open 2026, ${T[0].day}</span></a>
  ${seg([["live",`Live (${M.filter(m=>m.status==="live").length})`],["up","Upcoming"],["done","Results"]],s,"#/matches?s=")}
  <div class="list">${set.map(m=>mrow(m)).join("")}</div></div>`};

App.views.match=(q,id)=>{const m=mById(id)||M[0],s=st(m),t=tById(m.t),fol=followed.has(m.id);
  const tab=q.tab||"live";let body="";
  if(m.status==="upcoming")body=`<p class="empty">Starts at ${m.time} on Court ${m.court}. Follow it to get an alert when it begins.</p>`;
  else if(tab==="live"){const last=s.ev.slice(-24),ev=s.ev.slice(-30).reverse();
    body=ev.length?`<div class="mom" aria-label="Last ${last.length} rallies">${last.map(e=>`<i class="${e.w?"b":"a"}"></i>`).join("")}</div>
    <div class="legend"><span><i style="background:var(--court)"></i>${esc(pair(m.A))}</span><span><i style="background:var(--text)"></i>${esc(pair(m.B))}</span><span>Last ${last.length} rallies</span></div>
    <ul class="feed">${ev.map(e=>`<li class="${e.ge!=null?"ge":""}"><span class="s">${e.ge!=null?`${e.sc[0]}–${e.sc[1]}`:(m.fmt.type==="sideout"&&m.fmt.dbl?`${e.sc[e.srv]}–${e.sc[1-e.srv]}–${e.num}`:`${e.sc[e.srv]}–${e.sc[1-e.srv]}`)}</span><span>${e.ge!=null?`<b>Game ${e.gi} to ${esc(pair(e.ge?m.B:m.A))}</b>`:`Rally to ${esc(pair(e.w?m.B:m.A))}. ${e.note}`}</span><span class="t">${clock(m,e.t)}</span></li>`).join("")}</ul>`
    :`<p class="empty">Final result entered by the referee. See the scorecard for game scores.</p>`}
  else if(tab==="card"){const ev=s.ev,sv=[0,0],run=[0,0];let c=-1,l=0;ev.forEach(e=>{if(e.note&&e.note.startsWith("Point"))sv[e.w]++;if(e.w===c)l++;else{c=e.w;l=1}run[e.w]=Math.max(run[e.w],l)});
    const cols=s.games.length+(m.status==="live"?1:0);
    body=`<div class="tbl" style="margin-top:14px"><table><thead><tr><th>Team</th>${Array.from({length:cols},(_,k)=>`<th>Game ${k+1}</th>`).join("")}</tr></thead><tbody>${[0,1].map(i=>`<tr><td>${esc(pair(i?m.B:m.A))}</td>${s.games.map(g=>`<td class="num" style="font-size:18px">${g[i]}</td>`).join("")}${m.status==="live"?`<td class="num" style="font-size:18px"><span style="background:var(--ball);color:#111;padding:0 6px">${s.sc[i]}</span></td>`:""}</tr>`).join("")}</tbody></table></div>
    ${ev.length?`<h2 class="h">Match stats</h2><div class="stats"><div></div><div class="muted" style="font-size:12.5px;text-align:right">${esc(last(m.A[0]))}</div><div class="muted" style="font-size:12.5px;text-align:right">${esc(last(m.B[0]))}</div><div>Points won on serve</div><div class="v">${sv[0]}</div><div class="v">${sv[1]}</div><div>Rallies won</div><div class="v">${ev.filter(e=>e.w===0).length}</div><div class="v">${ev.filter(e=>e.w===1).length}</div><div>Longest run</div><div class="v">${run[0]}</div><div class="v">${run[1]}</div></div>`:""}
    <dl class="kv" style="margin-top:20px"><dt>Format</dt><dd>${fmtText(m)}</dd><dt>Referee</dt><dd>${esc(m.ref)}</dd></dl>`}
  else if(tab==="watch")body=`${streamBox(m)}<p class="muted" style="font-size:13px">Streams live from the court on the Flexon YouTube channel. The score comes from the referee's phone.</p>`;
  return `<section class="slab"><div class="page">${backLink("#/matches","Matches")}
    <div class="meta">${m.status==="live"?'<span class="st">Live</span>':m.status==="done"?"<b>Result</b>":`<b>${m.time}</b>`}<span>Court ${m.court}</span><span>${esc(m.cat)}, ${esc(m.stage)}</span></div>
    ${scoreboard(m)}
    <div class="actions"><button type="button" class="btn sm ${fol?"on":"sec"}" data-act="follow" data-id="${m.id}">${I.bell}${fol?"Following":"Follow"}</button><a class="btn sm sec" href="#/t/${t.id}">${esc(t.name)}</a></div>
    ${m.status!=="upcoming"?tabs([["live","Live"],["card","Scorecard"],["watch","Watch"]],tab,`#/match/${m.id}?tab=`):'<div style="height:16px"></div>'}</div></section>
    <div class="page" style="padding-top:0">${body}</div>`};

App.views.tournaments=(q)=>{const s=q.s||"up",f=q.f||"";const set={up:T.filter(t=>t.status==="upcoming"),live:T.filter(t=>t.status==="live"),done:T.filter(t=>t.status==="done")}[s].filter(t=>!f||(FM[t.id]||[]).includes(f));
  const qs=(k,v)=>`#/tournaments?s=${k==="s"?v:s}${(k==="f"?v:f)?`&f=${k==="f"?v:f}`:""}`;
  return `<div class="page">${backLink("#/formats","Pickleball tournaments")}<h1 class="title">${f?{singles:"Singles",doubles:"Doubles",league:"League"}[f]:"All tournaments"}</h1>
  <div class="chips" style="margin:6px 0 4px">${[["","All"],["singles","Singles"],["doubles","Doubles"],["league","League"]].map(([v,l])=>`<a class="chip" aria-pressed="${v===f}" href="${qs("f",v)}">${l}</a>`).join("")}</div>
  <nav class="seg">${[["up","Upcoming"],["live","Live"],["done","Past"]].map(([k,l])=>`<a href="${qs("s",k)}" ${k===s?'aria-current="page"':""}>${l}</a>`).join("")}</nav>
  <div class="grid two">${set.map(t=>tourTile(t,`#/t/${t.id}`)).join("")||`<p class="empty">No ${s==="done"?"past":s==="live"?"live":"upcoming"} ${f||""} tournaments right now.</p>`}</div></div>`};

App.views.t=(q,id)=>{const t=tById(id)||T[0];const opts=t.status==="upcoming"?[["overview","Overview"],["schedule","Schedule"],["rules","Rules"]]:[["overview","Overview"],["schedule","Schedule"],["table","Standings"],["bracket","Bracket"],["rules","Rules"]];
  const tab=q.tab||"overview";let body="";
  const catList=t.catDefs||t.cats.map(c=>({name:c,formatName:t.fmt}));
  const liveDet=(window.__FLX_DETAIL||{})[t.id];
  const tMatches=M.filter(m=>m.t===t.id);
  if(tab==="overview"){body=`<dl class="facts"><div><dt>Dates</dt><dd style="font-size:18px">${esc(t.dates)}</dd></div><div><dt>Entries</dt><dd>${t.entries}${t.cap?` <small>of ${t.cap}</small>`:""}</dd></div><div><dt>Courts</dt><dd>${t.courts}</dd></div><div><dt>Format</dt><dd style="font-size:18px">${esc(t.fmt)}</dd></div></dl>`+
    (t.status==="done"&&t.champs?.length?`<h2 class="h">Champions</h2><div class="list">${t.champs.map(c=>row({left:`<span class="ic" style="background:var(--ball);color:#111">${I.cup}</span>`,t:esc(pair(c.slice(1))),m:esc(c[0]),noChev:true,href:`#/p/${c[1]}`})).join("")}</div>`
    :`<h2 class="h">Categories</h2><div class="list">${catList.map(c=>`<div class="row" style="grid-template-columns:1fr auto"><div class="t">${esc(c.name)}<div class="m">${esc(c.formatName||"")}</div></div><div class="m">${t.status==="live"?"In play":t.fee?inr(t.fee)+" "+t.unit:"Free"}</div></div>`).join("")}</div>`)+
    (t.status==="live"?`<p style="margin:18px 0 0"><a class="lnk" href="/t/${t.id}">Open live draw, fixtures & standings →</a></p>`:"")}
  if(tab==="schedule")body=tMatches.length?`<div class="list">${tMatches.map(m=>mrow(m,`/scoreboard/${m.id}`)).join("")}</div>`
   :t.status==="upcoming"?`<p class="empty">The schedule is published after entries close${t.closes?` on ${t.closes}`:""}. Follow the tournament to get it the moment it's out.</p>`
   :`<p class="empty">Open the <a class="lnk" href="/t/${t.id}">full tournament centre</a> for fixtures and results.</p>`;
  if(tab==="table"){
    if(liveDet?.standings?.length){
      body=liveDet.standings.filter(s=>s.groups?.length).map(s=>s.groups.map(g=>`<div style="margin-top:14px">${standings(g.rows.map(r=>[r.name,r.played,r.won,r.lost,r.gf-r.ga,r.pf-r.pa,s.kind==="americano"||s.kind==="mexicano"?r.pf:r.pts]),g.name)}</div>`).join("")).join("")||`<p class="empty">No standings available yet.</p>`;
    }else body=FLX.live?`<p class="empty">Loading standings… <a class="lnk" href="/t/${t.id}">Open full standings →</a></p>`:`<div style="margin-top:14px">${standings(GROUP,"Mixed doubles 3.5, Group A")}</div>`;
  }
  if(tab==="bracket"){
    if(liveDet?.matches?.length){
      const byR=new Map();liveDet.matches.forEach(m=>{const k=m.round_no||1;byR.set(k,[...(byR.get(k)||[]),m])});
      body=`<div class="brk">${[...byR.keys()].sort((a,b)=>a-b).map(r=>`<div><h4>Round ${r}</h4><div class="rnd">${byR.get(r).map(m=>`<a class="bm" href="/scoreboard/${m.code}" style="${m.status==="live"?"border-color:var(--live)":""}"><div class="cap">${m.status==="live"?'<span class="st">Live</span>':m.status==="done"?"Final":esc(m.time||m.stage)}</div><div class="r ${m.winner===0?"w":""}"><span>${esc(m.nameA)}</span><b>${(m.games||[]).map(g=>g[0]).join(" ")}</b></div><div class="r ${m.winner===1?"w":""}"><span>${esc(m.nameB)}</span><b>${(m.games||[]).map(g=>g[1]).join(" ")}</b></div></a>`).join("")}</div></div>`).join("")}</div>`;
    }else body=FLX.live?`<p class="empty">Open the <a class="lnk" href="/t/${t.id}">full interactive bracket →</a></p>`:`<p class="empty">Open <a class="lnk" href="/t/${t.id}">bracket view</a>.</p>`;
  }
  if(tab==="rules")body=t.rules?`<div class="note" style="margin-top:14px">${I.info}<span style="white-space:pre-line">${esc(t.rules)}</span></div>`:`<dl class="kv" style="margin-top:14px"><dt>Doubles</dt><dd>Best of 3 games to 11, win by 2, side-out scoring</dd><dt>Standings</dt><dd>2 points a win. Ties: head to head, game difference, point difference</dd><dt>Late arrival</dt><dd>Walkover 10 minutes after the call</dd></dl>`;
  return `<div class="tile" style="width:auto"><div class="art" style="height:150px">${courtArt({...(t.status==="done"?GREY:{}),m:3,abs:true})}${t.status==="live"?'<span class="lbl tag" style="background:var(--live);color:#fff">Live now</span>':t.reg?'<span class="lbl tag open">Entries open</span>':t.status==="done"?'<span class="lbl tag">Completed</span>':""}<span class="dt">${t.d}<small>${t.mo}</small></span></div></div><div class="page">${backLink("#/tournaments"+(t.status==="done"?"?s=done":t.status==="live"?"?s=live":""),"Tournaments")}<h1 class="title">${esc(t.name)} ${t.yr}</h1><p class="sub" style="margin-bottom:10px">${esc(t.dates)}, ${esc(t.venue)}</p>
   ${t.reg?`<a class="btn full" href="#/enter/${t.id}">${t.fee?`Enter, ${inr(t.fee)} ${t.unit}`:"Enter tournament (Free)"}</a>${t.cap?`<p class="muted" style="font-size:13px;margin:8px 0 0">${Math.max(0,t.cap-t.entries)} places left${t.closes?`. Entries close ${t.closes}`:""}.</p>`:""}`:""}
   <div class="actions" style="margin-top:12px"><a class="btn sm" href="/t/${t.id}">Brackets, scores and standings</a><button type="button" class="btn sm ${followedT[t.id]?"":"sec"}" data-act="followt" data-id="${t.id}">${I.bell}${followedT[t.id]?"Following":"Follow tournament"}</button></div>
   ${tabs(opts,tab,`#/t/${t.id}?tab=`)}${body}</div>`};
const tmin=x=>{const [h,r]=x.split(":");return ((+h%12)+(/PM/.test(x)?12:0))*60+ +r.slice(0,2)};
App.views.alerts=()=>`<div class="page">${backLink("#/home","Home")}<h1 class="title">Alerts</h1><p class="sub">Schedule changes and updates for what you follow.</p><div class="list">${alerts.map(a=>row({href:a.href,left:`<span class="ic" style="${a.unread?"background:var(--ball);color:#111":""}">${I.bell}</span>`,t:`${esc(a.t)}`,m:`${a.k}, ${a.at}. ${esc(a.m)}`,data:`data-alert="${a.id}"`})).join("")}</div></div>`;

App.views.enter=(q,id)=>{const t=tById(id)||T[0];
  const catDefs=t.catDefs||t.cats.map(c=>({name:c,participant:t.type==="league"?"team":t.type==="singles"?"player":"pair",formatName:t.fmt,capacity:null,taken:0}));
  const selCat=catDefs.find(c=>c.name===(reg.cat||catDefs[0]?.name))||catDefs[0];
  const part=selCat?selCat.participant:"pair";
  const L=["Category","Your details","Verify mobile",part==="team"?"Team":part==="pair"?"Partner":"Confirm entry","Pay"];
  const s=reg.step;let b="";
  if(s===1)b=catDefs.map(c=>`<label class="opt"><input type="radio" name="cat" value="${esc(c.name)}" ${(reg.cat||catDefs[0]?.name)===c.name?"checked":""}><span><b>${esc(c.name)}</b><small>${esc(c.formatName||"")} · ${c.participant==="team"?"Teams":c.participant==="player"?"Individual":"Pairs"}${c.capacity?` · ${c.taken||0} of ${c.capacity} taken`:""}</small></span><span class="num">${t.fee?inr(t.fee):"Free"}</span></label>`).join("")+`<button class="btn full" data-act="next" style="margin-top:8px">Continue</button>`;
  if(s===2){const me=window.__FLX_ME||{};const verified=me.loggedIn&&me.phoneVerified&&(!reg.p||String(me.phone||"").replace(/^\+91/,"")===reg.p.replace(/\D/g,"").slice(-10));
    b=`${verified?`<div class="note" style="margin:0 0 12px">${I.tick}<span><b>Mobile verified on WhatsApp</b> (+91 ${esc(String(me.phone||"").replace(/^\+91/,""))}).</span></div>`:""}
    <div class="field"><label for="f-n">Full name</label><input id="f-n" class="inp" value="${esc(reg.n||me.name||"")}" autocomplete="name"></div>
    <div class="field"><label for="f-p">WhatsApp mobile number</label><div class="phone"><span>+91</span><input id="f-p" class="inp" inputmode="numeric" maxlength="10" value="${esc(reg.p||String(me.phone||"").replace(/^\+91/,""))}" placeholder="98300 00000" autocomplete="tel-national"></div></div>
    <div class="field"><label for="f-e">Email for your receipt</label><input id="f-e" class="inp" type="email" value="${esc(reg.e||me.email||"")}" placeholder="you@example.com" autocomplete="email"></div>
    <div class="two"><div class="field"><label for="f-b">Date of birth</label><input id="f-b" class="inp" type="date" value="${esc(reg.dob||(me.player&&me.player.dob)||"1994-05-12")}"></div>
    <div class="field"><label for="f-t">T-shirt <span class="muted">(optional)</span></label><select id="f-t" class="inp">${["M","S","L","XL"].map(sz=>`<option ${reg.tshirt===sz?"selected":""}>${sz}</option>`).join("")}</select></div></div>
    <div class="field"><span class="lab">Gender</span><div class="seg" style="margin:0"><button type="button" aria-pressed="${reg.gender!=="F"}" data-act="ch">Male</button><button type="button" aria-pressed="${reg.gender==="F"}" data-act="ch">Female</button></div></div>
    <div class="field"><label for="f-d">DUPR ID <span class="muted">(optional)</span></label><input id="f-d" class="inp" value="${esc(reg.dupr||"")}"></div>
    <button class="btn full" data-act="next">${verified?"Continue":"Send WhatsApp code"}</button>`;}
  if(s===3)b=`<p class="muted" style="margin:0 0 8px">Enter the 6-digit verification code sent on WhatsApp to +91 ${esc(reg.p||"98300 00000")}.</p>${otpBoxes(6)}<button class="btn full" data-act="next">Verify mobile</button><div style="display:flex;justify-content:space-between;font-size:14px;margin:12px 0 0">${FLX.live?"":'<button class="lnk" data-act="fill-otp">Paste demo code</button>'}<button class="lnk" data-act="resend-otp">Resend code on WhatsApp</button><button class="lnk" data-act="back-phone">Change number</button></div>`;
  if(s===4&&part==="team")b=`<p class="muted" style="margin:0 0 12px">You become the team owner. Add players now or later in the team owner app.</p><div class="field"><label for="f-tn">Team name</label><input id="f-tn" class="inp" placeholder="e.g. Salt Lake Smashers"></div><button class="btn full" data-act="next" style="margin-top:8px">Continue</button>`;
  else if(s===4&&part==="pair")b=`<p class="muted" style="margin:0 0 12px">Your partner gets a link to confirm. Your place is held for 48 hours.</p><div class="field"><label for="f-pn">Partner's name</label><input id="f-pn" class="inp"></div><div class="field"><label for="f-pp">Partner's mobile</label><div class="phone"><span>+91</span><input id="f-pp" class="inp" inputmode="numeric" maxlength="10" placeholder="98300 00000"></div></div><label class="opt"><input type="checkbox" id="f-fp"><span><b>Find me a partner instead</b><small>We pair players of a similar level</small></span><span></span></label><button class="btn full" data-act="next" style="margin-top:8px">Continue</button>`;
  else if(s===4)b=`<p class="muted" style="margin:0 0 12px">Entering <b>${esc(selCat?.name||"")}</b> as an individual player (${esc(selCat?.formatName||"")}).</p><button class="btn full" data-act="next" style="margin-top:8px">Continue to confirmation</button>`;
  if(s===5)b=`<div class="sum"><div><span>${esc(reg.cat||selCat?.name||"")}</span><span>${t.fee?inr(t.fee):"Free"}</span></div><div class="t"><span>Total</span><span>${t.fee?inr(t.fee):"Free"}</span></div></div><label class="opt"><input type="checkbox" id="f-ok"><span><b>I accept the rules and refund policy</b><small>${t.closes?`Full refund until entries close on ${t.closes}`:"Rules apply for this event"}</small></span><span></span></label>${t.fee?`<div class="note">${I.shield}<span>Paid through Razorpay by UPI, card or net banking. Your invoice comes by email and WhatsApp.</span></div>`:""}<button class="btn full" data-act="pay" data-amt="${t.fee||0}">${t.fee?`Pay ${inr(t.fee)}`:"Confirm entry"}</button>`;
  if(s===6){const rc=reg.lastReceipt||{};b=`<div class="done"><span class="tick">${I.tick}</span><h2>${rc.status==="review"?"Entry submitted for review":rc.status==="waitlist"?"Added to waitlist":"You're in"}</h2><p class="muted" style="margin:0">Your entry is recorded and linked to your verified WhatsApp profile.</p></div><div class="ticket"><div class="h"><span>${esc(t.name)}</span><b>${esc(rc.entryNo||"#FX-NEW")}</b></div><div class="b"><div><span>Category</span>${esc(reg.cat||selCat?.name||"")}</div><div><span>Dates</span>${esc(t.dates)}</div><div><span>Player</span>${esc(reg.n||(window.__FLX_ME&&window.__FLX_ME.name)||"Player")}</div><div><span>Fee</span>${t.fee?inr(t.fee):"Free"}</div></div></div><a class="btn full sec" href="#/me">Go to my entries</a>`;}
  return `<div class="page" style="max-width:560px">${s<6?backLink(`#/t/${t.id}`,t.name):""}<h1 class="title">${s<6?L[s-1]:"Entry confirmed"}</h1>${s<6?`<div class="steps">${L.map((l,i)=>`<i class="${i<sIdx?"on":""}"></i>`).join("")}</div><div class="step-l">Step ${s} of 5, entering ${esc(t.name)}</div>`:""}${b}</div>`};

App.views.players=()=>`<div class="page"><h1 class="title">Players</h1><label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><span class="sr">Search players</span><input id="pq" type="search" placeholder="Search by name or area" autocomplete="off"></label><div class="list" id="plist">${plist("")}</div></div>`;
function plist(v){const ids=Object.keys(P).filter(k=>(P[k].n+" "+P[k].c).toLowerCase().includes(v)).sort((a,b)=>P[b].w/P[b].pl-P[a].w/P[a].pl);
  return ids.map(id=>row({href:`#/p/${id}`,left:avatar(id),t:esc(P[id].n),m:`${esc(P[id].c)}, ${P[id].ti} title${P[id].ti===1?"":"s"}`,right:`<span class="bignum">${Math.round(P[id].w/P[id].pl*100)}%<small>won</small></span>`})).join("")||`<p class="empty">No player matches "${esc(v)}".</p>`}
App.views.p=(q,id)=>{const p=P[id];if(!p){const me=window.__FLX_ME||{};const myP=me.player&&me.player.code===id?me.player:null;if(!myP)return `<div class="page">${backLink("#/players","Players")}<h1 class="title">Player not found</h1></div>`;const init=(myP.full_name||"P").trim().split(/\s+/).map(w=>w[0]||"").join("").slice(0,2).toUpperCase();const myRating=(myP.played||0)<5?"Not rated yet":`DUPR ${Number(myP.rating||3).toFixed(2)}`;return `<div class="page">${backLink("#/me","Me")}<div style="display:flex;gap:14px;align-items:center;margin:6px 0 4px"><span class="av xl" style="background:var(--court)">${esc(init)}</span><div><h1 class="title" style="margin:0">${esc(myP.full_name)}</h1><div class="muted" style="font-size:14px">${esc(myP.locality||"Flexon player")}, ${myRating}</div></div></div><dl class="facts"><div><dt>Matches</dt><dd>${myP.played||0}</dd></div><div><dt>Won</dt><dd>${myP.won||0}</dd></div><div><dt>Win rate</dt><dd>${myP.played?Math.round((myP.won||0)/myP.played*100):0}%</dd></div><div><dt>Titles</dt><dd>0</dd></div></dl></div>`}
  const hist=T.filter(t=>t.status!=="upcoming").map(t=>{const c=(t.champs||[]).find(c=>c.includes(id));return[t,c?"Champion":t.status==="live"?"Playing":["Semi-final","Quarter-final","Group stage"][(id.charCodeAt(0)+t.id.length)%3],c?c[0]:t.cats[id.charCodeAt(1)%t.cats.length]]});
  const lv=M.find(m=>m.status==="live"&&(m.A.includes(id)||m.B.includes(id)));
  const pRating=p.pl<5?"Not rated yet":`DUPR ${p.r}`;
  return `<div class="page">${backLink("#/players","Players")}<div style="display:flex;gap:14px;align-items:center;margin:6px 0 4px">${avatar(id,"xl")}<div><h1 class="title" style="margin:0">${esc(p.n)}</h1><div class="muted" style="font-size:14px">${esc(p.c)}, ${pRating}</div></div></div>
  ${lv?`<a class="note warn" href="#/match/${lv.id}" style="margin-top:12px">${I.play}<span><b>On court now</b>, Court ${lv.court}. Tap to follow the score.</span></a>`:""}
  <dl class="facts"><div><dt>Matches</dt><dd>${p.pl}</dd></div><div><dt>Won</dt><dd>${p.w}</dd></div><div><dt>Win rate</dt><dd>${Math.round(p.w/p.pl*100)}%</dd></div><div><dt>Titles</dt><dd>${p.ti}</dd></div></dl>
  <div style="display:flex;justify-content:space-between;align-items:center"><b>Last 5 matches</b><span class="form">${[0,1,2,3,4].map(i=>(id.charCodeAt(0)+i)%4===0?'<i class="l">L</i>':"<i>W</i>").join("")}</span></div>
  <h2 class="h">Tournaments played</h2><div class="list">${hist.map(([t,r,c])=>row({href:`#/t/${t.id}`,t:`${esc(t.name)} ${t.yr}`,m:esc(c),right:`<span class="tag ${r==="Champion"?"open":"line"}">${r}</span>`})).join("")}</div></div>`};

App.views.me=()=>{const me=window.__FLX_ME||{};const dispName=me.name||reg.n||(me.player&&me.player.full_name)||"Player";const dispPhone=me.phone?String(me.phone).replace(/^\+91/,""):reg.p;
  if(!loggedIn&&loginRole!=="player")return `<div class="page" style="max-width:560px"><h1 class="title">Log in</h1><p class="sub">Choose who you are. Each role has its own login.</p>
  <button type="button" class="role" data-act="role" style="width:100%;text-align:left"><span class="ri" style="background:var(--court)">${I.user}</span><span><b>Player</b><small>Verify mobile via WhatsApp, enter tournaments and follow matches</small></span>${I.chev}</button>
  <a class="role" href="/owner"><span class="ri" style="background:var(--green)">${I.users}</span><span><b>Team captain</b><small>Lineups, squad and next tie. Given by the organiser for a tournament; you keep your player login</small></span>${I.chev}</a>
  <div class="create-acc"><p>New to Flexon?</p><a class="btn sec full" href="#/register">Create new account</a></div>
</div>`;
 if(!loggedIn&&!(window.__FLX_ME||{}).otpRequired&&!loginTouched)loginMode="pw";
 if(!loggedIn)return `<div class="page" style="max-width:480px"><button class="back" data-act="unrole">${I.back}All logins</button><h1 class="title">Player log in</h1><p class="sub">Log in with a 6-digit WhatsApp code, or your password.</p>
  ${loginSent?`<p class="muted" style="margin:0 0 8px">Enter the 6-digit code we sent.</p>${otpBoxes(6)}<button class="btn full" data-act="login">Log in</button><div style="display:flex;justify-content:space-between;font-size:14px;margin:12px 0">${FLX.live?"":'<button class="lnk" data-act="fill-otp">Paste code</button>'}<button class="lnk" data-act="send">Resend code</button><button class="lnk" data-act="unrole">Start over</button></div>`:
  `<div class="seg${(window.__FLX_ME||{}).otpRequired?"":" is-hidden"}" role="group"><button type="button" aria-pressed="${loginMode==="phone"}" data-act="lmode" data-v="phone">WhatsApp Mobile</button><button type="button" aria-pressed="${loginMode==="email"}" data-act="lmode" data-v="email">Email</button><button type="button" aria-pressed="${loginMode==="pw"}" data-act="lmode" data-v="pw">Password</button></div>
  ${loginMode==="pw"?`${pwBy==="email"?`<div class="field"><label for="l-e">Email</label><input id="l-e" class="inp" type="email" placeholder="you@example.com" autocomplete="username"></div>`:`<div class="field"><label for="l-pp">Mobile number</label>${phoneField("l-pp","")}</div>`}<div class="field"><label for="l-pw">Password</label><input id="l-pw" class="inp" type="password" autocomplete="current-password"></div><button class="btn full" data-act="pwlogin">Log in</button><div class="ra-row"><button type="button" class="lnk" data-act="pwby">${pwBy==="email"?"Use mobile number instead":"Use email instead"}</button>${(window.__FLX_ME||{}).otpRequired?`<a class="lnk" href="#/reset">Forgot password?</a>`:`<span class="muted" style="font-size:13px">Forgot it? Ask the organiser to reset it.</span>`}</div>`:loginMode==="phone"?`<div class="field"><label for="l-p">Mobile number</label>${phoneField("l-p","")}</div><p class="muted" style="font-size:13px;margin:0 0 12px">Your 6-digit verification code arrives on WhatsApp.</p>`:`<div class="field"><label for="l-e">Email</label><input id="l-e" class="inp" type="email" placeholder="you@example.com"></div>`}
  ${loginMode==="pw"?"":'<button class="btn full" data-act="send">Send code</button>'}`}<div class="create-acc"><p>New to Flexon?</p><a class="btn sec full" href="#/register">Create new account</a></div></div>`;
  const list=me.entries||myEntries;const pCode=(me.player&&me.player.code)||"";
  const pl=me.player||{},capt=me.captainOf||[];
  const ini=dispName.split(" ").filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase();
  const sexL={M:"Male",F:"Female",X:"Other"}[pl.gender]||"";
  const facts=[pl.age?pl.age+" yrs":"",pl.age&&sexL?sexL:"",pl.dupr_singles?"DUPR singles "+(+pl.dupr_singles).toFixed(3):"",pl.dupr_doubles?"DUPR doubles "+(+pl.dupr_doubles).toFixed(3):"",pl.dupr_id?"DUPR ID "+pl.dupr_id:""].filter(Boolean);
  return `<div class="page"><div class="me-head"><span class="av xl" ${pl.photo_url?`style="background:var(--surface) center/cover no-repeat url('${esc(pl.photo_url)}')"`:""}>${pl.photo_url?"":esc(ini||"P")}</span><div style="min-width:0"><h1 class="title">${esc(dispName)}</h1><p class="sub">${dispPhone?`+91 ${esc(dispPhone)}`:esc(me.email||"Logged in")} ${me.phoneVerified?'<span class="tag ok" style="margin-left:6px">WhatsApp verified ✓</span>':""}</p></div></div>
  ${me.loggedIn?`<div class="me-facts">${facts.length?facts.map(f=>`<span class="tag line">${esc(f)}</span>`).join(""):'<span class="muted" style="font-size:13.5px">Add your age, sex and DUPR levels.</span>'}<a class="lnk" href="#/register?edit=1" style="font-size:14px">${pl.age?"Edit profile":"Complete profile"}</a></div>`:""}
  ${capt.length?`<h2 class="h">Team captain</h2><p class="muted" style="font-size:13.5px;margin:-4px 0 10px">You are logged in as a player. Open captain view to manage your team.</p><div class="list">${capt.map(c=>row({href:"/owner",left:`<span class="me-cap">${I.users}</span>`,t:esc(c.teamName),m:`${esc(c.tournamentName)}${c.until?`, captain until ${new Date(c.until).toLocaleDateString("en-IN",{day:"numeric",month:"short"})}`:""}`,right:'<span class="tag open">Captain view</span>'})).join("")}</div>`:""}
  ${openRegsHtml(me)}
  <div class="list">${(pCode&&P[pCode]?row({href:`#/p/${pCode}`,left:avatar(pCode),t:"My player profile",m:"Stats and tournament history"}):row({href:"#/register?edit=1",left:`<span class="av">${esc(ini||"P")}</span>`,t:"My player profile",m:"Stats appear after your first match. Edit your details"}))}</div>
  <h2 class="h">My entries (${list.length})</h2>${list.length?`<div class="list">${list.map(e=>row({href:`/t/${e.tournamentCode||e.t}`,t:esc(e.tournamentName||(tById(e.t)&&tById(e.t).name)||""),m:`${esc(e.category||e.cat)}, entry ${esc(e.entryNo||"#FX")}`,right:`<span class="tag ${e.status==="confirmed"||!e.status?"ok":"line"}">${esc(e.status||"Confirmed")}</span>`})).join("")}</div>`:`<p class="empty" style="padding:6px 0">No entries yet. <a class="lnk" href="#/tournaments">Find a tournament</a></p>`}
  <h2 class="h">Following</h2>${followed.size?`<div class="list">${[...followed].map(id=>mrow(mById(id))).join("")}</div>`:`<p class="empty" style="padding:6px 0">Tap Follow on any match to get alerts.</p>`}
  <button class="btn sec full" data-act="logout" style="margin-top:22px">Log out</button></div>`};

App.after=()=>{const ac=$("#acct");if(ac){const me=window.__FLX_ME||{};const nm=(me.name||"").trim();if(loggedIn&&nm){ac.textContent=nm.split(" ").filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase();ac.classList.add("in");ac.setAttribute("aria-label","My profile")}else{ac.textContent="Log in";ac.classList.remove("in");ac.removeAttribute("aria-label")}ac.toggleAttribute("aria-current",parse().name==="me")}const tl=$(".tabbar [data-tab=me] .tl");if(tl)tl.textContent=loggedIn?"Me":"Log in";const ab=$("#abadge"),un=alerts.filter(a=>a.unread).length;if(ab){ab.textContent=un;ab.style.display=un?"":"none"}$$("[data-alert]").forEach(el=>el.addEventListener("click",()=>{const a=alerts.find(x=>x.id==el.dataset.alert);if(a)a.unread=0}));const pq=$("#pq");if(pq)pq.addEventListener("input",()=>{$("#plist").innerHTML=plist(pq.value.toLowerCase())})};
Object.assign(Acts,{
 follow:a=>{const id=a.dataset.id;if(followed.has(id)){followed.delete(id);toast("Stopped following")}else{followed.add(id);toast("Following. You'll get an alert for each game and the result.")}render()},
 play:a=>{a.classList.toggle("playing")},
 next:()=>{const t=tById(parse().arg)||T[0];const c=$("input[name=cat]:checked");if(c)reg.cat=c.value;if($("#f-n")){reg.n=$("#f-n").value;reg.p=$("#f-p").value;reg.e=$("#f-e").value;if($("#f-b"))reg.dob=$("#f-b").value;if($("#f-t"))reg.tshirt=$("#f-t").value;if($("#f-d"))reg.dupr=$("#f-d").value}
   if(reg.step===2&&reg.skipOtp){reg.skipOtp=false;reg.step=4;render();scrollTo(0,0);return}
   if(reg.step===3){if(!otpFull()){toast("Enter all 6 digits");return}loggedIn=true}reg.step++;render();scrollTo(0,0)},
 "back-phone":()=>{reg.step=2;render()},
 "resend-otp":()=>{toast("Sending new code...")},
 pay:a=>{if(!$("#f-ok").checked){toast("Tick the box to accept the rules");return}sheet(`<div class="rzp-h"><div><b>Flexon Ventures</b><br><span>Razorpay secure checkout</span></div><span class="amt">${inr(a.dataset.amt)}</span></div><div class="list">${[["UPI","Google Pay, PhonePe, Paytm or any UPI app"],["Card","Visa, Mastercard, RuPay"],["Net banking","All major banks"]].map(([l,s])=>row({btn:true,act:"paid",t:l,m:s})).join("")}</div>`)},
 paid:()=>{closeSheet();const t=parse().arg;myEntries.push({t,cat:reg.cat||tById(t).cats[0]});reg.step=6;toast("Payment successful");render();scrollTo(0,0)},
 followt:a=>{const t=tById(a.dataset.id);sheet(`<h3>Follow ${esc(t.name)}</h3><p class="muted" style="margin:0 0 12px">Get schedule changes and results for what you pick.</p>
  <label class="opt"><input type="checkbox" name="fc" value="all" ${!followedT[t.id]||followedT[t.id].includes("all")?"checked":""}><span><b>Whole tournament</b><small>Every schedule change and final</small></span><span></span></label>
  ${t.cats.map(c=>`<label class="opt"><input type="checkbox" name="fc" value="${esc(c)}" ${followedT[t.id]&&followedT[t.id].includes(c)?"checked":""}><span><b>${esc(c)}</b><small>Matches, results and bracket</small></span><span></span></label>`).join("")}
  <div class="two" style="margin-top:6px">${followedT[t.id]?`<button class="btn sec" data-act="unfollowt" data-id="${t.id}">Unfollow</button>`:"<span></span>"}<button class="btn" data-act="followt2" data-id="${t.id}">Save</button></div>`)},
 followt2:a=>{const v=$$("input[name=fc]:checked").map(i=>i.value);if(!v.length){toast("Pick at least one");return}followedT[a.dataset.id]=v;closeSheet();toast("Following. Alerts show under the bell.");render()},
 unfollowt:a=>{delete followedT[a.dataset.id];closeSheet();render()},
 lmode:a=>{loginMode=a.dataset.v;loginTouched=true;render()},
 pwby:()=>{pwBy=pwBy==="email"?"phone":"email";render()},
 ch:a=>{$$("[data-act=ch]").forEach(b=>b.setAttribute("aria-pressed",b===a));reg.gender=a.textContent.trim()==="Female"?"F":"M"},
 send:()=>{loginSent=true;render()},
 pwlogin:()=>{loggedIn=true;toast("Logged in");render()},
 login:()=>{if(!otpFull()){toast("Enter all 6 digits");return}loggedIn=true;loginSent=false;toast("Logged in");render()},
 logout:()=>{loggedIn=false;loginRole=null;render()},
 role:()=>{loginRole="player";render()},
 unrole:()=>{loginRole=null;loginSent=false;render()}
});
window.addEventListener("hashchange",()=>{const r=parse();if(r.name!=="enter"&&reg.step===6){reg.step=1}});
const sp=$("#splash");if(sp){const keep=/[?&]splash=1/.test(location.search);if(STILL&&!keep)sp.remove();else if(!keep){sp.addEventListener("click",()=>sp.remove());setTimeout(()=>{sp.classList.add("out");setTimeout(()=>sp.remove(),450)},1700)}}
/* ---------------------------------------------------------------- account registration + password reset
   #/register: 1 Account (name, WhatsApp mobile [required], email [optional], password)
            → 2 WhatsApp code (single-use, registration only) → 3 Player profile (photo, age, sex,
              DUPR singles/doubles, DUPR ID; photo + DUPR optional) → 4 Done
   #/register?edit=1 reopens the profile step for a signed-in player.  #/register?phone=+91… prefills the mobile.
   #/reset: forgotten password by WhatsApp code. One mobile number = one account (enforced by the API). */
const CC=("IN 91 India|US 1 United States|GB 44 United Kingdom|AE 971 UAE|SA 966 Saudi Arabia|QA 974 Qatar|KW 965 Kuwait|OM 968 Oman|BH 973 Bahrain|SG 65 Singapore|MY 60 Malaysia|AU 61 Australia|NZ 64 New Zealand|CA 1 Canada|BD 880 Bangladesh|NP 977 Nepal|LK 94 Sri Lanka|PK 92 Pakistan|BT 975 Bhutan|MV 960 Maldives|AF 93 Afghanistan|AL 355 Albania|DZ 213 Algeria|AD 376 Andorra|AO 244 Angola|AR 54 Argentina|AM 374 Armenia|AT 43 Austria|AZ 994 Azerbaijan|BS 1 Bahamas|BB 1 Barbados|BY 375 Belarus|BE 32 Belgium|BZ 501 Belize|BJ 229 Benin|BO 591 Bolivia|BA 387 Bosnia and Herzegovina|BW 267 Botswana|BR 55 Brazil|BN 673 Brunei|BG 359 Bulgaria|BF 226 Burkina Faso|BI 257 Burundi|KH 855 Cambodia|CM 237 Cameroon|CV 238 Cape Verde|CF 236 Central African Republic|TD 235 Chad|CL 56 Chile|CN 86 China|CO 57 Colombia|KM 269 Comoros|CG 242 Congo|CD 243 Congo (DRC)|CR 506 Costa Rica|CI 225 Côte d'Ivoire|HR 385 Croatia|CU 53 Cuba|CY 357 Cyprus|CZ 420 Czechia|DK 45 Denmark|DJ 253 Djibouti|DM 1 Dominica|DO 1 Dominican Republic|EC 593 Ecuador|EG 20 Egypt|SV 503 El Salvador|GQ 240 Equatorial Guinea|ER 291 Eritrea|EE 372 Estonia|SZ 268 Eswatini|ET 251 Ethiopia|FJ 679 Fiji|FI 358 Finland|FR 33 France|GA 241 Gabon|GM 220 Gambia|GE 995 Georgia|DE 49 Germany|GH 233 Ghana|GR 30 Greece|GD 1 Grenada|GT 502 Guatemala|GN 224 Guinea|GW 245 Guinea-Bissau|GY 592 Guyana|HT 509 Haiti|HN 504 Honduras|HK 852 Hong Kong|HU 36 Hungary|IS 354 Iceland|ID 62 Indonesia|IR 98 Iran|IQ 964 Iraq|IE 353 Ireland|IL 972 Israel|IT 39 Italy|JM 1 Jamaica|JP 81 Japan|JO 962 Jordan|KZ 7 Kazakhstan|KE 254 Kenya|KI 686 Kiribati|KR 82 South Korea|KG 996 Kyrgyzstan|LA 856 Laos|LV 371 Latvia|LB 961 Lebanon|LS 266 Lesotho|LR 231 Liberia|LY 218 Libya|LI 423 Liechtenstein|LT 370 Lithuania|LU 352 Luxembourg|MO 853 Macau|MG 261 Madagascar|MW 265 Malawi|ML 223 Mali|MT 356 Malta|MH 692 Marshall Islands|MR 222 Mauritania|MU 230 Mauritius|MX 52 Mexico|FM 691 Micronesia|MD 373 Moldova|MC 377 Monaco|MN 976 Mongolia|ME 382 Montenegro|MA 212 Morocco|MZ 258 Mozambique|MM 95 Myanmar|NA 264 Namibia|NR 674 Nauru|NL 31 Netherlands|NI 505 Nicaragua|NE 227 Niger|NG 234 Nigeria|MK 389 North Macedonia|NO 47 Norway|PW 680 Palau|PS 970 Palestine|PA 507 Panama|PG 675 Papua New Guinea|PY 595 Paraguay|PE 51 Peru|PH 63 Philippines|PL 48 Poland|PT 351 Portugal|PR 1 Puerto Rico|RO 40 Romania|RU 7 Russia|RW 250 Rwanda|KN 1 Saint Kitts and Nevis|LC 1 Saint Lucia|VC 1 Saint Vincent|WS 685 Samoa|SM 378 San Marino|ST 239 São Tomé and Príncipe|SN 221 Senegal|RS 381 Serbia|SC 248 Seychelles|SL 232 Sierra Leone|SK 421 Slovakia|SI 386 Slovenia|SB 677 Solomon Islands|SO 252 Somalia|ZA 27 South Africa|SS 211 South Sudan|ES 34 Spain|SD 249 Sudan|SR 597 Suriname|SE 46 Sweden|CH 41 Switzerland|SY 963 Syria|TW 886 Taiwan|TJ 992 Tajikistan|TZ 255 Tanzania|TH 66 Thailand|TL 670 Timor-Leste|TG 228 Togo|TO 676 Tonga|TT 1 Trinidad and Tobago|TN 216 Tunisia|TR 90 Türkiye|TM 993 Turkmenistan|TV 688 Tuvalu|UG 256 Uganda|UA 380 Ukraine|UY 598 Uruguay|UZ 998 Uzbekistan|VU 678 Vanuatu|VA 39 Vatican City|VE 58 Venezuela|VN 84 Vietnam|YE 967 Yemen|ZM 260 Zambia|ZW 263 Zimbabwe").split("|").map(s=>{const [iso,dial,...n]=s.split(" ");return {iso,dial,name:n.join(" ")}});
const ccSel={};
/** Phone field with a country-code picker (default India +91). Reads back as E.164 via phoneOf(id). */
function phoneField(id,value,cc){const sel=cc||ccSel[id]||"IN";return `<div class="phone cc"><label class="sr" for="${id}-cc">Country code</label><select id="${id}-cc" class="ccs" data-cc-for="${id}">${CC.map(c=>`<option value="${c.iso}" ${c.iso===sel?"selected":""}>${c.iso} +${c.dial}</option>`).join("")}</select><input id="${id}" class="inp" type="tel" inputmode="numeric" maxlength="15" value="${esc(value||"")}" autocomplete="tel-national" placeholder="${sel==="IN"?"98300 00000":"Mobile number"}"></div>`}
function phoneOf(id){const el=$("#"+id);if(!el)return "";const d=el.value.replace(/\D/g,"");if(!d)return "";const iso=($("#"+id+"-cc")||{}).value||"IN";const c=CC.find(x=>x.iso===iso)||CC[0];return c.dial==="91"?d.replace(/^0+/,""):"+"+c.dial+d.replace(/^0+/,"")}
function splitPhone(e164){if(!e164)return {cc:"IN",num:""};const s=String(e164);if(!s.startsWith("+"))return {cc:"IN",num:s.replace(/\D/g,"")};const d=s.slice(1);const c=[...CC].sort((a,b)=>b.dial.length-a.dial.length).find(x=>d.startsWith(x.dial))||CC[0];return {cc:c.iso,num:d.slice(c.dial.length)}}
window.FLXPhone=phoneOf;
document.addEventListener("change",e=>{const f=e.target.dataset&&e.target.dataset.ccFor;if(f){ccSel[f]=e.target.value;const i=$("#"+f);if(i){i.placeholder=e.target.value==="IN"?"98300 00000":"Mobile number";i.focus()}}});

const ra={step:1,n:"",e:"",p:"",cc:"IN",pw:"",code:"",age:"",sex:"",ds:"",dd:"",did:"",photo:null,photoUrl:"",busy:false,err:"",editing:false,sentAt:0};
const raApi=()=>window.FLX&&window.FLX.api;
function raField(id,label,input,hint){return `<div class="field"><label for="${id}">${label}</label>${input}${hint?`<small class="muted" style="font-size:12.5px">${hint}</small>`:""}</div>`}
function raCodeBoxes(){return `<div class="otp" role="group" aria-label="6-digit code">${[0,1,2,3,4,5].map(k=>`<input data-rc="${k}" inputmode="numeric" maxlength="1" autocomplete="${k?"off":"one-time-code"}" aria-label="Digit ${k+1}" value="${esc(ra.code[k]||"")}">`).join("")}</div>`}
const raCode=()=>$$("[data-rc]").map(i=>i.value).join("");
document.addEventListener("input",e=>{const k=e.target.dataset&&e.target.dataset.rc;if(k===undefined)return;const v=e.target.value.replace(/\D/g,"");
  if(v.length>1){const b=$$("[data-rc]");v.slice(0,6).split("").forEach((d,j)=>{if(b[j])b[j].value=d});(b[Math.min(v.length,6)-1]||e.target).focus();return}
  e.target.value=v;if(v&&e.target.nextElementSibling)e.target.nextElementSibling.focus()});
document.addEventListener("keydown",e=>{if(e.key==="Backspace"&&e.target.dataset&&e.target.dataset.rc!==undefined&&!e.target.value&&e.target.previousElementSibling)e.target.previousElementSibling.focus()});

App.views.register=q=>{
  const me=window.__FLX_ME||{};
  if(q.phone&&ra.step===1&&!ra.p&&ra.preQ!==q.phone){ra.preQ=q.phone;const s=splitPhone(q.phone);ra.p=s.num;ra.cc=s.cc;ccSel["ra-p"]=s.cc}
  if(q.edit&&me.loggedIn&&!ra.editing&&ra.step!==4){const pl=me.player||{};Object.assign(ra,{step:3,n:me.name||pl.full_name||"",age:pl.age?String(pl.age):"",sex:pl.age&&pl.gender?pl.gender:"",ds:pl.dupr_singles?String(+pl.dupr_singles):"",dd:pl.dupr_doubles?String(+pl.dupr_doubles):"",did:pl.dupr_id||"",photoUrl:pl.photo_url||"",editing:true,err:""})}
  if(!q.edit&&ra.step===1&&me.loggedIn)return `<div class="page" style="max-width:480px"><h1 class="title">You're signed in</h1><p class="sub">This account is already registered as ${esc(me.name||me.phone||"a player")}.</p><a class="btn full" href="#/me">Go to my profile</a></div>`;
  if(!FLX.live)return `<div class="page" style="max-width:480px"><h1 class="title">Create account</h1><p class="note warn">Registration needs the live site.</p></div>`;
  const otpReq=(window.__FLX_ME||{}).otpRequired===true;const L=otpReq?["Account","WhatsApp code","Player profile","Done"]:["Account","Player profile","Done"],s=ra.step;const sIdx=otpReq?s:(s<=1?1:s-1);
  const err=ra.err?`<p class="note warn" role="alert" style="margin:0 0 14px">${ra.err}</p>`:"";
  let b="";
  if(s===1)b=`<form id="ra-f1" novalidate>${err}
    ${raField("ra-n","Full name",`<input id="ra-n" class="inp" value="${esc(ra.n)}" autocomplete="name" required maxlength="80">`)}
    ${raField("ra-p","WhatsApp mobile number",phoneField("ra-p",ra.p,ra.cc),otpReq?"We send a one-time code on WhatsApp to confirm it's yours. One account per number.":"Your login and how organisers reach you. One account per number.")}
    ${raField("ra-e",`Email <span class="muted">(optional)</span>`,`<input id="ra-e" class="inp" type="email" value="${esc(ra.e)}" autocomplete="email" placeholder="you@example.com">`,"For receipts. You can also log in with it.")}
    ${raField("ra-pw","Password",`<input id="ra-pw" class="inp" type="password" value="${esc(ra.pw)}" autocomplete="new-password" minlength="8" required>`,"At least 8 characters.")}
    <button class="btn full" type="submit" ${ra.busy?"disabled":""}>${ra.busy?(otpReq?"Sending code…":"Creating account…"):(otpReq?"Send code on WhatsApp":"Create account")}</button>
    <p class="muted" style="font-size:12.5px;margin:10px 0 0;text-align:center">By continuing you agree to our <a class="lnk" href="/privacy">Privacy &amp; Data Policy</a>.</p>
    <p class="muted" style="font-size:14px;margin:10px 0 0;text-align:center">Already have an account? <a class="lnk" href="#/me">Log in</a></p></form>`;
  if(s===2){const wait=Math.max(0,30-Math.floor((Date.now()-ra.sentAt)/1000));b=`<form id="ra-f2c" novalidate>${err}
    <p class="muted" style="margin:0 0 8px">Enter the 6-digit code we sent on WhatsApp to <b style="color:var(--text)">${esc(ra.pe164Label||ra.p)}</b>.</p>${raCodeBoxes()}
    <button class="btn full" type="submit" ${ra.busy?"disabled":""}>${ra.busy?"Creating account…":"Verify and create account"}</button>
    <div class="ra-row"><button type="button" class="lnk" data-act="ra-resend" ${wait?"disabled":""}>${wait?`Resend in ${wait}s`:"Resend code"}</button><button type="button" class="lnk" data-act="ra-back">Change number</button></div></form>`;
    if(wait)setTimeout(()=>{if(parse().name==="register"&&ra.step===2&&!ra.busy){const keep=raCode();ra.code=keep;render()}},1000)}
  if(s===3){const sexBtn=(v,l)=>`<button type="button" aria-pressed="${ra.sex===v}" data-act="ra-sex" data-v="${v}">${l}</button>`;
    const pic=ra.photo?(ra.photoPreview||(ra.photoPreview=URL.createObjectURL(ra.photo))):ra.photoUrl;
    const ini=(ra.n||"P").split(" ").filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase();
    b=`<form id="ra-f2" novalidate>${err}
    <div class="ra-photo"><span class="av xl" ${pic?`style="background:var(--surface) center/cover no-repeat url('${esc(pic)}')"`:""}>${pic?"":esc(ini)}</span>
      <div><b style="display:block;font-size:15px">Profile picture <span class="muted" style="font-weight:400">(optional)</span></b><small class="muted" style="font-size:12.5px">JPG, PNG or WebP, up to 2 MB</small>
      <label class="btn sec ra-up">${pic?"Change photo":"Upload photo"}<input id="ra-ph" type="file" accept="image/jpeg,image/png,image/webp" hidden></label></div></div>
    <div class="two">${raField("ra-age","Age",`<input id="ra-age" class="inp" inputmode="numeric" maxlength="3" value="${esc(ra.age)}" required>`)}
      <div class="field"><span class="lab">Sex</span><div class="seg" role="group" aria-label="Sex" style="margin:0">${sexBtn("M","Male")}${sexBtn("F","Female")}${sexBtn("X","Other")}</div></div></div>
    <h2 class="h ra-h">DUPR <small class="muted">optional, add any time</small></h2>
    <div class="two">${raField("ra-ds","Singles level",`<input id="ra-ds" class="inp" inputmode="decimal" placeholder="e.g. 3.750" value="${esc(ra.ds)}">`)}${raField("ra-dd","Doubles level",`<input id="ra-dd" class="inp" inputmode="decimal" placeholder="e.g. 4.020" value="${esc(ra.dd)}">`)}</div>
    ${raField("ra-did","DUPR ID",`<input id="ra-did" class="inp" value="${esc(ra.did)}" maxlength="20" autocapitalize="characters" placeholder="e.g. 7XK2QM">`)}
    <button class="btn full" type="submit" ${ra.busy?"disabled":""}>${ra.busy?"Saving…":ra.editing?"Save profile":"Save and finish"}</button>
    ${ra.editing?"":`<p class="muted" style="font-size:13px;margin:12px 0 0;text-align:center">Age and sex are needed for category eligibility.</p>`}</form>`}
  if(s===4)b=`<div class="done"><span class="tick">${I.tick}</span><h2>Welcome, ${esc((ra.n||"player").split(" ")[0])}</h2><p class="muted">Your player account is ready and your WhatsApp number is verified. You log in as a player. If an organiser makes you a team captain for a tournament, that option appears on your profile.</p>
    <a class="btn full" href="#/tournaments" style="margin-top:14px">Find a tournament</a><a class="btn sec full" href="#/me" style="margin-top:8px">My profile</a></div>`;
  const title=ra.editing?"Edit profile":s===1?"Create account":s===2?"Check WhatsApp":s===3?"Your player profile":"You're in";
  return `<div class="page" style="max-width:560px">${s===1?backLink("#/me","Log in"):ra.editing?backLink("#/me","My profile"):""}<h1 class="title">${title}</h1>${!ra.editing&&s<4?`<div class="steps">${L.map((l,i)=>`<i class="${i<s?"on":""}"></i>`).join("")}</div><p class="step-l">Step ${sIdx} of ${L.length}: ${L[sIdx-1]}</p>`:""}${b}</div>`;
};
App.tabOf.register="me";
Acts["ra-sex"]=a=>{ra.sex=a.dataset.v;$$("[data-act=ra-sex]").forEach(x=>x.setAttribute("aria-pressed",x===a))};
Acts["ra-back"]=()=>{ra.step=1;ra.code="";ra.err="";render()};
Acts["ra-resend"]=()=>raRun(async()=>{await raApi()("auth/otp",{phone:ra.pe164,channel:"whatsapp",role:"player",purpose:"register"});ra.sentAt=Date.now();ra.code="";toast("New code sent on WhatsApp")});
function raKeep(){const ids={n:"ra-n",e:"ra-e",age:"ra-age",ds:"ra-ds",dd:"ra-dd",did:"ra-did"};for(const k in ids){const el=$("#"+ids[k]);if(el)ra[k]=el.value.trim()}const pw=$("#ra-pw");if(pw)ra.pw=pw.value;const p=$("#ra-p");if(p){ra.p=p.value.trim();ra.cc=($("#ra-p-cc")||{}).value||"IN"}if($("[data-rc]"))ra.code=raCode()}
const loginLink=' <a class="lnk" href="#/me">Log in instead</a>';
async function raRun(fn){if(ra.busy)return;raKeep();ra.err="";ra.busy=true;render();try{await fn()}catch(e){ra.err=esc(e.message||"Something went wrong")+(/already has an account/i.test(e.message||"")?loginLink:"")}ra.busy=false;if(parse().name==="register")render();if(ra.err){const al=$("[role=alert]");al&&al.scrollIntoView({block:"center"})}}
document.addEventListener("submit",e=>{
  if(e.target.id==="ra-f1"){e.preventDefault();raRun(async()=>{
    if(ra.n.length<2)throw new Error("Enter your full name");
    const phone=phoneOf("ra-p");const digits=ra.p.replace(/\D/g,"");
    if(!digits)throw new Error("Enter your WhatsApp mobile number");
    if(ra.cc==="IN"&&!/^[6-9]\d{9}$/.test(digits.replace(/^0+/,"")))throw new Error("Enter a valid 10-digit Indian mobile number");
    if(ra.cc!=="IN"&&(digits.length<6||digits.length>13))throw new Error("Enter a valid mobile number");
    if(ra.e&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(ra.e))throw new Error("Enter a valid email, or leave it empty");
    if(ra.pw.length<8)throw new Error("Password needs at least 8 characters");
    const c=CC.find(x=>x.iso===ra.cc)||CC[0];
    if(!(window.__FLX_ME||{}).otpRequired){
      try{await raApi()("auth/register",{name:ra.n,phone,password:ra.pw,email:ra.e||undefined});ra.pw="";ra.step=3;loggedIn=true;try{window.__FLX_ME=await raApi()("auth/me")}catch{}scrollTo(0,0);return}
      catch(e){if(!/6-digit code/.test(e.message||""))throw e;window.__FLX_ME={...(window.__FLX_ME||{}),otpRequired:true}}
    }
    await raApi()("auth/otp",{phone,channel:"whatsapp",role:"player",purpose:"register"});ra.pe164=phone;ra.pe164Label=`+${c.dial} ${digits}`;ra.sentAt=Date.now();ra.code="";ra.step=2;scrollTo(0,0)})}
  if(e.target.id==="ra-f2c"){e.preventDefault();raRun(async()=>{
    if(!/^\d{6}$/.test(ra.code))throw new Error("Enter all 6 digits");
    await raApi()("auth/register",{name:ra.n,phone:ra.pe164,code:ra.code,password:ra.pw,email:ra.e||undefined});
    ra.pw="";ra.code="";ra.step=3;loggedIn=true;
    try{window.__FLX_ME=await raApi()("auth/me")}catch{}
    scrollTo(0,0)})}
  if(e.target.id==="ra-f2"){e.preventDefault();raRun(async()=>{
    const age=+ra.age;if(!Number.isInteger(age)||age<5||age>100)throw new Error("Enter your age (5 to 100)");
    if(!ra.sex)throw new Error("Choose your sex");
    const lvl=(v,l)=>{if(!v)return null;const n=+v;if(!(n>=1&&n<=8))throw new Error(l+" DUPR level must be between 1.000 and 8.000");return Math.round(n*1000)/1000};
    const ds=lvl(ra.ds,"Singles"),dd=lvl(ra.dd,"Doubles");
    if(ra.did&&!/^[A-Za-z0-9-]{3,20}$/.test(ra.did))throw new Error("DUPR ID should be letters and numbers");
    if(ra.photo){const fd=new FormData();fd.append("photo",ra.photo);const r=await fetch("/api/profile/photo",{method:"POST",body:fd,credentials:"same-origin"});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error((j.error&&(j.error.message||j.error))||"Photo upload failed");ra.photoUrl=j.url;ra.photo=null;ra.photoPreview=null}
    await raApi()("profile",{name:ra.editing?ra.n:undefined,age,gender:ra.sex,duprSingles:ds,duprDoubles:dd,duprId:ra.did||null},"PATCH");
    try{window.__FLX_ME=await raApi()("auth/me")}catch{}
    if(ra.editing){ra.editing=false;ra.step=1;toast("Profile saved");location.hash="#/me";return}
    ra.step=4;scrollTo(0,0)})}
  if(e.target.id==="rs-f1"){e.preventDefault();rsRun(async()=>{
    const phone=rs.pv;if(!phone)throw new Error("Enter your WhatsApp mobile number");
    const r=await raApi()("auth/otp",{phone,channel:"whatsapp",role:"player",purpose:"reset_password"});
    if(r&&r.needsRegister){location.hash="#/register?phone="+encodeURIComponent(phone.startsWith("+")?phone:"+91"+phone);toast("No account uses this number. Create one.");return}
    rs.phone=phone;rs.step=2;rs.sentAt=Date.now()})}
  if(e.target.id==="rs-f2"){e.preventDefault();rsRun(async()=>{
    const code=rs.cv||"",pw=rs.pwv||"";
    if(!/^\d{6}$/.test(code))throw new Error("Enter all 6 digits");
    if(pw.length<8)throw new Error("New password needs at least 8 characters");
    await raApi()("auth/reset",{phone:rs.phone,code,password:pw});
    loggedIn=true;try{window.__FLX_ME=await raApi()("auth/me")}catch{}
    rs.step=1;toast("Password changed. You're logged in.");location.hash="#/me"})}
});
document.addEventListener("change",e=>{if(e.target.id!=="ra-ph")return;const f=e.target.files&&e.target.files[0];if(!f)return;
  if(!/^image\/(jpeg|png|webp)$/.test(f.type)){toast("Use a JPG, PNG or WebP photo");return}
  if(f.size>2*1024*1024){toast("Photo must be under 2 MB");return}
  raKeep();ra.photo=f;ra.photoPreview=null;render()});
window.addEventListener("hashchange",()=>{const n=parse().name;if(n!=="register"){if(ra.step===4||ra.editing){ra.step=1;ra.editing=false}ra.err=""}if(n!=="reset"){rs.err=""}});

/* forgotten password */
const rs={step:1,phone:"",err:"",busy:false,sentAt:0};
async function rsRun(fn){if(rs.busy)return;const pi=$("#rs-p");if(pi){rs.num=pi.value;rs.cc=($("#rs-p-cc")||{}).value||"IN";rs.pv=phoneOf("rs-p")}if($("[data-rc]"))rs.cv=raCode();const pw=$("#rs-pw");if(pw)rs.pwv=pw.value;rs.err="";rs.busy=true;render();try{await fn()}catch(e){rs.err=esc(e.message||"Something went wrong")}rs.busy=false;if(parse().name==="reset")render()}
App.views.reset=()=>{const err=rs.err?`<p class="note warn" role="alert" style="margin:0 0 14px">${rs.err}</p>`:"";
  const body=rs.step===1?`<form id="rs-f1" novalidate>${err}${raField("rs-p","WhatsApp mobile number",phoneField("rs-p",rs.num||"",rs.cc),"We send a one-time code on WhatsApp to the number on your account.")}<button class="btn full" type="submit" ${rs.busy?"disabled":""}>${rs.busy?"Sending…":"Send code on WhatsApp"}</button></form>`
  :`<form id="rs-f2" novalidate>${err}<p class="muted" style="margin:0 0 8px">Enter the 6-digit code from WhatsApp, then choose a new password.</p>${raCodeBoxes()}${raField("rs-pw","New password",`<input id="rs-pw" class="inp" type="password" autocomplete="new-password" minlength="8">`,"At least 8 characters.")}<button class="btn full" type="submit" ${rs.busy?"disabled":""}>${rs.busy?"Saving…":"Set new password"}</button><div class="ra-row"><button type="button" class="lnk" data-act="rs-back">Use a different number</button></div></form>`;
  return `<div class="page" style="max-width:480px">${backLink("#/me","Log in")}<h1 class="title">Reset password</h1>${body}<p class="muted" style="font-size:14px;margin:16px 0 0;text-align:center">No account yet? <a class="lnk" href="#/register">Create one</a></p></div>`};
App.tabOf.reset="me";
Acts["rs-back"]=()=>{rs.step=1;rs.err="";render()};

/* ---------------------------------------------------------------- tournament registration form (live)
   #/enter/<code>: category (by format: singles / pairs; team entries are organiser-only), details filled in
   from the player's profile, the organiser's extra questions (if any), rules, then straight to payment.
   The player's profile page lists every tournament whose registration is open. */
const te={code:"",data:null,loading:false,err:"",busy:false,cat:"",partner:"",pphone:"",find:false,ans:{},ok:false,done:null};
const teApi=()=>window.FLX&&window.FLX.api;
async function teLoad(code,force){if((te.loading===code)||(!force&&te.code===code&&te.data))return;te.loading=code;te.err="";if(te.code!==code){Object.assign(te,{code,data:null,cat:"",partner:"",pphone:"",find:false,ans:{},ok:false,done:null})}
  let d=null,err="";try{d=await teApi()("tournaments/"+encodeURIComponent(code)+"/entry")}catch(e){err=e.message}
  if(te.code!==code)return; /* a newer tournament was opened meanwhile: drop this response */
  te.loading=false;if(d){te.data=d;const first=d.categories.find(c=>c.selfEntry&&!c.entered&&!c.full);if(!te.cat&&first)te.cat=first.name}else te.err=err;if(parse().name==="enter")render()}
function teQ(f){const v=te.ans[f.key]??"";const req=f.mode==="required"?"":` <span class="muted">(optional)</span>`;const id="tq-"+f.key;
  if(f.type==="select")return raField(id,esc(f.label)+req,`<select id="${id}" class="inp" data-tq="${f.key}"><option value="">Choose</option>${(f.options||[]).map(o=>`<option ${o===v?"selected":""}>${esc(o)}</option>`).join("")}</select>`);
  if(f.type==="yesno")return `<div class="field"><span class="lab">${esc(f.label)}${req}</span><div class="seg" role="group" style="margin:0">${["Yes","No"].map(o=>`<button type="button" data-act="te-yn" data-k="${f.key}" data-v="${o}" aria-pressed="${v===o}">${o}</button>`).join("")}</div></div>`;
  const type=f.type==="number"?"number":f.type==="date"?"date":f.type==="email"?"email":"text";
  return raField(id,esc(f.label)+req,`<input id="${id}" class="inp" type="${type}" data-tq="${f.key}" value="${esc(v)}" maxlength="200">`)}
function teLive(id){
  const me=window.__FLX_ME||{};
  if(!me.loggedIn)return `<div class="page" style="max-width:480px">${backLink("#/tournaments","Events")}<h1 class="title">Register</h1><p class="sub">Log in or create a free player account to register. Your profile fills in the form for you.</p><a class="btn full" href="#/me">Log in</a><a class="btn sec full" href="#/register" style="margin-top:8px">Create new account</a></div>`;
  if(te.code!==id||(!te.data&&!te.err))teLoad(id);
  if(!te.data)return `<div class="page" style="max-width:560px">${te.err?`<p class="note warn">${esc(te.err)}</p>`:`<p class="muted">Loading registration form…</p>`}</div>`;
  const d=te.data,t=d.tournament,p=d.profile;
  const head=`${backLink(`/t/${t.code}`,t.name)}<h1 class="title">Register</h1><p class="sub">${esc(t.name)}${t.venue?`, ${esc(t.venue)}`:""}</p>`;
  if(te.done){const r=te.done;return `<div class="page" style="max-width:560px"><div class="done"><span class="tick">${I.tick}</span><h2>${r.status==="waitlist"?"You're on the waitlist":r.status==="review"?"Entry sent for review":"You're in!"}</h2><p class="muted">${esc(t.name)}, ${esc(te.cat)}. Entry ${esc(r.entryNo||"")}.</p><a class="btn full" href="/t/${esc(t.code)}" style="margin-top:14px">Tournament page</a><a class="btn sec full" href="#/me" style="margin-top:8px">My entries</a></div></div>`}
  if(!d.open)return `<div class="page" style="max-width:560px">${head}<p class="note warn">Registration is not open for this tournament.</p></div>`;
  const cats=d.categories;const self=cats.filter(c=>c.selfEntry);
  if(!self.length)return `<div class="page" style="max-width:560px">${head}<p class="note warn">This is a team event. Teams and captains are added by the organiser. Ask them to add you to a team.</p></div>`;
  const sel=cats.find(c=>c.name===te.cat);const fee=t.fee;
  const gate=d.missing.length?`<div class="note warn" style="display:block"><b>Before you register</b><p class="muted" style="margin:4px 0 10px;font-size:13.5px">Please ${esc(d.missing.join(", "))}.</p><a class="btn sec" style="height:40px" href="${d.missing.some(m=>/WhatsApp/.test(m))?"#/me":"#/register?edit=1"}">${d.missing.some(m=>/WhatsApp/.test(m))?"Verify on my profile":"Complete my profile"}</a></div>`:"";
  const sex={M:"Male",F:"Female",X:"Other"}[p.gender]||"—";
  const err=te.err?`<p class="note warn" role="alert" style="margin:0 0 14px">${esc(te.err)}</p>`:"";
  return `<div class="page" style="max-width:560px">${head}${err}${gate}
  <h2 class="h ra-h">Category</h2>
  ${cats.map(c=>{const dis=!c.selfEntry||c.entered||c.full;return `<label class="opt ${dis?"dim":""}"><input type="radio" name="tcat" value="${esc(c.name)}" ${te.cat===c.name?"checked":""} ${dis?"disabled":""}><span><b>${esc(c.name)}</b><small>${esc(c.format)} · ${c.participant==="pair"?"Doubles pair":c.participant==="team"?"Team event (organiser adds teams)":"Individual"}${c.capacity?` · ${Math.max(0,c.capacity-c.taken)} of ${c.capacity} spots left`:""}</small></span><span class="num">${c.entered?`<span class="tag ok">Entered</span>`:c.full?`<span class="tag line">Full</span>`:fee?inr(fee):"Free"}</span></label>`}).join("")}
  ${sel&&sel.participant==="pair"?`<h2 class="h ra-h">Partner</h2>${t.findPartner?`<label class="opt"><input type="checkbox" id="te-find" ${te.find?"checked":""}><span><b>Find me a partner</b><small>The organiser pairs you with another player</small></span><span></span></label>`:""}
    <div id="te-pp" ${te.find?"hidden":""}>${raField("te-pn","Partner's name",`<input id="te-pn" class="inp" value="${esc(te.partner)}" maxlength="80" autocomplete="off">`)}${raField("te-ph","Partner's mobile number",phoneField("te-ph",te.pphone))}</div>`:""}
  <h2 class="h ra-h">Your details <small class="muted">from your profile</small></h2>
  <div class="te-prof">
    <span class="av" ${p.photo?`style="background:var(--surface) center/cover no-repeat url('${esc(p.photo)}')"`:""}>${p.photo?"":esc((p.name||"P").split(" ").filter(Boolean).map(w=>w[0]).slice(0,2).join("").toUpperCase())}</span>
    <dl><div><dt>Name</dt><dd>${esc(p.name||"—")}</dd></div><div><dt>Mobile</dt><dd>${esc(p.phone||"—")} ${!(window.__FLX_ME||{}).otpRequired?"":p.phoneVerified?'<span class="tag ok">Verified</span>':'<span class="tag line">Not verified</span>'}</dd></div>
    <div><dt>Email</dt><dd>${esc(p.email||"—")}</dd></div><div><dt>Age · Sex</dt><dd>${p.age?esc(p.age):"—"} · ${sex}</dd></div>
    <div><dt>DUPR</dt><dd>${p.duprSingles?`S ${(+p.duprSingles).toFixed(3)}`:"S —"} · ${p.duprDoubles?`D ${(+p.duprDoubles).toFixed(3)}`:"D —"}${p.duprId?` · ID ${esc(p.duprId)}`:""}</dd></div></dl>
    <a class="lnk" href="#/register?edit=1">Edit</a></div>
  ${d.questions.length?`<h2 class="h ra-h">A few questions <small class="muted">from the organiser</small></h2>${d.questions.map(teQ).join("")}`:""}
  ${t.rules?`<details class="te-rules"><summary>Tournament rules</summary><p>${esc(t.rules)}</p></details>`:""}
  <label class="opt"><input type="checkbox" id="te-ok" ${te.ok?"checked":""}><span><b>I accept the tournament rules</b><small>${t.approval==="manual"?"The organiser reviews entries before confirming":"Entries are confirmed automatically"}</small></span><span></span></label>
  <button class="btn full" data-act="te-go" ${te.busy||d.missing.length||!sel||sel.entered||sel.full||!sel.selfEntry?"disabled":""}>${te.busy?"Please wait…":fee?`Continue to payment · ${inr(fee)}`:"Confirm registration"}</button></div>`}
const tePrev=App.views.enter;
App.views.enter=(q,id)=>FLX.live?teLive(id):tePrev(q,id);
function teKeep(){const c=$("input[name=tcat]:checked");if(c)te.cat=c.value;const pn=$("#te-pn");if(pn)te.partner=pn.value.trim();const ph=$("#te-ph");if(ph)te.pphone=ph.value.trim();const f=$("#te-find");if(f)te.find=f.checked;const ok=$("#te-ok");if(ok)te.ok=ok.checked;$$("[data-tq]").forEach(el=>{te.ans[el.dataset.tq]=el.value.trim()})}
document.addEventListener("change",e=>{if(parse().name!=="enter"||!FLX.live)return;if(e.target.name==="tcat"||e.target.id==="te-find"){teKeep();render()}});
Acts["te-yn"]=a=>{te.ans[a.dataset.k]=a.dataset.v;$$(`[data-act=te-yn][data-k="${a.dataset.k}"]`).forEach(x=>x.setAttribute("aria-pressed",x===a))};
Acts["te-go"]=async()=>{if(te.busy)return;teKeep();te.err="";const d=te.data;if(!d)return;
  try{
    const sel=d.categories.find(c=>c.name===te.cat);if(!sel)throw new Error("Pick a category");
    let partnerPhone;if(sel.participant==="pair"&&!te.find){if(te.partner.length<2)throw new Error("Enter your partner's name");partnerPhone=phoneOf("te-ph");if(!partnerPhone)throw new Error("Enter your partner's WhatsApp mobile")}
    for(const f of d.questions)if(f.mode==="required"&&!String(te.ans[f.key]??"").trim())throw new Error(`Answer: ${f.label}`);
    if(!te.ok)throw new Error("Tick the box to accept the rules");
    te.busy=true;render();
    const answers={};for(const f of d.questions){const v=te.ans[f.key];if(v!==undefined&&v!=="")answers[f.key]=f.type==="number"?+v:v}
    const res=await teApi()("entries",{tournament:d.tournament.code,category:sel.name,partnerName:sel.participant==="pair"&&!te.find?te.partner:undefined,partnerPhone,findPartner:sel.participant==="pair"&&te.find,rulesAccepted:true,answers});
    if(res.order){
      await new Promise((ok,no)=>{if(window.Razorpay)return ok();const s=document.createElement("script");s.src="https://checkout.razorpay.com/v1/checkout.js";s.onload=ok;s.onerror=()=>no(new Error("Could not load the payment page"));document.head.appendChild(s)});
      await new Promise((resolve,reject)=>{const me=window.__FLX_ME||{};const rz=new window.Razorpay({key:res.keyId,order_id:res.order.id,amount:res.order.amount,currency:"INR",name:"Flexon Ventures",description:res.description,prefill:{contact:me.phone||"",email:me.email||"",name:me.name||""},
        handler:p=>teApi()("payments/verify",p).then(resolve,reject),modal:{ondismiss:()=>reject(new Error("Payment cancelled. Your spot is held for a short while; try again."))}});rz.on("payment.failed",r=>reject(new Error(r.error.description)));rz.open()});
      res.status="confirmed";toast("Payment successful")}
    te.done=res;try{window.__FLX_ME=await teApi()("auth/me")}catch{}
  }catch(e){te.err=e.message||"Something went wrong";const al=$("[role=alert]");al&&al.scrollIntoView({block:"center"})}
  te.busy=false;render();if(te.done)scrollTo(0,0)};

/* Open registrations on the player's profile */
const openRegs={list:null,at:0};
async function loadOpenRegs(){if(!FLX.live||Date.now()-openRegs.at<60000)return;openRegs.at=Date.now();try{const r=await window.FLX.api("tournaments?status=upcoming");const today=new Date().toISOString().slice(0,10);
  openRegs.list=(r.tournaments||[]).filter(t=>!t.is_test&&(t.progress_step??0)<=2&&(!t.reg_open||t.reg_open<=today)&&(!t.reg_close||t.reg_close>=today));if(parse().name==="me")render()}catch{}}
function openRegsHtml(me){if(!me.loggedIn)return "";loadOpenRegs();const l=openRegs.list||[];const mineCodes=new Set((me.entries||[]).map(e=>e.tournamentCode));const todo=l.filter(t=>!mineCodes.has(t.code));
  if(!todo.length)return "";return `<h2 class="h">Open for registration</h2><div class="list">${todo.map(t=>row({href:`#/enter/${t.code}`,left:`<span class="me-cap" style="background:var(--court)">${I.trophy||I.users}</span>`,t:esc(t.name),m:`${new Date(t.start_date+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short"})}${t.reg_close?`, closes ${new Date(t.reg_close+"T00:00:00").toLocaleDateString("en-IN",{day:"numeric",month:"short"})}`:""}${t.fee_paise?`, ${inr(t.fee_paise/100)}`:", free"}`,right:'<span class="tag open">Register</span>'})).join("")}</div>`}

boot();
if(!STILL)setInterval(()=>{["m102","m103"].forEach(id=>{if(Math.random()>.55)return;const m=mById(id);m.log.push({w:Math.random()<m.bias?0:1,t:(m.log.at(-1)||{t:0}).t+.5});if(st(m).done){m.log.pop();return}
  const r=parse();if(r.name==="match"&&r.arg===id){const y=scrollY;render();scrollTo(0,y);return}
  $$(`[data-m="${id}"]`).forEach(el=>{const d=document.createElement("div");d.innerHTML=el.classList.contains("sc")?stripCard(m,el.getAttribute("href")):mrow(m,el.getAttribute("href"));const n=d.firstElementChild;n.classList.add("flash");el.replaceWith(n)})})},5200);


})();