import { AppError } from "./errors.js";
export function requiredText(value, field, max = 2000) {
    if (typeof value !== "string")
        throw new AppError(400, "invalid_field", `${field}无效`);
    const text = value.trim();
    if (!text || text.length > max)
        throw new AppError(400, "invalid_field", `${field}无效`);
    return text;
}
export function optionalText(value, field, max = 2000) {
    if (value === undefined || value === null || value === "")
        return "";
    return requiredText(value, field, max);
}
export function isUuid(value) {
    return typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}
export function requireUuid(value, field) {
    if (!isUuid(value))
        throw new AppError(400, "invalid_field", `${field}无效`);
    return value;
}
