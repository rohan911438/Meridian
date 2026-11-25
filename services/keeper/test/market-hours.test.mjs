import { test } from "node:test";
import assert from "node:assert/strict";

import { fxMarketOpen } from "../market-hours.mjs";

const at = (iso) => fxMarketOpen(new Date(iso));

test("open on a Wednesday", () => assert.equal(at("2026-11-25T12:00:00Z"), true));
test("open Friday 21:59 UTC", () => assert.equal(at("2026-11-27T21:59:00Z"), true));
test("closed Friday 22:00 UTC", () => assert.equal(at("2026-11-27T22:00:00Z"), false));
test("closed all Saturday", () => assert.equal(at("2026-11-28T12:00:00Z"), false));
test("closed Sunday 21:59 UTC", () => assert.equal(at("2026-11-29T21:59:00Z"), false));
test("open Sunday 22:00 UTC", () => assert.equal(at("2026-11-29T22:00:00Z"), true));
