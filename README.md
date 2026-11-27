# BolKe Kaam — run your shop by speaking

A voice-first business assistant for India's neighbourhood shopkeepers.
Millions of shopkeepers run their business on spoken instructions,
memory and handwritten ledgers. A customer takes goods on credit,
another pays back part of an old balance, a third orders twelve packets
for tomorrow — and the shopkeeper is supposed to stop serving, find the
right page, and type it all into a form. During rush hour that entry is
skipped, or written wrong, and a wrong amount damages both money and
trust.

BolKe Kaam turns natural speech into a proposed business action: add
credit, record a repayment, check a balance. It reads the customer, the
amount and the action back before anything is saved. If a name or
amount is unclear, it asks one short question instead of guessing. If
the shopkeeper corrects themselves mid-sentence, it follows the
correction, not the first number. The AI proposes, the software checks
the maths, and the shopkeeper confirms. Nothing is saved silently.

(This is the filed Round 1 idea, submitted 2026-11-18, 219 words.
Round 1 is complete: all 3 activities submitted, entry locked solo.)

## How to run

```bash
docker compose up --build
```

Then open http://localhost:8080

The organiser's rule: build on the Docker Compose template from day
one — if `docker compose up` doesn't start the app, the submission
isn't scored. The compose file serves this single-file HTML5 app with
nginx on port 8080.

> NOTE: the boot was NOT executed on the build VM (Docker is not
> installed there). The compose file is YAML-validated. Verify
> `docker compose up` boots the app on a machine with Docker before
> claiming it works.

## Submission checklist (Round 2)

- [x] Public repo — this repo (https://github.com/rsaxena3011/bolke-kaam)
- [ ] YouTube video walkthrough — not built yet
- [ ] Idea deck — not built yet
- [ ] Deployed link — optional, not built yet

Target file day: **Sun 29 Nov 2026 evening**.
Deadline: **Mon 30 Nov 2026, 23:59 IST**.

## What is NOT built yet

This repo is a **scaffold** (2026-11-27). The merged Round 2 plan
(panel brainstorm in progress) fills it in. Not built yet:

- The voice loop: speak → structured {name, action, amount} →
  readback → confirm → save
- Speech recognition and readback (hi-IN, per the filed Round 1 prompt)
- Deterministic parsing, confirmation states, undo
- Demo data — the ledger is deliberately empty; no fake customers, no
  fake balances until the merged plan decides the demo set
- Video walkthrough and idea deck

The first build prompt is in
[FIRST_PROMPT_WISPR_FLOW_2026-11-27.md](FIRST_PROMPT_WISPR_FLOW_2026-11-27.md),
written to be dictated into Wispr Flow.

## Hackathon facts

- C193 Scaler × Wispr Flow Hackathon. Theme: voice-first tools for
  India. Track 04, Small business — voice bookkeeping for shopkeepers.
- Prize: ₹30 lakh across 15 teams. 1st ₹7 lakh + 12 months Flow Pro,
  2nd ₹5 lakh, 3rd ₹3 lakh, 4th–15th ₹1.25 lakh each. Plus a sponsored
  Singapore trip and interview access at Wispr.
- Round 1 = 10% of the final score (Activities 2 and 3 only).
  Top 1,000 shortlist: 2 Dec 2026. Finale (in person): 13 Dec 2026,
  campus/city not announced.
- Solo entry. Free to enter.

## License

MIT — see [LICENSE](LICENSE).
