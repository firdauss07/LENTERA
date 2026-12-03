{
'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const num=s=>{if(s==null)return null;const v=parseFloat(String(s).replace(',','.'));return Number.isFinite(v)?v:null};
const fmt=(v,d)=>v==null||!Number.isFinite(v)?'–':v.toLocaleString('id-ID',{minimumFractionDigits:d,maximumFractionDigits:d});
const fmtR=v=>v==null?'–':v>=1e6?'>1 MΩ':Math.round(v).toLocaleString('id-ID')+' Ω';

const WARNA={KERING:'#d6452f',LEMBAP:'#e0a526',JENUH:'#2f9e5b',NA:'#8b8178'};
const RGB={KERING:[214,69,47],LEMBAP:[224,165,38],JENUH:[47,158,91],NA:[139,129,120]};
const LAPIS={
  status:{judul:'Zona status tanah',kol:'lembap',satuan:'%',status:true},
  lembap:{judul:'Kelembapan tanah',kol:'lembap',satuan:'%',d:0,ramp:[[166,97,26],[223,194,125],[128,205,193],[1,133,113]]},
  alt:{judul:'Ketinggian dari GPS',kol:'alt',satuan:'m dpl',d:1,ramp:[[40,110,60],[150,190,90],[240,220,140],[190,120,70],[120,80,60]]},
  R:{judul:'Hambatan tanah (skala log)',kol:'R',satuan:'Ω',log:true,d:0,ramp:[[33,102,172],[146,197,222],[244,165,130],[178,24,43]]},
  suhu:{judul:'Suhu tanah',kol:'suhu',satuan:'°C',d:1,ramp:[[49,54,149],[171,217,233],[253,174,97],[165,0,38]]}
};
let semua=[],data=[],lapis='status',dasar='osm',sortK='titik',sortAsc=true,sumber='';

// ================== PARSER ==================
const ALIAS={titik:'titik',tanggal_utc:'tanggal',jam_utc:'jam',lintang:'lat',lat:'lat',bujur:'lon',lon:'lon',ketinggian_mdpl:'alt',alt_m:'alt',
  satelit:'sat',hdop:'hdop',sampel_gps:'sampel',suhu_c:'suhu',kelembapan_pct:'lembap',lembap_pct:'lembap',tegangan_v:'teg',arus_ma:'arus',
  hambatan_ohm:'R',status:'status',waktu_utc:'waktuUtc',eksplorasi:'eks'};
function barisData(o,eks){
  const t={titik:parseInt(o.titik,10),eks:o.eks!=null&&o.eks!==''?parseInt(o.eks,10):eks,lat:num(o.lat),lon:num(o.lon),alt:num(o.alt),sat:num(o.sat),hdop:num(o.hdop),
    sampel:num(o.sampel),suhu:num(o.suhu),lembap:num(o.lembap),teg:num(o.teg),arus:num(o.arus),R:num(o.R),status:(o.status||'').trim().toUpperCase(),tanggal:null,jam:null};
  if(o.tanggal&&/^\d{4}-\d{2}-\d{2}$/.test(o.tanggal))t.tanggal=o.tanggal;
  if(o.jam&&/^\d{2}:\d{2}:\d{2}$/.test(o.jam))t.jam=o.jam;
  if(!t.tanggal&&o.waktuUtc){const m=String(o.waktuUtc).match(/(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2}:\d{2})/);if(m){t.tanggal=m[1];t.jam=m[2]}}
  if(!Number.isFinite(t.titik)||t.lat==null||t.lon==null||Math.abs(t.lat)>90||Math.abs(t.lon)>180||(t.lat===0&&t.lon===0))return null;
  if(!['KERING','LEMBAP','JENUH'].includes(t.status))t.status='NA';
  if(!Number.isFinite(t.eks))t.eks=1;
  return t;
}
function uraiTeks(teks){
  const hasil=[],info={pengaturan:null,lewat:0};let kolom=null,eks=1;
  for(let baris of teks.split(/\r?\n/)){
    baris=baris.replace(/^\s*(\[?\d{1,2}:\d{2}:\d{2}(?:[.,]\d+)?\]?\s*(?:[<>]\s*)?)/,'').trim();
    if(!baris)continue;
    if(baris.startsWith('#')){
      const m=baris.match(/eksplorasi=(\d+)/);if(m)eks=parseInt(m[1],10);
      const n=baris.match(/EKSPLORASI BARU #(\d+)/);if(n)eks=parseInt(n[1],10);
      if(baris.startsWith('#pengaturan')){const p={};baris.slice(1).split(',').slice(1).forEach(kv=>{const[k,v]=kv.split('=');p[k]=num(v)});info.pengaturan=p}
      continue;
    }
    const sep=baris.includes(';')&&!baris.includes(',')?';':',';
    const sel=baris.split(sep).map(s=>s.trim());
    if(/^titik$/i.test(sel[0])){kolom=sel.map(s=>ALIAS[s.toLowerCase()]||null);continue}
    if(!/^\d+$/.test(sel[0])){info.lewat++;continue}
    let o={};
    if(kolom){kolom.forEach((k,i)=>{if(k)o[k]=sel[i]})}
    else o={titik:sel[0],lat:sel[1],lon:sel[2],suhu:sel[3],lembap:sel[4],teg:sel[5],arus:sel[6],R:sel[7],status:sel[8],waktuUtc:sel[9]};
    const t=barisData(o,eks);if(t)hasil.push(t);else info.lewat++;
  }
  return {titik:hasil,info};
}
function uraiJSON(teks){
  const j=JSON.parse(teks);
  if(j.format==='lentera-proyek'){return {titik:(j.data||[]).map(o=>barisData(o,o.eks||1)).filter(Boolean),info:{pengaturan:null,proyek:j.pengaturan||null,lewat:0}}}
  if(j.type==='FeatureCollection'){
    const t=[];for(const f of j.features||[]){if(!f.geometry||f.geometry.type!=='Point')continue;const p=f.properties||{},c=f.geometry.coordinates;
      const o={};for(const[k,v]of Object.entries(p)){const a=ALIAS[k.toLowerCase()];if(a)o[a]=v}
      o.lon=c[0];o.lat=c[1];if(c[2]!=null&&o.alt==null)o.alt=c[2];if(o.titik==null)o.titik=t.length+1;
      const r=barisData(o,1);if(r)t.push(r)}
    return {titik:t,info:{pengaturan:null,lewat:0}};
  }
  throw new Error('format JSON tidak dikenal');
}
function gabungkan(lama,baru){
  const peta=new Map(lama.map(d=>[d.eks+'-'+d.titik,d]));
  for(const d of baru){const k=d.eks+'-'+d.titik,l=peta.get(k);if(!l||(!l.tanggal&&d.tanggal)||l.alt==null&&d.alt!=null)peta.set(k,d)}
  return [...peta.values()].sort((a,b)=>a.eks-b.eks||a.titik-b.titik);
}

// ================== WAKTU ==================
function waktuWIB(d){
  if(!d.tanggal||!d.jam)return null;
  const t=new Date(d.tanggal+'T'+d.jam+'Z');if(isNaN(t))return null;
  const w=new Date(t.getTime()+7*3600e3);
  return w.toISOString().slice(0,16).replace('T',' ');
}
const isoUTC=d=>d.tanggal&&d.jam?d.tanggal+'T'+d.jam+'Z':null;

// ================== MUAT ==================
function muat(teks,nama){
  let h;
  try{h=/^\s*[{[]/.test(teks)?uraiJSON(teks):uraiTeks(teks)}catch(e){pesan('File tidak bisa dibaca: '+e.message);return}
  if(!h.titik.length){pesan('Tidak ada baris data yang terbaca. Pastikan file berisi data LENTERA (baris angka setelah judul kolom titik,...).');return}
  semua=$('gabung').checked?gabungkan(semua,h.titik):gabungkan([],h.titik);
  const p=h.info.pengaturan;
  if(p){if(p.batas_kering!=null)$('bk').value=p.batas_kering;if(p.batas_jenuh!=null)$('bj').value=p.batas_jenuh}
  if(h.info.proyek)terapkanPengaturan(h.info.proyek);
  sumber=nama;
  isiPilihEks(true);
  pesan(`${h.titik.length} titik terbaca dari ${nama}${h.info.lewat?`, ${h.info.lewat} baris lain dilewati`:''}.`);
  segarkan(true);simpanLokal();
}
function isiPilihEks(keTerakhir){
  const eks=[...new Set(semua.map(d=>d.eks))].sort((a,b)=>a-b),sel=$('pilihEks'),lama=sel.value;
  sel.innerHTML=eks.map(e=>`<option value="${e}">Eksplorasi #${e} (${semua.filter(d=>d.eks===e).length} titik)</option>`).join('')+(eks.length>1?'<option value="semua">Semua eksplorasi</option>':'');
  sel.value=keTerakhir||!lama?String(eks.at(-1)??''):lama;
  sel.disabled=eks.length<2;
}
function saring(){const v=$('pilihEks').value;data=v==='semua'||!v?semua.slice():semua.filter(d=>String(d.eks)===v)}
function pesan(t){$('msg').textContent=t}

// ================== PETA ==================
const peta=L.map('peta',{zoomControl:true,maxZoom:22,preferCanvas:false}).setView([-6.8915,107.6107],17);
L.control.scale({imperial:false,maxWidth:160}).addTo(peta);
const DASAR={
  osm:L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{maxNativeZoom:19,maxZoom:22,attribution:'© kontributor <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}),
  sat:L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',{maxNativeZoom:19,maxZoom:22,attribution:'Citra © Esri, Maxar, Earthstar Geographics'}),
  topo:L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',{maxNativeZoom:17,maxZoom:22,attribution:'© OpenStreetMap, SRTM | © <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)'})
};
let gagalTile=0;
Object.values(DASAR).forEach(l=>l.on('tileerror',()=>{if(++gagalTile>3)$('tileWarn').style.display='block'}).on('tileload',()=>{gagalTile=0;$('tileWarn').style.display='none'}));
DASAR.osm.addTo(peta);
const grupLapis=L.layerGroup().addTo(peta),grupKontur=L.layerGroup().addTo(peta),grupTitik=L.layerGroup().addTo(peta);
const penanda=new Map();
let medanAktif=null;

// kotak nilai kursor
const Baca=L.Control.extend({options:{position:'bottomleft'},onAdd(){const d=L.DomUtil.create('div','baca');d.textContent='Arahkan kursor ke peta';this._d=d;return d}});
const baca=new Baca().addTo(peta);

// proyeksi lokal (meter)
function proj(){
  const lat0=data.reduce((s,d)=>s+d.lat,0)/data.length,lon0=data.reduce((s,d)=>s+d.lon,0)/data.length;
  const kx=111320*Math.cos(lat0*Math.PI/180),ky=110540;
  return {lat0,lon0,kx,ky,ke:(lat,lon)=>[(lon-lon0)*kx,(lat-lat0)*ky],dari:(x,y)=>[lat0+y/ky,lon0+x/kx]};
}
function opsi(){
  let bk=parseFloat($('bk').value),bj=parseFloat($('bj').value);
  if(!Number.isFinite(bk))bk=30;if(!Number.isFinite(bj))bj=70;if(bj<bk)[bk,bj]=[bj,bk];
  return {bk,bj,pow:+$('pow').value,jang:+$('jang').value,op:+$('op').value,kelas:+$('kelas').value,kontur:$('kontur').checked,nomor:$('nomor').checked};
}
function statusDari(v,o){return v<o.bk?'KERING':v>o.bj?'JENUH':'LEMBAP'}

// bangun medan interpolasi IDW untuk satu kolom
function bangunMedan(kol,log,o,P,maksSel=240){
  const pts=data.filter(d=>d[kol]!=null&&(!log||d[kol]>0)).map(d=>{const[x,y]=P.ke(d.lat,d.lon);return {x,y,v:log?Math.log10(d[kol]):d[kol]}});
  if(!pts.length)return null;
  const semuaXY=data.map(d=>P.ke(d.lat,d.lon));
  const nn=semuaXY.map((a,i)=>Math.min(...semuaXY.filter((_,j)=>j!==i).map(b=>Math.hypot(a[0]-b[0],a[1]-b[1])),Infinity)).filter(Number.isFinite).sort((a,b)=>a-b);
  const spasi=nn.length?nn[Math.floor(nn.length/2)]:5;
  const batas=Math.max(spasi*o.jang,1.5);
  const xs=pts.map(p=>p.x),ys=pts.map(p=>p.y);
  const x0=Math.min(...xs)-batas,x1=Math.max(...xs)+batas,y0=Math.min(...ys)-batas,y1=Math.max(...ys)+batas;
  const cs=Math.max((x1-x0)/maksSel,(y1-y0)/maksSel,0.02);
  const nx=Math.ceil((x1-x0)/cs),ny=Math.ceil((y1-y0)/cs);
  const f=new Float32Array(nx*ny),dm=new Float32Array(nx*ny);
  let lo=Infinity,hi=-Infinity;for(const p of pts){lo=Math.min(lo,p.v);hi=Math.max(hi,p.v)}
  for(let j=0;j<ny;j++){const y=y1-(j+0.5)*cs;for(let i=0;i<nx;i++){const x=x0+(i+0.5)*cs;const r=idw(x,y,pts,o.pow);const id=j*nx+i;dm[id]=r.dmin;f[id]=r.dmin>batas?NaN:r.v}}
  return {kol,log,pts,f,dm,nx,ny,x0,y0,x1,y1,cs,batas,lo,hi,spasi,P};
}
function idw(x,y,pts,pow){
  let sw=0,sv=0,dmin=Infinity;
  for(const p of pts){const d=Math.hypot(p.x-x,p.y-y);if(d<dmin)dmin=d;if(d<0.01)return {v:p.v,dmin:0};const w=1/Math.pow(d,pow);sw+=w;sv+=w*p.v}
  return {v:sv/sw,dmin};
}
function rampWarna(ramp,t){t=Math.max(0,Math.min(1,t));const s=t*(ramp.length-1),i=Math.min(ramp.length-2,Math.floor(s)),k=s-i;return ramp[i].map((c,n)=>Math.round(c+(ramp[i+1][n]-c)*k))}
function warnaNilai(M,v,o){
  const L_=LAPIS[lapis];
  if(L_.status)return RGB[statusDari(v,o)];
  let t=(v-M.lo)/((M.hi-M.lo)||1);if(o.kelas)t=Math.min(o.kelas-1,Math.floor(t*o.kelas))/(o.kelas-1);
  return rampWarna(L_.ramp,t);
}
function gambarRaster(M,o,skala=1){
  const c=document.createElement('canvas');c.width=M.nx;c.height=M.ny;const g=c.getContext('2d'),img=g.createImageData(M.nx,M.ny);
  for(let id=0;id<M.f.length;id++){const v=M.f[id];if(Number.isNaN(v))continue;const w=warnaNilai(M,v,o),k=id*4;
    img.data[k]=w[0];img.data[k+1]=w[1];img.data[k+2]=w[2];img.data[k+3]=Math.round(255*Math.min(1,(M.batas-M.dm[id])/(M.batas*0.2)))}
  g.putImageData(img,0,0);return c;
}
function levelKontur(M,o){
  if(LAPIS[lapis].status)return [o.bk,o.bj];
  const out=[];
  if(M.log){for(let e=Math.floor(M.lo);e<=Math.ceil(M.hi);e++)for(const m of [1,2,5]){const v=e+Math.log10(m);if(v>M.lo&&v<M.hi)out.push(v)}return out}
  const span=M.hi-M.lo;if(span<=0)return out;
  const st=[0.1,0.2,0.25,0.5,1,2,2.5,5,10,20,25,50,100].find(x=>span/x<=9)||100;
  for(let v=Math.ceil(M.lo/st)*st;v<M.hi;v+=st)out.push(+v.toFixed(4));
  return out;
}
// marching squares -> segmen [[x,y],[x,y]] dalam meter
function segmenKontur(M,lv){
  const seg=[],{nx,ny,f,cs,x0,y1}=M,X=i=>x0+(i+0.5)*cs,Y=j=>y1-(j+0.5)*cs;
  for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
    const a=f[j*nx+i],b=f[j*nx+i+1],c=f[(j+1)*nx+i+1],d=f[(j+1)*nx+i];
    if(Number.isNaN(a)||Number.isNaN(b)||Number.isNaN(c)||Number.isNaN(d))continue;
    const p=[],cut=(u,w)=>(lv-u)/(w-u);
    if((a<lv)!==(b<lv))p.push([X(i)+cut(a,b)*cs,Y(j)]);
    if((b<lv)!==(c<lv))p.push([X(i+1),Y(j)-cut(b,c)*cs]);
    if((d<lv)!==(c<lv))p.push([X(i)+cut(d,c)*cs,Y(j+1)]);
    if((a<lv)!==(d<lv))p.push([X(i),Y(j)-cut(a,d)*cs]);
    for(let q=0;q+1<p.length;q+=2)seg.push([p[q],p[q+1]]);
  }
  return seg;
}
const labelNilai=(M,v)=>M.log?fmtR(10**v):LAPIS[lapis].status?v+'%':fmt(v,Math.abs(v)%1?1:0)+(LAPIS[lapis].satuan==='%'?'%':LAPIS[lapis].satuan==='°C'?'°':' m');

function gambarPeta(){
  grupLapis.clearLayers();grupKontur.clearLayers();medanAktif=null;
  if(!data.length)return;
  const o=opsi(),L_=LAPIS[lapis],P=proj();
  const M=bangunMedan(L_.kol,!!L_.log,o,P);
  if(!M){baca._d.textContent=`Tidak ada data ${L_.judul.toLowerCase()} untuk diinterpolasi.`;return}
  medanAktif=M;
  const c=gambarRaster(M,o);
  const sw=P.dari(M.x0,M.y0),ne=P.dari(M.x1,M.y1);
  L.imageOverlay(c.toDataURL(),[sw,ne],{opacity:o.op,interactive:false,className:'rasterLapis'}).addTo(grupLapis);
  if(o.kontur){
    for(const lv of levelKontur(M,o)){
      const seg=segmenKontur(M,lv);if(!seg.length)continue;
      const ll=seg.map(s=>s.map(([x,y])=>P.dari(x,y)));
      L.polyline(ll,{color:'#231c14',weight:1.2,opacity:.75,interactive:false}).addTo(grupKontur);
      const s=seg[Math.floor(seg.length/2)],m=P.dari((s[0][0]+s[1][0])/2,(s[0][1]+s[1][1])/2);
      L.tooltip({permanent:true,direction:'center',className:'klabel'}).setLatLng(m).setContent(esc(labelNilai(M,lv))).addTo(grupKontur);
    }
  }
}

function isiPopup(d){
  const box=document.createElement('div');box.className='pop';
  const h=document.createElement('h3');h.textContent=`Titik ${d.titik}`;
  const pill=document.createElement('span');pill.className='pill';pill.style.background=WARNA[d.status];pill.textContent=d.status==='NA'?'tanpa status':d.status;h.append(pill);box.append(h);
  const wib=waktuWIB(d);
  const rows=[['Eksplorasi','#'+d.eks],['Waktu','{wib}'],['Lintang',d.lat.toFixed(6)+'°'],['Bujur',d.lon.toFixed(6)+'°'],
    ['Ketinggian',d.alt==null?'–':fmt(d.alt,1)+' m dpl'],['Satelit / HDOP',`${d.sat??'–'} / ${d.hdop==null?'–':fmt(d.hdop,1)}`],['Sampel posisi',d.sampel==null?'–':d.sampel+' detik dirata-rata'],
    ['Suhu tanah',d.suhu==null?'–':fmt(d.suhu,2)+' °C'],['Kelembapan',d.lembap==null?'–':fmt(d.lembap,0)+' %'],
    ['Tegangan',d.teg==null?'–':fmt(d.teg,3)+' V'],['Arus',d.arus==null?'–':fmt(d.arus,3)+' mA'],['Hambatan',fmtR(d.R)]];
  const t=document.createElement('table');
  for(const[k,v]of rows){const tr=t.insertRow();tr.insertCell().textContent=k;tr.insertCell().textContent=v==='{wib}'?(wib?wib+' WIB':'–'):v}
  box.append(t);
  const a=document.createElement('a');a.href=`https://www.google.com/maps?q=${d.lat.toFixed(6)},${d.lon.toFixed(6)}`;a.target='_blank';a.rel='noopener';a.textContent='Buka di Google Maps';
  const p=document.createElement('p');p.style.margin='8px 0 0';p.append(a);box.append(p);
  return box;
}
function gambarTitik(){
  grupTitik.clearLayers();penanda.clear();const o=opsi();
  for(const d of data){
    const ic=L.divIcon({className:'',html:`<div class="mk" style="--c:${WARNA[d.status]}">${o.nomor?d.titik:''}</div>`,iconSize:[26,26],iconAnchor:[13,13],popupAnchor:[0,-12]});
    const m=L.marker([d.lat,d.lon],{icon:ic,title:`Titik ${d.titik}`,keyboard:true,riseOnHover:true}).bindPopup(()=>isiPopup(d),{closeButton:true,maxWidth:300,autoPanPadding:[30,30]});
    m.addTo(grupTitik);penanda.set(d.eks+'-'+d.titik,m);
  }
}
peta.on('mousemove',e=>{
  const M=medanAktif;if(!M){return}
  const[x,y]=M.P.ke(e.latlng.lat,e.latlng.lng),r=idw(x,y,M.pts,opsi().pow);
  if(r.dmin>M.batas){baca._d.textContent=`Di luar jangkauan data (titik terdekat ${fmt(r.dmin,1)} m)`;return}
  const L_=LAPIS[lapis];let teks;
  if(L_.status)teks=`Kelembapan ≈ ${fmt(r.v,0)}% → ${statusDari(r.v,opsi())}`;
  else teks=`${L_.judul.replace(' (skala log)','')} ≈ ${M.log?fmtR(10**r.v):fmt(r.v,L_.d)+' '+L_.satuan}`;
  baca._d.textContent=`${teks} · titik terdekat ${fmt(r.dmin,1)} m`;
});
peta.on('mouseout',()=>{baca._d.textContent='Arahkan kursor ke peta'});

// ================== PANEL ==================
function legenda(){
  const el=$('legenda'),L_=LAPIS[lapis],o=opsi(),M=medanAktif;
  $('judulPeta').textContent=L_.judul;
  if(L_.status){
    const n=s=>data.filter(d=>d.status===s).length;
    el.innerHTML=['KERING','LEMBAP','JENUH'].map(s=>`<div class="leg"><span class="dot" style="background:${WARNA[s]}"></span><span>${s[0]+s.slice(1).toLowerCase()}</span><b>${n(s)}</b><div class="bar"><i style="width:${data.length?n(s)/data.length*100:0}%;background:${WARNA[s]}"></i></div></div>`).join('')
      +`<p class="note" style="margin:4px 0 0">Angka = jumlah titik menurut alat. Warna zona = kelembapan hasil interpolasi: di bawah ${o.bk}% kering, ${o.bk} sampai ${o.bj}% lembap, di atas ${o.bj}% jenuh.</p>`;
    return;
  }
  if(!M){el.innerHTML='<p class="note">Kolom ini kosong di data.</p>';return}
  const g=o.kelas?`linear-gradient(90deg,${Array.from({length:o.kelas},(_,i)=>{const c=rampWarna(L_.ramp,i/(o.kelas-1));return `rgb(${c}) ${i/o.kelas*100}% ${(i+1)/o.kelas*100}%`}).join(',')})`:`linear-gradient(90deg,${L_.ramp.map(c=>`rgb(${c})`).join(',')})`;
  const lab=v=>M.log?fmtR(10**v):fmt(v,L_.d)+' '+L_.satuan;
  const lv=levelKontur(M,o);
  let catatan=`Interpolasi IDW (bobot 1/jarak^${o.pow}) dari ${M.pts.length} titik.`;
  if(lv.length>1&&!M.log)catatan+=` Interval kontur ${fmt(lv[1]-lv[0],2)} ${L_.satuan}.`;
  if(lapis==='alt')catatan+=` Ketinggian GPS punya ketelitian sekitar ±5 sampai 15 m, jadi baca sebagai pola relatif. Selisih tertinggi dan terendah: ${fmt(M.hi-M.lo,1)} m.`;
  el.innerHTML=`<div class="ramp" style="background:${g}"></div><div class="rampl"><span>${esc(lab(M.lo))}</span><span>${esc(lab(M.hi))}</span></div><p class="note" style="margin:6px 0 0">${esc(catatan)}</p>`;
}
function luasHull(pts){
  if(pts.length<3)return 0;const p=pts.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);const lo=[],up=[];
  for(const q of p){while(lo.length>1&&cr(lo.at(-2),lo.at(-1),q)<=0)lo.pop();lo.push(q)}
  for(const q of p.reverse()){while(up.length>1&&cr(up.at(-2),up.at(-1),q)<=0)up.pop();up.push(q)}
  const h=lo.slice(0,-1).concat(up.slice(0,-1));let a=0;for(let i=0;i<h.length;i++){const[x1,y1]=h[i],[x2,y2]=h[(i+1)%h.length];a+=x1*y2-x2*y1}return Math.abs(a)/2;
}
function ringkas(){
  const rata=k=>{const v=data.map(d=>d[k]).filter(x=>x!=null);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null};
  const alts=data.map(d=>d.alt).filter(x=>x!=null);
  const P=data.length?proj():null,luas=P?luasHull(data.map(d=>P.ke(d.lat,d.lon))):0;
  const pct=s=>data.length?Math.round(data.filter(d=>d.status===s).length/data.length*100)+'%':'–';
  const items=[[data.length,'titik ukur'],[pct('JENUH'),'titik jenuh'],[fmt(rata('lembap'),0)+' %','rata-rata kelembapan'],[fmt(rata('suhu'),1)+' °C','rata-rata suhu'],
    [alts.length?`${fmt(Math.min(...alts),0)} – ${fmt(Math.max(...alts),0)} m`:'–','rentang ketinggian'],[luas?fmt(luas,0)+' m²':'–','luas area survei'],
    [medanAktif?fmt(medanAktif.spasi,1)+' m':'–','jarak antar titik (median)'],[fmt(rata('hdop'),1),'HDOP rata-rata']];
  $('stats').innerHTML=items.map(([v,l])=>`<div class="stat"><b>${esc(v)}</b><span>${l}</span></div>`).join('');
}
function tabel(){
  const k=sortK,arah=sortAsc?1:-1;
  const nilai=d=>k==='waktu'?(isoUTC(d)||''):k==='status'?d.status:d[k];
  const urut=data.slice().sort((a,b)=>{const x=nilai(a),y=nilai(b);if(x==null&&y==null)return 0;if(x==null)return 1;if(y==null)return -1;return (x<y?-1:x>y?1:0)*arah});
  $('tabel').tBodies[0].innerHTML=urut.map(d=>`<tr data-id="${d.eks}-${d.titik}" tabindex="0"><td>${d.titik}</td><td class="l"><span class="pill" style="background:${WARNA[d.status]}">${d.status==='NA'?'NA':d.status}</span></td><td>${fmt(d.lembap,0)}</td><td>${fmt(d.alt,1)}</td><td>${fmt(d.suhu,2)}</td><td>${fmt(d.teg,3)}</td><td>${fmt(d.arus,3)}</td><td>${esc(fmtR(d.R))}</td><td>${d.sat??'–'} / ${fmt(d.hdop,1)}</td><td class="l">${esc(waktuWIB(d)||'–')}</td><td class="l">${d.lat.toFixed(6)}, ${d.lon.toFixed(6)}</td></tr>`).join('')
    ||'<tr><td colspan="11" style="text-align:center;color:var(--quiet)">Belum ada data. Buka file atau pakai data contoh.</td></tr>';
  document.querySelectorAll('#tabel th').forEach(th=>th.setAttribute('aria-sort',th.dataset.k===sortK?(sortAsc?'ascending':'descending'):'none'));
}
function bukaTitik(id){const m=penanda.get(id);if(!m)return;peta.setView(m.getLatLng(),Math.max(peta.getZoom(),20));setTimeout(()=>m.openPopup(),250);$('peta').scrollIntoView({behavior:'smooth',block:'center'})}

function segarkan(paskan){
  saring();
  $('infoData').textContent=data.length?`${sumber} · ${data.length} titik`:'';
  gambarPeta();gambarTitik();legenda();ringkas();tabel();
  if(paskan&&data.length){const b=L.latLngBounds(data.map(d=>[d.lat,d.lon]));peta.fitBounds(b.pad(0.25),{maxZoom:21})}
}
let antre=0;const segarkanNanti=()=>{clearTimeout(antre);antre=setTimeout(()=>{gambarPeta();legenda();ringkas();simpanLokal()},120)};

// ================== EKSPOR ==================
const KOLOM=['eksplorasi','titik','tanggal_utc','jam_utc','waktu_wib','lintang','bujur','ketinggian_mdpl','satelit','hdop','sampel_gps','suhu_c','kelembapan_pct','tegangan_v','arus_ma','hambatan_ohm','status'];
const nilaiKolom=d=>[d.eks,d.titik,d.tanggal,d.jam,waktuWIB(d),d.lat.toFixed(6),d.lon.toFixed(6),d.alt,d.sat,d.hdop,d.sampel,d.suhu,d.lembap,d.teg,d.arus,d.R,d.status];
function buatCSV(id){
  const sep=id?';':',',angka=v=>v==null?'':typeof v==='number'?(id?String(v).replace('.',','):String(v)):id&&/^-?\d+\.\d+$/.test(v)?v.replace('.',','):String(v);
  return '﻿'+[KOLOM.join(sep),...data.map(d=>nilaiKolom(d).map(angka).join(sep))].join('\r\n');
}
function properti(d){const o={};KOLOM.forEach((k,i)=>{const v=nilaiKolom(d)[i];o[k]=v==null?null:(k==='lintang'||k==='bujur')?+v:v});return o}
function buatGeoJSON(){return JSON.stringify({type:'FeatureCollection',name:'lentera_titik',crs:{type:'name',properties:{name:'urn:ogc:def:crs:OGC:1.3:CRS84'}},
  features:data.map(d=>({type:'Feature',geometry:{type:'Point',coordinates:d.alt!=null?[d.lon,d.lat,d.alt]:[d.lon,d.lat]},properties:properti(d)}))},null,1)}
function buatKML(){
  const gaya={KERING:'ff2f45d6',LEMBAP:'ff26a5e0',JENUH:'ff5b9e2f',NA:'ff78818b'};
  const st=Object.entries(gaya).map(([k,c])=>`<Style id="s${k}"><IconStyle><color>${c}</color><scale>1.1</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>`).join('');
  const pm=data.map(d=>{const p=properti(d);const ed=Object.entries(p).map(([k,v])=>`<Data name="${k}"><value>${esc(v??'')}</value></Data>`).join('');
    return `<Placemark><name>${d.titik}</name><styleUrl>#s${d.status}</styleUrl>${isoUTC(d)?`<TimeStamp><when>${isoUTC(d)}</when></TimeStamp>`:''}<description>${esc(`Status ${d.status}; kelembapan ${fmt(d.lembap,0)}%; suhu ${fmt(d.suhu,2)} °C; ketinggian ${fmt(d.alt,1)} m; R ${fmtR(d.R)}`)}</description><ExtendedData>${ed}</ExtendedData><Point><altitudeMode>clampToGround</altitudeMode><coordinates>${d.lon},${d.lat}${d.alt!=null?','+d.alt:''}</coordinates></Point></Placemark>`}).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>LENTERA ${esc(sumber)}</name>${st}\n${pm}\n</Document></kml>`;
}
function buatGPX(){
  const w=data.map(d=>`<wpt lat="${d.lat.toFixed(7)}" lon="${d.lon.toFixed(7)}">${d.alt!=null?`<ele>${d.alt}</ele>`:''}${isoUTC(d)?`<time>${isoUTC(d)}</time>`:''}<name>P${d.titik}</name><desc>${esc(`${d.status}; lembap ${fmt(d.lembap,0)}%; suhu ${fmt(d.suhu,2)} C; R ${fmtR(d.R)}`)}</desc>${d.sat!=null?`<sat>${d.sat}</sat>`:''}${d.hdop!=null?`<hdop>${d.hdop}</hdop>`:''}</wpt>`).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="LENTERA" xmlns="http://www.topografix.com/GPX/1/1"><metadata><name>LENTERA</name></metadata>\n${w}\n</gpx>`;
}
function buatASC(){
  const L_=LAPIS[lapis],o=opsi(),P=proj();
  const M=bangunMedan(L_.kol,!!L_.log,o,P,200);if(!M)return null;
  const[la0,lo0]=P.dari(M.x0,M.y0),[la1,lo1]=P.dari(M.x1,M.y1);
  const cd=Math.min((lo1-lo0),(la1-la0))/Math.min(200,Math.max(M.nx,M.ny));
  const nc=Math.ceil((lo1-lo0)/cd),nr=Math.ceil((la1-la0)/cd);
  const baris=[`ncols ${nc}`,`nrows ${nr}`,`xllcorner ${lo0.toFixed(8)}`,`yllcorner ${la0.toFixed(8)}`,`cellsize ${cd.toExponential(8)}`,'NODATA_value -9999'];
  for(let r=0;r<nr;r++){const lat=la1-(r+0.5)*cd,row=[];for(let c=0;c<nc;c++){const lon=lo0+(c+0.5)*cd;const[x,y]=P.ke(lat,lon),q=idw(x,y,M.pts,o.pow);
    row.push(q.dmin>M.batas?'-9999':(M.log?10**q.v:q.v).toFixed(M.log?1:3))}baris.push(row.join(' '))}
  return baris.join('\n')+'\n';
}
function buatKonturGeoJSON(){
  const M=medanAktif;if(!M)return null;const o=opsi(),P=M.P,F=[];
  for(const lv of levelKontur(M,o)){const seg=segmenKontur(M,lv);if(!seg.length)continue;
    F.push({type:'Feature',properties:{lapisan:lapis,nilai:M.log?+(10**lv).toFixed(1):lv,satuan:LAPIS[lapis].satuan},geometry:{type:'MultiLineString',coordinates:seg.map(s=>s.map(([x,y])=>{const[la,lo]=P.dari(x,y);return [+lo.toFixed(8),+la.toFixed(8)]}))}})}
  return JSON.stringify({type:'FeatureCollection',name:'lentera_kontur_'+lapis,features:F});
}
function buatProyek(){return JSON.stringify({format:'lentera-proyek',versi:1,dibuat:new Date().toISOString(),sumber,pengaturan:{...opsi(),lapis,dasar,eksplorasi:$('pilihEks').value},data:semua},null,1)}
function terapkanPengaturan(p){
  if(!p)return;['bk','bj','pow','jang','op','kelas'].forEach(k=>{if(p[k]!=null)$(k).value=p[k]});
  if(p.kontur!=null)$('kontur').checked=p.kontur;if(p.nomor!=null)$('nomor').checked=p.nomor;
  if(p.lapis&&LAPIS[p.lapis])pilihLapis(p.lapis,true);if(p.dasar&&(DASAR[p.dasar]||p.dasar==='none'))pilihDasar(p.dasar);
  perbaruiLabel();
}
function buatPNG(){
  const W=1600,H=1100,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d');
  g.fillStyle='#fffdf9';g.fillRect(0,0,W,H);
  const o=opsi(),L_=LAPIS[lapis],M=medanAktif;if(!data.length)return null;
  const P=proj(),xy=data.map(d=>P.ke(d.lat,d.lon));
  const bx0=M?M.x0:Math.min(...xy.map(p=>p[0]))-5,bx1=M?M.x1:Math.max(...xy.map(p=>p[0]))+5,by0=M?M.y0:Math.min(...xy.map(p=>p[1]))-5,by1=M?M.y1:Math.max(...xy.map(p=>p[1]))+5;
  const area={x:60,y:120,w:1100,h:900},sk=Math.min(area.w/(bx1-bx0),area.h/(by1-by0));
  const ox=area.x+(area.w-(bx1-bx0)*sk)/2,oy=area.y+(area.h-(by1-by0)*sk)/2;
  const X=x=>ox+(x-bx0)*sk,Y=y=>oy+(by1-y)*sk;
  g.strokeStyle='#e6ddd1';g.lineWidth=1;const st=[1,2,5,10,20,50,100,200,500].find(s=>s*sk>=80)||500;
  for(let gx=Math.ceil(bx0/st)*st;gx<=bx1;gx+=st){g.beginPath();g.moveTo(X(gx),Y(by0));g.lineTo(X(gx),Y(by1));g.stroke()}
  for(let gy=Math.ceil(by0/st)*st;gy<=by1;gy+=st){g.beginPath();g.moveTo(X(bx0),Y(gy));g.lineTo(X(bx1),Y(gy));g.stroke()}
  if(M){const r=gambarRaster(M,o);g.globalAlpha=0.85;g.imageSmoothingEnabled=true;g.drawImage(r,X(M.x0),Y(M.y1),(M.x1-M.x0)*sk,(M.y1-M.y0)*sk);g.globalAlpha=1;
    if(o.kontur){g.strokeStyle='#231c14';g.lineWidth=1.4;g.font='600 15px "Source Sans 3",sans-serif';g.textAlign='center';
      for(const lv of levelKontur(M,o)){const seg=segmenKontur(M,lv);if(!seg.length)continue;g.beginPath();for(const s of seg){g.moveTo(X(s[0][0]),Y(s[0][1]));g.lineTo(X(s[1][0]),Y(s[1][1]))}g.stroke();
        const s=seg[Math.floor(seg.length/2)],lx=X((s[0][0]+s[1][0])/2),ly=Y((s[0][1]+s[1][1])/2),t=labelNilai(M,lv);const w=g.measureText(t).width+8;g.fillStyle='rgba(255,253,249,.9)';g.fillRect(lx-w/2,ly-10,w,20);g.fillStyle='#231c14';g.fillText(t,lx,ly+5)}}}
  g.font='600 14px "Source Sans 3",sans-serif';g.textAlign='center';
  data.forEach((d,i)=>{const x=X(xy[i][0]),y=Y(xy[i][1]);g.beginPath();g.arc(x,y,14,0,Math.PI*2);g.fillStyle=WARNA[d.status];g.fill();g.lineWidth=3;g.strokeStyle='#fff';g.stroke();g.fillStyle='#fff';g.fillText(String(d.titik),x,y+5)});
  g.fillStyle='#231c14';g.textAlign='left';g.font='800 40px Archivo,sans-serif';g.fillText('Peta Zona LENTERA · '+L_.judul,60,70);
  g.font='18px "Source Sans 3",sans-serif';g.fillStyle='#6d6155';g.fillText(`${data.length} titik · ${sumber} · dibuat ${new Date().toLocaleString('id-ID')}`,60,100);
  const sb=[1,2,5,10,20,50,100,200].find(s=>s*sk>=120)||200;g.fillStyle='#231c14';g.fillRect(area.x,area.y+area.h+40,sb*sk,6);g.font='16px "Source Sans 3",sans-serif';g.fillText(`${sb} m`,area.x,area.y+area.h+32);
  g.font='700 22px Archivo,sans-serif';g.textAlign='center';g.fillText('U',area.x+area.w-20,area.y+20);g.beginPath();g.moveTo(area.x+area.w-20,area.y+28);g.lineTo(area.x+area.w-30,area.y+54);g.lineTo(area.x+area.w-20,area.y+46);g.lineTo(area.x+area.w-10,area.y+54);g.closePath();g.fill();
  const lx=1200;g.textAlign='left';g.font='700 22px Archivo,sans-serif';g.fillText('Legenda',lx,150);g.font='18px "Source Sans 3",sans-serif';
  if(L_.status){['KERING','LEMBAP','JENUH'].forEach((s,i)=>{g.fillStyle=WARNA[s];g.beginPath();g.arc(lx+12,190+i*40,11,0,Math.PI*2);g.fill();g.fillStyle='#231c14';g.fillText(`${s}  (${data.filter(d=>d.status===s).length} titik)`,lx+32,196+i*40)});
    g.fillStyle='#6d6155';g.font='16px "Source Sans 3",sans-serif';[`Kering < ${o.bk}%`,`Jenuh > ${o.bj}%`,'Zona dari interpolasi kelembapan'].forEach((t,i)=>g.fillText(t,lx,330+i*24))}
  else if(M){for(let i=0;i<200;i++){g.fillStyle=`rgb(${warnaNilai(M,M.lo+(M.hi-M.lo)*i/199,o)})`;g.fillRect(lx+i*1.5,180,2,24)}
    g.fillStyle='#231c14';const lab=v=>M.log?fmtR(10**v):fmt(v,L_.d)+' '+L_.satuan;g.fillText(lab(M.lo),lx,230);g.textAlign='right';g.fillText(lab(M.hi),lx+300,230);g.textAlign='left';
    g.fillStyle='#6d6155';g.font='16px "Source Sans 3",sans-serif';g.fillText('Interpolasi IDW antar titik',lx,262);if(lapis==='alt')g.fillText('Ketinggian GPS (±5–15 m)',lx,286)}
  g.fillStyle='#6d6155';g.font='16px "Source Sans 3",sans-serif';g.fillText('LENTERA · Kelompok 08 TG ITB',lx,H-60);
  return cv.toDataURL('image/png');
}
let terakhir=null;
function bukaSalin(nama,isi,info){terakhir={nama,isi};$('mSalinInfo').textContent=info||`Isi ${nama}. Salin, tempel ke editor teks (Notepad), lalu simpan dengan nama file ${nama}.`;$('mSalinTeks').value=isi;buka('mSalin')}
function unduh(nama,isi,mime){
  terakhir={nama,isi,mime};const gambar=isi.startsWith('data:');
  try{const blob=gambar?null:new Blob([isi],{type:mime});const a=document.createElement('a');a.href=blob?URL.createObjectURL(blob):isi;a.download=nama;document.body.append(a);a.click();a.remove();if(blob)setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast(`${nama} diunduh.`,!gambar)}
  catch(e){if(!gambar)bukaSalin(nama,isi);else toast('Gambar gagal diunduh.')}
}
function ekspor(jenis){
  if(!data.length&&jenis!=='proyek'){toast('Belum ada data untuk disimpan.');return}
  const tgl=new Date().toISOString().slice(0,10),eks=$('pilihEks').value,base=`lentera_eks${eks==='semua'?'semua':eks}_${tgl}`;
  switch(jenis){
    case 'proyek':unduh(`${base}.lentera.json`,buatProyek(),'application/json');break;
    case 'csv':unduh(`${base}.csv`,buatCSV(false),'text/csv');break;
    case 'csvid':unduh(`${base}_excel.csv`,buatCSV(true),'text/csv');break;
    case 'geojson':unduh(`${base}_titik.geojson`,buatGeoJSON(),'application/geo+json');break;
    case 'kml':unduh(`${base}.kml`,buatKML(),'application/vnd.google-earth.kml+xml');break;
    case 'gpx':unduh(`${base}.gpx`,buatGPX(),'application/gpx+xml');break;
    case 'asc':{const t=buatASC();if(!t){toast('Lapisan ini tidak punya data.');return}unduh(`${base}_${lapis}.asc`,t,'text/plain');break}
    case 'kontur':{const t=buatKonturGeoJSON();if(!t){toast('Lapisan ini tidak punya data.');return}unduh(`${base}_kontur_${lapis}.geojson`,t,'application/geo+json');break}
    case 'png':{const u=buatPNG();if(u)unduh(`${base}_${lapis}.png`,u,'image/png');break}
  }
}
let tToast=0;
function toast(t,salin){$('toastTeks').textContent=t;$('toastBtn').style.display=salin?'':'none';$('toast').classList.add('buka');clearTimeout(tToast);tToast=setTimeout(()=>$('toast').classList.remove('buka'),6000)}
$('toastBtn').addEventListener('click',()=>{if(terakhir&&!terakhir.isi.startsWith('data:'))bukaSalin(terakhir.nama,terakhir.isi)});
$('mSalinBtn').addEventListener('click',async()=>{const t=$('mSalinTeks');try{await navigator.clipboard.writeText(t.value);toast('Tersalin ke clipboard.')}catch(e){t.focus();t.select();toast('Tekan Ctrl+C (atau tahan lalu Salin) untuk menyalin.')}});

// ================== MODAL & RESET ==================
let fokusSebelum=null;
function buka(id){fokusSebelum=document.activeElement;$(id).classList.add('buka');$(id).querySelector('.tutup').focus()}
function tutup(el){el.classList.remove('buka');fokusSebelum&&fokusSebelum.focus()}
document.querySelectorAll('.modal').forEach(m=>{m.addEventListener('click',e=>{if(e.target===m||e.target.closest('[data-tutup]'))tutup(m)});m.addEventListener('keydown',e=>{if(e.key==='Escape')tutup(m)})});
$('reset').addEventListener('click',()=>{if(!semua.length){toast('Belum ada data. Sudah siap untuk eksplorasi baru.');return}$('mResetN').textContent=semua.length;$('sudahSimpan').checked=false;$('yaReset').disabled=true;buka('mReset')});
$('sudahSimpan').addEventListener('change',e=>{$('yaReset').disabled=!e.target.checked});
$('yaReset').addEventListener('click',()=>{semua=[];sumber='';$('tempel').value='';$('file').value='';isiPilihEks(true);segarkan(false);try{localStorage.removeItem('lentera-data')}catch(e){}tutup($('mReset'));pesan('Data dikosongkan. Siap untuk eksplorasi baru.');toast('Eksplorasi baru dimulai. Buka file log berikutnya.')});

// ================== KONTROL ==================
function pilihLapis(l,diam){lapis=l;document.querySelectorAll('[data-lyr]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.lyr===l));if(!diam){gambarPeta();legenda();ringkas();simpanLokal()}}
function pilihDasar(k){Object.values(DASAR).forEach(l=>peta.removeLayer(l));gagalTile=0;$('tileWarn').style.display='none';if(DASAR[k])DASAR[k].addTo(peta);dasar=k;document.querySelectorAll('[data-dasar]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.dasar===k));$('peta').style.background=k==='none'?'#fffdf9':''}
document.querySelectorAll('[data-lyr]').forEach(b=>b.addEventListener('click',()=>pilihLapis(b.dataset.lyr)));
document.querySelectorAll('[data-dasar]').forEach(b=>b.addEventListener('click',()=>{pilihDasar(b.dataset.dasar);simpanLokal()}));
document.querySelectorAll('[data-ex]').forEach(b=>b.addEventListener('click',()=>ekspor(b.dataset.ex)));
const teksPow={1:'sangat halus',1.5:'halus',2:'sedang',2.5:'agak tajam',3:'tajam',3.5:'lebih tajam',4:'paling tajam'};
function perbaruiLabel(){$('oPow').textContent=teksPow[$('pow').value]||$('pow').value;$('oJang').textContent=String($('jang').value).replace('.',',')+' × jarak titik';$('oOp').textContent=Math.round($('op').value*100)+'%'}
['bk','bj','pow','jang','kelas','kontur'].forEach(id=>$(id).addEventListener('input',()=>{perbaruiLabel();segarkanNanti()}));
$('op').addEventListener('input',()=>{perbaruiLabel();grupLapis.eachLayer(l=>l.setOpacity(+$('op').value));simpanLokal()});
$('nomor').addEventListener('change',()=>{gambarTitik();simpanLokal()});
$('pilihEks').addEventListener('change',()=>segarkan(true));
$('file').addEventListener('change',e=>{const f=e.target.files[0];if(!f)return;f.text().then(t=>muat(t,f.name));});
$('proses').addEventListener('click',()=>{if(!$('tempel').value.trim()){pesan('Kotak tempel masih kosong.');return}muat($('tempel').value,'data tempelan')});
$('contoh').addEventListener('click',()=>muat(contoh(),'data contoh (bukan hasil ukur)'));
document.querySelectorAll('#tabel th').forEach(th=>th.addEventListener('click',()=>{if(sortK===th.dataset.k)sortAsc=!sortAsc;else{sortK=th.dataset.k;sortAsc=true}tabel()}));
$('tabel').tBodies[0].addEventListener('click',e=>{const tr=e.target.closest('tr[data-id]');if(tr)bukaTitik(tr.dataset.id)});
$('tabel').tBodies[0].addEventListener('keydown',e=>{if(e.key==='Enter'){const tr=e.target.closest('tr[data-id]');if(tr)bukaTitik(tr.dataset.id)}});

// ================== SIMPAN OTOMATIS ==================
function simpanLokal(){try{if(semua.length)localStorage.setItem('lentera-data',buatProyek())}catch(e){}}
function pulihkan(){try{const t=localStorage.getItem('lentera-data');if(t){const j=JSON.parse(t);if(j&&j.data&&j.data.length){semua=gabungkan([],j.data.map(o=>barisData(o,o.eks||1)).filter(Boolean));sumber=j.sumber||'sesi sebelumnya';terapkanPengaturan(j.pengaturan);isiPilihEks(true);if(j.pengaturan&&j.pengaturan.eksplorasi&&[...$('pilihEks').options].some(o=>o.value===j.pengaturan.eksplorasi))$('pilihEks').value=j.pengaturan.eksplorasi;pesan('Data terakhir dipulihkan otomatis dari browser ini.');segarkan(true);return true}}}catch(e){}return false}

// ================== DATA CONTOH ==================
function contoh(){
  const lat0=-6.890200,lon0=107.609800,out=['#pengaturan,eksplorasi=1,batas_kering=30,batas_jenuh=70,nilai_kering=950,nilai_basah=350,r_seri_ohm=10000',
    'titik,tanggal_utc,jam_utc,lintang,bujur,ketinggian_mdpl,satelit,hdop,sampel_gps,suhu_c,kelembapan_pct,tegangan_v,arus_ma,hambatan_ohm,status'];
  let n=0;
  for(let j=0;j<5;j++)for(let i=0;i<5;i++){
    n++;const x=i*5,y=j*5;
    const alt=760.0-0.09*x+0.06*y+0.8*Math.sin(i*0.9+j*0.4);
    const l=Math.max(8,Math.min(92,12+2.4*x+0.8*y+10*Math.sin(i*1.7+j)+(i>2&&j>2?16:0)));
    const R=Math.round(120000*Math.exp(-l/16)+400),vcc=4.9,V=vcc*R/(R+10000),I=(vcc-V)/10000*1000;
    const st=l<30?'KERING':(l>70?'JENUH':'LEMBAP');
    const lat=lat0+y/110540,lon=lon0+x/(111320*Math.cos(lat0*Math.PI/180));
    const mnt=String(10+Math.floor(n*1.5)).padStart(2,'0');
    out.push([n,'2026-12-10',`02:${mnt}:00`,lat.toFixed(6),lon.toFixed(6),alt.toFixed(1),8+(n%3),(0.8+(n%4)*0.1).toFixed(1),10,(26.2+0.04*l-0.02*y).toFixed(2),Math.round(l),V.toFixed(4),I.toFixed(4),R.toFixed(1),st].join(','));
  }
  return out.join('\n');
}

perbaruiLabel();
if(!pulihkan())muat(contoh(),'data contoh (bukan hasil ukur)');
setTimeout(()=>peta.invalidateSize(),200);
}
