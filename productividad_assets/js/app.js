/* =========================================================
   TRAXIÓN CONTROL TOWER - CONTROLADOR PRINCIPAL
   Módulos: Cargas / Embarques WMS & Descargas WMS
   ========================================================= */

(function () {
  const S = window.TraxionSIGEO;
  const DB = window.TraxionStorage;
  const DIR = window.TraxionDirectory;
  const P = window.TraxionParsers;
  const E = window.TraxionExport;

  const STORAGE_KEY_CARGAS = 'traxion_cargas_wms_v1';
  const STORAGE_KEY_DESCARGAS = 'traxion_descargas_wms_v1';
  const STORAGE_KEY_MOVIMIENTOS = 'traxion_movimientos_wms_v1';
  const STORAGE_KEY_PICKING = 'traxion_picking_wms_v1';
  const STORAGE_KEY_DIRECTORY = 'traxion_ct_directory_v1';
  const STORAGE_KEY_THEME = 'traxion_ct_theme_v1';

  function formatUserCell(rawId) {
    if (!DIR) return `<span class="font-mono-num font-bold">${rawId || '-'}</span>`;
    const info = DIR.resolve(rawId);
    if (!info.found) return `<span class="font-mono-num font-bold">${info.id}</span>`;
    const sub = info.puesto ? `${info.id} · ${info.puesto}` : info.id;
    return `<div class="font-semibold text-[var(--text-primary)] leading-tight">${info.nombre}</div><div class="text-[10px] font-mono-num text-[var(--text-muted)]">${sub}</div>`;
  }

  function shortChartLabel(rawId) {
    const name = DIR ? DIR.getName(rawId) : rawId;
    if (!name) return '-';
    return name.length > 22 ? name.slice(0, 21) + '…' : name;
  }

  function updateAttendanceBadge() {
    const badge = document.getElementById('attendance-count-badge');
    if (badge && DIR) badge.textContent = DIR.getUniqueCount();
  }

  function getSortedCrews(data) {
    return ['A', 'B', 'C', 'D'].sort((a, b) => {
      const ca = data.filter(r => r.crew === a).length;
      const cb = data.filter(r => r.crew === b).length;
      return cb - ca;
    });
  }

  // Plugin global de Chart.js para resaltar Totales y Subtotales en todas las gráficas
  if (window.Chart) {
    window.Chart.register({
      id: 'traxionDataLabels',
      afterDatasetsDraw(chart) {
        const { ctx, config, data } = chart;
        if (!data || !data.datasets || !data.datasets.length) return;
        const isDark = document.documentElement.classList.contains('dark');
        const totalTextColor = isDark ? '#F8FAFC' : '#0F172A';
        const subTextColor = isDark ? '#CBD5E1' : '#475569';

        ctx.save();

        if (config.type === 'doughnut' || config.type === 'pie') {
          const meta = chart.getDatasetMeta(0);
          const vals = data.datasets[0].data || [];
          const grandTotal = vals.reduce((a, b) => a + (Number(b) || 0), 0);

          // Subtotales sobre cada rebanada
          meta.data.forEach((arc, i) => {
            const v = Number(vals[i]) || 0;
            if (v <= 0 || !chart.getDataVisibility(i)) return;
            const angle = arc.endAngle - arc.startAngle;
            if (angle < 0.28) return;
            const pos = arc.tooltipPosition();
            ctx.font = '700 11px Inter, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = 'rgba(0,0,0,0.45)';
            ctx.fillText(v.toLocaleString(), pos.x + 1, pos.y + 1);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(v.toLocaleString(), pos.x, pos.y);
          });

          // Total en el centro del doughnut
          if (config.type === 'doughnut' && meta.data.length) {
            const firstArc = meta.data[0];
            const cx = firstArc.x;
            const cy = firstArc.y;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = '800 18px "JetBrains Mono", monospace';
            ctx.fillStyle = totalTextColor;
            ctx.fillText(grandTotal.toLocaleString(), cx, cy - 6);
            ctx.font = '700 9px Inter, sans-serif';
            ctx.fillStyle = subTextColor;
            ctx.fillText('TOTAL', cx, cy + 12);
          }
          ctx.restore();
          return;
        }

        if (config.type !== 'bar') {
          ctx.restore();
          return;
        }

        const isHorizontal = config.options?.indexAxis === 'y';
        const isStacked = Boolean(config.options?.scales?.x?.stacked || config.options?.scales?.y?.stacked);
        const labelCount = (data.labels || []).length;

        // Dibujar subtotales por barra o dentro de cada segmento apilado
        data.datasets.forEach((ds, dsIdx) => {
          const meta = chart.getDatasetMeta(dsIdx);
          if (!meta || meta.hidden) return;
          meta.data.forEach((bar, i) => {
            const val = Number(ds.data[i]) || 0;
            if (val <= 0) return;

            if (isStacked) {
              const segSize = isHorizontal ? Math.abs(bar.x - bar.base) : Math.abs(bar.base - bar.y);
              if (segSize < (isHorizontal ? 28 : 16)) return;
              const cx = isHorizontal ? (bar.base + bar.x) / 2 : bar.x;
              const cy = isHorizontal ? bar.y : (bar.base + bar.y) / 2;
              ctx.font = '700 10px "JetBrains Mono", monospace';
              ctx.textAlign = 'center';
              ctx.textBaseline = 'middle';
              ctx.fillStyle = 'rgba(0,0,0,0.45)';
              ctx.fillText(val.toLocaleString(), cx + 1, cy + 1);
              ctx.fillStyle = '#FFFFFF';
              ctx.fillText(val.toLocaleString(), cx, cy);
            } else {
              // Barra individual (agrupada o serie única): resaltar valor arriba/derecha
              ctx.font = '700 10px "JetBrains Mono", monospace';
              ctx.fillStyle = totalTextColor;
              if (isHorizontal) {
                ctx.textAlign = 'left';
                ctx.textBaseline = 'middle';
                ctx.fillText(val.toLocaleString(), bar.x + 5, bar.y);
              } else {
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(val.toLocaleString(), bar.x, bar.y - 4);
              }
            }
          });
        });

        // Dibujar TOTAL destacado al final de cada barra apilada
        if (isStacked) {
          for (let i = 0; i < labelCount; i++) {
            let sum = 0;
            let tipBar = null;
            data.datasets.forEach((ds, dsIdx) => {
              const meta = chart.getDatasetMeta(dsIdx);
              if (!meta || meta.hidden) return;
              const v = Number(ds.data[i]) || 0;
              sum += v;
              const bar = meta.data[i];
              if (bar && v > 0) tipBar = bar;
            });
            if (sum <= 0 || !tipBar) continue;
            ctx.font = '800 11px "JetBrains Mono", monospace';
            ctx.fillStyle = isDark ? '#C0D838' : '#0F172A';
            if (isHorizontal) {
              ctx.textAlign = 'left';
              ctx.textBaseline = 'middle';
              ctx.fillText(sum.toLocaleString(), tipBar.x + 6, tipBar.y);
            } else {
              ctx.textAlign = 'center';
              ctx.textBaseline = 'bottom';
              ctx.fillText(sum.toLocaleString(), tipBar.x, tipBar.y - 5);
            }
          }
        }

        ctx.restore();
      }
    });
  }

  const state = {
    theme: 'dark',
    sidebarCollapsed: false,
    pickingUnlocked: false,
    activeView: 'cargas',
    filters: {
      crew: 'ALL',
      shift: 'ALL',
      dateFrom: '',
      dateTo: '',
      search: '',
      wmsTipo: 'ALL',
      descargaTipo: 'ALL',
      movTipo: 'ALL'
    },
    records: [],
    meta: {
      fileName: null,
      shifted: false
    },
    descargasRecords: [],
    descargasMeta: {
      fileName: null
    },
    movimientosRecords: [],
    movimientosMeta: {
      fileName: null
    },
    pickingRecords: [],
    pickingMeta: {
      fileName: null
    }
  };

  const charts = {};

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function destroyAllCharts() {
    Object.keys(charts).forEach(destroyChart);
  }

  function showToast(msg) {
    const container = document.getElementById('toast-container');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast-item px-4 py-3 rounded-xl text-xs font-semibold flex items-center gap-2.5';
    el.innerHTML = `<span class="text-[#C0D838]">⚡</span><span>${msg}</span>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s ease';
      setTimeout(() => el.remove(), 250);
    }, 3400);
  }

  async function saveModuleToStorage(view) {
    if (view === 'cargas') {
      await DB.set(STORAGE_KEY_CARGAS, { records: state.records, meta: state.meta });
    } else if (view === 'descargas') {
      await DB.set(STORAGE_KEY_DESCARGAS, { records: state.descargasRecords, meta: state.descargasMeta });
    } else if (view === 'movimientos') {
      await DB.set(STORAGE_KEY_MOVIMIENTOS, { records: state.movimientosRecords, meta: state.movimientosMeta });
    } else if (view === 'picking') {
      await DB.set(STORAGE_KEY_PICKING, { records: state.pickingRecords, meta: state.pickingMeta });
    }
  }

  async function loadDatasetWithMigration(key) {
    let data = await DB.get(key);
    if (!data) {
      try {
        const raw = localStorage.getItem(key);
        if (raw) {
          data = JSON.parse(raw);
          await DB.set(key, data);
          localStorage.removeItem(key);
        }
      } catch (err) {}
    }
    return data;
  }

  async function loadFromStorage() {
    const cargas = await loadDatasetWithMigration(STORAGE_KEY_CARGAS);
    if (cargas && Array.isArray(cargas.records)) {
      state.records = cargas.records;
      state.meta = cargas.meta || { fileName: null, shifted: false };
    }

    const desc = await loadDatasetWithMigration(STORAGE_KEY_DESCARGAS);
    if (desc && Array.isArray(desc.records)) {
      state.descargasRecords = desc.records;
      state.descargasMeta = desc.meta || { fileName: null };
    }

    const mov = await loadDatasetWithMigration(STORAGE_KEY_MOVIMIENTOS);
    if (mov && Array.isArray(mov.records)) {
      state.movimientosRecords = mov.records;
      state.movimientosMeta = mov.meta || { fileName: null };
    }

    const pick = await loadDatasetWithMigration(STORAGE_KEY_PICKING);
    if (pick && Array.isArray(pick.records)) {
      state.pickingRecords = pick.records;
      state.pickingMeta = pick.meta || { fileName: null };
    }

    if (DIR) {
      const savedDir = await DB.get(STORAGE_KEY_DIRECTORY);
      if (savedDir) DIR.setMap(savedDir);
      updateAttendanceBadge();
    }

    syncDateBounds(true);
  }

  function applyTheme(theme) {
    state.theme = theme;
    const html = document.documentElement;
    if (theme === 'dark') html.classList.add('dark');
    else html.classList.remove('dark');
    localStorage.setItem(STORAGE_KEY_THEME, theme);

    const icon = document.getElementById('theme-toggle-icon');
    const label = document.getElementById('theme-toggle-label');
    if (icon && label) {
      icon.setAttribute('data-lucide', theme === 'dark' ? 'sun' : 'moon');
      label.textContent = theme === 'dark' ? 'Modo Claro' : 'Modo Oscuro';
      if (window.lucide) window.lucide.createIcons();
    }
    render();
  }

  function getActiveRecordsSource() {
    if (state.activeView === 'descargas') return state.descargasRecords;
    if (state.activeView === 'movimientos') return state.movimientosRecords;
    if (state.activeView === 'picking') return state.pickingRecords;
    if (state.activeView === 'mejores') {
      return [...state.records, ...state.descargasRecords, ...state.movimientosRecords, ...state.pickingRecords];
    }
    return state.records;
  }

  function syncDateBounds(onlyIfEmpty = false) {
    const src = getActiveRecordsSource();
    const dates = src.map(r => r.opDate).filter(Boolean).sort();
    if (!dates.length) {
      if (!onlyIfEmpty) {
        state.filters.dateFrom = '';
        state.filters.dateTo = '';
        const fromEl = document.getElementById('global-date-from');
        const toEl = document.getElementById('global-date-to');
        if (fromEl) fromEl.value = '';
        if (toEl) toEl.value = '';
      }
      return;
    }
    if (!onlyIfEmpty || !state.filters.dateFrom) state.filters.dateFrom = dates[0];
    if (!onlyIfEmpty || !state.filters.dateTo) state.filters.dateTo = dates[dates.length - 1];

    const fromEl = document.getElementById('global-date-from');
    const toEl = document.getElementById('global-date-to');
    if (fromEl) fromEl.value = state.filters.dateFrom;
    if (toEl) toEl.value = state.filters.dateTo;
  }

  function getFilteredCargas() {
    const { crew, shift, dateFrom, dateTo, search, wmsTipo } = state.filters;
    const q = search.trim().toUpperCase();

    return state.records.filter(r => {
      if (crew !== 'ALL' && r.crew !== crew) return false;
      if (shift !== 'ALL' && r.shiftKey !== shift) return false;
      if (wmsTipo !== 'ALL' && r.distCode !== wmsTipo) return false;
      if (dateFrom && r.opDate && r.opDate < dateFrom) return false;
      if (dateTo && r.opDate && r.opDate > dateTo) return false;
      if (q && !r.noEmbarque.toUpperCase().includes(q) && !r.tipoLabel.toUpperCase().includes(q)) return false;
      return true;
    });
  }

  function getFilteredDescargas() {
    const { crew, shift, dateFrom, dateTo, search, descargaTipo } = state.filters;
    const q = search.trim().toUpperCase();

    return state.descargasRecords.filter(r => {
      if (crew !== 'ALL' && r.crew !== crew) return false;
      if (shift !== 'ALL' && r.shiftKey !== shift) return false;
      if (descargaTipo !== 'ALL' && r.tipoCode !== descargaTipo) return false;
      if (dateFrom && r.opDate && r.opDate < dateFrom) return false;
      if (dateTo && r.opDate && r.opDate > dateTo) return false;
      if (q) {
        const hay = `${r.noEmbarque} ${r.tipoLabel} ${r.proveedor} ${r.lineaTransporte} ${r.cortina} ${r.operador}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getFilteredMovimientos() {
    const { crew, shift, dateFrom, dateTo, search, movTipo } = state.filters;
    const q = search.trim().toUpperCase();

    return state.movimientosRecords.filter(r => {
      if (crew !== 'ALL' && r.crew !== crew) return false;
      if (shift !== 'ALL' && r.shiftKey !== shift) return false;
      if (movTipo !== 'ALL' && r.concepto !== movTipo) return false;
      if (dateFrom && r.opDate && r.opDate < dateFrom) return false;
      if (dateTo && r.opDate && r.opDate > dateTo) return false;
      if (q) {
        const empName = DIR ? DIR.getName(r.usuario) : '';
        const hay = `${r.usuario} ${empName} ${r.noPallet} ${r.lpn} ${r.sku} ${r.ubicacion} ${r.referencia} ${r.folio}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function getFilteredPicking() {
    const { crew, shift, dateFrom, dateTo, search } = state.filters;
    const q = search.trim().toUpperCase();

    return state.pickingRecords.filter(r => {
      if (crew !== 'ALL' && r.crew !== crew) return false;
      if (shift !== 'ALL' && r.shiftKey !== shift) return false;
      if (dateFrom && r.opDate && r.opDate < dateFrom) return false;
      if (dateTo && r.opDate && r.opDate > dateTo) return false;
      if (q) {
        const empName = DIR ? DIR.getName(r.usuario) : '';
        const hay = `${r.usuario} ${empName} ${r.noPallet} ${r.lpn} ${r.sku} ${r.ubicacion} ${r.referencia} ${r.descripcion}`.toUpperCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function syncPickingVisibility() {
    const pickNav = document.querySelector('[data-nav-view="picking"]');
    if (pickNav) {
      pickNav.classList.toggle('hidden', !state.pickingUnlocked);
      pickNav.style.display = state.pickingUnlocked ? '' : 'none';
    }
  }

  function setActiveView(view) {
    if (!['cargas', 'descargas', 'movimientos', 'picking', 'mejores'].includes(view)) return;
    if (view === 'picking' && !state.pickingUnlocked) return;
    state.activeView = view;
    document.querySelectorAll('[data-nav-view]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-nav-view') === view);
    });
    state.filters.dateFrom = '';
    state.filters.dateTo = '';
    syncDateBounds(false);
    render();
  }

  function updateHeaderUI() {
    const titleEl = document.getElementById('header-title');
    const subEl = document.getElementById('header-subtitle');
    const statusEl = document.getElementById('header-data-status');

    if (state.activeView === 'descargas') {
      if (titleEl) titleEl.textContent = 'Módulo de Descargas WMS';
      if (subEl) subEl.textContent = '01 Recibo Maquiladores • 02 Rechazo • 54 Ajuste Inv. • PL DESADV • IT Intracompany • Ref: F. Confirmación';
      if (statusEl) {
        statusEl.innerHTML = state.descargasRecords.length
          ? `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${state.descargasRecords.length.toLocaleString()} descargas</span>`
          : '<span class="w-2 h-2 rounded-full bg-slate-400"></span><span>Sin archivo cargado</span>';
      }
    } else if (state.activeView === 'movimientos') {
      if (titleEl) titleEl.textContent = 'Movimientos Montacarguista';
      if (subEl) subEl.textContent = 'Precargas y Cargas • Turno validado con F. Movimiento · TSE-09-SIGEO-PR';
      if (statusEl) {
        statusEl.innerHTML = state.movimientosRecords.length
          ? `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${state.movimientosRecords.length.toLocaleString()} movs</span>`
          : '<span class="w-2 h-2 rounded-full bg-slate-400"></span><span>Sin archivo cargado</span>';
      }
    } else if (state.activeView === 'picking') {
      if (titleEl) titleEl.textContent = 'Productividad Picking';
      if (subEl) subEl.textContent = 'Recolección Picking • Turno validado con F. Movimiento · TSE-09-SIGEO-PR';
      if (statusEl) {
        statusEl.innerHTML = state.pickingRecords.length
          ? `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${state.pickingRecords.length.toLocaleString()} recolecciones</span>`
          : '<span class="w-2 h-2 rounded-full bg-slate-400"></span><span>Sin archivo cargado</span>';
      }
    } else if (state.activeView === 'mejores') {
      if (titleEl) titleEl.textContent = 'Mejores del Mes · Cuadro de Honor';
      if (subEl) subEl.textContent = 'Consolidado de Cargas, Descargas, Montacarguistas y Picking • Top 10 & Mejor Tripulación';
      const totalAll = state.records.length + state.descargasRecords.length + state.movimientosRecords.length + state.pickingRecords.length;
      if (statusEl) {
        statusEl.innerHTML = totalAll
          ? `<span class="w-2 h-2 rounded-full bg-amber-400"></span><span>${totalAll.toLocaleString()} ops totales</span>`
          : '<span class="w-2 h-2 rounded-full bg-slate-400"></span><span>Sin datos cargados</span>';
      }
    } else {
      if (titleEl) titleEl.textContent = 'Módulo de Cargas y Embarques WMS';
      if (subEl) subEl.textContent = 'CPL: Viajes Normales • WAL: Traspasos • KGS: Viajes Especiales • Ref: F. Confirmación';
      if (statusEl) {
        statusEl.innerHTML = state.records.length
          ? `<span class="w-2 h-2 rounded-full bg-emerald-400"></span><span>${state.records.length.toLocaleString()} embarques</span>`
          : '<span class="w-2 h-2 rounded-full bg-slate-400"></span><span>Sin archivo cargado</span>';
      }
    }
  }

  // Drawer de detalle: Cargas
  window.openWmsDetail = function (noEmbarque) {
    const rec = state.records.find(r => r.noEmbarque === noEmbarque);
    if (!rec) return;

    document.getElementById('drawer-title').textContent = `Embarque #${rec.noEmbarque}`;
    document.getElementById('drawer-subtitle').textContent = `${rec.tipoLabel} • ${rec.opDate || 'Sin fecha'}`;
    document.getElementById('drawer-body').innerHTML = `
      <div class="grid grid-cols-2 gap-3 mb-5">
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Tripulación</div>
          <div class="mt-1">${S.crewBadge(rec.crew)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Turno</div>
          <div class="mt-1">${S.shiftBadge(rec.shiftKey)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Total Piezas</div>
          <div class="text-lg font-extrabold font-mono-num mt-0.5">${Math.round(rec.piezas).toLocaleString()}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Ciclo Pre-Emb → Conf</div>
          <div class="text-lg font-extrabold font-mono-num mt-0.5">${S.formatMinutes(rec.cycleMinutes)}</div>
        </div>
      </div>
      <div class="space-y-2.5 text-xs">
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Tipo de Viaje</span><span class="font-semibold">${rec.tipoLabel}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Tipo Ruta / Viaje</span><span class="font-semibold">${rec.tipoRuta || '-'} / ${rec.tipoViaje || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Alta</span><span class="font-mono-num">${rec.fAlta || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Cita</span><span class="font-mono-num">${rec.fCita || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Pre-embarque</span><span class="font-mono-num">${rec.fPreEmb || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Confirmación</span><span class="font-mono-num font-bold">${rec.fConf || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Contenedores</span><span class="font-mono-num">${rec.contenedores.toLocaleString()}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Peso Total</span><span class="font-mono-num">${rec.peso.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span></div>
        <div class="flex justify-between py-2"><span class="text-[var(--text-muted)]">Volumen Total</span><span class="font-mono-num">${rec.volumen.toLocaleString(undefined, { maximumFractionDigits: 2 })}</span></div>
      </div>
    `;

    document.getElementById('detail-drawer-backdrop').classList.add('open');
    document.getElementById('detail-drawer').classList.add('open');
  };

  // Drawer de detalle: Descargas
  window.openDescargaDetail = function (noEmbarque) {
    const rec = state.descargasRecords.find(r => r.noEmbarque === noEmbarque);
    if (!rec) return;

    document.getElementById('drawer-title').textContent = `Descarga #${rec.noEmbarque}`;
    document.getElementById('drawer-subtitle').textContent = `${rec.tipoLabel} • ${rec.opDate || 'Sin fecha'}`;
    document.getElementById('drawer-body').innerHTML = `
      <div class="grid grid-cols-2 gap-3 mb-5">
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Tripulación</div>
          <div class="mt-1">${S.crewBadge(rec.crew)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Turno</div>
          <div class="mt-1">${S.shiftBadge(rec.shiftKey)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Escaneada / Esperada</div>
          <div class="text-base font-extrabold font-mono-num mt-0.5">${Math.round(rec.escaneada).toLocaleString()} / ${Math.round(rec.esperada).toLocaleString()}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Tiempo Escaneo</div>
          <div class="text-base font-extrabold font-mono-num mt-0.5">${S.formatMinutes(rec.scanMinutes)}</div>
        </div>
      </div>
      <div class="space-y-2.5 text-xs">
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Tipo de Entrada</span><span class="font-semibold">${rec.tipoLabel}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Cortina / Estatus</span><span class="font-semibold">${rec.cortina || '-'} / ${rec.estatus || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Proveedor</span><span class="font-semibold text-right max-w-[230px]">${rec.proveedor || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Línea Transporte</span><span class="font-semibold text-right max-w-[230px]">${rec.lineaTransporte || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Operador / Unidad</span><span class="font-semibold">${rec.operador || '-'} (${rec.tipoUnidad || '-'})</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">O. de Compra</span><span class="font-mono-num">${rec.ordenCompra || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Inicio Escaneo</span><span class="font-mono-num">${rec.inicioEscaneo || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Fin Escaneo</span><span class="font-mono-num">${rec.finEscaneo || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Inicia Acomodo</span><span class="font-mono-num">${rec.inicioAcomodo || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Fin Acomodo</span><span class="font-mono-num">${rec.finAcomodo || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Confirmación</span><span class="font-mono-num font-bold">${rec.fConf || '-'}</span></div>
        <div class="flex justify-between py-2"><span class="text-[var(--text-muted)]">Observaciones</span><span class="text-right max-w-[230px]">${rec.observaciones || '-'}</span></div>
      </div>
    `;

    document.getElementById('detail-drawer-backdrop').classList.add('open');
    document.getElementById('detail-drawer').classList.add('open');
  };

  function closeDetailDrawer() {
    document.getElementById('detail-drawer-backdrop').classList.remove('open');
    document.getElementById('detail-drawer').classList.remove('open');
  }

  function mergeUniqueRecords(existing, incoming, keyFn) {
    const seen = new Set();
    const out = [];
    for (let i = 0; i < existing.length; i++) {
      const k = keyFn(existing[i]);
      if (k) seen.add(k);
      out.push(existing[i]);
    }
    let added = 0;
    let duplicates = 0;
    for (let i = 0; i < incoming.length; i++) {
      const rec = incoming[i];
      const k = keyFn(rec);
      if (k && seen.has(k)) {
        duplicates++;
        continue;
      }
      if (k) seen.add(k);
      out.push(rec);
      added++;
    }
    return { records: out, added, duplicates };
  }

  function parseFileAsync(file) {
    return new Promise((resolve) => {
      P.parseCsvAuto(file, resolve);
    });
  }

  function addFileName(meta, fileName) {
    const list = Array.isArray(meta.loadedFiles) ? meta.loadedFiles.slice() : (meta.fileName ? [meta.fileName] : []);
    if (fileName && !list.includes(fileName)) list.push(fileName);
    return list;
  }

  function formatCoverageSummary(records, meta, unitLabel) {
    const files = Array.isArray(meta.loadedFiles) ? meta.loadedFiles : (meta.fileName ? [meta.fileName] : []);
    if (!records.length) return null;
    const dates = [...new Set(records.map(r => r.opDate).filter(Boolean))].sort();
    const rangeStr = dates.length > 1 ? `${dates[0]} → ${dates[dates.length - 1]}` : (dates[0] || '');
    const fileLabel = files.length > 1 ? `${files.length} archivos` : (files[0] || '1 archivo');
    return `Activos: <strong class="text-[var(--text-primary)]">${fileLabel}</strong> • ${records.length.toLocaleString()} ${unitLabel}${dates.length ? ` • ${dates.length} día(s) (${rangeStr})` : ''}`;
  }

  async function handleFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;

    if (files.length > 1) {
      showToast(`⏳ Procesando ${files.length} archivos...`);
    }

    let lastModule = null;
    let totalAdded = 0;
    let totalDupes = 0;
    let errors = 0;

    for (let i = 0; i < files.length; i++) {
      const res = await parseFileAsync(files[i]);
      if (!res.ok) {
        errors++;
        showToast(`⚠️ ${files[i].name}: ${res.error}`);
        continue;
      }

      lastModule = res.module;
      if (res.module === 'movimientos') {
        const movKey = r => r.noRegistro || `${r.lpn}|${r.folio}|${r.fMov}|${r.ubicacion}|${r.sku}|${r.concepto}|${r.usuario}`;
        const mRes = mergeUniqueRecords(state.movimientosRecords, res.movimientosRecords, movKey);
        const pRes = mergeUniqueRecords(state.pickingRecords, res.pickingRecords, movKey);
        state.movimientosRecords = mRes.records;
        state.pickingRecords = pRes.records;
        state.movimientosMeta = {
          fileName: res.fileName,
          loadedFiles: addFileName(state.movimientosMeta, res.fileName)
        };
        state.pickingMeta = {
          fileName: res.fileName,
          loadedFiles: addFileName(state.pickingMeta, res.fileName)
        };
        totalAdded += (mRes.added + pRes.added);
        totalDupes += (mRes.duplicates + pRes.duplicates);
      } else if (res.module === 'descargas') {
        const dRes = mergeUniqueRecords(state.descargasRecords, res.records, r => r.noEmbarque);
        state.descargasRecords = dRes.records;
        state.descargasMeta = {
          fileName: res.fileName,
          loadedFiles: addFileName(state.descargasMeta, res.fileName)
        };
        totalAdded += dRes.added;
        totalDupes += dRes.duplicates;
      } else {
        const cRes = mergeUniqueRecords(state.records, res.records, r => r.noEmbarque);
        state.records = cRes.records;
        state.meta = {
          fileName: res.fileName,
          shifted: res.shifted || state.meta.shifted,
          loadedFiles: addFileName(state.meta, res.fileName)
        };
        totalAdded += cRes.added;
        totalDupes += cRes.duplicates;
      }
    }

    if (lastModule === 'movimientos') {
      await saveModuleToStorage('movimientos');
      await saveModuleToStorage('picking');
      const targetView = state.activeView === 'picking' ? 'picking' : 'movimientos';
      setActiveView(targetView);
    } else if (lastModule === 'descargas') {
      await saveModuleToStorage('descargas');
      setActiveView('descargas');
    } else if (lastModule === 'cargas') {
      await saveModuleToStorage('cargas');
      setActiveView('cargas');
    }

    if (files.length - errors > 0) {
      const dupMsg = totalDupes > 0 ? ` (${totalDupes.toLocaleString()} duplicados omitidos)` : '';
      showToast(`✓ ${files.length - errors} archivo(s) procesados: +${totalAdded.toLocaleString()} registros nuevos${dupMsg}`);
    }
  }

  function bindDropzone(dzId, fiId) {
    const dz = document.getElementById(dzId);
    const fi = document.getElementById(fiId);
    if (dz) {
      dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
      dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
      dz.addEventListener('drop', (e) => {
        e.preventDefault();
        dz.classList.remove('dragover');
        if (e.dataTransfer.files.length) handleFiles(e.dataTransfer.files);
      });
    }
    if (fi) {
      fi.addEventListener('change', (e) => {
        if (e.target.files.length) handleFiles(e.target.files);
        fi.value = '';
      });
    }
  }

  function render() {
    destroyAllCharts();
    if (state.activeView === 'descargas') {
      renderDescargas();
    } else if (state.activeView === 'movimientos') {
      renderMovimientos();
    } else if (state.activeView === 'picking') {
      renderPicking();
    } else if (state.activeView === 'mejores') {
      renderMejores();
    } else {
      renderCargas();
    }
    updateHeaderUI();
    if (window.lucide) window.lucide.createIcons();
  }

  function renderCargas() {
    const container = document.getElementById('view-container');
    const isDark = state.theme === 'dark';
    const cColors = {
      grid: isDark ? '#1F2937' : '#E2E8F0',
      text: isDark ? '#94A3B8' : '#475569'
    };

    const data = getFilteredCargas();
    const total = data.length;
    const cpl = data.filter(r => r.distCode === 'CPL').length;
    const wal = data.filter(r => r.distCode === 'WAL').length;
    const kgs = data.filter(r => r.distCode === 'KGS').length;
    const piezas = Math.round(data.reduce((a, b) => a + b.piezas, 0));
    const validCycles = data.map(r => r.cycleMinutes).filter(m => m > 0);
    const avgCycle = validCycles.length ? validCycles.reduce((a, b) => a + b, 0) / validCycles.length : 0;

    const sortedCrews = getSortedCrews(data);
    const crewSummaryHtml = sortedCrews.map(k => {
      const sub = data.filter(r => r.crew === k);
      const t1 = sub.filter(r => r.shiftKey === 'T1').length;
      const t2 = sub.filter(r => r.shiftKey === 'T2').length;
      const t3 = sub.filter(r => r.shiftKey === 'T3').length;
      const sCpl = sub.filter(r => r.distCode === 'CPL').length;
      const sWal = sub.filter(r => r.distCode === 'WAL').length;
      const sKgs = sub.filter(r => r.distCode === 'KGS').length;
      const sPzas = Math.round(sub.reduce((a, b) => a + b.piezas, 0));
      const pct = total > 0 ? ((sub.length / total) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td>${S.crewBadge(k)}</td>
          <td class="font-mono-num">${t1}</td>
          <td class="font-mono-num">${t2}</td>
          <td class="font-mono-num">${t3}</td>
          <td class="font-mono-num font-bold text-sky-500">${sCpl}</td>
          <td class="font-mono-num font-bold text-amber-500">${sWal}</td>
          <td class="font-mono-num font-bold text-violet-500">${sKgs}</td>
          <td class="font-mono-num font-extrabold text-[var(--text-primary)]">${sub.length}</td>
          <td class="font-mono-num">${sPzas.toLocaleString()}</td>
          <td class="font-mono-num font-bold">${pct}%</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <!-- Dropzone de Cargas -->
      <div class="surface-card p-4 mb-5">
        <div id="cargas-dropzone" class="dropzone-modern p-4 flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer">
          <input type="file" id="cargas-file-input" accept=".csv,.txt" multiple class="hidden" />
          <div class="flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-[#C0D838]/20 text-[#C0D838] flex items-center justify-center shrink-0">
              <i data-lucide="upload-cloud" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="font-display text-xs font-bold uppercase tracking-wide">Cargar Archivo(s) de Embarques WMS (.csv)</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
                ${formatCoverageSummary(state.records, state.meta, 'embarques') || 'Arrastra aquí uno o varios CSV de embarques o haz clic en Examinar.'}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            ${state.meta.shifted ? '<span class="chip bg-amber-500/15 text-amber-500 border border-amber-500/30">✓ Desfase corregido</span>' : ''}
            <label for="cargas-file-input" class="px-4 py-2 rounded-lg bg-[#182237] text-white text-xs font-bold cursor-pointer hover:bg-[#243552] transition">Examinar CSV</label>
          </div>
        </div>
      </div>

      <!-- Filtro rápido por Tipo de Viaje -->
      <div class="flex flex-wrap items-center gap-2 mb-4">
        <span class="text-xs font-bold uppercase text-[var(--text-muted)]">Tipo de Viaje:</span>
        ${['ALL', 'CPL', 'WAL', 'KGS'].map(t => `
          <button data-wms-tipo="${t}" class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${state.filters.wmsTipo === t ? 'bg-[#C0D838] text-[#0F172A] border-[#C0D838]' : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}">
            ${t === 'ALL' ? 'Todos' : (t === 'CPL' ? 'Viajes Normales' : (t === 'WAL' ? 'Traspasos' : 'Viajes Especiales'))}
          </button>
        `).join('')}
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-5">
        <div class="surface-card surface-card-hover p-4 border-l-4 border-[#C0D838]">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Total Embarques</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${total.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Confirmados</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-sky-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Viajes Normales</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${cpl.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((cpl / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-amber-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Traspasos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${wal.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((wal / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-violet-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Viajes Especiales</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${kgs.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((kgs / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-emerald-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Total Piezas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${piezas.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? Math.round(piezas / total).toLocaleString() : 0} prom / emb</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-slate-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Ciclo Promedio</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${S.formatMinutes(avgCycle)}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Pre-Emb → Confirmación</div>
        </div>
      </div>

      <!-- Gráficas -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-8 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Embarques por Tripulación</h3>
          <div style="height: 260px;"><canvas id="chart-wms-bars"></canvas></div>
        </div>
        <div class="lg:col-span-4 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Distribución por Tipo de Viaje</h3>
          <div style="height: 260px;"><canvas id="chart-wms-donut"></canvas></div>
        </div>
      </div>

      <!-- Matriz por Cuadrilla -->
      <div class="surface-card p-5 mb-5">
        <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Matriz de Desempeño por Cuadrilla</h3>
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Tripulación</th>
                <th>T1</th><th>T2</th><th>T3</th>
                <th>Normales</th>
                <th>Traspasos</th>
                <th>Especiales</th>
                <th>Total</th>
                <th>Piezas</th>
                <th>% Part.</th>
              </tr>
            </thead>
            <tbody>${crewSummaryHtml}</tbody>
          </table>
        </div>
      </div>

      <!-- Tabla de Detalle -->
      <div class="surface-card p-5">
        <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Detalle de Embarques (${total.toLocaleString()} registros) — Haz clic en una fila para ver detalle</h3>
        <div class="overflow-x-auto max-h-[440px]">
          <table class="data-table">
            <thead>
              <tr>
                <th>No. Embarque</th>
                <th>Tipo de Viaje</th>
                <th>Fecha Op.</th>
                <th>Turno</th>
                <th>Tripulación</th>
                <th>F. Pre-embarque</th>
                <th>F. Confirmación</th>
                <th>Ciclo</th>
                <th>Piezas</th>
                <th>Contenedores</th>
              </tr>
            </thead>
            <tbody>
              ${total === 0 ? '<tr><td colspan="10" class="text-center py-8 text-[var(--text-muted)]">Carga tu archivo CSV para visualizar los embarques.</td></tr>' : data.slice(0, 250).map(r => `
                <tr class="clickable-row" onclick="openWmsDetail('${r.noEmbarque}')">
                  <td class="font-mono-num font-bold text-[var(--text-primary)]">${r.noEmbarque}</td>
                  <td>${S.wmsTipoBadge(r.distCode)}</td>
                  <td class="font-mono-num">${r.opDate || '-'}</td>
                  <td>${S.shiftBadge(r.shiftKey)}</td>
                  <td>${S.crewBadge(r.crew)}</td>
                  <td class="font-mono-num text-xs">${r.fPreEmb || '-'}</td>
                  <td class="font-mono-num text-xs">${r.fConf || '-'}</td>
                  <td class="font-mono-num">${S.formatMinutes(r.cycleMinutes)}</td>
                  <td class="font-mono-num font-bold">${Math.round(r.piezas).toLocaleString()}</td>
                  <td class="font-mono-num">${r.contenedores.toLocaleString()}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindDropzone('cargas-dropzone', 'cargas-file-input');

    document.querySelectorAll('[data-wms-tipo]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filters.wmsTipo = btn.getAttribute('data-wms-tipo');
        render();
      });
    });

    const crews = getSortedCrews(data);
    const ctxB = document.getElementById('chart-wms-bars');
    if (ctxB) {
      charts.wmsBars = new Chart(ctxB.getContext('2d'), {
        type: 'bar',
        data: {
          labels: crews.map(k => `Tripulación ${k}`),
          datasets: [
            { label: 'Viajes Normales', data: crews.map(k => data.filter(r => r.crew === k && r.distCode === 'CPL').length), backgroundColor: '#0284C7', borderRadius: 5 },
            { label: 'Traspasos', data: crews.map(k => data.filter(r => r.crew === k && r.distCode === 'WAL').length), backgroundColor: '#D97706', borderRadius: 5 },
            { label: 'Viajes Especiales', data: crews.map(k => data.filter(r => r.crew === k && r.distCode === 'KGS').length), backgroundColor: '#7C3AED', borderRadius: 5 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: { x: { ticks: { color: cColors.text }, grid: { display: false } }, y: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } } }
        }
      });
    }

    const ctxD = document.getElementById('chart-wms-donut');
    if (ctxD) {
      const wmsSlices = [
        { label: 'Normales', value: cpl, color: '#0284C7' },
        { label: 'Traspasos', value: wal, color: '#D97706' },
        { label: 'Especiales', value: kgs, color: '#7C3AED' }
      ].sort((a, b) => b.value - a.value);
      charts.wmsDonut = new Chart(ctxD.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: wmsSlices.map(s => s.label),
          datasets: [{ data: wmsSlices.map(s => s.value), backgroundColor: wmsSlices.map(s => s.color), borderWidth: 0 }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '66%',
          plugins: { legend: { position: 'bottom', labels: { color: cColors.text, boxWidth: 11 } } }
        }
      });
    }
  }

  function renderDescargas() {
    const container = document.getElementById('view-container');
    const isDark = state.theme === 'dark';
    const cColors = {
      grid: isDark ? '#1F2937' : '#E2E8F0',
      text: isDark ? '#94A3B8' : '#475569'
    };

    const data = getFilteredDescargas();
    const total = data.length;
    const t01 = data.filter(r => r.tipoCode === '01').length;
    const t02 = data.filter(r => r.tipoCode === '02').length;
    const t54 = data.filter(r => r.tipoCode === '54').length;
    const tpl = data.filter(r => r.tipoCode === 'PL').length;
    const tit = data.filter(r => r.tipoCode === 'IT').length;

    const totalEsp = Math.round(data.reduce((a, b) => a + b.esperada, 0));
    const totalEsc = Math.round(data.reduce((a, b) => a + b.escaneada, 0));
    const exactitud = totalEsp > 0 ? ((totalEsc / totalEsp) * 100).toFixed(1) : '0.0';

    const validScans = data.map(r => r.scanMinutes).filter(m => m > 0);
    const avgScan = validScans.length ? validScans.reduce((a, b) => a + b, 0) / validScans.length : 0;

    const validCycles = data.map(r => r.cycleMinutes).filter(m => m > 0);
    const avgCycle = validCycles.length ? validCycles.reduce((a, b) => a + b, 0) / validCycles.length : 0;

    const cortinasActivas = new Set(data.map(r => r.cortina).filter(Boolean)).size;

    const sortedCrews = getSortedCrews(data);
    const crewSummaryHtml = sortedCrews.map(k => {
      const sub = data.filter(r => r.crew === k);
      const t1 = sub.filter(r => r.shiftKey === 'T1').length;
      const t2 = sub.filter(r => r.shiftKey === 'T2').length;
      const t3 = sub.filter(r => r.shiftKey === 'T3').length;
      const c01 = sub.filter(r => r.tipoCode === '01').length;
      const c02 = sub.filter(r => r.tipoCode === '02').length;
      const c54 = sub.filter(r => r.tipoCode === '54').length;
      const cpl = sub.filter(r => r.tipoCode === 'PL').length;
      const cit = sub.filter(r => r.tipoCode === 'IT').length;
      const sEsp = Math.round(sub.reduce((a, b) => a + b.esperada, 0));
      const sEsc = Math.round(sub.reduce((a, b) => a + b.escaneada, 0));
      const sAcc = sEsp > 0 ? ((sEsc / sEsp) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td>${S.crewBadge(k)}</td>
          <td class="font-mono-num">${t1}</td>
          <td class="font-mono-num">${t2}</td>
          <td class="font-mono-num">${t3}</td>
          <td class="font-mono-num font-bold text-sky-500">${c01}</td>
          <td class="font-mono-num font-bold text-rose-500">${c02}</td>
          <td class="font-mono-num font-bold text-amber-500">${c54}</td>
          <td class="font-mono-num font-bold text-emerald-500">${cpl}</td>
          <td class="font-mono-num font-bold text-violet-500">${cit}</td>
          <td class="font-mono-num font-extrabold text-[var(--text-primary)]">${sub.length}</td>
          <td class="font-mono-num">${sEsc.toLocaleString()}</td>
          <td class="font-mono-num font-bold">${sAcc}%</td>
        </tr>
      `;
    }).join('');

    const tipoButtons = [
      { code: 'ALL', label: 'Todos' },
      { code: '01', label: '01 RECIBO MAQUILADORES' },
      { code: '02', label: '02 RECHAZO' },
      { code: '54', label: '54 RECIBO X AJUSTE DE INVENTARIO' },
      { code: 'PL', label: 'PL RECEPCIÓN DESADV' },
      { code: 'IT', label: 'IT INTRACOMPANY' }
    ];

    container.innerHTML = `
      <!-- Dropzone de Descargas -->
      <div class="surface-card p-4 mb-5">
        <div id="descargas-dropzone" class="dropzone-modern p-4 flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer">
          <input type="file" id="descargas-file-input" accept=".csv,.txt" multiple class="hidden" />
          <div class="flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-[#C0D838]/20 text-[#C0D838] flex items-center justify-center shrink-0">
              <i data-lucide="package-check" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="font-display text-xs font-bold uppercase tracking-wide">Cargar Archivo(s) de Descargas WMS (.csv)</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
                ${formatCoverageSummary(state.descargasRecords, state.descargasMeta, 'descargas') || 'Arrastra aquí uno o varios CSV de descargas o haz clic en Examinar.'}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="chip bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">Ref: F. Confirmación</span>
            <label for="descargas-file-input" class="px-4 py-2 rounded-lg bg-[#182237] text-white text-xs font-bold cursor-pointer hover:bg-[#243552] transition">Examinar CSV</label>
          </div>
        </div>
      </div>

      <!-- Filtro rápido por Tipo de Entrada -->
      <div class="flex flex-wrap items-center gap-2 mb-4">
        <span class="text-xs font-bold uppercase text-[var(--text-muted)]">Tipo de Entrada:</span>
        ${tipoButtons.map(b => `
          <button data-descarga-tipo="${b.code}" class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${state.filters.descargaTipo === b.code ? 'bg-[#C0D838] text-[#0F172A] border-[#C0D838]' : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}">
            ${b.label}
          </button>
        `).join('')}
      </div>

      <!-- KPIs -->
      <div class="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-5">
        <div class="surface-card surface-card-hover p-4 border-l-4 border-[#C0D838]">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Total Descargas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${total.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Confirmadas</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-sky-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">01 Recibo Maquiladores</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${t01.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((t01 / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-rose-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">02 Rechazo</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${t02.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((t02 / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-amber-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">54 Ajuste Inventario</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${t54.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((t54 / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-emerald-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">PL Recepción DESADV</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${tpl.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((tpl / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-violet-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">IT Intracompany</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${tit.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((tit / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
      </div>

      <!-- Gráficas -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-8 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Descargas por Tripulación y Tipo de Entrada</h3>
          <div style="height: 260px;"><canvas id="chart-desc-bars"></canvas></div>
        </div>
        <div class="lg:col-span-4 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Distribución por Tipo de Entrada</h3>
          <div style="height: 260px;"><canvas id="chart-desc-donut"></canvas></div>
        </div>
      </div>

      <!-- Matriz por Cuadrilla -->
      <div class="surface-card p-5 mb-5">
        <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Matriz de Desempeño por Cuadrilla (Descargas)</h3>
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Tripulación</th>
                <th>T1</th><th>T2</th><th>T3</th>
                <th>01 Maq.</th>
                <th>02 Rech.</th>
                <th>54 Aj. Inv</th>
                <th>PL DESADV</th>
                <th>IT Intra</th>
                <th>Total</th>
                <th>Escaneadas</th>
                <th>Exactitud</th>
              </tr>
            </thead>
            <tbody>${crewSummaryHtml}</tbody>
          </table>
        </div>
      </div>

      <!-- Tabla de Detalle -->
      <div class="surface-card p-5">
        <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Detalle de Descargas (${total.toLocaleString()} registros) — Haz clic en una fila para ver detalle</h3>
        <div class="overflow-x-auto max-h-[440px]">
          <table class="data-table">
            <thead>
              <tr>
                <th>No. Embarque</th>
                <th>Tipo de Entrada</th>
                <th>Fecha Op.</th>
                <th>Turno</th>
                <th>Tripulación</th>
                <th>F. Confirmación</th>
                <th>Cortina</th>
                <th>Proveedor / Línea</th>
                <th>Escaneada / Esp.</th>
                <th>T. Escaneo</th>
              </tr>
            </thead>
            <tbody>
              ${total === 0 ? '<tr><td colspan="10" class="text-center py-8 text-[var(--text-muted)]">Carga tu archivo CSV de descargas para visualizar los recibos.</td></tr>' : data.slice(0, 250).map(r => `
                <tr class="clickable-row" onclick="openDescargaDetail('${r.noEmbarque}')">
                  <td class="font-mono-num font-bold text-[var(--text-primary)]">${r.noEmbarque}</td>
                  <td>${S.descargaTipoBadge(r.tipoCode)}</td>
                  <td class="font-mono-num">${r.opDate || '-'}</td>
                  <td>${S.shiftBadge(r.shiftKey)}</td>
                  <td>${S.crewBadge(r.crew)}</td>
                  <td class="font-mono-num text-xs">${r.fConf || '-'}</td>
                  <td class="font-mono-num">${r.cortina || '-'}</td>
                  <td class="text-xs max-w-[200px] truncate" title="${r.proveedor || r.lineaTransporte}">${r.proveedor || r.lineaTransporte || '-'}</td>
                  <td class="font-mono-num font-bold">${Math.round(r.escaneada).toLocaleString()} <span class="font-normal text-[var(--text-muted)]">/ ${Math.round(r.esperada).toLocaleString()}</span></td>
                  <td class="font-mono-num">${S.formatMinutes(r.scanMinutes)}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindDropzone('descargas-dropzone', 'descargas-file-input');

    document.querySelectorAll('[data-descarga-tipo]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filters.descargaTipo = btn.getAttribute('data-descarga-tipo');
        render();
      });
    });

    const crews = getSortedCrews(data);
    const ctxB = document.getElementById('chart-desc-bars');
    if (ctxB) {
      charts.descBars = new Chart(ctxB.getContext('2d'), {
        type: 'bar',
        data: {
          labels: crews.map(k => `Tripulación ${k}`),
          datasets: [
            { label: '01 RECIBO MAQUILADORES', data: crews.map(k => data.filter(r => r.crew === k && r.tipoCode === '01').length), backgroundColor: '#0284C7', borderRadius: 4 },
            { label: '02 RECHAZO', data: crews.map(k => data.filter(r => r.crew === k && r.tipoCode === '02').length), backgroundColor: '#DC2626', borderRadius: 4 },
            { label: '54 AJUSTE INV.', data: crews.map(k => data.filter(r => r.crew === k && r.tipoCode === '54').length), backgroundColor: '#D97706', borderRadius: 4 },
            { label: 'PL DESADV', data: crews.map(k => data.filter(r => r.crew === k && r.tipoCode === 'PL').length), backgroundColor: '#059669', borderRadius: 4 },
            { label: 'IT INTRACOMPANY', data: crews.map(k => data.filter(r => r.crew === k && r.tipoCode === 'IT').length), backgroundColor: '#7C3AED', borderRadius: 4 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: { x: { ticks: { color: cColors.text }, grid: { display: false } }, y: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } } }
        }
      });
    }

    const ctxD = document.getElementById('chart-desc-donut');
    if (ctxD) {
      const descSlices = [
        { label: '01 Maquiladores', value: t01, color: '#0284C7' },
        { label: '02 Rechazo', value: t02, color: '#DC2626' },
        { label: '54 Ajuste Inv.', value: t54, color: '#D97706' },
        { label: 'PL DESADV', value: tpl, color: '#059669' },
        { label: 'IT Intracompany', value: tit, color: '#7C3AED' }
      ].sort((a, b) => b.value - a.value);
      charts.descDonut = new Chart(ctxD.getContext('2d'), {
        type: 'doughnut',
        data: {
          labels: descSlices.map(s => s.label),
          datasets: [{ data: descSlices.map(s => s.value), backgroundColor: descSlices.map(s => s.color), borderWidth: 0 }]
        },
        options: {
          responsive: true, maintainAspectRatio: false, cutout: '66%',
          plugins: { legend: { position: 'bottom', labels: { color: cColors.text, boxWidth: 11 } } }
        }
      });
    }
  }

  window.openMovDetail = function (noRegistro) {
    const rec = state.movimientosRecords.find(r => r.noRegistro === noRegistro)
      || state.pickingRecords.find(r => r.noRegistro === noRegistro);
    if (!rec) return;

    document.getElementById('drawer-title').textContent = `Registro #${rec.noRegistro || rec.folio}`;
    document.getElementById('drawer-subtitle').textContent = `${rec.tipoLabel} • ${rec.opDate || 'Sin fecha'}`;
    document.getElementById('drawer-body').innerHTML = `
      <div class="grid grid-cols-2 gap-3 mb-5">
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Tripulación</div>
          <div class="mt-1">${S.crewBadge(rec.crew)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Turno</div>
          <div class="mt-1">${S.shiftBadge(rec.shiftKey)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Usuario</div>
          <div class="mt-0.5 text-xs">${formatUserCell(rec.usuario)}</div>
        </div>
        <div class="p-3 rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface-2)]">
          <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Cantidad (Cajas)</div>
          <div class="text-base font-extrabold font-mono-num mt-0.5">${Math.round(rec.cantidad).toLocaleString()}</div>
        </div>
      </div>
      <div class="space-y-2.5 text-xs">
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Concepto / Tipo Mov.</span><span class="font-semibold">${rec.concepto} ${rec.tipoMov} (${rec.tipoShort})</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">F. Movimiento</span><span class="font-mono-num font-bold">${rec.fMov || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Ubicación</span><span class="font-mono-num font-bold">${rec.ubicacion || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">No. Pallet / LPN</span><span class="font-mono-num">${rec.noPallet || '-'} / ${rec.lpn || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">SKU</span><span class="font-mono-num">${rec.sku || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Descripción</span><span class="text-right max-w-[230px]">${rec.descripcion || '-'}</span></div>
        <div class="flex justify-between py-2 border-b border-[var(--border-subtle)]"><span class="text-[var(--text-muted)]">Folio / ID Origen</span><span class="font-mono-num">${rec.folio || '-'} / ${rec.idOrigen || '-'}</span></div>
        <div class="flex justify-between py-2"><span class="text-[var(--text-muted)]">Referencia</span><span class="text-right max-w-[230px]">${rec.referencia || '-'}</span></div>
      </div>
    `;

    document.getElementById('detail-drawer-backdrop').classList.add('open');
    document.getElementById('detail-drawer').classList.add('open');
  };

  function renderMovimientos() {
    const container = document.getElementById('view-container');
    const isDark = state.theme === 'dark';
    const cColors = {
      grid: isDark ? '#1F2937' : '#E2E8F0',
      text: isDark ? '#94A3B8' : '#475569'
    };

    const data = getFilteredMovimientos();
    const total = data.length;
    const p999 = data.filter(r => r.concepto === '999').length;
    const s401 = data.filter(r => r.concepto === '401').length;
    const cajas = Math.round(data.reduce((a, b) => a + b.cantidad, 0));
    const pallets = new Set(data.map(r => r.noPallet).filter(p => p && p !== '0')).size;
    const usuarios = new Set(data.map(r => r.usuario).filter(Boolean)).size;

    const sortedCrews = getSortedCrews(data);
    const crewSummaryHtml = sortedCrews.map(k => {
      const sub = data.filter(r => r.crew === k);
      const t1 = sub.filter(r => r.shiftKey === 'T1').length;
      const t2 = sub.filter(r => r.shiftKey === 'T2').length;
      const t3 = sub.filter(r => r.shiftKey === 'T3').length;
      const c999 = sub.filter(r => r.concepto === '999').length;
      const c401 = sub.filter(r => r.concepto === '401').length;
      const sCajas = Math.round(sub.reduce((a, b) => a + b.cantidad, 0));
      const pct = total > 0 ? ((sub.length / total) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td>${S.crewBadge(k)}</td>
          <td class="font-mono-num">${t1}</td>
          <td class="font-mono-num">${t2}</td>
          <td class="font-mono-num">${t3}</td>
          <td class="font-mono-num font-bold text-amber-500">${c999}</td>
          <td class="font-mono-num font-bold text-sky-500">${c401}</td>
          <td class="font-mono-num font-extrabold text-[var(--text-primary)]">${sub.length}</td>
          <td class="font-mono-num">${sCajas.toLocaleString()}</td>
          <td class="font-mono-num font-bold">${pct}%</td>
        </tr>
      `;
    }).join('');

    // Ranking por usuario
    const userMap = {};
    data.forEach(r => {
      if (!userMap[r.usuario]) userMap[r.usuario] = { u: r.usuario, p999: 0, s401: 0, cajas: 0, pallets: new Set(), shifts: {} };
      const u = userMap[r.usuario];
      if (r.concepto === '999') u.p999++;
      if (r.concepto === '401') u.s401++;
      u.cajas += r.cantidad;
      if (r.noPallet && r.noPallet !== '0') u.pallets.add(r.noPallet);
      u.shifts[r.shiftKey] = (u.shifts[r.shiftKey] || 0) + 1;
    });
    const userRanking = Object.values(userMap).sort((a, b) => (b.p999 + b.s401) - (a.p999 + a.s401));

    const userRowsHtml = userRanking.map((u, idx) => {
      const topShift = Object.entries(u.shifts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      return `
        <tr>
          <td class="font-mono-num text-[var(--text-muted)]">${idx + 1}</td>
          <td>${formatUserCell(u.u)}</td>
          <td>${S.shiftBadge(topShift)}</td>
          <td class="font-mono-num font-bold text-amber-500">${u.p999.toLocaleString()}</td>
          <td class="font-mono-num font-bold text-sky-500">${u.s401.toLocaleString()}</td>
          <td class="font-mono-num font-extrabold">${(u.p999 + u.s401).toLocaleString()}</td>
          <td class="font-mono-num">${u.pallets.size.toLocaleString()}</td>
          <td class="font-mono-num">${Math.round(u.cajas).toLocaleString()}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="surface-card p-4 mb-5">
        <div id="mov-dropzone" class="dropzone-modern p-4 flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer">
          <input type="file" id="mov-file-input" accept=".csv,.txt" multiple class="hidden" />
          <div class="flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-[#C0D838]/20 text-[#C0D838] flex items-center justify-center shrink-0">
              <i data-lucide="forklift" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="font-display text-xs font-bold uppercase tracking-wide">Cargar Reporte(s) de Movimientos WMS (.csv)</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
                ${formatCoverageSummary(state.movimientosRecords, state.movimientosMeta, 'movimientos') || 'Arrastra aquí uno o varios CSV de movimientos para acumular el mes sin duplicados.'}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="chip bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">Ref: F. Movimiento</span>
            <button type="button" id="btn-mov-wms-help" title="Guía de filtros para exportar desde WMS" class="w-8 h-8 rounded-lg border border-[var(--border-color)] bg-[var(--bg-surface-2)] text-[var(--text-secondary)] hover:text-[#C0D838] hover:border-[#C0D838] flex items-center justify-center transition" aria-expanded="false">
              <i data-lucide="help-circle" class="w-4 h-4"></i>
            </button>
            <label for="mov-file-input" class="px-4 py-2 rounded-lg bg-[#182237] text-white text-xs font-bold cursor-pointer hover:bg-[#243552] transition">Examinar CSV</label>
          </div>
        </div>
        <div id="mov-wms-help-panel" class="hidden mt-3 p-3.5 rounded-xl border border-sky-500/30 bg-sky-500/10 text-xs">
          <div class="flex items-center justify-between gap-2 mb-2">
            <div class="font-display font-bold uppercase tracking-wide text-sky-400 flex items-center gap-1.5">
              <i data-lucide="info" class="w-4 h-4"></i>
              Cómo exportar este reporte desde WMS
            </div>
            <button type="button" id="btn-mov-wms-help-close" class="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold">Cerrar</button>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <div class="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Pantalla WMS</div>
              <div class="font-semibold mt-0.5">Kardex de Existencias</div>
            </div>
            <div class="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Otros filtros · Tipo mov.</div>
              <div class="font-mono-num font-bold text-emerald-400 mt-0.5">INCREMENTA</div>
            </div>
            <div class="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Otros filtros · Estatus</div>
              <div class="font-mono-num font-bold text-amber-400 mt-0.5">ARMADO | EMBARCADO | PRECARGA</div>
            </div>
            <div class="p-2.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-color)]">
              <div class="text-[10px] font-bold uppercase text-[var(--text-muted)]">Concepto de ajuste</div>
              <div class="font-mono-num font-bold text-sky-400 mt-0.5">401, 651, 999</div>
            </div>
          </div>
          <div class="text-[11px] text-[var(--text-muted)] mt-2">
            Tip: Si el mes supera 60,000 resultados en WMS, exporta por bloques de fechas (<span class="font-semibold">F. Movimiento</span>) y arrastra todos los CSV juntos. Se llenarán <span class="font-semibold">Movimientos Montacarguista</span> y <span class="font-semibold">Productividad Picking</span> automáticamente sin duplicados.
          </div>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-2 mb-4">
        <span class="text-xs font-bold uppercase text-[var(--text-muted)]">Concepto:</span>
        ${[
          { code: 'ALL', label: 'Todos' },
          { code: '999', label: 'Precargas' },
          { code: '401', label: 'Cargas' }
        ].map(b => `
          <button data-mov-tipo="${b.code}" class="px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${state.filters.movTipo === b.code ? 'bg-[#C0D838] text-[#0F172A] border-[#C0D838]' : 'border-[var(--border-color)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'}">
            ${b.label}
          </button>
        `).join('')}
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-5">
        <div class="surface-card surface-card-hover p-4 border-l-4 border-[#C0D838]">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Total Movimientos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${total.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Precargas + Cargas</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-amber-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Precargas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${p999.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((p999 / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-sky-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Cargas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${s401.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? ((s401 / total) * 100).toFixed(1) : 0}% del total</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-emerald-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Cajas Movidas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${cajas.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? Math.round(cajas / total) : 0} prom / mov</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-violet-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Pallets Únicos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${pallets.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Identificados</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-slate-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Usuarios Activos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${usuarios}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Operadores</div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Precargas vs Cargas por Tripulación</h3>
          <div style="height: 260px;"><canvas id="chart-mov-crews"></canvas></div>
        </div>
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Top 10 Usuarios</h3>
          <div style="height: 260px;"><canvas id="chart-mov-users"></canvas></div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Productividad por Usuario · ${userRanking.length}</h3>
          <div class="overflow-x-auto max-h-[340px]">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th><th>Usuario</th><th>Turno</th><th>Precargas</th><th>Cargas</th><th>Total</th><th>Pallets</th><th>Cajas</th>
                </tr>
              </thead>
              <tbody>${userRowsHtml || '<tr><td colspan="8" class="text-center py-6 text-[var(--text-muted)]">Sin datos</td></tr>'}</tbody>
            </table>
          </div>
        </div>
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Resumen por Tripulación</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tripulación</th><th>T1</th><th>T2</th><th>T3</th><th>Precargas</th><th>Cargas</th><th>Total</th><th>Cajas</th><th>% Part.</th>
                </tr>
              </thead>
              <tbody>${crewSummaryHtml}</tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="surface-card p-5">
        <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Detalle de Movimientos (${total.toLocaleString()} registros) — Haz clic en una fila para ver detalle</h3>
        <div class="overflow-x-auto max-h-[420px]">
          <table class="data-table">
            <thead>
              <tr>
                <th>F. Movimiento</th><th>Concepto</th><th>Usuario</th><th>Turno</th><th>Tripulación</th><th>Ubicación</th><th>No. Pallet</th><th>SKU</th><th>Cajas</th>
              </tr>
            </thead>
            <tbody>
              ${total === 0 ? '<tr><td colspan="9" class="text-center py-8 text-[var(--text-muted)]">Carga tu archivo CSV de movimientos para visualizar Precargas y Cargas.</td></tr>' : data.slice(0, 250).map(r => `
                <tr class="clickable-row" onclick="openMovDetail('${r.noRegistro}')">
                  <td class="font-mono-num text-xs">${r.fMov || '-'}</td>
                  <td>${S.movTipoBadge(r.concepto)}</td>
                  <td>${formatUserCell(r.usuario)}</td>
                  <td>${S.shiftBadge(r.shiftKey)}</td>
                  <td>${S.crewBadge(r.crew)}</td>
                  <td class="font-mono-num">${r.ubicacion || '-'}</td>
                  <td class="font-mono-num">${r.noPallet || '-'}</td>
                  <td class="font-mono-num">${r.sku || '-'}</td>
                  <td class="font-mono-num font-bold">${Math.round(r.cantidad).toLocaleString()}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `;

    bindDropzone('mov-dropzone', 'mov-file-input');

    const helpBtn = document.getElementById('btn-mov-wms-help');
    const helpPanel = document.getElementById('mov-wms-help-panel');
    const helpClose = document.getElementById('btn-mov-wms-help-close');
    if (helpBtn && helpPanel) {
      helpBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const isHidden = helpPanel.classList.toggle('hidden');
        helpBtn.setAttribute('aria-expanded', String(!isHidden));
      });
    }
    if (helpClose && helpPanel && helpBtn) {
      helpClose.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        helpPanel.classList.add('hidden');
        helpBtn.setAttribute('aria-expanded', 'false');
      });
    }

    document.querySelectorAll('[data-mov-tipo]').forEach(btn => {
      btn.addEventListener('click', () => {
        state.filters.movTipo = btn.getAttribute('data-mov-tipo');
        render();
      });
    });

    const crews = getSortedCrews(data);
    const ctxC = document.getElementById('chart-mov-crews');
    if (ctxC) {
      charts.movCrews = new Chart(ctxC.getContext('2d'), {
        type: 'bar',
        data: {
          labels: crews.map(k => `Tripulación ${k}`),
          datasets: [
            { label: 'Precargas', data: crews.map(k => data.filter(r => r.crew === k && r.concepto === '999').length), backgroundColor: '#D97706', borderRadius: 5 },
            { label: 'Cargas', data: crews.map(k => data.filter(r => r.crew === k && r.concepto === '401').length), backgroundColor: '#0284C7', borderRadius: 5 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: { x: { ticks: { color: cColors.text }, grid: { display: false } }, y: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } } }
        }
      });
    }

    const top10 = userRanking.slice(0, 10);
    const ctxU = document.getElementById('chart-mov-users');
    if (ctxU) {
      charts.movUsers = new Chart(ctxU.getContext('2d'), {
        type: 'bar',
        data: {
          labels: top10.map(u => shortChartLabel(u.u)),
          datasets: [
            { label: 'Precargas', data: top10.map(u => u.p999), backgroundColor: '#D97706', borderRadius: 4 },
            { label: 'Cargas', data: top10.map(u => u.s401), backgroundColor: '#0284C7', borderRadius: 4 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: {
            x: { stacked: true, beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } },
            y: { stacked: true, ticks: { color: cColors.text }, grid: { display: false } }
          }
        }
      });
    }
  }

  function renderPicking() {
    const container = document.getElementById('view-container');
    const isDark = state.theme === 'dark';
    const cColors = {
      grid: isDark ? '#1F2937' : '#E2E8F0',
      text: isDark ? '#94A3B8' : '#475569'
    };

    const data = getFilteredPicking();
    const total = data.length;
    const cajas = Math.round(data.reduce((a, b) => a + b.cantidad, 0));
    const skus = new Set(data.map(r => r.sku).filter(Boolean)).size;
    const pallets = new Set(data.map(r => r.noPallet).filter(p => p && p !== '0')).size;
    const pickers = new Set(data.map(r => r.usuario).filter(Boolean)).size;

    const sortedCrews = getSortedCrews(data);
    const crewSummaryHtml = sortedCrews.map(k => {
      const sub = data.filter(r => r.crew === k);
      const t1 = sub.filter(r => r.shiftKey === 'T1').length;
      const t2 = sub.filter(r => r.shiftKey === 'T2').length;
      const t3 = sub.filter(r => r.shiftKey === 'T3').length;
      const sCajas = Math.round(sub.reduce((a, b) => a + b.cantidad, 0));
      const pct = total > 0 ? ((sub.length / total) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td>${S.crewBadge(k)}</td>
          <td class="font-mono-num">${t1}</td>
          <td class="font-mono-num">${t2}</td>
          <td class="font-mono-num">${t3}</td>
          <td class="font-mono-num font-extrabold text-emerald-500">${sub.length}</td>
          <td class="font-mono-num">${sCajas.toLocaleString()}</td>
          <td class="font-mono-num font-bold">${pct}%</td>
        </tr>
      `;
    }).join('');

    const pickerMap = {};
    data.forEach(r => {
      if (!pickerMap[r.usuario]) pickerMap[r.usuario] = { u: r.usuario, movs: 0, cajas: 0, skus: new Set(), pallets: new Set(), shifts: {} };
      const p = pickerMap[r.usuario];
      p.movs++;
      p.cajas += r.cantidad;
      if (r.sku) p.skus.add(r.sku);
      if (r.noPallet && r.noPallet !== '0') p.pallets.add(r.noPallet);
      p.shifts[r.shiftKey] = (p.shifts[r.shiftKey] || 0) + 1;
    });
    const pickerRanking = Object.values(pickerMap).sort((a, b) => b.movs - a.movs);

    const pickerRowsHtml = pickerRanking.map((p, idx) => {
      const topShift = Object.entries(p.shifts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      const prom = p.movs ? (p.cajas / p.movs).toFixed(1) : '0.0';
      return `
        <tr>
          <td class="font-mono-num text-[var(--text-muted)]">${idx + 1}</td>
          <td>${formatUserCell(p.u)}</td>
          <td>${S.shiftBadge(topShift)}</td>
          <td class="font-mono-num font-extrabold text-emerald-500">${p.movs.toLocaleString()}</td>
          <td class="font-mono-num font-bold">${Math.round(p.cajas).toLocaleString()}</td>
          <td class="font-mono-num">${p.skus.size.toLocaleString()}</td>
          <td class="font-mono-num">${p.pallets.size.toLocaleString()}</td>
          <td class="font-mono-num">${prom}</td>
        </tr>
      `;
    }).join('');

    container.innerHTML = `
      <div class="surface-card p-4 mb-5">
        <div id="pick-dropzone" class="dropzone-modern p-4 flex flex-col sm:flex-row items-center justify-between gap-4 cursor-pointer">
          <input type="file" id="pick-file-input" accept=".csv,.txt" multiple class="hidden" />
          <div class="flex items-center gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-[#C0D838]/20 text-[#C0D838] flex items-center justify-center shrink-0">
              <i data-lucide="scan-line" class="w-5 h-5"></i>
            </div>
            <div>
              <div class="font-display text-xs font-bold uppercase tracking-wide">Cargar Reporte(s) de Movimientos WMS (.csv)</div>
              <div class="text-[11px] text-[var(--text-muted)] mt-0.5">
                ${formatCoverageSummary(state.pickingRecords, state.pickingMeta, 'recolecciones') || 'Arrastra aquí uno o varios CSV de movimientos para acumular Picking.'}
              </div>
            </div>
          </div>
          <div class="flex items-center gap-2">
            <span class="chip bg-emerald-500/15 text-emerald-500 border border-emerald-500/30">Ref: F. Movimiento</span>
            <label for="pick-file-input" class="px-4 py-2 rounded-lg bg-[#182237] text-white text-xs font-bold cursor-pointer hover:bg-[#243552] transition">Examinar CSV</label>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-2 lg:grid-cols-6 gap-4 mb-5">
        <div class="surface-card surface-card-hover p-4 border-l-4 border-[#C0D838]">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Recolecciones</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${total.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Confirmadas</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-emerald-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Cajas Recolectadas</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${cajas.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${total ? (cajas / total).toFixed(1) : 0} cajas / mov</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-sky-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Pickers Activos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${pickers}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">${pickers ? Math.round(total / pickers) : 0} movs / picker</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-amber-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">SKUs Surtidos</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${skus.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Productos distintos</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-violet-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Pallets Armados</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${pallets.toLocaleString()}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Únicos</div>
        </div>
        <div class="surface-card surface-card-hover p-4 border-l-4 border-slate-500">
          <div class="text-[10px] font-display font-bold uppercase text-[var(--text-muted)]">Prom. Cajas / Picker</div>
          <div class="font-mono-num text-2xl font-extrabold mt-1">${pickers ? Math.round(cajas / pickers).toLocaleString() : 0}</div>
          <div class="text-[11px] text-[var(--text-muted)] mt-0.5">Productividad media</div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Recolecciones 651 IN por Tripulación</h3>
          <div style="height: 260px;"><canvas id="chart-pick-crews"></canvas></div>
        </div>
        <div class="lg:col-span-6 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Productividad por Picker (Recolecciones vs Cajas)</h3>
          <div style="height: 260px;"><canvas id="chart-pick-users"></canvas></div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="lg:col-span-7 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Ranking de Pickers (${pickerRanking.length})</h3>
          <div class="overflow-x-auto max-h-[340px]">
            <table class="data-table">
              <thead>
                <tr>
                  <th>#</th><th>Picker</th><th>Turno</th><th>Recolecciones</th><th>Cajas</th><th>SKUs</th><th>Pallets</th><th>Prom/Mov</th>
                </tr>
              </thead>
              <tbody>${pickerRowsHtml || '<tr><td colspan="8" class="text-center py-6 text-[var(--text-muted)]">Sin datos</td></tr>'}</tbody>
            </table>
          </div>
        </div>
        <div class="lg:col-span-5 surface-card p-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Resumen por Tripulación</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tripulación</th><th>T1</th><th>T2</th><th>T3</th><th>Total</th><th>Cajas</th><th>% Part.</th>
                </tr>
              </thead>
              <tbody>${crewSummaryHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    bindDropzone('pick-dropzone', 'pick-file-input');

    const crews = getSortedCrews(data);
    const ctxC = document.getElementById('chart-pick-crews');
    if (ctxC) {
      charts.pickCrews = new Chart(ctxC.getContext('2d'), {
        type: 'bar',
        data: {
          labels: crews.map(k => `Tripulación ${k}`),
          datasets: [
            { label: 'Recolecciones', data: crews.map(k => data.filter(r => r.crew === k).length), backgroundColor: '#059669', borderRadius: 5 }
          ]
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: { x: { ticks: { color: cColors.text }, grid: { display: false } }, y: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } } }
        }
      });
    }

    const topPickers = pickerRanking.slice(0, 10);
    const ctxU = document.getElementById('chart-pick-users');
    if (ctxU) {
      charts.pickUsers = new Chart(ctxU.getContext('2d'), {
        type: 'bar',
        data: {
          labels: topPickers.map(p => shortChartLabel(p.u)),
          datasets: [
            { label: 'Recolecciones', data: topPickers.map(p => p.movs), backgroundColor: '#059669', borderRadius: 4 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: { x: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } }, y: { ticks: { color: cColors.text }, grid: { display: false } } }
        }
      });
    }
  }

  function computeMejoresSummary() {
    const cargas = getFilteredCargas();
    const descargas = getFilteredDescargas();
    const movs = getFilteredMovimientos();
    const picking = state.pickingUnlocked ? getFilteredPicking() : [];

    const crews = ['A', 'B', 'C', 'D'];
    const crewMap = {};
    crews.forEach(k => {
      crewMap[k] = { crew: k, cargas: 0, descargas: 0, movs: 0, picking: 0, cajas: 0, totalOps: 0 };
    });

    cargas.forEach(r => { if (crewMap[r.crew]) crewMap[r.crew].cargas++; });
    descargas.forEach(r => { if (crewMap[r.crew]) crewMap[r.crew].descargas++; });
    movs.forEach(r => {
      if (crewMap[r.crew]) {
        crewMap[r.crew].movs++;
        crewMap[r.crew].cajas += r.cantidad;
      }
    });
    picking.forEach(r => {
      if (crewMap[r.crew]) {
        crewMap[r.crew].picking++;
        crewMap[r.crew].cajas += r.cantidad;
      }
    });

    const crewRanking = Object.values(crewMap).map(c => {
      c.totalOps = c.cargas + c.descargas + c.movs + c.picking;
      c.points = 0;
      c.areasWon = [];
      return c;
    });

    // Puntaje equilibrado por cada módulo activo (4 pts 1ro, 3 pts 2do, 2 pts 3ro, 1 pt 4to)
    [
      { field: 'cargas', label: 'Cargas' },
      { field: 'descargas', label: 'Descargas' },
      { field: 'movs', label: 'Montacargas' },
      { field: 'picking', label: 'Picking' }
    ].forEach(({ field, label }) => {
      const hasData = crewRanking.some(c => c[field] > 0);
      if (!hasData) return;
      const ordered = [...crewRanking].sort((a, b) => b[field] - a[field] || b.cajas - a.cajas);
      ordered.forEach((c, idx) => {
        if (c[field] > 0) c.points += (4 - idx);
      });
      if (ordered[0] && ordered[0][field] > 0) ordered[0].areasWon.push(label);
    });

    crewRanking.sort((a, b) => b.points - a.points || b.totalOps - a.totalOps || b.cajas - a.cajas);
    const bestCrewOverall = crewRanking[0] && crewRanking[0].totalOps > 0 ? crewRanking[0] : null;

    const pickWinner = (field) => {
      const sorted = [...crewRanking].sort((a, b) => b[field] - a[field] || b.cajas - a.cajas);
      return sorted[0] && sorted[0][field] > 0 ? sorted[0] : null;
    };
    const bestCrewCargas = pickWinner('cargas');
    const bestCrewDescargas = pickWinner('descargas');
    const bestCrewMovs = pickWinner('movs');
    const bestCrewPicking = pickWinner('picking');

    const forkMap = {};
    movs.forEach(r => {
      if (!forkMap[r.usuario]) forkMap[r.usuario] = { u: r.usuario, p999: 0, s401: 0, total: 0, cajas: 0, pallets: new Set(), shifts: {} };
      const u = forkMap[r.usuario];
      if (r.concepto === '999') u.p999++;
      if (r.concepto === '401') u.s401++;
      u.total++;
      u.cajas += r.cantidad;
      if (r.noPallet && r.noPallet !== '0') u.pallets.add(r.noPallet);
      u.shifts[r.shiftKey] = (u.shifts[r.shiftKey] || 0) + 1;
    });
    const topForklift = Object.values(forkMap).map(u => {
      u.topShift = Object.entries(u.shifts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      return u;
    }).sort((a, b) => b.total - a.total || b.cajas - a.cajas).slice(0, 10);

    const pickMap = {};
    picking.forEach(r => {
      if (!pickMap[r.usuario]) pickMap[r.usuario] = { u: r.usuario, movs: 0, cajas: 0, skus: new Set(), shifts: {} };
      const p = pickMap[r.usuario];
      p.movs++;
      p.cajas += r.cantidad;
      if (r.sku) p.skus.add(r.sku);
      p.shifts[r.shiftKey] = (p.shifts[r.shiftKey] || 0) + 1;
    });
    const topPickers = Object.values(pickMap).map(p => {
      p.topShift = Object.entries(p.shifts).sort((a, b) => b[1] - a[1])[0]?.[0] || '-';
      return p;
    }).sort((a, b) => b.movs - a.movs || b.cajas - a.cajas).slice(0, 10);

    const buildOpList = (list, boxFn) => {
      const m = {};
      list.forEach(r => {
        const k = (r.operador || '').trim();
        if (!k || k === '-' || k === 'SIN OPERADOR') return;
        if (!m[k]) m[k] = { operador: k, count: 0, cajas: 0, crew: r.crew };
        m[k].count++;
        m[k].cajas += (boxFn(r) || 0);
      });
      return Object.values(m).sort((a, b) => b.count - a.count || b.cajas - a.cajas).slice(0, 10);
    };
    const topCargasOps = buildOpList(cargas, r => r.escaneada || r.solicitada);
    const topDescargasOps = buildOpList(descargas, r => r.escaneada || r.esperada);

    return {
      pickingUnlocked: state.pickingUnlocked,
      totalOps: cargas.length + descargas.length + movs.length + picking.length,
      cargasCount: cargas.length,
      descargasCount: descargas.length,
      movsCount: movs.length,
      pickingCount: picking.length,
      cargasCajas: Math.round(cargas.reduce((a, b) => a + (b.escaneada || b.solicitada || 0), 0)),
      descargasCajas: Math.round(descargas.reduce((a, b) => a + (b.escaneada || b.esperada || 0), 0)),
      movsCajas: Math.round(movs.reduce((a, b) => a + b.cantidad, 0)),
      pickingCajas: Math.round(picking.reduce((a, b) => a + b.cantidad, 0)),
      crewRanking,
      bestCrewOverall,
      bestCrewCargas,
      bestCrewDescargas,
      bestCrewMovs,
      bestCrewPicking,
      topForklift,
      topPickers,
      topCargasOps,
      topDescargasOps
    };
  }

  function medalBadge(idx) {
    if (idx === 0) return '<span class="text-base" title="1er Lugar">🥇</span>';
    if (idx === 1) return '<span class="text-base" title="2do Lugar">🥈</span>';
    if (idx === 2) return '<span class="text-base" title="3er Lugar">🥉</span>';
    return `<span class="font-mono-num text-[var(--text-muted)]">#${idx + 1}</span>`;
  }

  function renderMejores() {
    const container = document.getElementById('view-container');
    const isDark = state.theme === 'dark';
    const cColors = {
      grid: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)',
      text: isDark ? '#94A3B8' : '#475569'
    };

    const s = computeMejoresSummary();
    const bestFork = s.topForklift[0] || null;
    const bestPick = s.topPickers[0] || null;
    const bestCargaOp = s.topCargasOps[0] || null;
    const bestDescargaOp = s.topDescargasOps[0] || null;

    const bestForkInfo = bestFork && DIR ? DIR.resolve(bestFork.u) : null;
    const bestPickInfo = bestPick && DIR ? DIR.resolve(bestPick.u) : null;

    container.innerHTML = `
      <div class="surface-card p-4 mb-5 flex flex-col sm:flex-row items-center justify-between gap-4 border border-amber-500/30 bg-gradient-to-r from-amber-500/10 via-[#C0D838]/10 to-emerald-500/10">
        <div class="flex items-center gap-3.5">
          <div class="w-11 h-11 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center shrink-0 text-xl">🏆</div>
          <div>
            <div class="font-display text-sm font-extrabold tracking-tight">Ceremonia de Reconocimiento Mensual</div>
            <div class="text-xs text-[var(--text-muted)]">${s.pickingUnlocked ? 'Descubre al instante la Tripulación Ganadora, el Montacarguista del Mes y el Picker del Mes con toda la información consolidada.' : 'Descubre al instante la Tripulación Ganadora y el Montacarguista del Mes con toda la información consolidada.'}</div>
          </div>
        </div>
        <button type="button" id="btn-reveal-winners" class="ceremony-btn-glow px-5 py-2.5 rounded-xl font-display text-xs font-extrabold uppercase tracking-wider flex items-center gap-2 shrink-0 cursor-pointer">
          <i data-lucide="sparkles" class="w-4 h-4"></i>
          <span>Revelar Ganadores del Mes</span>
        </button>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 ${s.pickingUnlocked ? 'xl:grid-cols-4' : 'xl:grid-cols-3'} gap-4 mb-5">
        <div class="surface-card p-5 border-l-4 border-indigo-500 bg-gradient-to-br from-indigo-500/10 to-transparent">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-display font-bold uppercase tracking-wider text-indigo-400">Tripulación que Más Cargó</span>
            <span class="text-xl">🚛</span>
          </div>
          <div class="font-display text-2xl font-extrabold mt-1">${s.bestCrewCargas ? `Tripulación ${s.bestCrewCargas.crew}` : 'Sin datos'}</div>
          <div class="text-xs text-[var(--text-muted)] mt-1">
            ${s.bestCrewCargas ? `<strong class="text-[var(--text-primary)]">${s.bestCrewCargas.cargas.toLocaleString()}</strong> embarques cargados` : 'Sin datos de Cargas'}
          </div>
        </div>

        <div class="surface-card p-5 border-l-4 border-pink-500 bg-gradient-to-br from-pink-500/10 to-transparent">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-display font-bold uppercase tracking-wider text-pink-400">Tripulación que Más Descargó</span>
            <span class="text-xl">📥</span>
          </div>
          <div class="font-display text-2xl font-extrabold mt-1">${s.bestCrewDescargas ? `Tripulación ${s.bestCrewDescargas.crew}` : 'Sin datos'}</div>
          <div class="text-xs text-[var(--text-muted)] mt-1">
            ${s.bestCrewDescargas ? `<strong class="text-[var(--text-primary)]">${s.bestCrewDescargas.descargas.toLocaleString()}</strong> descargas completadas` : 'Sin datos de Descargas'}
          </div>
        </div>

        <div class="surface-card p-5 border-l-4 border-amber-500 bg-gradient-to-br from-amber-500/10 to-transparent">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-display font-bold uppercase tracking-wider text-amber-400">Más Movimientos Sin Picking</span>
            <span class="text-xl">🏗️</span>
          </div>
          <div class="font-display text-2xl font-extrabold mt-1">${s.bestCrewMovs ? `Tripulación ${s.bestCrewMovs.crew}` : 'Sin datos'}</div>
          <div class="text-xs text-[var(--text-muted)] mt-1">
            ${s.bestCrewMovs ? `<strong class="text-[var(--text-primary)]">${s.bestCrewMovs.movs.toLocaleString()}</strong> movs · Precargas y Cargas` : 'Sin movimientos cargados'}
          </div>
          ${bestFork ? `<div class="text-[11px] text-amber-300 mt-1.5 truncate" title="${bestForkInfo ? bestForkInfo.nombre : bestFork.u}">🥇 <strong>${bestForkInfo ? bestForkInfo.nombre : bestFork.u}</strong> · ${bestFork.total.toLocaleString()}</div>` : ''}
        </div>

        ${s.pickingUnlocked ? `
        <div class="surface-card p-5 border-l-4 border-emerald-500 bg-gradient-to-br from-emerald-500/10 to-transparent">
          <div class="flex items-center justify-between">
            <span class="text-[10px] font-display font-bold uppercase tracking-wider text-emerald-400">Tripulación con Mejor Picking</span>
            <span class="text-xl">📦</span>
          </div>
          <div class="font-display text-2xl font-extrabold mt-1">${s.bestCrewPicking ? `Tripulación ${s.bestCrewPicking.crew}` : 'Sin datos'}</div>
          <div class="text-xs text-[var(--text-muted)] mt-1">
            ${s.bestCrewPicking ? `<strong class="text-[var(--text-primary)]">${s.bestCrewPicking.picking.toLocaleString()}</strong> recolecciones` : 'Sin datos de Picking'}
          </div>
          ${bestPick ? `<div class="text-[11px] text-emerald-300 mt-1.5 truncate" title="${bestPickInfo ? bestPickInfo.nombre : bestPick.u}">🥇 <strong>${bestPickInfo ? bestPickInfo.nombre : bestPick.u}</strong> · ${bestPick.movs.toLocaleString()}</div>` : ''}
        </div>
        ` : ''}
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="surface-card p-5 lg:col-span-6">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Comparativa de Tripulaciones por Área</h3>
          <div class="h-64"><canvas id="chart-best-crews"></canvas></div>
        </div>
        <div class="surface-card p-5 lg:col-span-6">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Desempeño por Tripulación · 🏆 Líder por Área</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Tripulación</th><th>Cargas</th><th>Descargas</th><th>Movimientos</th>${s.pickingUnlocked ? '<th>Picking</th>' : ''}<th>Cajas</th>
                </tr>
              </thead>
              <tbody>
                ${s.crewRanking.map(c => `
                  <tr>
                    <td>${S.crewBadge(c.crew)}</td>
                    <td class="font-mono-num ${s.bestCrewCargas && s.bestCrewCargas.crew === c.crew ? 'font-extrabold text-indigo-400' : ''}">${s.bestCrewCargas && s.bestCrewCargas.crew === c.crew ? '🏆 ' : ''}${c.cargas.toLocaleString()}</td>
                    <td class="font-mono-num ${s.bestCrewDescargas && s.bestCrewDescargas.crew === c.crew ? 'font-extrabold text-pink-400' : ''}">${s.bestCrewDescargas && s.bestCrewDescargas.crew === c.crew ? '🏆 ' : ''}${c.descargas.toLocaleString()}</td>
                    <td class="font-mono-num ${s.bestCrewMovs && s.bestCrewMovs.crew === c.crew ? 'font-extrabold text-amber-400' : ''}">${s.bestCrewMovs && s.bestCrewMovs.crew === c.crew ? '🏆 ' : ''}${c.movs.toLocaleString()}</td>
                    ${s.pickingUnlocked ? `<td class="font-mono-num ${s.bestCrewPicking && s.bestCrewPicking.crew === c.crew ? 'font-extrabold text-emerald-400' : ''}">${s.bestCrewPicking && s.bestCrewPicking.crew === c.crew ? '🏆 ' : ''}${c.picking.toLocaleString()}</td>` : ''}
                    <td class="font-mono-num">${Math.round(c.cajas).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="surface-card p-5 lg:col-span-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Gráfica Top 10 Montacarguistas</h3>
          <div class="h-80"><canvas id="chart-best-forklift"></canvas></div>
        </div>
        <div class="surface-card p-5 lg:col-span-7">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Top 10 Montacarguistas del Mes</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Top</th><th>Montacarguista</th><th>Turno</th><th>Precargas</th><th>Cargas</th><th>Total Movs</th><th>Pallets</th><th>Cajas</th>
                </tr>
              </thead>
              <tbody>
                ${!s.topForklift.length ? '<tr><td colspan="8" class="text-center py-6 text-[var(--text-muted)]">Sin datos de Movimientos Montacarguista.</td></tr>' : s.topForklift.map((u, idx) => `
                  <tr>
                    <td>${medalBadge(idx)}</td>
                    <td>${formatUserCell(u.u)}</td>
                    <td>${S.shiftBadge(u.topShift)}</td>
                    <td class="font-mono-num font-bold text-amber-500">${u.p999.toLocaleString()}</td>
                    <td class="font-mono-num font-bold text-sky-500">${u.s401.toLocaleString()}</td>
                    <td class="font-mono-num font-extrabold">${u.total.toLocaleString()}</td>
                    <td class="font-mono-num">${u.pallets.size.toLocaleString()}</td>
                    <td class="font-mono-num">${Math.round(u.cajas).toLocaleString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      ${s.pickingUnlocked ? `
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 mb-5">
        <div class="surface-card p-5 lg:col-span-5">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Gráfica Top 10 Pickers</h3>
          <div class="h-80"><canvas id="chart-best-pickers"></canvas></div>
        </div>
        <div class="surface-card p-5 lg:col-span-7">
          <h3 class="font-display text-xs font-bold uppercase tracking-wider text-[var(--text-muted)] mb-3">Top 10 Pickers del Mes</h3>
          <div class="overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>Top</th><th>Picker</th><th>Turno</th><th>Recolecciones</th><th>Cajas</th><th>SKUs</th><th>Prom. Cajas/Mov</th>
                </tr>
              </thead>
              <tbody>
                ${!s.topPickers.length ? '<tr><td colspan="7" class="text-center py-6 text-[var(--text-muted)]">Sin datos de Productividad Picking.</td></tr>' : s.topPickers.map((p, idx) => `
                  <tr>
                    <td>${medalBadge(idx)}</td>
                    <td>${formatUserCell(p.u)}</td>
                    <td>${S.shiftBadge(p.topShift)}</td>
                    <td class="font-mono-num font-extrabold text-emerald-500">${p.movs.toLocaleString()}</td>
                    <td class="font-mono-num font-bold">${Math.round(p.cajas).toLocaleString()}</td>
                    <td class="font-mono-num">${p.skus.size.toLocaleString()}</td>
                    <td class="font-mono-num">${p.movs ? (p.cajas / p.movs).toFixed(1) : '0.0'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      ` : ''}
    `;

    const ctxCrew = document.getElementById('chart-best-crews');
    if (ctxCrew) {
      const crewDatasets = [
        { label: 'Cargas', data: s.crewRanking.map(c => c.cargas), backgroundColor: '#6366F1', borderRadius: 4 },
        { label: 'Descargas', data: s.crewRanking.map(c => c.descargas), backgroundColor: '#EC4899', borderRadius: 4 },
        { label: 'Montacargas', data: s.crewRanking.map(c => c.movs), backgroundColor: '#D97706', borderRadius: 4 }
      ];
      if (s.pickingUnlocked) {
        crewDatasets.push({ label: 'Picking', data: s.crewRanking.map(c => c.picking), backgroundColor: '#059669', borderRadius: 4 });
      }
      charts.bestCrews = new Chart(ctxCrew.getContext('2d'), {
        type: 'bar',
        data: {
          labels: s.crewRanking.map(c => `Tripulación ${c.crew}`),
          datasets: crewDatasets
        },
        options: {
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: {
            x: { ticks: { color: cColors.text }, grid: { display: false } },
            y: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } }
          }
        }
      });
    }

    const ctxFork = document.getElementById('chart-best-forklift');
    if (ctxFork && s.topForklift.length) {
      charts.bestForklift = new Chart(ctxFork.getContext('2d'), {
        type: 'bar',
        data: {
          labels: s.topForklift.map(u => shortChartLabel(u.u)),
          datasets: [
            { label: 'Precargas', data: s.topForklift.map(u => u.p999), backgroundColor: '#D97706', borderRadius: 4 },
            { label: 'Cargas', data: s.topForklift.map(u => u.s401), backgroundColor: '#0284C7', borderRadius: 4 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: {
            x: { stacked: true, beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } },
            y: { stacked: true, ticks: { color: cColors.text }, grid: { display: false } }
          }
        }
      });
    }

    const ctxPick = document.getElementById('chart-best-pickers');
    if (ctxPick && s.topPickers.length) {
      charts.bestPickers = new Chart(ctxPick.getContext('2d'), {
        type: 'bar',
        data: {
          labels: s.topPickers.map(p => shortChartLabel(p.u)),
          datasets: [
            { label: 'Recolecciones', data: s.topPickers.map(p => p.movs), backgroundColor: '#059669', borderRadius: 4 }
          ]
        },
        options: {
          indexAxis: 'y',
          responsive: true, maintainAspectRatio: false,
          plugins: { legend: { position: 'top', labels: { color: cColors.text, boxWidth: 11 } } },
          scales: {
            x: { beginAtZero: true, grace: '14%', ticks: { color: cColors.text }, grid: { color: cColors.grid } },
            y: { ticks: { color: cColors.text }, grid: { display: false } }
          }
        }
      });
    }

    const revealBtn = document.getElementById('btn-reveal-winners');
    if (revealBtn) {
      revealBtn.addEventListener('click', () => openWinnersCeremony(s));
    }
  }

  let confettiAnimId = null;

  function launchBalloons() {
    document.querySelectorAll('.ceremony-balloon').forEach(el => el.remove());
    const colors = ['#F59E0B', '#C0D838', '#10B981', '#0EA5E9', '#F43F5E', '#A855F7'];
    for (let i = 0; i < 14; i++) {
      const wrap = document.createElement('div');
      wrap.className = 'ceremony-balloon';
      wrap.style.left = `${4 + (i * 6.8) + (Math.random() * 3)}%`;
      wrap.style.setProperty('--dur', `${5.2 + Math.random() * 3.2}s`);
      wrap.style.setProperty('--sway', `${(Math.random() > 0.5 ? 1 : -1) * (18 + Math.random() * 30)}px`);
      wrap.style.animationDelay = `${Math.random() * 0.9}s`;
      const color = colors[i % colors.length];
      const size = 42 + Math.round(Math.random() * 18);
      wrap.innerHTML = `
        <svg width="${size}" height="${Math.round(size * 1.45)}" viewBox="0 0 60 88" fill="none">
          <ellipse cx="30" cy="30" rx="23" ry="28" fill="${color}"/>
          <ellipse cx="22" cy="20" rx="6" ry="10" fill="rgba(255,255,255,0.32)" transform="rotate(-18 22 20)"/>
          <polygon points="30,58 25,63 35,63" fill="${color}"/>
          <path d="M30 63 Q34 72 28 80 T31 88" stroke="rgba(255,255,255,0.6)" stroke-width="1.5" fill="none"/>
        </svg>
      `;
      document.body.appendChild(wrap);
      setTimeout(() => wrap.remove(), 9000);
    }
  }

  function launchConfetti(canvas) {
    if (!canvas) return;
    if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
    const ctx = canvas.getContext('2d');
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    const palette = ['#C0D838', '#F59E0B', '#FDE047', '#10B981', '#0EA5E9', '#F43F5E', '#FFFFFF'];
    const particles = [];
    const spawnBurst = (originX, originY, dir) => {
      for (let i = 0; i < 85; i++) {
        const angle = (dir === 'left' ? -0.9 : -2.24) + (Math.random() - 0.5) * 1.1;
        const speed = 7 + Math.random() * 11;
        particles.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 3,
          w: 7 + Math.random() * 6,
          h: 4 + Math.random() * 5,
          color: palette[Math.floor(Math.random() * palette.length)],
          rot: Math.random() * Math.PI * 2,
          vRot: (Math.random() - 0.5) * 0.25,
          alpha: 1
        });
      }
    };

    spawnBurst(0, canvas.height * 0.65, 'left');
    spawnBurst(canvas.width, canvas.height * 0.65, 'right');
    for (let i = 0; i < 70; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: -20 - Math.random() * 240,
        vx: (Math.random() - 0.5) * 3.5,
        vy: 2.5 + Math.random() * 3.8,
        w: 7 + Math.random() * 6,
        h: 4 + Math.random() * 5,
        color: palette[Math.floor(Math.random() * palette.length)],
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.2,
        alpha: 1
      });
    }

    let frames = 0;
    const tick = () => {
      frames++;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = 0;
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.16;
        p.vx *= 0.99;
        p.rot += p.vRot;
        if (frames > 220) p.alpha -= 0.012;
        if (p.alpha > 0 && p.y < canvas.height + 40) {
          alive++;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
      });
      if (alive > 0 && document.getElementById('celebration-overlay')) {
        confettiAnimId = requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    };
    confettiAnimId = requestAnimationFrame(tick);
  }

  function openWinnersCeremony(s) {
    if (!s || (!s.bestCrewOverall && !s.topForklift.length && !s.topPickers.length)) {
      showToast('⚠️ Primero carga al menos un reporte para calcular a los ganadores');
      return;
    }

    const existing = document.getElementById('celebration-overlay');
    if (existing) existing.remove();

    const bestCrew = s.bestCrewOverall;
    const bestFork = s.topForklift[0] || null;
    const bestPick = s.topPickers[0] || null;
    const forkInfo = bestFork && DIR ? DIR.resolve(bestFork.u) : null;
    const pickInfo = bestPick && DIR ? DIR.resolve(bestPick.u) : null;

    const overlay = document.createElement('div');
    overlay.id = 'celebration-overlay';
    overlay.className = 'fixed inset-0 z-[90] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto';
    overlay.innerHTML = `
      <canvas id="celebration-confetti" class="fixed inset-0 pointer-events-none z-[92]"></canvas>
      <div class="relative z-[94] w-full max-w-5xl my-auto">
        <div class="text-center mb-6">
          <div class="inline-flex items-center gap-2 px-4 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-display font-bold uppercase tracking-widest mb-2">
            ✨ Cuadro de Honor · Traxión Control Tower ✨
          </div>
          <h2 class="font-display text-2xl sm:text-3xl font-extrabold text-white tracking-tight">Ganadores del Mes</h2>
          <p class="text-xs text-slate-300 mt-1">Reconocimiento oficial con base en toda la operación consolidada</p>
        </div>

        <div class="grid grid-cols-1 ${s.pickingUnlocked ? 'md:grid-cols-3' : 'md:grid-cols-2'} gap-5 mb-6">
          <div class="ceremony-frame" style="animation-delay: 0.05s;">
            <div class="ceremony-frame-inner text-center flex flex-col justify-between">
              <div>
                <div class="text-4xl mb-2">🏆</div>
                <div class="text-[11px] font-display font-bold uppercase tracking-widest text-amber-400">Tripulación del Mes</div>
                <div class="font-display text-3xl font-extrabold text-white mt-2">
                  ${bestCrew ? `Tripulación ${bestCrew.crew}` : 'Sin datos'}
                </div>
                ${bestCrew ? `
                  <div class="inline-block mt-2 px-3 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 font-mono-num text-xs font-bold">
                    ${bestCrew.points} pts · ${bestCrew.totalOps.toLocaleString()} ops
                  </div>
                ` : ''}
              </div>
              ${bestCrew ? `
                <div class="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                  ${bestCrew.areasWon.length ? `<div class="text-[#C0D838] font-bold">Líder en: ${bestCrew.areasWon.join(' · ')}</div>` : ''}
                  <div>Cargas: <strong class="text-white">${bestCrew.cargas.toLocaleString()}</strong> · Descargas: <strong class="text-white">${bestCrew.descargas.toLocaleString()}</strong></div>
                  <div>Montacargas: <strong class="text-white">${bestCrew.movs.toLocaleString()}</strong>${s.pickingUnlocked ? ` · Picking: <strong class="text-white">${bestCrew.picking.toLocaleString()}</strong>` : ''}</div>
                </div>
              ` : ''}
            </div>
          </div>

          <div class="ceremony-frame" style="animation-delay: 0.25s;">
            <div class="ceremony-frame-inner text-center flex flex-col justify-between">
              <div>
                <div class="text-4xl mb-2">🥇</div>
                <div class="text-[11px] font-display font-bold uppercase tracking-widest text-[#C0D838]">Montacarguista del Mes</div>
                <div class="font-display text-lg font-extrabold text-white mt-2 leading-snug">
                  ${bestFork ? (forkInfo ? forkInfo.nombre : bestFork.u) : 'Sin datos'}
                </div>
                ${bestFork ? `
                  <div class="text-[11px] font-mono-num text-slate-400 mt-1">
                    ${forkInfo && forkInfo.found ? `${forkInfo.id}${forkInfo.puesto ? ' · ' + forkInfo.puesto : ''}` : bestFork.u}
                  </div>
                  <div class="inline-block mt-2 px-3 py-1 rounded-full bg-[#C0D838]/20 border border-[#C0D838]/40 text-[#C0D838] font-mono-num text-xs font-bold">
                    ${bestFork.total.toLocaleString()} movimientos
                  </div>
                ` : ''}
              </div>
              ${bestFork ? `
                <div class="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                  <div>Precargas: <strong class="text-amber-400">${bestFork.p999.toLocaleString()}</strong> · Cargas: <strong class="text-sky-400">${bestFork.s401.toLocaleString()}</strong></div>
                  <div>Cajas movidas: <strong class="text-white">${Math.round(bestFork.cajas).toLocaleString()}</strong> · Turno: <strong class="text-white">${bestFork.topShift}</strong></div>
                </div>
              ` : ''}
            </div>
          </div>

          ${s.pickingUnlocked ? `
          <div class="ceremony-frame" style="animation-delay: 0.45s;">
            <div class="ceremony-frame-inner text-center flex flex-col justify-between">
              <div>
                <div class="text-4xl mb-2">📦</div>
                <div class="text-[11px] font-display font-bold uppercase tracking-widest text-emerald-400">Picker del Mes</div>
                <div class="font-display text-lg font-extrabold text-white mt-2 leading-snug">
                  ${bestPick ? (pickInfo ? pickInfo.nombre : bestPick.u) : 'Sin datos'}
                </div>
                ${bestPick ? `
                  <div class="text-[11px] font-mono-num text-slate-400 mt-1">
                    ${pickInfo && pickInfo.found ? `${pickInfo.id}${pickInfo.puesto ? ' · ' + pickInfo.puesto : ''}` : bestPick.u}
                  </div>
                  <div class="inline-block mt-2 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono-num text-xs font-bold">
                    ${bestPick.movs.toLocaleString()} recolecciones
                  </div>
                ` : ''}
              </div>
              ${bestPick ? `
                <div class="mt-4 pt-3 border-t border-white/10 text-[11px] text-slate-300 space-y-1">
                  <div>Cajas recolectadas: <strong class="text-white">${Math.round(bestPick.cajas).toLocaleString()}</strong></div>
                  <div>SKUs surtidos: <strong class="text-emerald-400">${bestPick.skus.size.toLocaleString()}</strong> · Turno: <strong class="text-white">${bestPick.topShift}</strong></div>
                </div>
              ` : ''}
            </div>
          </div>
          ` : ''}
        </div>

        <div class="flex flex-wrap items-center justify-center gap-3">
          <button type="button" id="btn-ceremony-replay" class="ceremony-btn-glow px-5 py-2.5 rounded-xl font-display text-xs font-extrabold uppercase tracking-wider cursor-pointer">
            🎉 Lanzar más confeti y globos
          </button>
          <button type="button" id="btn-ceremony-close" class="px-5 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white border border-white/20 font-display text-xs font-bold uppercase tracking-wider cursor-pointer transition">
            Cerrar
          </button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    const closeCeremony = () => {
      if (confettiAnimId) cancelAnimationFrame(confettiAnimId);
      document.querySelectorAll('.ceremony-balloon').forEach(el => el.remove());
      overlay.remove();
    };

    document.getElementById('btn-ceremony-close').addEventListener('click', closeCeremony);
    document.getElementById('btn-ceremony-replay').addEventListener('click', () => {
      launchConfetti(document.getElementById('celebration-confetti'));
      launchBalloons();
    });
    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) closeCeremony();
    });

    launchConfetti(document.getElementById('celebration-confetti'));
    launchBalloons();
  }

    async function init() {
    const savedTheme = localStorage.getItem(STORAGE_KEY_THEME) || 'dark';
    await loadFromStorage();

    document.querySelectorAll('[data-nav-view]').forEach(btn => {
      btn.addEventListener('click', () => {
        setActiveView(btn.getAttribute('data-nav-view'));
      });
    });

    document.getElementById('btn-toggle-sidebar').addEventListener('click', () => {
      state.sidebarCollapsed = !state.sidebarCollapsed;
      document.getElementById('app-sidebar').classList.toggle('collapsed', state.sidebarCollapsed);
      document.getElementById('app-sidebar').style.width = state.sidebarCollapsed ? '72px' : '248px';
    });

    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      applyTheme(state.theme === 'dark' ? 'light' : 'dark');
    });

    syncPickingVisibility();

    document.getElementById('global-filter-crew').addEventListener('change', (e) => { state.filters.crew = e.target.value; render(); });
    document.getElementById('global-filter-shift').addEventListener('change', (e) => { state.filters.shift = e.target.value; render(); });
    document.getElementById('global-date-from').addEventListener('change', (e) => { state.filters.dateFrom = e.target.value; render(); });
    document.getElementById('global-date-to').addEventListener('change', (e) => { state.filters.dateTo = e.target.value; render(); });
    document.getElementById('global-search').addEventListener('input', (e) => {
      const val = e.target.value;
      const trimmed = val.trim();
      if (trimmed === 'DesarrolloPick' || trimmed === 'OcultarPick') {
        state.pickingUnlocked = trimmed === 'OcultarPick' ? false : !state.pickingUnlocked;
        state.filters.search = '';
        e.target.value = '';
        syncPickingVisibility();
        if (!state.pickingUnlocked && state.activeView === 'picking') {
          showToast('🔒 Módulo Productividad Picking ocultado');
          setActiveView('cargas');
        } else {
          showToast(state.pickingUnlocked ? '🔓 Módulo Productividad Picking desbloqueado' : '🔒 Módulo Productividad Picking ocultado');
          render();
        }
        return;
      }
      state.filters.search = val;
      render();
    });

    document.getElementById('btn-clear-filters').addEventListener('click', () => {
      state.filters.crew = 'ALL';
      state.filters.shift = 'ALL';
      state.filters.search = '';
      state.filters.wmsTipo = 'ALL';
      state.filters.descargaTipo = 'ALL';
      state.filters.movTipo = 'ALL';
      document.getElementById('global-filter-crew').value = 'ALL';
      document.getElementById('global-filter-shift').value = 'ALL';
      document.getElementById('global-search').value = '';
      syncDateBounds(false);
      render();
    });

    document.getElementById('btn-clear-data').addEventListener('click', async () => {
      if (state.activeView === 'descargas') {
        await DB.remove(STORAGE_KEY_DESCARGAS);
        state.descargasRecords = [];
        state.descargasMeta = { fileName: null, loadedFiles: [] };
        showToast('🗑️ Datos de Descargas limpiados');
      } else if (state.activeView === 'movimientos' || state.activeView === 'picking') {
        await DB.remove(STORAGE_KEY_MOVIMIENTOS);
        await DB.remove(STORAGE_KEY_PICKING);
        state.movimientosRecords = [];
        state.movimientosMeta = { fileName: null, loadedFiles: [] };
        state.pickingRecords = [];
        state.pickingMeta = { fileName: null, loadedFiles: [] };
        showToast('🗑️ Datos de Movimientos y Picking limpiados');
      } else {
        await DB.remove(STORAGE_KEY_CARGAS);
        state.records = [];
        state.meta = { fileName: null, shifted: false, loadedFiles: [] };
        showToast('🗑️ Datos de Cargas limpiados');
      }
      state.filters.dateFrom = '';
      state.filters.dateTo = '';
      document.getElementById('global-date-from').value = '';
      document.getElementById('global-date-to').value = '';
      render();
    });

    const topFi = document.getElementById('topbar-file-input');
    if (topFi) {
      topFi.addEventListener('change', (e) => {
        if (e.target.files.length) handleFiles(e.target.files);
        topFi.value = '';
      });
    }

    const attFi = document.getElementById('attendance-file-input');
    if (attFi && DIR) {
      attFi.addEventListener('change', (e) => {
        const file = e.target.files[0];
        attFi.value = '';
        if (!file) return;
        DIR.parseAttendanceFile(file, async (res) => {
          if (!res.ok) {
            showToast(`⚠️ ${res.error}`);
            return;
          }
          const stats = DIR.mergeEntries(res.entries);
          await DB.set(STORAGE_KEY_DIRECTORY, DIR.getMap());
          updateAttendanceBadge();
          render();
          showToast(`✓ Asistencia actualizada: ${stats.uniquePeople} personas (+${stats.added} IDs nuevos, ${stats.updated} actualizados)`);
        });
      });
    }

    document.getElementById('btn-export-excel').addEventListener('click', () => {
      let res;
      if (state.activeView === 'descargas') res = E.exportDescargasToExcel(getFilteredDescargas());
      else if (state.activeView === 'movimientos') res = E.exportMovimientosToExcel(getFilteredMovimientos());
      else if (state.activeView === 'picking') res = E.exportPickingToExcel(getFilteredPicking());
      else if (state.activeView === 'mejores') res = E.exportMejoresToExcel(computeMejoresSummary());
      else res = E.exportWmsToExcel(getFilteredCargas());
      if (!res.ok) showToast(`⚠️ ${res.message}`);
      else showToast('📊 Reporte Excel descargado');
    });

    document.getElementById('btn-copy-handover').addEventListener('click', () => {
      let txt;
      if (state.activeView === 'descargas') txt = E.buildDescargasHandoverText(getFilteredDescargas(), state.filters);
      else if (state.activeView === 'movimientos') txt = E.buildMovimientosHandoverText(getFilteredMovimientos(), state.filters);
      else if (state.activeView === 'picking') txt = E.buildPickingHandoverText(getFilteredPicking(), state.filters);
      else if (state.activeView === 'mejores') txt = E.buildMejoresHandoverText(computeMejoresSummary(), state.filters);
      else txt = E.buildHandoverText(getFilteredCargas(), state.filters);
      navigator.clipboard.writeText(txt).then(() => {
        showToast('📋 Entrega de turno copiada');
      }).catch(() => showToast('⚠️ No se pudo copiar'));
    });

    document.getElementById('drawer-close-btn').addEventListener('click', closeDetailDrawer);
    document.getElementById('detail-drawer-backdrop').addEventListener('click', closeDetailDrawer);

    applyTheme(savedTheme);
  }

  window.addEventListener('DOMContentLoaded', init);
})();
