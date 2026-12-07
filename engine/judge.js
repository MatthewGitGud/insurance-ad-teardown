// Judge (stage 5): run simulated test results through three gates with editable thresholds.

(async function () {
  'use strict';
  const { $, el, loadJSON, loadCSV, fmt, adLibraryUrl, loadError, gates } = window.Engine;

  let defaults, rows, tax;
  try {
    [defaults, rows, tax] = await Promise.all([loadJSON('data/gates.json'), loadCSV('data/simulated_results.csv'), loadJSON('data/taxonomy.json')]);
  } catch (err) { loadError($('#gates'), err); return; }
  const FORMAT = Object.fromEntries(tax.formats.map(f => [f.key, f.label]));

  // ---------- threshold inputs ----------
  // [gate, key, label, help, step, prefix]
  const FIELDS = [
    ['gate1', 'min_spend', 'Minimum spend', 'dollars', 10],
    ['gate1', 'min_days', 'Minimum days', 'days running', 1],
    ['gate1', 'kill_below_ratio', 'Kill below', '× the account average', 0.05],
    ['gate2', 'min_quotes', 'Minimum completed quotes', 'quotes', 1],
    ['gate2', 'pass_max', 'Pass up to', '× control cost per quote', 0.05],
    ['gate2', 'iterate_max', 'Iterate up to', '× control; above this, kill', 0.05],
    ['gate3', 'min_applications', 'Minimum applications', 'applications', 1],
    ['gate3', 'scale_below', 'Scale below', '× control cost per application', 0.05],
    ['gate3', 'iterate_max', 'Iterate up to', '× control; above this, kill', 0.05],
  ];
  const GATES = {
    gate1: ['Gate 1: hook', 'Hook rate (video) or CTR (static) vs the account average'],
    gate2: ['Gate 2: quotes', 'Cost per completed quote vs the control'],
    gate3: ['Gate 3: applications', 'Cost per application vs the control'],
  };
  const inputs = {};
  $('#gates').append(...Object.entries(GATES).map(([g, [title, sub]]) =>
    el('fieldset', { class: 'gate' },
      el('legend', { class: 'visually-hidden', text: title }),
      el('h3', { text: title, 'aria-hidden': 'true' }),
      el('p', { class: 'gate-sub', text: sub }),
      ...FIELDS.filter(f => f[0] === g).map(([, key, label, help, step]) => {
        const id = `${g}-${key}`;
        const input = el('input', { type: 'number', id, min: '0', step: String(step), inputmode: 'decimal' });
        inputs[id] = input;
        input.addEventListener('input', render);
        return el('label', { class: 'field', for: id }, el('span', {}, label, el('small', { text: help })), input);
      }))));

  function setDefaults() {
    for (const [g, key] of FIELDS) inputs[`${g}-${key}`].value = String(defaults[g][key]);
  }
  function readSettings() {
    const s = { gate1: {}, gate2: {}, gate3: {} };
    for (const [g, key] of FIELDS) {
      const input = inputs[`${g}-${key}`];
      const v = parseFloat(input.value);
      const ok = isFinite(v) && v >= 0;
      input.setAttribute('aria-invalid', String(!ok));
      s[g][key] = ok ? v : defaults[g][key];
    }
    return s;
  }

  // ---------- gate logic (shared with learn.js, in engine.js) ----------
  const { isVideo, g1Pct } = gates;
  const evaluate = s => gates.run(rows, s);

  // ---------- render ----------
  const ORDER = ['BASELINE', 'SCALE', 'ITERATE', 'NEEDS MORE DATA', 'KILL'];
  const cls = st => 's-' + st.split(' ')[0];
  const TRACK = { pass: '✓', fail: '✕', iterate: '↻', wait: '…', baseline: '' };
  let prev = null;

  function badge(st) { return el('span', { class: `status ${cls(st)}`, text: st }); }
  const num = (label, value, vs) => el('td', { class: 'num', 'data-label': label },
    el('span', { class: 'val' }, value, vs ? el('span', { class: 'vs', text: vs }) : null));

  function adCell(r) {
    const isCtrl = r.concept === 'CONTROL', isIter = r.concept === 'CONTROL-ITERATION';
    const tag = isCtrl ? 'CTRL' : isIter ? 'CTRL' : r.concept;
    const meta = [FORMAT[r.format] || r.format, `${r.days_running} day${r.days_running === 1 ? '' : 's'}`];
    const name = /^[A-H]$/.test(r.concept)
      ? el('a', { href: `ideas.html#${r.concept}`, class: 'ad-name', text: r.name })
      : el('span', { class: 'ad-name', text: r.name });
    return el('td', {},
      el('span', { class: 'cid', text: tag, 'aria-hidden': 'true' }), name,
      el('span', { class: 'ad-meta' }, meta.join(' · '),
        isCtrl ? [' · ', el('a', { href: adLibraryUrl(r.ad_id), target: '_blank', rel: 'noopener', text: 'real ad ↗' })] : ` · ${r.ad_id}`));
  }

  function render() {
    const s = readSettings();
    const { out, avg, cpq0, cpa0 } = evaluate(s);

    // summary
    const counts = {};
    out.forEach(x => { counts[x.status] = (counts[x.status] || 0) + 1; });
    $('#summary').replaceChildren(el('span', { class: 'label', text: `${out.length - 1} test ads:` }),
      ...ORDER.filter(k => k !== 'BASELINE' && counts[k]).map(k => el('span', { class: `status ${cls(k)}`, text: `${counts[k]} ${k}` })));
    $('#avgs').replaceChildren('Account averages (ads past the Gate 1 minimums): video hook rate ',
      el('b', { text: fmt.pct(avg[true], 1) }), ' · static CTR ', el('b', { text: fmt.pct(avg[false], 2) }),
      '. Control: cost per quote ', el('b', { text: fmt.money(cpq0) }), ' · cost per application ', el('b', { text: fmt.money(cpa0) }), '.');

    // rows: control first, then by verdict, then gate reached (furthest first)
    const sorted = out.slice().sort((x, y) => ORDER.indexOf(x.status) - ORDER.indexOf(y.status) || y.gate - x.gate || x.r.ad_id.localeCompare(y.r.ad_id));
    const changed = [];
    $('#rows').replaceChildren(...sorted.map(x => {
      const r = x.r;
      const was = prev && prev[r.ad_id];
      if (was && was !== x.status) changed.push(r.name);
      const isCtrl = r.concept === 'CONTROL';
      const track = isCtrl ? null : el('span', { class: 'track', 'aria-label': `Gates: ${x.track.join(', ')}` },
        x.track.map((t, i) => `G${i + 1} ${TRACK[t]}`).join('  '));
      return el('tr', { class: [isCtrl ? 'ctrl' : '', was && was !== x.status ? 'changed' : ''].join(' ').trim() || null },
        adCell(r),
        el('td', {}, badge(x.status), el('div', { class: 'why', style: 'margin-top:6px', text: x.reason.replace(/^(KILL|ITERATE|SCALE|NEEDS MORE DATA) (?=at Gate)/, '') }), track),
        num('Spend', fmt.money(r.spend, 0), ''),
        num(isVideo(r) ? 'Hook rate' : 'CTR', g1Pct(r, x.m), x.a ? `${fmt.x(x.m / x.a)} avg` : ''),
        num('Cost per quote', fmt.money(x.cpq), isCtrl ? 'control' : `${fmt.x(x.cpqX)} control`),
        num('Cost per application', fmt.money(x.cpa), isCtrl ? 'control' : x.cpa ? `${fmt.x(x.cpaX)} control` : ''));
    }));
    $('#changed-note').textContent = changed.length ? `Verdict changed: ${changed.join(', ')}` : '';
    prev = Object.fromEntries(out.map(x => [x.r.ad_id, x.status]));
  }

  $('#reset').addEventListener('click', () => { setDefaults(); render(); });
  setDefaults();
  render();
  // content above #results is built after load, so redo the hash jump (e.g. from the engine map)
  if (location.hash && document.getElementById(location.hash.slice(1))) document.getElementById(location.hash.slice(1)).scrollIntoView();
})();
