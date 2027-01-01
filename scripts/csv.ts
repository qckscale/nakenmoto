// A small CSV reader and writer for files that go through a spreadsheet. Swedish Excel separates
// with semicolons, writes decimal commas and CRLF, adds a BOM or saves as Windows-1252.

export interface CsvRow {
  /** The line in the file where the row starts, counted from 1. */
  line: number;
  cells: string[];
}

export function decodeCsv(bytes: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes); // also removes the BOM
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Semicolon or comma, whichever the first line has more of outside quotes. */
function findDelimiter(text: string): string {
  const firstLine = text.trimStart().split(/\r\n|\n|\r/, 1)[0].replace(/"[^"]*"/g, "");
  const count = (char: string) => firstLine.split(char).length - 1;
  return count(",") > count(";") ? "," : ";";
}

/** Rows where every cell is blank are left out. Throws on broken quotes. */
export function parseCsv(text: string): CsvRow[] {
  const source = text.replace(/^\uFEFF/, "");
  const delimiter = findDelimiter(source);
  const rows: CsvRow[] = [];

  let line = 1;
  let row: CsvRow = { line, cells: [] };
  let i = 0;

  while (i < source.length) {
    let cell = "";

    if (source[i] === '"') {
      const openedOn = line;
      i++;
      for (;;) {
        if (i >= source.length) throw new Error(`Line ${openedOn}: a quote is never closed`);
        if (source[i] === '"') {
          if (source[i + 1] !== '"') break;
          i++;
        }
        if (source[i] === "\n") line++;
        cell += source[i++];
      }
      i++;
      if (i < source.length && ![delimiter, "\r", "\n"].includes(source[i])) {
        throw new Error(`Line ${line}: unexpected text after a closing quote`);
      }
    } else {
      while (i < source.length && ![delimiter, "\r", "\n"].includes(source[i])) cell += source[i++];
    }
    row.cells.push(cell);

    if (source[i] === delimiter) {
      i++;
      if (i < source.length) continue;
      row.cells.push(""); // the file ends with a delimiter
    } else if (source[i] === "\r" && source[i + 1] === "\n") {
      i += 2;
    } else {
      i++;
    }
    rows.push(row);
    line++;
    row = { line, cells: [] };
  }

  return rows.filter((r) => r.cells.some((cell) => cell.trim() !== ""));
}

export function formatCsv(rows: string[][]): string {
  const quote = (cell: string) => (/[";,\r\n]/.test(cell) ? `"${cell.replaceAll('"', '""')}"` : cell);
  return "\uFEFF" + rows.map((cells) => cells.map(quote).join(";") + "\r\n").join("");
}
