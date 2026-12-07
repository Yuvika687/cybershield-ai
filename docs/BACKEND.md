# Backend integration contract

The frontend talks to the backend only through `src/services/api.ts` (`CyberShieldApi`). Set `VITE_API_MODE=live` and `VITE_API_BASE_URL` to switch from the in-browser `DemoAdapter` to the `HttpAdapter`. Requests are sent with `credentials: 'include'`, so use cookie sessions or a same-origin proxy.

**Rule:** if a live request fails, the UI shows the failure ("Analysis failed" / service **Failed**). It never substitutes demo output.

## `GET /api/v1/health`

```jsonc
{
  "mode": "live",
  "checkedAt": "2026-12-07T10:00:00Z",
  "services": [
    { "id": "email",    "label": "Email intelligence",    "state": "connected", "detail": "model email-threat-fusion 1.4.0" },
    { "id": "voice",    "label": "Voice intelligence",    "state": "failed",    "detail": "GPU worker unreachable" },
    { "id": "document", "label": "Document intelligence", "state": "connected", "detail": "" },
    { "id": "graph",  "label": "Correlation engine", "state": "connected", "detail": "" },
    { "id": "risk",   "label": "Risk engine",        "state": "connected", "detail": "" },
    { "id": "agent",  "label": "Agent runtime",      "state": "connected", "detail": "" },
    { "id": "ledger", "label": "Evidence ledger",    "state": "connected", "detail": "WORM bucket" }
  ]
}
```

`state` is one of `connected | demo | not-configured | failed`. Polled every 30 s and shown in the top bar, the Detection Hub and Settings → Integrations.

## `POST /api/v1/detect/{modality}`

`modality` is `email | voice | document`. The body is `multipart/form-data`:

| field | type | notes |
| --- | --- | --- |
| `file` | binary | uploaded artefact (.eml, audio, image/PDF) |
| `raw` | string | alternative to `file` for pasted email source |
| `reference` | binary, optional | e.g. enrolled voice sample or reference photo |

Response:

```jsonc
{
  "result": {
    "modality": "voice",
    "probability": 0.65,            // calibrated, or null when not produced
    "status": "complete",           // pending | complete | unavailable | failed
    "modelId": "voice-cnn-lstm",
    "modelVersion": "2.1.0",
    "origin": "backend",
    "indicators": [{ "label": "Speaker similarity", "value": "0.81", "severity": "warn" }],
    "attributions": [{ "feature": "hf_energy_rolloff", "value": 0.19 }],
    "analysedAt": "2026-12-07T10:00:03Z"
  },
  "forensic": { /* optional module payload: VoiceAnalysis | EmailAnalysis | DocumentAnalysis (src/domain/types.ts) */ }
}
```

The shapes of `VoiceAnalysis` (regions with time and frequency bands), `EmailAnalysis` (auth, hops, highlights) and `DocumentAnalysis` (regions in a 1000×620 coordinate space, fields, MRZ) are defined in `src/domain/types.ts`. When `forensic` is returned in that shape, the detection pages render it directly.

## Event stream — `VITE_API_STREAM_URL`

Server-Sent Events. Each `data:` line is JSON:

```jsonc
{ "type": "detection" | "campaign" | "agent" | "approval" | "ledger", "payload": { } }
```

The client subscribes in live mode (`LiveStream` in `src/App.tsx`) and surfaces events as notifications. To drive the workspace from the server, map each payload to the matching `World` record (`DetectionEvent`, `Campaign`, `AgentRun`, `ApprovalRequest`, `LedgerRecord`) in the store.

## Server-side responsibilities

- Re-enforce the autonomy tiers: Tier 2 actions must require a recorded human approval **on the server**, not only in the UI.
- Store evidence in append-only (WORM) storage, chain record hashes the same way as `src/domain/ledger.ts`, and periodically anchor a Merkle root with a trusted timestamp.
- Authenticate with SSO/OIDC and apply role-based access (Investigator, Risk Manager, Administrator, Auditor).
- Publish calibration and evaluation metrics as `{ module, metric, value, dataset }[]`. Reports & Analytics can load this file.
