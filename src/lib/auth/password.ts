import bcrypt from "bcryptjs";

const COST = process.env.NODE_ENV === "test" ? 4 : 12;

export function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

let dummyHash: Promise<string> | null = null;

/** Burns comparable CPU time when the account does not exist, to avoid user enumeration by timing. */
export async function verifyAgainstDummy(plain: string): Promise<void> {
  dummyHash ??= bcrypt.hash("dummy-password-for-timing", COST);
  await bcrypt.compare(plain, await dummyHash);
}
