// Roadmap (engine home): live counts on each stage card, and the shared tag vocabulary.

(async function () {
  'use strict';
  const { $, $$, el, loadJSON, loadCSV, adLibraryUrl, loadError, gates } = window.Engine;

  let hyp, claims, risk, gateCfg, rows, learn, tax;
  try {
    [hyp, claims, risk, gateCfg, rows, learn, tax] = await Promise.all([
      loadJSON('data/hypotheses.json'), loadJSON('data/claims.json'), loadJSON('data/risk_words.json'),
      loadJSON('data/gates.json'), loadCSV('data/simulated_results.csv'), loadJSON('data/learnings.json'),
      loadJSON('data/taxonomy.json')]);
  } catch (err) { loadError($('#vocab'), err); return; }

  // ---------- stage card stats ----------
  const { out } = gates.run(rows, gateCfg);
  const tests = out.filter(x => x.status !== 'BASELINE');
  const count = st => tests.filter(x => x.status === st).length;
  const n = hyp.hypotheses.length;
  const sim = el('span', { class: 'sim', text: 'simulated' });
  const STATS = {
    measure: [`Produces the ${Object.keys(rows[0]).length}-column table Judge reads`],
    ideas: [`${n} hypotheses and 1 control`],
    make: [`Worked example for any of the ${n} ideas`],
    compliance: [`${claims.claims.length} approved claims · ${risk.words.length} risk words`],
    launch: ['Dry run: 4 API calls per test, nothing sent'],
    judge: [`${tests.length} test ads through 3 gates`, sim.cloneNode(true)],
    scale: [`${count('SCALE')} scale · ${count('ITERATE')} iterate · ${count('KILL')} kill · ${count('NEEDS MORE DATA')} waiting`, sim.cloneNode(true)],
    learn: [`${learn.learnings.length} proposed learnings`, sim.cloneNode(true)],
  };
  $$('[data-stat]').forEach(p => p.replaceChildren(...(STATS[p.dataset.stat] || [])));

  // ---------- capacity: how many ideas a month a test budget can judge ----------
  // Each variant costs what it takes to reach a gate's minimum, priced at the control's costs:
  // Gate 1 = min spend; Gate 2 = min quotes × cost per quote; Gate 3 = min applications × cost per application.
  // Every variant pays for Gate 1; the share that passes pays the rest of Gate 2; Gate 3 goes to the best
  // variant per idea (if any passed) or to every variant that passed, depending on the rule.
  (function capacity() {
    const ctrl = out.find(x => x.status === 'BASELINE');
    if (!ctrl) return;
    const { gate1: g1, gate2: g2, gate3: g3 } = gateCfg;
    const cpq = ctrl.cpq, cpa = ctrl.cpa;
    const c1 = g1.min_spend, c2 = Math.max(c1, g2.min_quotes * cpq), c3 = Math.max(c2, g3.min_applications * cpa);
    const money = v => '$' + Math.round(v).toLocaleString('en-US');
    const one = v => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-US');

    // default pass rates come from this round's simulated verdicts
    const at = i => tests.filter(x => x.track[i] && x.track[i] !== 'wait');
    const rate = i => { const l = at(i); return l.length ? Math.round(100 * l.filter(x => x.track[i] === 'pass').length / l.length) : 50; };
    const DEF = { budget: 25000, variants: 6, rule: 'best', p1: rate(0), p2: rate(1) };
    const f = { budget: $('#cap-budget'), variants: $('#cap-variants'), rule: $('#cap-rule'), p1: $('#cap-p1'), p2: $('#cap-p2') };
    const reset = () => { Object.entries(DEF).forEach(([k, v]) => { f[k].value = String(v); }); render(); };

    $('#cap-budget-note').textContent = 'An assumption: about 10% of a $3M-a-year ad budget (the job posting says multi-million). PolicyMe’s real figure isn’t public.';
    $('#cap-rates-note').textContent = `Defaults are this round’s simulated pass rates (${at(0).length} tests judged at Gate 1, ${at(1).length} at Gate 2). Real rates would come from Learn once there’s history.`;
    $('#cap-note').append(el('strong', { text: 'What the costs assume. ' }),
      `Each gate's cost is its minimum priced at the control's simulated costs: ${money(c1)} for Gate 1, ${g2.min_quotes} quotes × ${money(cpq)} = ${money(c2)} by Gate 2, ${g3.min_applications} applications × ${money(cpa)} = ${money(c3)} by Gate 3. New ads usually cost more than a proven control, so real capacity would be lower. The minimums come from `, el('code', { text: 'gates.json' }), '.');

    function render() {
      const B = Math.max(1, +f.budget.value || DEF.budget), V = Math.min(12, Math.max(1, Math.round(+f.variants.value) || DEF.variants));
      const p1 = Math.min(1, Math.max(0, (+f.p1.value || 0) / 100)), p2 = Math.min(1, Math.max(0, (+f.p2.value || 0) / 100));
      const best = f.rule.value === 'best';
      const anyPass = 1 - Math.pow(1 - p1 * p2, V);          // chance at least one variant passes Gate 2
      const toG3 = best ? anyPass : V * p1 * p2;              // expected variants funded through Gate 3
      const spend = [V * c1, V * p1 * (c2 - c1), toG3 * (c3 - c2)];
      const perIdea = spend[0] + spend[1] + spend[2];
      const ideas = B / perIdea, variants = ideas * V, flat = B / c3;
      const week = V * c2 / 7, g3day = (c3 - c2) / 14;
      const share = spend.map(s => Math.round(100 * s / perIdea));

      $('#cap-out').replaceChildren(
        el('dl', { class: 'tally cap-tally' },
          el('div', {}, el('dt', { text: 'Ideas judged a month' }), el('dd', { text: one(ideas) }), el('dd', { class: 'sub', text: `${money(perIdea)} per idea` })),
          el('div', {}, el('dt', { text: 'Variants tested a month' }), el('dd', { text: one(variants) }), el('dd', { class: 'sub', text: `${V} per idea` })),
          el('div', {}, el('dt', { text: 'If every ad got the full test' }), el('dd', { text: one(flat) }), el('dd', { class: 'sub', text: 'variants a month, each judged on applications. For comparison only: real teams already cut weak ads early.' }))),
        el('h3', { text: 'Where each idea’s money goes' }),
        el('div', { class: 'cap-bar', role: 'img', 'aria-label': `Gate 1 ${share[0]}%, Gate 2 ${share[1]}%, Gate 3 ${share[2]}%` },
          ...share.map((s, i) => el('span', { class: `g${i + 1}`, style: `flex-grow:${Math.max(s, 0.5)}` }))),
        el('ul', { class: 'plain cap-legend' },
          el('li', {}, el('i', { class: 'g1' }), `Gate 1: ${money(spend[0])} (${share[0]}%). Up to ${money(c1)} per variant; one Meta won't spend on counts as a fail.`),
          el('li', {}, el('i', { class: 'g2' }), `Gate 2: ${money(spend[1])} (${share[1]}%). The ${Math.round(p1 * 100)}% that pass Gate 1 run on to ${g2.min_quotes} quotes.`),
          el('li', {}, el('i', { class: 'g3' }), `Gate 3: ${money(spend[2])} (${share[2]}%). ${best ? 'Only the best variant runs on to' : `About ${one(toG3)} variants run on to`} ${g3.min_applications} applications.`)),
        el('h3', { text: 'What that means per idea' }),
        el('ul', { class: 'plain cap-days' },
          el('li', {}, el('strong', { text: `${money(week)} a day for a week` }), ` gets all ${V} variants to a Gate 2 verdict. Launch’s default is set from this.`),
          el('li', {}, el('strong', { text: `Then ${money(g3day * (best ? 1 : Math.max(1, toG3)))} a day for two weeks` }), ` takes ${best ? 'the best variant' : 'the passing variants'} to a Gate 3 verdict.`)),
        el('p', { class: 'cap-lever' }, el('strong', { text: 'The lever. ' }), share[2] >= 50
          ? `Gate 3 takes ${share[2]}% of the money, so it sets the pace. To judge more ideas, fund fewer variants through it, lower its minimum of ${g3.min_applications} applications, or raise the budget.`
          : 'The early gates take most of the money here, so more variants per idea is the cheaper way to grow.'));
    }
    Object.values(f).forEach(n => n.addEventListener('input', render));
    $('#cap-reset').addEventListener('click', reset);
    reset();
  })();

  // ---------- tag vocabulary ----------
  const NAMES = { product: 'Product', angle: 'Angle', persona: 'Persona', format: 'Format', hook_type: 'Hook type', offer: 'Offer', proof: 'Proof' };
  const USED_BY = {
    product: 'Used by Ideas, Make and Launch (the ad-name code and the landing page).',
    angle: 'Used by Ideas (it groups the backlog), Make, Launch (ad name) and Learn.',
    persona: 'Used by Ideas, Make, Launch (ad name) and Learn.',
    format: 'Used by Ideas, Launch (ad name), Judge (video is judged on hook rate, static on CTR) and Learn.',
    hook_type: 'Used by Ideas and Make. Each type links to a real ad that opens that way.',
    offer: 'Each offer points to the approved claim it depends on.',
  };
  function detail(x, cat) {
    if (cat === 'hook_type') {
      return [x.definition || '', x.example_library_id ? [' ', el('a', { href: adLibraryUrl(x.example_library_id), target: '_blank', rel: 'noopener', text: 'Example ad ↗' })] : (x.note ? ` ${x.note}` : '')];
    }
    if (cat === 'product') return x.code ? `Ad-name code ${x.code}.${x.note ? ' ' + x.note : ''}` : '';
    if (cat === 'offer') return x.claim_id ? `Claim: ${x.claim_id}` : 'No claim needed.';
    return x.definition || '';
  }
  const cats = Object.entries(tax.categories || {}).filter(([k, v]) => !k.startsWith('_') && Array.isArray(tax[v]));
  $('#vocab').append(...cats.map(([cat, list]) => el('details', {},
    el('summary', {}, NAMES[cat] || cat, el('small', { text: `${tax[list].length} values` })),
    USED_BY[cat] ? el('p', { class: 'used-by', text: USED_BY[cat] }) : null,
    el('dl', {}, ...tax[list].flatMap(x => [el('dt', { text: x.label }), el('dd', {}, ...[].concat(detail(x, cat)).flat())])))));
})();
