#!/usr/bin/env node
/* BolKe Kaam — test harness (V18 §test matrix).
 * Extracts the shipped <script> from build-r2/index.html and runs it in a
 * Node vm context with a localStorage shim, a manual clock and a speak stub.
 * 16 V18 tests + 8 demo acceptance checks + 1 manual two-tab lock check
 * + 22 fix-verification checks (REVIEW1/REVIEW2 findings, including the
 * UI smoke check).
 * Exit 0 only when every check passes. Usage: node test-bolke.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const m = html.match(/<script>([\s\S]*?)<\/script>/);
if (!m) { console.error('FATAL: no <script> block found in index.html'); process.exit(2); }
const sandbox = { console: console, setTimeout: setTimeout, clearTimeout: clearTimeout, Date: Date };
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(m[1], sandbox);
const B = sandbox.BolKeKaam;

/* ---------- shims ---------- */
function makeStorage() {
  const o = {};
  return {
    getItem: function (k) { return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : null; },
    setItem: function (k, v) { o[k] = String(v); },
    removeItem: function (k) { delete o[k]; }
  };
}
function makeClock(startMs) {
  let now = startMs || 1700000000000;
  let timers = [];
  let nextId = 1;
  return {
    now: function () { return now; },
    setTimeout: function (fn, ms) { const id = nextId++; timers.push({ id: id, due: now + ms, fn: fn }); return id; },
    clearTimeout: function (id) { timers = timers.filter(function (t) { return t.id !== id; }); },
    advance: function (ms) {
      const target = now + ms;
      for (;;) {
        let bi = -1, bd = Infinity;
        timers.forEach(function (t, i) { if (t.due <= target && t.due < bd) { bd = t.due; bi = i; } });
        if (bi === -1) break;
        const t = timers.splice(bi, 1)[0];
        now = t.due;
        t.fn();
      }
      now = target;
    }
  };
}
function makeApp(opts) {
  opts = opts || {};
  const storage = opts.storage || makeStorage();
  const clock = opts.clock || makeClock(opts.startMs);
  const spoken = [];
  const app = B.createApp({
    storage: storage, clock: clock,
    speak: function (text, onEnd) { spoken.push(text); if (onEnd) onEnd(); },
    channelFactory: opts.channelFactory || null
  });
  return { app: app, storage: storage, clock: clock, spoken: spoken };
}
/* Shared BroadcastChannel bus for the two-tab check. */
function makeBus() {
  const chans = [];
  return {
    factory: function (name) {
      const ch = {
        _onmessage: null,
        postMessage: function (msg) {
          chans.forEach(function (other) {
            if (other !== ch && other._onmessage) other._onmessage(msg);
          });
        },
        set onmessage(fn) { this._onmessage = fn; },
        get onmessage() { return this._onmessage; }
      };
      chans.push(ch);
      return ch;
    }
  };
}

/* ---------- tiny framework ---------- */
let pass = 0, fail = 0;
const failures = [];
function test(name, fn) {
  try { fn(); pass++; console.log('PASS  ' + name); }
  catch (e) { fail++; failures.push(name + ': ' + e.message); console.log('FAIL  ' + name + ' — ' + e.message); }
}
function eq(a, b, msg) { if (a !== b) throw new Error(msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }
function ok(c, msg) { if (!c) throw new Error(msg); }
function bal(app, id) { return app.getBalance(id) / 100; } // getBalance returns paise
function evCount(app) { return app.getEvents().length; }
function lastReceipt(app) { const evs = app.getEvents(); return evs.length ? evs[evs.length - 1].receipt_id : null; }

/* Credit 150 for Ramesh Sharma, then confirm. Shared helper. */
function credit150Confirmed(t) {
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'balance after credit 150');
  eq(lastReceipt(t.app), 'R-1042', 'receipt R-1042');
}

/* ================= V18 tests (16) ================= */
/* (1) Credit 500 → 1,700, R-1042. */
test('V18-01 credit 500 -> 1700, R-1042', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  ok((t.app.getDraft().readbackText || '').indexOf('500') !== -1, 'readback names 500');
  ok((t.app.getDraft().readbackText || '').indexOf('1,700') !== -1, 'readback names 1,700');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1700, 'balance 1700');
  eq(lastReceipt(t.app), 'R-1042', 'receipt R-1042');
  eq(evCount(t.app), 1, 'one event');
});
/* (2) Correct 500 → 150 → 1,350, R-1042. */
test('V18-02 correction 500 -> 150 -> 1350, R-1042', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.9);
  t.app.handleTranscript('Nahi, 150', 0.9);
  const d = t.app.getDraft();
  eq(d.amountPaise, 15000, 'draft corrected to 150');
  eq(d.balanceAfter, 135000, 'draft balance 1350');
  const a = t.app.getAudit();
  ok(a && a.from === 500 && a.to === 150, 'audit {500 -> 150}');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'receipt R-1042');
});
/* (3) After (2): repay 500 → 850, R-1043. */
test('V18-03 after (2): repay 500 -> 850, R-1043', function () {
  const t = makeApp();
  credit150Confirmed(t); // sets up the 1350 state of test (2)
  t.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 850, 'balance 850');
  eq(lastReceipt(t.app), 'R-1043', 'receipt R-1043');
});
/* (4) After (3): balance query 850, no event. */
test('V18-04 after (3): balance query 850, no event', function () {
  const t = makeApp();
  credit150Confirmed(t);
  t.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  const before = evCount(t.app);
  t.app.handleTranscript('Ramesh Sharma ka balance kitna hai?', 0.9);
  eq(bal(t.app, 'C-101'), 850, 'balance still 850');
  eq(evCount(t.app), before, 'no new event');
  eq(lastReceipt(t.app), 'R-1043', 'last receipt still R-1043');
});
/* (5) Balance query, bare "Ramesh": ask which; reply "Sharma": 1,200, no event. */
test('V18-05 bare Ramesh -> clarify -> Sharma 1200, no event', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ka balance kitna hai?', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'clarifying state');
  ok((t.app.getClarify().options || []).length === 2, 'two Ramesh options');
  t.app.handleTranscript('Sharma', 0.9);
  eq(bal(t.app, 'C-101'), 1200, 'Sharma balance 1200');
  eq(evCount(t.app), 0, 'no event');
});
/* (6) Credit C-101, no amount: ask by labelled-typed input; typed 150 → 1,350, R-1042. */
test('V18-06 missing amount -> typed 150 -> 1350, R-1042', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko udhaar likh do', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'clarifying for amount');
  eq(t.app.getClarify().field, 'amount', 'clarify field is amount');
  t.app.handleTyped({ amount: '150' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback after typed amount');
  eq(t.app.getDraft().amountPaise, 15000, 'draft 150');
  t.app.confirm();
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'receipt R-1042');
});
/* (7) Repay C-101 1,201: overpayment rejected, no event, balance 1,200. */
test('V18-07 overpayment 1201 rejected, balance 1200', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 1201 jama karo', 0.9);
  eq(evCount(t.app), 0, 'no event');
  eq(bal(t.app, 'C-101'), 1200, 'balance still 1200');
  ok(t.app.getState() === 'CLARIFYING' || t.app.getState() === 'AWAIT_CONFIRMATION', 'draft kept open, state ' + t.app.getState());
});
/* (8) Credit 150 → 10s silence → reminder → 10s silence → cancel; no event, balance 1,200. */
test('V18-08 timeout: reminder then cancel, no event', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  t.clock.advance(10000);
  ok(t.spoken.join(' ').indexOf('Save karoon ya nahi') !== -1, 'reminder spoken');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'still awaiting after reminder');
  t.clock.advance(10000);
  eq(t.app.getState(), 'IDLE', 'cancelled back to idle');
  eq(evCount(t.app), 0, 'no event');
  eq(bal(t.app, 'C-101'), 1200, 'balance still 1200');
});
/* (9) Two ops, separate confirmations: R-1042/1,350 then R-1043/500. */
test('V18-09 two ops, separate confirmations', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do aur Ramesh Verma ko 100 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'op1 readback');
  eq(t.app.getDraft().customerId, 'C-101', 'op1 is Sharma');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'Sharma 1350');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'op2 readback presented');
  eq(t.app.getDraft().customerId, 'C-102', 'op2 is Verma');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-102'), 500, 'Verma 500');
  eq(lastReceipt(t.app), 'R-1043', 'R-1043');
});
/* (10) Offline typed credit survives refresh. */
test('V18-10 typed credit survives refresh', function () {
  const t = makeApp();
  t.app.handleTyped({ customerId: 'C-101', action: 'ADD_CREDIT', amount: '150' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback after typed');
  t.app.confirm();
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
  // Simulate a refresh: new app instance on the SAME storage.
  const t2 = makeApp({ storage: t.storage, clock: makeClock() });
  eq(bal(t2.app, 'C-101'), 1350, 'balance survives refresh');
  eq(lastReceipt(t2.app), 'R-1042', 'receipt survives refresh');
});
/* (11) After (2): undo R-1042 within 24h → REVERSAL R-1043, 1,200; repeat rejected. */
test('V18-11 undo within 24h -> REVERSAL, repeat rejected', function () {
  const t = makeApp();
  credit150Confirmed(t);
  const r = t.app.requestUndo('R-1042');
  ok(r.ok, 'undo preview opened');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'undo readback state');
  t.app.confirm();
  eq(bal(t.app, 'C-101'), 1200, 'balance back to 1200');
  eq(lastReceipt(t.app), 'R-1043', 'REVERSAL is R-1043');
  eq(t.app.getEvents()[t.app.getEvents().length - 1].type, 'REVERSAL', 'event is REVERSAL');
  const r2 = t.app.requestUndo('R-1042');
  ok(!r2.ok, 'repeat undo rejected');
  eq(evCount(t.app), 2, 'no new event on repeat');
});
/* (12) Typed confirmation: credit 150, typed confirm → 1,350, R-1042. */
test('V18-12 typed confirmation -> 1350, R-1042', function () {
  const t = makeApp();
  t.app.handleTyped({ customerId: 'C-101', action: 'ADD_CREDIT', amount: '150' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  const res = t.app.confirm();
  ok(res.ok, 'typed confirm accepted');
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* (13) Credit 150 → 10s silence → reminder → "Haan" within 10s → saved. */
test('V18-13 Haan inside second 10s window saves', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.clock.advance(10000);
  ok(t.spoken.join(' ').indexOf('Save karoon ya nahi') !== -1, 'reminder spoken');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* (14) Credit 150 → "Nahi" → 1,200, no event, next R-1042. */
test('V18-14 bare Nahi cancels, receipt counter unconsumed', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.app.handleTranscript('Nahi', 0.9);
  eq(t.app.getState(), 'IDLE', 'back to idle');
  eq(evCount(t.app), 0, 'no event');
  eq(bal(t.app, 'C-101'), 1200, 'balance 1200');
  eq(t.app.getLedger().nextReceiptNum, 1042, 'next receipt still 1042');
});
/* (15) Credit 100 → readback → change to 150 → new readback → "Haan" → 1,350, R-1042. */
test('V18-15 field edit voids readback, fresh readback, 1350', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 100 udhaar likh do', 0.9);
  const firstReadback = t.app.getDraft().readbackText;
  t.app.editDraftAmount('150');
  const secondReadback = t.app.getDraft().readbackText;
  ok(secondReadback !== firstReadback, 'readback re-issued after edit');
  ok(secondReadback.indexOf('150') !== -1, 'new readback names 150');
  eq(t.app.getDraft().amountPaise, 15000, 'draft now 150');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* (16) After (2): undo R-1042 opened past 24h → rejected, no REVERSAL, 1,350, Undo hidden. */
test('V18-16 undo past 24h rejected, no REVERSAL', function () {
  const t = makeApp();
  credit150Confirmed(t);
  // A later session: the same ledger, clock 24h + 1s past the save.
  const laterClock = makeClock(1700000000000 + 24 * 3600 * 1000 + 1000);
  const t2 = makeApp({ storage: t.storage, clock: laterClock });
  eq(bal(t2.app, 'C-101'), 1350, 'balance 1350 in later session');
  const chk = t2.app._isUndoEligible('R-1042', laterClock.now());
  ok(!chk.ok, 'not eligible past 24h');
  const r = t2.app.requestUndo('R-1042');
  ok(!r.ok, 'undo request rejected');
  eq(evCount(t2.app), 1, 'no REVERSAL event');
  eq(bal(t2.app, 'C-101'), 1350, 'balance still 1350');
});

/* ================= Demo acceptance (8) ================= */
/* D-A1: C-104 exists at ₹0 and resets reproduce it. */
test('D-A1 C-104 Meena Devi exists at 0, reset reproduces', function () {
  const t = makeApp();
  const meena = t.app.getCustomers().filter(function (c) { return c.id === 'C-104'; })[0];
  ok(meena && meena.name === 'Meena Devi', 'C-104 is Meena Devi');
  eq(bal(t.app, 'C-104'), 0, 'Meena opens at 0');
  t.app.reset();
  eq(bal(t.app, 'C-104'), 0, 'Meena 0 after reset');
  eq(t.app.getCustomers().length, 4, 'four seed customers');
});
/* D-A2: Meena 120 → 150 correction works (inline pivot in one transcript). */
test('D-A2 Meena 120 -> 150 inline pivot, R-1042', function () {
  const t = makeApp();
  t.app.handleTranscript('Meena ke khaate mein 120 jodo — nahi, 150', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  eq(t.app.getDraft().amountPaise, 15000, 'draft is 150, not 120');
  const a = t.app.getAudit();
  ok(a && a.from === 120 && a.to === 150, 'audit {120 -> 150}');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-104'), 150, 'Meena 150');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* D-A3: bare Nahi creates no receipt/event (Meena flow). */
test('D-A3 bare Nahi after Meena draft: nothing saved', function () {
  const t = makeApp();
  t.app.handleTranscript('Meena ke khaate mein 150 jodo', 0.9);
  t.app.handleTranscript('nahi', 0.9);
  eq(evCount(t.app), 0, 'no event');
  eq(bal(t.app, 'C-104'), 0, 'Meena still 0');
  eq(t.app.getLedger().nextReceiptNum, 1042, 'next receipt still 1042');
});
/* D-A4: fresh confirmation commits ₹150 (R-1042) — re-issue after the Nahi. */
test('D-A4 re-issue after Nahi commits 150, R-1042', function () {
  const t = makeApp();
  t.app.handleTranscript('Meena ke khaate mein 150 jodo', 0.9);
  t.app.handleTranscript('nahi', 0.9);
  t.app.handleTranscript('Meena ke khaate mein 150 jodo', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-104'), 150, 'Meena 150');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* D-A5: two Rameshes trigger disambiguation to Sharma. */
test('D-A5 two Rameshes -> disambiguation -> Sharma', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ne 500 purane udhaar ke diye', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'clarifying which Ramesh');
  t.app.handleTranscript('Sharma', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback after Sharma');
  eq(t.app.getDraft().customerId, 'C-101', 'draft is Sharma');
  eq(t.app.getDraft().action, 'RECORD_REPAYMENT', 'repayment, not credit');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 700, 'Sharma 700 after repayment');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042 (first event from Reset)');
});
/* D-A6: SALE 12 x 220 = 2640 correct. */
test('D-A6 SALE 12 x 220 = 2640', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ne 12 packet diye, 220 per packet', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'readback state');
  eq(t.app.getDraft().action, 'SALE', 'sale action');
  eq(t.app.getDraft().amountPaise, 264000, 'sale amount 2640');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 3840, 'Sharma 1200 + 2640 = 3840');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
});
/* D-A7: repayment + sale net +2140, receipts R-1043/R-1044, balances 700/3340. */
test('D-A7 Beat 2 full: repay 500 + sale 2640, net +2140', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ne 500 purane udhaar ke diye, aur 12 packet diye, 220 per packet', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'clarifying which Ramesh');
  t.app.handleTranscript('Sharma', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'repayment readback');
  eq(t.app.getDraft().action, 'RECORD_REPAYMENT', 'op1 is repayment');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 700, '700 after repayment');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042 (first event from Reset)');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'sale readback presented');
  eq(t.app.getDraft().action, 'SALE', 'op2 is sale');
  eq(t.app.getDraft().amountPaise, 264000, 'sale 2640');
  eq(t.app.getDraft().balanceAfter, 334000, 'sale balance 3340');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 3340, '3340 after sale');
  eq(lastReceipt(t.app), 'R-1043', 'R-1043');
  eq(bal(t.app, 'C-101') - 1200, 2140, 'net +2140');
});
/* D-A8: both beats end-to-end by voice only, no manual data intervention. */
test('D-A8 Beat 1 + Beat 2 end-to-end by voice only', function () {
  const t = makeApp();
  // Beat 1: draft 150 -> nahi -> NOTHING saved -> re-issue + confirm.
  t.app.handleTranscript('Meena ke khaate mein 120 jodo — nahi, 150', 0.9);
  t.app.handleTranscript('nahi', 0.9);
  eq(evCount(t.app), 0, 'nothing saved after nahi');
  t.app.handleTranscript('Meena ke khaate mein 150 jodo', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-104'), 150, 'Meena 150');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
  // Beat 2.
  t.app.handleTranscript('Ramesh ne 500 purane udhaar ke diye, aur 12 packet diye, 220 per packet', 0.9);
  t.app.handleTranscript('Sharma', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 700, '700 after repayment');
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 3340, '3340 after sale');
  eq(lastReceipt(t.app), 'R-1044', 'R-1044');
  eq(evCount(t.app), 3, 'three events total');
});

/* ================= Manual check (1): two-tab single-writer lock ================= */
test('M-01 two tabs: exactly one writer, other read-only', function () {
  const bus = makeBus();
  const a = makeApp({ channelFactory: bus.factory });
  const b = makeApp({ channelFactory: bus.factory });
  // Advance the manual clocks past the 300ms lock-query.
  a.clock.advance(1000);
  b.clock.advance(1000);
  const roCount = (a.app.isReadOnly() ? 1 : 0) + (b.app.isReadOnly() ? 1 : 0);
  eq(roCount, 1, 'exactly one tab read-only');
  const writer = a.app.isReadOnly() ? b : a;
  const reader = a.app.isReadOnly() ? a : b;
  writer.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  eq(writer.app.getState(), 'AWAIT_CONFIRMATION', 'writer can draft');
  reader.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  ok(reader.app.getState() !== 'AWAIT_CONFIRMATION', 'reader cannot draft');
});

/* ================= Fix-verification checks (REVIEW1 + REVIEW2) ================= */
/* F-01 (R2-M1, action path): amount present but action unknown -> the
 * amount must survive the clarification and reach the draft, never NaN. */
test('F-01 clarification on action keeps the spoken amount', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks the action');
  t.app.selectClarification('ADD_CREDIT');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'draft after action pick');
  eq(t.app.getDraft().amountPaise, 50000, 'amount 500, not NaN');
  ok(t.app.getDraft().readbackText.indexOf('NaN') === -1, 'no NaN in readback');
});
/* F-02 (R2-M1, customer path, no amount): the app must ask for the amount
 * after the customer is resolved, never propose a NaN draft. */
test('F-02 clarification on customer without amount asks for the amount', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ko udhaar likh do', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks the customer');
  t.app.handleTranscript('Sharma', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks the amount next');
  eq(t.app.getClarify().field, 'amount', 'amount field');
  ok(!t.app.getDraft() || t.app.getDraft().amountPaise == null || isFinite(t.app.getDraft().amountPaise), 'no NaN draft');
  t.app.handleTyped({ amount: '500' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'draft after typed amount');
  eq(t.app.getDraft().amountPaise, 50000, 'amount 500');
});
/* F-03 (R2-M1, direction path): amount survives a direction clarification. */
test('F-03 clarification on direction keeps the spoken amount', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 jama karna hai ya udhaar jodna hai', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks the direction');
  t.app.selectClarification('ADD_CREDIT');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'draft after direction pick');
  eq(t.app.getDraft().amountPaise, 50000, 'amount 500, not NaN');
});
/* F-04 (R1-M1 / R2-M2): the V18 <0.7 confidence gate. Missing = 0. */
test('F-04 confidence below 0.7 goes to typed input, 0.7 proceeds', function () {
  let t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.0);
  eq(t.app.getState(), 'CLARIFYING', '0.0 -> clarifying');
  eq(t.app.getClarify().field, 'lowconf', 'lowconf field');
  t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.5);
  eq(t.app.getClarify().field, 'lowconf', '0.5 -> lowconf');
  t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', null);
  eq(t.app.getClarify().field, 'lowconf', 'missing confidence -> lowconf');
  t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.7);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', '0.7 proceeds to draft');
  // Low-confidence op completes through the typed form at confidence 1.0.
  t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.2);
  t.app.handleTyped({ customerId: 'C-101', action: 'ADD_CREDIT', amount: '500' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'typed completion drafts');
  eq(t.app.getDraft().amountPaise, 50000, 'typed amount 500');
});
/* F-05 (R2-M3 / R1-M6): the timer pauses while LISTENING and resumes after. */
test('F-05 timer pauses across LISTENING and resumes on return', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'draft open');
  const prior = t.app.enterListening();
  eq(prior, 'AWAIT_CONFIRMATION', 'prior state recorded');
  eq(t.app.getState(), 'LISTENING', 'in LISTENING');
  t.clock.advance(30000);
  eq(t.app.getState(), 'LISTENING', 'draft alive after 30s listening');
  ok(t.app.getDraft(), 'draft still open');
  t.app.exitListening();
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'back to the draft');
  t.clock.advance(10000);
  ok(t.spoken.indexOf('Save karoon ya nahi?') !== -1, 'reminder after the remaining 10s');
  t.clock.advance(10000);
  eq(t.app.getState(), 'IDLE', 'cancelled after the second window');
  eq(evCount(t.app), 0, 'nothing saved');
  // LISTENING from IDLE returns to IDLE.
  const t2 = makeApp();
  t2.app.enterListening();
  t2.app.exitListening();
  eq(t2.app.getState(), 'IDLE', 'IDLE round trip');
});
/* F-06 (R2-M4): first claim wins — a later tab can never demote the writer. */
test('F-06 first tab keeps writership when a second tab opens', function () {
  const bus = makeBus();
  const a = makeApp({ channelFactory: bus.factory, startMs: 1700000000000 });
  const b = makeApp({ channelFactory: bus.factory, startMs: 1700000001000 });
  a.clock.advance(1000);
  b.clock.advance(1000);
  ok(!a.app.isReadOnly(), 'first tab is the writer');
  ok(b.app.isReadOnly(), 'second tab is read-only');
  // Heartbeats from the second tab must not flip the first.
  a.clock.advance(12000);
  b.clock.advance(12000);
  ok(!a.app.isReadOnly(), 'first tab still the writer after heartbeats');
  ok(b.app.isReadOnly(), 'second tab still read-only');
});
/* F-07 (R1-M2): a read-only tab cannot mutate the ledger through the API. */
test('F-07 read-only tab cannot confirm, undo, reset or clarify', function () {
  const t = makeApp();
  // Save one event first, so a read-only reset would be visible.
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 1, 'one event saved');
  eq(bal(t.app, 'C-101'), 1350, 'balance 1350');
  t.app.handleTranscript('Ramesh Sharma ko 100 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'second draft open');
  t.app.setReadOnly(true);
  const c = t.app.confirm();
  eq(c.ok, false, 'confirm refused');
  eq(c.reason, 'read-only', 'read-only reason');
  eq(evCount(t.app), 1, 'nothing saved by the read-only tab');
  const r = t.app.reset();
  eq(evCount(t.app), 1, 'ledger not wiped by read-only reset');
  eq(bal(t.app, 'C-101'), 1350, 'balance untouched by read-only reset');
  const u = t.app.requestUndo('R-1042');
  eq(u.ok, false, 'requestUndo refused');
  t.app.cancelDraft();
  ok(t.app.getDraft(), 'cancel refused on a read-only tab');
  t.app.setReadOnly(false);
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 2, 'writer can still confirm after the guard');
});
/* F-08 (R1-M3): subject carry-over lives inside one bundle only. */
test('F-08 standalone sale after a confirmed credit asks the customer', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  eq(bal(t.app, 'C-101'), 1350, 'credit saved');
  t.app.handleTranscript('12 packet diye, 220 per packet', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks the customer');
  eq(t.app.getClarify().field, 'customer', 'customer field, not inherited');
});
/* F-09 (R1-M4): answering the disambiguation with the tied name re-asks. */
test('F-09 tied-name answer repeats the disambiguation', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ka balance kitna hai?', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks which Ramesh');
  t.app.handleTranscript('Ramesh', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'still clarifying after the tied name');
  t.app.handleTranscript('Sharma', 0.9);
  eq(t.app.getState(), 'IDLE', 'answered after the unique last name');
  eq(evCount(t.app), 0, 'no event for a balance query');
});
/* F-10 (R1-M5): a stale confirm timer must not cancel an in-progress correction. */
test('F-10 overpayment correction survives 20s of silence', function () {
  const t2 = makeApp();
  t2.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  eq(t2.app.getState(), 'AWAIT_CONFIRMATION', 'repayment readback');
  t2.app.handleTranscript('Nahi, 1500', 0.9);
  eq(t2.app.getState(), 'CLARIFYING', 'overpaying correction clarifies');
  t2.clock.advance(20000);
  eq(t2.app.getState(), 'CLARIFYING', 'clarification still open after 20s');
  ok(t2.app.getClarify(), 'clarify object intact');
  t2.app.handleTyped({ amount: '1000' });
  eq(t2.app.getState(), 'AWAIT_CONFIRMATION', 'new amount drafts');
  eq(t2.app.getDraft().amountPaise, 100000, 'amount 1000');
});
/* F-11 (R1-m1): V18 verbatim readback wording. */
test('F-11 readback wording matches V18 verbatim', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.9);
  eq(t.app.getDraft().readbackText,
    'Ramesh Sharma, beta Mohan: 500 rupay udhaar jodna hai. Balance 1,700 rupay hoga.',
    'first credit readback has no Save karoon?');
  t.app.handleTranscript('Nahi, 150', 0.9);
  ok(t.app.getDraft().readbackText.endsWith('Save karoon?'), 'correction readback ends Save karoon?');
  const t2 = makeApp();
  t2.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  eq(t2.app.getDraft().readbackText,
    'Ramesh Sharma, beta Mohan: 500 rupay jama; balance 700 rupay. Save karoon?',
    'repayment template verbatim');
  const t3 = makeApp();
  // V18 chain: credit 500 -> correct 150 -> confirm (1,350), repay 500
  // -> confirm (850), then the balance query answers "850 rupay".
  t3.app.handleTranscript('Ramesh Sharma ko 500 udhaar likh do', 0.9);
  t3.app.handleTranscript('Nahi, 150', 0.9);
  t3.app.handleTranscript('Haan', 0.9);
  t3.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  t3.app.handleTranscript('Haan', 0.9);
  t3.app.handleTranscript('Ramesh Sharma ka balance kitna hai?', 0.9);
  eq(t3.app.getStatus().text, '850 rupay', 'balance answer is just the amount');
});
/* F-12 (R1-m4): "hazaar rupay" must not confirm a draft. */
test('F-12 hazaar does not confirm a draft', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.app.handleTranscript('hazaar rupay', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'still awaiting confirmation');
  eq(evCount(t.app), 0, 'nothing saved by hazaar');
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 1, 'Haan still confirms');
});
/* F-13 (R2-m5): SALE accepts Hindi word-number quantities and prices. */
test('F-13 sale parses word-number qty and unit price', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ne barah packet diye, do sau bees per packet', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'sale drafts');
  eq(t.app.getDraft().action, 'SALE', 'sale action');
  eq(t.app.getDraft().qty, 12, 'qty 12 from barah');
  eq(t.app.getDraft().unitPaise, 22000, 'unit 220 from do sau bees');
  eq(t.app.getDraft().amountPaise, 264000, 'total 2640');
});
/* F-14 (R1-m12): SALE events persist qty and unit price. */
test('F-14 sale event stores qty and unit price', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ne 12 packet diye, 220 per packet', 0.9);
  t.app.handleTranscript('Haan', 0.9);
  const ev = t.app.getEvents()[0];
  eq(ev.qty, 12, 'event qty 12');
  eq(ev.unit_paise, 22000, 'event unit 22000 paise');
});
/* F-15 (R2-m9): typed amount edits are blocked for SALE and undo drafts. */
test('F-15 typed amount edit refused for sale and undo drafts', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ne 12 packet diye, 220 per packet', 0.9);
  t.app.editDraftAmount('100');
  eq(t.app.getDraft().amountPaise, 264000, 'sale amount unchanged');
  const t2 = makeApp();
  t2.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t2.app.handleTranscript('Haan', 0.9);
  t2.app.requestUndo('R-1042');
  eq(t2.app.getState(), 'AWAIT_CONFIRMATION', 'undo preview open');
  t2.app.editDraftAmount('100');
  eq(t2.app.getDraft().amountPaise, -15000, 'undo amount unchanged');
});
/* F-16 (R1-m10): typed submit with no amount while a draft is open is refused. */
test('F-16 typed submit without amount does not replace an open draft', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.app.handleTyped({ customerId: 'C-101', action: 'ADD_CREDIT', amount: '' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'draft still open');
  eq(t.app.getDraft().amountPaise, 15000, 'original amount kept');
});
/* F-17 (R1-m11): a typed overpayment edit voids the readback and asks again. */
test('F-17 typed overpayment edit routes to amount clarification', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 jama karo', 0.9);
  t.app.editDraftAmount('1500');
  eq(t.app.getState(), 'CLARIFYING', 'overpaying edit clarifies');
  eq(t.app.getClarify().field, 'amount', 'amount field');
  eq(t.app.getDraft().amountPaise, 50000, 'rejected amount not left on the draft');
  eq(t.app.getDraft().readbackValid, false, 'readback voided');
  t.app.handleTyped({ amount: '1000' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'new amount drafts');
  eq(t.app.getDraft().amountPaise, 100000, 'amount 1000');
});
/* F-18 (R1-m13): a corrupt stored ledger falls back to seeds. */
test('F-18 corrupt stored ledger falls back to seeds', function () {
  const storage = makeStorage();
  storage.setItem(B.LEDGER_KEY, JSON.stringify({
    version: 1, nextReceiptNum: 1042,
    customers: B.SEEDS.map(function (s) { return { id: s.id, name: s.name, father: s.father, openingPaise: s.openingPaise }; }),
    events: [{ type: 'TRANSACTION', customer_id: 'C-101', signed_delta_paise: 15000,
               balance_before: 120000, balance_after: null, receipt_id: 'R-1042', timestamp_ms: 1 }]
  }));
  const t = makeApp({ storage: storage });
  eq(t.app.getBalance('C-101'), 120000, 'seed balance after corrupt load (paise)');
  eq(t.app.getEvents().length, 0, 'corrupt events dropped');
});
/* F-19 (R2-m8): one reminder per draft, even across a storage-failure retry. */
test('F-19 storage-failure retry does not buy a second reminder', function () {
  const storage = makeStorage();
  let failSet = false;
  const failing = {
    getItem: storage.getItem,
    setItem: function (k, v) { if (failSet) throw new Error('quota'); storage.setItem(k, v); },
    removeItem: storage.removeItem
  };
  const t = makeApp({ storage: failing });
  t.app.handleTranscript('Ramesh Sharma ko 150 udhaar likh do', 0.9);
  t.clock.advance(10000);
  eq(t.spoken.filter(function (s) { return s === 'Save karoon ya nahi?'; }).length, 1, 'one reminder spoken');
  failSet = true;
  const r = t.app.confirm();
  eq(r.ok, false, 'save fails');
  eq(r.reason, 'storage failed', 'storage-failed reason');
  t.clock.advance(10000);
  eq(t.app.getState(), 'IDLE', 'draft cancelled after the retry window');
  eq(t.spoken.filter(function (s) { return s === 'Save karoon ya nahi?'; }).length, 1, 'still exactly one reminder');
});
/* F-20 (B1): UI smoke check — every id the UI layer looks up exists in
 * the markup, every interactive markup id is referenced by the UI layer,
 * and the draft buttons are created by the UI code. */
test('F-20 UI layer ids match the markup ids', function () {
  const markupIds = [];
  const idRe = / id="([^"]+)"/g;
  let mm;
  while ((mm = idRe.exec(html)) !== null) markupIds.push(mm[1]);
  const uiMatch = html.match(/\/\* ================= UI layer[\s\S]*?<\/script>/);
  ok(uiMatch, 'UI layer block found');
  const ui = uiMatch[0];
  const elsBlock = ui.match(/\[\s*'[^']+'[\s\S]*?\]\.forEach/);
  ok(elsBlock, 'els id list found in the UI layer');
  const elsIds = [];
  const qRe = /'([^']+)'/g;
  let qm;
  while ((qm = qRe.exec(elsBlock[0])) !== null) elsIds.push(qm[1]);
  ok(elsIds.length > 20, 'els list has ' + elsIds.length + ' ids');
  elsIds.forEach(function (id) {
    ok(markupIds.indexOf(id) !== -1, 'UI id exists in markup: ' + id);
  });
  // Every interactive markup id must be referenced by the UI code.
  ['mic-btn', 'mic-state', 'status', 'heard', 'audit', 'draft-card', 'draft-title',
   'draft-body', 'draft-actions', 'clarify-card', 'clarify-body', 'clarify-actions',
   'ledger-table', 'events-list', 'events-empty', 'typed-form', 'typed-customer',
   'typed-action', 'typed-amount', 'typed-cancel', 'reset-btn', 'reset-confirm',
   'reset-yes', 'reset-no', 'readonly-banner', 'storage-note'
  ].forEach(function (id) {
    ok(ui.indexOf("'" + id + "'") !== -1 || ui.indexOf('"' + id + '"') !== -1,
      'UI layer references markup id: ' + id);
  });
  ok(ui.indexOf("makeButton('Confirm'") !== -1, 'Confirm button created by UI code');
  ok(ui.indexOf("makeButton('Cancel'") !== -1, 'Cancel button created by UI code');
  ok(ui.indexOf("makeButton('Confirm Undo'") !== -1, 'Confirm Undo button created by UI code');
  ok(ui.indexOf('micBtn') === -1, 'no stale camelCase micBtn id');
  ok(ui.indexOf('draftCard') === -1, 'no stale camelCase draftCard id');
});
/* F-21 (R1-m15): a SALE with an ambiguous customer asks who first, then price. */
test('F-21 sale with ambiguous customer asks customer before price', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ne 12 packet diye', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'clarifying');
  eq(t.app.getClarify().field, 'customer', 'customer first');
  t.app.handleTranscript('Sharma', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'still clarifying');
  eq(t.app.getClarify().field, 'unitprice', 'unit price next');
  t.app.handleTyped({ amount: '220' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'sale drafts');
  eq(t.app.getDraft().amountPaise, 264000, 'sale 2640');
});
/* F-22 (R1-m2): the direction question carries the amount. */
test('F-22 direction question includes the amount', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 500 jama karna hai ya udhaar jodna hai', 0.9);
  ok(t.app.getClarify().question.indexOf('500 rupay') !== -1, 'question carries 500 rupay: ' + t.app.getClarify().question);
});

/* ================= Fix-verification checks, round 2 (REVIEW3) ================= */
/* G-01 (R3-M1, P3): a typed balance answer during a clarification leaves
 * no stale clarification card behind. */
test('G-01 typed balance answer during clarification clears the clarify', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ka balance kitna hai?', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks which Ramesh');
  t.app.handleTyped({ customerId: 'C-101', action: 'GET_BALANCE' });
  eq(t.app.getState(), 'IDLE', 'balance answered, back to IDLE');
  eq(t.app.getStatus().text, '1,200 rupay', 'balance answered');
  eq(t.app.getClarify(), null, 'no stale clarification');
});
/* G-02 (R3-M1, P4): a typed submit during a clarification preserves the
 * rest of the spoken bundle — both ops save, in order. */
test('G-02 typed submit during clarification preserves the bundle', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh ko 150 udhaar likh do aur Ramesh Verma ko 100 udhaar likh do', 0.9);
  eq(t.app.getState(), 'CLARIFYING', 'asks which Ramesh for op1');
  t.app.handleTyped({ customerId: 'C-101', action: 'ADD_CREDIT', amount: '150' });
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'typed op1 drafts');
  eq(t.app.getClarify(), null, 'clarify cleared by the typed submit');
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 1, 'op1 saved');
  eq(lastReceipt(t.app), 'R-1042', 'R-1042');
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'op2 presented next');
  eq(t.app.getDraft().customerId, 'C-102', 'op2 is Ramesh Verma');
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 2, 'op2 saved too');
  eq(lastReceipt(t.app), 'R-1043', 'R-1043');
  eq(bal(t.app, 'C-102'), 500, 'C-102 500 after the preserved op2');
});
/* G-03 (R3-m1): a bare pivot in a fresh utterance drafts nothing. */
test('G-03 bare pivot fresh utterance drafts nothing', function () {
  const t = makeApp();
  t.app.handleTranscript('Meena ke khaate mein 120 jodo — nahi', 0.9);
  eq(t.app.getState(), 'IDLE', 'no draft from a bare pivot');
  eq(t.app.getDraft(), null, 'no draft object');
  eq(evCount(t.app), 0, 'no event');
  ok(t.app.getStatus().text.indexOf('Kya karna hai') !== -1, 'asks what to do');
});
/* G-04 (R3-m2): an undo request with a change draft open is refused. */
test('G-04 undo request with a change draft open is refused', function () {
  const t = makeApp();
  t.app.handleTranscript('Ramesh Sharma ko 200 udhaar likh do', 0.9);
  eq(t.app.getState(), 'AWAIT_CONFIRMATION', 'change draft open');
  t.app.handleTranscript('Haan', 0.9);
  eq(evCount(t.app), 1, 'credit saved for the undo target');
  t.app.handleTranscript('Ramesh Sharma ko 100 udhaar likh do', 0.9);
  eq(t.app.getDraft().amountPaise, 10000, 'second draft open');
  const r = t.app.requestUndo('R-1042');
  eq(r.ok, false, 'undo refused');
  eq(r.reason, 'draft open', 'draft-open reason');
  eq(t.app.getDraft().kind, 'change', 'change draft intact');
  eq(t.app.getDraft().amountPaise, 10000, 'draft amount intact');
});
/* G-05 (R3-m3): corrupt customers / fractional receipt counter fall back to seeds. */
test('G-05 corrupt customers and fractional counter fall back to seeds', function () {
  const s1 = makeStorage();
  s1.setItem(B.LEDGER_KEY, JSON.stringify({
    version: 1, nextReceiptNum: 1042,
    customers: [{ id: 'C-101', name: 'Ramesh Sharma', father: 'Mohan' },
                { id: 'C-102', name: 'Ramesh Verma', father: 'Suresh', openingPaise: 40000 },
                { id: 'C-103', name: 'Sita Devi', openingPaise: 0 },
                { id: 'C-104', name: 'Meena Devi', openingPaise: 0 }],
    events: []
  }));
  const t1 = makeApp({ storage: s1 });
  eq(t1.app.getBalance('C-101'), 120000, 'seed balance after corrupt customers (paise)');
  const s2 = makeStorage();
  s2.setItem(B.LEDGER_KEY, JSON.stringify({
    version: 1, nextReceiptNum: 1042.5,
    customers: B.SEEDS.map(function (s) { return { id: s.id, name: s.name, father: s.father, openingPaise: s.openingPaise }; }),
    events: []
  }));
  const t2 = makeApp({ storage: s2 });
  eq(t2.app.getBalance('C-101'), 120000, 'seed balance after fractional counter (paise)');
  eq(t2.app.getEvents().length, 0, 'no events from the corrupt load');
});

/* ---------- report ---------- */
console.log('\n' + pass + ' passed, ' + fail + ' failed, ' + (pass + fail) + ' total');
if (failures.length) { console.log('Failures:'); failures.forEach(function (f) { console.log('  - ' + f); }); }
process.exit(fail ? 1 : 0);
