// Make: a worked example. Fill in the parts of a brief that come from the hypothesis, mark the parts a
// person writes, and list the variant names Launch would use.

(async function () {
  'use strict';
  const { $, el, loadJSON, index, loadError, adName } = window.Engine;

  let hyp, tax, lib;
  try {
    [hyp, tax, lib] = await Promise.all([window.Engine.loadIdeas(), loadJSON('data/taxonomy.json'), loadJSON('data/claims.json')]);
  } catch (err) { loadError($('#example'), err); return; }

  const ANG = index(tax.angles), AUD = index(tax.audiences), PROD = index(tax.products),
        FMT = index(tax.formats), HOOK = index(tax.hook_types), LANG = index(tax.languages);
  const CLAIM = index(lib.claims.map(c => ({ ...c, key: c.id })));
  const label = (map, k) => (map[k] ? map[k].label : k);
  const score = h => h.score;
  const list = hyp.hypotheses.slice().sort((a, b) => score(b) - score(a) || b.evidence_strength - a.evidence_strength || a.id.localeCompare(b.id));
  const unresolved = c => /differ|disagree/i.test(c.note || '');

  const sel = $('#concept');
  sel.append(...list.map(h => el('option', { value: h.id, text: `${h.id} · ${h.name}` })));
  const wanted = new URLSearchParams(location.search).get('concept');
  sel.value = list.some(h => h.id === wanted) ? wanted : (list.find(h => h.draft_copy) || list[0]).id;
  sel.addEventListener('input', render);

  const todo = text => el('span', { class: 'todo', text });
  const row = (term, ...dd) => [el('dt', { text: term }), el('dd', {}, ...dd)];
  const numbered = (items, keys = '123') => el('span', {}, ...items.map((t, i) =>
    el('span', { style: 'display:block' }, el('strong', { text: `${keys[i] || i + 1}. ` }), t)));

  function render() {
    const h = list.find(x => x.id === sel.value);
    const hook = HOOK[h.hook_type];
    const claims = h.claims_used.map(id => CLAIM[id]).filter(Boolean);
    const nEv = h.evidence.length + h.running_evidence.length;

    $('#brief').replaceChildren(
      ...row('The bet', h.statement),
      ...row('For', label(AUD, h.persona)),
      ...row('Angle', label(ANG, h.angle), ANG[h.angle] ? el('small', { text: ANG[h.angle].definition }) : null),
      ...row('Product', h.product.map(p => label(PROD, p)).join(' + ')),
      ...row('Format', label(FMT, h.format)),
      ...(h.language && h.language.length ? row('Language', h.language.map(l => label(LANG, l)).join(', ')) : []),
      ...row('Hook type', label(HOOK, h.hook_type), hook && hook.definition ? el('small', { text: hook.definition }) : null),
      ...row('Evidence', `${nEv} point${nEv === 1 ? '' : 's'} in stage 1. `, el('a', { href: `ideas.html#${h.id}`, text: 'See them' })),
      ...row('Claims it may use', claims.length
        ? el('span', {}, ...claims.map(c => el('span', { style: 'display:block' }, `“${c.approved_wording}”`,
            el('small', { text: unresolved(c) ? 'Conditions differ between sources: blocked until resolved.'
              : c.required_fine_print ? `Fine print: ${c.required_fine_print}` : 'No fine print required.' }))))
        : h.new_claims.length ? 'None from the approved library yet.' : 'None. The idea needs no numbered or sweeping claims.'),
      ...(h.new_claims.length ? row('Needs approval first', el('span', {}, ...h.new_claims.map(n => el('span', { style: 'display:block', text: n })),
          el('small', { text: 'Stage 3 flags these as NEW CLAIM, and Launch blocks the concept until they are approved.' }))) : []),
      ...row('Worry it answers', h.worry ? `“${h.worry}”` : todo('Written here: the doubt the ad speaks to, in the customer’s own words.')),
      ...row('Hooks', h.draft_hooks ? numbered(h.draft_hooks) : todo(`Written here: 3 opening lines of the “${label(HOOK, h.hook_type)}” kind.`)),
      ...row('First frames', h.draft_frames ? numbered(h.draft_frames, 'AB') : todo(h.format === 'static' ? 'Written here: 2 image ideas.' : 'Written here: 2 opening shots.')),
      ...row('Draft copy', h.draft_copy ? h.draft_copy : todo('Written here, inside the approved claims.')),
      ...(h.drafts_note ? row('Status', el('span', { class: 'todo', text: h.drafts_note })) : []),
    );

    const plan = [];
    for (let hk = 1; hk <= 3; hk++) for (const fr of ['A', 'B']) plan.push([hk, fr]);
    $('#variants').replaceChildren(...plan.map(([hk, fr], i) => el('li', {},
      el('span', { style: 'min-width:9em', text: `Hook ${hk} × frame ${fr}` }),
      el('span', { class: 'adname', text: adName(h, tax, i + 1).name }))));

    $('#ex-links').replaceChildren(
      el('a', { href: h.draft_copy ? `compliance.html?concept=${h.id}` : 'compliance.html', text: 'Check the copy in stage 3' }),
      el('a', { href: `launch.html?concept=${h.id}`, text: 'Dry-run the launch in stage 4' }));
    history.replaceState(null, '', `?concept=${h.id}`);
  }
  render();
})();
