import { CloseCode, ServerError, type Client } from 'colyseus';

/** WebSocket 닫는 이유는 123바이트까지 */
const REASON_BYTES = 123;

/** 글을 UTF-8 바이트 수에 맞게 자름 (글자 중간에서 끊지 않음) */
export function closeReason(text: string): string {
  let out = '';
  let bytes = 0;
  for (const ch of text) {
    bytes += Buffer.byteLength(ch);
    if (bytes > REASON_BYTES) break;
    out += ch;
  }
  return out;
}

/**
 * 입장 거절 까닭을 오류 메시지로 보내고, 닫는 이유에도 실음.
 * Colyseus는 오류 메시지 바로 뒤에 이유 없이 닫는데, Godot(WebSocketPeer)은 닫기와 함께 온 마지막 메시지를 버려서
 * "들어갈 수 없는 곳이에요."만 보였음. 부른 뒤에는 하던 대로 오류를 던지면 됨
 */
export function tellRefusal(client: Client, err: unknown) {
  if (!(err instanceof ServerError)) return;
  client.error(err.code, err.message);
  client.leave(CloseCode.WITH_ERROR, closeReason(err.message));
}
