// Compliance: check ad copy against data/claims.json and data/risk_words.json.

(async function () {
  'use strict';
  const { $, el, loadJSON, adLibraryUrl, loadError } = window.Engine;

  let lib, risk, hyp, pmCap;
  try {
    [lib, risk, hyp, pmCap] = await Promise.all([
      loadJSON('data/claims.json'), loadJSON('data/risk_words.json'),
      loadJSON('data/hypotheses.json'), loadJSON('data/policyme_adlibrary_2026-12-06.json'),
    ]);
  } catch (err) { loadError($('#out'), err); return; }

  const claims = lib.claims;
  const shortUrl = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
  const check = window.Engine.makeChecker(lib, risk);   // shared with the walkthrough page

  // ---------- render ----------
  const TYPE_CLASS = { 'NEW CLAIM': 'f-NEW', 'MISSING FINE PRINT': 'f-FINE', 'CONDITIONS UNRESOLVED': 'f-COND', 'RISK WORD': 'f-RISK' };
  const TYPE_ORDER = Object.keys(TYPE_CLASS);

  function preview(text, paint, PRI) {
    const names = Object.fromEntries(Object.entries(PRI).map(([k, v]) => [v, k]));
    const box = el('div', { class: 'preview' });
    let i = 0;
    while (i < text.length) {
      let j = i;
      while (j < text.length && paint[j] === paint[i]) j++;
      const chunk = text.slice(i, j);
      box.append(paint[i] ? el('mark', { class: `m-${names[paint[i]]}`, text: chunk }) : document.createTextNode(chunk));
      i = j;
    }
    return box;
  }

  function render() {
    const text = $('#copy').value;
    const out = $('#out');
    if (!text.trim()) { out.replaceChildren(el('p', { class: 'rank-key', text: 'Paste some copy first.' })); return; }
    const { flags, found, paint, PRI } = check(text);
    flags.sort((a, b) => TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type));
    const verdict = flags.length
      ? el('div', { class: 'verdict' }, el('span', { class: 'status s-ITERATE', text: 'NEEDS REVIEW' }),
          el('span', { class: 'big', text: `${flags.length} flag${flags.length === 1 ? '' : 's'}` }))
      : el('div', { class: 'verdict' }, el('span', { class: 'status s-PASS', text: 'PASS' }),
          el('span', { class: 'big', text: 'No flags' }));
    out.replaceChildren(...[
      el('h2', { class: 'visually-hidden', text: 'Results' }),
      verdict,
      preview(text, paint, PRI),
      el('div', { class: 'mark-key', 'aria-hidden': 'true' },
        el('span', {}, el('i', { style: 'background:var(--mark-ok)' }), 'approved claim'),
        el('span', {}, el('i', { style: 'background:var(--mark-claim)' }), 'claim with an issue'),
        el('span', {}, el('i', { style: 'background:var(--mark-new)' }), 'new claim'),
        el('span', {}, el('i', { style: 'background:var(--mark-risk)' }), 'risk word')),
      flags.length
        ? el('ul', { class: 'flags' }, ...flags.map(f => el('li', {},
            el('span', { class: `f-type ${TYPE_CLASS[f.type]}`, text: f.type }), el('q', { text: f.text }),
            el('span', { class: 'reason', text: f.reason }))))
        : el('p', { text: found.length ? 'Every claim found uses its approved wording and fine print.' : 'No claims or risk words found.' }),
      found.length ? el('div', { class: 'claims-found' }, el('h3', { style: 'margin:0 0 4px;font-size:17px', text: 'Claims in this copy' }),
        ...found.map(({ c, exact, hasFine }) => el('div', { class: 'claim-card' },
          el('p', { class: 'cw', text: c.approved_wording }),
          el('p', { text: `${exact ? 'Approved wording used' : 'Reworded'} · ${hasFine ? 'fine print present' : 'fine print missing'} · review by ${c.review_date}` }),
          el('p', {}, 'Source: ', ...c.source_urls.flatMap((u, i) => [i ? ', ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', text: shortUrl(u) })]))))) : null,
    ].filter(Boolean));
  }

  // ---------- examples ----------
  const E = hyp.hypotheses.find(h => h.id === 'E');
  const ctrlId = hyp.control.library_id;
  const ctrlAd = pmCap.ads.find(a => a.id === ctrlId);
  const ctrlLines = ctrlAd ? ctrlAd.copy.split(' | ').map(s => s.trim()) : [];
  const couplesExample = [ctrlLines[0], ...ctrlLines.filter(l => /rate may vary|subject to underwriting/i.test(l))].filter(Boolean).join('\n');

  function load(text, note) { $('#copy').value = text; $('#ex-note').replaceChildren(...note); render(); }
  $('#ex-e').addEventListener('click', () => load(E.draft_copy,
    [`Draft copy for concept E (${E.name}). Not a live ad.`]));
  $('#ex-couples').addEventListener('click', () => load(couplesExample,
    ['Real post text from PolicyMe\'s highest-ranked ad (', el('a', { href: adLibraryUrl(ctrlId), target: '_blank', rel: 'noopener', text: ctrlId }), '): the hook and its fine print.']));
  $('#check').addEventListener('click', render);

  // compliance.html?concept=G loads that idea's draft hooks and copy
  const wanted = new URLSearchParams(location.search).get('concept');
  const pre = hyp.hypotheses.find(h => h.id === wanted && h.draft_copy);
  const nh = pre && pre.draft_hooks ? pre.draft_hooks.length : 0;
  if (pre) load(window.Engine.draftText(pre), [`Draft copy for idea ${pre.id} (${pre.name}). Not a live ad.`,
    nh ? ` Lines 1 to ${nh} are its ${nh} hooks; the rest is the body copy every variant shares.` : '']);

  // ---------- library ----------
  $('#library').append(
    ...claims.map(c => el('details', {},
      el('summary', { text: c.approved_wording }),
      el('dl', {},
        el('dt', { text: 'Product' }), el('dd', { text: c.product.replace('_', ' ') }),
        el('dt', { text: 'Sources' }), el('dd', {}, ...c.source_urls.flatMap((u, i) => [i ? ', ' : '', el('a', { href: u, target: '_blank', rel: 'noopener', text: shortUrl(u) })])),
        (c.conditions || []).length ? [el('dt', { text: 'Conditions' }), el('dd', { text: c.conditions.map(k => `${k.condition.replace(/\.$/, '')} (${shortUrl(k.source_url)})`).join(' / ') })] : null,
        el('dt', { text: 'Fine print' }), el('dd', { text: c.required_fine_print || 'None' }),
        c.note ? [el('dt', { text: 'Status' }), el('dd', { text: c.note })] : null,
        el('dt', { text: 'Banned variants' }), el('dd', { text: (c.banned_variants || []).map(v => `“${v}”`).join(', ') }),
        el('dt', { text: 'Review by' }), el('dd', { text: c.review_date })))),
    el('details', {},
      el('summary', { text: `Risk words (${risk.words.length})` }),
      el('dl', {}, ...risk.words.flatMap(w => [el('dt', { text: w.term }), el('dd', { text: w.reason })]))));
})();
