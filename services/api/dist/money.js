import { AppError } from "./errors.js";
const SCALE = 10000n;
export function parseMoney(value) {
    if (!/^\d+\.\d{4}$/.test(value)) {
        throw new AppError(400, "invalid_amount", "金额须为四位小数的非负十进制文本");
    }
    const [whole, fraction] = value.split(".");
    return BigInt(whole) * SCALE + BigInt(fraction);
}
export function formatMoney(value) {
    if (value < 0n)
        throw new AppError(400, "invalid_amount", "金额不能为负");
    const whole = value / SCALE;
    const fraction = (value % SCALE).toString().padStart(4, "0");
    return `${whole}.${fraction}`;
}
export function addMoney(left, right) {
    return formatMoney(parseMoney(left) + parseMoney(right));
}
