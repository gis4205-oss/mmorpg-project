// 계정·캐릭터 저장소. 운영은 PostgreSQL(PrismaStore), 테스트·DB 없는 개발은 MemoryStore
import { randomUUID } from 'node:crypto';
import type { MapId } from '@mmo/shared';

export interface AccountRecord {
  id: string;
  username: string;
  passwordHash: string;
}

export interface CharacterRecord {
  id: string;
  accountId: string;
  name: string;
  look: number;
  currentMap: string;
  x: number;
  y: number;
  facing: string;
}

export interface PositionUpdate {
  characterId: string;
  currentMap: MapId;
  x: number;
  y: number;
  facing: string;
}

/** 이미 있는 아이디·이름으로 만들려고 할 때 */
export class DuplicateError extends Error {
  constructor(readonly field: 'username' | 'name' | 'character') {
    super(`duplicate ${field}`);
  }
}

export interface Store {
  readonly kind: 'postgres' | 'memory';
  createAccount(username: string, passwordHash: string): Promise<AccountRecord>;
  findAccountByUsername(username: string): Promise<AccountRecord | null>;
  findAccount(id: string): Promise<AccountRecord | null>;
  touchLogin(accountId: string): Promise<void>;
  createCharacter(data: Omit<CharacterRecord, 'id'>): Promise<CharacterRecord>;
  findCharacterByAccount(accountId: string): Promise<CharacterRecord | null>;
  savePositions(updates: PositionUpdate[]): Promise<void>;
}

export class MemoryStore implements Store {
  readonly kind = 'memory';
  accounts = new Map<string, AccountRecord>();
  characters = new Map<string, CharacterRecord>();
  /** 테스트에서 저장 횟수를 확인하려고 */
  saves = 0;

  async createAccount(username: string, passwordHash: string) {
    if ([...this.accounts.values()].some((a) => a.username === username)) {
      throw new DuplicateError('username');
    }
    const account = { id: randomUUID(), username, passwordHash };
    this.accounts.set(account.id, account);
    return { ...account };
  }

  async findAccountByUsername(username: string) {
    const a = [...this.accounts.values()].find((x) => x.username === username);
    return a ? { ...a } : null;
  }

  async findAccount(id: string) {
    const a = this.accounts.get(id);
    return a ? { ...a } : null;
  }

  async touchLogin() {}

  async createCharacter(data: Omit<CharacterRecord, 'id'>) {
    const all = [...this.characters.values()];
    if (all.some((c) => c.accountId === data.accountId)) throw new DuplicateError('character');
    if (all.some((c) => c.name.toLowerCase() === data.name.toLowerCase())) {
      throw new DuplicateError('name');
    }
    const c = { id: randomUUID(), ...data };
    this.characters.set(c.id, c);
    return { ...c };
  }

  async findCharacterByAccount(accountId: string) {
    const c = [...this.characters.values()].find((x) => x.accountId === accountId);
    return c ? { ...c } : null;
  }

  async savePositions(updates: PositionUpdate[]) {
    this.saves++;
    for (const u of updates) {
      const c = this.characters.get(u.characterId);
      if (c) Object.assign(c, { currentMap: u.currentMap, x: u.x, y: u.y, facing: u.facing });
    }
  }
}
