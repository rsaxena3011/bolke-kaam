# First Wispr Flow prompt — BolKe Kaam core loop

Dictate this into Wispr Flow with your cursor in the editor. It is
written to be spoken aloud, in short sentences, and it is faithful to
the filed Round 1 prompt draft V18 (ACTIVITY_2_PROMPT_DRAFT_V18.md,
800 words). It builds the core loop only — nothing else. The demo
data set is decided by the merged Round 2 plan; until then, use the
filed prompt's seed ledger below, and do not invent other customers.

---

Build the core loop of BolKe Kaam, a single-file HTML5 ledger app for
an Indian neighbourhood shopkeeper.

The loop is: speak, then structured draft, then readback, then confirm,
then save. Five states only. Idle, Listening, Clarifying,
Await Confirmation, and Saved or Cancelled, back to Idle.

Push to talk. Tap toggles listening. Three seconds of pause stops
capture. Use SpeechRecognition with language hi-IN. Ask for a hi-IN
voice for readback if one is available. If speech is unsupported,
denied, or offline, explain it on screen, and fall back to labelled
typed fields with typed confirmation. If speech synthesis fails,
display the readback as text.

Parsing is deterministic only. Four actions. Add Credit, Record
Repayment, Get Balance, Undo. Add Credit and Record Repayment need a
customer ID and a positive amount. Get Balance needs a customer ID
only. Undo needs the original receipt ID, and it derives the customer
ID and the inverse amount from it.

Never infer a missing field. Never guess. If a name or an amount is
unclear, ask one short question instead of guessing. On a duplicate
name, ask which one, never pick. Spoken fields use recognition
confidence. Fuzzy match is zero point five, missing or unavailable is
zero. Below zero point seven, ask by labelled typed input. Typed or
tapped fields count as one point zero. On ties, ask, never pick.

Respect spoken corrections. If the shopkeeper says "nahi, 150" after
saying 500, throw away the first number, rebuild the draft from 150,
and read back the new draft. A bare "nahi", or Cancel, cancels only
the unsaved draft, in any state.

Read back every consequential transaction before committing it. The
readback names the customer, the action, the amount, and the new
balance. Then ask "Save karoon?" Accept "Haan", "theek hai", or
"kar do" only in the Await Confirmation state. Get Balance answers
without confirmation and saves no event.

Money is integer paise, amount times one hundred. Reject non-whole
paise. Add credit, subtract repayment. Balances are derived from the
event log, never stored separately. Overpayment is rejected: keep the
draft, ask for another amount.

Every saved change writes one event to localStorage, with the type,
customer ID, signed delta, balance before and after, receipt ID, and
timestamp in Asia/Kolkata time. A reversal stores the original receipt
ID. Receipt IDs start at R-1042 and go up by one per save. Unsaved
drafts and balance queries consume no receipt ID.

Undo is allowed only for an unreversed original transaction receipt,
within exactly 24 hours of saving. Show the undo preview first: the
original receipt, the inverse amount, balances before and after, and
the next receipt ID as a candidate. Require a fresh confirmation.
Recheck eligibility before saving. Reject a repeat undo and any
reversal that would make a balance negative.

Seed the ledger once, from a Reset: customer C-101, Ramesh Sharma,
son of Mohan, balance 1200 rupees. Customer C-102, Ramesh Verma, son
of Suresh, balance 400 rupees. Customer C-103, Sita Devi, balance
zero. Replay events in receipt order. Reset removes only the ledger's
localStorage value and restores the seeds and the receipt counter.

A wrong or ambiguous amount silently saved is a release blocker. Make
every committed operation reversible through an explicit correction
workflow. Keep the visible transaction receipt and running balances on
screen. Use simple language and minimal visual interaction. One
operator only, no speaker authentication, other tabs read-only.

---

## After dictating — checks before calling it done

1. `docker compose up` serves the page on port 8080.
2. Test 1 from V18: credit C-101 by 500, approve — balance 1,700,
   receipt R-1042.
3. Test 2 from V18: credit C-101 by 500, correct to 150, approve —
   balance 1,350, receipt R-1042.
4. Test 4 from V18: ask "Ramesh Sharma ka balance kitna hai?" —
   answer "850 rupay" after test 3, no event saved.
5. Bare "Ramesh" asks "Ramesh Sharma ya Ramesh Verma?" — never picks.
6. Test 8 from V18: silent through the timeout, reminder, second
   timeout — draft cancelled, no event, balance unchanged.

(Full test list: tests 1–16 in ACTIVITY_2_PROMPT_DRAFT_V18.md.)
