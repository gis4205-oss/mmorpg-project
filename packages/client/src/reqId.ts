// 돈이 오가는 요청(사기·팔기·선물·기여·제작 등)에 붙이는 요청 번호.
// crypto.randomUUID()는 https나 localhost(보안 컨텍스트)에서만 있어서, 집 네트워크 주소
// (http://192.168.x.x)로 접속하면 없음 → 버튼을 눌러도 요청이 안 나가던 문제.
// crypto.getRandomValues()는 어디서나 쓸 수 있으므로 이것으로 만듦.
export function newReqId(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}
