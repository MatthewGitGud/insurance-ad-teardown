// Measure: check the documented columns against the header of the results file Judge reads.

(async function () {
  'use strict';
  const { $, $$, el, loadError } = window.Engine;
  const note = $('#contract');

  let header;
  try {
    const r = await fetch('data/simulated_results.csv', { cache: 'no-cache' });
    if (!r.ok) throw new Error(`simulated_results.csv: ${r.status}`);
    header = (await r.text()).split(/\r?\n/)[0].split(',').map(s => s.trim());
  } catch (err) { loadError(note, err); return; }

  const documented = $$('#cols tbody tr').map(tr => tr.dataset.col);
  const missing = documented.filter(c => !header.includes(c));
  const extra = header.filter(c => !documented.includes(c));
  if (!missing.length && !extra.length) {
    note.append(el('strong', { text: 'Checked. ' }),
      `The simulated file Judge reads, `, el('code', { text: 'simulated_results.csv' }),
      `, has exactly these ${header.length} columns.`);
  } else {
    note.classList.add('warn');
    note.append(el('strong', { text: 'Out of step. ' }),
      missing.length ? `Not in simulated_results.csv: ${missing.join(', ')}. ` : '',
      extra.length ? `In the file but not described here: ${extra.join(', ')}.` : '');
  }
})();
