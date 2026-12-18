var CAMPO = {
  "area": 0,"country": 1,"city": 2,"tipo": 3,"name": 4,
  "varios": 5,"roles": 6,"urlfb": 7,"idfoto": 8,"id": 9,"barrio": 10
};

const VARIOS=['lat','lon','dir','ngh','loc','lid','org','oid','ar1','ai1','ar2','ai2','mae','mid','www','vid','ins','tel','wec','kak','ema','prv','txt','fec','ext'];
const LISTAS=['org','oid','mae','mid','www','vid','ins','tel','wec','kak','ema','prv','txt'];

const MESES_EVT=['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV','DEC'], SIEMPRE_LLAVES=['prv'], DE_OBJETO={fecha:'fec', ext:'ext'};
function fechaDeJson(d){
  const g=k => String(d[k] ?? '-');
  if (g('f1').trim()=='!'){return '!'}
  const [fecha1, h1='-']=g('f1').split('#'), [fecha2, h2='-']=g('f2').split('#'), pr=g('pr'), vr=g('vr');
  const hora=h1=='-' ? '' : h1+(h2=='-' ? '' : '-'+h2);
  if (pr=='N'){
    const m=Number(fecha1.slice(4,6)), anio=fecha1.slice(0,4), d1=Number(fecha1.slice(6,8)), d2=Number(fecha2.slice(6,8));
    return `EVT.${m-1}.${MESES_EVT[m-1]}.${fecha1.endsWith('00') ? '?' : (fecha2==fecha1 ? d1 : d1+'-'+d2)}.${anio}`;
  }
  if (pr=='W'){return vr=='0123456' ? `REG.D.${hora}` : `REG.W.${vr=='-' ? '?' : vr.split('').join('-')}.${hora}`}
  if (pr=='M'){
    const [dia, sem='-']=vr.split('.');
    return `REG.M.${dia}.${sem=='-' ? '?' : sem.split('').map(c => c=='u' ? 'L' : c).join('-')}.${hora}`;
  }
  return pr=='Q' ? `REG.Q.${vr}.${hora}.${fecha1}` : '';
}

const rolesTexto = f => { const v=f[CAMPO.roles]; return Array.isArray(v) ? (v.join(',') || '-') : String(v || '-'); };
const _TEXTO=new WeakMap();
function variosTexto(o){
  let t=_TEXTO.get(o);
  if (t!==undefined){return t}
  const out=[];
  for (const [nom0, val0] of Object.entries(o)){
    const fecha=DE_OBJETO[nom0] && val0 && typeof val0=='object' && !Array.isArray(val0);
    const nom=fecha ? DE_OBJETO[nom0] : nom0, val=fecha ? fechaDeJson(val0) : val0;
    const vals=Array.isArray(val) ? val : [val];
    if (nom=='?'){out.push(...vals)}
    else if (vals.length>1 || (LISTAS.includes(nom) && SIEMPRE_LLAVES.includes(nom))){out.push(`${nom}:{${vals.join('¬')}}`)}
    else if (vals.length){out.push(`${nom}:${vals[0]}`)}
  }
  t=out.join('#') || '-';
  _TEXTO.set(o, t);
  return t;
}
const _VARIOS=new Map();
function leeVarios(fila){
  const v=fila[CAMPO.varios];
  const t=v && typeof v=='object' ? variosTexto(v) : String(v||'');
  let p=_VARIOS.get(t);
  if (!p){
    const d={};
    for (const s of t.split('#')){
      const m=s.trim().match(/^([a-z]{2}[a-z0-9]):(.*)$/s);
      if (!m || !VARIOS.includes(m[1])){continue}
      const val=m[2].trim(), lista=LISTAS.includes(m[1]) && val.startsWith('{') && val.endsWith('}');
      for (const v of (lista ? val.slice(1,-1).split('¬') : [val]).map(x => x.trim())){
        if (v && v!='-'){(d[m[1]]=d[m[1]]||[]).push(v)}
      }
    }
    p=Object.entries(d);
    _VARIOS.set(t,p);
  }
  const d={};
  for (const [k,vs] of p){d[k]=vs.slice()}
  return d;
}

const sinAcentos = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const ES_FECHA=/^(EVT|REG)\./;
function fechaDe(fila){
  const f=(leeVarios(fila).fec||[''])[0];
  return ES_FECHA.test(f) ? f : '';
}

function leeReg(f){
  const p=String(f||'').split('.');
  const horaOk=h => /^(\d{4}(-\d{4})?)?$/.test(h);
  if (p[0]!='REG'){return null}
  if (p[1]=='D' && p.length==3 && horaOk(p[2])){return {frec:'D', dias:[0,1,2,3,4,5,6], semanas:[], hora:p[2]}}
  if (p[1]=='W' && p.length==4 && horaOk(p[3]) && /^(\?|[0-6](-[0-6])*)$/.test(p[2])){
    return {frec:'W', dias:p[2]=='?' ? [] : p[2].split('-').map(Number), semanas:[], hora:p[3]};
  }

  if (p[1]=='M' && p.length==5 && horaOk(p[4]) && /^[0-6]$/.test(p[2]) && /^(\?|([1-5]|L)(-([1-5]|L))*)$/.test(p[3])){
    return {frec:'M', dias:[Number(p[2])], semanas:p[3]=='?' ? [] : p[3].split('-'), hora:p[4]};
  }
  if (p[1]=='Q' && p.length==5 && horaOk(p[3]) && /^[0-6]$/.test(p[2]) && /^\d{8}$/.test(p[4])){
    const ancla=p[4].slice(0,4)+'-'+p[4].slice(4,6)+'-'+p[4].slice(6);
    const d=new Date(ancla+'T00:00:00Z');
    if (isNaN(d) || d.getUTCDay()!=Number(p[2])){return null}
    return {frec:'Q', dias:[Number(p[2])], semanas:[], hora:p[3], ancla:ancla};
  }
  return null;
}

function saleReg(f, d){
  const r=typeof f=='string' ? leeReg(f) : f;
  if (!r || !r.dias.includes(d.getDay())){return false}
  if (r.frec=='M'){
    const sem=String(Math.floor((d.getDate()-1)/7)+1);
    const ult=new Date(d.getFullYear(), d.getMonth(), d.getDate()+7).getMonth()!=d.getMonth();
    return r.semanas.includes(sem) || (r.semanas.includes('L') && ult);
  }
  if (r.frec=='Q'){
    const dias=Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())-Date.parse(r.ancla+'T00:00:00Z'))/864e5);
    return ((dias%14)+14)%14==0;
  }
  return true;
}

function leeEvt(f){
  const m=String(f||'').match(/^EVT\.(\d{1,2})\.[A-Z]{3}\.(\?|\d{1,2}(?:-\d{1,2})?)\.(\d{4})/);
  if (!m) return null;
  const mes=+m[1], anyo=+m[3];
  if (m[2]=='?') return {anyo, mes, ini: null, fin: new Date(anyo, mes+1, 0, 23, 59, 59)};
  const [d1,d2]=m[2].split('-').map(Number), ultimo=d2===undefined ? d1 : d2;
  return {anyo, mes, ini: new Date(anyo, mes, d1), fin: new Date(anyo, ultimo<d1 ? mes+1 : mes, ultimo, 23, 59, 59)};
}

function enCursoEvt(f){
  const e=leeEvt(f), ahora=new Date();
  return !!(e && e.ini && e.ini<=ahora && ahora<=e.fin);
}

function locDe(fila){
  const l=(leeVarios(fila).loc||[''])[0];
  return l=='?' ? '' : l;
}

function semanasReg(ss){
  const ord={'1':'1st','2':'2nd','3':'3rd','4':'4th','5':'5th','L':'last'};
  return ss.map(s => ord[s]||s).join(',');
}

function textoReg(f){
  const r=leeReg(f);
  if (!r){return String(f||'')}
  const dias=['sun','mon','tue','wed','thu','fri','sat'];
  const cuando=r.frec=='D' ? 'daily' : (r.frec=='Q' ? 'every other ' : '')+(r.dias.length ? r.dias.map(d => dias[d]).join(',') : '?')
    +(r.frec=='M' ? ' '+(r.semanas.length ? semanasReg(r.semanas) : 'monthly (week?)') : '');
  return cuando+(r.hora ? ' '+r.hora : '');
}

const AGENDAS_WEB=/^https?:\/\/(www\.)?(agendadeltango\.com|canarytango\.com|hoy-milonga\.com|ktnow\.kr|malagamilongas\.com|tango-argentin\.fr|tangobratislava\.com|tangocat\.net|tangoenbarcelona\.es|tango-international\.eu|tangolx\.com|tangomarathons\.com|tangotoday\.net|tangovalencia\.com|tangoweekend\.org)\/[^?#]*[^\/?#]/i;
function esAgendaWeb(u){ return AGENDAS_WEB.test(String(u||'')); }

function esEvento(tipo){
  return ['event','venue','milonga','practica','academy','list'].includes(String(tipo).trim().split(' ')[0]);
}

let _tango = null;
function datosTango(){
  const t = typeof privatetango != 'undefined' ? privatetango : typeof publictango != 'undefined' ? publictango : [];
  if (!_tango || _tango.todas !== t){
    _tango = {todas: t, eventos: t.filter(c => esEvento(c[CAMPO.tipo])), personas: t.filter(c => !esEvento(c[CAMPO.tipo]))};
  }
  return _tango;
}
const eventosTango = () => datosTango().eventos;
const personasTango = () => datosTango().personas;
const esPrivado = () => typeof privatetango != 'undefined';

const fechaTango = () => typeof privatetangoFecha != 'undefined' ? privatetangoFecha : typeof publictangoFecha != 'undefined' ? publictangoFecha : '';

const densidadTango = () => typeof privatetangoDensidad != 'undefined' ? privatetangoDensidad : typeof publictangoDensidad != 'undefined' ? publictangoDensidad : null;

function idDe(fila){
  const x = String(fila[CAMPO.id] || '').trim();
  return /^[A-Za-z]{8}$/.test(x) ? x : '';
}

const SEGUIMIENTO=/^(utm_\w+|fbclid|gclid|mibextid|acontext|__tn__|__cft__\[?\d*\]?|rdid|ref|ref_src|si|igsh|share_url)=/;
function claveUrl(u){
  u=String(u||'').trim().toLowerCase();
  if (u=='' || u=='-'){return ''}
  u=u.replace(/^https?:\/\//,'').replace(/^(www\.|m\.|web\.)/,'').split('#')[0];
  const i=u.indexOf('?');
  const ruta=(i<0 ? u : u.slice(0,i)).replace(/\/+$/,''), q=i<0 ? '' : u.slice(i+1);

  const fid=ruta.match(/^(?:facebook|fb)\.com\/(?:p\/[^\/]*-|people\/[^\/]+\/)?(\d{6,})$/);
  if (fid){return 'facebook.com/profile.php?id='+fid[1]}

  const fev=ruta.match(/^(?:facebook|fb)\.com\/events\/(?:[^?]*\/)?(\d{6,})$/);
  if (fev){return 'facebook.com/events/'+fev[1]}
  const ps=/^(facebook\.com|fb\.com)/.test(ruta)
    ? q.split('&').filter(p => /^(id|fbid)=\d+$|^set=[\w.]+$/.test(p)).slice(0,1)
    : q.split('&').filter(p => p && !SEGUIMIENTO.test(p));
  return ruta+(ps.length ? '?'+ps.join('&') : '');
}

let fotoSetsCache=null;
function fotoDeId(idfoto,evento){
  if (!idfoto || idfoto=='-'){return null}
  if (!fotoSetsCache){
    fotoSetsCache=Object.fromEntries(['1','2','8'].map(c =>
      [c,new Set(typeof fotosId!='undefined' && fotosId[c] ? fotosId[c] : [])]));
  }
  const perfil=typeof fotosPerfil!='undefined' && fotosPerfil.includes(idfoto);
  for (const c of (evento && !perfil ? ['2','1','8'] : ['1','2','8']))
    for (const e of ['jpg','webp','png'])
      if (fotoSetsCache[c].has(idfoto+'.'+e)){return {carpeta:c, fichero:idfoto+'.'+e}}
  return null;
}

function bajaFichero(nombre,texto,tipo){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([texto],{type:tipo}));
  a.download=nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href),1000);
}

var TIPOS = {
  "milonga":            {"color": "#adf5d7", "roles": "mlg",     "desc": "milonga: regular (REG) o de un día (EVT: rol iti, itinerante o especial; con show, rol shw)"},
  "practica":           {"color": "#d5f5c8", "roles": "prc",     "desc": "práctica: milonga relajada para practicar (regular)"},
  "venue":              {"color": "#fae3ad", "roles": "",        "desc": "sala, local"},
  "event":              {"color": "#e5f9ff", "roles": "",        "desc": "sin definir: no se sabe cuál (se decide más adelante)"},
  "event party":        {"color": "#d7f6fa", "roles": "mlg",     "desc": "fiesta: dos días o menos"},
  "event festival":     {"color": "#c3e8ff", "roles": "mlg,wks,shw", "desc": "festival: con artistas (shows, clases)"},
  "event encuentro":    {"color": "#7db1ff", "roles": "mlg,enc",     "desc": "encuentro milonguero"},
  "event marathon":     {"color": "#acccfc", "roles": "mlg,mar",     "desc": "maratón: sin artistas, solo baile"},
  "event camp":         {"color": "#9fd8cb", "roles": "mlg,wks", "desc": "camp: campamento de varios días o semanas, con clases y milongas"},
  "event championship": {"color": "#ff6961", "roles": "cup",     "desc": "campeonato, competición"},
  "event seminar":      {"color": "#d0e0f0", "roles": "wks",     "desc": "seminario: una sola pareja de profesores, con clases"},
  "academy":            {"color": "#f3d4ff", "roles": "",     "desc": "academia, escuela, estudio"},
  "list":               {"color": "#e0d4f7", "roles": "",        "desc": "lista o agenda de una zona"}
};

var TIPOS_PERSONA = {
  "person":    {"publico": 0, "conRoles": 1, "desc": "un tanguero",                "color": "#f0f0f0"},
  "group":     {"publico": 1, "conRoles": 0, "desc": "grupo o comunidad de tango", "color": "#c8f0f0"},
  "couple":    {"publico": 1, "conRoles": 1, "desc": "pareja de baile: una ficha para los dos (sus bailarines: ar1 y ar2, sus ids: ai1 y ai2)", "color": "#ffd6e7"}
};

var ROLES = {
  "art": {"publico": 1,"desc": "artista",                                  "nombre": "artista",     "color": "#e4ddff","colorPeople": "#e4adff"},
  "p26": {"publico": 1,"desc": "PTC 2026",                                 "nombre": "ptc26",       "color": "#ffe0b3","colorPeople": "#ffe0b3"},
  "p25": {"publico": 1,"desc": "PTC 2025",                                 "nombre": "ptc25",       "color": "#ffe9cc","colorPeople": "#ffe9cc"},
  "p24": {"publico": 1,"desc": "PTC 2024",                                 "nombre": "ptc24",       "color": "#fff2e0","colorPeople": "#fff2e0"},
  "org": {"publico": 1,"desc": "organiza",                                 "nombre": "organiza",    "color": "#ebc4ff","colorPeople": "#ccffcc"},
  "djm": {"publico": 1,"desc": "pasa música",                              "nombre": "tangoDJ",     "color": "#db94ff","colorPeople": "#db94ff"},
  "wrt": {"publico": 1,"desc": "crea contenido: artículos, vídeos, fotos", "nombre": "writer",      "color": "#f9fea0","colorPeople": "#F9EE90"},
  "tch": {"publico": 1,"desc": "profesor que da clases",                   "nombre": "teacher",     "color": "#b3f0e0","colorPeople": "#b3f0e0"},
  "shp": {"publico": 1,"desc": "tienda",                                   "nombre": "shop",        "color": "#d4f5a3","colorPeople": "#d4f5a3"},
  "hst": {"publico": 1,"desc": "alojamiento",                              "nombre": "hostel",      "color": "#d9f2c4","colorPeople": "#d9f2c4"},
};

var ROLES_EVENTO = {
  "mlg": {"desc": "milonga",                    "nombre": "milonga"},
  "prc": {"desc": "práctica",                   "nombre": "practica"},
  "enc": {"desc": "milongas de encuentro",      "nombre": "encuentro"},
  "mar": {"desc": "milongas de maratón",        "nombre": "marathon"},
  "wks": {"desc": "workshops, clases",          "nombre": "workshop"},
  "pvt": {"desc": "clases privadas",            "nombre": "private"},
  "shw": {"desc": "show",                       "nombre": "show"},
  "cup": {"desc": "competición, campeonato, cup", "nombre": "championship"},
  "liv": {"desc": "música en vivo, orquesta",   "nombre": "live"},
  "iti": {"desc": "milonga de un día: itinerante o especial (no es regular; suele coincidir con una regular)", "nombre": "itinerant"}
};


async function descifra(aviso){
  if (typeof DATOS_CIFRADOS == 'undefined') return true;
  const k = new URLSearchParams(location.hash.slice(1)).get('k') || '';
  try {
    const bytes = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
    const datos = bytes(DATOS_CIFRADOS);
    const clave = await crypto.subtle.importKey('raw', bytes(k.replace(/-/g, '+').replace(/_/g, '/')), 'AES-GCM', false, ['decrypt']);
    const texto = await crypto.subtle.decrypt({name: 'AES-GCM', iv: datos.slice(0, 12)}, clave, datos.slice(12));
    (0, eval)(new TextDecoder().decode(texto));
    return true;
  } catch (e){
    aviso(k ? 'la clave de la url no es válida' : 'falta la clave en la url (#k=...)');
    return false;
  }
}
