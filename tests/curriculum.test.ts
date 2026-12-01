import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { execFileSync } from "node:child_process";
import restaurant from "../data/restaurant.json";
import generalA from "../data/general-a.json";
import generalB from "../data/general-b.json";

const curriculum = [...restaurant, ...generalA, ...generalB];
const normalize = (text: string) => text.toLowerCase().normalize("NFD").replace(/[^\p{L}\p{N}]/gu, "");

test("800 unique bilingual entries with stable identifiers and valid difficulty", () => {
  assert.equal(curriculum.length, 800);
  for (const key of ["id", "es", "en"] as const) {
    const values = curriculum.map(row => normalize(row[key]));
    assert.ok(values.every(Boolean));
    assert.equal(new Set(values).size, 800, `Duplicate ${key}`);
  }
  for (const [index, row] of curriculum.entries()) {
    const number = index < 300 ? index + 1 : index - 299;
    assert.equal(row.id, (index < 300 ? "r" : "g") + String(number).padStart(3, "0"));
    assert.ok(row.category.trim() && [1, 2, 3].includes(row.difficulty));
  }
});

test("restaurant deck meets each requested category target", () => {
  const counts: Record<string, number> = {};
  for (const row of restaurant) counts[row.category] = (counts[row.category] ?? 0) + 1;
  assert.deepEqual(counts, {
    "Kitchen communication": 40, "Servers and bussers": 40, Bartending: 25,
    "Customers and orders": 35, "Cleaning and closing": 25, "Directions and locations": 25,
    "Numbers and quantities": 25, "Workplace slang": 35, "Emergencies and safety": 20,
    "Casual coworker conversations": 30
  });
});

test("checked-in seed matches generator and uses conflict-safe inserts", () => {
  const seed = readFileSync("supabase/seed.sql", "utf8");
  const generated = execFileSync(process.execPath, [
    "--input-type=module", "-e",
    'import { buildSeed } from "./scripts/seed.mjs"; process.stdout.write(buildSeed());'
  ], { encoding: "utf8" });
  assert.equal(seed, generated);
  assert.match(seed, /on conflict \(id\) do update/);
});
