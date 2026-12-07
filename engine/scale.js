// Scale or kill: run the simulated results through the default gates and list each ad under the action
// its verdict calls for.

(async function () {
  'use strict';
  const { $, $$, el, loadJSON, loadCSV, loadError, gates } = window.Engine;

  let defaults, rows;
  try {
    [defaults, rows] = await Promise.all([loadJSON('data/gates.json'), loadCSV('data/simulated_results.csv')]);
  } catch (err) { loadError($('#round'), err); return; }

  const { out } = gates.run(rows, defaults);
  const tests = out.filter(x => x.status !== 'BASELINE');
  const why = x => x.reason.replace(/^(KILL|ITERATE|SCALE|NEEDS MORE DATA) at /, 'At ');

  const NEXT = {
    SCALE: () => 'Move to the always-on campaign and step up the budget.',
    ITERATE: x => x.gate === 2 ? 'Back to Make: fix the message or the landing page.' : 'Back to Make: fix who it speaks to, or the offer.',
    KILL: () => 'Pause and log the reason.',
    'NEEDS MORE DATA': () => 'Keep running.',
  };
  const ORDER = Object.keys(NEXT);
  const counts = Object.fromEntries(ORDER.map(s => [s, tests.filter(x => x.status === s).length]));

  $('#round').replaceChildren(el('strong', { text: `${tests.length} test ads this round: ` }),
    ORDER.map(s => `${counts[s]} ${s.toLowerCase()}`).join(', ') + '. ',
    'The control is the baseline every test is judged against, so it has no verdict.');

  $$('.action').forEach(card => {
    const st = card.dataset.status;
    const list = tests.filter(x => x.status === st).sort((a, b) => b.gate - a.gate || a.r.ad_id.localeCompare(b.r.ad_id));
    const name = r => /^[A-H]$/.test(r.concept)
      ? [el('a', { href: `ideas.html#${r.concept}`, text: `Idea ${r.concept}` }), ` · ${r.name}`]
      : [`Control iteration · ${r.name.replace(/^Couples-discount concept: /, '')}`];
    card.append(el('div', { class: 'who' },
      el('p', { text: `This round (${list.length})` }),
      list.length
        ? el('ul', {}, list.map(x => el('li', {},
            el('b', {}, ...name(x.r)), el('br'),
            `${NEXT[st](x)} ${why(x)}`)))
        : el('span', { class: 'none', text: 'No ads this round.' })));
  });
})();
