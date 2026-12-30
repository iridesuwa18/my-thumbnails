// shared-ui.js — GitHub progress box + export dialog (desktop and mobile)
(function () {
  const esc = TC.util.esc;
  document.head.insertAdjacentHTML('beforeend', `<style>
    #sync-pill,#sync-box{position:fixed;right:10px;z-index:900;background:var(--surface);color:var(--text);border:1px solid var(--border2);font-size:12px}
    #sync-pill{top:56px;border-radius:99px;padding:7px 12px;cursor:pointer}
    #sync-box{top:94px;width:min(320px,calc(100vw - 20px));max-height:55vh;display:flex;flex-direction:column;border-radius:12px;padding:12px;box-shadow:0 12px 40px rgba(0,0,0,.5)}
    #sync-pill[hidden],#sync-box[hidden]{display:none}
    #sync-box progress{width:100%;accent-color:var(--accent);margin:8px 0}
    #sync-list{overflow-y:auto}
    .sync-row{display:flex;justify-content:space-between;gap:8px;padding:5px 0;border-top:1px solid var(--border)}
    .sync-row span:first-child{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    .sync-row span:last-child{color:var(--muted);text-align:right}
    .sync-row.active span:last-child{color:var(--accent)} .sync-row.failed span:last-child{color:var(--danger)}
    #export-modal label{display:flex;gap:8px;align-items:center;margin:10px 0;font-size:13px;color:var(--text)}
  </style>`);
  document.body.insertAdjacentHTML('beforeend', `
    <button id="sync-pill" hidden></button>
    <div id="sync-box" hidden><div style="display:flex;justify-content:space-between;align-items:center;gap:8px"><strong id="sync-title"></strong><button id="sync-close" aria-label="Close" style="background:none;border:0;color:var(--muted);font-size:16px;padding:4px 8px;cursor:pointer">✕</button></div><progress id="sync-bar"></progress><div id="sync-list"></div></div>
    <div class="modal-bg hidden" id="export-modal"><div class="modal">
      <h3>Export PNG</h3>
      <label id="ex-cur-row"><input type="radio" name="ex" value="cur"> <span id="ex-cur-name"></span></label>
      <label id="ex-upd-row" style="margin-left:22px"><input type="checkbox" id="ex-update"> Also save my changes to it</label>
      <label><input type="radio" name="ex" value="other"> Save under a different preset</label>
      <div id="ex-other">
        <select class="prop-select" id="ex-select"></select>
        <input class="prop-input" id="ex-name" placeholder="New preset name" style="margin-top:8px">
      </div>
      <div class="modal-actions"><button class="btn btn-ghost" id="ex-cancel">Cancel</button><button class="btn btn-primary" id="ex-go">Export</button></div>
    </div></div>`);
  const $ = id => document.getElementById(id);

  let total = 0, hideTimer;
  const busy = () => TC.getJobs().some(j => j.status === 'waiting' || j.status === 'active');
  const hideSync = () => { $('sync-box').hidden = true; if (!busy()) $('sync-pill').hidden = true; };
  $('sync-close').onclick = hideSync;
  TC.on('jobs', () => {
    const jobs = TC.getJobs();
    const left = jobs.filter(j => j.status === 'waiting' || j.status === 'active').length;
    const fail = jobs.filter(j => j.status === 'failed').length;
    const cur = jobs.find(j => j.status === 'active');
    const done = jobs.length - left;
    $('sync-pill').hidden = false;
    $('sync-pill').textContent = left ? `⟳ GitHub ${done}/${jobs.length}` : fail ? `⚠ GitHub: ${fail} failed` : '✓ GitHub synced';
    $('sync-title').textContent = cur ? `${cur.verb} “${cur.name}” (${left} left)` : left ? `${left} waiting` : 'Finished';
    $('sync-bar').max = jobs.length || 1; $('sync-bar').value = done;
    $('sync-list').innerHTML = jobs.map(j => `<div class="sync-row ${j.status}"><span>${esc(j.name)}</span><span>${esc(j.note || (j.status === 'active' ? j.verb + '…' : 'Waiting'))}</span></div>`).join('');
    // open by itself once for each multi-preset run
    if (jobs.length > 1 && total <= 1) $('sync-box').hidden = false;
    total = left ? jobs.length : 0;
    // disappear shortly after a clean finish; failures stay until closed
    clearTimeout(hideTimer);
    if (!left && !fail) hideTimer = setTimeout(hideSync, 4000);
  });
  $('sync-pill').onclick = () => { $('sync-box').hidden = !$('sync-box').hidden; };

  const mode = () => document.querySelector('input[name=ex]:checked').value;
  function refresh() {
    const other = mode() === 'other';
    $('ex-other').hidden = !other;
    $('ex-upd-row').style.display = other ? 'none' : 'flex';
    $('ex-name').hidden = !!$('ex-select').value;
  }
  window.askExport = function () {
    const cur = TC.getCurrentPreset();
    $('ex-cur-row').style.display = cur ? 'flex' : 'none';
    $('ex-cur-name').textContent = cur ? `Use current preset “${cur.name}”` : '';
    document.querySelector(`input[name=ex][value=${cur ? 'cur' : 'other'}]`).checked = true;
    $('ex-update').checked = false; $('ex-name').value = '';
    $('ex-select').innerHTML = '<option value="">New preset…</option>' + TC.getPresets().filter(p => p !== cur)
      .map(p => `<option value="${esc(p.id)}">Replace “${esc(p.name)}”</option>`).join('');
    refresh();
    $('export-modal').classList.remove('hidden');
  };
  $('export-modal').addEventListener('change', refresh);
  $('ex-cancel').onclick = () => $('export-modal').classList.add('hidden');
  $('ex-go').onclick = () => {
    let p;
    if (mode() === 'cur') {
      p = TC.getCurrentPreset();
      if ($('ex-update').checked) TC.updatePreset(p.id);
    } else if ($('ex-select').value) {
      p = TC.getPresets().find(x => x.id === $('ex-select').value);
      TC.updatePreset(p.id);
    } else {
      const name = $('ex-name').value.trim();
      if (!name) { $('ex-name').focus(); return showToast('Enter a preset name', 'error'); }
      p = TC.savePresetNew(name);
    }
    $('export-modal').classList.add('hidden');
    TC.exportPNG((p.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'thumbnail') + '.png');
  };

  // keep position sliders and number boxes in step (typed values may exceed slider caps)
  TC.on('bgchange', () => {
    const bg = TC.getBg(), lim = TC.getBgLimits();
    document.querySelectorAll('[data-bgpos]').forEach(el => {
      if (el === document.activeElement) return;
      const ax = el.dataset.bgpos;
      if (el.type === 'range') {
        const m = lim[ax.toLowerCase()];
        el.min = -m; el.max = m; el.disabled = !m;
      }
      el.value = bg['offset' + ax];
    });
  });

  // ── Preset status (top left) ──
  const logo = document.querySelector('.topbar .logo');
  const wrap = document.createElement('div');
  wrap.style.minWidth = '0';
  logo.replaceWith(wrap);
  wrap.append(logo);
  wrap.insertAdjacentHTML('beforeend', '<div id="preset-status" style="font-size:10px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px"></div>');
  document.head.insertAdjacentHTML('beforeend', '<style>.autosave-dot{display:none!important}</style>');
  let statusTimer;
  function showStatus() {
    const p = TC.getCurrentPreset();
    $('preset-status').textContent = p ? `${TC.isUnsaved() ? '● Unsaved' : '✓ Saved'} · ${p.name}` : 'No preset yet';
  }
  ['rendered', 'change', 'bgchange', 'presets', 'history'].forEach(ev => TC.on(ev, () => { clearTimeout(statusTimer); statusTimer = setTimeout(showStatus, 300); }));
  setTimeout(showStatus, 300);

  // ── Save and rename dialogs ──
  function dialog(title, body, buttons) {
    document.getElementById('dlg')?.remove();
    document.body.insertAdjacentHTML('beforeend', `<div class="modal-bg" id="dlg"><div class="modal"><h3>${esc(title)}</h3>${body}<div class="modal-actions" style="flex-wrap:wrap"></div></div></div>`);
    const el = $('dlg');
    [['Cancel'], ...buttons].forEach(([label, fn], i) => {
      const b = document.createElement('button');
      b.className = 'btn ' + (i ? 'btn-primary' : 'btn-ghost');
      b.textContent = label;
      b.onclick = () => { el.remove(); if (fn) fn(el); };
      el.querySelector('.modal-actions').append(b);
    });
    return el;
  }
  const findByName = (name, skip) => TC.getPresets().find(p => p.id !== skip && p.name.toLowerCase() === name.toLowerCase());

  function saveNewDialog(typed = '') {
    const items = TC.getPresets().map(p => `<button class="btn btn-ghost" data-copy="${esc(p.name)}" style="width:100%;margin-top:4px">${esc(p.name)}</button>`).join('');
    const el = dialog('Save new preset', `<input class="prop-input" id="dlg-name" placeholder="Preset name" value="${esc(typed)}">
      ${items ? `<div style="font-size:11px;color:var(--muted);margin-top:10px">Tap to copy a name</div><div style="max-height:30vh;overflow-y:auto">${items}</div>` : ''}`,
      [['Save', () => {
        const name = el.querySelector('#dlg-name').value.trim();
        if (!name) { saveNewDialog(); return showToast('Enter a preset name', 'error'); }
        const same = findByName(name);
        if (same) return dialog(`Overwrite “${same.name}”?`, '<p>A preset with this name already exists.</p>', [['Change name', () => saveNewDialog(name)], ['Overwrite', () => TC.updatePreset(same.id)]]);
        TC.savePresetNew(name); showToast(`✓ Saved “${name}”`, 'success');
      }]]);
    el.addEventListener('click', e => { const b = e.target.closest('[data-copy]'); if (b) el.querySelector('#dlg-name').value = b.dataset.copy; });
  }

  window.savePresetModal = function () {
    const p = TC.getCurrentPreset();
    if (!p) return saveNewDialog();
    dialog('Save', `<p>You’re on <b>${esc(p.name)}</b>.</p>`, [['New preset', () => saveNewDialog()], ['Save to current', () => TC.updatePreset(p.id)]]);
  };

  window.renamePresetDialog = function (id) {
    const p = TC.getPresets().find(x => x.id === id);
    if (p._lightweight) return showToast('Load this preset from GitHub before renaming', 'error');
    const el = dialog('Rename preset', `<input class="prop-input" id="dlg-name" value="${esc(p.name)}">`, [['Rename', () => {
      const name = el.querySelector('#dlg-name').value.trim();
      if (!name || name === p.name) return;
      if (findByName(name, id)) return showToast('Another preset already has that name', 'error');
      TC.renamePreset(id, name);
    }]]);
  };

  // ── Bulk export ──
  const loadZip = () => window.JSZip ? Promise.resolve() : new Promise((ok, fail) => {
    const sc = document.createElement('script');
    sc.src = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
    sc.onload = ok; sc.onerror = () => { sc.remove(); fail(new Error('Couldn’t load the ZIP tool. Check your connection.')); };
    document.head.append(sc);
  });
  const download = (href, name) => { const a = document.createElement('a'); a.href = href; a.download = name; a.click(); };

  window.bulkExportDialog = function () {
    const presets = TC.getPresets();
    const rows = presets.map(p => `<label style="display:flex;gap:8px;padding:5px 0;font-size:13px"><input type="checkbox" value="${esc(p.id)}"> ${esc(p.name)}</label>`).join('');
    document.body.insertAdjacentHTML('beforeend', `<div class="modal-bg" id="bulk"><div class="modal"><h3>Bulk export</h3>
      <label style="display:flex;gap:8px;font-size:13px;font-weight:700"><input type="checkbox" id="bulk-all"> Select all</label>
      <div id="bulk-list" style="max-height:40vh;overflow-y:auto">${rows}</div>
      <div id="bulk-status" style="font-size:12px;color:var(--muted);margin-top:8px"></div>
      <div class="modal-actions"><button class="btn btn-ghost" id="bulk-close">Close</button><button class="btn btn-primary" id="bulk-go">Export</button></div></div></div>`);
    const el = $('bulk'), boxes = [...el.querySelectorAll('#bulk-list input')];
    let cancelled = false;
    $('bulk-close').onclick = () => { cancelled = true; el.remove(); };
    $('bulk-all').onchange = e => boxes.forEach(b => { b.checked = e.target.checked; });
    $('bulk-go').onclick = async () => {
      const chosen = boxes.filter(b => b.checked).map(b => presets.find(p => p.id === b.value));
      if (!chosen.length) return showToast('Choose at least one preset', 'error');
      const status = $('bulk-status'), go = $('bulk-go'), files = [], failed = [], used = new Set();
      go.disabled = true;
      try {
        if (chosen.length > 1) await loadZip();
        for (const [n, p] of chosen.entries()) {
          if (cancelled) return;
          status.textContent = `Rendering ${n + 1}/${chosen.length}: ${p.name}`;
          try {
            const url = await TC.renderPresetPNG(p);
            const base = p.name.replace(/[\\/:*?"<>|]+/g, '').trim() || 'thumbnail';
            let name = base, k = 2;
            while (used.has(name.toLowerCase())) name = `${base}-${k++}`;
            used.add(name.toLowerCase());
            files.push({ name: name + '.png', url });
          } catch (e) { failed.push(`${p.name} (${e.message})`); }
        }
        if (cancelled) return;
        if (files.length === 1) download(files[0].url, files[0].name);
        else if (files.length) {
          const zip = new JSZip();
          files.forEach(f => zip.file(f.name, f.url.split(',')[1], { base64: true }));
          const href = URL.createObjectURL(await zip.generateAsync({ type: 'blob' }));
          download(href, 'thumbnails.zip');
          setTimeout(() => URL.revokeObjectURL(href), 60000);
        }
        status.textContent = `Exported ${files.length} of ${chosen.length}` + (failed.length ? `. Failed: ${failed.join(', ')}` : '');
      } catch (e) { status.textContent = e.message; }
      go.disabled = false;
    };
  };
})();
