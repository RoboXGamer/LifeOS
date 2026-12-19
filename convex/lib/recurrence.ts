export function addDateDays(date: string, days: number) {
  const value = new Date(date + "T12:00:00.000Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
}

export function nextRecurrence(
  row: {
    frequency: "days" | "weekdays" | "weeks" | "months";
    interval: number;
    weekdays: number[];
    anchor: string;
    mode: "calendar" | "completion";
  },
  after: string,
) {
  if (row.frequency === "days" || row.frequency === "weeks")
    return addDateDays(
      after,
      row.interval * (row.frequency === "weeks" ? 7 : 1),
    );
  if (row.frequency === "weekdays") {
    for (let offset = 1; offset <= 7; offset++) {
      const date = addDateDays(after, offset);
      if (row.weekdays.includes(new Date(date + "T12:00:00.000Z").getUTCDay()))
        return date;
    }
    throw new Error("Choose at least one weekday.");
  }
  const value = new Date(after + "T12:00:00.000Z");
  const day = Number(
    (row.mode === "calendar" ? row.anchor : after).slice(8, 10),
  );
  value.setUTCDate(1);
  value.setUTCMonth(value.getUTCMonth() + row.interval);
  const last = new Date(value);
  last.setUTCMonth(last.getUTCMonth() + 1, 0);
  value.setUTCDate(Math.min(day, last.getUTCDate()));
  return value.toISOString().slice(0, 10);
}

export function latestDue(
  row: Parameters<typeof nextRecurrence>[0],
  first: string,
  today: string,
) {
  if (row.frequency === "days" || row.frequency === "weeks") {
    const interval = row.interval * (row.frequency === "weeks" ? 7 : 1);
    const elapsed = (Date.parse(today) - Date.parse(first)) / 86400000;
    return addDateDays(first, Math.floor(elapsed / interval) * interval);
  }
  if (row.frequency === "weekdays") {
    for (
      let offset = 0;
      offset < 7 && addDateDays(today, -offset) >= first;
      offset++
    ) {
      const date = addDateDays(today, -offset);
      if (row.weekdays.includes(new Date(date + "T12:00:00.000Z").getUTCDay()))
        return date;
    }
    return first;
  }
  const months =
    (Number(today.slice(0, 4)) - Number(first.slice(0, 4))) * 12 +
    Number(today.slice(5, 7)) -
    Number(first.slice(5, 7));
  const elapsed = Math.floor(months / row.interval) * row.interval;
  if (elapsed === 0) return first;
  const at = nextRecurrence({ ...row, interval: elapsed }, first);
  return at <= today
    ? at
    : elapsed === row.interval
      ? first
      : nextRecurrence({ ...row, interval: elapsed - row.interval }, first);
}
