import { AppError } from "./errors.ts";

export function requiredText(value: unknown, field: string, max = 2000): string {
  if (typeof value !== "string") throw new AppError(400, "invalid_field", `${field}无效`);
  const text = value.trim();
  if (!text || text.length > max) throw new AppError(400, "invalid_field", `${field}无效`);
  return text;
}

export function optionalText(value: unknown, field: string, max = 2000): string {
  if (value === undefined || value === null || value === "") return "";
  return requiredText(value, field, max);
}

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

export function requireUuid(value: unknown, field: string): string {
  if (!isUuid(value)) throw new AppError(400, "invalid_field", `${field}无效`);
  return value;
}
