# Canadian Insurance Ad Teardown

A one-page teardown of the Meta (Facebook and Instagram) ads that PolicyMe and its competitors run in Canada. It covers which ad angles everyone leans on, which nobody uses, and three creative briefs for the biggest gaps. **Engine v0** is a separate prototype, in `engine/`, for testing more ad ideas a month. It has its own pages and its own data, so it can be read without the teardown.

**Live site:** https://matthewgitgud.github.io/insurance-ad-teardown/

Built with plain HTML, CSS and JavaScript plus a few small Python scripts. No frameworks, no backend, no paid APIs. Everything on the page is generated from `data/ads.json`, so adding ads and rebuilding updates the whole page.

## What's on the page

| Section | What it shows |
|---|---|
| Key findings | 4–5 plain-language takeaways, each computed from the data and showing the count behind it |
| Gap map | Brands × ad angles, shaded by share of each brand's ads; empty cells are gaps. A second grid shows product × audience |
| Longest-running ads | The oldest active ads per brand, a likely-performer signal (Meta shows no spend for Canadian ads) |
| Ad gallery | Every ad with its hook, angle tags and days running, a link to the original, and filters for brand, angle, format and product |
| Creative briefs | Three test plans for the biggest gaps, labelled as hypotheses |
| How this was made | Sources, exclusions, limits, and how the process could run weekly |

## Engine v0 (prototype)

**Live:** https://matthewgitgud.github.io/insurance-ad-teardown/engine/

A clickable prototype of an engine that lets a small team test far more ad ideas a month. It lives in `engine/` with its own data in `engine/data/`, and reads nothing from the teardown. The home page is the roadmap: stage 0 (Measure) is set up once, and stages 1 to 7 run as a weekly loop. Every stage has a page, linked from the roadmap and from the stage bar at the top of every engine page. Six stages are built; Measure and Make are explained, because they need access a public prototype shouldn't have.

| Stage | Page | What it does | Reads (`engine/data/`) |
|---|---|---|---|
| Roadmap | `engine/index.html` | The eight stages as cards, each with a live count from the data; a capacity model ("How many ideas a month?") that works out how many ideas and variants a monthly test budget can judge through the gates; what's real vs simulated; and the shared tag vocabulary. | all of the below |
| 0 Measure | `measure.html` | Explained. How every quote and application is traced to an ad, and the 11-column table the later stages read (checked against the simulated file). | `simulated_results.csv` |
| 1 Ideas | `ideas.html` | Where ideas come from (inside-out ideas drafted from PolicyMe's own ads and products, and outside-in gaps found by comparing its ads with competitors'), then hypotheses grouped by angle and sorted by evidence × novelty, with links to the real ads and each ad's rank by impressions. Evidence scores are counted from the Dec 6 captures. | `hypotheses.json`, `taxonomy.json`, the two `*_adlibrary_2026-12-06.json` captures |
| 2 Make | `make.html` | Explained. How a hypothesis becomes a brief and a variant plan, with a worked example for any idea: the brief fields the engine fills in and the variant names Launch would use. | `hypotheses.json`, `taxonomy.json`, `claims.json` |
| 3 Compliance | `compliance.html` | Paste ad copy and it flags NEW CLAIM, MISSING FINE PRINT, CONDITIONS UNRESOLVED and RISK WORD against the claim library. | `claims.json`, `risk_words.json` |
| 4 Launch | `launch.html` | A dry run of the campaign, ad set, creative and ad the engine would send to Meta's Marketing API: paused, in the financial products special ad category, named from the concept's tags, with `utm_content={{ad.id}}`. Nothing is sent. | `launch.json` |
| 5 Judge | `judge.html` | Runs test results through three gates (hook rate or CTR, cost per quote, cost per application). Every threshold is editable and the verdicts update live. | `simulated_results.csv`, `gates.json` |
| 6 Scale or kill | `scale.html` | Turns each verdict into an action (scale, iterate, kill, wait) and lists this round's ads under each one. The actions are proposed rules. | `simulated_results.csv`, `gates.json` |
| 7 Learn | `learn.html` | Shows whether the engine itself is working (tests per round, share reaching a verdict, cost per verdict, where tests stop and what kills cost), then rolls the verdicts up by angle, format and persona, with proposed learnings, each labelled as simulated and unconfirmed. | `simulated_results.csv`, `gates.json`, `hypotheses.json`, `learnings.json` |
| One example | `example.html` | Follows one idea (G, critical illness on its own) through all eight stages: the competitor ad it started from, its scores, brief and six variants, the copy check, the launch dry run, a test plan for the gates, what each verdict would trigger, and which learnings already apply. It shows a test plan, not an outcome. | `walkthrough.json` (the idea and the notes) plus the files above |

The top bar, stage label and previous/next links on every engine page are written by `tools/engine_nav.py`. To add, rename or reorder a stage, edit `STAGES` in that script and run `python tools/engine_nav.py`.

### What's real and what's simulated

**Real**
- **Ads.** Every ad cited is a public Meta Ad Library ad, linked by its library ID. Creative details come from the Nov 15 scan (the teardown's `data/ads.json`, quoted in the evidence text). Which ads were still active on Dec 6, and their ranks, come from `engine/data/policyme_adlibrary_2026-12-06.json` and `engine/data/competitor_adlibrary_2026-12-06.json`.
- **Ranks.** An ad's rank is its position on its own brand's Ad Library page, sorted by impressions. Ranks are relative, they aren't results, and they're never compared across brands. The Canada Life capture is partial (its top 162 of about 610 ads).
- **Claims.** Four claims from PolicyMe's public pages, each with its source URL and the conditions and fine print published there, checked Dec 6, 2026. This is a stand-in for an approved-claims library, not PolicyMe's internal one.
- **Tags.** The engine has its own copy of the vocabulary in `engine/data/taxonomy.json`. Angles, audiences, products, formats and proof were copied from the teardown's taxonomy on Dec 6; hook types, offers and product codes are engine-only. The two copies can now change independently.
- **Scores.** Evidence strength is counted: 1 plus a point for each of four checks (live on Dec 6, running 60+ days, same post text on 5+ live ads, near the top of its brand's page) passed by an ad that runs the idea, read from the Dec 6 capture files. Novelty is counted from who already runs it: 1 PolicyMe runs it, 2 PolicyMe runs a close version, 3 PolicyMe runs the pitch for another product, 4 only competitors run it, 5 no brand does. The judgment call is how each cited ad is marked (same, close or related). None of it measures performance.

**Simulated**
- **All performance data.** Spend, impressions, 3-second plays, clicks, quotes, applications and days in `data/simulated_results.csv` are made up so that each gate shows a decision. The control row uses a real library ID, but its numbers are simulated too. The Judge, Scale or kill and Learn pages say SIMULATED DATA in a bar that stays on screen.
- **Verdicts and learnings.** The verdicts, actions and patterns on stages 5 to 7 come from the simulated results, so they show what the Learn stage would produce, not what PolicyMe's ads would do. Each one is labelled "From simulated data; needs real results to confirm."
- **Account IDs.** The ad account, page and pixel IDs on the Launch page are placeholders.

To run real results through the gates, export them with the same columns as `engine/data/simulated_results.csv` (listed on the Measure page) and replace the file. Thresholds live in `engine/data/gates.json`, and legal can add or retire claims in `engine/data/claims.json` without touching code.

## How it works

```
Meta Ad Library ──save page──▶ raw/<brand>/Ad Library.html
                                   │
          tools/extract_adlibrary.py   (facts: IDs, dates, post text, headline, CTA, media)
                                   ▼
                        data/extracted/<brand>.json
                                   │
          tools/fetch_media.py        (optional: video thumbnails, files, frames at 0–3s)
                                   │
          data/tags.json              (judgment tags: angle, audience, format, product…)
          data/video_openings.json    (on-screen text from each video's first 3 seconds)
          data/excluded.json          (ads left out on purpose, with the reason)
                                   │
          tools/build_ads.py          (merges everything, writes gallery images)
                                   ▼
                 data/ads.json + screenshots/  ──▶  index.html / app.js
```

Tags were added with AI assistance (Claude viewed each creative and read the copy) using the fixed taxonomy in `data/taxonomy.json`. Every tag was then reviewed by hand. Anything not visible in the ad is marked `unclear` with a note, never guessed.

## Project structure

```
index.html, styles.css, app.js   the teardown page
data/                            the teardown's data
  ads.json            built by tools/build_ads.py (don't edit by hand)
  tags.json           your tags, one line per ad, keyed by Meta library ID
  taxonomy.json       allowed angles, audiences, products, formats, proof types
  briefs.json         the three creative briefs
  sources.json        which saved pages were collected, and when
  excluded.json       ads left out (not insurance, out of scope)
  manual_ads.json     ads added from single screenshots
  video_openings.json on-screen text from the first 3 seconds of videos
  extracted/          facts pulled from each saved page
screenshots/          one gallery image per ad (generated)
engine/                          Engine v0 (separate; uses ../styles.css for the look only)
  index.html, roadmap.js          the roadmap (engine home)
  measure, ideas, make, compliance, launch, judge, scale, learn (.html + .js)
  engine.css, engine.js           shared styles and helpers (the gate logic lives in engine.js)
  data/
    taxonomy.json       the engine's own tag vocabulary (incl. hook types, offers, product codes)
    hypotheses.json     the test backlog and the control
    policyme_adlibrary_2026-12-06.json    PolicyMe's 90 active ads on Dec 6, with ranks
    competitor_adlibrary_2026-12-06.json  Dundas Life, PolicyAdvisor, Canada Life on Dec 6
    claims.json         approved claims, their sources, conditions and fine print
    risk_words.json     words that send copy to a human reviewer
    simulated_results.csv  SIMULATED test results (the Measure page lists the columns)
    gates.json          default gate thresholds
    launch.json         dry-run defaults for the Launch page
    learnings.json      proposed learnings (wording by hand; evidence computed)
tools/                extract, fetch media, build; engine_nav.py writes the engine's nav
raw/                  saved pages, videos, frames (not published; see .gitignore)
```

## Updating the data

You need Python 3.10+. Pillow (`pip install pillow`) is optional; with it, the build resizes gallery images. ffmpeg is optional too; with it, the media script extracts video frames.

### Preview locally

The page loads its data with `fetch`, so it needs a local server rather than opening the file directly:

```bash
python -m http.server 8000
```

Then open http://localhost:8000 for the teardown and http://localhost:8000/engine/ for Engine v0.

### Add or refresh a brand from the Ad Library

1. Go to the [Meta Ad Library](https://www.facebook.com/ads/library/), set **Country: Canada**, **Ad category: All ads**, **Active ads**, and search for the brand (or open its advertiser page).
2. Scroll until no more results load, then save the page with your browser's "Save page as… (Complete)" into `raw/<brand>/`.
3. Extract the facts:
   ```bash
   python tools/extract_adlibrary.py "raw/<brand>/Ad Library.html" data/extracted/<brand>.json
   ```
4. Optionally, download video thumbnails, files and opening frames. Do this the same day, because the video links expire:
   ```bash
   python tools/fetch_media.py data/extracted/<brand>.json raw/<brand>
   ```
5. Add the brand to `data/sources.json` with the collection date.
6. Tag the new ads in `data/tags.json` (see below). Put anything off-topic in `data/excluded.json` with a reason.
7. Rebuild:
   ```bash
   python tools/build_ads.py
   ```
   Untagged ads still appear on the page, marked `unclear`, and the build lists them as warnings.

### Add a single ad from a screenshot

Save the screenshot in `raw/screenshots/<brand>-NN.png` and add an entry to `data/manual_ads.json`. Copy an existing entry's shape: facts from the screenshot plus the same tag fields. Then rebuild.

### Tagging rules

Each entry in `data/tags.json` has: `id`, `product`, `format`, `primary_angle`, `secondary_angles`, `audience`, `offer`, `proof_elements`, `creative_group`, `notes`, and optionally `language`, `headline` and `cta`. Allowed values are in `data/taxonomy.json`.

- **Primary angle:** what the creative leads with (the static's headline, or the video's first 3 seconds). Angles that only appear in the shared post-text boilerplate go in `secondary_angles`.
- **Audience:** who the creative's words or footage address. If the creative doesn't signal anyone, use the post text or link headline; otherwise `general`. Note it when the creative and post text disagree.
- **Format:** `video_talking_head` is a brand-produced presenter or expert, `video_ugc` is creator- or customer-style, `video_animated` has no person on camera, and `unclear` means the video wasn't reviewed.
- **Accuracy:** never invent copy, dates or performance. If it isn't visible, use `unclear` and say why in `notes`.

### Edit the briefs and findings

- Briefs live in `data/briefs.json`. Edit the text and the page updates.
- Key findings are computed in `app.js` (search for `findings`), so their numbers stay true when the data changes.

## Publish on GitHub Pages

1. Create a new **public** repository on GitHub (no README, so it starts empty).
2. From this folder:
   ```bash
   git init
   git add .
   git commit -m "Canadian insurance ad teardown"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<repo-name>.git
   git push -u origin main
   ```
3. On GitHub, open **Settings → Pages**. Under **Build and deployment**, choose **Deploy from a branch**, pick **main** and **/ (root)**, then save.
4. After a minute or two the site is live at `https://<your-username>.github.io/<repo-name>/`.

To update the site later, rebuild the data, then run `git add .`, `git commit -m "Update ads"` and `git push`.

## Limits

- Meta doesn't show spend or results for Canadian commercial ads. How long an ad has run is a signal, not proof of performance.
- The Ad Library loads results as you scroll, so each brand's sample is the ads that had loaded when the page was saved, not necessarily every active ad.
- Some competitor videos were tagged from their post text only; they're marked "Video: not reviewed".
- Engine v0's performance data is simulated. Its compliance check catches claims with numbers, percentages, dollar amounts or sweeping words; it can't judge images, video or tone.

## Disclaimer

An independent portfolio project, not affiliated with or endorsed by PolicyMe or any brand shown. Ad creatives belong to their owners and are shown here for analysis and commentary.
