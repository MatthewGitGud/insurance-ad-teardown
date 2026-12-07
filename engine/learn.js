// Learn: roll the gate verdicts up by angle, format and persona, and show proposed learnings.
// Uses the same gate logic as the Judge page (Engine.gates) with the default thresholds.

(async function () {
  'use strict';
  const { $, el, loadJSON, loadCSV, loadError, gates } = window.Engine;

  let defaults, rows, tax, hyp, learn;
  try {
    [defaults, rows, tax, hyp, learn] = await Promise.all([
      loadJSON('data/gates.json'), loadCSV('data/simulated_results.csv'), loadJSON('data/taxonomy.json'),
      loadJSON('data/hypotheses.json'), loadJSON('data/learnings.json')]);
  } catch (err) { loadError($('#tally'), err); return; }

  const LABELS = {
    angle: Object.fromEntries(tax.angles.map(x => [x.key, x.label])),
    format: Object.fromEntries(tax.formats.map(x => [x.key, x.label])),
    persona: Object.fromEntries(tax.audiences.map(x => [x.key, x.label])),
  };
  const label = (dim, key) => LABELS[dim][key] || key;
  const HYP = Object.fromEntries(hyp.hypotheses.map(h => [h.id, h]));

  // ---------- one record per test ad (the control is the baseline, not a test) ----------
  const { out } = gates.run(rows, defaults);
  const tests = out.filter(x => x.status !== 'BASELINE').map(x => {
    const r = x.r;
    const iteration = r.concept === 'CONTROL-ITERATION';
    const src = iteration ? hyp.control : (HYP[r.concept] || {});
    return {
      id: r.ad_id, name: r.name, concept: r.concept, iteration,
      chip: iteration ? 'Ctrl ' + String(r.ad_id).split('-').pop() : r.concept,
      angle: src.angle || 'unclear', persona: src.persona || 'unclear', format: r.format,
      status: x.status, reason: x.reason,
      g1: x.track[0] === 'pass', g2: x.track[1] === 'pass', gate: x.gate,
      spend: Number(r.spend) || 0, days: Number(r.days_running) || 0,
      scaled: x.status === 'SCALE', waiting: x.status === 'NEEDS MORE DATA',
    };
  });

  const tally = list => ({
    tested: list.length,
    g1: list.filter(t => t.g1).length,
    g2: list.filter(t => t.g2).length,
    scaled: list.filter(t => t.scaled).length,
    waiting: list.filter(t => t.waiting).length,
  });
  // where: { field: [any of] } or { field: { not: [none of] } }
  const matches = (t, where) => Object.entries(where).every(([k, cond]) =>
    Array.isArray(cond) ? cond.includes(t[k])
      : cond && Array.isArray(cond.not) ? !cond.not.includes(t[k])
      : t[k] === cond);
  const groupBy = (list, key) => list.reduce((m, t) => ((m[t[key]] = m[t[key]] || []).push(t), m), {});
  const cls = st => 's-' + st.split(' ')[0];
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  // ---------- totals ----------
  const all = tally(tests);
  const nIter = tests.filter(t => t.iteration).length;
  const concepts = [...new Set(tests.filter(t => !t.iteration).map(t => t.concept))];
  // ---------- engine health: is the engine itself working? ----------
  const money = n => '$' + Math.round(n).toLocaleString('en-US');
  const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0) + '%';
  const sum = (list, k) => list.reduce((s, t) => s + t[k], 0);
  const judged = tests.filter(t => !t.waiting);
  const kills = tests.filter(t => t.status === 'KILL');
  const testSpend = sum(tests, 'spend'), killSpend = sum(kills, 'spend');
  const roundDays = Math.max(...tests.map(t => t.days));
  const STATS = [
    ['Tests this round', String(all.tested), `${plural(concepts.length, 'new idea')}, ${plural(nIter, 'rework')} of the control`],
    ['Reached a verdict', `${judged.length} of ${all.tested}`, `${all.waiting} still below a gate’s minimum`],
    ['Scaled', `${all.scaled} of ${judged.length}`, 'judged tests that beat the control'],
    ['Cost per verdict', money(sum(judged, 'spend') / (judged.length || 1)), 'spend on judged tests ÷ verdicts'],
    ['Spent on kills', money(killSpend), `${pct(killSpend, testSpend)} of ${money(testSpend)} test spend`],
  ];
  $('#tally').append(...STATS.map(([k, v, sub]) => el('div', {}, el('dt', { text: k }), el('dd', { text: v }), el('dd', { class: 'sub', text: sub }))));
  $('#health-sim').textContent = learn.label;
  $('#tally-note').textContent = `One ${roundDays}-day round (the longest test ran ${roundDays} days). New ideas: ${concepts.join(', ')}. The control is the baseline, so it isn't counted as a test.`;

  const GATE_NAME = { 1: 'Gate 1 · does it stop people?', 2: 'Gate 2 · cost per quote', 3: 'Gate 3 · cost per application' };
  const VERB = { KILL: n => `${n} killed`, ITERATE: n => `${n} sent back to rework`, SCALE: n => `${n} scaled`, 'NEEDS MORE DATA': n => `${n} waiting` };
  $('#stops').append(...[1, 2, 3].map(g => {
    const at = tests.filter(t => t.gate === g);
    const k = at.filter(t => t.status === 'KILL');
    const parts = ['KILL', 'ITERATE', 'SCALE', 'NEEDS MORE DATA'].map(st => [st, at.filter(t => t.status === st).length])
      .filter(([, n]) => n).map(([st, n]) => VERB[st](n));
    return el('li', {}, el('strong', { text: GATE_NAME[g] }),
      el('span', { text: parts.join(', ') || 'none' }),
      k.length ? el('small', { text: `Killed here: ${money(sum(k, 'spend'))} spent${k.length > 1 ? `, ${money(sum(k, 'spend') / k.length)} per kill` : ''} (${k.map(t => t.chip).join(', ')}).` }) : null);
  }));
  const H = learn.engine_health || {};
  $('#watch').append(...(H.watch || []).map(w => el('li', {}, el('strong', { text: `${w.title} ` }), w.text)));
  if (H.later && H.later.length) $('#later').append(el('strong', { text: 'Needs more than one round: ' }), `${H.later.join(', ')}. Each needs launch dates and round-by-round history that one simulated round doesn't have.`);
  else $('#later').hidden = true;

  // ---------- proposed learnings (always use every test) ----------
  const testedConcepts = new Set(tests.map(t => t.concept));
  const untested = hyp.hypotheses.filter(h => !testedConcepts.has(h.id));
  const DIM = { format: 'Format', persona: 'Persona', angle: 'Angle' };

  const funnel = (name, c) => el('li', {}, el('b', { text: name }),
    `${c.tested} tested → ${c.g1} passed Gate 1 → ${c.g2} passed Gate 2 → ${c.scaled} scaled`
    + (c.waiting ? ` (${c.waiting} waiting for data)` : ''));

  function applies(a) {
    if (!a) return null;
    if (a.text) return el('p', { class: 'learn-meta' }, el('strong', { text: `${a.label}: ` }), a.text);
    const hits = untested.filter(h => matches(h, a.where));
    return el('p', { class: 'learn-meta' }, el('strong', { text: `${a.label}: ` }),
      hits.length ? el('span', { class: 'adlinks' }, hits.map(h => el('a', { class: 'adlink', href: `ideas.html#${h.id}` }, el('b', { text: h.id }), ` · ${h.name}`)))
        : 'none right now.');
  }

  $('#learn-list').append(...learn.learnings.map(L => el('li', { id: `learn-${L.id}` },
    el('p', { class: 'learn-dim', text: DIM[L.dimension] || L.dimension }),
    el('p', { class: 'learn-statement', text: L.statement }),
    el('p', { class: 'sim-label', text: learn.label }),
    el('ul', { class: 'funnel', 'aria-label': 'Evidence' }, L.groups.map(g => funnel(g.label, tally(tests.filter(t => matches(t, g.where)))))),
    L.caveat ? el('p', { class: 'learn-meta' }, el('strong', { text: 'Watch out: ' }), L.caveat) : null,
    L.next ? el('p', { class: 'learn-meta' }, el('strong', { text: 'Would try next: ' }), L.next) : null,
    applies(L.applies_to))));

  // say so when angle can't support a learning yet
  const byAngle = Object.values(groupBy(tests, 'angle'));
  const single = byAngle.filter(l => l.length === 1).length;
  if (single * 2 > byAngle.length) {
    const note = $('#angle-note');
    note.hidden = false;
    note.append(el('strong', { text: 'No angle learning yet. ' }),
      `${single} of the ${byAngle.length} angles tested have only one test, so a pass or fail there says more about that ad than about the angle.`);
  }
  $('.learn-sub').append(` Learnings use all ${all.tested} tests.`);

  // ---------- breakdown tables ----------
  const ORDER = ['SCALE', 'ITERATE', 'NEEDS MORE DATA', 'KILL'];
  $('#legend').append(...ORDER.map(st => el('span', { class: 'sw' }, el('i', { class: cls(st) }), st)));
  $('#include-iter').parentElement.lastChild.textContent = ` Include the control's ${plural(nIter, 'iteration')}`;

  // [key, column head, short label for phone cards]
  const COLS = [['tested', 'Tested', 'Tested'], ['g1', 'Passed Gate 1', 'Passed G1'], ['g2', 'Passed Gate 2', 'Passed G2'], ['scaled', 'Scaled', 'Scaled'], ['waiting', 'Waiting', 'Waiting']];
  const DIMS = [['angle', 'By angle', 'Angle'], ['format', 'By format', 'Format'], ['persona', 'By persona', 'Persona']];

  const chips = list => el('ul', { class: 'tchips' }, list.map(t =>
    el('li', { class: `tchip ${cls(t.status)}`, title: `${t.name}. ${t.reason}` }, t.chip, el('span', { class: 'visually-hidden', text: `: ${t.status}` }))));
  const num = (head, short, v) => el('td', { class: 'num', 'data-label': head, 'data-short': short }, el('span', { class: v ? 'val' : 'val zero', text: String(v) }));

  function renderBreakdowns() {
    const list = tests.filter(t => $('#include-iter').checked || !t.iteration);
    $('#breakdowns').replaceChildren(...DIMS.map(([dim, title, head]) => {
      const groups = Object.entries(groupBy(list, dim)).map(([k, l]) => ({ k, l, c: tally(l) }))
        .sort((a, b) => b.c.scaled - a.c.scaled || b.c.g2 - a.c.g2 || b.c.g1 - a.c.g1 || b.c.tested - a.c.tested
          || label(dim, a.k).localeCompare(label(dim, b.k)));
      const hid = `bd-${dim}`;
      return el('div', { class: 'breakdown' },
        el('h3', { id: hid, text: title }),
        el('table', { class: 'results tally-table', 'aria-labelledby': hid },
          el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: head }),
            COLS.map(([, h]) => el('th', { scope: 'col', class: 'num', text: h })))),
          el('tbody', {}, groups.map(({ k, l, c }) => el('tr', {},
            el('td', {}, el('span', { class: 'ad-name', text: label(dim, k) }), chips(l)),
            COLS.map(([key, h, short]) => num(h, short, c[key])))))));
    }));
  }
  $('#include-iter').addEventListener('change', renderBreakdowns);
  renderBreakdowns();
})();
