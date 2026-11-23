const UNSUPPORTED_CONTROL = /[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/u;

export function parseStorefrontCheckoutNote(value: unknown): string {
  if (typeof value !== "string" || value.length === 0 || value !== value.trim()
    || UNSUPPORTED_CONTROL.test(value) || new TextEncoder().encode(value).byteLength > 500) {
    throw new TypeError("storefront_checkout_note_invalid");
  }
  return value;
}
