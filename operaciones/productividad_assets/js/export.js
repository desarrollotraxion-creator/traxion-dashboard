/* =========================================================
   EXPORTACIÓN EXCEL (.XLSX) Y ENTREGA DE TURNO
   Soporta Módulo Cargas WMS y Módulo Descargas
   ========================================================= */

window.TraxionExport = (function () {
  function exportWmsToExcel(records) {
    if (!records.length) {
      return { ok: false, message: 'No hay registros de Cargas para exportar.' };
    }

    const wb = XLSX.utils.book_new();

    const rows = records.map(r => ({
      'No. Embarque': r.noEmbarque,
      'Distribuidor': r.distCode,
      'Tipo de Viaje': r.tipoLabel,
      'Tipo Ruta': r.tipoRuta,
      'Tipo Viaje Cód': r.tipoViaje,
      'Fecha Operativa': r.opDate,
      'Turno': r.shiftKey,
      'Tripulación': `Tripulación ${r.crew}`,
      'F. Alta': r.fAlta,
      'F. Cita': r.fCita,
      'F. Pre-embarque': r.fPreEmb,
      'F. Confirmación': r.fConf,
      'Ciclo Pre-Emb a Conf (min)': r.cycleMinutes,
      'Total Piezas': r.piezas,
      'Total Contenedores': r.contenedores,
      'Peso Total': r.peso,
      'Volumen Total': r.volumen
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Cargas_Embarques_WMS');

    const resumen = ['A', 'B', 'C', 'D'].map(k => {
      const sub = records.filter(r => r.crew === k);
      return {
        'Tripulación': `Tripulación ${k}`,
        'Viajes Normales': sub.filter(r => r.distCode === 'CPL').length,
        'Traspasos': sub.filter(r => r.distCode === 'WAL').length,
        'Viajes Especiales': sub.filter(r => r.distCode === 'KGS').length,
        'Total Embarques': sub.length,
        'Total Piezas': Math.round(sub.reduce((a, b) => a + b.piezas, 0)),
        'Total Contenedores': sub.reduce((a, b) => a + b.contenedores, 0)
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumen), 'Resumen_Cuadrillas');

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `TRAXION_Cargas_WMS_${stamp}.xlsx`);
    return { ok: true };
  }

  function exportDescargasToExcel(records) {
    if (!records.length) {
      return { ok: false, message: 'No hay registros de Descargas para exportar.' };
    }

    const wb = XLSX.utils.book_new();

    const rows = records.map(r => ({
      'No. Embarque': r.noEmbarque,
      'Tipo de Entrada': r.tipoLabel,
      'Código': r.tipoCode,
      'Estatus': r.estatus,
      'Fecha Operativa': r.opDate,
      'Turno': r.shiftKey,
      'Tripulación': `Tripulación ${r.crew}`,
      'F. Confirmación': r.fConf,
      'Inicio Escaneo': r.inicioEscaneo,
      'Fin Escaneo': r.finEscaneo,
      'Tiempo Escaneo (min)': r.scanMinutes,
      'Inicia Acomodo': r.inicioAcomodo,
      'Fin Acomodo': r.finAcomodo,
      'Cortina': r.cortina,
      'Línea Transporte': r.lineaTransporte,
      'Proveedor': r.proveedor,
      'Operador': r.operador,
      'Tipo Unidad': r.tipoUnidad,
      'O. de Compra': r.ordenCompra,
      'Piezas Esperadas': r.esperada,
      'Piezas Escaneadas': r.escaneada,
      'Exactitud (%)': r.accuracyPct
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Descargas_WMS');

    const resumen = ['A', 'B', 'C', 'D'].map(k => {
      const sub = records.filter(r => r.crew === k);
      const esp = sub.reduce((a, b) => a + b.esperada, 0);
      const esc = sub.reduce((a, b) => a + b.escaneada, 0);
      return {
        'Tripulación': `Tripulación ${k}`,
        'Recibo Maquiladores': sub.filter(r => r.tipoCode === '01').length,
        'Rechazo': sub.filter(r => r.tipoCode === '02').length,
        'Ajuste Inventario': sub.filter(r => r.tipoCode === '54').length,
        'Recepción DESADV': sub.filter(r => r.tipoCode === 'PL').length,
        'Intracompany': sub.filter(r => r.tipoCode === 'IT').length,
        'Total Descargas': sub.length,
        'Piezas Esperadas': Math.round(esp),
        'Piezas Escaneadas': Math.round(esc),
        'Exactitud (%)': esp > 0 ? Math.round((esc / esp) * 1000) / 10 : 0
      };
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumen), 'Resumen_Cuadrillas');

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `TRAXION_Descargas_WMS_${stamp}.xlsx`);
    return { ok: true };
  }

  function buildHandoverText(records, filters) {
    const total = records.length;
    const cpl = records.filter(r => r.distCode === 'CPL').length;
    const wal = records.filter(r => r.distCode === 'WAL').length;
    const kgs = records.filter(r => r.distCode === 'KGS').length;
    const piezas = Math.round(records.reduce((a, b) => a + b.piezas, 0));

    const fechaStr = filters.dateFrom
      ? (filters.dateFrom === filters.dateTo ? filters.dateFrom : `${filters.dateFrom} a ${filters.dateTo}`)
      : 'Jornada Actual';
    const turnoStr = filters.shift !== 'ALL' ? filters.shift : 'Todos los turnos';
    const crewStr = filters.crew !== 'ALL' ? `Tripulación ${filters.crew}` : 'Todas las tripulaciones';

    return `━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚛 TRAXIÓN | ENTREGA DE TURNO - CARGAS WMS
Norma: TSE-09-SIGEO-PR | Operación MX12
Fecha: ${fechaStr} | Turno: ${turnoStr} | Cuadrilla: ${crewStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
📑 TOTAL EMBARQUES CONFIRMADOS: ${total.toLocaleString()}
 • Viajes Normales: ${cpl.toLocaleString()}
 • Traspasos: ${wal.toLocaleString()}
 • Viajes Especiales: ${kgs.toLocaleString()}
 • Total Piezas: ${piezas.toLocaleString()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  }

  function buildDescargasHandoverText(records, filters) {
    const total = records.length;
    const t01 = records.filter(r => r.tipoCode === '01').length;
    const t02 = records.filter(r => r.tipoCode === '02').length;
    const t54 = records.filter(r => r.tipoCode === '54').length;
    const tpl = records.filter(r => r.tipoCode === 'PL').length;
    const tit = records.filter(r => r.tipoCode === 'IT').length;
    const esp = Math.round(records.reduce((a, b) => a + b.esperada, 0));
    const esc = Math.round(records.reduce((a, b) => a + b.escaneada, 0));
    const acc = esp > 0 ? ((esc / esp) * 100).toFixed(1) : '0.0';

    const fechaStr = filters.dateFrom
      ? (filters.dateFrom === filters.dateTo ? filters.dateFrom : `${filters.dateFrom} a ${filters.dateTo}`)
      : 'Jornada Actual';
    const turnoStr = filters.shift !== 'ALL' ? filters.shift : 'Todos los turnos';
    const crewStr = filters.crew !== 'ALL' ? `Tripulación ${filters.crew}` : 'Todas las tripulaciones';

    return `━━━━━━━━━━━━━━━━━━━━━━━━━━━
📥 TRAXIÓN | ENTREGA DE TURNO - DESCARGAS WMS
Norma: TSE-09-SIGEO-PR | Operación MX12
Fecha: ${fechaStr} | Turno: ${turnoStr} | Cuadrilla: ${crewStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
📑 TOTAL DESCARGAS CONFIRMADAS: ${total.toLocaleString()}
 • 01 RECIBO MAQUILADORES: ${t01.toLocaleString()}
 • 02 RECHAZO: ${t02.toLocaleString()}
 • 54 RECIBO X AJUSTE DE INVENTARIO: ${t54.toLocaleString()}
 • PL RECEPCIÓN DESADV: ${tpl.toLocaleString()}
 • IT INTRACOMPANY: ${tit.toLocaleString()}
 • Piezas Escaneadas / Esperadas: ${esc.toLocaleString()} / ${esp.toLocaleString()} (${acc}%)
━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  }

  function exportMovimientosToExcel(records) {
    if (!records.length) {
      return { ok: false, message: 'No hay registros de Precargas/Cargas para exportar.' };
    }

    const empName = (id) => (window.TraxionDirectory ? window.TraxionDirectory.getName(id) : id);
    const wb = XLSX.utils.book_new();
    const rows = records.map(r => ({
      'No. Registro': r.noRegistro,
      'Folio': r.folio,
      'Concepto': r.concepto,
      'Tipo': r.tipoShort,
      'Usuario': r.usuario,
      'Nombre': empName(r.usuario),
      'Fecha Operativa': r.opDate,
      'Turno': r.shiftKey,
      'Tripulación': `Tripulación ${r.crew}`,
      'F. Movimiento': r.fMov,
      'Ubicación': r.ubicacion,
      'No. Pallet': r.noPallet,
      'LPN': r.lpn,
      'SKU': r.sku,
      'Descripción': r.descripcion,
      'Cantidad (Cajas)': r.cantidad,
      'Referencia': r.referencia
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Precargas_Surtido_999_401');

    const byUser = {};
    records.forEach(r => {
      if (!byUser[r.usuario]) byUser[r.usuario] = { u: r.usuario, p999: 0, s401: 0, cajas: 0 };
      if (r.concepto === '999') byUser[r.usuario].p999++;
      if (r.concepto === '401') byUser[r.usuario].s401++;
      byUser[r.usuario].cajas += r.cantidad;
    });
    const resumenUsuarios = Object.values(byUser)
      .sort((a, b) => (b.p999 + b.s401) - (a.p999 + a.s401))
      .map(u => ({
        'Usuario': u.u,
        'Nombre': empName(u.u),
        'Precargas': u.p999,
        'Cargas': u.s401,
        'Total Movimientos': u.p999 + u.s401,
        'Cajas Movidas': Math.round(u.cajas)
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenUsuarios), 'Productividad_Usuarios');

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `TRAXION_Precargas_Surtido_${stamp}.xlsx`);
    return { ok: true };
  }

  function exportPickingToExcel(records) {
    if (!records.length) {
      return { ok: false, message: 'No hay registros de Picking para exportar.' };
    }

    const empName = (id) => (window.TraxionDirectory ? window.TraxionDirectory.getName(id) : id);
    const wb = XLSX.utils.book_new();
    const rows = records.map(r => ({
      'No. Registro': r.noRegistro,
      'Folio': r.folio,
      'Concepto': r.concepto,
      'Actividad': r.actividad,
      'Usuario': r.usuario,
      'Nombre': empName(r.usuario),
      'Fecha Operativa': r.opDate,
      'Turno': r.shiftKey,
      'Tripulación': `Tripulación ${r.crew}`,
      'F. Movimiento': r.fMov,
      'Ubicación': r.ubicacion,
      'No. Pallet': r.noPallet,
      'LPN': r.lpn,
      'SKU': r.sku,
      'Descripción': r.descripcion,
      'Cantidad (Cajas)': r.cantidad,
      'Referencia': r.referencia
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rows), 'Picking_651_IN');

    const byUser = {};
    records.forEach(r => {
      if (!byUser[r.usuario]) byUser[r.usuario] = { u: r.usuario, movs: 0, cajas: 0 };
      byUser[r.usuario].movs++;
      byUser[r.usuario].cajas += r.cantidad;
    });
    const resumenPickers = Object.values(byUser)
      .sort((a, b) => b.movs - a.movs)
      .map(u => ({
        'Picker': u.u,
        'Nombre': empName(u.u),
        'Recolecciones': u.movs,
        'Cajas Recolectadas': Math.round(u.cajas),
        'Prom. Cajas/Mov': u.movs ? Math.round((u.cajas / u.movs) * 10) / 10 : 0
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenPickers), 'Ranking_Pickers');

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `TRAXION_Picking_651_${stamp}.xlsx`);
    return { ok: true };
  }

  function buildMovimientosHandoverText(records, filters) {
    const p999 = records.filter(r => r.concepto === '999').length;
    const s401 = records.filter(r => r.concepto === '401').length;
    const cajas = Math.round(records.reduce((a, b) => a + b.cantidad, 0));
    const fechaStr = filters.dateFrom
      ? (filters.dateFrom === filters.dateTo ? filters.dateFrom : `${filters.dateFrom} a ${filters.dateTo}`)
      : 'Jornada Actual';
    const turnoStr = filters.shift !== 'ALL' ? filters.shift : 'Todos los turnos';
    const crewStr = filters.crew !== 'ALL' ? `Tripulación ${filters.crew}` : 'Todas las tripulaciones';

    return `━━━━━━━━━━━━━━━━━━━━━━━━━━━
🏗️ TRAXIÓN | ENTREGA DE TURNO - MOVIMIENTOS MONTACARGUISTA
Norma: TSE-09-SIGEO-PR | Ref: F. Movimiento
Fecha: ${fechaStr} | Turno: ${turnoStr} | Cuadrilla: ${crewStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
📑 TOTAL MOVIMIENTOS: ${records.length.toLocaleString()}
 • Precargas: ${p999.toLocaleString()}
 • Cargas: ${s401.toLocaleString()}
 • Total Cajas Movidas: ${cajas.toLocaleString()}
━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  }

  function buildPickingHandoverText(records, filters) {
    const cajas = Math.round(records.reduce((a, b) => a + b.cantidad, 0));
    const users = new Set(records.map(r => r.usuario).filter(Boolean)).size;
    const fechaStr = filters.dateFrom
      ? (filters.dateFrom === filters.dateTo ? filters.dateFrom : `${filters.dateFrom} a ${filters.dateTo}`)
      : 'Jornada Actual';
    const turnoStr = filters.shift !== 'ALL' ? filters.shift : 'Todos los turnos';
    const crewStr = filters.crew !== 'ALL' ? `Tripulación ${filters.crew}` : 'Todas las tripulaciones';

    return `━━━━━━━━━━━━━━━━━━━━━━━━━━━
📦 TRAXIÓN | ENTREGA DE TURNO - PRODUCTIVIDAD PICKING
Norma: TSE-09-SIGEO-PR | Ref: F. Movimiento
Fecha: ${fechaStr} | Turno: ${turnoStr} | Cuadrilla: ${crewStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
📑 RECOLECCIONES PICKING: ${records.length.toLocaleString()}
 • Cajas Recolectadas: ${cajas.toLocaleString()}
 • Pickers Activos: ${users}
━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  }

  function exportMejoresToExcel(summary) {
    if (!summary || (!summary.totalOps && !summary.topForklift.length && !summary.topPickers.length)) {
      return { ok: false, message: 'No hay datos consolidados para exportar.' };
    }
    const empName = (id) => (window.TraxionDirectory ? window.TraxionDirectory.getName(id) : id);
    const wb = XLSX.utils.book_new();

    const crewRows = summary.crewRanking.map((c, idx) => {
      const row = {
        'Posición': idx + 1,
        'Tripulación': `Tripulación ${c.crew}`,
        'Cargas': c.cargas,
        'Descargas': c.descargas,
        'Movs Montacarguista': c.movs
      };
      if (summary.pickingUnlocked) row['Picking'] = c.picking;
      row['Total Operaciones'] = c.totalOps;
      row['Cajas Movidas'] = Math.round(c.cajas);
      return row;
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(crewRows), 'Mejor_Tripulacion');

    const forkRows = summary.topForklift.map((u, idx) => ({
      'Top': idx + 1,
      'Usuario': u.u,
      'Nombre': empName(u.u),
      'Turno': u.topShift,
      'Precargas': u.p999,
      'Cargas': u.s401,
      'Total Movimientos': u.total,
      'Pallets Únicos': u.pallets.size,
      'Cajas Movidas': Math.round(u.cajas)
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(forkRows), 'Top10_Montacarguistas');

    if (summary.pickingUnlocked) {
      const pickRows = summary.topPickers.map((p, idx) => ({
        'Top': idx + 1,
        'Usuario': p.u,
        'Nombre': empName(p.u),
        'Turno': p.topShift,
        'Recolecciones': p.movs,
        'Cajas Recolectadas': Math.round(p.cajas),
        'SKUs Únicos': p.skus.size,
        'Prom. Cajas/Mov': p.movs ? Math.round((p.cajas / p.movs) * 10) / 10 : 0
      }));
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(pickRows), 'Top10_Pickers');
    }

    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
    XLSX.writeFile(wb, `TRAXION_Mejores_del_Mes_${stamp}.xlsx`);
    return { ok: true };
  }

  function buildMejoresHandoverText(summary, filters) {
    const empName = (id) => (window.TraxionDirectory ? window.TraxionDirectory.getName(id) : id);
    const fechaStr = filters.dateFrom
      ? (filters.dateFrom === filters.dateTo ? filters.dateFrom : `${filters.dateFrom} a ${filters.dateTo}`)
      : 'Periodo Completo';
    const bestFork = summary.topForklift[0];
    const bestPick = summary.topPickers[0];

    const pickLineCrew = summary.pickingUnlocked
      ? `\n📦 MEJOR PICKING: ${summary.bestCrewPicking ? `Tripulación ${summary.bestCrewPicking.crew} (${summary.bestCrewPicking.picking.toLocaleString()} recolecciones)` : 'Sin datos'}`
      : '';
    const pickLineTop = summary.pickingUnlocked
      ? `\n🥇 #1 PICKER: ${bestPick ? `${empName(bestPick.u)} (${bestPick.u}) — ${bestPick.movs.toLocaleString()} recolecciones` : 'Sin datos'}`
      : '';

    return `━━━━━━━━━━━━━━━━━━━━━━━━━━━
🏆 TRAXIÓN | CUADRO DE HONOR - MEJORES DEL MES
Periodo: ${fechaStr}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚛 MÁS CARGAS: ${summary.bestCrewCargas ? `Tripulación ${summary.bestCrewCargas.crew} (${summary.bestCrewCargas.cargas.toLocaleString()} embarques)` : 'Sin datos'}
📥 MÁS DESCARGAS: ${summary.bestCrewDescargas ? `Tripulación ${summary.bestCrewDescargas.crew} (${summary.bestCrewDescargas.descargas.toLocaleString()} descargas)` : 'Sin datos'}
🏗️ MÁS MOVS SIN PICKING: ${summary.bestCrewMovs ? `Tripulación ${summary.bestCrewMovs.crew} — ${summary.bestCrewMovs.movs.toLocaleString()} movs` : 'Sin datos'}${pickLineCrew}
━━━━━━━━━━━━━━━━━━━━━━━━━━━
🥇 #1 MONTACARGUISTA: ${bestFork ? `${empName(bestFork.u)} (${bestFork.u}) — ${bestFork.total.toLocaleString()} movs` : 'Sin datos'}${pickLineTop}
━━━━━━━━━━━━━━━━━━━━━━━━━━━`;
  }

  return {
    exportWmsToExcel,
    exportDescargasToExcel,
    exportMovimientosToExcel,
    exportPickingToExcel,
    exportMejoresToExcel,
    buildHandoverText,
    buildDescargasHandoverText,
    buildMovimientosHandoverText,
    buildPickingHandoverText,
    buildMejoresHandoverText
  };
})();
