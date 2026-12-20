'use strict';
// Sesión de la SuperApp 3.0 Alpha.
// Persistencia: solo sessionStorage, con la clave CLAVE_SESION.
// Solo este archivo lee, escribe o borra esa clave.
const VGAAuth=(()=>{
  const base='https://vga-tv-prueba-2.acostaenn.workers.dev';
  const CLAVE_SESION='vga_superapp_session_v1';
  const allowed=new Set(['internet','doble_play','doble_plus']);
  let current=null;

  async function request(path,options){
    const c=new AbortController();
    const timer=setTimeout(()=>c.abort(),12000);
    try{
      const r=await fetch(base+path,{...options,signal:c.signal,cache:'no-store',referrerPolicy:'no-referrer'});
      const d=await r.json();
      return {r,d};
    }finally{
      clearTimeout(timer);
    }
  }

  function normalize(d,token){
    if(!d.ok||typeof d.usuario!=='string'||!allowed.has(d.paquete)||typeof token!=='string'||!token)throw Error('Respuesta de sesión no válida.');
    return {usuario:d.usuario,paquete:d.paquete,token};
  }

  function guardarSesion(s){
    try{
      sessionStorage.setItem(CLAVE_SESION,JSON.stringify({usuario:s.usuario,paquete:s.paquete,token:s.token}));
    }catch(_){}
  }

  function borrarSesion(){
    try{sessionStorage.removeItem(CLAVE_SESION);}catch(_){}
  }

  function leerSesion(){
    try{
      const raw=sessionStorage.getItem(CLAVE_SESION);
      if(!raw)return null;
      const d=JSON.parse(raw);
      if(d&&typeof d.usuario==='string'&&allowed.has(d.paquete)&&typeof d.token==='string'&&d.token){
        return {usuario:d.usuario,paquete:d.paquete,token:d.token};
      }
      borrarSesion();
      return null;
    }catch(_){
      borrarSesion();
      return null;
    }
  }

  return {
    session:()=>current?{...current}:null,

    clear:()=>{
      current=null;
      borrarSesion();
    },

    async login(usuario,password){
      const {r,d}=await request('/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({usuario,password})});
      if(!r.ok||!d.ok)throw Error(d.mensaje||'No se pudo iniciar sesión.');
      current=normalize(d,d.token);
      guardarSesion(current);
      return this.session();
    },

    async validate(){
      const before=current;
      if(!before)return null;
      const {r,d}=await request('/sesion',{headers:{Authorization:'Bearer '+before.token}});
      if(current!==before)return null;
      if(r.status===401||r.status===403){
        current=null;
        borrarSesion();
        return null;
      }
      if(!r.ok)throw Error('No se pudo verificar la sesión.');
      current=normalize(d,before.token);
      return this.session();
    },

    // Al cargar la página: toma la sesión guardada y la valida con /sesion.
    // Estados: 'sin_sesion', 'ok', 'invalida' (401/403, clave borrada) y
    // 'no_verificada' (red, tiempo agotado u otro error: la clave se conserva).
    async restaurar(){
      const guardada=leerSesion();
      if(!guardada)return {estado:'sin_sesion'};
      const c=new AbortController();
      const timer=setTimeout(()=>c.abort(),12000);
      try{
        const r=await fetch(base+'/sesion',{headers:{Authorization:'Bearer '+guardada.token},signal:c.signal,cache:'no-store',referrerPolicy:'no-referrer'});
        if(r.status===401||r.status===403){
          borrarSesion();
          return {estado:'invalida'};
        }
        if(!r.ok)return {estado:'no_verificada'};
        const d=await r.json();
        current=normalize(d,guardada.token);
        guardarSesion(current);
        return {estado:'ok'};
      }catch(_){
        return {estado:'no_verificada'};
      }finally{
        clearTimeout(timer);
      }
    }
  };
})();
