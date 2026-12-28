// VGA · Agregador de canales (página) · lógica · ORDEN #036 · ORDEN DE CONTINUIDAD (A2, A3, A5) · USO ADMINISTRATIVO
//
// Sin dependencias y sin acceso al DOM. Las URLs de origen y la clave viven solo en memoria.
// Las reglas son las mismas que la CLI de catálogo y el agregador de línea de comandos.

export const CATEGORIAS = ['general', 'nacionales', 'premium', 'noticias', 'deportes', 'infantil', 'peliculas', 'series', 'musica', 'cultura', 'internacional', 'otros'];
export const PAQUETES = { doble_play: ['doble_play'], doble_plus: ['doble_plus'], ambos: ['doble_play', 'doble_plus'] };
export const PATRON_ID = /^[a-z0-9][a-z0-9-]{2,39}$/;
export const PATRON_REFERENCIA = /^[A-Za-z0-9._\/-]{3,60}$/;
export const CAMPOS_CANAL = ['id', 'nombre', 'logo', 'categoria', 'orden', 'numero', 'epg_id', 'paquetes', 'disponibilidad', 'publicacion', 'referencia_autorizacion', 'fecha_validacion', 'fuentes'];
export const MAX_FUENTES = 5;
export const LECTURAS = {
  lista_apta: 'lista; decides tú si la publicas',
  apta_con_observaciones: 'apta con observaciones; revisa antes de publicar',
  no_apta_restriccion_acceso: 'restricción de acceso o región; el Worker no la resuelve; solo borrador',
  no_apta_origen: 'origen no disponible; solo borrador',
  no_apta_reproduccion: 'no reproduce; solo borrador',
  no_concluyente: 'resultado no concluyente; solo borrador',
  no_apta_doble_proxy: 'doble proxy; no se agrega',
};

// Igual que slugNombre del probador: el ID de una señal se obtiene del nombre.
export function slugNombre(nombre) {
  const base = String(nombre || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 40).replace(/-+$/g, '');
  return base.length >= 3 ? base : `canal-${base || 'sin-nombre'}`.slice(0, 40);
}

export const puedePublicar = (diagnostico) => diagnostico === 'lista_apta' || diagnostico === 'apta_con_observaciones';

// Publicación de un canal existente (ORDEN DE CONTINUIDAD, A3): visible, oculto o borrador.
export const PUBLICACIONES = ['publicado', 'oculto', 'borrador'];
export const PAQUETES_CANAL = ['doble_play', 'doble_plus'];

// Solo el dominio. Nunca la ruta ni la consulta.
export function hostDe(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '(dirección no válida)';
  }
}

// Oculta URLs y tokens de cualquier texto antes de mostrarlo.
export function ocultar(texto, secretos = []) {
  let t = String(texto ?? '');
  for (const s of secretos) if (s) t = t.split(s).join('[URL oculta]');
  return t.replace(/https?:\/\/[^\s"'<>]+/gi, '[URL oculta]').replace(/token=[^&\s"'<>]+/gi, 'token=[oculto]');
}

export function logoValido(texto) {
  try {
    const u = new URL(texto);
    return u.protocol === 'https:' && texto.length <= 300;
  } catch {
    return false;
  }
}

// Convierte reporte.json y registros.json del probador en una lista de señales.
export function leerProbador(reporte, registros) {
  if (!reporte || !Array.isArray(reporte.fuentes) || !Array.isArray(registros)) {
    throw new Error('Los archivos no tienen el formato del probador (reporte.json y registros.json).');
  }
  const porId = new Map();
  for (const f of reporte.fuentes) {
    const id = slugNombre(f.nombre);
    porId.set(id, [...(porId.get(id) || []), f]);
  }
  return registros
    .filter((r) => r && typeof r.id === 'string' && Array.isArray(r.fuentes) && typeof r.fuentes[0]?.url === 'string')
    .map((r, i) => {
      const coincidencias = porId.get(r.id) || [];
      return {
        numero: i + 1,
        nombre: String(r.nombre ?? r.id),
        id: r.id,
        disponibilidad: String(r.disponibilidad ?? 'desconocida'),
        estadoFuente: r.fuentes[0].estado === 'activa' ? 'activa' : 'caida',
        url: r.fuentes[0].url,
        host: hostDe(r.fuentes[0].url),
        diagnostico: coincidencias[0]?.diagnostico ?? 'sin_diagnostico',
        ambiguo: coincidencias.length > 1,
        diagnosticoAutomatico: coincidencias[0]?.diagnostico_automatico ?? null,
        validadoManualmente: coincidencias[0]?.validacion === 'manual' || Boolean(r.validacion_manual?.diagnostico),
        destino: coincidencias[0]?.destino ?? r.validacion_manual?.destino ?? null,
        fechaValidacionManual: r.validacion_manual?.fecha ?? null,
      };
    });
}

// Referencia fija del agregador de un solo paso (ORDEN #036): se pone sola al publicar.
export const REFERENCIA_LOCAL = 'AUT-VGA-LOCAL-2026';

// Canal nuevo a partir del formulario. Devuelve errores legibles o el canal listo para proponer.
export function construirCanalNuevo(d) {
  const errores = [];
  const s = d.señal;
  const nombre = String(d.nombre ?? '').trim();
  if (nombre.length < 1 || nombre.length > 80 || /[\u0000-\u001f\u007f]/.test(nombre)) {
    errores.push('Nombre: de 1 a 80 caracteres, sin caracteres de control.');
  }
  const id = String(d.id ?? '').trim();
  if (!PATRON_ID.test(id)) errores.push('ID: de 3 a 40 caracteres, minúsculas, números y guiones. No cambia después.');
  if (!CATEGORIAS.includes(d.categoria)) errores.push('Categoría no válida.');
  const orden = d.orden === '' || d.orden === undefined || d.orden === null ? 0 : Number(d.orden);
  if (!Number.isInteger(orden) || orden < 0 || orden > 9999) errores.push('Orden: entero de 0 a 9999.');
  const paquetes = Object.hasOwn(PAQUETES, d.paquete) ? PAQUETES[d.paquete] : null;
  if (!paquetes) errores.push('Elige un paquete.');
  const logo = String(d.logo ?? '').trim();
  if (logo !== '' && !logoValido(logo)) errores.push('Logo: URL https de 300 caracteres como máximo, o vacío.');
  const publicar = d.publicar === true;
  if (publicar && !puedePublicar(s.diagnostico)) errores.push('Esta señal no es apta para publicar.');
  const referencia = publicar ? REFERENCIA_LOCAL : '';
  const numeroNuevo = normalizarNumero(d.numero);
  if (!numeroNuevo.ok) errores.push('Número: entero de 101 a 999, o vacío.');
  const epgNuevo = String(d.epgId ?? '').trim() || id;
  if (!PATRON_ID.test(epgNuevo)) errores.push('ID EPG: de 3 a 40 caracteres, minúsculas, números y guiones.');
  if (errores.length) return { ok: false, errores };
  return {
    ok: true,
    canal: {
      id,
      nombre,
      numero: numeroNuevo.valor,
      epg_id: epgNuevo,
      logo,
      categoria: d.categoria,
      orden,
      paquetes: [...paquetes],
      disponibilidad: s.disponibilidad,
      publicacion: publicar ? 'publicado' : 'borrador',
      referencia_autorizacion: referencia,
      fecha_validacion: d.hoy,
      fuentes: [{ url: s.url, rol: 'principal', estado: s.estadoFuente }],
    },
  };
}

// Agrega la señal como alternativa a un canal que ya existe. No cambia los demás campos.
export function fusionarAlternativa(actual, señal) {
  const fuentes = Array.isArray(actual.fuentes) ? actual.fuentes : [];
  if (fuentes.some((f) => f.url === señal.url)) {
    return { ok: false, errores: ['Ese canal ya tiene esta señal. No hay nada que agregar.'] };
  }
  if (fuentes.length >= MAX_FUENTES) {
    return { ok: false, errores: [`El canal ya tiene ${MAX_FUENTES} fuentes, el máximo.`] };
  }
  const canal = {};
  for (const campo of CAMPOS_CANAL) if (actual[campo] !== undefined) canal[campo] = actual[campo];
  canal.fuentes = [...fuentes.map((f) => ({ ...f })), { url: señal.url, rol: 'alternativa', estado: señal.estadoFuente }];
  return { ok: true, canal };
}

// Cliente del Worker de administración. Los errores vienen ya limpios de la clave.
export function crearApi(base, clave, fetchImpl = globalThis.fetch) {
  async function llamar(metodo, ruta, cuerpo) {
    let r;
    try {
      r = await fetchImpl(base + ruta, {
        method: metodo,
        redirect: 'error',
        headers: { Authorization: `Bearer ${clave}`, 'Content-Type': 'application/json' },
        body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      });
    } catch {
      return { ok: false, codigo: 'SIN_RESPUESTA', mensaje: 'No hubo respuesta del Worker de VGA.', errores: [] };
    }
    let json = null;
    try { json = await r.json(); } catch { json = null; }
    if (r.status === 200 && json && json.ok === true) return { ok: true, datos: json };
    return {
      ok: false,
      codigo: json?.codigo ?? `HTTP_${r.status}`,
      mensaje: json?.mensaje ?? '',
      errores: Array.isArray(json?.errores) ? json.errores : [],
    };
  }
  return {
    exportar: () => llamar('GET', '/admin/catalogo'),
    proponer: (canal) => llamar('POST', '/admin/catalogo/proponer', { canal }),
    eliminar: (id) => llamar('POST', '/admin/catalogo/eliminar', { id }),
    aplicar: (token) => llamar('POST', '/admin/catalogo/aplicar', { token }),
  };
}


// ---- Administración de canales existentes (ORDEN DE CONTINUIDAD, A2, A3 y A5) ----

// Clave de paquete (formulario) a la lista que guarda el Worker.
export function paquetesDeClave(clave) {
  return Object.hasOwn(PAQUETES, clave) ? [...PAQUETES[clave]] : null;
}

// Clave de formulario a partir de la lista del Worker (para preseleccionar el formulario).
export function claveDePaquetes(lista) {
  const orden = Array.isArray(lista) ? [...lista].sort().join('+') : '';
  if (orden === 'doble_play') return 'doble_play';
  if (orden === 'doble_plus') return 'doble_plus';
  if (orden === 'doble_play+doble_plus') return 'ambos';
  return '';
}

// Resumen de una fila de la lista del catálogo. Nunca incluye URLs.
export function resumenCanal(c) {
  const fuentes = Array.isArray(c.fuentes) ? c.fuentes : [];
  return {
    id: c.id,
    nombre: String(c.nombre ?? c.id),
    numero: c.numero ?? null,
    categoria: c.categoria,
    paquetes: Array.isArray(c.paquetes) ? [...c.paquetes] : [],
    publicacion: c.publicacion,
    fuentes: fuentes.length,
    activas: fuentes.filter((f) => f.estado === 'activa').length,
  };
}

// Canal con cambios a partir del registro actual del Worker. Las reglas son las del Worker:
// publicado exige referencia, fecha y una fuente activa. La referencia y la fecha se ponen solas (A5).
export function construirCanalEditado(d) {
  const b = d.base;
  const errores = [];
  const nombre = String(d.nombre ?? b.nombre ?? '').trim();
  if (nombre.length < 1 || nombre.length > 80 || /[\u0000-\u001f\u007f]/.test(nombre)) {
    errores.push('Nombre: de 1 a 80 caracteres, sin caracteres de control.');
  }
  const categoria = d.categoria ?? b.categoria;
  if (!CATEGORIAS.includes(categoria)) errores.push('Categoría no válida.');
  const orden = d.orden === '' || d.orden === undefined || d.orden === null ? Number(b.orden ?? 0) : Number(d.orden);
  if (!Number.isInteger(orden) || orden < 0 || orden > 9999) errores.push('Orden: entero de 0 a 9999.');
  const paquetes = Array.isArray(d.paquetes) ? [...new Set(d.paquetes)].sort() : [...(b.paquetes || [])].sort();
  if (paquetes.length === 0 || paquetes.some((p) => !PAQUETES_CANAL.includes(p))) errores.push('Elige un paquete.');
  const logo = String(d.logo ?? b.logo ?? '').trim();
  if (logo !== '' && !logoValido(logo)) errores.push('Logo: URL https de 300 caracteres como máximo, o vacío.');
  const publicacion = d.publicacion ?? b.publicacion;
  if (!PUBLICACIONES.includes(publicacion)) errores.push('Publicación no válida.');
  const fuentes = (d.fuentes ?? b.fuentes ?? []).map((f) => ({ url: f.url, rol: f.rol, estado: f.estado }));
  if (fuentes.length < 1 || fuentes.length > MAX_FUENTES) errores.push(`El canal necesita de 1 a ${MAX_FUENTES} fuentes.`);
  if (fuentes.filter((f) => f.rol === 'principal').length !== 1) errores.push('Debe quedar una sola fuente principal.');
  if (publicacion === 'publicado' && !fuentes.some((f) => f.estado === 'activa')) {
    errores.push('Para publicar, al menos una fuente debe estar activa.');
  }
  // b17: al editar, un número vacío conserva el actual; el ID EPG vacío usa el actual o el ID.
  const numeroEd = normalizarNumero(d.numero);
  if (!numeroEd.ok) errores.push('Número: entero de 101 a 999, o vacío.');
  const numeroFinal = numeroEd.vacio ? (b.numero ?? null) : numeroEd.valor;
  const epgEd = String(d.epgId ?? '').trim() || b.epg_id || b.id;
  if (!PATRON_ID.test(epgEd)) errores.push('ID EPG: de 3 a 40 caracteres, minúsculas, números y guiones.');
  if (errores.length) return { ok: false, errores };
  const publicado = publicacion === 'publicado';
  return {
    ok: true,
    canal: {
      id: b.id,
      nombre,
      numero: numeroFinal,
      epg_id: epgEd,
      logo,
      categoria,
      orden,
      paquetes,
      disponibilidad: b.disponibilidad || 'desconocida',
      publicacion,
      referencia_autorizacion: publicado ? (b.referencia_autorizacion || REFERENCIA_LOCAL) : (b.referencia_autorizacion || ''),
      fecha_validacion: publicado ? (b.fecha_validacion || d.hoy) : (b.fecha_validacion || ''),
      fuentes,
    },
  };
}

// Oculta un canal publicado: no cambia nada más. Se puede volver a mostrar.
export function ocultarCanal(base, hoy) {
  return construirCanalEditado({ base, publicacion: 'oculto', hoy });
}

// Vuelve a mostrar un canal oculto o en borrador. Pone la referencia y la fecha si faltan.
export function mostrarCanal(base, hoy) {
  return construirCanalEditado({ base, publicacion: 'publicado', hoy });
}

// Quita una fuente alternativa. La principal no se quita: primero se cambia.
export function quitarFuente(fuentes, url) {
  const actual = fuentes.find((f) => f.url === url);
  if (!actual) return { ok: false, errores: ['Esa fuente ya no está en el canal.'] };
  if (actual.rol === 'principal') return { ok: false, errores: ['La fuente principal no se quita. Primero pon otra como principal.'] };
  return { ok: true, fuentes: fuentes.filter((f) => f.url !== url) };
}

// Hace principal una fuente del canal. La principal anterior pasa a alternativa.
export function hacerPrincipal(fuentes, url) {
  if (!fuentes.some((f) => f.url === url)) return { ok: false, errores: ['Esa fuente ya no está en el canal.'] };
  return { ok: true, fuentes: fuentes.map((f) => ({ ...f, rol: f.url === url ? 'principal' : 'alternativa' })) };
}

// Reemplaza la principal por una señal del probador. La principal anterior queda como alternativa.
export function cambiarPrincipal(fuentes, señal) {
  if (!puedePublicar(señal.diagnostico)) return { ok: false, errores: ['Esta señal no es apta; no se usa como principal.'] };
  if (fuentes.some((f) => f.url === señal.url)) return { ok: false, errores: ['Esa señal ya es una fuente de este canal.'] };
  if (fuentes.length >= MAX_FUENTES) return { ok: false, errores: [`El canal ya tiene ${MAX_FUENTES} fuentes. Quita una antes de cambiar la principal.`] };
  const resto = fuentes.map((f) => (f.rol === 'principal' ? { ...f, rol: 'alternativa' } : { ...f }));
  return { ok: true, fuentes: [{ url: señal.url, rol: 'principal', estado: señal.estadoFuente }, ...resto] };
}

// Agrega una señal apta como alternativa a la lista de fuentes que se está editando.
export function agregarAlternativaEditada(fuentes, señal) {
  if (!puedePublicar(señal.diagnostico)) return { ok: false, errores: ['Esta señal no es apta; no se agrega.'] };
  if (fuentes.some((f) => f.url === señal.url)) return { ok: false, errores: ['Esa señal ya es una fuente de este canal.'] };
  if (fuentes.length >= MAX_FUENTES) return { ok: false, errores: [`El canal ya tiene ${MAX_FUENTES} fuentes, el máximo.`] };
  return { ok: true, fuentes: [...fuentes.map((f) => ({ ...f })), { url: señal.url, rol: 'alternativa', estado: señal.estadoFuente }] };
}

// Eliminar: solo el identificador. El Worker responde con una propuesta que aplicar confirma.
export function idValido(id) {
  return PATRON_ID.test(String(id ?? ''));
}

// ---- b17 · identidad de canales ----
export const NUMERO_MIN = 101;
export const NUMERO_MAX = 999;

// Número de canal: entero de 101 a 999, o vacío. Vacío no es error: significa «sin cambio» al editar y «sin número» al alta.
export function normalizarNumero(valor) {
  if (valor === '' || valor === undefined || valor === null) return { ok: true, valor: null, vacio: true };
  const n = typeof valor === 'number' ? valor : Number(String(valor).trim());
  if (!Number.isInteger(n) || n < NUMERO_MIN || n > NUMERO_MAX) return { ok: false, valor: null, vacio: false };
  return { ok: true, valor: n, vacio: false };
}

// Otro canal que ya usa ese número, o null. El propio canal no cuenta.
export function numeroEnUso(catalogo, numero, idPropio) {
  if (numero === null || numero === undefined) return null;
  return (catalogo || []).find((c) => c.numero === numero && c.id !== idPropio) || null;
}

// Registro del canal para copiar o revisar. Sin URLs de origen: la página no muestra URLs.
export function registroDeCanal(canal) {
  const fuentes = Array.isArray(canal.fuentes) ? canal.fuentes : [];
  return {
    id: canal.id,
    nombre: canal.nombre,
    numero: canal.numero ?? null,
    epg_id: canal.epg_id || canal.id,
    logo: canal.logo || '',
    categoria: canal.categoria,
    orden: canal.orden ?? 0,
    paquetes: Array.isArray(canal.paquetes) ? [...canal.paquetes] : [],
    disponibilidad: canal.disponibilidad,
    publicacion: canal.publicacion,
    referencia_autorizacion: canal.referencia_autorizacion || '',
    fecha_validacion: canal.fecha_validacion || '',
    fuentes: fuentes.map((f) => ({ rol: f.rol, estado: f.estado })),
  };
}
