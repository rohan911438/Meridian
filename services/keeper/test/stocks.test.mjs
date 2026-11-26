import { test } from "node:test";
import assert from "node:assert/strict";

import { decideStock, MAX_SOURCE_AGE_S } from "../stocks.mjs";

const now = 1_800_000_000;
const base = { onchainPrice: 100, onchainAge: 60, frozen: false, session: 2, now, heartbeatS: 480, deviationBps: 10 };
const ref = (o = {}) => ({ price: 100, updatedAt: now - 60, source: "chainlink", paused: false, ...o });

test("regular session: no push when fresh and unchanged", () => {
  const d = decideStock({ ...base, ref: ref() });
  assert.equal(d.push, false);
  assert.deepEqual(d.actions, ["none"]);
});

test("regular session: pushes on deviation", () => {
  const d = decideStock({ ...base, ref: ref({ price: 100.2 }) });
  assert.equal(d.push, true);
  assert.deepEqual(d.actions, ["deviation"]);
});

test("regular session: pushes on heartbeat", () => {
  const d = decideStock({ ...base, onchainAge: 500, ref: ref() });
  assert.deepEqual(d.actions, ["heartbeat"]);
});

test("closed session: 6h heartbeat instead of 8 min", () => {
  assert.equal(decideStock({ ...base, session: 0, onchainAge: 3600, ref: ref() }).push, false);
  assert.equal(decideStock({ ...base, session: 0, onchainAge: 6 * 3600, ref: ref() }).push, true);
});

test("stale source is never pushed, so the pool's own staleness limit protects LPs", () => {
  const d = decideStock({ ...base, onchainAge: 9999, ref: ref({ updatedAt: now - MAX_SOURCE_AGE_S - 1 }) });
  assert.equal(d.push, false);
  assert.ok(d.actions.includes("source_stale"));
});

test("paused features freeze the stock; resuming unfreezes", () => {
  assert.ok(decideStock({ ...base, ref: ref({ paused: true }) }).actions.includes("freeze"));
  assert.ok(decideStock({ ...base, frozen: true, ref: ref() }).actions.includes("unfreeze"));
});

test("missing source does nothing", () => {
  assert.deepEqual(decideStock({ ...base, ref: undefined }).actions, ["no_source"]);
});
