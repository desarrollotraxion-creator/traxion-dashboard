/* =========================================================
   GENERADOR DE DATOS DEMO REALISTAS (TRAXIÓN MX12)
   ========================================================= */

window.TraxionDemo = (function () {
  const S = window.TraxionSIGEO;

  function generateDemoState() {
    const dates = [
      '2026-11-24', '2026-11-25', '2026-11-26',
      '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30'
    ];
    const shifts = [
      { key: 'T1', name: 'Turno 1 (06:00 - 14:00)', hour: '10:30:00' },
      { key: 'T2', name: 'Turno 2 (14:00 - 22:00)', hour: '17:45:00' },
      { key: 'T3', name: 'Turno 3 (22:00 - 06:00)', hour: '02:15:00' }
    ];

    const employeeCatalog = {
      'TT101': { nombre: 'Carlos Mendoza Ríos', puesto: 'Picker Senior', tripulacionOficial: 'A', id: '101' },
      'TT102': { nombre: 'Andrea López Vega', puesto: 'Picker', tripulacionOficial: 'A', id: '102' },
      'TT103': { nombre: 'Miguel Ángel Torres', puesto: 'Picker', tripulacionOficial: 'B', id: '103' },
      'TT104': { nombre: 'Sofía Ramírez Cruz', puesto: 'Picker Senior', tripulacionOficial: 'B', id: '104' },
      'TT105': { nombre: 'Jorge Hernández Gil', puesto: 'Picker', tripulacionOficial: 'C', id: '105' },
      'TT106': { nombre: 'Valeria Díaz Soto', puesto: 'Picker', tripulacionOficial: 'C', id: '106' },
      'TT107': { nombre: 'Ricardo Navarro Peña', puesto: 'Picker', tripulacionOficial: 'D', id: '107' },
      'TT108': { nombre: 'Fernanda Castro Ruiz', puesto: 'Picker Senior', tripulacionOficial: 'D', id: '108' },
      'MC201': { nombre: 'Luis Fernando Ortiz', puesto: 'Montacarguista', tripulacionOficial: 'A', id: '201' },
      'MC202': { nombre: 'Héctor Guzmán León', puesto: 'Montacarguista', tripulacionOficial: 'B', id: '202' },
      'MC203': { nombre: 'Diego Morales Silva', puesto: 'Montacarguista', tripulacionOficial: 'C', id: '203' },
      'MC204': { nombre: 'Raúl Vázquez Mora', puesto: 'Montacarguista', tripulacionOficial: 'D', id: '204' }
    };

    const embarquesWmsRecords = [];
    const distPool = ['CPL', 'CPL', 'CPL', 'CPL', 'WAL', 'WAL', 'KGS'];
    let embSeq = 700188500;

    dates.forEach((d, di) => {
      shifts.forEach((sh, si) => {
        const crew = S.getCrewForDateAndShift(d, sh.key);
        const count = 6 + ((di + si) % 5);
        for (let k = 0; k < count; k++) {
          embSeq++;
          const distCode = distPool[(di + si + k) % distPool.length];
          const noEmbarque = distCode === 'WAL' ? `0000013${100 + k}` : (distCode === 'KGS' ? `${4915 + k}` : `${embSeq}`);
          const piezas = distCode === 'KGS' ? 80 + (k * 24) : (distCode === 'WAL' ? 450 + k * 140 : 1850 + k * 210);
          const contenedores = distCode === 'KGS' ? piezas : 0;
          const peso = Math.round(piezas * (distCode === 'CPL' ? 11.4 : 4.2));
          const cycleMinutes = 140 + ((k * 37 + si * 25) % 420);
          const tipoMeta = S.WMS_TIPO_META[distCode];

          embarquesWmsRecords.push({
            noEmbarque,
            distCode,
            tipoLabel: tipoMeta.label,
            tipoShort: tipoMeta.short,
            tipoRuta: 'DI',
            tipoViaje: 'NM',
            fAlta: `${d} 08:00:00`,
            fCita: distCode === 'WAL' ? `${d} 09:00:00` : '',
            fPreEmb: `${d} 09:15:00`,
            fConf: `${d} ${sh.hour}`,
            opDate: d,
            shiftKey: sh.key,
            shiftName: sh.name,
            crew,
            cycleMinutes,
            peso,
            volumen: peso * 18500,
            piezas,
            contenedores
          });
        }
      });
    });

    const traficoRecords = [];
    const tiposPatio = ['Cargas', 'Cargas', 'Descargas', 'Intras', 'Exportaciones'];
    const carriers = ['TRAXION DEDICADO', 'LIPU LOGISTICS', 'TRANSPORTES MYM', 'AUTO EXPRESS NORTE'];
    let shipSeq = 910450;

    dates.forEach((d, di) => {
      shifts.forEach((sh, si) => {
        const crew = S.getCrewForDateAndShift(d, sh.key);
        for (let k = 0; k < 5; k++) {
          shipSeq++;
          const tipo = tiposPatio[(di + si + k) % tiposPatio.length];
          const dur = 52 + ((di * 13 + k * 19) % 95);
          traficoRecords.push({
            shipment: `SH-${shipSeq}`,
            tipo,
            carrier: carriers[(di + k) % carriers.length],
            isCargaTotal: tipo !== 'Descargas',
            checkInStr: `${d} 08:10:00`,
            endStr: `${d} ${sh.hour}`,
            shiftName: sh.name,
            shiftKey: sh.key,
            crew,
            opDate: d,
            durationMinutes: dur
          });
        }
      });
    });

    const montacargasRecords = [];
    const mcUsers = ['MC201', 'MC202', 'MC203', 'MC204'];
    dates.forEach((d, di) => {
      shifts.forEach((sh, si) => {
        const crew = S.getCrewForDateAndShift(d, sh.key);
        mcUsers.forEach((u, ui) => {
          const movs = 14 + ((di + si + ui) % 12);
          for (let m = 0; m < movs; m++) {
            montacargasRecords.push({
              user: u,
              categoria: m % 3 === 0 ? 'PRECARGA' : 'CARGA',
              tipoMovRaw: m % 3 === 0 ? 'VERIFICA PALLET' : 'SURTIDO DIRIGIDO',
              fMovStr: `${d} ${sh.hour}`,
              opDate: d,
              shiftKey: sh.key,
              shiftName: sh.name,
              crew
            });
          }
        });
      });
    });

    const pickingTasks = [];
    const pickers = ['TT101', 'TT102', 'TT103', 'TT104', 'TT105', 'TT106', 'TT107', 'TT108'];
    let tareaSeq = 400100;
    dates.forEach((d, di) => {
      shifts.forEach((sh, si) => {
        const crew = S.getCrewForDateAndShift(d, sh.key);
        const shiftPickers = pickers.slice(si * 2, si * 2 + 4);
        shiftPickers.forEach((u, ui) => {
          const numTareas = 12 + ((di + ui) % 6);
          const targetBoxes = (ui % 3 === 0) ? 780 : 1040;
          const boxesPerTask = Math.round(targetBoxes / numTareas);
          for (let t = 0; t < numTareas; t++) {
            tareaSeq++;
            const gap = (t === 6 && ui === 1) ? 85 : 3;
            pickingTasks.push({
              tarea: `TAR-${tareaSeq}`,
              user: u,
              estatus: 'FI',
              cajasPed: boxesPerTask + 2,
              cajasSur: boxesPerTask,
              dtIniMs: Date.now(),
              dtFinMs: Date.now() + 8 * 60000,
              shiftName: sh.name,
              shiftKey: sh.key,
              opDate: d,
              crew,
              durMin: 11,
              gapMin: gap,
              esTiempoMuerto: gap >= 15
            });
          }
        });
      });
    });

    return {
      embarquesWmsRecords,
      traficoRecords,
      montacargasRecords,
      pickingTasks,
      employeeCatalog,
      meta: {
        wmsFile: 'Demo_Embarques_WMS.csv (corregido)',
        wmsShifted: true,
        traficoTypes: { Cargas: 42, Descargas: 21, Intras: 21, Exportaciones: 21 },
        mcFile: 'Demo_Montacargas_WMS.csv',
        pickingFile: 'Demo_Picking_Tareas.csv',
        asistenciaFile: 'Demo_Plantilla.xlsx (12 colab)',
        isDemo: true
      }
    };
  }

  return { generateDemoState };
})();
