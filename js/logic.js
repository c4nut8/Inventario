/* Lógica de negocio: identidad del bien, conciliación, importación y exportación. */
const Inv = (() => {
  const state = { bienes: [], ambientes: [], verifs: [], config: {} };
  const idx = { bien: new Map(), amb: new Map(), codes: new Map(), verif: new Map() };

  const DEFAULT_CONFIG = {
    entidad: 'MUNICIPALIDAD DISTRITAL DE NUEVO IMPERIAL', verificador: '',
    campania: { id: String(new Date().getFullYear()), nombre: 'Verificación ' + new Date().getFullYear() },
    anioBase: 2025, demo: false,
  };

  const ESTADOS = { N: 'Nuevo', B: 'Bueno', R: 'Regular', M: 'Malo', X: 'RAEE', Y: 'Chatarra' };
  const SITUACIONES = { U: 'En uso', D: 'Desuso' };

  const STATUS = {
    pendiente:        { label: 'Pendiente', cls: 'st-pend' },
    coincide:         { label: 'Coincide', cls: 'st-ok' },
    regularizado:     { label: 'Regularizado', cls: 'st-ok' },
    faltante:         { label: 'Faltante', cls: 'st-bad' },
    sobrante:         { label: 'Sobrante', cls: 'st-extra' },
    cambio_ubicacion: { label: 'Cambió de lugar', cls: 'st-warn' },
    cambio_estado:    { label: 'Cambió de estado', cls: 'st-warn' },
  };

  const norm = (c) => String(c == null ? '' : c).trim().toUpperCase().replace(/\s+/g, '');
  const pad = (n, w) => String(n).padStart(w, '0');
  const nowIso = () => new Date().toISOString();
  const campId = () => state.config.campania.id;

  function rebuild() {
    idx.bien = new Map(state.bienes.map((b) => [b.id, b]));
    idx.amb = new Map(state.ambientes.map((a) => [a.id, a]));
    idx.verif = new Map();
    const cid = campId();
    state.verifs.forEach((v) => { if (v.campania === cid) idx.verif.set(v.bienId, v); });
    idx.codes = new Map();
    const add = (code, id) => {
      const k = norm(code);
      if (!k || k === 'S/C' || k === 'S/S') return;
      if (!idx.codes.has(k)) idx.codes.set(k, new Set());
      idx.codes.get(k).add(id);
    };
    state.bienes.forEach((b) => {
      add(b.id, b.id); add(b.codPat, b.id); add(b.serie, b.id);
      (b.etiquetas || []).forEach((e) => add(e.codigo, b.id));
    });
  }

  async function load() {
    await DB.open();
    state.bienes = await DB.getAll('bienes');
    state.ambientes = await DB.getAll('ambientes');
    state.verifs = await DB.getAll('verificaciones');
    const cfg = await DB.loadConfig();
    state.config = Object.assign({}, DEFAULT_CONFIG, cfg);
    rebuild();
  }

  async function setConfig(key, value) {
    state.config[key] = value;
    await DB.setConfig(key, value);
    rebuild();
  }

  /* Busca por cualquier código: id interno, cód. patrimonial, etiqueta de cualquier año o serie.
     Devuelve varios resultados si un código corto se repitió entre años. */
  function findByCode(code) {
    const k = norm(code);
    if (!k) return [];
    let ids = idx.codes.get(k);
    if (!ids) {
      // Tolera ceros a la izquierda (001031 vs 1031) solo si el resultado es único
      const sinCeros = k.replace(/^0+/, '');
      const hits = new Set();
      if (sinCeros) idx.codes.forEach((set, key) => { if (key.replace(/^0+/, '') === sinCeros) set.forEach((i) => hits.add(i)); });
      ids = hits;
    }
    return [...(ids || [])].map((id) => idx.bien.get(id)).filter(Boolean);
  }

  function search(text) {
    const q = String(text || '').trim().toUpperCase();
    if (!q) return state.bienes;
    const parts = q.split(/\s+/);
    return state.bienes.filter((b) => {
      const hay = [b.id, b.codPat, b.denominacion, b.marca, b.modelo, b.serie, b.color, b.observacion,
        (idx.amb.get(b.ambienteId) || {}).nombre, ...(b.etiquetas || []).map((e) => e.codigo)].join(' ').toUpperCase();
      return parts.every((p) => hay.includes(p));
    });
  }

  const verifOf = (bien) => idx.verif.get(bien.id) || null;

  function statusOf(bien) {
    const v = verifOf(bien);
    if (bien.origen === 'sobrante') return 'sobrante';
    if (!v) return 'pendiente';
    if (v.resultado === 'no_encontrado') return 'faltante';
    if (v.regularizado) return 'regularizado';
    if (v.cambioUbic) return 'cambio_ubicacion';
    if (v.cambioEstado) return 'cambio_estado';
    return 'coincide';
  }

  const activos = () => state.bienes.filter((b) => !b.baja);

  function stats() {
    const lista = activos();
    const s = { total: 0, verificados: 0, pendiente: 0, coincide: 0, regularizado: 0, faltante: 0, sobrante: 0, cambio_ubicacion: 0, cambio_estado: 0, sinCodigo: 0, paraBaja: 0, porAmbiente: {} };
    state.ambientes.forEach((a) => { s.porAmbiente[a.id] = { esperados: 0, pendiente: 0, coincide: 0, faltante: 0, cambios: 0, sobrante: 0 }; });
    lista.forEach((b) => {
      const st = statusOf(b);
      const pa = s.porAmbiente[b.ambienteId] || (s.porAmbiente[b.ambienteId] = { esperados: 0, pendiente: 0, coincide: 0, faltante: 0, cambios: 0, sobrante: 0 });
      s[st]++;
      if (b.origen === 'sobrante') { pa.sobrante++; s.verificados++; }
      else {
        s.total++; pa.esperados++;
        if (st === 'pendiente') pa.pendiente++;
        else { s.verificados++; if (st === 'faltante') pa.faltante++; else if (st === 'coincide' || st === 'regularizado') pa.coincide++; else pa.cambios++; }
      }
      if (!b.codPat) s.sinCodigo++;
      if (b.estado === 'X' || b.estado === 'Y') s.paraBaja++;
    });
    s.verificadosEsperados = s.total - s.pendiente;
    s.avance = s.total ? Math.round((s.verificadosEsperados / s.total) * 100) : 0;
    return s;
  }

  const etiquetaAnio = (b, anio) => {
    const e = (b.etiquetas || []).filter((x) => Number(x.anio) === Number(anio));
    return e.length ? e[e.length - 1].codigo : '';
  };
  const mejorCodigo = (b) => b.codPat || etiquetaAnio(b, state.config.anioBase) || ((b.etiquetas || []).slice(-1)[0] || {}).codigo || b.id;

  async function saveBien(b) {
    b.actualizado = nowIso();
    await DB.put('bienes', b);
    if (!idx.bien.has(b.id)) state.bienes.push(b);
    rebuild();
  }

  function nextBienId() {
    let max = 0;
    state.bienes.forEach((b) => { const m = /^NI-(\d+)$/.exec(b.id); if (m) max = Math.max(max, Number(m[1])); });
    return 'NI-' + pad(max + 1, 6);
  }

  async function saveVerif({ bien, resultado, ambienteId, estado, situacion, nota, foto, patch }) {
    if (patch) Object.assign(bien, patch);
    const esSobrante = bien.origen === 'sobrante';
    const encontrado = resultado === 'encontrado';
    const v = {
      id: `${campId()}:${bien.id}`, bienId: bien.id, campania: campId(), fecha: nowIso(),
      verificador: state.config.verificador || '', resultado,
      ambienteId: encontrado ? ambienteId : '', ambienteEsperadoId: bien.ambienteId,
      estado: encontrado ? estado : '', estadoEsperado: bien.estado,
      situacion: encontrado ? situacion : '', situacionEsperada: bien.situacion,
      nota: nota || '', foto: foto || '',
      cambioUbic: encontrado && !esSobrante && ambienteId !== bien.ambienteId,
      cambioEstado: encontrado && !esSobrante && (estado !== bien.estado || situacion !== bien.situacion),
      regularizado: false,
    };
    if (esSobrante && encontrado) { bien.ambienteId = ambienteId; bien.estado = estado; bien.situacion = situacion; }
    await DB.put('verificaciones', v);
    const i = state.verifs.findIndex((x) => x.id === v.id);
    if (i >= 0) state.verifs[i] = v; else state.verifs.push(v);
    await saveBien(bien);
    return v;
  }

  async function clearVerif(bien) {
    const id = `${campId()}:${bien.id}`;
    await DB.del('verificaciones', id);
    state.verifs = state.verifs.filter((x) => x.id !== id);
    rebuild();
  }

  async function createSobrante(data) {
    const bien = {
      id: nextBienId(), codPat: data.codPat || '', denominacion: data.denominacion, marca: data.marca || 'S/M', modelo: data.modelo || 'S/M',
      color: data.color || '', serie: data.serie || 'S/S', dimensiones: data.dimensiones || 'S/D', estado: data.estado || 'B',
      situacion: data.situacion || 'U', observacion: data.observacion || 'Hallado durante la verificación', ambienteId: data.ambienteId,
      anioAdq: '', etiquetas: data.codigoVisible ? [{ anio: new Date().getFullYear(), codigo: data.codigoVisible, tipo: 'Etiqueta hallada en campo' }] : [],
      origen: 'sobrante', baja: false, creado: nowIso(), actualizado: nowIso(),
    };
    await saveBien(bien);
    await saveVerif({ bien, resultado: 'encontrado', ambienteId: data.ambienteId, estado: bien.estado, situacion: bien.situacion, nota: data.nota || 'Sin registro en el inventario', foto: data.foto });
    return bien;
  }

  /* Aplica a la base los cambios confirmados en la verificación (ubicación, estado, situación). */
  async function regularizar() {
    let n = 0;
    const cambios = [];
    for (const b of state.bienes) {
      const v = verifOf(b);
      if (!v || v.resultado !== 'encontrado' || v.regularizado || b.origen === 'sobrante') continue;
      if (!v.cambioUbic && !v.cambioEstado) continue;
      b.ambienteId = v.ambienteId; b.estado = v.estado; b.situacion = v.situacion; b.actualizado = nowIso();
      v.regularizado = true;
      cambios.push(b, v); n++;
    }
    await DB.putMany('bienes', state.bienes.filter((b) => cambios.includes(b)));
    await DB.putMany('verificaciones', state.verifs.filter((v) => cambios.includes(v)));
    rebuild();
    return n;
  }

  async function nuevaCampania(nombre) {
    const id = String(Date.now());
    await setConfig('campania', { id, nombre: nombre || 'Verificación ' + new Date().getFullYear() });
  }

  async function loadDataset({ ambientes, bienes, verifs, config }) {
    await DB.clearAll();
    await DB.putMany('ambientes', ambientes);
    await DB.putMany('bienes', bienes);
    await DB.putMany('verificaciones', verifs || []);
    for (const [k, v] of Object.entries(config || {})) await DB.setConfig(k, v);
    state.ambientes = ambientes; state.bienes = bienes; state.verifs = verifs || [];
    state.config = Object.assign({}, DEFAULT_CONFIG, config || {});
    rebuild();
  }

  async function wipe() {
    await DB.clearAll();
    state.bienes = []; state.ambientes = []; state.verifs = []; state.config = Object.assign({}, DEFAULT_CONFIG);
    rebuild();
  }

  /* ---------- Importación desde Excel / CSV ---------- */
  const HEADERS = {
    codPat: ['codpatrimonial', 'codigopatrimonial', 'codpat', 'codigo', 'codigodelbien', 'cod'],
    denominacion: ['denominacion', 'denominaciondelbien', 'bien', 'descripcion', 'nombre'],
    marca: ['marca'], modelo: ['modelo'], color: ['color'], serie: ['serie', 'nroserie', 'numeroserie'],
    dimensiones: ['dimensiones', 'dimension'], estado: ['estado', 'est'], situacion: ['situacion', 'sit'],
    observacion: ['observacion', 'observaciones'], ambiente: ['ambiente', 'oficina', 'ubicacion', 'area'],
    responsable: ['responsable', 'usuario', 'usuarioresponsable'], unidad: ['unidadorganica', 'unidad'],
    local: ['local', 'sede'], piso: ['piso'],
  };
  const slug = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

  function importRows(rows, { reemplazar }) {
    if (!rows.length) throw new Error('El archivo no tiene filas.');
    const cols = Object.keys(rows[0]);
    const map = {}; const yearCols = [];
    cols.forEach((c) => {
      const s = slug(c);
      const ym = /^(cod|codigo|etiqueta|etiq|inv|inventario)(20\d\d)$/.exec(s);
      if (ym) { yearCols.push([Number(ym[2]), c]); return; }
      for (const [field, names] of Object.entries(HEADERS)) {
        if (map[field] === undefined && names.includes(s)) { map[field] = c; break; }
      }
    });
    if (map.denominacion === undefined) throw new Error('No se encontró la columna “Denominación”. Usa la plantilla de Excel.');

    const ambientes = reemplazar ? [] : state.ambientes.slice();
    const ambByName = new Map(ambientes.map((a) => [slug(a.nombre), a]));
    let ambSeq = ambientes.length;
    const bienes = reemplazar ? [] : state.bienes.slice();
    let seq = 0;
    bienes.forEach((b) => { const m = /^NI-(\d+)$/.exec(b.id); if (m) seq = Math.max(seq, Number(m[1])); });
    const get = (row, f) => (map[f] === undefined ? '' : String(row[map[f]] == null ? '' : row[map[f]]).trim());
    let nuevos = 0;

    rows.forEach((row) => {
      const den = get(row, 'denominacion');
      if (!den) return;
      let nombre = get(row, 'ambiente') || 'SIN AMBIENTE';
      let amb = ambByName.get(slug(nombre));
      if (!amb) {
        amb = { id: 'A' + pad(++ambSeq, 2), nombre: nombre.toUpperCase(), unidad: (get(row, 'unidad') || nombre).toUpperCase(), local: (get(row, 'local') || '').toUpperCase(), piso: (get(row, 'piso') || '').toUpperCase(), responsable: get(row, 'responsable'), cargo: '' };
        ambientes.push(amb); ambByName.set(slug(nombre), amb);
      }
      const cp = get(row, 'codPat'); const codPat = /^s\/?c$/i.test(cp) ? '' : cp;
      const etiquetas = yearCols.map(([y, c]) => ({ anio: y, codigo: String(row[c] == null ? '' : row[c]).trim(), tipo: 'Importada del inventario ' + y })).filter((e) => e.codigo && !/^s\/?c$/i.test(e.codigo)).sort((a, b) => a.anio - b.anio);
      const est = (get(row, 'estado') || 'B').toUpperCase().charAt(0);
      const sit = (get(row, 'situacion') || 'U').toUpperCase().charAt(0);
      bienes.push({
        id: 'NI-' + pad(++seq, 6), codPat, denominacion: den.toUpperCase(), marca: get(row, 'marca') || 'S/M', modelo: get(row, 'modelo') || 'S/M',
        color: get(row, 'color'), serie: get(row, 'serie') || 'S/S', dimensiones: get(row, 'dimensiones') || 'S/D',
        estado: ESTADOS[est] ? est : 'B', situacion: sit === 'D' ? 'D' : 'U', observacion: get(row, 'observacion'),
        ambienteId: amb.id, anioAdq: '', etiquetas, origen: 'inventario', baja: false, creado: nowIso(), actualizado: nowIso(),
      });
      nuevos++;
    });
    return { ambientes, bienes, nuevos };
  }

  async function applyImport({ ambientes, bienes }, reemplazar) {
    if (reemplazar) { await DB.clear('bienes'); await DB.clear('ambientes'); await DB.clear('verificaciones'); state.verifs = []; }
    await DB.putMany('ambientes', ambientes);
    await DB.putMany('bienes', bienes);
    state.ambientes = ambientes; state.bienes = bienes;
    await setConfig('demo', false);
  }

  /* ---------- Exportación ---------- */
  function conciliacionRows() {
    return activos().map((b) => {
      const v = verifOf(b); const st = statusOf(b);
      const aE = (idx.amb.get(b.ambienteId) || {}).nombre || '';
      const aH = v && v.ambienteId ? (idx.amb.get(v.ambienteId) || {}).nombre || '' : '';
      return {
        'ID interno': b.id, 'Cód. patrimonial': b.codPat || 'S/C', 'Denominación': b.denominacion, 'Marca': b.marca, 'Modelo': b.modelo,
        'Serie': b.serie, 'Resultado': STATUS[st].label, 'Ambiente (inventario)': aE, 'Ambiente (hallado)': aH,
        'Estado (inventario)': v ? v.estadoEsperado : b.estado, 'Estado (hallado)': v ? v.estado : '',
        'Fecha verificación': v ? v.fecha.slice(0, 16).replace('T', ' ') : '', 'Verificador': v ? v.verificador : '', 'Nota': v ? v.nota : '',
      };
    });
  }

  function exportExcel() {
    const wb = XLSX.utils.book_new();
    const bienes = state.bienes.map((b) => {
      const o = {
        'ID interno': b.id, 'Cód. patrimonial': b.codPat || 'S/C', 'Denominación': b.denominacion, 'Marca': b.marca, 'Modelo': b.modelo, 'Color': b.color,
        'Serie': b.serie, 'Dimensiones': b.dimensiones, 'Estado': b.estado, 'Situación': b.situacion, 'Observación': b.observacion,
        'Ambiente': (idx.amb.get(b.ambienteId) || {}).nombre || '', 'Origen': b.origen, 'De baja': b.baja ? 'SÍ' : '',
      };
      return o;
    });
    const etiquetas = [];
    state.bienes.forEach((b) => (b.etiquetas || []).forEach((e) => etiquetas.push({ 'ID interno': b.id, 'Cód. patrimonial': b.codPat || 'S/C', 'Año': e.anio, 'Código en etiqueta': e.codigo, 'Tipo de etiqueta': e.tipo })));
    const ws = (rows) => XLSX.utils.json_to_sheet(rows.length ? rows : [{}]);
    XLSX.utils.book_append_sheet(wb, ws(bienes), 'Bienes');
    XLSX.utils.book_append_sheet(wb, ws(etiquetas), 'Etiquetas históricas');
    XLSX.utils.book_append_sheet(wb, ws(conciliacionRows()), 'Conciliación');
    XLSX.writeFile(wb, `inventario_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  function plantilla() {
    const wb = XLSX.utils.book_new();
    const rows = [
      { 'Cód. Patrimonial': '740899500067', 'Cód 2025': '1232', 'Cód 2024': '1031', 'Denominación': 'UNIDAD CENTRAL DE PROCESO - CPU', 'Marca': 'HP', 'Modelo': 'EliteDesk 800 G1 SFF', 'Color': 'NEGRO', 'Serie': 'MXL1234ABC', 'Dimensiones': 'S/D', 'Estado': 'B', 'Situación': 'U', 'Observación': '', 'Ambiente': 'UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', 'Unidad orgánica': 'UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', 'Local': 'PALACIO MUNICIPAL', 'Piso': 'PISO 03', 'Responsable': 'Nombre del responsable' },
      { 'Cód. Patrimonial': 'S/C', 'Cód 2025': '1015', 'Cód 2024': '0576', 'Denominación': 'MONITOR PLANO', 'Marca': 'LG', 'Modelo': '19M38A', 'Color': 'NEGRO', 'Serie': 'S/S', 'Dimensiones': 'S/D', 'Estado': 'R', 'Situación': 'U', 'Observación': 'SERIE INACCESIBLE', 'Ambiente': 'UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', 'Unidad orgánica': '', 'Local': '', 'Piso': '', 'Responsable': '' },
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Inventario');
    XLSX.writeFile(wb, 'plantilla_inventario.xlsx');
  }

  const backupJson = () => JSON.stringify({ version: 1, exportado: nowIso(), ambientes: state.ambientes, bienes: state.bienes, verifs: state.verifs, config: state.config });

  return {
    state, idx, ESTADOS, SITUACIONES, STATUS, norm, load, setConfig, findByCode, search, verifOf, statusOf, activos, stats,
    etiquetaAnio, mejorCodigo, saveBien, nextBienId, saveVerif, clearVerif, createSobrante, regularizar, nuevaCampania,
    loadDataset, wipe, importRows, applyImport, conciliacionRows, exportExcel, plantilla, backupJson,
  };
})();
