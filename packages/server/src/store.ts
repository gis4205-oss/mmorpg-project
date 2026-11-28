// 계정·캐릭터 저장소. 운영은 PostgreSQL(PrismaStore), 테스트·DB 없는 개발은 MemoryStore
import { randomUUID } from 'node:crypto';
import { emptyInventory, type FarmTileRecord, type Inventory, type MapId } from '@mmo/shared';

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
  energy: number;
  /** 기력을 마지막으로 채운 게임 날짜 */
  energyDay: number;
  water: number;
}

/** 접속 중인 캐릭터의 저장 내용 (위치 + 기력·물) */
export interface PositionUpdate {
  characterId: string;
  currentMap: MapId;
  x: number;
  y: number;
  facing: string;
  energy: number;
  energyDay: number;
  water: number;
}

export interface ShippingRecord {
  itemId: string;
  quantity: number;
  /** 넣은 게임 날짜 */
  day: number;
}

export interface GoldLogEntry {
  reason: 'start' | 'buy' | 'sell' | 'ship';
  delta: number;
  balance: number;
  detail?: string;
}

/** 캐릭터의 골드·인벤토리·출하함 (한 번에 읽고 한 번에 저장) */
export interface Economy {
  gold: number;
  inventoryReady: boolean;
  inventory: Inventory;
  shipping: ShippingRecord[];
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
  /** 농장 주인(계정)의 경작한 칸 전부 */
  loadFarm(ownerId: string): Promise<FarmTileRecord[]>;
  /** 농장 칸 전부를 이 내용으로 바꿈 */
  saveFarm(ownerId: string, tiles: FarmTileRecord[]): Promise<void>;
  loadEconomy(characterId: string): Promise<Economy>;
  /**
   * 골드·인벤토리·출하함과 골드 기록을 한 트랜잭션으로 저장.
   * 돈이 오간 직후 바로 부르므로, 서버가 꺼져도 골드와 기록이 어긋나거나 아이템이 되살아나지 않음.
   */
  saveEconomy(characterId: string, economy: Economy, logs: GoldLogEntry[]): Promise<void>;
  goldLogs(characterId: string): Promise<GoldLogEntry[]>;
}

export class MemoryStore implements Store {
  readonly kind = 'memory';
  accounts = new Map<string, AccountRecord>();
  characters = new Map<string, CharacterRecord>();
  farms = new Map<string, FarmTileRecord[]>();
  economies = new Map<string, Economy>();
  logs = new Map<string, GoldLogEntry[]>();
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
      if (c) {
        Object.assign(c, {
          currentMap: u.currentMap,
          x: u.x,
          y: u.y,
          facing: u.facing,
          energy: u.energy,
          energyDay: u.energyDay,
          water: u.water,
        });
      }
    }
  }

  async loadFarm(ownerId: string) {
    return (this.farms.get(ownerId) ?? []).map((t) => ({ ...t }));
  }

  async saveFarm(ownerId: string, tiles: FarmTileRecord[]) {
    this.farms.set(
      ownerId,
      tiles.map((t) => ({ ...t })),
    );
  }

  async loadEconomy(characterId: string): Promise<Economy> {
    const e = this.economies.get(characterId);
    if (!e) return { gold: 0, inventoryReady: false, inventory: emptyInventory(), shipping: [] };
    return structuredClone(e);
  }

  async saveEconomy(characterId: string, economy: Economy, logs: GoldLogEntry[]) {
    this.economies.set(characterId, structuredClone(economy));
    this.logs.set(characterId, [...(this.logs.get(characterId) ?? []), ...logs]);
  }

  async goldLogs(characterId: string) {
    return [...(this.logs.get(characterId) ?? [])];
  }
}
