/* =========================================================
   MOTOR SIGEO - ROL DE TURNOS 24 DÍAS Y UTILIDADES
   Norma: TSE-09-SIGEO-PR
   ========================================================= */

window.TraxionSIGEO = (function () {
  const CYCLE_LENGTH = 24;
  const CYCLE_T1 = ['C','C','C','C','C','C', 'A','A','A','A','A','A', 'B','B','B','B','B','B', 'D','D','D','D','D','D'];
  const CYCLE_T2 = ['A','A','A','A', 'B','B','B','B','B','B', 'D','D','D','D','D','D', 'C','C','C','C','C','C', 'A','A'];
  const CYCLE_T3 = ['B','B', 'D','D','D','D','D','D', 'C','C','C','C','C','C', 'A','A','A','A','A','A', 'B','B','B','B'];
  const BASE_DATE_UTC = Date.UTC(2026, 8, 1); // 1 Septiembre 2026

  const CREW_META = {
    A: { name: 'Tripulación A', colorName: 'Amarillo', hex: '#D97706', chipClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' },
    B: { name: 'Tripulación B', colorName: 'Verde', hex: '#059669', chipClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' },
    C: { name: 'Tripulación C', colorName: 'Azul', hex: '#0284C7', chipClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30' },
    D: { name: 'Tripulación D', colorName: 'Rojo', hex: '#DC2626', chipClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30' }
  };

  const WMS_TIPO_META = {
    CPL: { label: 'Viaje Normal', short: 'Normal', hex: '#0284C7', chipClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30' },
    WAL: { label: 'Traspaso', short: 'Traspaso', hex: '#D97706', chipClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' },
    KGS: { label: 'Viaje Especial', short: 'Especial', hex: '#7C3AED', chipClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30' }
  };

  const DESCARGA_TIPO_META = {
    '01': { label: 'RECIBO MAQUILADORES', short: 'Recibo Maquiladores', hex: '#0284C7', chipClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30' },
    '02': { label: 'RECHAZO', short: 'Rechazo', hex: '#DC2626', chipClass: 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30' },
    '54': { label: 'RECIBO X AJUSTE DE INVENTARIO', short: 'Ajuste Inventario', hex: '#D97706', chipClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' },
    'PL': { label: 'RECEPCIÓN DESADV', short: 'Recepción DESADV', hex: '#059669', chipClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' },
    'IT': { label: 'INTRACOMPANY', short: 'Intracompany', hex: '#7C3AED', chipClass: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30' }
  };

  const MOV_TIPO_META = {
    '999': { label: 'Precargas', short: 'Precargas', hex: '#D97706', chipClass: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30' },
    '401': { label: 'Cargas', short: 'Cargas', hex: '#0284C7', chipClass: 'bg-sky-500/15 text-sky-600 dark:text-sky-400 border border-sky-500/30' },
    '651': { label: 'Recolección Picking', short: 'Picking', hex: '#059669', chipClass: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30' }
  };

  function getCrewForDateAndShift(opDateStr, shiftKey) {
    if (!opDateStr || !shiftKey) return 'N/A';
    const parts = opDateStr.split('-');
    if (parts.length < 3) return 'N/A';
    const y = parseInt(parts[0], 10);
    const m = parseInt(parts[1], 10) - 1;
    const d = parseInt(parts[2], 10);
    const dateUtc = Date.UTC(y, m, d);
    const diffDays = Math.floor((dateUtc - BASE_DATE_UTC) / (1000 * 60 * 60 * 24));
    const cycleIdx = ((diffDays % CYCLE_LENGTH) + CYCLE_LENGTH) % CYCLE_LENGTH;

    if (shiftKey === 'T1') return CYCLE_T1[cycleIdx];
    if (shiftKey === 'T2') return CYCLE_T2[cycleIdx];
    if (shiftKey === 'T3') return CYCLE_T3[cycleIdx];
    return 'N/A';
  }

  function parseFlexibleDate(dateStr, timeStr) {
    if (!dateStr) return null;
    dateStr = String(dateStr).trim();
    timeStr = timeStr ? String(timeStr).trim() : '00:00:00';

    if (dateStr.includes(' ')) {
      const p = dateStr.split(' ');
      dateStr = p[0];
      if (!timeStr || timeStr === '00:00:00') timeStr = p[1] || '00:00:00';
    }

    let y, m, d;
    if (dateStr.includes('/')) {
      const parts = dateStr.split('/');
      if (parts.length >= 3) {
        if (parts[0].length === 4) {
          y = parseInt(parts[0], 10); m = parseInt(parts[1], 10); d = parseInt(parts[2], 10);
        } else {
          d = parseInt(parts[0], 10); m = parseInt(parts[1], 10); y = parseInt(parts[2], 10);
        }
      }
    } else if (dateStr.includes('-')) {
      const parts = dateStr.split('-');
      if (parts.length >= 3) {
        if (parts[0].length === 4) {
          y = parseInt(parts[0], 10); m = parseInt(parts[1], 10); d = parseInt(parts[2], 10);
        } else {
          d = parseInt(parts[0], 10); m = parseInt(parts[1], 10); y = parseInt(parts[2], 10);
        }
      }
    }

    if (!y || !m || !d) return null;
    let hh = 0, mm = 0, ss = 0;
    if (timeStr) {
      const tp = timeStr.split(':');
      hh = parseInt(tp[0] || '0', 10);
      mm = parseInt(tp[1] || '0', 10);
      ss = parseInt(tp[2] || '0', 10);
    }

    const dt = new Date(y, m - 1, d, hh, mm, ss);
    return isNaN(dt.getTime()) ? null : dt;
  }

  function determineShiftAndOpDate(endDateStr, endTimeStr) {
    const dt = parseFlexibleDate(endDateStr, endTimeStr);
    if (!dt) return { shiftName: 'No identificado', shiftKey: 'T1', opDate: '', dtEnd: null };

    const decHour = dt.getHours() + dt.getMinutes() / 60.0;
    let shiftName = '';
    let shiftKey = '';
    const opDate = new Date(dt.getTime());

    if (decHour >= 6.0 && decHour < 14.0) {
      shiftName = 'Turno 1 (06:00 - 14:00)';
      shiftKey = 'T1';
    } else if (decHour >= 14.0 && decHour < 22.0) {
      shiftName = 'Turno 2 (14:00 - 22:00)';
      shiftKey = 'T2';
    } else {
      shiftName = 'Turno 3 (22:00 - 06:00)';
      shiftKey = 'T3';
      if (decHour < 6.0) opDate.setDate(opDate.getDate() - 1);
    }

    const yyyy = opDate.getFullYear();
    const mm = String(opDate.getMonth() + 1).padStart(2, '0');
    const dd = String(opDate.getDate()).padStart(2, '0');
    return { shiftName, shiftKey, opDate: `${yyyy}-${mm}-${dd}`, dtEnd: dt };
  }

  function formatMinutes(mins) {
    if (isNaN(mins) || mins <= 0) return '0h 00m';
    const h = Math.floor(mins / 60);
    const m = Math.round(mins % 60);
    return `${h}h ${String(m).padStart(2, '0')}m`;
  }

  function crewBadge(crew) {
    const meta = CREW_META[crew];
    if (!meta) return `<span class="chip bg-slate-500/15 text-slate-500">${crew || 'N/A'}</span>`;
    return `<span class="chip ${meta.chipClass}">${meta.name}</span>`;
  }

  function shiftBadge(shiftKey) {
    const styles = {
      T1: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30',
      T2: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/30',
      T3: 'bg-violet-500/15 text-violet-600 dark:text-violet-400 border border-violet-500/30'
    };
    return `<span class="chip ${styles[shiftKey] || 'bg-slate-500/15 text-slate-500'}">${shiftKey}</span>`;
  }

  function wmsTipoBadge(distCode) {
    const meta = WMS_TIPO_META[distCode] || { label: distCode || 'Otro', chipClass: 'bg-slate-500/15 text-slate-500' };
    return `<span class="chip ${meta.chipClass}">${meta.label}</span>`;
  }

  function descargaTipoBadge(code) {
    const key = String(code || '').trim().toUpperCase();
    const meta = DESCARGA_TIPO_META[key] || { label: key || 'Otro', chipClass: 'bg-slate-500/15 text-slate-500' };
    return `<span class="chip ${meta.chipClass}">${meta.label}</span>`;
  }

  function movTipoBadge(code) {
    const key = String(code || '').trim();
    const meta = MOV_TIPO_META[key] || { label: key || 'Otro', chipClass: 'bg-slate-500/15 text-slate-500' };
    return `<span class="chip ${meta.chipClass}">${meta.label}</span>`;
  }

  return {
    CREW_META,
    WMS_TIPO_META,
    DESCARGA_TIPO_META,
    MOV_TIPO_META,
    getCrewForDateAndShift,
    parseFlexibleDate,
    determineShiftAndOpDate,
    formatMinutes,
    crewBadge,
    shiftBadge,
    wmsTipoBadge,
    descargaTipoBadge,
    movTipoBadge
  };
})();
