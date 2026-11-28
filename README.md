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

## Supported browser + mic setup

- **Chrome (desktop or Android) is the only tested path.** Speech
  recognition uses the Web Speech API (`SpeechRecognition`, `hi-IN`);
  it works in Chrome. Firefox and Safari do not expose
  SpeechRecognition the same way, so voice input there shows the
  "voice recognition is not available" message and the typed form is
  the way in.
- Grant microphone permission when Chrome asks. Without it, the mic
  button shows the permission error and the typed form is the fallback.
- The mic is tap-to-toggle: tap once to start, tap again (or 3 seconds
  of silence) to stop. Speak Hindi or Hinglish.

## Speech + network dependencies

- Voice recognition and the Hindi readback voice depend on the
  browser's speech services: Chrome's recognition runs through
  Google's speech service, so it needs a network connection. Offline,
  the app still opens, the ledger still loads, and the typed form
  still works end to end (offline typed credit survives a refresh —
  see test V18-10).
- The Hindi readback voice is requested as `hi-IN`; if no Hindi voice
  is installed, the browser falls back to its default voice.
- No other network calls exist: no CDN, no fetch, no analytics, no
  keys. The app is one HTML file served by nginx.

## Supported utterances

- Credit: "Ramesh Sharma ko 500 udhaar likh do" (also "jod do", "likh
  do"). Amounts as digits or Hindi words ("do sau" = 200,
  "dedh sau" = 150).
- Repayment: "Ramesh ne 500 purane udhaar ke diye" / "Ramesh Sharma
  ko 500 jama karo".
- Balance: "Ramesh Sharma ka balance kitna hai?"
- Sale (credit sale, no inventory): "12 packet diye, 220 per packet"
  (also "barah packet diye, do sau bees per packet").
- Correction, mid-sentence or after the readback: "Meena ke khaate
  mein 120 jodo — nahi, 150" / "Nahi, 150".
- Confirm: "Haan", "theek hai", "kar do". Cancel: "Nahi" (bare).
- Disambiguation: a bare "Ramesh" asks which one — answer "Sharma"
  or "Verma" (full name works too).
- Undo: open a receipt's Undo button (within 24h of the receipt),
  confirm the preview.
- Low-confidence speech (below 0.7, or no confidence reported) is
  never read back: the app asks you to confirm the fields in the
  typed form instead.

## Limitations

- One ledger, one writer: the app is single-operator. A second tab
  opens read-only (first tab keeps writership); a read-only tab
  cannot save, undo, or reset.
- Four demo customers only (see seed data below); there is no "add
  customer" path. Amounts must be whole rupees.
- Sale is a narrow credit sale (qty × unit price → credit). No
  inventory, no stock deduction, no partial-quantity returns.
- The confirmation timer is 10 seconds from the end of the readback,
  one reminder, then 10 more seconds, then the draft cancels.
- The demo data is fictional. The field test (real shopkeeper,
  real shop) is not run yet.
- `docker compose up` has not been executed anywhere yet (see the
  note under "How to run").

## Seed data + reset procedure

Seed customers (restored by Reset, receipts restart at R-1042):

| ID | Customer | Father | Opening balance |
|----|----------|--------|-----------------|
| C-101 | Ramesh Sharma | Mohan | ₹1,200 |
| C-102 | Ramesh Verma | Suresh | ₹400 |
| C-103 | Sita Devi | — | ₹0 |
| C-104 | Meena Devi | — | ₹0 |

Reset: click "Reset ledger", confirm "Yes, reset". It clears the
app's localStorage key (`bolke_kaam_ledger_v1`) and restores the four
seeds and the receipt counter. Every demo take and every test starts
from Reset.

## Privacy

- Everything lives in this browser's localStorage under
  `bolke_kaam_ledger_v1`. No account, no server, no data leaves the
  machine except the browser's own speech-recognition traffic (see
  "Speech + network dependencies").
- No keys, no secrets, no `.env` values: the app reads zero
  environment variables (see `.env.example`).

## How to run tests

```bash
node test/test-bolke.js
```

Runs the shipped `index.html` (script extracted into a Node vm
context with localStorage/speech shims) — 16 V18 tests, 8 demo
acceptance checks, 1 two-tab lock check, plus fix-verification
checks for the REVIEW1/REVIEW2 findings and a UI smoke check that
every element id the UI layer looks up exists in the markup. Exit 0
means all checks pass.

## Submission checklist (Round 2)

- [x] Public repo — this repo (https://github.com/rsaxena3011/bolke-kaam)
- [ ] YouTube video walkthrough — not built yet
- [ ] Idea deck — not built yet
- [ ] Deployed link — optional, not built yet

Target file day: **Sun 29 Nov 2026 evening**.
Deadline: **Mon 30 Nov 2026, 23:59 IST**.

## What is built

The app is built (2026-11-28, Round 2 build): `index.html` is a
single-file voice-first kirana ledger — speak → structured
{name, action, amount} → Hindi readback → confirm → save, with
clarification questions instead of guessing, mid-sentence correction
("nahi, 150"), overpayment rejection, 10s + reminder + 10s confirmation
timers, undo within 24h (with eligibility rechecked at save), typed
fallback, and a two-tab single-writer lock. Demo data: 4 customers
(Ramesh Sharma ₹1,200, Ramesh Verma ₹400, Sita Devi ₹0, Meena Devi ₹0),
receipts from R-1042. All data lives in the browser (localStorage);
no server, no network calls, no keys.

Tested: `node test/test-bolke.js` — **52 checks pass, 0 fail** (16 V18 tests,
8 demo acceptance checks, 1 two-tab lock check, 22 fix-verification
checks for the REVIEW1/REVIEW2 findings including a UI smoke check,
5 fix-verification checks for the REVIEW3 findings), run against the
shipped `index.html` itself.

Still NOT built yet:

- Video walkthrough and idea deck
- Deployed link (optional)

The first build prompt is in
[FIRST_PROMPT_WISPR_FLOW_2026-11-27.md](FIRST_PROMPT_WISPR_FLOW_2026-11-27.md),
written to be dictated into Wispr Flow.

## Hackathon facts

- C193 Scaler × Wispr Flow Hackathon. Theme: voice-first tools for
  India. Track 04, Small business — voice bookkeeping for shopkeepers.
- Prize: ₹30 lakh across 15 teams. 1st ₹7 lakh + 12 months Flow Pro,
  2nd ₹5 lakh, 3rd ₹3 lakh, 4th–15th ₹1.25 lakh each. Plus a sponsored
  Singapore trip and interview access at Wispr.
- Round 1 is not scored and has no effect on the Round 2 score
  (Activities 2 and 3 only were the Round 1 work).
  Top 1,000 shortlist: 2 Dec 2026. Finale (in person): 13 Dec 2026,
  campus/city not announced.
- Solo entry. Free to enter.

## License

MIT — see [LICENSE](LICENSE).
