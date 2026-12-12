import { argon2Sync, createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
const MEMORY = 65536;
const PASSES = 3;
const PARALLELISM = 4;
const TAG = 64;
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
export function hashPassword(password) {
    const salt = randomBytes(16);
    const hash = argon2Sync("argon2id", {
        message: Buffer.from(password, "utf8"),
        nonce: salt,
        parallelism: PARALLELISM,
        tagLength: TAG,
        memory: MEMORY,
        passes: PASSES,
    });
    return `argon2id$${MEMORY}$${PASSES}$${PARALLELISM}$${salt.toString("base64url")}$${hash.toString("base64url")}`;
}
export function verifyPassword(password, stored) {
    if (stored.startsWith("argon2id$"))
        return verifyArgon(password, stored);
    if (stored.startsWith("scrypt$"))
        return verifyScrypt(password, stored);
    return false;
}
function verifyArgon(password, stored) {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "argon2id")
        return false;
    const memory = Number(parts[1]);
    const passes = Number(parts[2]);
    const parallelism = Number(parts[3]);
    if (memory !== MEMORY || passes !== PASSES || parallelism !== PARALLELISM)
        return false;
    const salt = Buffer.from(parts[4] ?? "", "base64url");
    const expected = Buffer.from(parts[5] ?? "", "base64url");
    if (salt.length !== 16 || expected.length !== TAG)
        return false;
    const actual = argon2Sync("argon2id", {
        message: Buffer.from(password, "utf8"),
        nonce: salt,
        parallelism,
        tagLength: expected.length,
        memory,
        passes,
    });
    if (actual.length !== expected.length)
        return false;
    return timingSafeEqual(actual, expected);
}
function verifyScrypt(password, stored) {
    const parts = stored.split("$");
    if (parts.length !== 6 || parts[0] !== "scrypt")
        return false;
    const n = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (n !== SCRYPT_N || r !== SCRYPT_R || p !== SCRYPT_P)
        return false;
    const salt = Buffer.from(parts[4] ?? "", "base64url");
    const expected = Buffer.from(parts[5] ?? "", "base64url");
    if (salt.length === 0 || expected.length === 0)
        return false;
    const actual = scryptSync(password, salt, expected.length, { N: n, r, p });
    if (actual.length !== expected.length)
        return false;
    return timingSafeEqual(actual, expected);
}
export function sha256(value) {
    return createHash("sha256").update(value).digest("hex");
}
export function isoNow(date = new Date()) {
    return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}
