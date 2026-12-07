// Engine v0: helpers shared by every engine page (roadmap and stages 0 to 7).
// Data is inserted with textContent only.

window.Engine = (function () {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // el('p', {class: 'x', text: 'hi'}, child, child...)
  function el(tag, attrs = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k === 'dataset') Object.assign(n.dataset, v);
      else if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? '' : v);
    }
    for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) n.append(k);
    return n;
  }

  async function fetchText(path) {
    const r = await fetch(path, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    return r.text();
  }
  const loadJSON = async path => JSON.parse(await fetchText(path));

  // Minimal CSV parser (handles quoted fields). Numeric-looking cells become numbers; empty cells become null.
  function parseCSV(text) {
    const rows = [];
    let row = [], cell = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
        else if (c === '"') q = false;
        else cell += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(cell); cell = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell); cell = '';
        if (row.some(x => x !== '')) rows.push(row);
        row = [];
      } else cell += c;
    }
    if (cell !== '' || row.length) { row.push(cell); if (row.some(x => x !== '')) rows.push(row); }
    const [head, ...body] = rows;
    return body.map(r => Object.fromEntries(head.map((h, i) => {
      const v = (r[i] ?? '').trim();
      return [h.trim(), v === '' ? null : (/^-?\d+(\.\d+)?$/.test(v) ? Number(v) : v)];
    })));
  }
  const loadCSV = async path => parseCSV(await fetchText(path));

  const fmt = {
    money: (n, dp = 2) => n == null || !isFinite(n) ? '—' : '$' + n.toLocaleString('en-CA', { minimumFractionDigits: dp, maximumFractionDigits: dp }),
    pct: (n, dp = 1) => n == null || !isFinite(n) ? '—' : (100 * n).toFixed(dp) + '%',
    x: n => n == null || !isFinite(n) ? '—' : n.toFixed(2) + '×',
    int: n => n == null ? '—' : Number(n).toLocaleString('en-CA'),
  };

  const adLibraryUrl = id => `https://www.facebook.com/ads/library/?id=${encodeURIComponent(id)}`;
  const index = list => Object.fromEntries(list.map(x => [x.key, x]));

  // ---------- gates (shared by decisions and learn) ----------
  // rows: simulated_results.csv; s: { gate1, gate2, gate3 } thresholds (gates.json shape).
  // Each result has status, gate (where it stopped), reason, and track: one entry per gate reached
  // ('pass' | 'fail' | 'iterate' | 'wait' | 'baseline').
  const isVideo = r => String(r.format).startsWith('video');
  const g1Metric = r => (isVideo(r) ? r.video_3s_plays : r.link_clicks) / r.impressions;
  const g1Name = r => (isVideo(r) ? 'hook rate' : 'CTR');
  const g1Pct = (r, v) => fmt.pct(v, isVideo(r) ? 1 : 2);

  function runGates(rows, s) {
    const ctrl = rows.find(r => r.concept === 'CONTROL');
    const cpq0 = ctrl.spend / ctrl.completed_quotes;
    const cpa0 = ctrl.spend / ctrl.applications;
    const meetsG1 = r => r.spend >= s.gate1.min_spend && r.days_running >= s.gate1.min_days;

    // impression-weighted account average per format, over ads that meet Gate 1 minimums
    const avg = {};
    for (const video of [true, false]) {
      const pool = rows.filter(r => isVideo(r) === video && meetsG1(r));
      const num = pool.reduce((t, r) => t + (video ? r.video_3s_plays : r.link_clicks), 0);
      const den = pool.reduce((t, r) => t + r.impressions, 0);
      avg[video] = den ? num / den : null;
    }

    const out = rows.map(r => {
      const m = g1Metric(r), a = avg[isVideo(r)];
      const cpq = r.completed_quotes ? r.spend / r.completed_quotes : null;
      const cpa = r.applications ? r.spend / r.applications : null;
      const res = { r, m, a, cpq, cpa, cpqX: cpq / cpq0, cpaX: cpa / cpa0, track: [] };
      const done = (status, gate, reason) => Object.assign(res, { status, gate, reason });

      if (r.concept === 'CONTROL') {
        res.track = ['baseline'];
        return done('BASELINE', 0, `Every test is compared with this ad's cost per quote (${fmt.money(cpq0)}) and cost per application (${fmt.money(cpa0)}).`);
      }
      // Gate 1
      if (!meetsG1(r)) {
        res.track = ['wait'];
        return done('NEEDS MORE DATA', 1, `NEEDS MORE DATA at Gate 1: ${fmt.money(r.spend, 0)} spent over ${r.days_running} day${r.days_running === 1 ? '' : 's'}; needs ${fmt.money(s.gate1.min_spend, 0)} and ${s.gate1.min_days} days.`);
      }
      const ratio = a ? m / a : null;
      if (ratio !== null && ratio < s.gate1.kill_below_ratio) {
        res.track = ['fail'];
        return done('KILL', 1, `KILL at Gate 1: ${g1Name(r)} ${g1Pct(r, m)} vs ${g1Pct(r, a)} average (${fmt.x(ratio)}, below ${fmt.x(s.gate1.kill_below_ratio)}).`);
      }
      res.track = ['pass'];
      // Gate 2
      if (r.completed_quotes < s.gate2.min_quotes) {
        res.track.push('wait');
        return done('NEEDS MORE DATA', 2, `NEEDS MORE DATA at Gate 2: ${r.completed_quotes} of ${s.gate2.min_quotes} completed quotes.`);
      }
      const qx = res.cpqX;
      if (qx > s.gate2.iterate_max) {
        res.track.push('fail');
        return done('KILL', 2, `KILL at Gate 2: cost per quote ${fmt.money(cpq)}, ${fmt.x(qx)} the control (above ${fmt.x(s.gate2.iterate_max)}).`);
      }
      if (qx > s.gate2.pass_max) {
        res.track.push('iterate');
        return done('ITERATE', 2, `ITERATE at Gate 2: cost per quote ${fmt.money(cpq)}, ${fmt.x(qx)} the control. Keep the idea, rework the ad.`);
      }
      res.track.push('pass');
      // Gate 3
      if (r.applications < s.gate3.min_applications) {
        res.track.push('wait');
        return done('NEEDS MORE DATA', 3, `NEEDS MORE DATA at Gate 3: passed Gate 2 (${fmt.x(qx)} control cost per quote), but only ${r.applications} of ${s.gate3.min_applications} applications.`);
      }
      const ax = res.cpaX;
      if (ax < s.gate3.scale_below) {
        res.track.push('pass');
        return done('SCALE', 3, `SCALE at Gate 3: cost per application ${fmt.money(cpa)}, ${fmt.x(ax)} the control.`);
      }
      if (ax <= s.gate3.iterate_max) {
        res.track.push('iterate');
        return done('ITERATE', 3, `ITERATE at Gate 3: cost per application ${fmt.money(cpa)}, ${fmt.x(ax)} the control.`);
      }
      res.track.push('fail');
      return done('KILL', 3, `KILL at Gate 3: cost per application ${fmt.money(cpa)}, ${fmt.x(ax)} the control (above ${fmt.x(s.gate3.iterate_max)}).`);
    });
    return { out, avg, cpq0, cpa0 };
  }
  const gates = { isVideo, g1Metric, g1Name, g1Pct, run: runGates };

  // ---------- ad names (shared by make and launch) ----------
  // product_angle_format_persona_concept_version, built from a concept's tags.
  const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
  function adName(h, tax, version) {
    const P = index(tax.products), A = index(tax.angles), U = index(tax.audiences);
    const product = h.product.map(p => (P[p] && P[p].code) || 'XX').join('');
    const persona = slug(U[h.persona] ? U[h.persona].label : h.persona);
    const angle = slug(A[h.angle] ? A[h.angle].short : h.angle);
    const format = h.format.replace(/^video_/, '').replace(/_/g, '');
    return { product, persona, name: [product, angle, format, persona, h.id, `v${version}`].join('_') };
  }

  // ---------- idea scores (shared by ideas, make and launch) ----------
  // Evidence strength is counted: 1 + one point per check passed by a live ad that runs the idea itself
  // (match: "same"). Days, copies and ranks come from the capture files, so the score can be audited.
  // Novelty is counted from the same marks: 1 if PolicyMe runs the idea, up to 5 if no brand does.
  // The judgment call is the mark on each cited ad: same, close (same product) or related (other product).
  const MONTHS = { Jan: 0, Feb: 1, Mar: 2, Apr: 3, May: 4, Jun: 5, Jul: 6, Aug: 7, Sep: 8, Oct: 9, Nov: 10, Dec: 11 };
  const parseStart = s => { const m = /^(\w{3})\w* (\d{1,2}), (\d{4})$/.exec(s || ''); return m ? Date.UTC(+m[3], MONTHS[m[1]], +m[2]) : NaN; };
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  function scoreIdeas(hyp, captureFiles) {
    const rules = hyp.scoring.evidence_strength;
    const C = Object.fromEntries(rules.checks.map(c => [c.id, c]));
    const day = Date.parse(rules.captured);
    const live = {};
    captureFiles.forEach(f => Object.entries(f.brands || { [f.ads[0].advertiser]: f.ads }).forEach(([brand, ads]) => {
      const copies = {};
      ads.forEach(a => { copies[a.copy] = (copies[a.copy] || 0) + 1; });
      ads.forEach(a => { live[a.id] = { brand, rank: a.impression_rank, total: ads.length, copies: copies[a.copy],
        days: Math.round((day - parseStart(a.start)) / 864e5) }; });
    }));
    const pick = (ads, key, dir) => ads.slice().sort((a, b) => dir * (a[key] - b[key]))[0];

    const NOV = Object.fromEntries(hyp.scoring.novelty.levels.map(l => [l.score, l]));
    const brandOf = a => (live[a.library_id] && live[a.library_id].brand) || a.brand || 'PolicyMe';

    hyp.hypotheses.forEach(h => {
      const all = [...h.evidence.flatMap(e => e.ads), ...h.running_evidence];
      const cited = [...new Set(all.filter(a => a.match === 'same').map(a => a.library_id))];
      const ads = cited.filter(id => live[id]).map(id => ({ id, ...live[id] }));
      const long = ads.length && pick(ads, 'days', -1), copied = ads.length && pick(ads, 'copies', -1);
      const top = ads.length && pick(ads.filter(a => a.rank), 'rank', 1);
      const topOK = a => !!a && a.rank <= C.top_rank.max_rank && a.rank <= C.top_rank.max_share * a.total;
      const versions = all.some(a => a.match !== 'same');
      const none = cited.length ? 'its ads aren’t in the Dec 6 captures' : versions ? 'only close or related ads, which don’t count' : 'no ad runs this idea';
      const checks = [
        { id: 'live', pass: ads.length > 0, detail: ads.length ? `${plural(ads.length, 'live ad')} run it` : none },
        { id: 'long_run', pass: !!long && long.days >= C.long_run.min_days, detail: long ? `${long.brand}, ${long.days} days` : '–' },
        { id: 'copied', pass: !!copied && copied.copies >= C.copied.min_copies, detail: copied ? `${copied.brand}, ${plural(copied.copies, 'ad')}` : '–' },
        { id: 'top_rank', pass: topOK(top), detail: top ? `${top.brand}, rank ${top.rank}` : '–' },
      ].map(c => ({ ...c, label: C[c.id].label, rule: C[c.id].rule }));
      h.evidence_checks = checks;
      h.evidence_strength = 1 + checks.filter(c => c.pass).length;

      // novelty: who already runs it. PolicyMe levels need a live ad; any cited competitor ad counts.
      const pm = match => pick(all.filter(a => a.match === match && brandOf(a) === 'PolicyMe' && live[a.library_id])
        .map(a => live[a.library_id]), 'rank', 1);
      const rivals = [...new Set(all.filter(a => a.match === 'same' && brandOf(a) !== 'PolicyMe').map(brandOf))];
      const hit = [['same', 1], ['close', 2], ['related', 3]].map(([m, n]) => [pm(m), n]).find(([a]) => a);
      const level = hit ? hit[1] : rivals.length ? 4 : 5;
      h.novelty = level;
      h.novelty_level = { ...NOV[level],
        detail: hit ? `The highest-ranked one is rank ${hit[0].rank} on PolicyMe’s page.` : rivals.length ? `Seen from ${rivals.join(' and ')}.` : '' };
      h.score = h.evidence_strength * h.novelty;
    });
    return hyp;
  }

  async function loadIdeas() {
    const hyp = await loadJSON('data/hypotheses.json');
    return scoreIdeas(hyp, await Promise.all(hyp.scoring.evidence_strength.captures.map(loadJSON)));
  }

  // ---------- copy checker (shared by compliance and the walkthrough) ----------
  // makeChecker(claims.json, risk_words.json) returns check(text) -> { flags, found, paint, PRI }.
  function makeChecker(lib, risk) {
    const claims = lib.claims;
    const signals = lib.new_claim_signals.signals;
    const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9$%]+/g, ' ').trim();
    const unresolved = c => /differ|disagree/i.test(c.note || '');
    const shortUrl = u => u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
    const claimById = Object.fromEntries(claims.map(c => [c.id, c]));

    // Split into sentences / lines, keeping offsets into the original text.
    function sentences(text) {
      const out = [];
      const push = (s, e) => {
        while (s < e && /\s/.test(text[s])) s++;
        while (e > s && /\s/.test(text[e - 1])) e--;
        if (e > s && /[A-Za-z0-9$%]/.test(text.slice(s, e))) out.push({ s, e, t: text.slice(s, e) });
      };
      const re = /([.!?]+)(?=\s|$)|\n+|\s\|\s/g;
      let start = 0, m;
      while ((m = re.exec(text))) {
        push(start, m[1] ? m.index + m[0].length : m.index);
        start = m.index + m[0].length;
      }
      push(start, text.length);
      return out;
    }
    function findAll(text, pattern) {
      const re = new RegExp(pattern, 'gi'), spans = [];
      let m;
      while ((m = re.exec(text))) {
        if (m[0] === '') { re.lastIndex++; continue; }
        spans.push({ s: m.index, e: m.index + m[0].length, t: m[0] });
      }
      return spans;
    }
    function findPlain(text, needle) {
      const spans = [], hay = text.toLowerCase(), n = String(needle).toLowerCase();
      if (!n) return spans;
      for (let i = hay.indexOf(n); i !== -1; i = hay.indexOf(n, i + 1)) spans.push({ s: i, e: i + n.length });
      return spans;
    }
    const overlaps = (a, b) => a.s < b.e && b.s < a.e;

    return function check(text) {
      const flags = [], found = [], paint = new Array(text.length).fill(0);
      const PRI = { OK: 1, CLAIM: 2, NEW: 3, RISK: 4 };
      const mark = (span, kind) => { for (let i = span.s; i < span.e; i++) paint[i] = Math.max(paint[i], PRI[kind]); };
      const nText = norm(text);
      const sents = sentences(text);
      const claimSpans = [];

      // 1. approved claims
      for (const c of claims) {
        const spans = c.match_patterns.flatMap(p => findAll(text, p));
        if (!spans.length) continue;
        claimSpans.push(...spans);
        // judged per sentence, so one exact use can't hide a reworded one elsewhere (e.g. in another hook)
        const approved = norm(c.approved_wording);
        const reworded = sents.filter(s => spans.some(sp => overlaps(s, sp)) && !norm(s.t).includes(approved));
        const exact = !reworded.length;
        const banned = (c.banned_variants || []).filter(v => nText.includes(norm(v)));
        const hasFine = !c.required_fine_print || nText.includes(norm(c.required_fine_print));
        const sample = sents.find(s => spans.some(sp => overlaps(s, sp)));
        const issues = [];
        if (banned.length) issues.push({ type: 'NEW CLAIM', text: banned[0], reason: `A banned variant of an approved claim. Use the approved wording: “${c.approved_wording}”.` });
        else if (!exact) issues.push({ type: 'NEW CLAIM', text: reworded[0].t, reason: `Close to an approved claim, but reworded. Use the approved wording: “${c.approved_wording}”.` });
        if (unresolved(c)) {
          const conds = (c.conditions || []).map(k => `${k.condition.replace(/\.$/, '')} (${shortUrl(k.source_url)})`);
          issues.push({ type: 'CONDITIONS UNRESOLVED', text: sample ? sample.t : spans[0].t,
            reason: c.note + (conds.length ? ' Sources say: ' + conds.join(' vs ') : '') });
        }
        if (!hasFine) issues.push({ type: 'MISSING FINE PRINT', text: sample ? sample.t : spans[0].t, reason: `Add: “${c.required_fine_print}”` });
        flags.push(...issues);
        found.push({ c, exact, hasFine, issues: issues.length });
        spans.forEach(sp => mark(sp, issues.length ? 'CLAIM' : 'OK'));
      }

      // 2. new claims: sentences with a claim signal that match no approved claim and aren't fine print
      const finePrints = claims.map(c => norm(c.required_fine_print)).filter(Boolean);
      for (const s of sents) {
        if (claimSpans.some(sp => overlaps(s, sp))) continue;
        const ns = norm(s.t);
        if (finePrints.some(fp => fp.includes(ns))) continue;
        const hits = signals.filter(sig => new RegExp(sig.pattern, 'i').test(s.t));
        if (!hits.length) continue;
        flags.push({ type: 'NEW CLAIM', text: s.t, reason: `Not in the claim library (${hits.map(h => h.why.toLowerCase()).join('; ')}). Needs a source and approval before use.` });
        mark(s, 'NEW');
      }

      // 3. risk words ("free" etc. pass only inside the approved wording of an allowed claim)
      for (const w of risk.words) {
        const allowed = (w.allowed_in_claims || []).flatMap(id => claimById[id] ? findPlain(text, claimById[id].approved_wording) : []);
        for (const sp of findAll(text, w.pattern)) {
          if (allowed.some(a => sp.s >= a.s && sp.e <= a.e)) continue;
          flags.push({ type: 'RISK WORD', text: sp.t, reason: w.reason });
          mark(sp, 'RISK');
        }
      }
      return { flags, found, paint, PRI };
    };
  }

  // An idea's draft text for the copy check: each hook on its own line, then the body copy that every
  // variant shares. Hooks are copy too, so they go through the same checks.
  function draftText(h) {
    if (!h.draft_copy) return '';
    return h.draft_hooks && h.draft_hooks.length ? [...h.draft_hooks, '', h.draft_copy].join('\n') : h.draft_copy;
  }

  function loadError(target, err) {
    target.replaceWith(el('p', { class: 'note warn',
      text: 'Could not load the data files. If you opened this file directly from disk, serve the folder instead (for example: python -m http.server) and open http://localhost:8000/engine/.' }));
    console.error(err);
  }

  // ---------- stage nav: keep the current stage in view on narrow screens ----------
  (function initNav() {
    const nav = $('.stage-nav');
    if (!nav) return;
    const cur = $('[aria-current="page"]', nav);
    if (cur && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = cur.offsetLeft - nav.offsetLeft - (nav.clientWidth - cur.offsetWidth) / 2;
    const edge = () => nav.classList.toggle('more-right', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
    nav.addEventListener('scroll', edge, { passive: true });
    window.addEventListener('resize', edge);
    edge();
  })();

  return { $, $$, el, loadJSON, loadCSV, parseCSV, fmt, adLibraryUrl, index, loadError, gates, slug, adName, loadIdeas, makeChecker, draftText };
})();
