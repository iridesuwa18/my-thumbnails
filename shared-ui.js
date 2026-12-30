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
})();
