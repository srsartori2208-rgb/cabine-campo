/* Cabine — app de apontamento de operações agrícolas (validação) */
"use strict";
{
const VERSAO="0.3.0";
const $=id=>document.getElementById(id);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const fmt=(n,d=0)=>(+n||0).toLocaleString("pt-BR",{minimumFractionDigits:d,maximumFractionDigits:d});
const hh=s=>{const t=Math.round((s||0)/60);return Math.floor(t/60)+"h"+String(t%60).padStart(2,"0")};
const dh=t=>new Date(t).toLocaleString("pt-BR",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- cadastros ---------- */
const OPS={
  pulv:{nome:"Pulverização",cor:"#22d3ee",faixa:5,vazao:1800},
  rocar:{nome:"Roçagem",cor:"#facc15",faixa:5},
  poda:{nome:"Poda mecanizada",cor:"#e879f9",faixa:5},
  colh:{nome:"Carregamento de colheita",cor:"#fb7185",faixa:5,capCx:610},
  adub:{nome:"Adubação",cor:"#a3e635",faixa:5},
  outra:{nome:"Outra operação",cor:"#cbd5e1",faixa:5}};
const MOTIVOS=[["Abastecimento","M3 22V6a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16M3 22h12M6 9h6M15 12h2a2 2 0 0 1 2 2v3a1 1 0 0 0 2 0V9l-3-3"],
  ["Espera de calda ou caminhão","M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18"],
  ["Quebra ou manutenção","M14 6l4-4 4 4-4 4M14 6l-9 9 4 4 9-9M3 21l3-3"],
  ["Chuva ou vento","M7 16a4 4 0 0 1 0-8 6 6 0 0 1 11 2 3 3 0 0 1 0 6M9 19l-1 2M13 19l-1 2M17 19l-1 2"],
  ["Refeição","M5 3v8a2 2 0 0 0 4 0V3M7 11v10M17 3c-2 2-2 6 0 8v10"],
  ["Outro","M5 12h.01M12 12h.01M19 12h.01"]];
const TIPOS=[["Praga ou doença","M12 3c3 0 5 2 5 5v3a5 5 0 0 1-10 0V8c0-3 2-5 5-5M3 13h4M17 13h4M4 7l3 2M20 7l-3 2M5 19l3-3M19 19l-3-3"],
  ["Falha ou planta morta","M12 21V11M12 11c-4 0-6-3-6-7 4 0 6 3 6 7M12 11c4 0 6-3 6-7-4 0-6 3-6 7M5 21h14"],
  ["Vazamento ou irrigação","M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11"],
  ["Cerca, estrada ou estrutura","M4 20V8M12 20V8M20 20V8M2 11h20M2 16h20"],
  ["Outro","M5 12h.01M12 12h.01M19 12h.01"]];
const ico=d=>`<svg viewBox="0 0 24 24" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const COR_EST={Trabalhando:"#16a34a",Manobra:"#ca8a04",Deslocamento:"#2563eb",Parado:"#dc2626","Sem GPS":"#64748b"};
const PARADO_MIN=120;   /* s parado até virar "Parado" e perguntar o motivo */
const VEL_MIN=0.7;      /* km/h abaixo disso conta como parado */

/* ---------- armazenamento ---------- */
const ler=(k,d)=>{try{const v=localStorage.getItem(k);return v?JSON.parse(v):d}catch(e){return d}};
const gravar=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
let CFG=Object.assign({operador:"",maquinas:"P-01 Pulverizador, R-01 Roçadeira, D-01 Podadora, C-01 Carreta de colheita, T-01 Trator de apoio",url:"",sim:false,simQ:"T01",simFator:10,faixa:5,limPar:15,limRef:60,vazao:1800,capCx:610,dispositivo:"tablet-"+uid().slice(-4)},ler("cab-cfg",{}));
if(!CFG.faixaRev){if(CFG.faixa===7)CFG.faixa=5;CFG.faixaRev=1;try{localStorage.setItem("cab-cfg",JSON.stringify(CFG))}catch(e){}}
/* pré-visualização dentro de outra página (ex.: Claude): sem GPS real, liga a simulação */
const PREVIEW=(()=>{try{return window.top!==window}catch(e){return true}})();
if(PREVIEW){document.documentElement.classList.add("preview");if(CFG.simAuto===undefined){CFG.sim=true;CFG.simAuto=1;CFG.simFator=10;try{localStorage.setItem("cab-cfg",JSON.stringify(CFG))}catch(e){}}}
let S=ler("cab-sessao",null);          /* operação em andamento */
let FILA=ler("cab-fila",[]);           /* registros aguardando envio */
let HIST=ler("cab-hist",[]);           /* últimos lançamentos (local) */
let OCO=ler("cab-oco",[]);             /* ocorrências (local, sem foto) */
const salvarS=()=>gravar("cab-sessao",S);const salvarCfg=()=>gravar("cab-cfg",CFG);
const maquinas=()=>CFG.maquinas.split(",").map(s=>s.trim()).filter(Boolean).map(s=>{const [id,...r]=s.split(" ");return{id,nome:r.join(" ")||id}});

/* ---------- relógio (acelera só no modo simulação) ---------- */
let simBase=null;
const agora=()=>CFG.sim&&simBase?simBase.t0+(performance.now()-simBase.p0)*CFG.simFator:Date.now();

/* ---------- mapa ---------- */
const map=L.map("map",{zoomControl:false,attributionControl:true});
L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",{maxZoom:19,attribution:"Esri"}).addTo(map);
L.imageOverlay("img/sat.jpg",SAT_BOUNDS,{attribution:"Imagem Google Earth · © 2026 Airbus"}).addTo(map);
const POL={};
QUADRAS.forEach(q=>{POL[q.id]=L.polygon(q.c,{color:q.cor,weight:2.5,fillOpacity:0,interactive:false}).addTo(map).bindTooltip(q.id,{permanent:true,direction:"center",className:"tl"})});
map.fitBounds(L.featureGroup(Object.values(POL)).getBounds(),{padding:[20,20]});
const ocoIcon=L.divIcon({className:"oc",iconSize:[28,26],iconAnchor:[14,24],html:'<svg viewBox="0 0 26 24" width="28" height="26"><path d="M13 2L25 22H1Z" fill="#f59e0b" stroke="#111" stroke-width="1.5"/><path d="M13 9v6M13 18v.5" stroke="#111" stroke-width="2.2" stroke-linecap="round"/></svg>'});
const pinOco=o=>L.marker([o.lat,o.lng],{icon:ocoIcon}).addTo(map).bindTooltip(`${o.tipo} · ${dh(o.t)}`.replace(/[<>&]/g,""),{direction:"top"});
OCO.forEach(pinOco);
const ZOOM_EST={Trabalhando:18,Manobra:18,Deslocamento:16};
let eu=null,seguir=true,zoomProx=false,auto=false,alvoZ=null,alvoDesde=0;
function marcaEu(lat,lng,head,cor,est){
  const html=`<svg viewBox="-26 -26 52 52" width="52" height="52"><g transform="rotate(${head||0})"><path d="M0-22L16 19L0 10L-16 19Z" fill="rgba(0,0,0,.35)" transform="translate(1.5 2)"/><path d="M0-22L16 19L0 10L-16 19Z" fill="${cor}" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></g></svg>`;
  if(!eu)eu=L.marker([lat,lng],{icon:L.divIcon({className:"eu",iconSize:[52,52],iconAnchor:[26,26],html}),interactive:false,zIndexOffset:1000}).addTo(map);
  else{eu.setLatLng([lat,lng]);const el=eu.getElement();if(el)el.innerHTML=html}
  if(zoomProx){zoomProx=false;seguir=true;alvoZ=null;moverAuto(()=>map.setView([lat,lng],ZOOM_EST[est]||17));return}
  if(!seguir)return;
  /* zoom automático pelo estado: perto trabalhando, longe em deslocamento (muda só depois de 5 s no mesmo estado) */
  const z=ZOOM_EST[est];const t=performance.now();
  if(z!==alvoZ){alvoZ=z;alvoDesde=t}
  const zAgora=map.getZoom();
  if(z&&z!==zAgora&&t-alvoDesde>5000){moverAuto(()=>map.setView([lat,lng],z,{animate:true}));return}
  const p=map.latLngToContainerPoint([lat,lng]),c=map.getSize().divideBy(2);
  if(p.distanceTo(c)>12)moverAuto(()=>map.panTo([lat,lng],{animate:true,duration:.8,easeLinearity:1}));
}
/* movimentos feitos pelo app não desligam o "seguir"; os do operador desligam */
function moverAuto(f){auto=true;f();clearTimeout(moverAuto.t);moverAuto.t=setTimeout(()=>auto=false,1200)}
function pararSeguir(){if(auto)return;seguir=false;$("bCentro").textContent="Seguir trator"}
map.on("dragstart",pararSeguir);map.on("zoomstart",pararSeguir);
$("bCentro").onclick=()=>{seguir=true;$("bCentro").textContent="Centralizar";alvoZ=null;if(fix)moverAuto(()=>map.setView([fix.lat,fix.lng],(S&&ZOOM_EST[S.estado])||17))};

/* ---------- geometria ---------- */
function dentro(lat,lng,c){let ins=false;for(let i=0,j=c.length-1;i<c.length;j=i++){const[yi,xi]=c[i],[yj,xj]=c[j];if((yi>lat)!==(yj>lat)&&lng<(xj-xi)*(lat-yi)/(yj-yi)+xi)ins=!ins}return ins}
function distBorda(lat,lng,c){const kx=111320*Math.cos(lat*Math.PI/180),ky=110540;let m=1e9;
  for(let i=0,j=c.length-1;i<c.length;j=i++){const ax=(c[j][1]-lng)*kx,ay=(c[j][0]-lat)*ky,bx=(c[i][1]-lng)*kx,by=(c[i][0]-lat)*ky,dx=bx-ax,dy=by-ay,l=dx*dx+dy*dy;
    let t=l?-(ax*dx+ay*dy)/l:0;t=Math.max(0,Math.min(1,t));m=Math.min(m,Math.hypot(ax+t*dx,ay+t*dy))}return m}
const metros=(a,b)=>L.latLng(a).distanceTo(b);
const quadraEm=(lat,lng)=>QUADRAS.find(q=>dentro(lat,lng,q.c));

/* ---------- GPS (real ou simulado) ---------- */
let fix=null,ant=null,wid=null,simT=null,rumo=[];
function novoFix(lat,lng,acc,vel,head,t){
  let v=vel,h=head;
  if(ant){const d=metros([ant.lat,ant.lng],[lat,lng]),dt=(t-ant.t)/1000;if(dt>0){if(v==null||isNaN(v))v=d/dt;if((h==null||isNaN(h))&&d>1.5)h=Math.atan2((lng-ant.lng)*Math.cos(lat*Math.PI/180),lat-ant.lat)*180/Math.PI}}
  if(h==null||isNaN(h))h=fix?fix.head:0;
  fix={lat,lng,acc,vel:(v||0)*3.6,head:h,t,dtFix:ant?t-ant.t:1000};ant={lat,lng,t};
  const est=S?S.estado:null;marcaEu(lat,lng,h,COR_EST[est]||"#1a73e8",est);
  if(!S)$("iniQ").textContent=(quadraEm(lat,lng)?"Você está na quadra "+quadraEm(lat,lng).id:"Fora das quadras")+` · GPS ±${Math.round(acc)} m`;
}
function iniciarGPS(){
  pararGPS();
  if(CFG.sim){if(!simBase)simBase={t0:Date.now(),p0:performance.now()};iniciarSim();return}
  simBase=null;
  if(!navigator.geolocation){toast("Este aparelho não oferece GPS.");return}
  wid=navigator.geolocation.watchPosition(p=>novoFix(p.coords.latitude,p.coords.longitude,p.coords.accuracy,p.coords.speed,p.coords.heading,p.timestamp||Date.now()),
    e=>{if(e.code===1){if(PREVIEW){CFG.sim=true;salvarCfg();toast("GPS bloqueado nesta pré-visualização: simulação ligada.");iniciarGPS()}else toast("Permita o acesso à localização para o app funcionar.")}},{enableHighAccuracy:true,maximumAge:0,timeout:30000});
}
function pararGPS(){if(wid!==null){navigator.geolocation.clearWatch(wid);wid=null}if(simT){clearInterval(simT);simT=null}}
/* simulação: percorre as linhas de plantio da quadra escolhida */
function linhas(q,ang,esp){
  const lat0=q.c.reduce((s,p)=>s+p[0],0)/q.c.length,lng0=q.c.reduce((s,p)=>s+p[1],0)/q.c.length;
  const kx=111320*Math.cos(lat0*Math.PI/180),ky=110540,a=ang*Math.PI/180,ca=Math.cos(a),sa=Math.sin(a);
  const P=q.c.map(([la,ln])=>{const x=(ln-lng0)*kx,y=(la-lat0)*ky;return[x*ca-y*sa,x*sa+y*ca]});
  const back=([u,v])=>{const x=u*ca+v*sa,y=-u*sa+v*ca;return[lat0+y/ky,lng0+x/kx]};
  const us=P.map(p=>p[0]),mn=Math.min(...us),mx=Math.max(...us),out=[];let i=0;
  for(let u=mn+esp/2;u<mx;u+=esp){const ys=[];for(let k=0,j=P.length-1;k<P.length;j=k++){const[a1,b1]=P[k],[a2,b2]=P[j];if((a1<=u)!==(a2<=u))ys.push(b1+(u-a1)*(b2-b1)/(a2-a1))}
    ys.sort((x,y)=>x-y);if(ys.length>=2&&ys[ys.length-1]-ys[0]>20){const v0=ys[0]+3,v1=ys[ys.length-1]-3;out.push(back([u,i%2?v1:v0]),back([u,i%2?v0:v1]));i++}}
  return out;
}
function iniciarSim(){
  const q=QUADRAS.find(x=>x.id===CFG.simQ)||QUADRAS[0],pts=linhas(q,6,CFG.faixa||5),sede=[-22.0533646,-47.0989803];
  const rota=pts.length?pts:[sede];let i=0,pos=rota[0].slice(),pausa=0;
  const vel=(S&&S.op==="poda"?2.5:S&&S.op==="colh"?3:S&&S.op==="rocar"?7:5.5)/3.6;
  simT=setInterval(()=>{
    const t=agora(),dt=CFG.simFator;  /* 1 s real = simFator s simulados */
    if(pausa>0||(S&&S.pausaOp)){pausa-=dt;novoFix(pos[0],pos[1],4,0,null,t);return}
    if(Math.random()<.002*dt)pausa=300;   /* paradas ocasionais de ~5 min */
    let rem=vel*dt;
    while(rem>0&&i<rota.length-1){const nx=rota[i+1],d=metros(pos,nx);if(d<=rem){pos=nx.slice();rem-=d;i++}else{pos=[pos[0]+(nx[0]-pos[0])*rem/d,pos[1]+(nx[1]-pos[1])*rem/d];rem=0}}
    if(i>=rota.length-1){i=0;rota.reverse()}
    const j=()=>(Math.random()-.5)*0.00002;novoFix(pos[0]+j(),pos[1]+j(),3+Math.random()*3,null,null,t);
  },1000);
}

/* ---------- trajeto trabalhado: faixa pintada no mapa e enviada no lançamento ---------- */
let TRAJ=ler("cab-traj",[]),trajAtivo=false,trajLinha=null,trajSalvo=0;
const trajLayer=L.layerGroup().addTo(map);
const corOp=()=>S&&OPS[S.op]?OPS[S.op].cor:"#22d3ee";
function larguraPx(){const c=map.getCenter(),mpp=156543.03*Math.cos(c.lat*Math.PI/180)/2**map.getZoom();return Math.max(3,(CFG.faixa||5)/mpp)}
function linhaTraj(pts){return L.polyline(pts,{color:corOp(),weight:larguraPx(),opacity:.45,lineCap:"butt",lineJoin:"round",interactive:false}).addTo(trajLayer)}
function trajPonto(prev,pt){
  const r=p=>[+p[0].toFixed(6),+p[1].toFixed(6)];
  if(!trajAtivo||!TRAJ.length){const seg=prev?[r(prev),r(pt)]:[r(pt)];TRAJ.push(seg);trajLinha=linhaTraj(seg);trajAtivo=true}
  else{const seg=TRAJ[TRAJ.length-1];if(metros(seg[seg.length-1],pt)>=4){seg.push(r(pt));trajLinha.addLatLng(pt)}}
  salvarTraj(false);
}
function salvarTraj(ja){const t=Date.now();if(ja||t-trajSalvo>15000){trajSalvo=t;if(!gravar("cab-traj",TRAJ)){/* sem espaço: guarda só os trechos mais novos */TRAJ=TRAJ.slice(-50);gravar("cab-traj",TRAJ)}}}
function redesenharTraj(){trajLayer.clearLayers();TRAJ.forEach(seg=>linhaTraj(seg));trajLinha=null;trajAtivo=false}
map.on("zoomend",()=>{const w=larguraPx();trajLayer.eachLayer(l=>l.setStyle({weight:w}))});
/* simplifica cada trecho (Douglas-Peucker, tolerância 1 m) para enviar menos pontos */
function simplificar(pts,tol){
  if(pts.length<3)return pts;const lat0=pts[0][0],kx=111320*Math.cos(lat0*Math.PI/180),ky=110540;
  const P=pts.map(p=>[(p[1]-pts[0][1])*kx,(p[0]-lat0)*ky]),keep=new Uint8Array(pts.length);keep[0]=keep[pts.length-1]=1;
  const pilha=[[0,pts.length-1]];
  while(pilha.length){const[a,b]=pilha.pop();let mx=0,ix=-1;const[ax,ay]=P[a],[bx,by]=P[b],dx=bx-ax,dy=by-ay,l=Math.hypot(dx,dy)||1;
    for(let i=a+1;i<b;i++){const dd=Math.abs(dy*P[i][0]-dx*P[i][1]+bx*ay-by*ax)/l;if(dd>mx){mx=dd;ix=i}}
    if(mx>tol){keep[ix]=1;pilha.push([a,ix],[ix,b])}}
  return pts.filter((_,i)=>keep[i]);
}
function enviarTraj(fimT){
  const segs=TRAJ.filter(s=>s.length>1).map(s=>simplificar(s,1));if(!segs.length)return;
  let dist=0;segs.forEach(s=>{for(let i=1;i<s.length;i++)dist+=metros(s[i-1],s[i])});
  enfileirar("trajeto",{id:S.id+"-traj",sessao:S.id,maquina:S.maq,operacao:OPS[S.op].nome,operador:S.operador,inicio:new Date(S.ini).toISOString(),fim:new Date(fimT).toISOString(),
    faixa_m:CFG.faixa||5,cor:OPS[S.op].cor,trechos:segs.length,pontos:segs.reduce((a,s)=>a+s.length,0),dist_km:+(dist/1000).toFixed(2),segs,dispositivo:CFG.dispositivo,simulado:!!CFG.sim});
}

/* ---------- operação ---------- */
function novaSessao(maq,op){
  S={id:uid(),maq:maq.id,maqNome:maq.nome,op,operador:CFG.operador,ini:agora(),ult:agora(),estado:"Sem GPS",desde:agora(),
    hT:0,hM:0,hD:0,hP:0,hS:0,paradas:{},parAtual:0,parMot:null,pausaOp:false,adiado:false,parqTmp:0,estMov:"Trabalhando",
    dist:0,area:0,cargas:0,porQ:{},qAtual:null,ultQ:null,ocos:0,lancado:false,lastPos:null};
  TRAJ=[];trajAtivo=false;trajLayer.clearLayers();salvarTraj(true);salvarS();
}
const porQ=id=>S.porQ[id]||(S.porQ[id]={hT:0,hM:0,hP:0,area:0,dist:0,paradas:{},cargas:0,ocos:0,ini:agora(),fim:agora()});
function addParada(seg){const qid=S.qAtual||S.ultQ;S.hP+=seg;S.parAtual+=seg;if(qid){porQ(qid).hP+=seg}}
function fecharParada(){
  if(S.parAtual>0){const k=S.parMot||"Sem motivo";S.paradas[k]=(S.paradas[k]||0)+S.parAtual;const qid=S.qAtual||S.ultQ;if(qid){const p=porQ(qid).paradas;p[k]=(p[k]||0)+S.parAtual}}
  S.parAtual=0;S.parMot=null;S.adiado=false;
}
function mudaEstado(e){if(S.estado!==e){if(S.estado==="Parado"&&e!=="Parado")fecharParada();S.estado=e;S.desde=agora()}}
/* chamado a cada segundo */
function passo(){
  if(!S)return;const t=agora();let dt=(t-S.ult)/1000;S.ult=t;if(dt<=0)return;
  if(dt>(CFG.sim?CFG.simFator*5:60)){S.hS+=dt;S.paradas["Sem registro (app fechado)"]=(S.paradas["Sem registro (app fechado)"]||0)+dt;dt=0}
  const ok=fix&&(t-fix.t)/1000<(CFG.sim?30*CFG.simFator:20);
  $("gpsAviso").hidden=!!ok||!S;
  if(S.pausaOp){mudaEstado("Parado");addParada(dt);return fim()}
  if(!ok){mudaEstado("Sem GPS");S.hS+=dt;return fim()}
  const q=quadraEm(fix.lat,fix.lng);S.qAtual=q?q.id:null;if(q){S.ultQ=q.id;porQ(q.id).fim=t}
  const prev=S.lastPos,d=prev?metros(prev,[fix.lat,fix.lng]):0;S.lastPos=[fix.lat,fix.lng];
  if(fix.vel<VEL_MIN){
    if(S.estado==="Parado"){addParada(dt);return fim()}
    S.parqTmp+=dt;
    if(S.parqTmp>=PARADO_MIN){const tmp=S.parqTmp;S.parqTmp=0;mudaEstado("Parado");S.parAtual=0;addParada(tmp);}
    else contaMov(S.estMov,dt,0,q);
    return fim();
  }
  if(S.parqTmp){S.parqTmp=0}
  /* manobra = curva (mudou >60° nos últimos 20 s) perto da cabeceira */
  const jan=Math.max(20000,3.5*(fix.dtFix||1000));rumo.push({t,h:fix.head});while(rumo.length&&t-rumo[0].t>jan)rumo.shift();
  const ang=(a,b)=>{let x=Math.abs(a-b)%360;return x>180?360-x:x};
  const curva=rumo.some(r=>ang(r.h,fix.head)>60);
  let e="Deslocamento";
  if(q){e=curva&&distBorda(fix.lat,fix.lng,q.c)<30?"Manobra":"Trabalhando"}
  S.estMov=e;mudaEstado(e);contaMov(e,dt,d,q);if(e==="Trabalhando")trajPonto(prev,[fix.lat,fix.lng]);else trajAtivo=false;fim();
}
function contaMov(e,dt,d,q){
  if(e==="Trabalhando"){S.hT+=dt;S.dist+=d;const a=d*(CFG.faixa||5)/1e4;S.area+=a;if(q){const p=porQ(q.id);p.hT+=dt;p.area+=a;p.dist+=d}}
  else if(e==="Manobra"){S.hM+=dt;if(q)porQ(q.id).hM+=dt}
  else S.hD+=dt;
}
function fim(){salvarS();render()}
setInterval(passo,1000);

/* ---------- telas ---------- */
let escMaq=null,escOp=null;
function telaIni(){
  $("telaIni").hidden=false;$("telaOp").hidden=true;$("bMaq").textContent="Cabine · v"+VERSAO+(CFG.sim?" · GPS simulado":"");
  $("iOper").value=CFG.operador;
  const ms=maquinas();$("gMaq").innerHTML=ms.map(m=>`<button class="esc" data-m="${esc(m.id)}" aria-pressed="${escMaq===m.id}"><b>${esc(m.id)}</b> ${esc(m.nome)}</button>`).join("");
  $("gOp").innerHTML=Object.entries(OPS).map(([k,o])=>`<button class="esc" data-o="${k}" aria-pressed="${escOp===k}"><i class="dot" style="background:${o.cor}"></i>${o.nome}</button>`).join("");
  $("hist").innerHTML=HIST.length?HIST.slice(0,6).map(r=>`<div><b>${esc(r.quadra)} · ${esc(OPS[r.op]?.nome||r.op)}</b> — ${esc(r.maquina)} · ${dh(r.fim)} · ${hh(r.h_trabalho_s)} trabalhando · ${fmt(r.area_ha,2)} ha ${r.enviado?"· enviado":"· aguardando envio"}</div>`).join(""):"<div>Nenhum lançamento ainda.</div>";
}
$("gMaq").onclick=e=>{const b=e.target.closest("button");if(b){escMaq=b.dataset.m;$("iErr").textContent="";telaIni()}};
$("gOp").onclick=e=>{const b=e.target.closest("button");if(b){escOp=b.dataset.o;$("iErr").textContent="";telaIni()}};
$("iOper").oninput=e=>{CFG.operador=e.target.value.trim();salvarCfg()};
$("bIni").onclick=()=>{
  if(!CFG.operador){$("iErr").textContent="Digite o nome do operador.";$("iOper").focus();return}
  if(!escMaq){$("iErr").textContent="Escolha a máquina.";return}
  if(!escOp){$("iErr").textContent="Escolha a operação.";return}
  novaSessao(maquinas().find(m=>m.id===escMaq),escOp);telaOp();iniciarGPS();manterTela();
};
function telaOp(){zoomProx=true;$("telaIni").hidden=true;$("telaOp").hidden=false;$("bCarga").hidden=S.op!=="colh";render()}
function render(){
  if(!S||$("telaOp").hidden)return;const o=OPS[S.op];
  $("bMaq").textContent=`${S.maq} · ${S.operador}`+(CFG.sim?" · GPS simulado":"");
  $("stBox").style.setProperty("--oc",o.cor);
  $("sQ").textContent=S.qAtual||(S.ultQ?"Fora (última: "+S.ultQ+")":"Fora das quadras");
  $("sOp").textContent=o.nome;
  const e=$("sEst");e.textContent=S.estado;e.style.background=COR_EST[S.estado]||"#64748b";
  $("sVel").textContent=fix?fmt(fix.vel,1)+" km/h":"";
  $("sDesde").textContent="desde "+new Date(S.ini).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit"});
  const ex=S.op==="pulv"?[fmt(S.area*(CFG.vazao||1800))+" L","Calda estimada"]:S.op==="colh"?[S.cargas+" ("+fmt(S.cargas*(CFG.capCx||610))+" cx)","Cargas"]:[fmt(S.dist/1000,1)+" km","Percorrido trabalhando"];
  const V=[[hh(S.hT),"Trabalhando"],[hh(S.hM),"Manobra"],[hh(S.hP),"Paradas"],[fmt(S.area,2)+" ha","Área"],ex,[hh(S.hD),"Deslocamento"]];
  $("met").innerHTML=V.map(([a,b])=>`<div><b>${a}</b><span>${b}</span></div>`).join("");
  const p=$("bPau");p.querySelector("span").textContent=S.pausaOp?"Retomar":"Pausar";p.classList.toggle("on",S.pausaOp);
  if(S.estado==="Parado"&&!S.pausaOp&&!S.parMot&&!S.adiado&&!folha)pedirMotivo(true);
  alarmes();
  if(folha==="auto"&&S.estado!=="Parado")fecharFolha();
}

/* ---------- alarmes: som e faixa vermelha ---------- */
const SEM_MOTIVO_MIN=3;
let somCtx=null,ultBipe=-Infinity;
document.addEventListener("pointerdown",()=>{try{if(!somCtx)somCtx=new (window.AudioContext||window.webkitAudioContext)();if(somCtx.state==="suspended")somCtx.resume()}catch(e){}},{passive:true});
function bipe(){try{if(!somCtx)return;const t=somCtx.currentTime;[0,.35,.7].forEach(d=>{const o=somCtx.createOscillator(),g=somCtx.createGain();o.type="square";o.frequency.value=1150;g.gain.setValueAtTime(.0001,t+d);g.gain.exponentialRampToValueAtTime(.5,t+d+.02);g.gain.exponentialRampToValueAtTime(.0001,t+d+.25);o.connect(g).connect(somCtx.destination);o.start(t+d);o.stop(t+d+.27)})}catch(e){}
  try{navigator.vibrate&&navigator.vibrate([300,150,300,150,300])}catch(e){}}
function alarmes(){
  const el=$("alerta");let a=null;
  if(S&&S.estado==="Parado"){
    const min=S.parAtual/60;
    if(!S.parMot&&min>=SEM_MOTIVO_MIN)a={tipo:"motivo",txt:`Parada sem motivo há ${Math.floor(min)} min`,btn:"Informar motivo",cada:30};
    else if(S.parMot){const lim=S.parMot==="Refeição"?CFG.limRef:CFG.limPar;
      if(min>=lim&&!(S.silencio&&agora()<S.silencio))a={tipo:"longa",txt:`Parado há ${Math.floor(min)} min · ${S.parMot} (limite ${lim} min)`,btn:"Ciente",cada:60}}
  }
  document.body.classList.toggle("alarme",!!a);
  if(!a){el.hidden=true;ultBipe=-Infinity;S&&(S.alarmeAtivo=false);return}
  if(el.dataset.t!==a.tipo){el.dataset.t=a.tipo;el.querySelector("button").textContent=a.btn}
  el.querySelector("span").textContent=a.txt;el.hidden=false;
  if(!S.alarmeAtivo){S.alarmeAtivo=true;S.alertas=(S.alertas||0)+1}
  const t=performance.now();if(t-ultBipe>a.cada*1000){ultBipe=t;bipe()}
}
$("alerta").querySelector("button").onclick=()=>{
  if(!S)return;
  if($("alerta").dataset.t==="motivo"){S.adiado=false;pedirMotivo(true)}
  else{S.silencio=agora()+5*60*1000;salvarS();alarmes()}
};

/* ---------- folhas ---------- */
let folha=null,fotoTmp=null;
function abrirFolha(t,html){folha=t;$("folha").innerHTML=html;$("veu").hidden=false}
function fecharFolha(){folha=null;$("veu").hidden=true;$("folha").innerHTML="";fotoTmp=null}
$("veu").onclick=e=>{if(e.target.id==="veu"&&folha!=="auto")fecharFolha()};
function pedirMotivo(auto){
  abrirFolha(auto?"auto":"pausa",`<h3>${auto?"Por que parou?":"Motivo da pausa"}</h3><p>${auto?`Parado há ${Math.max(2,Math.round(S.parAtual/60))} min. Toque uma opção.`:"O tempo conta como parada até você tocar em Retomar."}</p>
  <div class="cg">${MOTIVOS.map(([t,d],i)=>`<button class="cb" data-i="${i}">${ico(d)}<span>${t}</span></button>`).join("")}</div>
  <div class="cr"><button id="fDep">${auto?"Responder depois":"Cancelar"}</button><span></span></div>`);
  $("folha").querySelectorAll(".cb").forEach(b=>b.onclick=()=>{const m=MOTIVOS[+b.dataset.i][0];
    if(auto){S.parMot=m}else{if(S.estado==="Parado")fecharParada();S.pausaOp=true;S.parMot=m;mudaEstado("Parado")}
    salvarS();fecharFolha();render()});
  $("fDep").onclick=()=>{if(auto){S.adiado=true;salvarS()}fecharFolha()};
}
function ocorrencia(pre){
  abrirFolha("oco",`<h3>Nova ocorrência</h3><p>Fica marcada onde o trator está agora${S.qAtual?", na "+S.qAtual:""}.</p>
  <div class="cg">${TIPOS.map(([t,d],i)=>`<button class="cb" data-i="${i}" aria-pressed="false">${ico(d)}<span>${t}</span></button>`).join("")}</div>
  <div class="lbl">Foto (opcional)</div><input type="file" accept="image/*" capture="environment" id="fFoto"><div id="fPrev"></div>
  <div class="lbl">Observação (opcional)</div><input id="fObs" placeholder="Ex.: 3 plantas com sintoma na linha 12">
  <div class="erro" id="fErr"></div><div class="cr"><button id="fCan">Cancelar</button><button class="prim" id="fSal">Registrar</button></div>`);
  let tipo=pre||null;const marca=()=>$("folha").querySelectorAll(".cb").forEach(b=>b.setAttribute("aria-pressed",TIPOS[+b.dataset.i][0]===tipo));marca();
  $("folha").querySelectorAll(".cb").forEach(b=>b.onclick=()=>{tipo=TIPOS[+b.dataset.i][0];$("fErr").textContent="";marca()});
  $("fFoto").onchange=e=>{const f=e.target.files[0];if(!f)return;const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const k=Math.min(1,1024/Math.max(img.width,img.height)),c=document.createElement("canvas");c.width=Math.round(img.width*k);c.height=Math.round(img.height*k);c.getContext("2d").drawImage(img,0,0,c.width,c.height);fotoTmp=c.toDataURL("image/jpeg",.72);const pv=new Image();pv.src=fotoTmp;pv.className="cpv";$("fPrev").replaceChildren(pv);URL.revokeObjectURL(u)};img.src=u};
  $("fCan").onclick=fecharFolha;
  $("fSal").onclick=()=>{
    if(!tipo){$("fErr").textContent="Escolha o tipo da ocorrência.";return}
    if(!fix){$("fErr").textContent="Aguardando sinal de GPS para marcar o local.";return}
    const o={id:uid(),t:agora(),quadra:S.qAtual||S.ultQ||"",maquina:S.maq,operacao:OPS[S.op].nome,operador:S.operador,tipo,lat:+fix.lat.toFixed(7),lng:+fix.lng.toFixed(7),precisao_m:Math.round(fix.acc),obs:$("fObs").value.trim(),dispositivo:CFG.dispositivo,sessao:S.id};
    OCO.unshift({t:o.t,tipo,lat:o.lat,lng:o.lng});OCO=OCO.slice(0,300);gravar("cab-oco",OCO);pinOco(o);
    enfileirar("ocorrencia",{...o,foto:fotoTmp||""});S.ocos++;if(S.qAtual)porQ(S.qAtual).ocos++;salvarS();
    fecharFolha();toast("Ocorrência registrada: "+tipo);
  };
}
function finalizar(){
  const qs=Object.entries(S.porQ).filter(([,p])=>p.hT+p.hM+p.hP>30).sort((a,b)=>b[1].hT-a[1].hT);
  const maxT=qs.length?qs[0][1].hT:0;
  const marc={};qs.forEach(([k,p],i)=>{marc[k]=i===0||p.hT>=300||p.hT>=maxT*.2});
  const par={...S.paradas};if(S.parAtual>0){const k=S.parMot||"Sem motivo";par[k]=(par[k]||0)+S.parAtual}
  abrirFolha("fim",`<h3>Finalizar ${OPS[S.op].nome.toLowerCase()}</h3><p>${S.maq} · ${esc(S.operador)} · início ${dh(S.ini)}</p>
  <table class="ct"><tr><td>Trabalhando</td><td>${hh(S.hT)}</td></tr><tr><td>Manobra</td><td>${hh(S.hM)}</td></tr><tr><td>Deslocamento</td><td>${hh(S.hD)}</td></tr><tr><td>Paradas</td><td>${hh(S.hP+S.hS)}</td></tr>
  ${Object.entries(par).filter(([,s])=>s>0).map(([k,s])=>`<tr class="s"><td>${esc(k)}</td><td>${hh(s)}</td></tr>`).join("")}
  <tr><td>Área trabalhada</td><td>${fmt(S.area,2)} ha</td></tr><tr><td>Ocorrências</td><td>${S.ocos}</td></tr></table>
  <div class="lbl" style="margin-top:14px">Lançar em quais quadras? Toque para marcar ou desmarcar. Quadra desmarcada conta como deslocamento.</div>
  <div class="cg" id="fQs">${qs.length?qs.map(([k,p])=>`<button class="cb" data-q="${k}" aria-pressed="${marc[k]}"><b style="font-size:26px">${k}</b><span>${hh(p.hT)} trabalhando · ${fmt(p.area,2)} ha</span></button>`).join(""):'<p>Nenhuma quadra com tempo de trabalho. O lançamento fica sem quadra.</p>'}</div>
  <div class="erro" id="fErr"></div>
  <div class="cr"><button id="fVol">Continuar</button><button class="prim" id="fLan">Lançar e encerrar</button></div>`);
  $("fQs").querySelectorAll(".cb").forEach(b=>b.onclick=()=>{marc[b.dataset.q]=!marc[b.dataset.q];b.setAttribute("aria-pressed",marc[b.dataset.q]);$("fErr").textContent=""});
  $("fVol").onclick=fecharFolha;
  $("fLan").onclick=()=>{const sel=Object.keys(marc).filter(k=>marc[k]);if(qs.length&&!sel.length){$("fErr").textContent="Marque pelo menos uma quadra.";return}
    lancar(sel);TRAJ=[];trajAtivo=false;trajLayer.clearLayers();salvarTraj(true);fecharFolha();pararGPS();soltarTela();S=null;salvarS();escMaq=escOp=null;telaIni();toast("Operação lançada. Bom trabalho.")};
}
function lancar(sel){
  fecharParada();const fimT=agora();const todas=Object.entries(S.porQ).filter(([,p])=>p.hT+p.hM+p.hP>30);let qs=todas.filter(([k])=>!sel||sel.includes(k));
  const fora=todas.filter(([k])=>sel&&!sel.includes(k));const foraMov=fora.reduce((s,[,p])=>s+p.hT+p.hM,0);
  if(!qs.length)qs=[["",{hT:S.hT,hM:S.hM,hP:S.hP,area:S.area,paradas:S.paradas,ocos:S.ocos,ini:S.ini,fim:fimT}]];
  /* deslocamento e paradas fora de quadra são somados à quadra com mais trabalho */
  const maior=qs.reduce((a,b)=>b[1].hT>a[1].hT?b:a,qs[0]);
  qs.forEach(([qid,p])=>{
    const extraP=qid===maior[0]?Math.max(0,S.hP+S.hS-qs.reduce((s,[,x])=>s+x.hP,0)):0;
    const par=qid===maior[0]&&qs.length===1?S.paradas:p.paradas;
    const r={id:S.id+"-"+(qid||"x"),sessao:S.id,quadra:qid,maquina:S.maq,maquina_nome:S.maqNome,op:S.op,operacao:OPS[S.op].nome,operador:S.operador,
      inicio:new Date(p.ini).toISOString(),fim:new Date(qid?p.fim:fimT).toISOString(),
      h_trabalho_s:Math.round(p.hT),h_manobra_s:Math.round(p.hM),h_paradas_s:Math.round(p.hP+extraP),h_deslocamento_s:qid===maior[0]?Math.round(S.hD+foraMov):0,
      area_ha:+p.area.toFixed(3),calda_l:S.op==="pulv"?Math.round(p.area*(CFG.vazao||1800)):"",cargas:S.op==="colh"&&qid===maior[0]?S.cargas:"",caixas:S.op==="colh"&&qid===maior[0]?S.cargas*(CFG.capCx||610):"",
      paradas:Object.entries(par).filter(([,s])=>s>0).map(([k,s])=>k+" "+hh(s)).join("; "),ocorrencias:p.ocos||0,alertas:qid===maior[0]?(S.alertas||0):0,faixa_m:CFG.faixa||5,dispositivo:CFG.dispositivo,simulado:!!CFG.sim,versao:VERSAO};
    enfileirar("lancamento",r);HIST.unshift({...r,fim:Date.parse(r.fim),enviado:false});
  });
  enviarTraj(fimT);
  HIST=HIST.slice(0,50);gravar("cab-hist",HIST);
}

/* ---------- fila de envio para a planilha ---------- */
function enfileirar(tipo,dados){FILA.push({tipo,dados,tent:0});if(!gravar("cab-fila",FILA)){/* sem espaço: tira a foto */dados.foto="";gravar("cab-fila",FILA)}sinc()}
let enviando=false;
async function sinc(){
  pintaSinc();if(enviando||!FILA.length||!CFG.url||!navigator.onLine)return;enviando=true;pintaSinc();
  try{
    while(FILA.length&&navigator.onLine){
      const it=FILA[0];
      const r=await fetch(CFG.url,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({tipo:it.tipo,dados:it.dados})});
      const j=await r.json().catch(()=>({}));
      if(!r.ok||!j.ok)throw new Error(j.erro||("HTTP "+r.status));
      FILA.shift();gravar("cab-fila",FILA);
      if(it.tipo==="lancamento"){const h=HIST.find(x=>x.id===it.dados.id);if(h){h.enviado=true;gravar("cab-hist",HIST)}}
    }
    ultimoErro="";
  }catch(e){ultimoErro=String(e.message||e)}
  enviando=false;pintaSinc();if(!S&&!$("telaIni").hidden)telaIni();
}
let ultimoErro="";
function pintaSinc(){
  const el=$("sinc"),i=el.querySelector("i"),t=el.querySelector("span");
  if(!CFG.url){i.style.background="#64748b";t.textContent=FILA.length?FILA.length+" a enviar (sem planilha)":"Sem planilha";return}
  if(!navigator.onLine){i.style.background="#f59e0b";t.textContent=FILA.length?"Offline · "+FILA.length+" a enviar":"Offline";return}
  if(enviando){i.style.background="#2563eb";t.textContent="Enviando…";return}
  if(ultimoErro&&FILA.length){i.style.background="#dc2626";t.textContent="Erro · "+FILA.length+" a enviar";return}
  i.style.background="#16a34a";t.textContent=FILA.length?FILA.length+" a enviar":"Tudo enviado";
}
addEventListener("online",sinc);addEventListener("offline",pintaSinc);setInterval(sinc,60000);

/* ---------- tela sempre ligada ---------- */
let trava=null;
async function manterTela(){try{if("wakeLock"in navigator&&S)trava=await navigator.wakeLock.request("screen")}catch(e){}}
function soltarTela(){try{trava&&trava.release()}catch(e){}trava=null}
document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible"){if(S)manterTela();passo()}});

/* ---------- voz ---------- */
/* ---------- botões ---------- */
function retomar(){fecharParada();S.pausaOp=false;mudaEstado(S.estMov||"Trabalhando");salvarS();render()}
function maisCarga(){S.cargas++;if(S.qAtual||S.ultQ)porQ(S.qAtual||S.ultQ).cargas++;salvarS();render();toast("Carga "+S.cargas+" registrada")}
$("bPau").onclick=()=>{if(S.pausaOp)retomar();else pedirMotivo(false)};
$("bOco").onclick=()=>ocorrencia(null);
$("bFim").onclick=finalizar;
$("bCarga").onclick=maisCarga;

/* ---------- ajustes ---------- */
$("bCfg").onclick=()=>{
  abrirFolha("cfg",`<h3>Ajustes</h3><p>Versão ${VERSAO} · aparelho ${esc(CFG.dispositivo)}</p>
  <div class="lbl">Endereço do script da planilha (Google Apps Script)</div><input id="cUrl" placeholder="https://script.google.com/macros/s/…/exec" value="${esc(CFG.url)}">
  <div class="lbl">Máquinas (código e nome, separadas por vírgula)</div><input id="cMaq" value="${esc(CFG.maquinas)}">
  <div class="grade"><div><div class="lbl">Faixa de trabalho (m)</div><input id="cFx" inputmode="decimal" value="${CFG.faixa}"></div><div><div class="lbl">Vazão de calda (L/ha)</div><input id="cVz" inputmode="decimal" value="${CFG.vazao}"></div>
  <div><div class="lbl">Caixas por carga</div><input id="cCx" inputmode="decimal" value="${CFG.capCx}"></div><div><div class="lbl">Modo simulação de GPS</div><select id="cSim"><option value="0">Desligado (GPS real)</option><option value="1" ${CFG.sim?"selected":""}>Ligado (teste no escritório)</option></select></div>
  <div><div class="lbl">Quadra simulada</div><select id="cSq">${QUADRAS.map(q=>`<option ${q.id===CFG.simQ?"selected":""}>${q.id}</option>`).join("")}</select></div><div><div class="lbl">Velocidade da simulação</div><select id="cSf">${[1,10,60].map(v=>`<option value="${v}" ${v==CFG.simFator?"selected":""}>${v}×</option>`).join("")}</select></div></div>
  <div class="grade"><div><div class="lbl">Alarme de parada longa (min)</div><input id="cLp" inputmode="numeric" value="${CFG.limPar}"></div><div><div class="lbl">Alarme na refeição (min)</div><input id="cLr" inputmode="numeric" value="${CFG.limRef}"></div></div>
  <div class="erro" id="cMsg"></div>
  <div class="cr"><button id="cTes">Testar envio</button><button id="cCsv">Baixar lançamentos (CSV)</button></div>
  <div class="cr"><button id="cCan">Fechar</button><button class="prim" id="cSal">Salvar</button></div>`);
  $("cCan").onclick=fecharFolha;
  $("cSal").onclick=()=>{
    const n=v=>parseFloat(String(v).replace(",","."));const u=$("cUrl").value.trim();
    if(u&&!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(u)){$("cMsg").textContent="O endereço deve começar com https://script.google.com/macros/s/ e terminar com /exec";return}
    const simAntes=CFG.sim;
    Object.assign(CFG,{url:u,maquinas:$("cMaq").value,faixa:n($("cFx").value)||5,vazao:n($("cVz").value)||0,capCx:n($("cCx").value)||0,sim:$("cSim").value==="1",limPar:Math.max(1,n($("cLp").value)||15),limRef:Math.max(1,n($("cLr").value)||60),simQ:$("cSq").value,simFator:+$("cSf").value});
    salvarCfg();fecharFolha();toast("Ajustes salvos");if(simAntes&&!CFG.sim){simBase=null;if(S){S.ult=Date.now();salvarS()}}if(S&&(simAntes!==CFG.sim||CFG.sim))iniciarGPS();else if(!S)iniciarGPS();sinc();if(!S)telaIni();
  };
  $("cTes").onclick=async()=>{const u=$("cUrl").value.trim();if(!u){$("cMsg").textContent="Cole o endereço do script primeiro.";return}
    $("cMsg").textContent="Testando…";try{const r=await fetch(u,{method:"POST",headers:{"Content-Type":"text/plain;charset=utf-8"},body:JSON.stringify({tipo:"teste",dados:{dispositivo:CFG.dispositivo,t:new Date().toISOString()}})});const j=await r.json();$("cMsg").textContent=j.ok?"Conexão com a planilha funcionando.":"A planilha respondeu com erro: "+(j.erro||"")}catch(e){$("cMsg").textContent="Não foi possível conectar: verifique o endereço e a internet."}};
  $("cCsv").onclick=()=>{const cab=["quadra","operacao","maquina","operador","inicio","fim","h_trabalho","h_manobra","h_paradas","h_deslocamento","area_ha","calda_l","cargas","paradas","ocorrencias","enviado"];
    const f=s=>String(Math.round((s||0)/36)/100).replace(".",",");
    const lin=HIST.map(r=>[r.quadra,r.operacao,r.maquina,r.operador,r.inicio,new Date(r.fim).toISOString(),f(r.h_trabalho_s),f(r.h_manobra_s),f(r.h_paradas_s),f(r.h_deslocamento_s),String(r.area_ha).replace(".",","),r.calda_l,r.cargas,r.paradas,r.ocorrencias,r.enviado?"sim":"não"].map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(";"));
    const a=document.createElement("a");a.href=URL.createObjectURL(new Blob(["﻿"+[cab.join(";"),...lin].join("\n")],{type:"text/csv"}));a.download="lancamentos-cabine.csv";a.click()};
};

/* ---------- avisos ---------- */
function toast(t){const d=$("toast");d.textContent=t;d.hidden=false;clearTimeout(d._t);d._t=setTimeout(()=>d.hidden=true,3500)}

/* ---------- início ---------- */
if(S){redesenharTraj();telaOp();iniciarGPS();manterTela();toast("Operação retomada")}else{telaIni();iniciarGPS()}
pintaSinc();sinc();
if("serviceWorker"in navigator)navigator.serviceWorker.register("sw.js").then(r=>{r.addEventListener("updatefound",()=>{const w=r.installing;w&&w.addEventListener("statechange",()=>{if(w.state==="installed"&&navigator.serviceWorker.controller)toast("Nova versão baixada. Ela abre na próxima vez que o app for aberto.")})})}).catch(()=>{});
/* para testes automatizados */
window.__cab={get S(){return S},get FILA(){return FILA},passo,map,get seguir(){return seguir}};
}
