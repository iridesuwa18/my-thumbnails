// presets-view.js — grid view and grouped list view for presets (desktop and mobile)
(function () {
  const esc = TC.util.esc;
  let prefs = { view: 'grid', sort: 'recent', closed: [] };
  try { prefs = { ...prefs, ...JSON.parse(localStorage.getItem('tc_preset_view')) }; } catch (e) {}
  const keep = () => { try { localStorage.setItem('tc_preset_view', JSON.stringify(prefs)); } catch (e) {} };

  document.head.insertAdjacentHTML('beforeend', `<style>
    .pv-bar{display:flex;gap:6px;margin-bottom:8px}
    .pv-bar>*{background:var(--surface2);color:var(--text);border:1px solid var(--border);border-radius:6px;padding:6px 10px;font-size:12px;cursor:pointer}
    .pv-bar select{margin-left:auto}
    .pv-head{width:100%;display:flex;justify-content:space-between;background:none;border:0;border-bottom:1px solid var(--border);color:var(--accent);padding:9px 2px;font-size:12px;font-weight:700;cursor:pointer}
    .pv-row{display:flex;align-items:center;gap:8px;padding:6px 0;cursor:pointer;color:var(--text);font-size:12px}
    .pv-row i{width:48px;aspect-ratio:16/9;background:#222 center/cover;border-radius:4px;flex-shrink:0}
    .pv-row span{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .pv-row .preset-act-btn{flex-shrink:0;width:26px;height:26px;color:#fff}
    .pv-chips{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px}
  </style>`);

  const actions = p => `
    <button class="preset-act-btn" title="Rename" data-pv="rename" data-id="${esc(p.id)}">✎</button>
    <button class="preset-act-btn" title="Move to group" data-pv="group" data-id="${esc(p.id)}">📁</button>
    <button class="preset-act-btn" title="Update with current canvas" data-pv="update" data-id="${esc(p.id)}">↻</button>
    <button class="preset-act-btn danger" title="Delete" data-pv="delete" data-id="${esc(p.id)}">✕</button>`;
  const thumb = p => `style="background-image:url('${p.thumb || ''}')"`;
  const card = p => `<div class="preset-card" data-pv="load" data-id="${esc(p.id)}">
    <div class="preset-thumb" ${thumb(p)}></div><div class="preset-name">${esc(p.name)}</div><div class="preset-actions">${actions(p)}</div></div>`;
  const row = p => `<div class="pv-row" data-pv="load" data-id="${esc(p.id)}"><i ${thumb(p)}></i><span>${esc(p.name)}</span>${actions(p)}</div>`;

  window.presetsViewHTML = function (presets) {
    const list = [...presets].sort(prefs.sort === 'name'
      ? (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })
      : (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    let body;
    if (prefs.view === 'grid') body = `<div class="preset-grid">${list.map(card).join('')}</div>`;
    else {
      const groups = new Map();
      list.forEach(p => { const g = p.group || ''; if (!groups.has(g)) groups.set(g, []); groups.get(g).push(p); });
      body = [...groups.keys()].sort((a, b) => !a - !b || a.localeCompare(b)).map(g => {
        const closed = prefs.closed.includes(g);
        return `<button class="pv-head" data-pv="toggle" data-group="${esc(g)}"><span>${closed ? '▸' : '▾'} ${esc(g || 'Ungrouped')}</span><span>${groups.get(g).length}</span></button>${closed ? '' : groups.get(g).map(row).join('')}`;
      }).join('');
    }
    return `<div class="pv-bar"><button data-pv="view">${prefs.view === 'grid' ? '☰ Group list' : '▦ Grid'}</button>
      <button data-pv="bulk">⬇ Bulk export</button>
      <select data-pv="sort" aria-label="Sort presets"><option value="recent">Newest first</option><option value="name"${prefs.sort === 'name' ? ' selected' : ''}>Name A–Z</option></select></div>${body}`;
  };

  function groupDialog(id) {
    const p = TC.getPresets().find(x => x.id === id);
    const names = [...new Set(TC.getPresets().map(x => x.group).filter(Boolean))].sort();
    document.body.insertAdjacentHTML('beforeend', `<div class="modal-bg" id="pv-modal"><div class="modal">
      <h3>Move to group</h3>
      <div class="pv-chips">${['', ...names].map(n => `<button class="btn btn-ghost" data-name="${esc(n)}">${(p.group || '') === n ? '✓ ' : ''}${esc(n || 'Ungrouped')}</button>`).join('')}</div>
      <input class="prop-input" id="pv-new" placeholder="New group name">
      <div class="modal-actions"><button class="btn btn-ghost" data-cancel>Cancel</button><button class="btn btn-primary" data-create>Create group</button></div>
    </div></div>`);
    const modal = document.getElementById('pv-modal');
    modal.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (!('cancel' in b.dataset)) {
        const name = 'create' in b.dataset ? document.getElementById('pv-new').value.trim() : b.dataset.name;
        if ('create' in b.dataset && !name) return;
        TC.setPresetGroup(id, name);
      }
      modal.remove();
    };
  }

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-pv]'); if (!el) return;
    const { pv, id, group } = el.dataset;
    if (pv === 'load') { TC.loadPreset(id); if (window.closeDrawer) closeDrawer(); }
    else if (pv === 'update') TC.updatePreset(id);
    else if (pv === 'delete') confirmDeletePreset(id);
    else if (pv === 'bulk') bulkExportDialog();
    else if (pv === 'rename') renamePresetDialog(id);
    else if (pv === 'group') groupDialog(id);
    else if (pv === 'view') { prefs.view = prefs.view === 'grid' ? 'list' : 'grid'; keep(); renderPresetsGrid(); }
    else if (pv === 'toggle') {
      prefs.closed = prefs.closed.includes(group) ? prefs.closed.filter(g => g !== group) : [...prefs.closed, group];
      keep(); renderPresetsGrid();
    }
  });
  document.addEventListener('change', e => {
    if (e.target.dataset.pv === 'sort') { prefs.sort = e.target.value; keep(); renderPresetsGrid(); }
  });
})();
