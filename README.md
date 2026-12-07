# CyberShield AI — Agentic Multimodal Fraud & Cyber-Threat Intelligence (frontend)

CyberShield AI correlates **email, voice and document** evidence into a single campaign object, fuses the detector scores into a campaign fraud probability, prices it in rupees, and lets a guarded AI agent act — with every artefact, score, action and human decision hash-chained into an evidence ledger.

This repository is the **frontend**: one website with a single top navigation bar (no separate workspace or guided demo). It runs fully in the browser in **demo mode** on synthetic campaigns. It can also talk to a real backend in **live mode** through a typed REST/SSE contract (see [docs/BACKEND.md](docs/BACKEND.md)).

> All people, companies, accounts, phone numbers, domains and documents in the demo are fictional. IPs use RFC 5737 documentation ranges; the identity document comes from a fictional authority ("UTO").

---

## Quick start

```bash
npm install
cp .env.example .env.local   # optional — demo mode is the default
npm run dev                  # http://localhost:5173
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Vite dev server |
| `npm run typecheck` | `tsc -b` (strict) |
| `npm run lint` | oxlint |
| `npm test` | vitest — domain maths, guardrails, ledger, MRZ, parser, optimiser |
| `npm run build` | type-check + production build to `dist/` |
| `npm run preview` | serve the production build |

There is no sign-in yet: the app runs as a single local session ("Analyst"). Authentication will connect through Settings → Profile.

---

## The canonical case — CAM-024

One shared state drives every page. The canonical campaign reproduces the invention disclosure's worked example exactly; the unit tests assert it.

| Input | Value |
| --- | --- |
| Email detector p (look-alike vendor domain) | 0.70 |
| Voice detector p (cloned CFO call) | 0.65 |
| Document detector p (forged signatory ID) | 0.60 |
| Exposure · control effectiveness | ₹2,50,000 · 0.10 |
| Reliability weights w (email / voice / document) · λ | 0.63 / 0.60 / 0.60 · 0.05 |

| Step | Formula | Result |
| --- | --- | --- |
| Edge weight | `w = s · exp(−\|Δt\| / τ)`, τ = 72 h | e.g. email ↔ voice 0.96 |
| Noisy-OR | `P_c = 1 − Π(1 − w_k · p_k)` | 0.782 |
| Corroboration | `P* = min(1, P_c · (1 + λ(m − 1)))`, m = 3 | **0.86** |
| Expected loss | `EL = P* × asset × (1 − CE)` | **₹1,93,500** |
| Mamdani fuzzy decision | probability × loss × criticality | **Hold Transaction** + alert investigator |

Agent loop: **Hypothesise → Plan → Act → Verify → Re-score**.
- **Tier 0** (forensic package, alert, report) runs automatically.
- **Tier 1** (quarantine, payment hold) runs automatically only above the P* confidence policy (0.75).
- **Tier 2** (freeze beneficiary / block payee) never runs without an explicit human approval. A test enforces this.

---

## Pages

Every page is reachable from the top navigation. Settings and the profile menu sit on the right.

| Page | Route | Contents |
|---|---|---|
| Home | `/` | 3D glass-shield hero (three.js) with the worked example (P* 0.86, ₹1,93,500, Hold); siloed-vs-correlated toggle (Fig. 1); hoverable 3D pipeline stack (Fig. 3); live risk engine with sliders running the real Noisy-OR + Mamdani code; Plan–Act–Verify loop with safety tiers and a one-click Tier 2 approval; live SHA-256 chain you can tamper with and verify; feature explorer |
| Detection Studio | `/detect/voice\|email\|document` | Each tab opens on one focused intake (upload, optional reference voice or selfie, small **Try a sample**). Choosing a file or sample turns it into a workbench. Voice: waveform with moving playhead, spectrogram, suspicious segments, clone probability, speaker comparison. Email: upload or raw paste, safe preview, interactive highlights, SPF/DKIM/DMARC, sender/domain analysis, entities. Document: document as main visual, scan animation, heat-map overlays, zoom/pan, OCR, MRZ, field validation, face comparison. **Add to investigation** offers a new or an existing investigation |
| Investigations | `/investigations`, `?view=intel` | Table with search, status filter, sort; **Try sample** loads a labelled sample case; **Create investigation** |
| Investigation | `/investigations/:id` | Evidence by channel (add more evidence in place, correlation re-runs), related entities, financial risk, correlation preview, timeline, threat intelligence |
| New investigation | `/investigations/new` | 3-step form with Web Crypto hashing; opens the correlation graph as the case forms |
| Correlation Graph | `/graph/:id` | Full-screen canvas with right analysis panel: draggable nodes, 4 layouts, zoom/pan, fullscreen, node and edge inspectors (why linked, weight and temporal decay), expandable identifiers, filters, path highlight, isolate, campaign cluster, rule layer, honest GNN status, synced timeline, **Replay formation** |
| Risk Intelligence | `/risk/assessment\|whatif\|optimizer` | Noisy-OR fusion flow, fuzzy decision, contributions, risk evolution; what-if sliders separate from actual results; GA + NSGA-II investment optimiser; formulas in the calculation inspector |
| AI Response | `/response` | Live agent activity: examining evidence → related threats → financial risk → hypotheses → actions → execute & verify → outcome. Approval cards for Tier 2 actions; each action shows Planned → Approved → Executed → Verified as separate states; decision history, agent log and tool calls in expandable panels |
| Evidence Vault | `/evidence` | Searchable forensic library with real previews (audio player, readable email, document image), compact integrity/detection/custody panel, verification animation, chain-of-custody strip, audit history, JSON/CSV/HTML exports; hashes and raw JSON in expandable details |
| Reports & Analytics | `/reports` | Metrics computed from the workspace; accuracy figures only when evaluation results are loaded, otherwise **Not evaluated** |
| Settings | `/settings` | Profile, Appearance & theme, Notifications, Motion, Model configuration, Risk & response policies, Backend integrations (advanced options inside each section) |

Old `/app/...` URLs redirect to the new routes. The workspace starts with one labelled sample case (CAM-024); more samples load on demand from **Investigations → Try sample**.

### Correlation rule layer

`src/domain/rules.ts` evaluates the disclosure's expert rules (vendor-impersonation BEC with voice confirmation, shared infrastructure, beneficiary reuse across channels, new beneficiary on a pending payment) directly over each campaign's evidence. The learning layer (GNN link prediction / node classification) is a backend component; when it is not connected the workspace says so and shows no GNN scores.

## What is real and what is simulated

| Real (computed in your browser) | Simulated / demonstration |
| --- | --- |
| Noisy-OR fusion, corroboration, expected loss, Mamdani inference | Detector scores for the synthetic campaigns |
| Edge weights `s·e^(−Δt/τ)`, graph construction, correlation confidence | Region findings (voice regions, document tamper boxes) on the specimens |
| SHA-256 chain (pure JS) **and** independent Web Crypto re-verification | Agent tool execution: payment hold, quarantine and freeze hit simulated interfaces |
| Tamper detection on an edited copy | Threat-intel reputation and blacklist flags (demo feed) |
| Waveform + STFT spectrogram (of a deterministic synthetic signal, or your uploaded audio) | Speaker-verification metrics on the specimen call |
| Email header parsing, SPF/DKIM/DMARC read-out, Levenshtein domain diff, entity extraction | Reliability weights and λ: documented demo parameters chosen to reproduce the worked example |
| ICAO 9303 MRZ check digits | Control-effect curves and threat frequencies in the optimiser |
| Genetic algorithm and NSGA-II over the stated assumptions | |
| Web Crypto hashing of uploaded files | |

### Honesty guarantees (enforced in code)

- **Uploads are never given invented forensic findings.** In demo mode the adapter returns `status: "unavailable"`, so uploads show "Not scored". Without scores, P* is shown as "—" and no approvals are generated (see the test *user uploads without a backend stay unscored*).
- **Failed live calls are shown as failures.** They are never silently replaced with demo predictions.
- **Missing modalities are excluded from fusion, never imputed.**
- **Emails are rendered as plain text nodes only.** There is no HTML parsing, no remote content, and URLs are defanged (`hxxps://…[.]…`).
- **Evidence is held in memory only.** It is never written to localStorage, sessionStorage or IndexedDB. Only settings (localStorage) persist. The UI states that browser storage is **not** immutable forensic storage.
- **Every value is labelled by origin:** *Synthetic demo*, *Your upload* or *Backend*.
- **No fabricated accuracy.** Reports shows *Not evaluated* until you load an evaluation JSON produced by a real pipeline.
- **No fake testimonials, customer logos or pricing.**
- A correlation hull is only drawn around two or more correlated events.

---

## Architecture

```
src/
  domain/        pure, framework-free logic (unit-tested)
    types.ts       domain model
    risk.ts        noisyOr · corroborate · expectedLoss · fuse · assessCampaign
    fuzzy.ts       Mamdani inference
    graph.ts       entity/event graph, edge weights, correlation confidence
    ledger.ts      hash-chained records, verifyChain (Web Crypto)
    world.ts       World state + the 18-step investigation pipeline (buildSteps)
    scenarios.ts   six synthetic scenarios (CAM-024 is canonical)
    optimizer.ts   GA + NSGA-II
    mrz.ts · email-parse.ts · defaults.ts
  store/         zustand store (single shared World) + selectors
  services/      typed API contract: DemoAdapter | HttpAdapter, TanStack Query hooks
  components/    ui primitives, graph (cytoscape), viz, voice, email, document, home, shell
  pages/         public (Home, Login) and app (17 workspace pages)
```

One `World` object holds the campaigns, events, entities, edges, risk, agent runs, actions, approvals, notifications and ledgers. Each campaign advances through a deterministic **18-step pipeline**; a step can wait (`ready`) on a human approval. New Investigation, the AI Response agent and the approval console all drive this same pipeline, so every page updates together.

### Technology choices

- React 19, TypeScript (strict), Vite 8, Tailwind CSS v4 design tokens.
- motion, cytoscape.js (correlation graph), recharts, wavesurfer.js, Radix primitives, cmdk, sonner, zustand, TanStack Query.
- **3D and motion layer:** three.js through `@react-three/fiber`, `@react-three/drei` and `@react-three/postprocessing` (bloom) for the home hero: a glass shield with three modality orbits and data packets streaming into one correlated core. It follows the pointer, reacts to hover and click, drifts with scroll, stops rendering when off-screen, and loads as its own lazy chunk on the home page only.
- **Glass and pointer effects:** frosted-glass panels (`backdrop-filter`) over an animated aurora background, a pointer-following spotlight on every panel (`.spotlight`), a cursor ring and glow (fine pointers only), 3D tilt cards and magnetic buttons (`src/components/fx`). Everything turns static under the app's reduced-motion setting or the OS preference, and the native cursor is never hidden.

---

## Configuration

```bash
# .env.local
VITE_API_MODE=demo            # demo (default) | live
VITE_API_BASE_URL=http://localhost:8000
VITE_API_STREAM_URL=http://localhost:8000/api/v1/stream
```

In live mode, Settings → Integrations shows each service as **Connected**, **Failed** or **Not configured**, based on `GET /api/v1/health`. The full request/response contract is in [docs/BACKEND.md](docs/BACKEND.md).

---

## Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | passes, 0 errors |
| `npm run lint` | 0 errors (remaining warnings are React-compiler advisories: fast-refresh exports, setState-in-effect for data loading) |
| `npm test` | 18 / 18 passing |
| `npm run build` | succeeds; routes are code-split, with charts, graph and audio in separate chunks |

All pages were rendered and inspected in headless Chrome at 1440×900 and 390×844, in dark and light themes. These end-to-end flows were exercised:
- GA run;
- Tier 2 approval through to verified;
- chain verification;
- adding an uploaded `.eml` to an existing investigation from Detection Studio;
- a New Investigation from an uploaded `.eml`.

## Known limitations

- Live-mode stream events currently surface as notifications only. Mapping them into the World state depends on the backend's event schema (see docs/BACKEND.md).
- Uploaded originals are kept in memory for the current tab only. After a reload, only their hashes remain.
- There is no authentication yet (single local session). Production should use SSO/OIDC with server-side RBAC, and the backend must re-enforce the Tier 2 approval rule.
