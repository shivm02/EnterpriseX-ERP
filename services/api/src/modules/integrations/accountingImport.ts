export interface ImportedJournalRow {
  entryNumber: string;
  accountCode: string;
  debit: number;
  credit: number;
  description: string;
}

export interface AccountingImportResult {
  acceptedEntries: string[];
  quarantinedEntries: Array<{ entryNumber: string; reason: string }>;
  totalRowsProcessed: number;
}

/**
 * Validates and parses accounting CSV batch imports (Assessment 08).
 * Enforces strict column schema, non-negative single-sided amounts, and per-entry double-entry balance.
 * Invalid entries are quarantined rather than partially posted.
 */
export function parseAndValidateAccountingCsv(csvContent: string): AccountingImportResult {
  const lines = csvContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    return { acceptedEntries: [], quarantinedEntries: [{ entryNumber: "FILE", reason: "CSV must include header and at least one row." }], totalRowsProcessed: 0 };
  }

  const header = lines[0].toLowerCase().split(",").map((h) => h.trim());
  const requiredCols = ["entry_number", "account_code", "debit", "credit", "description"];
  for (const col of requiredCols) {
    if (!header.includes(col)) {
      return {
        acceptedEntries: [],
        quarantinedEntries: [{ entryNumber: "FILE", reason: `Missing required CSV column: ${col}` }],
        totalRowsProcessed: 0,
      };
    }
  }

  const grouped = new Map<string, ImportedJournalRow[]>();
  const quarantinedEntries: Array<{ entryNumber: string; reason: string }> = [];

  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(",").map((p) => p.trim());
    const entryNumber = parts[header.indexOf("entry_number")] || `ROW-${i}`;
    const accountCode = parts[header.indexOf("account_code")] || "";
    const debit = Number(parts[header.indexOf("debit")]);
    const credit = Number(parts[header.indexOf("credit")]);
    const description = parts[header.indexOf("description")] || "";

    if (!accountCode || Number.isNaN(debit) || Number.isNaN(credit) || debit < 0 || credit < 0 || (debit > 0 && credit > 0) || (debit === 0 && credit === 0)) {
      quarantinedEntries.push({ entryNumber, reason: `Invalid line ${i + 1}: single-sided positive debit or credit and account_code required.` });
      continue;
    }

    const list = grouped.get(entryNumber) ?? [];
    list.push({ entryNumber, accountCode, debit, credit, description });
    grouped.set(entryNumber, list);
  }

  const quarantinedSet = new Set(quarantinedEntries.map((q) => q.entryNumber));
  const acceptedEntries: string[] = [];

  for (const [entryNumber, rows] of grouped.entries()) {
    if (quarantinedSet.has(entryNumber)) continue;
    const sumDebit = Number(rows.reduce((acc, r) => acc + r.debit, 0).toFixed(2));
    const sumCredit = Number(rows.reduce((acc, r) => acc + r.credit, 0).toFixed(2));
    if (rows.length < 2 || sumDebit !== sumCredit) {
      quarantinedEntries.push({
        entryNumber,
        reason: `Double-entry imbalance or <2 lines (debit=${sumDebit.toFixed(2)}, credit=${sumCredit.toFixed(2)}).`,
      });
    } else {
      acceptedEntries.push(entryNumber);
    }
  }

  return { acceptedEntries, quarantinedEntries, totalRowsProcessed: lines.length - 1 };
}
