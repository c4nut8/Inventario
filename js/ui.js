/* Interfaz: panel, verificación en campo (escaneo), bienes, reportes y datos. */
(() => {
  const S = Inv.state;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ambNombre = (id) => (Inv.idx.amb.get(id) || {}).nombre || '—';
  const fmtFecha = (iso) => { try { return new Date(iso).toLocaleString('es-PE', { dateStyle: 'short', timeStyle: 'short' }); } catch (e) { return iso || ''; } };

  const ICONS = {
    panel: '<path d="M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 3v6h8V3z"/>',
    verificar: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 12h10"/>',
    bienes: '<path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8"/>',
    reportes: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 13h8M8 17h8"/>',
    datos: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2M7 8v8M11 8v8M15 8v8M18 8v8"/>',
  };
  const icon = (n, size = 22) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

  const ui = { ambiente: '', filtro: 'pend', q: '', bq: '', bAmb: '', bTipo: '', repFiltro: 'todos', repAmb: '', etqAmb: '', etqSolo: false };

  /* ---------- utilidades ---------- */
  let toastTimer;
  function toast(msg, kind = '') {
    const t = $('#toast');
    t.textContent = msg; t.className = 'toast show ' + kind;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = 'toast'; }, 2600);
  }
  const beep = () => { try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { /* noop */ } };

  function fileToDataUrl(file, max = 800, q = 0.6) {
    return new Promise((res, rej) => {
      const img = new Image(); const url = URL.createObjectURL(file);
      img.onload = () => {
        const sc = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q));
      };
      img.onerror = rej; img.src = url;
    });
  }

  function qrSvg(text) {
    const q = qrcode(0, 'M'); q.addData(String(text)); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }

  /* ---------- modal ---------- */
  let scanner = null;
  async function stopScanner() {
    if (!scanner) return;
    const s = scanner; scanner = null;
    try { if (s.isScanning) await s.stop(); s.clear(); } catch (e) { /* noop */ }
  }
  function closeModal() {
    stopScanner();
    $('#modal').innerHTML = ''; document.body.classList.remove('noscroll');
  }
  function openModal(html, onMount) {
    $('#modal').innerHTML = `<div class="backdrop" data-close><div class="sheet" role="dialog" aria-modal="true">${html}</div></div>`;
    document.body.classList.add('noscroll');
    const sheet = $('#modal .sheet');
    $('#modal .backdrop').addEventListener('mousedown', (e) => { if (e.target.classList.contains('backdrop')) closeModal(); });
    $$('[data-close]', sheet).forEach((b) => b.addEventListener('click', closeModal));
    if (onMount) onMount(sheet);
    return sheet;
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#modal .sheet')) closeModal(); });

  const optAmb = (sel, todos) => (todos ? `<option value="">${esc(todos)}</option>` : '') + S.ambientes.map((a) => `<option value="${a.id}" ${a.id === sel ? 'selected' : ''}>${esc(a.nombre)}</option>`).join('');
  const optEst = (sel) => Object.entries(Inv.ESTADOS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${k} · ${v}</option>`).join('');
  const optSit = (sel) => Object.entries(Inv.SITUACIONES).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${k} · ${v}</option>`).join('');
  const badge = (key) => `<span class="badge ${Inv.STATUS[key].cls}">${Inv.STATUS[key].label}</span>`;
  const etiquetaChips = (b) => [b.codPat ? `<span class="chip chip-pat" title="Código patrimonial">${esc(b.codPat)}</span>` : '<span class="chip chip-sc">S/C</span>']
    .concat((b.etiquetas || []).map((e) => `<span class="chip" title="${esc(e.tipo)}"><i>${e.anio}</i> ${esc(e.codigo)}</span>`)).join('');

  /* ---------- escaneo ---------- */
  function openScanner() {
    openModal(`
      <div class="sheet-head"><h3>Escanear etiqueta</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
      <p class="muted small">Apunta a cualquier etiqueta del bien (código de barras o QR, de cualquier año). Si es un código de barras, acércalo hasta que ocupe el recuadro.</p>
      <div id="reader" class="reader"></div>
      <p id="scan-msg" class="muted small center"></p>
      <div class="row gap">
        <label class="btn btn-ghost grow">Leer desde foto<input type="file" accept="image/*" hidden id="scan-file"></label>
        <button class="btn btn-ghost grow" id="scan-manual">Escribir código</button>
      </div>`, async (sheet) => {
      $('#scan-manual', sheet).onclick = () => { closeModal(); openManual(); };
      $('#scan-file', sheet).onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try {
          await stopScanner();
          const tmp = new Html5Qrcode('reader', { verbose: false });
          const r = await tmp.scanFile(f, false); try { tmp.clear(); } catch (x) { /* noop */ }
          closeModal(); handleCode(r, true);
        } catch (err) { $('#scan-msg').textContent = 'No se pudo leer ningún código en la foto.'; }
      };
      if (typeof Html5Qrcode === 'undefined') { $('#scan-msg').textContent = 'El lector no se cargó. Usa “Escribir código”.'; return; }
      try {
        const F = Html5QrcodeSupportedFormats;
        scanner = new Html5Qrcode('reader', { formatsToSupport: [F.QR_CODE, F.CODE_128, F.CODE_39, F.CODE_93, F.EAN_13, F.EAN_8, F.UPC_A, F.ITF, F.CODABAR], useBarCodeDetectorIfSupported: true, verbose: false });
        await scanner.start({ facingMode: 'environment' },
          { fps: 10, qrbox: (w, h) => ({ width: Math.floor(Math.min(w * 0.92, 420)), height: Math.floor(Math.min(h * 0.55, 220)) }) },
          (text) => { beep(); closeModal(); handleCode(text, true); }, () => {});
      } catch (err) {
        $('#scan-msg').textContent = 'No se pudo abrir la cámara (' + (err && err.message ? err.message : err) + '). Revisa el permiso de cámara o usa “Leer desde foto” / “Escribir código”.';
      }
    });
  }

  function openManual() {
    openModal(`
      <div class="sheet-head"><h3>Escribir código</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
      <p class="muted small">Código patrimonial, código de cualquier etiqueta, ID interno o serie.</p>
      <input id="manual-code" class="input" placeholder="Ej. 1232 o 740899500067" autocomplete="off" inputmode="text">
      <div class="row gap mt"><button class="btn btn-primary grow" id="manual-ok">Buscar</button></div>`, (sheet) => {
      const input = $('#manual-code', sheet); input.focus();
      const go = () => { const v = input.value.trim(); if (v) { closeModal(); handleCode(v, false); } };
      $('#manual-ok', sheet).onclick = go; input.onkeydown = (e) => { if (e.key === 'Enter') go(); };
    });
  }

  function handleCode(code, fromScan) {
    const m = Inv.findByCode(code);
    if (m.length === 1) return openVerify(m[0], { fromScan });
    if (m.length > 1) return openChooser(m, code, fromScan);
    openModal(`
      <div class="sheet-head"><h3>Código no registrado</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
      <p>El código <b class="mono">${esc(code)}</b> no está en el inventario.</p>
      <p class="muted small">Puede ser un bien <b>sobrante</b> (existe físicamente pero no figura en el inventario) o una etiqueta mal leída.</p>
      <div class="col gap mt">
        <button class="btn btn-primary" id="unk-sob">Registrar como sobrante</button>
        ${fromScan ? '<button class="btn btn-ghost" id="unk-again">Escanear otro</button>' : ''}
        <button class="btn btn-ghost" data-close>Cerrar</button>
      </div>`, (sheet) => {
      $('#unk-sob', sheet).onclick = () => openSobrante({ codigoVisible: code });
      const again = $('#unk-again', sheet); if (again) again.onclick = () => { closeModal(); openScanner(); };
    });
  }

  function openChooser(list, code, fromScan) {
    openModal(`
      <div class="sheet-head"><h3>Varios bienes con ese código</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
      <p class="muted small">El código <b class="mono">${esc(code)}</b> aparece en ${list.length} bienes (los códigos cortos se repiten entre años). Elige el correcto:</p>
      <div class="list">${list.map((b) => `<button class="item" data-id="${b.id}"><div class="item-main"><b>${esc(b.denominacion)}</b><span class="muted small">${esc(b.marca)} ${esc(b.modelo)} · ${esc(ambNombre(b.ambienteId))}</span></div>${badge(Inv.statusOf(b))}</button>`).join('')}</div>`, (sheet) => {
      $$('.item', sheet).forEach((el) => { el.onclick = () => openVerify(Inv.idx.bien.get(el.dataset.id), { fromScan }); });
    });
  }

  /* ---------- verificar un bien ---------- */
  function openVerify(bien, { fromScan } = {}) {
    const v = Inv.verifOf(bien);
    const ambDefault = (v && v.ambienteId) || ui.ambiente || bien.ambienteId;
    const enc = !v || v.resultado === 'encontrado';
    let foto = (v && v.foto) || '';
    openModal(`
      <div class="sheet-head"><div><h3>${esc(bien.denominacion)}</h3><div class="muted small">${esc(bien.marca)} · ${esc(bien.modelo)} · serie ${esc(bien.serie)}</div></div><button class="x" data-close aria-label="Cerrar">×</button></div>
      <div class="chips">${etiquetaChips(bien)}</div>
      <div class="expected">Según inventario: <b>${esc(ambNombre(bien.ambienteId))}</b> · estado <b>${bien.estado}</b> · <b>${Inv.SITUACIONES[bien.situacion]}</b>${bien.origen === 'sobrante' ? ' · <span class="badge st-extra">Sobrante</span>' : ''}</div>
      ${v ? `<div class="notice">Ya verificado el ${fmtFecha(v.fecha)}${v.verificador ? ' por ' + esc(v.verificador) : ''}. Puedes corregirlo.</div>` : ''}
      <form id="vf" class="form" autocomplete="off">
        <div class="seg">
          <label><input type="radio" name="res" value="encontrado" ${enc ? 'checked' : ''}><span>✔ Encontrado</span></label>
          <label><input type="radio" name="res" value="no_encontrado" ${!enc ? 'checked' : ''}><span class="bad">✖ No encontrado</span></label>
        </div>
        <div id="found-fields" ${!enc ? 'hidden' : ''}>
          <label>Ambiente donde está<select name="amb" class="input">${optAmb(ambDefault)}</select></label>
          <div class="grid2">
            <label>Estado<select name="est" class="input">${optEst((v && v.estado) || bien.estado)}</select></label>
            <label>Situación<select name="sit" class="input">${optSit((v && v.situacion) || bien.situacion)}</select></label>
          </div>
          <div class="grid2">
            <label>Serie (si es visible)<input name="serie" class="input" value="${esc(bien.serie === 'S/S' ? '' : bien.serie)}" placeholder="S/S"></label>
            <label>Cód. patrimonial<input name="codpat" class="input" value="${esc(bien.codPat)}" placeholder="S/C"></label>
          </div>
        </div>
        <label>Nota<textarea name="nota" class="input" rows="2" placeholder="Opcional: observación del verificador">${esc((v && v.nota) || '')}</textarea></label>
        <div class="photo-row">
          <label class="btn btn-ghost">📷 Foto<input type="file" accept="image/*" capture="environment" hidden id="vf-foto"></label>
          <img id="vf-prev" class="thumb" alt="" ${foto ? `src="${foto}"` : 'hidden'}>
          <span class="muted small">No fotografíes etiquetas con contraseñas (p. ej. el Wi‑Fi de un router).</span>
        </div>
        <div class="col gap mt">
          <button type="submit" class="btn btn-primary" id="vf-save">Guardar</button>
          ${fromScan ? '<button type="button" class="btn btn-ghost" id="vf-next">Guardar y escanear siguiente</button>' : ''}
          ${v ? '<button type="button" class="btn btn-danger-ghost" id="vf-clear">Quitar verificación</button>' : ''}
        </div>
      </form>`, (sheet) => {
      const form = $('#vf', sheet);
      $$('input[name=res]', form).forEach((r) => r.onchange = () => { $('#found-fields', sheet).hidden = form.res.value !== 'encontrado'; });
      $('#vf-foto', sheet).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; foto = await fileToDataUrl(f); const p = $('#vf-prev', sheet); p.src = foto; p.hidden = false; };
      const save = async (next) => {
        const resultado = form.res.value;
        const patch = {};
        if (resultado === 'encontrado') {
          const serie = form.serie.value.trim() || 'S/S'; if (serie !== bien.serie) patch.serie = serie;
          const cp = form.codpat.value.trim(); if (cp !== bien.codPat) patch.codPat = cp;
        }
        await Inv.saveVerif({ bien, resultado, ambienteId: form.amb.value, estado: form.est.value, situacion: form.sit.value, nota: form.nota.value.trim(), foto, patch });
        closeModal(); toast(resultado === 'encontrado' ? 'Verificado ✔' : 'Marcado como no encontrado', resultado === 'encontrado' ? 'ok' : 'bad'); refresh();
        if (next) openScanner();
      };
      form.onsubmit = (e) => { e.preventDefault(); save(false); };
      const nx = $('#vf-next', sheet); if (nx) nx.onclick = () => save(true);
      const cl = $('#vf-clear', sheet); if (cl) cl.onclick = async () => { await Inv.clearVerif(bien); closeModal(); toast('Verificación quitada'); refresh(); };
    });
  }

  /* ---------- sobrante / nuevo bien hallado ---------- */
  function openSobrante(pre = {}) {
    let foto = '';
    const dens = [...new Set([...Demo.TIPOS, ...S.bienes.map((b) => b.denominacion)])].sort();
    openModal(`
      <div class="sheet-head"><h3>Registrar bien sobrante</h3><button class="x" data-close aria-label="Cerrar">×</button></div>
      <p class="muted small">Un bien que existe en la oficina pero no figura en el inventario.</p>
      <form id="sf" class="form" autocomplete="off">
        <label>Denominación *<input name="den" class="input" list="dl-den" required placeholder="Ej. MONITOR PLANO"><datalist id="dl-den">${dens.map((d) => `<option value="${esc(d)}">`).join('')}</datalist></label>
        <div class="grid2"><label>Marca<input name="marca" class="input"></label><label>Modelo<input name="modelo" class="input"></label></div>
        <div class="grid2"><label>Color<input name="color" class="input" value="NEGRO"></label><label>Serie<input name="serie" class="input" placeholder="S/S"></label></div>
        <div class="grid2"><label>Código en la etiqueta<input name="cod" class="input" value="${esc(pre.codigoVisible || '')}"></label><label>Cód. patrimonial<input name="codpat" class="input" placeholder="S/C"></label></div>
        <label>Ambiente donde está *<select name="amb" class="input" required>${optAmb(ui.ambiente || (S.ambientes[0] || {}).id)}</select></label>
        <div class="grid2"><label>Estado<select name="est" class="input">${optEst('B')}</select></label><label>Situación<select name="sit" class="input">${optSit('U')}</select></label></div>
        <label>Nota<textarea name="nota" class="input" rows="2"></textarea></label>
        <div class="photo-row"><label class="btn btn-ghost">📷 Foto<input type="file" accept="image/*" capture="environment" hidden id="sf-foto"></label><img id="sf-prev" class="thumb" alt="" hidden></div>
        <div class="col gap mt"><button class="btn btn-primary" type="submit">Guardar sobrante</button></div>
      </form>`, (sheet) => {
      $('#sf-foto', sheet).onchange = async (e) => { const f = e.target.files[0]; if (!f) return; foto = await fileToDataUrl(f); const p = $('#sf-prev', sheet); p.src = foto; p.hidden = false; };
      $('#sf', sheet).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        if (!S.ambientes.length) { toast('Primero carga ambientes (datos de demostración o Excel)', 'bad'); return; }
        await Inv.createSobrante({ denominacion: f.den.value.trim().toUpperCase(), marca: f.marca.value.trim(), modelo: f.modelo.value.trim(), color: f.color.value.trim(), serie: f.serie.value.trim(), codigoVisible: f.cod.value.trim(), codPat: f.codpat.value.trim(), ambienteId: f.amb.value, estado: f.est.value, situacion: f.sit.value, nota: f.nota.value.trim(), foto });
        closeModal(); toast('Sobrante registrado', 'ok'); refresh();
      };
    });
  }

  /* ---------- detalle / edición de un bien ---------- */
  function openBien(bien) {
    const v = Inv.verifOf(bien); const st = Inv.statusOf(bien);
    openModal(`
      <div class="sheet-head"><div><h3>${esc(bien.denominacion)}</h3><div class="muted small mono">${esc(bien.id)}${bien.origen === 'sobrante' ? ' · sobrante' : ''}${bien.baja ? ' · DE BAJA' : ''}</div></div><button class="x" data-close aria-label="Cerrar">×</button></div>
      <div class="row between center-v"><div>${badge(st)}</div><div class="qr-mini">${qrSvg(bien.id)}</div></div>
      ${v ? `<div class="notice">${v.resultado === 'encontrado' ? 'Hallado en <b>' + esc(ambNombre(v.ambienteId)) + '</b> (estado ' + esc(v.estado) + ')' : 'No fue encontrado'} · ${fmtFecha(v.fecha)}${v.nota ? '<br>' + esc(v.nota) : ''}${v.foto ? `<br><img class="thumb big" src="${v.foto}" alt="foto de la verificación">` : ''}</div>` : ''}
      <h4>Etiquetas históricas</h4>
      <p class="muted small">Cualquiera de estos códigos encuentra este bien al escanear.</p>
      <div id="etq-list" class="etq-list"></div>
      <form id="etq-add" class="row gap mt"><input class="input" name="anio" type="number" min="1990" max="2100" placeholder="Año" style="max-width:90px" required><input class="input grow" name="cod" placeholder="Código de la etiqueta" required><button class="btn btn-ghost" type="submit">Añadir</button></form>
      <h4>Datos del bien</h4>
      <form id="bf" class="form" autocomplete="off">
        <label>Denominación<input name="den" class="input" value="${esc(bien.denominacion)}"></label>
        <div class="grid2"><label>Marca<input name="marca" class="input" value="${esc(bien.marca)}"></label><label>Modelo<input name="modelo" class="input" value="${esc(bien.modelo)}"></label></div>
        <div class="grid2"><label>Serie<input name="serie" class="input" value="${esc(bien.serie)}"></label><label>Cód. patrimonial<input name="codpat" class="input" value="${esc(bien.codPat)}" placeholder="S/C"></label></div>
        <div class="grid2"><label>Color<input name="color" class="input" value="${esc(bien.color)}"></label><label>Dimensiones<input name="dim" class="input" value="${esc(bien.dimensiones)}"></label></div>
        <label>Ambiente<select name="amb" class="input">${optAmb(bien.ambienteId)}</select></label>
        <div class="grid2"><label>Estado<select name="est" class="input">${optEst(bien.estado)}</select></label><label>Situación<select name="sit" class="input">${optSit(bien.situacion)}</select></label></div>
        <label>Observación<input name="obs" class="input" value="${esc(bien.observacion)}"></label>
        <div class="col gap mt">
          <button class="btn btn-primary" type="submit">Guardar cambios</button>
          <button class="btn btn-ghost" type="button" id="bf-qr">Imprimir etiqueta QR</button>
          <button class="btn btn-danger-ghost" type="button" id="bf-baja">${bien.baja ? 'Reactivar bien' : 'Marcar para baja'}</button>
        </div>
      </form>`, (sheet) => {
      const drawEtq = () => {
        $('#etq-list', sheet).innerHTML = (bien.etiquetas || []).length ? bien.etiquetas.map((e, i) => `<div class="etq"><span class="chip"><i>${e.anio}</i> ${esc(e.codigo)}</span><span class="muted small">${esc(e.tipo)}</span><button class="x sm" data-del="${i}" title="Quitar">×</button></div>`).join('') : '<p class="muted small">Sin etiquetas registradas.</p>';
        $$('[data-del]', sheet).forEach((b) => b.onclick = async () => { bien.etiquetas.splice(Number(b.dataset.del), 1); await Inv.saveBien(bien); drawEtq(); });
      };
      drawEtq();
      $('#etq-add', sheet).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        bien.etiquetas = (bien.etiquetas || []).concat([{ anio: Number(f.anio.value), codigo: f.cod.value.trim(), tipo: 'Agregada manualmente' }]).sort((a, b) => a.anio - b.anio);
        await Inv.saveBien(bien); f.reset(); drawEtq(); toast('Etiqueta añadida', 'ok');
      };
      $('#bf', sheet).onsubmit = async (e) => {
        e.preventDefault(); const f = e.target;
        Object.assign(bien, { denominacion: f.den.value.trim().toUpperCase(), marca: f.marca.value.trim(), modelo: f.modelo.value.trim(), serie: f.serie.value.trim() || 'S/S', codPat: f.codpat.value.trim(), color: f.color.value.trim(), dimensiones: f.dim.value.trim(), ambienteId: f.amb.value, estado: f.est.value, situacion: f.sit.value, observacion: f.obs.value.trim() });
        await Inv.saveBien(bien); closeModal(); toast('Cambios guardados', 'ok'); refresh();
      };
      $('#bf-qr', sheet).onclick = () => { closeModal(); printLabels([bien]); };
      $('#bf-baja', sheet).onclick = async () => { bien.baja = !bien.baja; await Inv.saveBien(bien); closeModal(); toast(bien.baja ? 'Marcado para baja' : 'Bien reactivado'); refresh(); };
    });
  }

  /* ---------- impresión ---------- */
  function printArea(html, orient) {
    let st = $('#page-style'); if (!st) { st = document.createElement('style'); st.id = 'page-style'; document.head.appendChild(st); }
    st.textContent = `@page { size: A4 ${orient}; margin: 10mm; }`;
    const area = $('#print-area'); area.innerHTML = html; document.body.classList.add('printing');
    const done = () => { document.body.classList.remove('printing'); area.innerHTML = ''; window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    setTimeout(() => window.print(), 150);
  }

  function printFicha(ambId) {
    const amb = Inv.idx.amb.get(ambId); if (!amb) return toast('Elige un ambiente', 'bad');
    const base = Number(S.config.anioBase) || 2025;
    const lista = Inv.activos().filter((b) => b.ambienteId === ambId);
    if (!lista.length) return toast('Ese ambiente no tiene bienes', 'bad');
    const rows = lista.map((b, i) => {
      const v = Inv.verifOf(b); const obs = [];
      if (b.origen === 'sobrante') obs.push('SOBRANTE');
      if (b.observacion && b.origen !== 'sobrante') obs.push(b.observacion);
      if (v && v.resultado === 'no_encontrado') obs.push('NO ENCONTRADO');
      if (v && v.cambioUbic) obs.push('UBICACIÓN: ' + ambNombre(v.ambienteId));
      const est = v && v.resultado === 'encontrado' ? v.estado : b.estado; const sit = v && v.resultado === 'encontrado' ? v.situacion : b.situacion;
      const mark = !v ? '' : v.resultado === 'encontrado' ? '✓' : '✗';
      return `<tr><td>${i + 1}</td><td>${esc(b.codPat || 'S/C')}</td><td>${esc(Inv.etiquetaAnio(b, base))}</td><td>${esc(Inv.etiquetaAnio(b, base - 1))}</td><td class="l">${esc(b.denominacion)}</td><td>${esc(b.marca)}</td><td>${esc(b.modelo)}</td><td>${esc(b.color)}</td><td>${esc(b.serie)}</td><td>${esc(b.dimensiones)}</td><td>${esc(est)}</td><td>${esc(sit)}</td><td class="l">${esc(obs.join(' · '))}</td><td>${mark}</td></tr>`;
    }).join('');
    printArea(`
      <div class="ficha">
        <h1>FORMATO DE FICHA DE LEVANTAMIENTO DE INFORMACIÓN</h1>
        <h2>INVENTARIO DE BIENES MUEBLES AL 31 DE DICIEMBRE DE ${base}</h2>
        <table class="meta"><tr><td>ENTIDAD</td><td>: ${esc(S.config.entidad)}</td><td>CARGO</td><td>: ${esc(amb.cargo || '')}</td></tr>
        <tr><td>USUARIO</td><td>: ${esc(amb.responsable || '')}</td><td>FECHA</td><td>: ${new Date().toLocaleDateString('es-PE', { dateStyle: 'full' })}</td></tr>
        <tr><td>UNIDAD ORGÁNICA</td><td>: ${esc(amb.unidad || amb.nombre)}</td><td>CAMPAÑA</td><td>: ${esc(S.config.campania.nombre)}</td></tr>
        <tr><td>LOCAL</td><td>: ${esc(amb.local || '')}</td><td>INVENTARIADOR</td><td>: ${esc(S.config.verificador || '')}</td></tr>
        <tr><td>AMBIENTE</td><td>: ${esc(amb.piso ? amb.piso + ', ' : '')}${esc(amb.nombre)}</td><td>MODALIDAD</td><td>: FUNCIONARIO</td></tr></table>
        <table class="grid"><thead><tr><th>N°</th><th>COD. PATRIMONIAL</th><th>COD ${base}</th><th>COD ${base - 1}</th><th>DENOMINACIÓN DEL BIEN</th><th>MARCA</th><th>MODELO</th><th>COLOR</th><th>SERIE</th><th>DIMENSIONES</th><th>EST.</th><th>SIT.</th><th>OBSERVACIÓN</th><th>VERIF.</th></tr></thead><tbody>${rows}</tbody></table>
        <p class="leg"><b>LEYENDA:</b> (1) SITUACIÓN: USO(U), DESUSO(D). (2) ESTADO: (N) NUEVO, (B) BUENO, (R) REGULAR, (M) MALO, (X) RAEE, (Y) CHATARRA.</p>
        <p class="leg"><b>CONSIDERACIONES:</b> El usuario declara haber mostrado todos los bienes muebles que se encuentran bajo su responsabilidad. El usuario es responsable de la permanencia y conservación de cada uno de los bienes descritos; cualquier necesidad de traslado debe comunicarse previamente al encargado de la OCP.</p>
        <div class="firmas"><div>USUARIO RESPONSABLE<br><small>${esc(amb.responsable || '')}</small></div><div>SUPERVISOR DE INVENTARIO</div><div>INVENTARIADOR<br><small>${esc(S.config.verificador || '')}</small></div></div>
        <p class="pie">Generado el ${fmtFecha(new Date().toISOString())} desde el Sistema de Inventario Patrimonial${S.config.demo ? ' — DATOS DE DEMOSTRACIÓN' : ''}</p>
      </div>`, 'landscape');
  }

  function printLabels(lista) {
    if (!lista.length) return toast('No hay bienes para etiquetar', 'bad');
    printArea(`<div class="labels">${lista.map((b) => `
      <div class="label"><div class="lq">${qrSvg(b.id)}</div><div class="lt"><small>${esc(S.config.entidad)}</small><b class="mono">${esc(b.id)}</b><span>${esc(b.codPat || 'S/C')}</span><em>${esc(b.denominacion)}</em><small>${esc(ambNombre(b.ambienteId))}</small></div></div>`).join('')}</div>`, 'portrait');
  }

  /* ---------- vistas ---------- */
  const views = {
    panel() {
      const el = $('#view');
      if (!S.bienes.length) {
        el.innerHTML = `<section class="card empty"><h2>Bienvenido 👋</h2><p>Todavía no hay inventario cargado. Para ver cómo funciona el sistema puedes cargar un inventario de demostración (datos ficticios) o importar tu Excel.</p>
          <div class="col gap"><button class="btn btn-primary" data-demo="avance">Cargar demo con avance de verificación</button><button class="btn btn-ghost" data-demo="limpio">Cargar demo desde cero (todo pendiente)</button><a class="btn btn-ghost" href="#datos">Importar mi Excel</a></div></section>`;
        $$('[data-demo]', el).forEach((b) => b.onclick = () => cargarDemo(b.dataset.demo === 'avance'));
        return;
      }
      const s = Inv.stats();
      const kp = [
        ['pendiente', 'Pendientes', s.pendiente, 'gray'], ['coincide', 'Coinciden', s.coincide + s.regularizado, 'green'], ['faltante', 'Faltantes', s.faltante, 'red'],
        ['sobrante', 'Sobrantes', s.sobrante, 'purple'], ['cambio_ubicacion', 'Cambiaron de lugar', s.cambio_ubicacion, 'amber'], ['cambio_estado', 'Cambiaron de estado', s.cambio_estado, 'amber'],
        ['sincodigo', 'Sin cód. patrimonial', s.sinCodigo, 'blue'], ['parabaja', 'RAEE / chatarra', s.paraBaja, 'blue'],
      ];
      el.innerHTML = `
        <section class="card hero"><div class="ring" style="--p:${s.avance}"><b>${s.avance}%</b><span>verificado</span></div>
          <div class="hero-t"><h2>${esc(S.config.campania.nombre)}</h2><p class="muted">${s.verificadosEsperados} de ${s.total} bienes del inventario verificados</p>
          <div class="row gap wrap"><a class="btn btn-primary" href="#verificar">${icon('scan', 18)} Continuar verificando</a><a class="btn btn-ghost" href="#reportes">Ver conciliación</a></div></div></section>
        <section class="kpis">${kp.map(([k, l, n, c]) => `<button class="kpi k-${c}" data-k="${k}"><b>${n}</b><span>${l}</span></button>`).join('')}</section>
        <section class="card"><h3>Avance por ambiente</h3>
          ${S.ambientes.map((a) => {
            const p = s.porAmbiente[a.id] || { esperados: 0, pendiente: 0, coincide: 0, faltante: 0, cambios: 0, sobrante: 0 }; const t = Math.max(p.esperados, 1);
            const w = (n) => (n / t * 100).toFixed(1);
            return `<button class="amb-row" data-amb="${a.id}"><div class="row between"><span class="amb-n">${esc(a.nombre)}</span><span class="muted small">${p.esperados - p.pendiente}/${p.esperados}${p.sobrante ? ' · +' + p.sobrante + ' sobr.' : ''}</span></div>
            <div class="bar"><i class="g" style="width:${w(p.coincide)}%"></i><i class="a" style="width:${w(p.cambios)}%"></i><i class="r" style="width:${w(p.faltante)}%"></i></div></button>`;
          }).join('')}
          <div class="legend"><span><i class="g"></i>Coincide</span><span><i class="a"></i>Con cambios</span><span><i class="r"></i>Faltante</span><span><i class="p"></i>Pendiente</span></div>
        </section>`;
      $$('.kpi', el).forEach((b) => b.onclick = () => { ui.repFiltro = b.dataset.k; location.hash = '#reportes'; });
      $$('.amb-row', el).forEach((b) => b.onclick = () => { ui.ambiente = b.dataset.amb; ui.filtro = 'pend'; location.hash = '#verificar'; });
    },

    verificar() {
      const el = $('#view');
      if (!S.bienes.length) { el.innerHTML = '<section class="card empty"><p>Primero carga un inventario.</p><a class="btn btn-primary" href="#panel">Ir al panel</a></section>'; return; }
      const stats = Inv.stats();
      let list = Inv.activos().filter((b) => !ui.ambiente || b.ambienteId === ui.ambiente);
      const cuentaP = list.filter((b) => Inv.statusOf(b) === 'pendiente').length;
      const cuentaV = list.length - cuentaP;
      if (ui.q) { const ids = new Set(Inv.search(ui.q).map((b) => b.id)); list = list.filter((b) => ids.has(b.id)); }
      if (ui.filtro === 'pend') list = list.filter((b) => Inv.statusOf(b) === 'pendiente');
      else if (ui.filtro === 'ver') list = list.filter((b) => Inv.statusOf(b) !== 'pendiente');
      el.innerHTML = `
        <section class="stick">
          <select id="v-amb" class="input">${optAmb(ui.ambiente, 'Todos los ambientes (' + stats.total + ')')}</select>
          <div class="row gap"><input id="v-q" class="input grow" type="search" placeholder="Buscar o escribir código y Enter" value="${esc(ui.q)}" autocomplete="off"><button class="btn btn-primary scan-btn" id="v-scan" aria-label="Escanear">${icon('scan', 22)}<span>Escanear</span></button></div>
          <div class="chips-row"><button class="pill ${ui.filtro === 'pend' ? 'on' : ''}" data-f="pend">Pendientes (${cuentaP})</button><button class="pill ${ui.filtro === 'ver' ? 'on' : ''}" data-f="ver">Verificados (${cuentaV})</button><button class="pill ${ui.filtro === 'todos' ? 'on' : ''}" data-f="todos">Todos</button><button class="pill add" id="v-sob">+ Sobrante</button></div>
        </section>
        <section class="list">${list.length ? list.slice(0, 200).map((b) => itemHtml(b)).join('') : `<div class="card empty small"><p>${ui.filtro === 'pend' ? '🎉 No quedan bienes pendientes aquí.' : 'Sin resultados.'}</p></div>`}${list.length > 200 ? `<p class="muted small center">Mostrando 200 de ${list.length}. Usa el buscador.</p>` : ''}</section>`;
      $('#v-amb', el).onchange = (e) => { ui.ambiente = e.target.value; refresh(); };
      const q = $('#v-q', el);
      q.oninput = () => { ui.q = q.value; clearTimeout(q._t); q._t = setTimeout(() => { const pos = q.selectionStart; refresh(); const n = $('#v-q'); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
      q.onkeydown = (e) => { if (e.key === 'Enter' && q.value.trim()) { e.preventDefault(); const code = q.value.trim(); const m = Inv.findByCode(code); if (m.length) { ui.q = ''; handleCode(code, false); } else if (!/\s/.test(code) && /\d/.test(code)) { handleCode(code, false); } } };
      $('#v-scan', el).onclick = openScanner;
      $('#v-sob', el).onclick = () => openSobrante();
      $$('.pill[data-f]', el).forEach((b) => b.onclick = () => { ui.filtro = b.dataset.f; refresh(); });
      $$('.item', el).forEach((b) => b.onclick = () => openVerify(Inv.idx.bien.get(b.dataset.id)));
    },

    bienes() {
      const el = $('#view');
      let list = Inv.search(ui.bq).filter((b) => !ui.bAmb || b.ambienteId === ui.bAmb);
      if (ui.bTipo === 'sinCod') list = list.filter((b) => !b.codPat);
      else if (ui.bTipo === 'sobrante') list = list.filter((b) => b.origen === 'sobrante');
      else if (ui.bTipo === 'baja') list = list.filter((b) => b.baja || b.estado === 'X' || b.estado === 'Y');
      el.innerHTML = `
        <section class="stick">
          <input id="b-q" class="input" type="search" placeholder="Buscar por código de cualquier año, serie, marca, bien…" value="${esc(ui.bq)}" autocomplete="off">
          <div class="row gap"><select id="b-amb" class="input grow">${optAmb(ui.bAmb, 'Todos los ambientes')}</select>
          <select id="b-tipo" class="input grow"><option value="">Todos</option><option value="sinCod" ${ui.bTipo === 'sinCod' ? 'selected' : ''}>Sin cód. patrimonial</option><option value="sobrante" ${ui.bTipo === 'sobrante' ? 'selected' : ''}>Sobrantes</option><option value="baja" ${ui.bTipo === 'baja' ? 'selected' : ''}>RAEE / chatarra / baja</option></select></div>
          <p class="muted small">${list.length} bien(es)</p>
        </section>
        <section class="list">${list.slice(0, 150).map((b) => itemHtml(b, true)).join('') || '<div class="card empty small"><p>Sin resultados.</p></div>'}${list.length > 150 ? `<p class="muted small center">Mostrando 150 de ${list.length}.</p>` : ''}</section>`;
      const q = $('#b-q', el);
      q.oninput = () => { ui.bq = q.value; clearTimeout(q._t); q._t = setTimeout(() => { const pos = q.selectionStart; refresh(); const n = $('#b-q'); n.focus(); n.setSelectionRange(pos, pos); }, 250); };
      $('#b-amb', el).onchange = (e) => { ui.bAmb = e.target.value; refresh(); };
      $('#b-tipo', el).onchange = (e) => { ui.bTipo = e.target.value; refresh(); };
      $$('.item', el).forEach((b) => b.onclick = () => openBien(Inv.idx.bien.get(b.dataset.id)));
    },

    reportes() {
      const el = $('#view');
      if (!S.bienes.length) { el.innerHTML = '<section class="card empty"><p>Primero carga un inventario.</p><a class="btn btn-primary" href="#panel">Ir al panel</a></section>'; return; }
      const filtros = [['todos', 'Todos'], ['pendiente', 'Pendientes'], ['coincide', 'Coinciden'], ['faltante', 'Faltantes'], ['sobrante', 'Sobrantes'], ['cambio_ubicacion', 'Cambio de lugar'], ['cambio_estado', 'Cambio de estado'], ['sincodigo', 'Sin código'], ['parabaja', 'RAEE/chatarra']];
      const pass = (b) => {
        const st = Inv.statusOf(b); const f = ui.repFiltro;
        if (f === 'todos') return true; if (f === 'coincide') return st === 'coincide' || st === 'regularizado';
        if (f === 'sincodigo') return !b.codPat; if (f === 'parabaja') return b.estado === 'X' || b.estado === 'Y'; return st === f;
      };
      const rows = Inv.activos().filter(pass);
      const pendCambios = Inv.activos().filter((b) => { const v = Inv.verifOf(b); return v && v.resultado === 'encontrado' && !v.regularizado && (v.cambioUbic || v.cambioEstado) && b.origen !== 'sobrante'; }).length;
      el.innerHTML = `
        <section class="card"><h3>Conciliación</h3><p class="muted small">Lo que dice el inventario contra lo que se encontró en campo.</p>
          <div class="chips-row">${filtros.map(([k, l]) => `<button class="pill ${ui.repFiltro === k ? 'on' : ''}" data-rf="${k}">${l}</button>`).join('')}</div>
          <div class="table-wrap"><table class="tbl"><thead><tr><th>Bien</th><th>Código</th><th>Resultado</th><th>Inventario → Hallado</th></tr></thead><tbody>
          ${rows.slice(0, 300).map((b) => { const v = Inv.verifOf(b); const st = Inv.statusOf(b); return `<tr data-id="${b.id}"><td><b>${esc(b.denominacion)}</b><br><span class="muted small">${esc(b.marca)} ${esc(b.modelo)}</span></td><td class="mono small">${esc(Inv.mejorCodigo(b))}</td><td>${badge(st)}</td><td class="small">${esc(ambNombre(v && v.ambienteEsperadoId ? v.ambienteEsperadoId : b.ambienteId))}${v && v.resultado === 'encontrado' && v.ambienteId !== v.ambienteEsperadoId && b.origen !== 'sobrante' ? '<br>→ <b>' + esc(ambNombre(v.ambienteId)) + '</b>' : ''}${v && v.cambioEstado ? '<br>estado ' + esc(v.estadoEsperado) + ' → <b>' + esc(v.estado) + '</b>' : ''}</td></tr>`; }).join('') || '<tr><td colspan="4" class="muted center">Sin resultados</td></tr>'}
          </tbody></table></div>${rows.length > 300 ? `<p class="muted small">Mostrando 300 de ${rows.length}. Exporta a Excel para ver todo.</p>` : ''}
          <div class="col gap mt"><button class="btn btn-primary" id="r-reg" ${pendCambios ? '' : 'disabled'}>Aplicar a la base los cambios confirmados (${pendCambios})</button><button class="btn btn-ghost" id="r-xls">Exportar a Excel</button></div>
        </section>
        <section class="card"><h3>Fichas por ambiente</h3><p class="muted small">Formato de levantamiento listo para imprimir o guardar como PDF, con los resultados de la verificación y espacio para firmas.</p>
          <select id="r-ficha" class="input">${optAmb(ui.repAmb || (S.ambientes[0] || {}).id)}</select><div class="col gap mt"><button class="btn btn-primary" id="r-ficha-go">Imprimir / guardar PDF</button></div></section>
        <section class="card"><h3>Etiquetas QR nuevas</h3><p class="muted small">Una sola etiqueta duradera por bien (ya no una por año). Úsala sobre todo en bienes sin código o con la etiqueta ilegible.</p>
          <select id="r-etq-amb" class="input">${optAmb(ui.etqAmb, 'Todos los ambientes')}</select>
          <label class="check"><input type="checkbox" id="r-etq-solo" ${ui.etqSolo ? 'checked' : ''}> Solo bienes sin cód. patrimonial y sobrantes</label>
          <div class="col gap mt"><button class="btn btn-primary" id="r-etq-go">Imprimir hoja de etiquetas</button></div></section>`;
      $$('[data-rf]', el).forEach((b) => b.onclick = () => { ui.repFiltro = b.dataset.rf; refresh(); });
      $$('tr[data-id]', el).forEach((tr) => tr.onclick = () => openBien(Inv.idx.bien.get(tr.dataset.id)));
      $('#r-reg', el).onclick = async () => { if (!confirm(`Se actualizarán ${pendCambios} bien(es) con el ambiente y estado hallados en campo. ¿Continuar?`)) return; const n = await Inv.regularizar(); toast(n + ' bien(es) regularizados', 'ok'); refresh(); };
      $('#r-xls', el).onclick = () => Inv.exportExcel();
      $('#r-ficha', el).onchange = (e) => { ui.repAmb = e.target.value; };
      $('#r-ficha-go', el).onclick = () => printFicha($('#r-ficha').value);
      $('#r-etq-amb', el).onchange = (e) => { ui.etqAmb = e.target.value; };
      $('#r-etq-solo', el).onchange = (e) => { ui.etqSolo = e.target.checked; };
      $('#r-etq-go', el).onclick = () => { let l = Inv.activos().filter((b) => !ui.etqAmb || b.ambienteId === ui.etqAmb); if (ui.etqSolo) l = l.filter((b) => !b.codPat || b.origen === 'sobrante'); printLabels(l); };
    },

    datos() {
      const el = $('#view'); const c = S.config;
      el.innerHTML = `
        <section class="card"><h3>Configuración</h3><form id="cfg" class="form">
          <label>Entidad<input name="ent" class="input" value="${esc(c.entidad)}"></label>
          <label>Nombre del verificador<input name="ver" class="input" value="${esc(c.verificador)}" placeholder="Quien realiza la verificación"></label>
          <label>Año base del inventario<input name="anio" type="number" class="input" value="${esc(c.anioBase)}"></label>
          <button class="btn btn-primary" type="submit">Guardar</button></form></section>
        <section class="card"><h3>Campaña de verificación</h3><p class="muted small">Actual: <b>${esc(c.campania.nombre)}</b>. Al iniciar una campaña nueva, todos los bienes vuelven a “Pendiente” y el historial anterior se conserva.</p>
          <form id="camp" class="row gap"><input name="n" class="input grow" placeholder="Ej. Verificación 2027" required><button class="btn btn-ghost" type="submit">Nueva campaña</button></form></section>
        <section class="card"><h3>Importar inventario (Excel / CSV)</h3><p class="muted small">Columnas: Cód. Patrimonial, Cód 2025, Cód 2024 (cualquier año), Denominación, Marca, Modelo, Color, Serie, Dimensiones, Estado, Situación, Observación, Ambiente. Cada ambiente nuevo se crea solo.</p>
          <div class="col gap"><label class="btn btn-primary">Elegir archivo<input type="file" id="imp-file" accept=".xlsx,.xls,.csv" hidden></label><button class="btn btn-ghost" id="imp-tpl">Descargar plantilla de Excel</button></div></section>
        <section class="card"><h3>Datos de demostración</h3><p class="muted small">Inventario ficticio de ${Demo.generate().bienes.length} bienes en 9 oficinas, con bienes sin código y varias etiquetas por bien. Reemplaza lo que haya cargado.</p>
          <div class="col gap"><button class="btn btn-ghost" data-demo="avance">Cargar demo con avance</button><button class="btn btn-ghost" data-demo="limpio">Cargar demo desde cero</button></div></section>
        <section class="card"><h3>Respaldo</h3><p class="muted small">Los datos viven solo en este dispositivo. Descarga un respaldo con frecuencia.</p>
          <div class="col gap"><button class="btn btn-ghost" id="bk-exp">Descargar respaldo (.json)</button><label class="btn btn-ghost">Restaurar respaldo<input type="file" id="bk-imp" accept=".json" hidden></label><button class="btn btn-danger-ghost" id="wipe">Borrar todos los datos</button></div></section>
        <section class="card" id="install-card" hidden><h3>Instalar en el celular</h3><button class="btn btn-primary" id="install-btn">Instalar aplicación</button></section>
        <p class="muted small center">Inventario Patrimonial · funciona sin conexión · v1.0</p>`;
      $('#cfg', el).onsubmit = async (e) => { e.preventDefault(); const f = e.target; await Inv.setConfig('entidad', f.ent.value.trim().toUpperCase()); await Inv.setConfig('verificador', f.ver.value.trim()); await Inv.setConfig('anioBase', Number(f.anio.value) || 2025); toast('Configuración guardada', 'ok'); renderHeader(); };
      $('#camp', el).onsubmit = async (e) => { e.preventDefault(); if (!confirm('Todos los bienes volverán a Pendiente. ¿Iniciar nueva campaña?')) return; await Inv.nuevaCampania(e.target.n.value.trim()); toast('Nueva campaña iniciada', 'ok'); refresh(); };
      $$('[data-demo]', el).forEach((b) => b.onclick = () => { if (S.bienes.length && !confirm('Esto reemplaza los datos actuales. ¿Continuar?')) return; cargarDemo(b.dataset.demo === 'avance'); });
      $('#imp-tpl', el).onclick = () => Inv.plantilla();
      $('#imp-file', el).onchange = importarArchivo;
      $('#bk-exp', el).onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Inv.backupJson()], { type: 'application/json' })); a.download = `respaldo_inventario_${new Date().toISOString().slice(0, 10)}.json`; a.click(); };
      $('#bk-imp', el).onchange = async (e) => {
        const f = e.target.files[0]; if (!f) return;
        try { const d = JSON.parse(await f.text()); if (!d.bienes || !d.ambientes) throw new Error('Archivo no válido'); if (!confirm('Esto reemplaza los datos actuales por el respaldo. ¿Continuar?')) return; await Inv.loadDataset({ ambientes: d.ambientes, bienes: d.bienes, verifs: d.verifs, config: d.config }); toast('Respaldo restaurado', 'ok'); renderHeader(); refresh(); } catch (err) { toast('No se pudo restaurar: ' + err.message, 'bad'); }
      };
      $('#wipe', el).onclick = async () => { if (!confirm('Se borrarán TODOS los datos de este dispositivo. ¿Seguro?')) return; await Inv.wipe(); toast('Datos borrados'); renderHeader(); refresh(); };
      if (deferredInstall) { $('#install-card', el).hidden = false; $('#install-btn', el).onclick = async () => { deferredInstall.prompt(); await deferredInstall.userChoice; deferredInstall = null; refresh(); }; }
    },
  };

  function itemHtml(b, showAmb) {
    const st = Inv.statusOf(b);
    return `<button class="item ${b.baja ? 'is-baja' : ''}" data-id="${b.id}"><div class="item-main"><b>${esc(b.denominacion)}</b><span class="muted small">${esc(b.marca)} ${esc(b.modelo)}${b.serie && b.serie !== 'S/S' ? ' · ' + esc(b.serie) : ''}</span><span class="mono small code">${esc(b.codPat || 'S/C')} · ${esc(Inv.etiquetaAnio(b, S.config.anioBase) || (b.etiquetas.slice(-1)[0] || {}).codigo || b.id)}</span>${showAmb ? `<span class="muted small">${esc(ambNombre(b.ambienteId))}</span>` : ''}</div><div class="item-side">${badge(st)}<span class="est e-${b.estado}">${b.estado}</span></div></button>`;
  }

  async function cargarDemo(conAvance) {
    const d = Demo.generate({ conAvance, entidad: S.config.entidad });
    await Inv.loadDataset(d); toast(`Demo cargada: ${d.bienes.length} bienes`, 'ok'); renderHeader(); location.hash = '#panel'; refresh();
  }

  async function importarArchivo(e) {
    const f = e.target.files[0]; if (!f) return;
    try {
      let rows;
      if (/\.csv$/i.test(f.name)) { const wb = XLSX.read(await f.text(), { type: 'string' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); }
      else { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' }); }
      const reemplazar = !S.bienes.length || confirm(`Se leyeron ${rows.length} filas.\n\nAceptar = REEMPLAZAR el inventario actual\nCancelar = AGREGAR al inventario actual`);
      const res = Inv.importRows(rows, { reemplazar });
      await Inv.applyImport(res, reemplazar);
      toast(`Importados ${res.nuevos} bienes en ${res.ambientes.length} ambiente(s)`, 'ok'); renderHeader(); location.hash = '#panel'; refresh();
    } catch (err) { toast('No se pudo importar: ' + err.message, 'bad'); }
    e.target.value = '';
  }

  /* ---------- shell ---------- */
  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferredInstall = e; });

  function renderHeader() {
    $('#hdr-ent').textContent = S.config.entidad || '';
    $('#demo-flag').hidden = !S.config.demo;
  }
  function renderNav() {
    const cur = (location.hash || '#panel').slice(1);
    $('#nav').innerHTML = [['panel', 'Panel'], ['verificar', 'Verificar'], ['bienes', 'Bienes'], ['reportes', 'Reportes'], ['datos', 'Datos']]
      .map(([k, l]) => `<a href="#${k}" class="${cur === k ? 'on' : ''}">${icon(k)}<span>${l}</span></a>`).join('');
  }
  function render() { const name = (location.hash || '#panel').slice(1); (views[name] || views.panel)(); renderNav(); }
  function refresh() { const y = window.scrollY; render(); window.scrollTo(0, y); }
  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

  function updateOnline() { $('#offline').hidden = navigator.onLine; }
  window.addEventListener('online', updateOnline); window.addEventListener('offline', updateOnline);

  (async function init() {
    try {
      await Inv.load();
    } catch (err) {
      $('#view').innerHTML = `<section class="card empty"><h2>No se pudo iniciar</h2><p>${esc(err.message)}</p></section>`; return;
    }
    renderHeader(); updateOnline(); render();
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
  })();

  window.__inv = { ui, refresh, handleCode, openVerify, cargarDemo }; // utilidad para pruebas
})();
