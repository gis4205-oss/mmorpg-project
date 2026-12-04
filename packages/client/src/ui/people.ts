// 내 친구·차단한 사람 이름 (게임 화면용): 지도에 친구 하트, 차단한 사람은 흐리게·이름 숨김·지도에서 뺌.
// 맵에 들어갈 때 서버에 목록을 한 번 받고(ui/social.ts attach), 친구 창이 새 목록을 받을 때마다 바뀜.
// 캐릭터 이름은 겹치지 않아서 이름으로 찾음 (화면의 다른 사람 상태에는 이름만 있음).
// 그리는 쪽(worldRemotes·hudMinimap)이 매번 읽어서 따로 알림은 없음
export const people = {
  /** 내가 친구로 추가한 사람 */
  friends: new Set<string>() as ReadonlySet<string>,
  /** 내가 차단한 사람 */
  blocked: new Set<string>() as ReadonlySet<string>,
  setFriends(names: readonly string[]) {
    this.friends = new Set(names);
  },
  setBlocked(names: readonly string[]) {
    this.blocked = new Set(names);
  },
};
