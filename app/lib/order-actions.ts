import type { Reservation } from "../types/index.type";

export function canStart(status: string) {
  return status === "waiting_start" || status === "failed";
}

export function batchOrders(rows: Reservation[]) {
  const active = new Set(
    rows.filter((row) => ["pending", "monitoring", "match_train", "captcha", "review"].includes(row.status))
      .map((row) => row.raja_account_id)
      .filter((account) => account != null),
  );
  const selected: Reservation[] = [];
  for (const row of rows) {
    const account = row.raja_account_id;
    if (row.status !== "waiting_start" || account == null || active.has(account)) continue;
    active.add(account);
    selected.push(row);
    if (selected.length === 4) break;
  }
  return selected;
}
