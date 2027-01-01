import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeCsv, formatCsv, parseCsv } from "./csv";
import { formatKronor, parseKronor } from "./money";

const cells = (text: string) => parseCsv(text).map((row) => row.cells);

test("reads semicolons, commas, quotes, a BOM and every kind of line ending", () => {
  const expected = [["id", "name"], ["1", "Tröja"]];
  assert.deepEqual(cells("\uFEFFid;name\r\n1;Tröja\r\n"), expected);
  assert.deepEqual(cells("id,name\n1,Tröja"), expected);
  assert.deepEqual(cells("id;name\r1;Tröja\r"), expected);
  assert.deepEqual(cells('"id";"name"\n"1";"Tröja"'), expected);
  assert.deepEqual(cells('id,price\n1,"1099,50"'), [["id", "price"], ["1", "1099,50"]]);
  assert.deepEqual(cells('a;b\n"x;""y""\nz";'), [["a", "b"], ['x;"y"\nz', ""]]);
  assert.deepEqual(cells(""), []);
});

test("keeps line numbers past blank rows and line breaks in cells", () => {
  const rows = parseCsv('a;b\r\n\r\n;\r\n"x\r\ny";1\r\nz;2\r\n');
  assert.deepEqual(rows.map((row) => row.line), [1, 4, 6]);
});

test("refuses broken quotes", () => {
  assert.throws(() => parseCsv('a;b\n"x;1\ny;2'), /Line 2/);
  assert.throws(() => parseCsv('a;b\n"x"y;1'), /Line 2/);
});

test("reads UTF-8 and Windows-1252", () => {
  assert.equal(decodeCsv(new TextEncoder().encode("\uFEFFTröja")), "Tröja");
  assert.equal(decodeCsv(Uint8Array.from([0x54, 0x72, 0xf6, 0x6a, 0x61])), "Tröja");
});

test("what is written can be read back", () => {
  const rows = [["id", "name"], ["1", 'A "B"; C, D\nE'], ["2", ""]];
  const text = formatCsv(rows);
  assert.ok(text.startsWith("\uFEFFid;name\r\n"));
  assert.deepEqual(cells(text), rows);
});

test("parses kronor to öre", () => {
  const valid: [string, number | null][] = [
    ["1099", 109900], ["1099,50", 109950], ["1099,5", 109950], ["1099.05", 109905],
    ["1 099", 109900], ["1\u00a0099,50", 109950], ["1\u202f234\u202f567", 123456700],
    [" 799 ", 79900], ["0,01", 1], ["1,15", 115], ["19,99", 1999], ["8,29", 829],
    ["21474836,47", 2147483647], ["", null], ["  ", null],
  ];
  for (const [text, ore] of valid) assert.equal(parseKronor(text), ore, text);
});

test("refuses everything else", () => {
  for (const text of [
    "0", "0,00", "-5", "1.099", "1,099", "1099,505", "1e3", "10 99", "1099 kr", "abc", ",50", "5,",
    "1,2,3", "0x10", "21474836,48", "99999999999999999999",
  ]) {
    assert.throws(() => parseKronor(text), Error, text);
  }
});

test("writes öre as kronor, in a form that can be read back", () => {
  assert.equal(formatKronor(109900), "1099");
  assert.equal(formatKronor(109950), "1099,50");
  assert.equal(formatKronor(5), "0,05");
  assert.equal(formatKronor(null), "");
  for (let ore = 1; ore < 20000; ore++) assert.equal(parseKronor(formatKronor(ore)), ore);
});
