/* =========================================================
   PARSERS MODULARES WMS (CARGAS & DESCARGAS)
   - Cargas: corrección automática de desfase de 1 columna
   - Descargas: mapeo exacto sin desfase + F. Confirmación
   ========================================================= */

window.TraxionParsers = (function () {
  const S = window.TraxionSIGEO;

  function cleanCell(val) {
    return String(val || '').replace(/^\uFEFF/, '').trim();
  }

  function isDescargasHeaderRow(row) {
    if (!row || !Array.isArray(row)) return false;
    const joined = row.map(c => cleanCell(c).toUpperCase()).join('|');
    return joined.includes('TIPO DE ENTRADA') && (joined.includes('ESPERADA') || joined.includes('RECEIPTASN'));
  }

  function isEmbarquesHeaderRow(row) {
    if (!row || !Array.isArray(row)) return false;
    const joined = row.map(c => cleanCell(c).toUpperCase()).join('|');
    return joined.includes('EMBARQUE') && (joined.includes('DISTRIBUIDOR') || joined.includes('PIEZAS') || joined.includes('CONFIRMACI'));
  }

  function parseEmbarquesRows(rows, fileName) {
    let headerIdx = rows.findIndex(r => isEmbarquesHeaderRow(r));
    if (headerIdx === -1) headerIdx = 0;

    const headers = rows[headerIdx].map(h => cleanCell(h).toUpperCase());
    const sampleRow = rows.slice(headerIdx + 1).find(r => Array.isArray(r) && r.some(c => cleanCell(c) !== '')) || [];

    const col0Header = headers[0] || '';
    const col1Header = headers[1] || '';
    const sampleCol0 = cleanCell(sampleRow[0]).toUpperCase();
    const sampleCol1 = cleanCell(sampleRow[1]).toUpperCase();
    const sampleCol12 = cleanCell(sampleRow[12]);

    const knownDist = ['WAL', 'CPL', 'KGS'];
    const looksLikeDate12 = /\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/.test(sampleCol12);

    const hasLeftShift = (
      col0Header.includes('ESTATUS') &&
      col1Header.includes('EMBARQUE') &&
      (knownDist.includes(sampleCol1) || /^\d+$/.test(sampleCol0) || looksLikeDate12)
    );

    const offset = hasLeftShift ? -1 : 0;
    const findCol = (namePart) => {
      const idx = headers.findIndex(h => h.includes(namePart));
      return idx === -1 ? -1 : Math.max(0, idx + offset);
    };

    const idxEmbarque = findCol('NO. EMBARQUE') !== -1 ? findCol('NO. EMBARQUE') : findCol('EMBARQUE');
    const idxDist = findCol('DISTRIBUIDOR');
    const idxTipoRuta = findCol('TIPO RUTA');
    const idxTipoViaje = findCol('TIPO VIAJE');
    const idxFAlta = findCol('F. ALTA');
    const idxFCita = findCol('F. CITA');
    const idxFPre = findCol('F. PRE-EMBARQUE');
    const idxFConf = findCol('F. CONFIRMACI');
    const idxFFCarga = findCol('F. F. CARGA');
    const idxPeso = findCol('PESO TOTAL');
    const idxVol = findCol('VOLUMEN TOTAL');
    const idxPiezas = findCol('TOTAL PIEZAS');
    const idxCont = findCol('TOTAL CONTENEDORES');

    const records = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row) || row.length < 5) continue;

      const noEmbarque = idxEmbarque >= 0 ? cleanCell(row[idxEmbarque]) : '';
      if (!noEmbarque) continue;

      const distCode = idxDist >= 0 ? cleanCell(row[idxDist]).toUpperCase() : '';
      const tipoRuta = idxTipoRuta >= 0 ? cleanCell(row[idxTipoRuta]) : '';
      const tipoViaje = idxTipoViaje >= 0 ? cleanCell(row[idxTipoViaje]) : '';

      const fAlta = idxFAlta >= 0 ? cleanCell(row[idxFAlta]) : '';
      const fCita = idxFCita >= 0 ? cleanCell(row[idxFCita]) : '';
      const fPreEmb = idxFPre >= 0 ? cleanCell(row[idxFPre]) : '';
      const fConf = idxFConf >= 0 ? cleanCell(row[idxFConf]) : '';
      const fFCarga = idxFFCarga >= 0 ? cleanCell(row[idxFFCarga]) : '';

      // Siempre usar F. Confirmación como fecha de referencia operativa
      const fechaRef = fConf || fFCarga || fPreEmb || fAlta;
      const [refD, refT] = fechaRef.includes(' ') ? fechaRef.split(' ') : [fechaRef, '00:00:00'];

      const { shiftName, shiftKey, opDate, dtEnd } = S.determineShiftAndOpDate(refD, refT);
      const crew = S.getCrewForDateAndShift(opDate, shiftKey);

      const dtPre = S.parseFlexibleDate(fPreEmb || fAlta);
      let cycleMinutes = 0;
      if (dtPre && dtEnd && dtEnd >= dtPre) {
        cycleMinutes = Math.round((dtEnd - dtPre) / (1000 * 60));
      }

      const peso = idxPeso >= 0 ? (parseFloat(row[idxPeso]) || 0) : 0;
      const volumen = idxVol >= 0 ? (parseFloat(row[idxVol]) || 0) : 0;
      const piezas = idxPiezas >= 0 ? (parseFloat(row[idxPiezas]) || 0) : 0;
      const contenedores = idxCont >= 0 ? (parseInt(row[idxCont], 10) || 0) : 0;

      const tipoMeta = S.WMS_TIPO_META[distCode] || { label: distCode || 'Otro', short: distCode || 'Otro' };

      records.push({
        noEmbarque,
        distCode,
        tipoLabel: tipoMeta.label,
        tipoShort: tipoMeta.short,
        tipoRuta,
        tipoViaje,
        fAlta,
        fCita,
        fPreEmb,
        fConf,
        opDate,
        shiftKey,
        shiftName,
        crew,
        cycleMinutes,
        peso,
        volumen,
        piezas,
        contenedores
      });
    }

    return { ok: true, module: 'cargas', records, shifted: hasLeftShift, fileName };
  }

  function parseDescargasRows(rows, fileName) {
    let headerIdx = rows.findIndex(r => isDescargasHeaderRow(r));
    if (headerIdx === -1) headerIdx = 0;

    const headers = rows[headerIdx].map(h => cleanCell(h).toUpperCase());
    const findCol = (namePart) => headers.findIndex(h => h.includes(namePart));

    const idxEstatus = findCol('ESTATUS');
    const idxEmbarque = findCol('NO. EMBARQUE');
    const idxContenedor = findCol('NO. CONTENEDOR');
    const idxEsperada = findCol('ESPERADA');
    const idxEscaneada = findCol('ESCANEADA');
    const idxTipoEntrada = findCol('TIPO DE ENTRADA');
    const idxLinea = findCol('LÍNEA DE TRANSPORTE') !== -1 ? findCol('LÍNEA DE TRANSPORTE') : findCol('LINEA DE TRANSPORTE');
    const idxOC = findCol('O. DE COMPRA');
    const idxInicioEscaneo = findCol('INICIO ESCANEO');
    const idxFinEscaneo = findCol('FIN ESCANEO');
    const idxInicioAcomodo = findCol('INICIA ACOMODO');
    const idxFinAcomodo = findCol('FIN ACOMODO');
    const idxFConf = findCol('F. CONFIRMACI');
    const idxOperador = findCol('OPERADOR');
    const idxObs = findCol('OBSERVACIONES');
    const idxProveedor = findCol('PROVEEDOR');
    const idxCortina = findCol('CORTINA');
    const idxTipoUnidad = findCol('TIPO DE UNIDAD');

    const records = [];
    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row) || row.length < 10) continue;

      const noEmbarque = idxEmbarque >= 0 ? cleanCell(row[idxEmbarque]) : '';
      if (!noEmbarque) continue;

      const estatus = idxEstatus >= 0 ? cleanCell(row[idxEstatus]) : '';
      const noContenedor = idxContenedor >= 0 ? cleanCell(row[idxContenedor]) : '';
      const esperada = idxEsperada >= 0 ? (parseFloat(row[idxEsperada]) || 0) : 0;
      const escaneada = idxEscaneada >= 0 ? (parseFloat(row[idxEscaneada]) || 0) : 0;
      const tipoCode = idxTipoEntrada >= 0 ? cleanCell(row[idxTipoEntrada]).toUpperCase() : '';
      const lineaTransporte = idxLinea >= 0 ? cleanCell(row[idxLinea]) : '';
      const ordenCompra = idxOC >= 0 ? cleanCell(row[idxOC]) : '';

      const inicioEscaneo = idxInicioEscaneo >= 0 ? cleanCell(row[idxInicioEscaneo]) : '';
      const finEscaneo = idxFinEscaneo >= 0 ? cleanCell(row[idxFinEscaneo]) : '';
      const inicioAcomodo = idxInicioAcomodo >= 0 ? cleanCell(row[idxInicioAcomodo]) : '';
      const finAcomodo = idxFinAcomodo >= 0 ? cleanCell(row[idxFinAcomodo]) : '';
      const fConf = idxFConf >= 0 ? cleanCell(row[idxFConf]) : '';

      const operador = idxOperador >= 0 ? cleanCell(row[idxOperador]) : '';
      const observaciones = idxObs >= 0 ? cleanCell(row[idxObs]) : '';
      const proveedor = idxProveedor >= 0 ? cleanCell(row[idxProveedor]) : '';
      const cortina = idxCortina >= 0 ? cleanCell(row[idxCortina]) : '';
      const tipoUnidad = idxTipoUnidad >= 0 ? cleanCell(row[idxTipoUnidad]) : '';

      // Siempre usar F. Confirmación como fecha de referencia operativa
      const fechaRef = fConf || finEscaneo || inicioEscaneo;
      const [refD, refT] = fechaRef.includes(' ') ? fechaRef.split(' ') : [fechaRef, '00:00:00'];

      const { shiftName, shiftKey, opDate, dtEnd } = S.determineShiftAndOpDate(refD, refT);
      const crew = S.getCrewForDateAndShift(opDate, shiftKey);

      const dtIniEsc = S.parseFlexibleDate(inicioEscaneo);
      const dtFinEsc = S.parseFlexibleDate(finEscaneo);
      let scanMinutes = 0;
      if (dtIniEsc && dtFinEsc && dtFinEsc >= dtIniEsc) {
        scanMinutes = Math.round((dtFinEsc - dtIniEsc) / (1000 * 60));
      }

      let cycleMinutes = 0;
      if (dtIniEsc && dtEnd && dtEnd >= dtIniEsc) {
        cycleMinutes = Math.round((dtEnd - dtIniEsc) / (1000 * 60));
      }

      const accuracyPct = esperada > 0
        ? Math.round((escaneada / esperada) * 1000) / 10
        : (escaneada > 0 ? 100 : 0);

      const tipoMeta = S.DESCARGA_TIPO_META[tipoCode] || { label: tipoCode || 'Otro', short: tipoCode || 'Otro' };

      records.push({
        estatus,
        noEmbarque,
        noContenedor,
        esperada,
        escaneada,
        accuracyPct,
        tipoCode,
        tipoLabel: tipoMeta.label,
        tipoShort: tipoMeta.short,
        lineaTransporte,
        ordenCompra,
        inicioEscaneo,
        finEscaneo,
        inicioAcomodo,
        finAcomodo,
        fConf,
        opDate,
        shiftKey,
        shiftName,
        crew,
        scanMinutes,
        cycleMinutes,
        operador,
        observaciones,
        proveedor,
        cortina,
        tipoUnidad
      });
    }

    return { ok: true, module: 'descargas', records, shifted: false, fileName };
  }

  function isMovimientosHeaderRow(row) {
    if (!row || !Array.isArray(row)) return false;
    const joined = row.map(c => cleanCell(c).toUpperCase()).join('|');
    return joined.includes('F. MOVIMIENTO') && joined.includes('TIPO MOV') && (joined.includes('NO. PALLET') || joined.includes('CONCEPTO') || joined.includes('LPN'));
  }

  function parseMovimientosRows(rows, fileName) {
    let headerIdx = rows.findIndex(r => isMovimientosHeaderRow(r));
    if (headerIdx === -1) headerIdx = 0;

    const headers = rows[headerIdx].map(h => cleanCell(h).toUpperCase());
    const findCol = (namePart) => headers.findIndex(h => h.includes(namePart));

    const idxPallet = findCol('NO. PALLET');
    const idxLpn = findCol('LPN');
    const idxRegistro = findCol('NO. REGISTRO');
    const idxUbicacion = findCol('UBICACION');
    const idxSku = findCol('SKU');
    const idxCantidad = findCol('CANTIDAD');
    const idxFMov = findCol('F. MOVIMIENTO');
    const idxFolio = findCol('FOLIO');
    const idxConcepto = findCol('CONCEPTO');
    const idxTipoMov = findCol('TIPO MOV');
    const idxRef = findCol('REFERENCIA');
    const idxIdOrigen = findCol('ID ORIGEN');
    const idxUsuario = findCol('USUARIO');
    const idxRecurso = findCol('RECURSO');
    const idxActividad = findCol('ACTIVIDAD');
    const idxDesc = findCol('DESCRIPCI');

    const movimientosRecords = [];
    const pickingRecords = [];
    let totalRowsRead = 0;

    for (let i = headerIdx + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !Array.isArray(row) || row.length < 10) continue;
      totalRowsRead++;

      const concepto = idxConcepto >= 0 ? cleanCell(row[idxConcepto]) : '';
      const tipoMov = idxTipoMov >= 0 ? cleanCell(row[idxTipoMov]).toUpperCase() : '';

      // Solo 999 IN (Precargas), 401 IN (Surtido Dirigido) y 651 IN (Recolección Picking)
      if (tipoMov !== 'IN') continue;
      if (concepto !== '999' && concepto !== '401' && concepto !== '651') continue;

      const fMov = idxFMov >= 0 ? cleanCell(row[idxFMov]) : '';
      const [refD, refT] = fMov.includes(' ') ? fMov.split(' ') : [fMov, '00:00:00'];
      const { shiftName, shiftKey, opDate } = S.determineShiftAndOpDate(refD, refT);
      const crew = S.getCrewForDateAndShift(opDate, shiftKey);

      const tipoMeta = S.MOV_TIPO_META[concepto] || { label: concepto, short: concepto };
      const rec = {
        noRegistro: idxRegistro >= 0 ? cleanCell(row[idxRegistro]) : '',
        folio: idxFolio >= 0 ? cleanCell(row[idxFolio]) : '',
        noPallet: idxPallet >= 0 ? cleanCell(row[idxPallet]) : (idxLpn >= 0 ? cleanCell(row[idxLpn]) : ''),
        lpn: idxLpn >= 0 ? cleanCell(row[idxLpn]) : '',
        ubicacion: idxUbicacion >= 0 ? cleanCell(row[idxUbicacion]) : '',
        sku: idxSku >= 0 ? cleanCell(row[idxSku]) : '',
        descripcion: idxDesc >= 0 ? cleanCell(row[idxDesc]) : '',
        cantidad: idxCantidad >= 0 ? (parseFloat(row[idxCantidad]) || 0) : 0,
        fMov,
        opDate,
        shiftKey,
        shiftName,
        crew,
        concepto,
        tipoMov,
        tipoLabel: tipoMeta.label,
        tipoShort: tipoMeta.short,
        referencia: idxRef >= 0 ? cleanCell(row[idxRef]) : '',
        idOrigen: idxIdOrigen >= 0 ? cleanCell(row[idxIdOrigen]) : '',
        usuario: idxUsuario >= 0 ? cleanCell(row[idxUsuario]) : 'SIN USUARIO',
        recurso: idxRecurso >= 0 ? cleanCell(row[idxRecurso]) : '',
        actividad: idxActividad >= 0 ? cleanCell(row[idxActividad]) : ''
      };

      if (concepto === '651') {
        pickingRecords.push(rec);
      } else {
        movimientosRecords.push(rec);
      }
    }

    return {
      ok: true,
      module: 'movimientos',
      movimientosRecords,
      pickingRecords,
      totalRowsRead,
      fileName
    };
  }

  function parseCsvAuto(file, callback) {
    const reader = new FileReader();
    reader.onload = function (e) {
      const rawText = e.target.result || '';
      // Unir encabezado partido "Concepto\nde Ajuste" (incluso con comas extra si se guardó desde Excel)
      const text = rawText.replace(/Concepto[,\s]*\r?\n[,\s]*de Ajuste/gi, 'Concepto de Ajuste');
      const parsed = Papa.parse(text, {
        header: false,
        skipEmptyLines: true
      });

      const rows = parsed.data || [];
      if (rows.length < 2) {
        callback({ ok: false, error: 'El archivo está vacío o tiene menos de 2 filas.', records: [] });
        return;
      }

      if (rows.some(r => isMovimientosHeaderRow(r))) {
        callback(parseMovimientosRows(rows, file.name));
        return;
      }

      if (rows.some(r => isDescargasHeaderRow(r))) {
        callback(parseDescargasRows(rows, file.name));
        return;
      }

      if (rows.some(r => isEmbarquesHeaderRow(r))) {
        callback(parseEmbarquesRows(rows, file.name));
        return;
      }

      callback({
        ok: false,
        error: 'No se reconoció la estructura del CSV (Cargas, Descargas o Movimientos).',
        records: []
      });
    };
    reader.onerror = function () {
      callback({ ok: false, error: 'No se pudo leer el archivo del disco.', records: [] });
    };
    reader.readAsText(file, 'UTF-8');
  }

  function parseEmbarquesFile(file, callback) {
    parseCsvAuto(file, callback);
  }

  return { parseCsvAuto, parseEmbarquesFile };
})();
