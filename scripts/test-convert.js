#!/usr/bin/env node
// Tests for assets/js/convert.js (VT+ patch -> VT series settings).
// Usage: node scripts/test-convert.js

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const VTConvert = require("../assets/js/convert.js");

// A VT+ patch as the site sees it: every value is a string, as in the CSV.
function patch(overrides) {
  const base = {
    "Amp style": 6, "Red-Green": 2, Gain: 50, Volume: 60, Treble: 40, Middle: 55,
    Bass: 45, Master: 70, Effect1: 1, Edit1: 0, Effect2: 1, Edit2: 0, Edit3: 0,
    PowerLevel: 50, AmpPower: 40, Tap: 10, Edit2Hold: 1, TapOnOff: 0,
  };
  const merged = Object.assign(base, overrides);
  return Object.fromEntries(Object.entries(merged).map(([k, v]) => [k, String(v)]));
}

const tests = [];
function test(name, fn) {
  tests.push([name, fn]);
}

test("a patch without settings converts to null", () => {
  assert.equal(VTConvert.convert({ Name: "x", "Amp style": null }), null);
});

test("AC30 Top Boost (green) is an exact match on bank B", () => {
  const r = VTConvert.convert(patch({ "Amp style": 6, "Red-Green": 2 }));
  assert.equal(r.amp.name, "AC30TB");
  assert.equal(r.amp.bank, "B");
  assert.equal(r.amp.pos, 5);
  assert.equal(r.amp.quality, "exact");
  assert.equal(r.quality, "exact");
});

test("LED value 1 is the red (CST) bank and 3 the orange (SPL) bank", () => {
  // VOX AC30, red = Brian May model; orange = hand-wired AC30.
  assert.equal(VTConvert.convert(patch({ "Amp style": 6, "Red-Green": 1 })).amp.name, "AC30BM");
  assert.equal(VTConvert.convert(patch({ "Amp style": 6, "Red-Green": 3 })).amp.name, "AC30HH");
});

test("US Metal red (the 5150-style amp) maps to US '90S", () => {
  const r = VTConvert.convert(patch({ "Amp style": 10, "Red-Green": 1 }));
  assert.equal(r.amp.name, "US '90S");
  assert.equal(r.amp.bank, "A");
  assert.equal(r.amp.pos, 9);
});

test("a model with no twin is marked rough and says what the original was", () => {
  const r = VTConvert.convert(patch({ "Amp style": 1, "Red-Green": 3 }));
  assert.equal(r.amp.quality, "rough");
  assert.equal(r.quality, "rough");
  assert.match(r.notes[0].text, /closest/i);
});

test("every VT+ model maps to a real VT model", () => {
  for (let pos = 1; pos <= 11; pos++) {
    for (const led of [1, 2, 3]) {
      const r = VTConvert.convert(patch({ "Amp style": pos, "Red-Green": led }));
      assert.ok(r.amp.pos >= 1 && r.amp.pos <= 11, `pos for ${pos}/${led}`);
      assert.equal(VTConvert.VT_AMPS[r.amp.bank][r.amp.pos - 1], r.amp.name);
    }
  }
});

test("every VT amp model has a factory song", () => {
  for (const bank of ["A", "B"]) {
    assert.equal(VTConvert.VT_SONGS[bank].length, VTConvert.VT_AMPS[bank].length);
  }
});

test("tone knobs carry straight over", () => {
  const r = VTConvert.convert(patch({}));
  assert.deepEqual(
    [r.knobs.gain, r.knobs.volume, r.knobs.treble, r.knobs.middle, r.knobs.bass, r.knobs.master],
    [50, 60, 40, 55, 45, 70]
  );
});

test("no effects: bypass is on", () => {
  const r = VTConvert.convert(patch({}));
  assert.equal(r.fx.bypass, true);
  assert.equal(r.fx.name, null);
});

test("delay carries over with its level on EDIT 1", () => {
  const r = VTConvert.convert(patch({ Effect2: 10, Edit2: 34 }));
  assert.equal(r.fx.name, "DELAY");
  assert.equal(r.fx.pos, 1);
  assert.equal(r.fx.bypass, false);
  assert.equal(r.fx.edit1.value, 34);
  assert.equal(r.quality, "exact");
});

test("tape echo and chorus+delay keep their own positions", () => {
  assert.equal(VTConvert.convert(patch({ Effect2: 9, Edit2: 20 })).fx.pos, 2);
  assert.equal(VTConvert.convert(patch({ Effect2: 11, Edit2: 20 })).fx.pos, 3);
});

test("a mod effect turned fully down counts as off", () => {
  const r = VTConvert.convert(patch({ Effect2: 10, Edit2: 0 }));
  assert.equal(r.fx.bypass, true);
});

test("compressor alone uses COMP+CHORUS with the chorus turned off", () => {
  const r = VTConvert.convert(patch({ Effect1: 1, Edit1: 40 }));
  assert.equal(r.fx.name, "COMP+CHORUS");
  assert.equal(r.fx.edit1.value, 40);
  assert.equal(r.fx.edit3.value, 0);
  assert.equal(r.quality, "exact");
});

test("compressor with chorus uses COMP+CHORUS with both on", () => {
  const r = VTConvert.convert(patch({ Effect1: 1, Edit1: 40, Effect2: 1, Edit2: 65 }));
  assert.equal(r.fx.name, "COMP+CHORUS");
  assert.equal(r.fx.edit1.value, 40);
  assert.equal(r.fx.edit3.value, 65);
});

test("compressor with delay keeps the delay and drops the compressor", () => {
  const r = VTConvert.convert(patch({ Effect1: 1, Edit1: 40, Effect2: 10, Edit2: 30 }));
  assert.equal(r.fx.name, "DELAY");
  assert.equal(r.quality, "close");
  assert.ok(r.notes.some((n) => /compressor/i.test(n.text)));
});

test("a drive pedal has no equivalent: gain is raised and the patch is marked down", () => {
  const r = VTConvert.convert(patch({ Effect1: 10, Edit1: 70, Gain: 50 }));
  assert.ok(r.knobs.gain > 50 && r.knobs.gain <= 100);
  assert.equal(r.gainWas, 50);
  assert.equal(r.quality, "rough");
  assert.ok(r.notes.some((n) => /metal dist/i.test(n.text)));
});

test("a mild boost pedal only marks the patch as close", () => {
  const r = VTConvert.convert(patch({ Effect1: 7, Edit1: 50, Gain: 40 }));
  assert.equal(r.quality, "close");
  assert.ok(r.knobs.gain > 40);
});

test("a pedal turned fully down is ignored", () => {
  const r = VTConvert.convert(patch({ Effect1: 10, Edit1: 0, Gain: 50 }));
  assert.equal(r.knobs.gain, 50);
  assert.equal(r.gainWas, undefined);
  assert.equal(r.quality, "exact");
});

test("a pedal that would barely move the gain leaves the knob alone", () => {
  const r = VTConvert.convert(patch({ Effect1: 6, Edit1: 10, Gain: 42 }));
  assert.equal(r.knobs.gain, 42);
  assert.equal(r.gainWas, undefined);
  assert.equal(r.quality, "close");
});

test("raised gain never goes past the top of the knob", () => {
  const r = VTConvert.convert(patch({ Effect1: 11, Edit1: 100, Gain: 98 }));
  assert.ok(r.knobs.gain <= 100);
});

test("reverb: the VT+ knob is split in thirds (room, spring, hall)", () => {
  assert.equal(VTConvert.convert(patch({ Edit3: 0 })).knobs.reverb, 0);
  const spring = VTConvert.convert(patch({ Edit3: 50 }));
  assert.equal(spring.reverbType, "spring");
  assert.ok(spring.knobs.reverb > 40 && spring.knobs.reverb < 60);
  assert.equal(spring.quality, "exact");
  const room = VTConvert.convert(patch({ Edit3: 33 }));
  assert.equal(room.reverbType, "room");
  assert.equal(room.knobs.reverb, 100);
  assert.equal(room.quality, "close");
  const hall = VTConvert.convert(patch({ Edit3: 100 }));
  assert.equal(hall.reverbType, "hall");
  assert.equal(hall.knobs.reverb, 100);
});

test("filtron has no equivalent and turns the effects off", () => {
  const r = VTConvert.convert(patch({ Effect2: 8, Edit2: 50 }));
  assert.equal(r.fx.bypass, true);
  assert.equal(r.quality, "rough");
});

test("every patch in the CSV converts without errors", () => {
  // Minimal CSV reader: enough for quoted fields with commas, quotes and newlines.
  const text = fs.readFileSync(path.join(__dirname, "../_data/patches.csv"), "utf8");
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const headers = rows.shift();
  let converted = 0;
  for (const cells of rows) {
    const p = Object.fromEntries(headers.map((h, i) => [h, cells[i] === "" ? null : cells[i]]));
    const r = VTConvert.convert(p);
    if (r === null) continue;
    converted++;
    assert.ok(["exact", "close", "rough"].includes(r.quality), p.Name);
    for (const [knob, value] of Object.entries(r.knobs)) {
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 100, `${p.Name}: ${knob}=${value}`);
    }
    assert.ok(r.notes.length >= 1, p.Name);
  }
  assert.ok(converted > 200, `only ${converted} patches converted`);
});

let failed = 0;
for (const [name, fn] of tests) {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (error) {
    failed++;
    console.log(`FAIL ${name}\n     ${error.message}`);
  }
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
