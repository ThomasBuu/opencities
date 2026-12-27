import assert from "node:assert/strict";
import test from "node:test";
import { looksAfter, reasonFor, stopped } from "../scripts/auto-merge.mjs";

const file = (path, more) => ({ path, change: "ADDED", mode: "100644", text: "{}", ...more });
const good = { draft: false, conflicts: false, knownAuthor: true, labels: [], touched: undefined, checks: ["places", "tests", "build"].map((name) => ({ name, app: "github-actions", result: "SUCCESS" })), files: [file("places/pl/krakow/buildings/w1.json"), file("places/pl/krakow/SOURCES.md", { change: "MODIFIED", text: "Sources" })] };
const why = (more) => reasonFor({ ...good, ...more });

test("a small change to one place goes in by itself", () => assert.equal(why({}), null));
test("code, maps, facts, models and other places wait for a person", () => {
  for (const path of ["package.json", ".github/workflows/check.yml", "places/pl/krakow/scene.json", "places/pl/krakow/facts.json", "places/pl/krakow/place.json", "places/pl/krakow/models/tower.json", "places/pl/krakow/buildings/../../../../x.json", "site/scripts/art/x.mjs"]) assert.match(why({ files: [...good.files, file(path)] }), /it changes/, path);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json"), file("places/pl/warsaw/buildings/w2.json")] }), /more than one place/);
});
test("links, programs, deleted and large files wait for a person", () => {
  for (const more of [{ mode: "120000" }, { mode: "100755" }, { change: "DELETED" }, { change: "RENAMED" }]) assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", more)] }), /deletes or renames/);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", { text: JSON.stringify("x".repeat(2_000_001)) })] }), /large/);
  assert.match(why({ files: Array.from({ length: 41 }, (_, i) => file(`places/pl/krakow/buildings/w${i}.json`)) }), /41 files/);
  assert.match(why({ files: [] }), /0 files/);
});
test("closed maps and private details wait for a person", () => {
  const says = (data) => why({ files: [file("places/pl/krakow/buildings/w1.json", { text: JSON.stringify(data) })] });
  assert.match(says({ notes: "From https://www.google.com/maps/x" }), /closed map/);
  assert.match(says({ name: "+48 501 234 567" }), /phone number/);
  assert.match(says({ notes: "me@example.org" }), /email/);
  assert.match(says({ notes: "A private home" }), /private home/);
  assert.equal(says({ name: "Sydney Opera House", notes: "Home of the opera" }), null);
  assert.match(why({ files: [file("places/pl/krakow/buildings/w1.json", { text: "{" })] }), /can't be read/);
});
test("every check has to pass, and only GitHub's own count", () => {
  assert.match(why({ checks: [] }), /hasn't passed/);
  assert.match(why({ checks: good.checks.map((c) => (c.name === "tests" ? { ...c, result: "FAILURE" } : c)) }), /"tests"/);
  assert.match(why({ checks: good.checks.map((c) => ({ ...c, app: "somebody-else" })) }), /hasn't passed/);
});
test("drafts, newcomers, held ones and ones that a person started wait", () => {
  assert.match(why({ draft: true }), /draft/);
  assert.match(why({ knownAuthor: false }), /first/);
  assert.match(why({ labels: ["hold"] }), /hold/);
  assert.match(why({ touched: "Grimnoth" }), /Grimnoth/);
  assert.match(why({ conflicts: true }), /cleanly/);
});
test("a person looks at some afterwards, and two mistakes stop everything", () => {
  assert.deepEqual([looksAfter(11, 0), looksAfter(11, 1), looksAfter(11, 2), looksAfter(15, 9)], [true, true, false, true]);
  assert.equal(stopped([["taken-back"], [], ["merged-by-itself", "taken-back"]]), true);
  assert.equal(stopped([["taken-back"], ...Array(9).fill([]), ["taken-back"]]), false);
});
