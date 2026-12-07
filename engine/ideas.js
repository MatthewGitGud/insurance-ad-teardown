// Ideas (stage 1): hypotheses grouped by angle, sorted by score, with evidence ads linked to the Ad Library.

(async function () {
  'use strict';
  const { $, el, loadJSON, loadIdeas, adLibraryUrl, index, loadError } = window.Engine;

  let hyp, tax, csv, walkId;
  try {
    [hyp, tax] = await Promise.all([loadIdeas(), loadJSON('data/taxonomy.json')]);
    csv = await window.Engine.loadCSV('data/simulated_results.csv').catch(() => []);
    walkId = (await loadJSON('data/walkthrough.json').catch(() => ({}))).concept;
  } catch (err) { loadError($('#control'), err); return; }

  const ANG = index(tax.angles), AUD = index(tax.audiences), PROD = index(tax.products),
        FMT = index(tax.formats), HOOK = index(tax.hook_types), LANG = index(tax.languages);
  const label = (map, k) => (map[k] ? map[k].label : k);
  const RANK_LABEL = hyp.rank_label || 'rank by impressions (relative, not results)';
  const score = h => h.score;
  const inCSV = new Set(csv.map(r => r.concept));

  $('#key').replaceChildren(
    el('strong', { text: 'How to read it. ' }),
    `Score = evidence × novelty, each 1 to 5 (max 25). Evidence is counted: 1 plus a point for each check passed by a live ad that runs the idea, using dates, copies and ranks from the Dec 6, 2026 captures. Novelty is counted from who already runs it: 1 means PolicyMe does, 5 means no brand does. Ad links open the Meta Ad Library; dashed links are close versions or related pitches, which set novelty but don’t count as evidence. Ranks are each ad's ${RANK_LABEL}, within its own brand's page; they never compare brands.`);

  // ---------- ad chips ----------
  function adChip(a, brand) {
    const b = a.brand || brand || 'PolicyMe';
    const rank = a.impression_rank;
    const where = rank ? `${b} · rank ${rank}` : `${b} · ${b === 'PolicyMe' ? 'no longer active' : 'not in Dec 6 capture'}`;
    const kind = { close: 'Close version', related: 'Related pitch' }[a.match];
    return el('a', { class: `adlink${kind ? ' related' : ''}`, href: adLibraryUrl(a.library_id), target: '_blank', rel: 'noopener',
      'aria-label': `${kind ? `${kind}: ` : ''}${b} ad ${a.library_id}${rank ? `, ${RANK_LABEL}: ${rank}` : ''}. Opens the Meta Ad Library.`,
      title: kind ? `${kind}: sets novelty, not counted in evidence` : rank ? `${RANK_LABEL}` : a.library_id },
      rank ? [`${b} · `, el('b', { text: `rank ${rank}` })] : where, ' ↗');
  }
  const hasRank = ads => ads.some(a => a.impression_rank);

  // ---------- control ----------
  const c = hyp.control;
  const ranks = c.concept_ads.map(a => a.impression_rank);
  $('#control').append(el('article', { class: 'hyp control-card' },
    el('div', { class: 'hyp-head' },
      el('span', { class: 'cid', text: 'CTRL' }),
      el('h3', { text: c.name }),
      el('span', { class: 'pill running', text: `PolicyMe rank ${c.impression_rank}` })),
    el('p', { class: 'statement', text: c.description }),
    el('ul', { class: 'chips' },
      el('li', { class: 'chip lead', text: label(ANG, c.angle) }),
      el('li', { class: 'chip', text: label(AUD, c.persona) }),
      el('li', { class: 'chip', text: label(HOOK, c.hook_type) }),
      ...c.product.map(p => el('li', { class: 'chip', text: label(PROD, p) }))),
    el('ul', { class: 'ev' },
      ...c.scaling_evidence.map(s => el('li', { class: 'run' }, s.text, el('div', { class: 'adlinks' }, adChip(s, 'PolicyMe')))),
      el('li', {}, c.creative_note),
      el('li', {}, `The same post text runs on ${c.concept_ads.length} active ads, ranked ${Math.min(...ranks)} to ${Math.max(...ranks)} of 90.`,
        el('details', {}, el('summary', { text: `All ${c.concept_ads.length} ads` }),
          el('div', { class: 'adlinks' }, ...c.concept_ads.map(a => adChip(a, 'PolicyMe')))))),
    el('p', { class: 'rank-key', text: `Ranks: ${RANK_LABEL}.` })));

  // ---------- hypotheses grouped by angle ----------
  const groups = {};
  hyp.hypotheses.forEach(h => { (groups[h.angle] = groups[h.angle] || []).push(h); });
  const sortH = (a, b) => score(b) - score(a) || b.evidence_strength - a.evidence_strength || a.id.localeCompare(b.id);
  Object.values(groups).forEach(g => g.sort(sortH));
  const order = Object.keys(groups).sort((a, b) => sortH(groups[a][0], groups[b][0]));

  function scoreBox(h) {
    const passed = h.evidence_checks.filter(c => c.pass).length;
    return el('div', { class: 'checks' },
      el('p', { class: 'checks-sum' },
        el('strong', { text: `Evidence ${h.evidence_strength}` }), ` (1 + ${passed} of ${h.evidence_checks.length} checks) × `,
        el('strong', { text: `novelty ${h.novelty}` }), ' = ', el('strong', { text: String(h.score) })),
      el('ul', { class: 'checks-list', 'aria-label': 'Evidence checks' },
        ...h.evidence_checks.map(c => el('li', { class: c.pass ? 'pass' : 'fail', title: c.rule },
          el('span', { class: 'ck', 'aria-hidden': 'true', text: c.pass ? '✓' : '–' }),
          el('span', {}, el('span', { class: 'visually-hidden', text: c.pass ? 'Passed: ' : 'Not passed: ' }), c.label,
            el('small', { text: c.detail }))))),
      el('p', { class: 'nov-line', title: h.novelty_level.rule },
        el('strong', { text: `Novelty ${h.novelty}: ${h.novelty_level.label}. ` }), h.novelty_level.detail));
  }

  function card(h) {
    const pills = [
      el('span', { class: 'score', title: 'evidence × novelty', text: `Score ${score(h)} · ${h.evidence_strength} × ${h.novelty}`, 'aria-label': `Score ${score(h)}: evidence ${h.evidence_strength} times novelty ${h.novelty}` }),
      el('span', { class: `pill ${h.origin}`, text: h.origin === 'outside_in' ? 'Outside-in' : 'Inside-out' }),
      h.already_running ? el('span', { class: 'pill running', text: 'Already running at PolicyMe' }) : null,
      h.compliance_sensitive ? el('span', { class: 'pill sensitive', text: `Compliance-sensitive: ${h.compliance_sensitive}` }) : null,
    ];
    const ranked = h.running_evidence.length || h.evidence.some(e => hasRank(e.ads));
    const extras = [...h.flags.map(f => ['Flag', f]),
      ...h.claims_used.map(id => ['Uses claim', id]),
      ...h.new_claims.map(n => ['New claim', n]),
      ...(h.source_urls || []).map(u => ['Source', u])];
    return el('article', { class: 'hyp', id: h.id },
      el('div', { class: 'hyp-head' }, el('span', { class: 'cid', text: h.id }), el('h4', { text: h.name }), ...pills),
      el('p', { class: 'statement', text: h.statement }),
      h.source ? el('p', { class: 'source-line' }, el('strong', { text: 'Source: ' }), `${h.source}.`) : null,
      el('ul', { class: 'chips', 'aria-label': 'Tags' },
        el('li', { class: 'chip', text: label(AUD, h.persona) }),
        ...h.product.map(p => el('li', { class: 'chip', text: label(PROD, p) })),
        el('li', { class: 'chip', text: label(FMT, h.format) }),
        el('li', { class: 'chip', text: `Hook: ${label(HOOK, h.hook_type)}` }),
        ...(h.language || []).map(l => el('li', { class: 'chip', text: label(LANG, l) }))),
      scoreBox(h),
      h.running_evidence.length ? el('ul', { class: 'ev', 'aria-label': 'Already running at PolicyMe' },
        ...h.running_evidence.map(r => el('li', { class: 'run' }, r.text, el('div', { class: 'adlinks' }, adChip(r, 'PolicyMe'))))) : null,
      el('ul', { class: 'ev', 'aria-label': 'Evidence' },
        ...h.evidence.map(e => el('li', {}, e.text,
          e.ads.length ? el('div', { class: 'adlinks' }, ...e.ads.map(a => adChip(a))) : null))),
      ranked ? el('p', { class: 'rank-key', style: 'margin:8px 0 0', text: `Ranks: ${RANK_LABEL}.` }) : null,
      el('details', {},
        el('summary', { text: `Flags, claims and sources (${extras.length})` }),
        el('ul', { class: 'flaglist' }, ...extras.map(([k, v]) => el('li', {}, el('strong', { text: `${k}: ` }),
          /^https?:/.test(v) ? el('a', { href: v, target: '_blank', rel: 'noopener', text: v.replace(/^https?:\/\/(www\.)?/, '') }) : v)))),
      el('div', { class: 'btn-row', style: 'font-size:14px;font-weight:600' },
        inCSV.has(h.id) ? el('a', { href: 'judge.html', text: 'See its simulated test' }) : null,
        el('a', { href: `launch.html?concept=${h.id}`, text: 'Launch dry run' }),
        walkId === h.id ? el('a', { href: 'example.html', text: 'Follow it through every stage' }) : null));
  }

  $('#ideas-h').textContent = `${hyp.hypotheses.length} ideas, highest score first`;
  const ev = hyp.scoring.evidence_strength;
  const capDate = new Date(`${ev.captured}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  $('#rules').append(
    el('ol', {},
      el('li', {}, el('strong', { text: 'Mark each cited ad (the judgment call). ' }),
        'Same: it runs the idea itself. Close: same product, different message or format. Related: the same pitch for another product or audience. Close and related ads get dashed links.'),
      el('li', {}, el('strong', { text: 'Evidence, 1 to 5. ' }), 'Start at 1 and add 1 for each check that a live “same” ad passes:',
        el('ul', {}, ...ev.checks.map(c => el('li', {}, el('strong', { text: `${c.label}. ` }), c.rule)))),
      el('li', {}, el('strong', { text: 'Novelty, 1 to 5. ' }), 'Who already runs the idea. The lowest level that applies wins:',
        el('ul', {}, ...hyp.scoring.novelty.levels.map(l => el('li', {}, el('strong', { text: `${l.score} · ${l.label}. ` }), l.rule)))),
      el('li', {}, `Dates, copies, ranks and whether an ad is live are read from the ${capDate} capture files, not typed in by hand. A new capture updates both scores.`)));
  $('#jump').append(...hyp.hypotheses.slice().sort((a, b) => a.id.localeCompare(b.id)).map(h => el('li', {},
    el('a', { href: `#${h.id}` },
      el('span', { class: 'cid', text: h.id }),
      el('span', { class: 'jl-name', text: h.name }),
      el('span', { class: 'jl-score', text: `Score ${score(h)}` })))));

  $('#list').append(...order.map(k => el('section', { class: 'angle-group', 'aria-labelledby': `ang-${k}` },
    el('h3', { id: `ang-${k}`, text: label(ANG, k) }),
    el('p', { text: ANG[k] ? ANG[k].definition : '' }),
    ...groups[k].map(card))));

  // ---------- closed gaps ----------
  $('#closed').append(...(hyp.closed_gaps || []).map(g => el('article', { class: 'hyp closed' },
    el('div', { class: 'hyp-head' }, el('h3', { text: g.name }),
      el('span', { class: 'pill running', text: `Flagged ${g.flagged} · running by ${g.closed}` })),
    el('p', { text: g.text }),
    el('div', { class: 'adlinks' }, ...g.running_evidence.map(a => adChip(a, 'PolicyMe'))),
    el('p', { class: 'rank-key', style: 'margin:8px 0 0', text: `Ranks: ${RANK_LABEL}.` }))));

  // jump to a hypothesis when linked with #A etc.
  if (location.hash && document.getElementById(location.hash.slice(1))) document.getElementById(location.hash.slice(1)).scrollIntoView();
})();
