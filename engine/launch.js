// Launch (dry run): show the Marketing API calls the engine would make for a concept. Nothing is sent.

(async function () {
  'use strict';
  const { $, el, loadJSON, loadError } = window.Engine;

  let cfg, hyp, tax, lib;
  try {
    [cfg, hyp, tax, lib] = await Promise.all([loadJSON('data/launch.json'), window.Engine.loadIdeas(),
      loadJSON('data/taxonomy.json'), loadJSON('data/claims.json')]);
  } catch (err) { loadError($('#payload'), err); return; }

  const CLAIM = Object.fromEntries(lib.claims.map(c => [c.id, c]));
  const score = h => h.score;
  const list = hyp.hypotheses.slice().sort((a, b) => score(b) - score(a) || b.evidence_strength - a.evidence_strength || a.id.localeCompare(b.id));

  // ---------- pre-flight ----------
  function preflight(h) {
    const out = [];
    const unresolved = h.claims_used.map(id => CLAIM[id]).filter(c => c && /differ|disagree/i.test(c.note || ''));
    if (h.new_claims.length) out.push(['block', 'Compliance: uses a claim that isn\'t in the approved library yet.']);
    unresolved.forEach(c => out.push(['block', `Compliance: “${c.approved_wording}” has conditions that differ between sources.`]));
    if (!h.new_claims.length && !unresolved.length) out.push(['ok', 'Compliance: no new or unresolved claims in the concept. The final copy still goes through the checker.']);
    if (h.compliance_sensitive) out.push(['warn', `Compliance-sensitive (${h.compliance_sensitive}): legal reviews the final copy.`]);
    if (h.already_running) out.push(['warn', 'PolicyMe already runs this angle. Test only the part that\'s new.']);
    const lp = landing(h);
    if (lp.placeholder) out.push(['warn', 'Landing page is a placeholder. Set the right page for this test.']);
    out.push(['ok', `Special ad category: ${cfg.campaign.special_ad_categories.join(', ')}.`]);
    out.push(['ok', 'Everything is created PAUSED.']);
    return out;
  }
  const blocked = h => preflight(h).some(([k]) => k === 'block');
  const landing = h => cfg.landing_pages[h.product[0]] || { url: 'https://www.policyme.com/', placeholder: true };

  // ---------- controls ----------
  const sel = $('#concept');
  sel.append(...list.map(h => el('option', { value: h.id, text: `${h.id} · ${h.name}${blocked(h) ? ' (blocked)' : ''}` })));
  const wanted = new URLSearchParams(location.search).get('concept');
  sel.value = list.some(h => h.id === wanted) ? wanted : (list.find(h => !blocked(h)) || list[0]).id;
  $('#budget').value = String(cfg.ad_set.daily_budget_cad);
  $('#version').value = '1';
  [sel, $('#budget'), $('#version')].forEach(n => n.addEventListener('input', render));

  // ---------- JSON with light syntax colouring (built from text nodes, no innerHTML) ----------
  function jsonBlock(obj) {
    const text = JSON.stringify(obj, null, 2);
    const pre = el('pre', { class: 'json' });
    const re = /("(?:\\.|[^"\\])*")(\s*:)?|(-?\d+(?:\.\d+)?)|\b(true|false|null)\b/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      pre.append(text.slice(last, m.index));
      if (m[1]) pre.append(el('span', { class: m[2] ? 'k' : 's', text: m[1] }), m[2] || '');
      else pre.append(el('span', { class: 'n', text: m[0] }));
      last = re.lastIndex;
    }
    pre.append(text.slice(last));
    return pre;
  }
  function copyBtn(obj) {
    const b = el('button', { type: 'button', class: 'copy-btn', text: 'Copy' });
    b.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(JSON.stringify(obj, null, 2)); b.textContent = 'Copied'; }
      catch { b.textContent = 'Copy failed'; }
      setTimeout(() => { b.textContent = 'Copy'; }, 1500);
    });
    return b;
  }

  // ---------- build the calls ----------
  function render() {
    const h = list.find(x => x.id === sel.value);
    const budget = Math.max(1, parseFloat($('#budget').value) || cfg.ad_set.daily_budget_cad);
    const version = Math.max(1, parseInt($('#version').value, 10) || 1);
    const { product, persona, name: adName } = window.Engine.adName(h, tax, version);
    const campaignName = `EngineV0_${h.id}_${product}_test`;
    const adsetName = `${h.id}_${persona}_CA_18-65plus_broad`;
    const lp = landing(h);
    const urlTags = Object.entries(cfg.ad.utm).map(([k, v]) => `${k}=${v}`)
      .concat(`utm_campaign=${encodeURIComponent(campaignName)}`, 'utm_content={{ad.id}}').join('&');
    const message = h.draft_copy || '<post text from the approved brief, after the compliance check>';
    const cta = { type: cfg.ad.call_to_action };
    const isVideo = h.format.startsWith('video');
    const acct = cfg.account.ad_account_id;

    const campaign = {
      name: campaignName,
      objective: cfg.campaign.objective,
      buying_type: cfg.campaign.buying_type,
      special_ad_categories: cfg.campaign.special_ad_categories,
      special_ad_category_country: cfg.campaign.special_ad_category_country,
      status: cfg.campaign.status,
    };
    const adset = {
      name: adsetName,
      campaign_id: '<id from step 1>',
      daily_budget: Math.round(budget * 100),
      billing_event: cfg.ad_set.billing_event,
      optimization_goal: cfg.ad_set.optimization_goal,
      destination_type: cfg.ad_set.destination_type,
      bid_strategy: cfg.ad_set.bid_strategy,
      promoted_object: { pixel_id: cfg.account.pixel_id, custom_event_type: cfg.ad_set.conversion_event },
      targeting: cfg.ad_set.targeting,
      status: cfg.ad_set.status,
    };
    const creative = {
      name: `${adName}_creative`,
      object_story_spec: isVideo
        ? { page_id: cfg.account.page_id, video_data: { video_id: '<VIDEO_ID>', image_url: '<THUMBNAIL_URL>', message, title: '<headline from the brief>', call_to_action: { ...cta, value: { link: lp.url } } } }
        : { page_id: cfg.account.page_id, link_data: { link: lp.url, message, name: '<headline from the brief>', image_hash: '<IMAGE_HASH>', call_to_action: cta } },
      url_tags: urlTags,
    };
    const ad = { name: adName, adset_id: '<id from step 2>', creative: { creative_id: '<id from step 3>' }, status: cfg.ad.status };

    $('#adname').textContent = adName;
    $('#checks').replaceChildren(...preflight(h).map(([k, t]) => el('li', { class: k, text: t })));
    $('#send-note').textContent = blocked(h)
      ? 'Stays off until Compliance clears the claim above. In this dry run it’s off anyway: sending needs PolicyMe’s ad account.'
      : 'Off in this dry run: sending needs PolicyMe’s ad account. In the built engine it creates everything switched off in Ads Manager, where a person previews the ads and publishes them. Publishing is the step that spends money.';

    const steps = [
      ['1. Campaign', `POST /${acct}/campaigns`, campaign],
      ['2. Ad set', `POST /${acct}/adsets · $${budget.toFixed(2)} CAD a day, in cents`, adset],
      ['3. Ad creative', `POST /${acct}/adcreatives`, creative],
      ['4. Ad', `POST /${acct}/ads`, ad],
    ];
    $('#payload').replaceChildren(...[
      el('h2', { class: 'visually-hidden', text: 'API calls' }),
      el('p', { class: 'rank-key', style: 'margin:0 0 14px' },
        el('strong', { text: 'Where this comes from. ' }),
        el('strong', { text: 'Make' }), ' supplies each variant’s name and copy, ', el('strong', { text: 'Compliance' }),
        ' supplies the approval, and ', el('code', { text: 'launch.json' }), ' supplies the account defaults. Placeholders in angle brackets are what the built engine fills in at send time: the designer’s image or video, uploaded to Meta, and the IDs Meta returns from earlier steps.'),
      blocked(h) ? el('p', { class: 'note warn', style: 'margin:0 0 16px', text: 'Blocked: the engine would not send this until Compliance clears the claim. The calls are shown so you can see what would go out.' }) : null,
      ...steps.flatMap(([title, sub, obj]) => [
        el('h3', {}, title, el('small', { text: sub }), copyBtn(obj)),
        jsonBlock(obj)]),
      el('h3', {}, 'Landing URL', el('small', { text: lp.placeholder ? 'placeholder page; Meta fills in {{ad.id}}' : 'Meta fills in {{ad.id}}' })),
      el('p', { class: 'adname', text: `${lp.url}?${urlTags}` }),
      el('p', { class: 'rank-key', style: 'margin-top:12px', text: `Conversion event: ${cfg.ad_set.conversion_event}. ${cfg.ad_set.conversion_event_note} IDs in angle brackets are placeholders. Dry run: nothing is sent.` }),
    ].filter(Boolean));
    history.replaceState(null, '', `?concept=${h.id}`);
  }
  render();
})();
