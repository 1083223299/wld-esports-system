export function hasDeductLedgerData(row) {
  const entries = Array.isArray(row?.deductEntries) ? row.deductEntries : [];
  return (
    Number(row?.deductLedgerBalance) > 0 ||
    Number(row?.deductTotalIn) > 0 ||
    Number(row?.compensationTotal) > 0 ||
    entries.length > 0
  );
}
