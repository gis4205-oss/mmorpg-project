// 접속 차단 안내 (로그인 API와 맵 룸이 같이 씀)
/** 차단 중이면 안내 문구 */
export function banMessage(a: {
  bannedUntil?: Date | null;
  banReason?: string | null;
}): string | null {
  if (!a.bannedUntil || a.bannedUntil.getTime() <= Date.now()) return null;
  const until =
    a.bannedUntil.getFullYear() >= 9999
      ? '영구'
      : `${a.bannedUntil.toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' })}까지`;
  return `접속이 차단됐어요 (${until})${a.banReason ? `: ${a.banReason}` : ''}`;
}
