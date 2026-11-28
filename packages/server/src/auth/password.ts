import { hash, verify } from '@node-rs/argon2';

/** argon2id 해시 (라이브러리 기본값: argon2id, 메모리 19MiB, 반복 2회 — OWASP 권장 범위) */
export const hashPassword = (password: string) => hash(password);

export async function verifyPassword(passwordHash: string, password: string): Promise<boolean> {
  try {
    return await verify(passwordHash, password);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | null = null;

/**
 * 없는 아이디로 로그인할 때도 비슷한 시간이 걸리도록 가짜 해시와 비교.
 * (응답 시간으로 아이디가 있는지 알아내지 못하게)
 */
export async function verifyDummy(password: string): Promise<false> {
  dummyHash ??= hash('dummy-password-for-timing');
  await verifyPassword(await dummyHash, password);
  return false;
}
