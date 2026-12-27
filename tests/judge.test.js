// node --test tests/
const { test } = require("node:test");
const assert = require("node:assert");
const { judge, steady, width } = require("../webui/judge.js");
const base = { down: 900, up: 900, ping: 1, shake: .03, read: 220, write: 200, port: 1000, core: .3, bad: 0, half: false };
const say = (x) => { const j = judge({ ...base, ...x }); return j.spot + " " + j.why + (j.step ? " " + j.step : "") + (j.notes.length ? " + " + j.notes : ""); };

test("the slowest link", () => {
  assert.equal(say({}), "port portFull 1000");
  assert.equal(say({ down: 94, up: 93 }), "way wayStep 100");
  assert.equal(say({ down: 93, up: 92, port: 100 }), "port port100 100");
  assert.equal(say({ down: 320, up: 210, shake: .3 }), "way wayShaky");
  assert.equal(say({ down: 94, up: 90, shake: .3 }), "way wayShaky");
  assert.equal(say({ down: 2300, up: 2200, port: 2500, read: 180 }), "disk disk");
  assert.equal(say({ down: 2300, up: 2200, port: 2500, read: 450, write: 400 }), "port portFast 2500");
  assert.equal(say({ down: 936, up: 930, port: 10000, read: 900, write: 800 }), "way wayStep 1000");
  assert.equal(say({ down: 600, up: 580, core: .99 }), "core core");
  assert.equal(say({ down: 40, up: 12, ping: 38 }), "way wayFar");
  assert.equal(say({ down: 500, up: 480 }), "way wayPlain");
  assert.equal(say({ down: 2350, up: 2300, port: 10000, read: 900, write: 800 }), "way wayStep 2500");
  assert.equal(say({ down: 4261, up: 1670, port: 10000, read: 4000, write: 3000, core: .9 }), "none fast");
  assert.equal(say({ down: 6000, up: 5000, port: 10000, read: 0, write: 0 }), "none fast");
});

test("notes", () => {
  assert.equal(say({ down: 900, up: 60 }), "port portFull 1000 + slowUp");
  assert.equal(say({ down: 94, up: 93, bad: 12 }), "way wayStep 100 + bad");
  assert.equal(say({ half: true, down: 40, up: 35 }), "way wayPlain + half");
  assert.equal(say({ write: 60 }), "port portFull 1000 + slowWrite");
});

test("speed without the start", () => {
  const marks = [];
  let sum = 0;
  for (let t = 0; t <= 6000; t += 50) { sum += t < 1000 ? 100_000 : 6_250_000; marks.push([t, sum]); }
  const s = steady(marks);
  assert.ok(Math.abs(s.mbit - 1000) < 5, String(s.mbit));
  assert.ok(s.shake < .02);
  const wild = marks.map(([t], i) => [t, i * 1e6 + (i % 10 < 5 ? 0 : (i % 10) * 4e5)]);
  assert.ok(steady(wild).shake > .2);
});

test("pipes", () => { assert.ok(width(94) < width(940) && width(10) === 5 && width(10000) === 40 && width(1e6) === 40); });
