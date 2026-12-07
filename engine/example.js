// One example, every stage: follows the idea named in data/walkthrough.json through stages 0 to 7.
// Every ad, score, flag, name and cost below is computed from the same files the stage pages read;
// walkthrough.json only adds the hand-written notes.

(async function () {
  'use strict';
  const { $, el, loadJSON, loadCSV, loadIdeas, fmt, adLibraryUrl, index, loadError, gates, adName, makeChecker, draftText } = window.Engine;

  let wt, hyp, tax, lib, risk, gateCfg, rows, cfg, learn, comp;
  try {
    [wt, hyp, tax, lib, risk, gateCfg, rows, cfg, learn, comp] = await Promise.all([
      loadJSON('data/walkthrough.json'), loadIdeas(), loadJSON('data/taxonomy.json'), loadJSON('data/claims.json'),
      loadJSON('data/risk_words.json'), loadJSON('data/gates.json'), loadCSV('data/simulated_results.csv'),
      loadJSON('data/launch.json'), loadJSON('data/learnings.json'), loadJSON('data/competitor_adlibrary_2026-12-06.json')]);
  } catch (err) { loadError($('#walk'), err); return; }

  const h = hyp.hypotheses.find(x => x.id === wt.concept);
  const ANG = index(tax.angles), AUD = index(tax.audiences), PROD = index(tax.products),
        FMT = index(tax.formats), HOOK = index(tax.hook_types);
  const label = (map, k) => (map[k] ? map[k].label : k);
  const S = wt.stages;
  const allAds = [...h.evidence.flatMap(e => e.ads), ...h.running_evidence];
  const capture = {};
  Object.entries(comp.brands).forEach(([brand, ads]) => ads.forEach(a => { capture[a.id] = { brand, ...a }; }));
  const capDay = Date.parse(hyp.scoring.evidence_strength.captured);
  const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const daysLive = s => { const m = /^(\w{3})\w* (\d{1,2}), (\d{4})$/.exec(s || ''); return m ? Math.round((capDay - Date.UTC(+m[3], MONTHS[m[1]], +m[2])) / 864e5) : null; };
  const ext = (href, text) => el('a', { href, target: '_blank', rel: 'noopener', text });

  // ---------- header ----------
  $('#wt-title').textContent = `One idea, every stage: ${h.name.toLowerCase()}`;
  document.title = `Engine v0 · One idea: ${h.name}`;
  $('#wt-why').textContent = wt.why;
  $('#wt-idea').append(
    el('div', { class: 'hyp-head' },
      el('span', { class: 'cid', text: h.id }), el('h2', { text: h.name }),
      el('span', { class: 'score', text: `Score ${h.score} · ${h.evidence_strength} × ${h.novelty}` }),
      el('span', { class: `pill ${h.origin}`, text: h.origin === 'outside_in' ? 'Outside-in' : 'Inside-out' })),
    el('p', { class: 'statement', text: h.statement }));

  const STAGES = [
    ['measure', 0, 'Measure', 'measure.html'], ['ideas', 1, 'Ideas', `ideas.html#${h.id}`],
    ['make', 2, 'Make', `make.html?concept=${h.id}`], ['compliance', 3, 'Compliance', `compliance.html?concept=${h.id}`],
    ['launch', 4, 'Launch', `launch.html?concept=${h.id}`], ['judge', 5, 'Judge', 'judge.html'],
    ['scale', 6, 'Scale or kill', 'scale.html'], ['learn', 7, 'Learn', 'learn.html'],
  ];
  const EXPLAINED = new Set(['measure', 'make']);
  $('#wt-steps').append(...STAGES.map(([key, n, name]) => el('li', {},
    el('a', { href: `#s${n}` }, el('span', { class: `sn${EXPLAINED.has(key) ? ' explained' : ''}`, 'aria-hidden': 'true', text: String(n) }), name))));

  // ---------- artefacts, one per stage ----------
  const lp = cfg.landing_pages[h.product[0]] || { url: 'https://www.policyme.com/', placeholder: true };

  function measure() {
    return el('dl', { class: 'wt-facts' },
      el('dt', { text: 'Lands on' }), el('dd', {}, ext(lp.url, lp.url.replace(/^https?:\/\/(www\.)?/, '')), lp.placeholder ? ' (placeholder)' : ''),
      el('dt', { text: 'Judged on' }), el('dd', { text: 'Cost per completed quote and cost per application, each compared with the control.' }));
  }

  function ideas() {
    const same = allAds.filter(a => a.match === 'same' && capture[a.library_id])
      .map(a => capture[a.library_id]).sort((a, b) => a.impression_rank - b.impression_rank);
    const top = same[0];
    const passed = h.evidence_checks.filter(c => c.pass).length;
    const order = hyp.hypotheses.slice().sort((a, b) => b.score - a.score || b.evidence_strength - a.evidence_strength || a.id.localeCompare(b.id));
    const ties = order.filter(x => x.score === h.score && x.id !== h.id).map(x => x.id);
    const place = order.filter(x => x.score > h.score).length + 1;
    return [
      top ? el('figure', { class: 'wt-ad' },
        el('blockquote', { text: top.hook }),
        el('figcaption', {}, `${top.brand} · rank ${top.impression_rank} on its own page · live ${daysLive(top.start)} days on Dec 6 · `,
          ext(adLibraryUrl(top.id), 'Open in the Ad Library ↗'))) : null,
      el('ul', { class: 'wt-list' }, ...h.evidence.map(e => el('li', { text: e.text }))),
      el('p', { class: 'wt-score' },
        el('strong', { text: `Evidence ${h.evidence_strength}` }), ` (1 + ${passed} of ${h.evidence_checks.length} checks: `,
        h.evidence_checks.map(c => `${c.pass ? '✓' : '✗'} ${c.label}`).join(', '), ') × ',
        el('strong', { text: `novelty ${h.novelty}` }), ` (${h.novelty_level.label.toLowerCase()}) = `, el('strong', { text: String(h.score) }),
        `. Ranked ${place} of ${order.length}${ties.length ? `, tied with ${ties.join(', ')}` : ''}.`),
    ];
  }

  const variants = [];
  (h.draft_hooks || [1, 2, 3]).forEach((_, hi) => ['A', 'B'].forEach(fr => variants.push({ hook: hi + 1, frame: fr, name: adName(h, tax, variants.length + 1).name })));

  function make() {
    return [
      el('dl', { class: 'wt-facts' },
        el('dt', { text: 'For' }), el('dd', { text: label(AUD, h.persona) }),
        el('dt', { text: 'Angle' }), el('dd', { text: label(ANG, h.angle) }),
        el('dt', { text: 'Product · format' }), el('dd', { text: `${h.product.map(p => label(PROD, p)).join(' + ')} · ${label(FMT, h.format)}` }),
        el('dt', { text: 'Hook type' }), el('dd', { text: label(HOOK, h.hook_type) }),
        h.worry ? [el('dt', { text: 'Worry it answers' }), el('dd', { text: `“${h.worry}”` })] : null,
        h.draft_hooks ? [el('dt', { text: 'Hooks' }), el('dd', {}, el('ol', { class: 'wt-ol' }, ...h.draft_hooks.map(t => el('li', { text: t }))))] : null,
        h.draft_frames ? [el('dt', { text: 'First frames' }), el('dd', {}, el('ol', { class: 'wt-ol', type: 'A' }, ...h.draft_frames.map(t => el('li', { text: t }))))] : null),
      el('p', { class: 'wt-sub', text: `${variants.length} variants: each hook × each frame` }),
      el('ul', { class: 'variants' }, ...variants.map(v => el('li', {},
        el('span', { style: 'min-width:9em', text: `Hook ${v.hook} × frame ${v.frame}` }), el('span', { class: 'adname', text: v.name })))),
      h.drafts_note ? el('p', { class: 'rank-key', text: h.drafts_note }) : null,
    ];
  }

  const check = makeChecker(lib, risk);
  const copyText = draftText(h);   // hooks, then the shared body copy
  const result = copyText ? check(copyText) : null;
  const unresolvedClaims = h.claims_used.map(id => lib.claims.find(c => c.id === id)).filter(c => c && /differ|disagree/i.test(c.note || ''));
  const blocked = h.new_claims.length > 0 || unresolvedClaims.length > 0;

  function compliance() {
    if (!result) return el('p', { class: 'rank-key', text: 'No draft copy yet.' });
    const { flags, paint, PRI } = result;
    const names = Object.fromEntries(Object.entries(PRI).map(([k, v]) => [v, k]));
    const box = el('div', { class: 'preview' });
    for (let i = 0; i < copyText.length;) {
      let j = i;
      while (j < copyText.length && paint[j] === paint[i]) j++;
      const chunk = copyText.slice(i, j);
      box.append(paint[i] ? el('mark', { class: `m-${names[paint[i]]}`, text: chunk }) : document.createTextNode(chunk));
      i = j;
    }
    return [
      el('div', { class: 'verdict' },
        flags.length ? el('span', { class: 'status s-ITERATE', text: 'NEEDS REVIEW' }) : el('span', { class: 'status s-PASS', text: 'PASS' }),
        el('span', { class: 'big', text: flags.length ? `${flags.length} flag${flags.length === 1 ? '' : 's'}` : 'No flags' })),
      h.draft_hooks ? el('p', { class: 'wt-sub', text: `The ${h.draft_hooks.length} hooks, then the body copy all ${variants.length} variants share` }) : null,
      box,
      flags.length ? el('ul', { class: 'flags' }, ...flags.map(f => el('li', {},
        el('span', { class: `f-type f-${f.type === 'NEW CLAIM' ? 'NEW' : f.type === 'RISK WORD' ? 'RISK' : f.type === 'MISSING FINE PRINT' ? 'FINE' : 'COND'}`, text: f.type }),
        el('q', { text: f.text }), el('span', { class: 'reason', text: f.reason })))) : null,
      h.new_claims.length ? el('div', { class: 'wt-callout' }, el('strong', { text: 'Needs approval before launch. ' }), ...h.new_claims) : null,
    ];
  }

  function launch() {
    const t = cfg.ad_set.targeting;
    return [
      blocked ? el('p', { class: 'note warn', style: 'margin:0 0 12px', text: 'Blocked until the new claim is approved. This is what would be sent after that.' }) : null,
      el('dl', { class: 'wt-facts' },
        el('dt', { text: 'Campaign' }), el('dd', { text: `${cfg.campaign.objective}, special ad category ${cfg.campaign.special_ad_categories.join(', ')}, ${cfg.campaign.status}` }),
        el('dt', { text: 'Ad set' }), el('dd', { text: `$${cfg.ad_set.daily_budget_cad} a day, ${t.geo_locations.countries.join(', ')} ages ${t.age_min} to ${t.age_max}, ${cfg.ad_set.status}` }),
        el('dt', { text: 'Ads' }), el('dd', { text: `${variants.length} ads, ${cfg.ad.status}, named ${variants[0].name} to …_v${variants.length}` }),
        el('dt', { text: 'Link' }), el('dd', {}, el('code', { text: `${lp.url}?utm_source=${cfg.ad.utm.utm_source}&utm_medium=${cfg.ad.utm.utm_medium}&utm_content={{ad.id}}` }))),
      el('p', { class: 'rank-key', text: 'Dry run: nothing is sent to Meta.' }),
    ];
  }

  // test plan: what it costs to reach each gate, at the control's (simulated) costs
  const { avg, cpq0, cpa0 } = gates.run(rows, gateCfg);
  const g1 = gateCfg.gate1, g2 = gateCfg.gate2, g3 = gateCfg.gate3;
  const video = h.format.startsWith('video');
  const metricAvg = avg[video];
  const n = variants.length;
  const perG2 = g2.min_quotes * cpq0, perG3 = g3.min_applications * cpa0;
  const budget = cfg.ad_set.daily_budget_cad;

  function judge() {
    const metric = video ? 'hook rate' : 'CTR';
    const allG2 = n * Math.max(g1.min_spend, perG2);
    return [
      el('p', { class: 'wt-sim' }, el('strong', { text: 'SIMULATED COSTS. ' }),
        `The plan uses the control's simulated cost per quote (${fmt.money(cpq0)}) and cost per application (${fmt.money(cpa0)}). With real data, the same sums use the control's real costs.`),
      el('div', { class: 'table-scroll' }, el('table', { class: 'wt-plan' },
        el('thead', {}, el('tr', {}, el('th', { scope: 'col', text: 'Gate' }), el('th', { scope: 'col', text: 'Each variant needs' }),
          el('th', { scope: 'col', text: 'Verdict lines for this idea' }), el('th', { scope: 'col', text: `Spend for ${h.id}` }))),
        el('tbody', {},
          el('tr', {}, el('th', { scope: 'row', text: '1 · Attention' }),
            el('td', { text: `${fmt.money(g1.min_spend, 0)} and ${g1.min_days} days` }),
            el('td', { text: `Kill if ${metric} is below ${fmt.pct(metricAvg * g1.kill_below_ratio, video ? 1 : 2)} (${g1.kill_below_ratio}× the ${fmt.pct(metricAvg, video ? 1 : 2)} ${video ? 'video' : 'static'} average)` }),
            el('td', { text: `${fmt.money(n * g1.min_spend, 0)} for all ${n}` })),
          el('tr', {}, el('th', { scope: 'row', text: '2 · Quotes' }),
            el('td', { text: `${g2.min_quotes} completed quotes, about ${fmt.money(perG2, 0)}` }),
            el('td', { text: `Pass up to ${fmt.money(cpq0 * g2.pass_max)} a quote, rework up to ${fmt.money(cpq0 * g2.iterate_max)}, kill above` }),
            el('td', { text: `Up to ${fmt.money(allG2, 0)} if all ${n} pass Gate 1` })),
          el('tr', {}, el('th', { scope: 'row', text: '3 · Applications' }),
            el('td', { text: `${g3.min_applications} applications, about ${fmt.money(perG3, 0)}` }),
            el('td', { text: `Scale below ${fmt.money(cpa0 * g3.scale_below)} an application, rework up to ${fmt.money(cpa0 * g3.iterate_max)}, kill above` }),
            el('td', { text: `About ${fmt.money(perG3 - Math.max(g1.min_spend, perG2), 0)} more, for the best variant that passes Gate 2` }))))),
      el('p', { class: 'wt-callout' }, el('strong', { text: 'What this means for the budget. ' }),
        `Getting all ${n} variants to a Gate 2 verdict takes up to ${fmt.money(allG2, 0)}: about ${Math.ceil(allG2 / budget)} days at the Launch default of ${fmt.money(budget, 0)} a day. Only the best variant then runs on to Gate 3, for about ${fmt.money(perG3 - Math.max(g1.min_spend, perG2), 0)} more. Funding every passing variant through Gate 3 would multiply that, which is why the engine doesn't. `,
        el('a', { href: './#capacity', text: 'How many ideas a month this allows' })),
    ];
  }

  function scale() {
    return el('ul', { class: 'wt-verdicts' }, ...S.scale.verdicts.map(v => el('li', {},
      el('span', { class: `status s-${v.status.split(' ')[0]}`, text: v.gate ? `${v.status} · GATE ${v.gate}` : v.status }),
      el('span', { text: v.text }))));
  }

  function learnStage() {
    const matches = (t, where) => Object.entries(where).every(([k, cond]) =>
      Array.isArray(cond) ? cond.includes(t[k]) : cond && Array.isArray(cond.not) ? !cond.not.includes(t[k]) : t[k] === cond);
    const apply = learn.learnings.filter(L => L.applies_to && L.applies_to.where && matches(h, L.applies_to.where));
    const share = hyp.hypotheses.filter(x => x.id !== h.id && (x.angle === h.angle || x.product.some(p => h.product.includes(p))));
    const shared = x => [x.angle === h.angle ? 'angle' : null, x.product.some(p => h.product.includes(p)) ? 'product' : null].filter(Boolean).join(' and ');
    return [
      el('dl', { class: 'wt-facts' },
        el('dt', { text: 'Rolls up under' }),
        el('dd', { text: [label(ANG, h.angle), label(FMT, h.format), label(AUD, h.persona), ...h.product.map(p => label(PROD, p))].join(' · ') }),
        share.length ? [el('dt', { text: 'Feeds' }), el('dd', {}, ...share.map(x => el('span', { style: 'display:block' },
          el('a', { href: `ideas.html#${x.id}`, text: `${x.id} · ${x.name}` }),
          `. It shares ${h.id}'s ${shared(x)}, so ${h.id}'s result would be its first real evidence.`)))] : null),
      apply.length ? el('div', { class: 'wt-callout' },
        el('strong', { text: `Already applies before launch. ` }),
        `${apply.length} of the last round's proposed learnings match ${h.id}'s tags (${learn.label.replace(/\.$/, '').toLowerCase()}):`,
        el('ul', {}, ...apply.map(L => el('li', {}, el('strong', { text: L.statement }), ` Next: ${L.next}`))),
        `If they hold up with real results, they'd change ${h.id}'s brief before it's made.`) : null,
    ];
  }

  const ART = { measure, ideas, make, compliance, launch, judge, scale, learn: learnStage };

  $('#walk').append(...STAGES.map(([key, num, name, href]) => {
    const s = S[key];
    return el('section', { class: 'wt-stage', id: `s${num}`, 'aria-labelledby': `s${num}-h` },
      el('div', { class: 'wt-rail', 'aria-hidden': 'true' }, el('span', { class: `sn${EXPLAINED.has(key) ? ' explained' : ''}`, text: String(num) })),
      el('div', { class: 'wt-body' },
        el('div', { class: 'wt-head' },
          el('h2', { id: `s${num}-h` }, el('span', { class: 'visually-hidden', text: `Stage ${num}: ` }), name),
          el('a', { class: 'wt-open', href, text: `Open stage ${num} →` })),
        el('p', { class: 'wt-happens', text: s.happens }),
        el('div', { class: 'wt-art' }, ...[].concat(ART[key]()).filter(Boolean)),
        el('div', { class: 'wt-roles' },
          el('p', {}, el('span', { class: 'role-tag sw', text: 'Software' }), s.ai),
          el('p', {}, el('span', { class: 'role-tag pp', text: 'A person' }), s.person))));
  }));

  if (location.hash && document.getElementById(location.hash.slice(1))) document.getElementById(location.hash.slice(1)).scrollIntoView();
})();
