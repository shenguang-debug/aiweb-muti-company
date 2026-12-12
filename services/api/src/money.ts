import { AppError } from "./errors.ts";

const SCALE = 10000n;

export function parseMoney(value: string): bigint {
  if (!/^\d+\.\d{4}$/.test(value)) {
    throw new AppError(400, "invalid_amount", "金额须为四位小数的非负十进制文本");
  }
  const [whole, fraction] = value.split(".");
  return BigInt(whole) * SCALE + BigInt(fraction);
}

export function formatMoney(value: bigint): string {
  if (value < 0n) throw new AppError(400, "invalid_amount", "金额不能为负");
  const whole = value / SCALE;
  const fraction = (value % SCALE).toString().padStart(4, "0");
  return `${whole}.${fraction}`;
}

export function addMoney(left: string, right: string): string {
  return formatMoney(parseMoney(left) + parseMoney(right));
}
