/* Generador de inventario de DEMOSTRACIÓN. Todos los datos son ficticios.
   Reproduce el problema real: un mismo bien con varias etiquetas de distintos años y bienes sin código. */
const Demo = (() => {
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pad = (n, w) => String(n).padStart(w, '0');

  // Códigos de catálogo ilustrativos (CPU y monitor tomados del formato real; el resto es de ejemplo).
  const CAT = {
    cpu:    { den: 'UNIDAD CENTRAL DE PROCESO - CPU', cat: '74089950', mm: [['HP', 'EliteDesk 800 G1 SFF'], ['ANTRYX', 'S/M'], ['GIGABYTE', 'S/M'], ['HP', 'ProDesk 400 G3'], ['LENOVO', 'ThinkCentre M720']] },
    mon:    { den: 'MONITOR PLANO', cat: '74088187', mm: [['LG', '19M38A'], ['HP', 'V193F'], ['SAMSUNG', 'F22T350FHLXPE'], ['LG', '22MR410']] },
    imp:    { den: 'IMPRESORA A INYECCION DE TINTA', cat: '74084180', mm: [['EPSON', 'L380'], ['EPSON', 'L3250'], ['CANON', 'PIXMA G3110']] },
    lsr:    { den: 'IMPRESORA LASER', cat: '74084178', mm: [['BROTHER', 'HL-L2320D'], ['HP', 'LaserJet M404']] },
    mfp:    { den: 'EQUIPO MULTIFUNCIONAL COPIADORA IMPRESORA SCANNER Y/O FAX', cat: '74082252', mm: [['EPSON', 'L5290'], ['EPSON', 'L6270'], ['HP', 'L6234A']] },
    estab:  { den: 'ESTABILIZADOR', cat: '74080618', mm: [['FORZA', 'FVR1202USB'], ['FORZA', 'SL-1012UL']] },
    sw:     { den: 'SWITCH PARA RED', cat: '74086325', mm: [['TP-LINK', 'TL-SG1024D'], ['TP-LINK', 'TL-SG108'], ['HUAWEI', 'S1700']] },
    router: { den: 'RUTEADOR DE RED - ROUTER', cat: '74086344', mm: [['TP-LINK', 'TL-WR941HP'], ['TP-LINK', 'Archer C6']] },
    tecl:   { den: 'TECLADO - KEYBOARD', cat: '74089963', mm: [['LOGITECH', 'K120'], ['AVATEC', 'CKB-1040B']] },
    silla:  { den: 'SILLA GIRATORIA DE METAL', cat: '56221100', mm: [['S/M', 'S/M'], ['LUXURY', 'EB-003']], mueble: true },
    sillaf: { den: 'SILLA FIJA DE METAL', cat: '56221108', mm: [['S/M', 'S/M']], mueble: true },
    escr:   { den: 'ESCRITORIO DE MADERA', cat: '56221902', mm: [['S/M', 'S/M']], mueble: true, dim: ['1.20X0.60X0.75', '1.40X0.70X0.75'] },
    arch:   { den: 'ARCHIVADOR DE METAL', cat: '56221910', mm: [['S/M', 'S/M']], mueble: true, dim: ['0.50X0.60X1.30', '0.45X0.55X1.30'] },
    estante:{ den: 'ESTANTE DE MELAMINA', cat: '56221915', mm: [['S/M', 'S/M']], mueble: true, dim: ['0.80X0.35X1.80', '0.60X0.30X1.20'] },
    ext:    { den: 'EXTINTOR', cat: '46181501', mm: [['S/M', 'PQS 6KG']], mueble: true },
    aire:   { den: 'EQUIPO DE AIRE ACONDICIONADO DE PRECISION', cat: '40101701', mm: [['TRANE', 'S/M'], ['LG', 'S/M']], mueble: true },
    bio:    { den: 'RELOJ BIOMETRICO CONTROL DE ASISTENCIA', cat: '74084516', mm: [['ZKTECO', 'S/M']] },
    proy:   { den: 'PROYECTOR MULTIMEDIA', cat: '74085102', mm: [['EPSON', 'X41+'], ['BENQ', 'MS550']] },
    lap:    { den: 'COMPUTADORA PERSONAL PORTATIL - LAPTOP', cat: '74089538', mm: [['HP', '240 G8'], ['LENOVO', 'IdeaPad 3']] },
    tel:    { den: 'TELEFONO FIJO', cat: '74087103', mm: [['PANASONIC', 'KX-TS500']] },
  };

  const AMBIENTES = [
    { id: 'A01', nombre: 'UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', unidad: 'UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', local: 'PALACIO MUNICIPAL', piso: 'PISO 03', responsable: 'Responsable TI (demo)', cargo: 'JEFE DE LA UNIDAD DE TECNOLOGÍA DE LA INFORMACIÓN', comp: { cpu: 6, mon: 6, imp: 3, mfp: 2, estab: 5, sw: 3, router: 2, tecl: 5, silla: 4, escr: 3, estante: 2, aire: 1, lap: 1 } },
    { id: 'A02', nombre: 'SECRETARÍA GENERAL', unidad: 'SECRETARÍA GENERAL', local: 'PALACIO MUNICIPAL', piso: 'PISO 02', responsable: 'Responsable Secretaría (demo)', cargo: 'SECRETARIO(A) GENERAL', comp: { cpu: 3, mon: 3, imp: 2, mfp: 1, estab: 3, tecl: 3, silla: 4, sillaf: 3, escr: 3, arch: 3, tel: 2 } },
    { id: 'A03', nombre: 'GERENCIA MUNICIPAL', unidad: 'GERENCIA MUNICIPAL', local: 'PALACIO MUNICIPAL', piso: 'PISO 02', responsable: 'Responsable Gerencia (demo)', cargo: 'GERENTE MUNICIPAL', comp: { cpu: 2, mon: 2, lap: 1, imp: 1, estab: 2, silla: 3, sillaf: 2, escr: 2, arch: 2, proy: 1, tel: 1 } },
    { id: 'A04', nombre: 'LOGÍSTICA Y ABASTECIMIENTO', unidad: 'SUB GERENCIA DE LOGÍSTICA', local: 'PALACIO MUNICIPAL', piso: 'PISO 01', responsable: 'Responsable Logística (demo)', cargo: 'JEFE DE LOGÍSTICA', comp: { cpu: 4, mon: 4, imp: 2, lsr: 1, estab: 4, tecl: 4, silla: 5, escr: 4, arch: 4, estante: 2 } },
    { id: 'A05', nombre: 'TESORERÍA', unidad: 'SUB GERENCIA DE TESORERÍA', local: 'PALACIO MUNICIPAL', piso: 'PISO 01', responsable: 'Responsable Tesorería (demo)', cargo: 'JEFE DE TESORERÍA', comp: { cpu: 3, mon: 3, lsr: 2, estab: 3, tecl: 3, silla: 4, escr: 3, arch: 2, ext: 1 } },
    { id: 'A06', nombre: 'RENTAS Y ADMINISTRACIÓN TRIBUTARIA', unidad: 'SUB GERENCIA DE RENTAS', local: 'PALACIO MUNICIPAL', piso: 'PISO 01', responsable: 'Responsable Rentas (demo)', cargo: 'JEFE DE RENTAS', comp: { cpu: 5, mon: 5, imp: 2, mfp: 1, estab: 4, tecl: 5, silla: 6, sillaf: 4, escr: 5, arch: 3, bio: 1 } },
    { id: 'A07', nombre: 'REGISTRO CIVIL', unidad: 'REGISTRO DE ESTADO CIVIL', local: 'PALACIO MUNICIPAL', piso: 'PISO 01', responsable: 'Responsable RENIEC (demo)', cargo: 'REGISTRADOR CIVIL', comp: { cpu: 2, mon: 2, imp: 1, lsr: 1, estab: 2, tecl: 2, silla: 3, escr: 2, arch: 3, ext: 1 } },
    { id: 'A08', nombre: 'ALMACÉN CENTRAL', unidad: 'ALMACÉN CENTRAL', local: 'LOCAL ANEXO', piso: 'PISO 01', responsable: 'Responsable Almacén (demo)', cargo: 'ALMACENERO', comp: { cpu: 2, mon: 2, imp: 4, lsr: 2, estab: 2, silla: 3, sillaf: 3, escr: 1, estante: 4, ext: 1 } },
    { id: 'A09', nombre: 'OBRAS Y DESARROLLO URBANO', unidad: 'GERENCIA DE DESARROLLO URBANO', local: 'PALACIO MUNICIPAL', piso: 'PISO 02', responsable: 'Responsable Obras (demo)', cargo: 'GERENTE DE DESARROLLO URBANO', comp: { cpu: 4, mon: 4, lap: 2, imp: 1, mfp: 1, estab: 4, tecl: 4, silla: 5, escr: 4, arch: 3, estante: 2, proy: 1 } },
  ];

  const AÑOS_ETIQUETA = [2016, 2018, 2019, 2021, 2022, 2023, 2024, 2025];
  const TIPO_ETIQUETA = {
    2016: 'Blanca “Inventario 2016”', 2018: 'Blanca “Inventario 31.12.2018”', 2019: 'Blanca “2019”',
    2021: 'Blanca “Inv. física 31.12.2021”', 2022: 'Blanca “INV-2022”', 2023: 'Blanca “Inventario 2023”',
    2024: 'Azul “INV AL 31 DIC 2024”', 2025: 'Azul “Inventario 2025”',
  };

  function generate({ conAvance = false, entidad } = {}) {
    const r = rng(20251231);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const wpick = (pairs) => { let x = r() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) { if ((x -= w) <= 0) return v; } return pairs[0][0]; };

    // Pool de códigos cortos únicos por año de etiqueta
    const pools = {};
    AÑOS_ETIQUETA.forEach((y) => {
      const arr = Array.from({ length: 1500 }, (_, i) => i + 1);
      for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
      pools[y] = arr;
    });
    const nextShort = (y) => pools[y].pop();
    const corr = {};
    Object.keys(CAT).forEach((k) => { corr[k] = 20 + Math.floor(r() * 300); });

    const ambientes = AMBIENTES.map(({ comp, ...a }) => a);
    const bienes = [];
    let seq = 1;

    for (const amb of AMBIENTES) {
      for (const [key, n] of Object.entries(amb.comp)) {
        const t = CAT[key];
        for (let i = 0; i < n; i++) {
          const [marca, modelo] = pick(t.mm);
          const anioAdq = wpick([[2012, 1], [2014, 2], [2016, 3], [2018, 3], [2019, 3], [2021, 3], [2022, 3], [2023, 2], [2024, 2]]);
          const sinCodigo = r() < 0.24;
          let codPat = '';
          if (!sinCodigo) { corr[key] += 1 + Math.floor(r() * 3); codPat = t.cat + pad(corr[key], 4); }
          const rs = r();
          let serie = 'S/S', observacion = '';
          if (!t.mueble && rs < 0.62) serie = Array.from({ length: 10 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789'[Math.floor(r() * 34)]).join('');
          else if (!t.mueble && rs < 0.78) observacion = 'SERIE INACCESIBLE';
          const estado = wpick([['N', 6], ['B', 52], ['R', 26], ['M', 8], ['X', 5], ['Y', 3]]);
          const situacion = (estado === 'M' || estado === 'X' || estado === 'Y') && r() < 0.7 ? 'D' : (r() < 0.04 ? 'D' : 'U');

          const etiquetas = [];
          for (const y of AÑOS_ETIQUETA) {
            if (y < anioAdq) continue;
            if (!(y >= 2024 ? r() < 0.96 : r() < 0.55)) continue;
            let codigo;
            if ((y === 2019 || y === 2021 || y === 2022) && codPat && r() < 0.7) codigo = codPat;
            else if (y === 2023) codigo = pad(nextShort(y), 6);
            else codigo = pad(nextShort(y), 4);
            etiquetas.push({ anio: y, codigo, tipo: TIPO_ETIQUETA[y] });
          }

          bienes.push({
            id: 'NI-' + pad(seq++, 6), codPat, denominacion: t.den, marca, modelo,
            color: t.mueble && key !== 'ext' ? pick(['NEGRO', 'MADERA', 'GRIS']) : (key === 'ext' ? 'ROJO' : 'NEGRO'),
            serie, dimensiones: t.dim ? pick(t.dim) : 'S/D', estado, situacion, observacion,
            ambienteId: amb.id, anioAdq, etiquetas, origen: 'inventario', baja: false,
            creado: new Date(2026, 1, 9).toISOString(), actualizado: new Date(2026, 1, 9).toISOString(),
          });
        }
      }
    }

    // Verificaciones de ejemplo (campaña 2026)
    const verifs = [];
    const campaniaId = '2026';
    if (conAvance) {
      const now = Date.now();
      for (const b of bienes) {
        const completo = b.ambienteId === 'A01' || b.ambienteId === 'A02';
        if (!completo && r() > 0.22) continue;
        const x = r();
        let resultado = 'encontrado', ambienteId = b.ambienteId, estado = b.estado, nota = '';
        if (x < 0.06) { resultado = 'no_encontrado'; nota = 'No se ubicó en el ambiente'; }
        else if (x < 0.12) { ambienteId = pick(AMBIENTES.filter((a) => a.id !== b.ambienteId)).id; nota = 'Se encuentra en otra oficina'; }
        else if (x < 0.20) { estado = { N: 'B', B: 'R', R: 'M', M: 'X', X: 'Y', Y: 'X' }[b.estado]; nota = 'Estado distinto al registrado'; }
        verifs.push({
          id: `${campaniaId}:${b.id}`, bienId: b.id, campania: campaniaId,
          fecha: new Date(now - r() * 4 * 86400000).toISOString(), verificador: 'Verificador demo',
          resultado, ambienteId: resultado === 'encontrado' ? ambienteId : '', ambienteEsperadoId: b.ambienteId,
          estado: resultado === 'encontrado' ? estado : '', estadoEsperado: b.estado,
          situacion: b.situacion, situacionEsperada: b.situacion, nota, foto: '',
          cambioUbic: resultado === 'encontrado' && ambienteId !== b.ambienteId,
          cambioEstado: resultado === 'encontrado' && estado !== b.estado, regularizado: false,
        });
      }
      // Sobrantes (hallados pero no están en el inventario)
      const sobrantes = [
        ['imp', 'A04', '0625'], ['mon', 'A06', '0701'], ['silla', 'A03', '0714'], ['cpu', 'A09', '0733'],
      ];
      sobrantes.forEach(([key, ambId, cod], i) => {
        const t = CAT[key]; const [marca, modelo] = pick(t.mm);
        const b = {
          id: 'NI-' + pad(seq++, 6), codPat: '', denominacion: t.den, marca, modelo, color: 'NEGRO', serie: 'S/S',
          dimensiones: 'S/D', estado: 'B', situacion: 'U', observacion: 'Hallado durante la verificación', ambienteId: ambId,
          anioAdq: '', etiquetas: [{ anio: 2022, codigo: cod, tipo: 'SOBRANTE INV-2022' }], origen: 'sobrante', baja: false,
          creado: new Date().toISOString(), actualizado: new Date().toISOString(),
        };
        bienes.push(b);
        verifs.push({
          id: `${campaniaId}:${b.id}`, bienId: b.id, campania: campaniaId, fecha: new Date(now - (i + 1) * 3600000 * 5).toISOString(),
          verificador: 'Verificador demo', resultado: 'encontrado', ambienteId: ambId, ambienteEsperadoId: ambId,
          estado: 'B', estadoEsperado: 'B', situacion: 'U', situacionEsperada: 'U', nota: 'Sin registro en inventario 2025', foto: '',
          cambioUbic: false, cambioEstado: false, regularizado: false,
        });
      });
    }

    return {
      ambientes, bienes, verifs,
      config: {
        entidad: entidad || 'MUNICIPALIDAD DISTRITAL DE NUEVO IMPERIAL',
        verificador: 'Verificador demo',
        campania: { id: campaniaId, nombre: 'Verificación 2026' },
        anioBase: 2025, demo: true,
      },
    };
  }

  return { generate, TIPOS: Object.values(CAT).map((c) => c.den) };
})();
