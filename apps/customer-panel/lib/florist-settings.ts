const CLOCK_TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const SETTING_FIELDS = ["enabled", "orderDays", "sameDayCutoff", "windows"] as const;

export const FLORIST_MIN_ORDER_DAYS = 1;
export const FLORIST_MAX_ORDER_DAYS = 30;
export const FLORIST_MAX_WINDOWS = 12;
export const FLORIST_MAX_CAPACITY = 500;

export type FloristWindow = Readonly<{ start: string; end: string; capacity: number }>;
export type FloristSettings = Readonly<{
  enabled: boolean;
  orderDays: number;
  sameDayCutoff: string;
  windows: readonly FloristWindow[];
}>;
export type StoredFloristSettings = FloristSettings & Readonly<{ version: number }>;
export type FloristSettingsUpdate = Readonly<{ expectedVersion: number; settings: FloristSettings }>;

export class FloristSettingsError extends Error {
  constructor(readonly code: "enabled" | "order_days" | "cutoff" | "windows" | "capacity" | "overlap" | "shape") {
    super(code);
  }
}

function exact(value: unknown, fields: readonly string[]): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)
    || Object.keys(value).length !== fields.length || fields.some((field) => !Object.hasOwn(value, field))) {
    throw new FloristSettingsError("shape");
  }
  return value as Record<string, unknown>;
}

function version(value: unknown): number {
  if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0) throw new FloristSettingsError("shape");
  return value;
}

function isTime(value: unknown): value is string {
  return typeof value === "string" && CLOCK_TIME.test(value);
}

function parseSettings(row: Record<string, unknown>): FloristSettings {
  const { enabled, orderDays, sameDayCutoff, windows } = row;
  if (typeof enabled !== "boolean") throw new FloristSettingsError("enabled");
  if (typeof orderDays !== "number" || !Number.isInteger(orderDays)
    || orderDays < FLORIST_MIN_ORDER_DAYS || orderDays > FLORIST_MAX_ORDER_DAYS) throw new FloristSettingsError("order_days");
  if (!isTime(sameDayCutoff)) throw new FloristSettingsError("cutoff");
  if (!Array.isArray(windows) || windows.length < 1 || windows.length > FLORIST_MAX_WINDOWS) throw new FloristSettingsError("windows");

  const parsedWindows = windows.map((window) => {
    const { start, end, capacity } = exact(window, ["start", "end", "capacity"]);
    if (!isTime(start) || !isTime(end) || start >= end) throw new FloristSettingsError("windows");
    if (typeof capacity !== "number" || !Number.isInteger(capacity) || capacity < 1 || capacity > FLORIST_MAX_CAPACITY) {
      throw new FloristSettingsError("capacity");
    }
    return { start, end, capacity };
  });
  if (parsedWindows.some((window, index) => index > 0 && parsedWindows[index - 1]!.end > window.start)) {
    throw new FloristSettingsError("overlap");
  }
  return { enabled, orderDays, sameDayCutoff, windows: parsedWindows };
}

export function parseFloristSettings(value: unknown): StoredFloristSettings {
  const row = exact(value, [...SETTING_FIELDS, "version"]);
  return { ...parseSettings(row), version: version(row.version) };
}

export function parseFloristSettingsUpdate(value: unknown): FloristSettingsUpdate {
  const row = exact(value, ["expectedVersion", "settings"]);
  const expectedVersion = version(row.expectedVersion);
  if (expectedVersion === Number.MAX_SAFE_INTEGER) throw new FloristSettingsError("shape");
  return {
    expectedVersion,
    settings: parseSettings(exact(row.settings, SETTING_FIELDS)),
  };
}
