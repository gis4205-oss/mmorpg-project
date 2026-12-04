// 낚시 미니게임 화면 (HTML). 움직이는 물고기를 잡기 칸 안에 3초 동안 두면 성공.
// 스페이스(또는 마우스)를 누르고 있으면 칸이 올라가고, 떼면 내려감. 판정은 서버가 같은 규칙으로 다시 돌려서 함
import { isTouchDevice } from './touch.ts';
import { GAUGE, itemById, sizeLabel, type CatchState } from '@mmo/shared';
import './fishing.css';

export class FishingUI {
  private root: HTMLElement;
  private status: HTMLElement;
  private bar: HTMLElement;
  private fish: HTMLElement;
  private fill: HTMLElement;
  /** 결과를 보여 준 뒤 닫는 타이머 (다시 던지면 취소 — 새 게이지를 숨기지 않게) */
  private closeTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.root = document.createElement('div');
    this.root.className = 'fish-root';
    this.root.hidden = true;
    const gauge = document.createElement('div');
    gauge.className = 'fish-gauge';
    this.bar = document.createElement('div');
    this.bar.className = 'fish-bar';
    this.fish = document.createElement('div');
    this.fish.className = 'fish-fish';
    gauge.append(this.bar, this.fish);
    const progress = document.createElement('div');
    progress.className = 'fish-progress';
    this.fill = document.createElement('i');
    progress.append(this.fill);
    this.status = document.createElement('div');
    this.status.className = 'fish-status';
    const row = document.createElement('div');
    row.className = 'fish-row';
    row.append(gauge, progress);
    this.root.append(this.status, row);
    document.body.append(this.root);
  }

  destroy() {
    this.cancelClose();
    this.root.remove();
  }

  private cancelClose() {
    if (this.closeTimer) clearTimeout(this.closeTimer);
    this.closeTimer = null;
  }

  /** 입질을 기다리는 중 */
  waiting(bait: boolean) {
    this.cancelClose();
    this.root.hidden = false;
    this.root.dataset.phase = 'wait';
    this.status.textContent = `찌를 던졌어요… 입질을 기다리는 중${bait ? ' (미끼 사용)' : ''} · 한 번 더 누르면 그만`;
    this.fill.style.height = '30%';
  }

  /** 미니게임 한 틱 그리기 */
  draw(s: CatchState, bar: number) {
    this.cancelClose();
    this.root.hidden = false;
    this.root.dataset.phase = 'play';
    this.status.textContent = isTouchDevice()
      ? '입질! 사용 버튼을 누르고 있으면 칸이 올라가요'
      : '입질! 스페이스(또는 클릭)를 누르고 있으면 칸이 올라가요';
    this.bar.style.height = `${(bar / GAUGE) * 100}%`;
    this.bar.style.bottom = `${(s.barPos / GAUGE) * 100}%`;
    this.fish.style.bottom = `calc(${(s.fish / GAUGE) * 100}% - 6px)`;
    this.fill.style.height = `${Math.max(0, Math.min(1, s.progress)) * 100}%`;
  }

  /** 서버 판정 기다리는 중 */
  judging() {
    this.status.textContent = '…';
  }

  result(caught: boolean, itemId?: string, size?: number, record = false) {
    this.root.dataset.phase = caught ? 'caught' : 'escaped';
    const cm = size ? ` ${sizeLabel(size)}` : '';
    this.status.textContent = caught
      ? `잡았다! ${itemById(itemId)?.name ?? ''}${cm}${record ? ' · 새 기록!' : ''}`
      : '놓쳤어요… 다시 던져 보세요';
    this.cancelClose();
    this.closeTimer = setTimeout(() => this.close(), 1200);
  }

  /** 서버 판정이 오지 않음 (연결이 끊기거나 맵이 바뀜) */
  lost() {
    this.root.dataset.phase = 'escaped';
    this.status.textContent = '낚시 결과를 받지 못했어요. 다시 던져 보세요';
    this.cancelClose();
    this.closeTimer = setTimeout(() => this.close(), 1600);
  }

  close() {
    this.cancelClose();
    this.root.hidden = true;
  }
}
