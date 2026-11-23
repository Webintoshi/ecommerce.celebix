export type FloristCheckoutSelection = Readonly<{
  date: string;
  start: string;
  end: string;
  recipientPhone?: string;
  cardMessage?: string;
  cardSignature?: string;
  hideSender?: boolean;
  courierNote?: string;
}>;

export type FloristDeliverySlot = Readonly<{
  start: string;
  end: string;
  status: "available" | "full" | "closed";
}>;

export type FloristCheckoutSchedule = Readonly<{
  days: readonly Readonly<{ date: string; slots: readonly FloristDeliverySlot[] }>[];
}>;

function invalid(): never {
  throw new TypeError("florist_checkout_invalid");
}

function record(value: unknown, keys: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Object.getPrototypeOf(value) !== Object.prototype) invalid();
  if (!Reflect.ownKeys(value).every(key => typeof key === "string" && keys.includes(key))) invalid();
  return value as Record<string, unknown>;
}

function date(value: unknown): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/u.test(value)) invalid();
  const day = new Date(`${value}T00:00:00Z`);
  if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) invalid();
  return value;
}

function time(value: unknown): string {
  if (typeof value !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/u.test(value)) invalid();
  return value;
}

function optionalText(value: unknown, limit: number, multiline = false): string | undefined {
  if (value === undefined) return undefined;
  const forbidden = multiline ? /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u : /[\u0000-\u001f\u007f-\u009f]/u;
  if (typeof value !== "string" || !value || value !== value.trim() || value.length > limit || forbidden.test(value)) invalid();
  return value;
}

export function parseFloristCheckoutSelection(value: unknown): FloristCheckoutSelection {
  const item = record(value, ["date", "start", "end", "recipientPhone", "cardMessage", "cardSignature", "hideSender", "courierNote"]);
  const selectedDate = date(item.date);
  const start = time(item.start);
  const end = time(item.end);
  if (start >= end) invalid();
  const phone = item.recipientPhone;
  if (phone !== undefined && (typeof phone !== "string" || !/^\+[1-9]\d{8,14}$/u.test(phone))) invalid();
  const cardMessage = optionalText(item.cardMessage, 500, true);
  const cardSignature = optionalText(item.cardSignature, 120);
  const courierNote = optionalText(item.courierNote, 300, true);
  const hideSender = item.hideSender;
  if ((hideSender !== undefined && typeof hideSender !== "boolean") || (hideSender && cardSignature)) invalid();
  return {
    date: selectedDate, start, end,
    ...(phone === undefined ? {} : { recipientPhone: phone }),
    ...(cardMessage === undefined ? {} : { cardMessage }),
    ...(cardSignature === undefined ? {} : { cardSignature }),
    ...(hideSender === undefined ? {} : { hideSender }),
    ...(courierNote === undefined ? {} : { courierNote }),
  };
}

export function parseFloristCheckoutSchedule(value: unknown): FloristCheckoutSchedule | null {
  if (value === null) return null;
  const item = record(value, ["days"]);
  if (!Array.isArray(item.days) || item.days.length > 30) invalid();
  return {
    days: item.days.map(value => {
      const day = record(value, ["date", "slots"]);
      if (!Array.isArray(day.slots) || day.slots.length > 12) invalid();
      return { date: date(day.date), slots: day.slots.map(value => {
        const slot = record(value, ["start", "end", "status"]);
        const start = time(slot.start);
        const end = time(slot.end);
        const status = slot.status;
        if (start >= end || (status !== "available" && status !== "full" && status !== "closed")) invalid();
        return { start, end, status };
      }) };
    }),
  };
}
