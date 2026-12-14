// VGA · Agregador de canales (página) · lógica · ORDEN #036 · SOLO LABORATORIO
//
// Sin dependencias y sin acceso al DOM. Las URLs de origen y la clave viven solo en memoria.
// Las reglas son las mismas que la CLI de catálogo y el agregador de línea de comandos.

export const CATEGORIAS = ['general', 'noticias', 'deportes', 'infantil', 'peliculas', 'series', 'musica', 'cultura', 'internacional', 'otros'];
export const PAQUETES = { doble_play: ['doble_play'], doble_plus: ['doble_plus'], ambos: ['doble_play', 'doble_plus'] };
export const PATRON_ID = /^[a-z0-9][a-z0-9-]{2,39}$/;
export const PATRON_REFERENCIA = /^[A-Za-z0-9._\/-]{3,60}$/;
export const CAMPOS_CANAL = ['id', 'nombre', 'logo', 'categoria', 'orden', 'paquetes', 'disponibilidad', 'publicacion', 'referencia_autorizacion', 'fecha_validacion', 'fuentes'];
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
  if (errores.length) return { ok: false, errores };
  return {
    ok: true,
    canal: {
      id,
      nombre,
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
      return { ok: false, codigo: 'SIN_RESPUESTA', mensaje: 'No hubo respuesta del Worker de LAB.', errores: [] };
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
    aplicar: (token) => llamar('POST', '/admin/catalogo/aplicar', { token }),
  };
}
