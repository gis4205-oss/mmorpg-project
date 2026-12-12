import Phaser from 'phaser';
import {
  derbyHudLine,
  type DerbyMessage,
  MAP_NAMES,
  VIEW_HEIGHT,
  VIEW_WIDTH,
  WEATHER_LABEL,
  SKY_LABEL,
  skyStrength,
  formatGameTime,
  isMapId,
  toGameTime,
  type Weather,
  multText,
  remainText,
  type EventMessage,
  type MaintenanceMessage,
  countdownText,
  mmss,
  starText,
  type FestivalMessage,
  type NoticeMessage,
} from '@mmo/shared';
import type { NetStatus } from '../network.ts';
import type { WorldScene, WorldStatus } from './WorldScene.ts';
import { NO_GRADE, sceneGrade } from '../world/sceneGrade.ts';
import { sceneFxPrefs } from '../ui/sceneFxPrefs.ts';
import { Ambience, DARK_MAPS, INDOOR_MAPS, NO_WEATHER_FX, weatherFx } from '../world/ambience.ts';
import { ambienceFor, audio } from '../audio/engine.ts';
import { PIXEL_FONT, PIXEL_SIZE } from '../ui/theme.ts';
import { textSize } from '../ui/textSize.ts';
import { safeInsets, type Insets } from '../ui/safeArea.ts';
import { WORLD_FONT } from '../world/worldText.ts';
import { gameZoom } from '../world/zoom.ts';
import { HudMinimap } from './hudMinimap.ts';
import { isTouchDevice } from '../ui/touch.ts';
import { warmthLine, type HudWarmth } from '../ui/warmthLine.ts';
import { installPhoto } from '../ui/photo.ts';
import { MAX_TOASTS, stackToasts, toastPlan, type HudNotice } from '../ui/noticeStack.ts';
import {
  BANNER_MS,
  bannerSub,
  hideMapBanner,
  showMapBanner,
  updateMapBannerTitle,
} from '../ui/mapBanner.ts';
import { DIAL_H, DIAL_W, dialState, drawDial } from '../ui/dayDial.ts';

/** 하루 시계 텍스처 이름 번호 */
let dialSeq = 0;

/** 도트 폰트(보통 굵기 Galmuri14)는 15px 배수에서 선명함 */
const FONT = `${PIXEL_FONT}, system-ui, sans-serif`;
/** 정보 판 틀 그림의 모서리 칸 (scripts/lib/uiFrameArt.mjs UI_SLICE) */
const PLATE_SLICE = 6;
/** 나무 틀에서 불투명한 테 두께 (바깥 잉크 선부터 안쪽 잉크 선까지 5칸 — 그 안은 비어 바탕이 보임) */
const PLATE_RIM = 5;

const COLOR = {
  text: '#f4e9d8',
  ok: '#b8e0a8',
  warn: '#ffd88a',
  error: '#ffb4a8',
  harvest: '#ffe38a',
  social: '#ffc8ec',
  town: '#9fe0ff',
};

const STATUS: Record<NetStatus['state'], { text: string; color: string }> = {
  connecting: { text: '서버 연결 중…', color: COLOR.text },
  online: { text: '서버 연결됨', color: COLOR.text },
  offline: { text: '오프라인 · 혼자 걷기 (저장 안 됨)', color: COLOR.warn },
  lost: { text: '서버와 연결이 끊겼습니다', color: COLOR.error },
  version: { text: '서버 버전이 다릅니다. 새로고침 해 주세요.', color: COLOR.error },
};

/** ui.png 프레임: 괭이·물뿌리개·씨앗·낫·맑음·비·바람·기력·눈 */
const UI: Record<Weather, number> = { sunny: 4, rain: 5, wind: 6, snow: 8 };

/**
 * 화면 위 정보 (확대하지 않은 카메라 → 글자가 선명함).
 * WorldScene이 registry('net', 'clock', 'world', 'me', 'hotbar')에 넣어 준 값을 그림.
 * F3: FPS 표시. 채팅·개발 명령 입력은 HTML 채팅창(ui/chat.ts)
 */
export class HudScene extends Phaser.Scene {
  /** 시간대 색·밤 불빛·날씨 파티클 */
  private ambience!: Ambience;
  private lines!: Phaser.GameObjects.Text;
  private minimap!: HudMinimap;
  private weatherIcon!: Phaser.GameObjects.Image;
  /** 하루 시계 (날씨 아이콘 오른쪽, ui/dayDial.ts) — 게임 1분이 바뀔 때만 다시 그림 */
  private dial!: Phaser.GameObjects.Image;
  /** 하루 시계를 그리는 붓 (화면에 올리지 않음 — 텍스처로 구워 dial이 보여 줌, 매 프레임 도형을 다시 그리지 않게) */
  private dialPen!: Phaser.GameObjects.Graphics;
  private dialTex = '';
  private shownDial = '';
  /** 이름 띠를 띄운 입장 번호 (WorldScene이 맵에 들어올 때마다 registry mapEnterSeq를 올림 — ui/mapBanner.ts) */
  private bannerSeq = 0;
  private bannerAt = 0;
  private bannerTitle = '';
  private fps!: Phaser.GameObjects.Text;
  /** 최근 10초의 1초 단위 fps (가장 낮은 값을 같이 보여 줌: 60fps 유지 확인용) */
  private fpsHistory: number[] = [];
  private fpsSampleAt = 0;
  private toasts: Phaser.GameObjects.Text[] = [];
  private zoom = 1;
  /** 아이폰 노치·홈 막대 자리 (layout 때 다시 읽음) */
  private safe: Insets = { top: 0, right: 0, bottom: 0, left: 0 };
  /** 마지막으로 그린 정보 글·색·날씨 칸 (같으면 다시 그리지 않음 — setColor는 같은 색이어도 글자 그림을 새로 만듦) */
  private shownLines = '';
  /** 집 온기 줄이 정보 글의 몇째 줄인지 (없으면 -1)와 그 줄만 누르는 영역 */
  private warmthRow = -1;
  private warmthHit = new Phaser.Geom.Rectangle(0, 0, 0, 0);
  private shownColor = '';
  /** 정보 판 바탕·나무 틀 (layoutPlate) */
  private plateBg!: Phaser.GameObjects.Rectangle;
  private plate: Phaser.GameObjects.NineSlice | null = null;
  private plateKey = '';
  /** 정보 판 아래·오른쪽 끝 (지도·fps 글 자리) */
  private plateBottom = 0;
  private plateRight = 0;
  private shownIcon: number | null = null;
  /** 채팅창 크기가 바뀌면(줄이 늘면) 알림을 그 위로 다시 쌓음 */
  private chatWatch: ResizeObserver | null = null;

  constructor() {
    super('hud');
  }

  create() {
    // 시간대 색·불빛·날씨는 글자 아래 (depth 음수)
    this.ambience = new Ambience(this);
    // 정보 판: 어두운 바탕 + 나무 틀 (글·날씨 아이콘·하루 시계를 함께 두름 — 글보다 먼저 만들어 아래에)
    // NineSlice는 WebGL에서만 그려짐 → Canvas 렌더러면 예전처럼 글 바탕색만
    this.plateBg = this.add.rectangle(0, 0, 1, 1, 0x1b2430, 0.72).setOrigin(0, 0);
    if (this.renderer.type === Phaser.WEBGL)
      this.plate = this.add
        .nineslice(
          0,
          0,
          'ui_wood',
          undefined,
          16,
          16,
          PLATE_SLICE,
          PLATE_SLICE,
          PLATE_SLICE,
          PLATE_SLICE,
        )
        .setOrigin(0, 0);
    else this.plateBg.setVisible(false);
    this.lines = this.add.text(0, 0, '', {
      fontFamily: FONT,
      color: COLOR.text,
      lineSpacing: 4,
    });
    this.lines.setShadow(1, 1, '#000000', 0, false, true);
    if (!this.plate) this.lines.setBackgroundColor('#1b243099');
    this.weatherIcon = this.add.image(0, 0, 'ui', UI.sunny).setOrigin(0, 0).setVisible(false);
    this.dialPen = this.make.graphics({}, false);
    this.dial = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setVisible(false);
    this.fps = this.add
      .text(0, 0, '', { fontFamily: FONT, color: COLOR.ok })
      .setShadow(1, 1, '#000000', 0, false, true);
    this.fps.setVisible(import.meta.env.DEV);

    const kb = this.input.keyboard!;
    kb.on('keydown-F3', () => this.fps.setVisible(!this.fps.visible));

    // 집 안: 정보 글을 누르면 집 온기 자세히 (방마다 점수·빈 쓰임)
    this.lines.on('pointerdown', () => {
      const w = this.registry.get('houseWarmth') as HudWarmth | null | undefined;
      if (w)
        this.game.events.emit('notice', {
          text: `${w.name} — ${w.detail}`,
          kind: 'info',
        } satisfies NoticeMessage);
    });
    const onNotice = (n: HudNotice) => this.toast(n);
    this.game.events.on('notice', onNotice);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.game.events.off('notice', onNotice);
      this.chatWatch?.disconnect();
      this.chatWatch = null;
      hideMapBanner();
      this.dialPen.destroy();
      if (this.dialTex && this.textures.exists(this.dialTex)) this.textures.remove(this.dialTex);
    });
    // 글자 크게를 바꾸면 바로
    const offSize = textSize.onChange(() => this.layout());
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, offSize);

    // 지도 (N): 시간대 어둠보다 위, HUD 글·알림보다 아래
    this.minimap = new HudMinimap(this);
    // 사진 (P): 이 장면의 글·지도는 빼고 찍음 (ui/photo.ts)
    installPhoto(this.game);

    this.layout();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.layout, this);
  }

  override update(_time: number, delta: number) {
    this.minimap.update(delta);
    const map: unknown = this.registry.get('map');
    const net = this.registry.get('net') as NetStatus | undefined;
    const clock = this.registry.get('clock') as
      { worldEpochMs: number; clockOffsetMs: number } | undefined;
    const world = this.registry.get('world') as WorldStatus | undefined;

    const label = this.registry.get('mapLabel') as string | undefined;
    const parts = [label ?? (isMapId(map) ? MAP_NAMES[map] : '')];
    if (clock) {
      const t = toGameTime(Date.now() + clock.clockOffsetMs, clock.worldEpochMs);
      // 무지개·안개는 바깥에서만 (동굴·집 안은 없음)
      const mapId = typeof map === 'string' ? map : undefined;
      const sky =
        world && !(mapId && INDOOR_MAPS.includes(mapId))
          ? skyStrength(world.sky, t.hour, t.minute)
          : 0;
      const skyLabel = sky > 0 && world ? (SKY_LABEL[world.sky as 'rainbow' | 'fog'] ?? '') : '';
      const weather = world
        ? ` · ${WEATHER_LABEL[world.weather as Weather] ?? ''}${skyLabel ? ` · ${skyLabel}` : ''}`
        : '';
      parts.push(`${formatGameTime(t)}${weather}`);
      // 맵에 들어오면 이름 띠. 들어온 뒤 띠가 떠 있는 동안 이름이 바뀌면(섬 주인 이름이 늦게 옴) 제목만 바꿈
      const title = parts[0] ?? '';
      const seq = Number(this.registry.get('mapEnterSeq') ?? 0);
      if (title && seq !== this.bannerSeq) {
        this.bannerSeq = seq;
        this.bannerAt = Date.now();
        this.bannerTitle = title;
        showMapBanner(title, bannerSub(t.season, t.day, world?.weather), t.season);
      } else if (title !== this.bannerTitle && Date.now() - this.bannerAt < BANNER_MS) {
        this.bannerTitle = title;
        updateMapBannerTitle(title);
      }
      // 하루 시계: 분이 바뀔 때·확대가 바뀔 때만 텍스처로 다시 구움
      const dialKey = `${t.hour}:${t.minute}:${this.zoom}`;
      if (dialKey !== this.shownDial) {
        this.shownDial = dialKey;
        this.bakeDial(t.hour, t.minute);
      }
      if (!this.dial.visible) this.dial.setVisible(true);
      const worldScene = this.scene.get('world') as WorldScene | undefined;
      const live = worldScene?.sys.isActive();
      this.ambience.update(
        t.hour,
        t.minute,
        live ? worldScene!.lightSources() : [],
        live ? worldScene!.cameras.main : undefined,
        typeof map === 'string' && DARK_MAPS.includes(map),
      );
      // 장면 효과: 시간대 색감·위아래 흐림·번짐 (월드 카메라 후처리 — world/sceneFx.ts)
      if (live)
        worldScene!.sceneFx?.apply(
          sceneGrade(t.hour, t.minute, mapId, world?.weather, sceneFxPrefs.mode),
        );
      // 계절·날씨·시각에 맞는 파티클·반딧불·따뜻한 색 (동굴·집 안은 없음)
      this.ambience.setWeather(
        world
          ? weatherFx(t.season, world.weather, t.hour, typeof map === 'string' ? map : undefined)
          : NO_WEATHER_FX,
      );
      this.ambience.setSky(world?.sky ?? '', sky);
      // 배경음악: 계절·낮밤, 비 오는 소리 (눈·겨울은 빗소리 없음)
      audio.setScene(t.season, t.hour, world?.weather === 'rain' && t.season !== 'winter');
      // 환경음: 맵·낮밤·계절·날씨 (비 오는 날은 빗소리만)
      audio.setAmbience(
        ambienceFor(typeof map === 'string' ? map : undefined, t.season, t.hour, world?.weather),
      );
    }
    // 서버 시각을 모르면(연결 전·오프라인) 장면 효과 없음 — "끔"도 이걸로 지켜짐
    if (!clock) (this.scene.get('world') as WorldScene | undefined)?.sceneFx?.apply(NO_GRADE);
    const status = STATUS[net?.state ?? 'connecting'];
    let line = status.text;
    if (net?.state === 'online') {
      // 휴대폰에서 줄이 바뀔 때 "이 / 맵에"로 갈리지 않게 줄바꿈 없는 공백(nbsp)으로 묶음
      line += ` · 이\u00a0맵에\u00a0${net.players}명`;
      if (net.db === 'unavailable') line += ' · DB 연결 안 됨';
    }
    parts.push(line);
    // 점검 예정: "※ 점검까지 4:12 · 서버 업데이트" (맨 위에 가깝게)
    const maint = this.registry.get('maintenance') as MaintenanceMessage | undefined;
    if (maint?.at && maint.at > Date.now()) {
      const text =
        isTouchDevice() && maint.text.length > 12 ? `${maint.text.slice(0, 11)}…` : maint.text;
      parts.push(`※ 점검까지 ${countdownText(maint.at - Date.now())}${text ? ` · ${text}` : ''}`);
    }
    // 내 섬: 섬 별점 "✦ 섬 별점 ★★☆☆☆ 28점 · 다음 별까지 42점"
    const isl = this.registry.get('islandStars') as
      { stars: number; points: number; next: number | null } | null | undefined;
    if (isl)
      parts.push(
        `✦ 섬 별점 ${starText(isl.stars)} ${isl.points}점${isl.next !== null ? ` · 다음 별까지 ${isl.next - isl.points}점` : ''}`,
      );
    // 집 안: 집 온기 "✦ 집 온기 ◆◆◆◇◇ 아늑한 집" — 점수 숫자는 두지 않음 (숙제가 되지 않게), 누르면 자세히
    const warmth = this.registry.get('houseWarmth') as HudWarmth | null | undefined;
    // 누를 수 있는 곳은 그 한 줄만 (나머지 정보 글 아래의 월드 클릭은 그대로)
    this.warmthRow = warmth ? parts.join('\n').split('\n').length - (parts.length ? 0 : 1) : -1;
    if (warmth) parts.push(warmthLine(warmth.level, warmth.name, isTouchDevice()));
    if (!!warmth !== (this.lines.input?.enabled ?? false)) {
      if (warmth)
        this.lines.setInteractive({
          hitArea: this.warmthHit,
          hitAreaCallback: Phaser.Geom.Rectangle.Contains,
          useHandCursor: true,
        });
      else this.lines.disableInteractive();
    }
    // 처음 온 사람 안내: "✦ 첫 걸음 2/5 · 다음: …" (ui/firstSteps.ts)
    const first = this.registry.get('firstStepsLine') as string | null | undefined;
    if (first) parts.push(first);
    // 마을 낚시 대회 날: "🎣 마을 낚시 대회 · 나 87.4점 (2등/5명) · 1등 ○○ 92.1점" (shared derby.ts)
    const derby = this.registry.get('derby') as (DerbyMessage & { me?: string }) | undefined;
    if (derby?.day && clock) {
      const hour = toGameTime(Date.now() + clock.clockOffsetMs, clock.worldEpochMs).hour;
      const line = derbyHudLine({
        day: derby.day,
        hour,
        entries: derby.entries,
        me: derby.me,
        touch: isTouchDevice(),
      });
      if (line) parts.push(line);
    }
    // 황금섬: 머무는 중이면 남은 시간, 내 섬에 워프가 열려 있으면 닫히기까지
    const goldenUntil = Number(this.registry.get('goldenUntil') ?? 0);
    if (goldenUntil > Date.now())
      parts.push(`✦ 황금섬 · 남은 ${mmss(goldenUntil - Date.now())} (선착장 E: 돌아가기)`);
    const warpUntil = Number(this.registry.get('goldenWarpUntil') ?? 0);
    if (warpUntil > Date.now())
      parts.push(`✦ 황금 워프가 열렸어요 · 닫히기까지 ${mmss(warpUntil - Date.now())}`);
    // 마을 축제: "✿ 봄 축제 · 남은 5시간" (예정이면 "시작까지")
    const fest = (this.registry.get('festival') as FestivalMessage | undefined)?.festival;
    if (fest && fest.endsAt > Date.now()) {
      const name =
        isTouchDevice() && fest.name.length > 10 ? `${fest.name.slice(0, 9)}…` : fest.name;
      parts.push(
        fest.startsAt > Date.now()
          ? `✿ ${name} · 시작까지 ${remainText(fest.startsAt - Date.now())}`
          : `✿ ${name} · 남은 ${remainText(fest.endsAt - Date.now())} (게시판에서 출품)`,
      );
    }
    // 운영자 이벤트 (행운·XP 배수): "✦ 주말 행운 축제 · 행운 ×2 · 남은 1일 3시간"
    const ev = this.registry.get('event') as EventMessage | undefined;
    // 이벤트 시각은 실제 시각 (게임 시계는 운영자가 앞당길 수 있어서 쓰지 않음)
    const serverNow = Date.now();
    for (const e of ev?.events ?? [])
      if (e.endsAt > serverNow) {
        // 휴대폰 폭에 맞게 두 줄: 이름·남은 시간 / 효과
        const name = isTouchDevice() && e.name.length > 10 ? `${e.name.slice(0, 9)}…` : e.name;
        parts.push(`✦ ${name} · 남은 ${remainText(e.endsAt - serverNow)}`);
        parts.push(
          `   ${[
            e.luck > 1 ? `행운 ${multText(e.luck)}` : '',
            e.xp > 1 ? `XP ${multText(e.xp)}` : '',
          ]
            .filter(Boolean)
            .join(' · ')}`,
        );
      }
    // 매 프레임 부르지만 글·색이 바뀔 때만 다시 그림 (Phaser 3.90 setColor는 같은 색이어도 텍스처를 새로 올림)
    const text = parts.join('\n');
    if (text !== this.shownLines) {
      this.shownLines = text;
      this.lines.setText(text);
    }
    if (this.warmthRow >= 0) {
      // 줄바꿈 없는 글이라 줄 높이 = 글 높이 / 줄 수 (글 안쪽 좌표)
      const rowH = this.lines.height / text.split('\n').length;
      this.warmthHit.setTo(0, this.warmthRow * rowH, this.lines.width, rowH);
    }
    if (status.color !== this.shownColor) {
      this.shownColor = status.color;
      this.lines.setColor(status.color);
    }
    // 모르는 날씨면 이전 아이콘이 남지 않게 숨김
    const icon = world && Object.hasOwn(UI, world.weather) ? UI[world.weather as Weather] : null;
    if (this.weatherIcon.visible !== (icon !== null)) this.weatherIcon.setVisible(icon !== null);
    if (icon !== null) {
      if (icon !== this.shownIcon) {
        this.shownIcon = icon;
        this.weatherIcon.setFrame(icon);
      }
      const ix = this.lines.x + this.lines.width + 4 * this.zoom;
      if (this.weatherIcon.x !== ix || this.weatherIcon.y !== this.lines.y)
        this.weatherIcon.setPosition(ix, this.lines.y);
    }
    // 하루 시계는 날씨 아이콘 오른쪽 (아이콘이 없으면 글 바로 오른쪽).
    // 휴대폰은 글 폭이 좁아서 아이콘 밑에 (글 줄이 더 갈리지 않게)
    const iconOn = this.weatherIcon.visible;
    const below = isTouchDevice() && iconOn;
    const dx = below
      ? this.weatherIcon.x
      : iconOn
        ? this.weatherIcon.x + this.weatherIcon.displayWidth + 3 * this.zoom
        : this.lines.x + this.lines.width + 4 * this.zoom;
    const dy = below ? this.weatherIcon.y + 18 * this.zoom : this.lines.y + this.zoom;
    if (this.dial.x !== dx || this.dial.y !== dy) this.dial.setPosition(dx, dy);
    // 지도는 판을 놓은 뒤에 (판 아래 끝을 피해서)
    this.layoutPlate();
    this.layoutMinimap();
    this.sampleFps();
    if (this.fps.visible) {
      const low = Math.min(...this.fpsHistory);
      this.fps.setText(
        `${Math.round(this.game.loop.actualFps)} fps · 최근 10초 최저 ${Number.isFinite(low) ? low : '-'}`,
      );
      // 정보 상자 바로 아래 (오른쪽 위는 의견·로그아웃 버튼 자리)
      this.fps.setPosition(this.lines.x, this.hudBottom() + 4);
    }
  }

  /** 하루 시계를 새 텍스처로 구워 dial에 붙이고 이전 텍스처는 지움 (같은 키를 덮어쓰면 WebGL에 안 올라가는 일이 있어서) */
  private bakeDial(hour: number, minute: number) {
    drawDial(this.dialPen, dialState(hour, minute), this.zoom);
    const old = this.dialTex;
    this.dialTex = `hud_dial_${++dialSeq}`;
    this.dialPen.generateTexture(this.dialTex, DIAL_W * this.zoom, DIAL_H * this.zoom);
    this.dial.setTexture(this.dialTex);
    if (old && this.textures.exists(old)) this.textures.remove(old);
  }

  private sampleFps() {
    const now = performance.now();
    if (now - this.fpsSampleAt < 1000) return;
    this.fpsSampleAt = now;
    this.fpsHistory.push(Math.round(this.game.loop.actualFps));
    if (this.fpsHistory.length > 10) this.fpsHistory.shift();
  }

  private toast(n: HudNotice) {
    const plan = toastPlan(n);
    // 같은 글이 떠 있으면 그것을 지우고 새로 (같은 알림이 두 줄로 쌓이지 않게)
    for (const t of this.toasts.filter((t) => t.text === plan.text)) this.dropToast(t);
    const color =
      n.kind === 'error'
        ? COLOR.error
        : n.kind === 'harvest'
          ? COLOR.harvest
          : n.kind === 'social'
            ? COLOR.social
            : n.kind === 'town'
              ? COLOR.town
              : COLOR.text;
    const z = this.zoom;
    const text = this.add
      .text(0, 0, plan.text, {
        fontFamily: this.fontFamily(),
        color,
        fontSize: `${this.fontSize()}px`,
        align: 'center',
        // 긴 안내는 화면 폭 안에서 줄을 바꿈
        wordWrap: { width: this.toastWidth(), useAdvancedWrap: true },
      })
      .setOrigin(0.5, 1)
      // 지도·HUD 글보다 위
      .setDepth(10)
      .setShadow(1, 1, '#000', 0)
      .setBackgroundColor('#1b2430cc')
      .setPadding(6 * z, 3 * z, 6 * z, 3 * z);
    this.toasts.push(text);
    // 한꺼번에 여러 개 오면 새것만 (06시 알림 셋이 쌓여 화면을 덮던 것)
    while (this.toasts.length > MAX_TOASTS) this.dropToast(this.toasts[0]!);
    this.layoutToasts();
    this.tweens.add({
      targets: text,
      alpha: 0,
      delay: plan.ms,
      duration: 400,
      onComplete: () => this.dropToast(text),
    });
  }

  private dropToast(t: Phaser.GameObjects.Text) {
    if (!this.toasts.includes(t)) return;
    this.toasts = this.toasts.filter((x) => x !== t);
    this.tweens.killTweensOf(t);
    t.destroy();
    this.layoutToasts();
  }

  /** 알림 한 줄 최대 폭: 화면 폭에서 양옆 여백, 너무 길지 않게 글자 40자쯤 */
  private toastWidth() {
    return Math.min(this.scale.width - 48, this.fontSize() * 40);
  }

  /**
   * 2·3배 화면 15px, 4배(1080p 전체 화면) 이상 30px (도트 폰트가 선명한 15px 배수).
   * 글자 크게: 시스템 한글 글꼴로 1.25배 (19·38px)
   */
  private fontSize() {
    const base = PIXEL_SIZE * (this.zoom >= 4 ? 2 : 1);
    return textSize.large ? Math.round(base * 1.25) : base;
  }

  private fontFamily() {
    return textSize.large ? WORLD_FONT : FONT;
  }

  /** 정보 판 틀 그림 배율 (화면 배율에 맞춘 정수 — 2배 화면이면 6칸 모서리가 12px, 창 CSS와 같음) */
  private plateScale() {
    return Math.max(1, Math.round(this.zoom));
  }

  /**
   * 정보 판을 글·날씨 아이콘·하루 시계 둘레에 (크기가 바뀔 때만). 나무 틀의 불투명한 테(PLATE_RIM칸)는
   * 모두 내용 바깥 — 글은 안쪽 여백(padding)만큼 들어가 있으니 그 여백 위에는 걸쳐도 됨
   */
  private layoutPlate() {
    const l = this.lines;
    if (!this.plate) return;
    const s = this.plateScale();
    const rim = (PLATE_RIM + 1) * s;
    const padX = l.padding.left ?? 0;
    const padY = l.padding.top ?? 0;
    // 글자가 시작하는 곳에서 테 두께만큼 바깥이 틀의 바깥 끝
    const x0 = l.x + padX - rim;
    const y0 = l.y + padY - rim;
    let x1 = l.x + l.width - padX + rim;
    let y1 = l.y + l.height - padY + rim;
    if (this.weatherIcon.visible) {
      x1 = Math.max(x1, this.weatherIcon.x + this.weatherIcon.displayWidth + rim);
      y1 = Math.max(y1, this.weatherIcon.y + this.weatherIcon.displayHeight + rim);
    }
    if (this.dial.visible) {
      x1 = Math.max(x1, this.dial.x + this.dial.displayWidth + rim);
      y1 = Math.max(y1, this.dial.y + this.dial.displayHeight + rim);
    }
    const key = `${x0},${y0},${x1},${y1},${s},${l.visible}`;
    if (key === this.plateKey) return;
    this.plateKey = key;
    this.plateBottom = y1;
    this.plateRight = x1;
    this.plateBg
      .setPosition(x0 + 2 * s, y0 + 2 * s)
      .setSize(x1 - x0 - 4 * s, y1 - y0 - 4 * s)
      .setVisible(l.visible);
    this.plate
      .setScale(s)
      .setPosition(x0, y0)
      .setSize(Math.ceil((x1 - x0) / s), Math.ceil((y1 - y0) / s))
      .setVisible(l.visible);
  }

  /** 화면 끝(안전 영역)에서 글자가 시작하는 곳까지 판이 차지하는 폭: 2px 여백 + 테 두께 */
  private plateInset() {
    return this.plate ? 2 + (PLATE_RIM + 1) * this.plateScale() : 0;
  }

  /** HUD 정보(판 포함) 아래 끝 */
  private hudBottom() {
    return Math.max(this.lines.y + this.lines.height, this.plate ? this.plateBottom : 0);
  }

  private layout() {
    const { width, height } = this.scale;
    this.zoom = gameZoom(width, height, VIEW_WIDTH, VIEW_HEIGHT);
    const z = this.zoom;
    const size = this.fontSize();
    const pad = Math.round(size / 2);
    this.safe = safeInsets();
    this.ambience.layout(width, height, z);
    this.lines
      .setFontFamily(this.fontFamily())
      .setFontSize(size)
      .setPadding(pad, pad / 2, pad, pad / 2)
      // 아이폰 노치 자리를 피해서. 나무 판이 있으면 판의 바깥 끝이 화면 안(2px 여백)에 들어가게 조금 더 안쪽으로
      .setPosition(
        this.safe.left + Math.max(pad, this.plateInset() - pad),
        this.safe.top + Math.max(pad, this.plateInset() - Math.round(pad / 2)),
      )
      // 휴대폰: 오른쪽 위 의견·로그아웃 버튼(약 110px) 밑으로 글이 들어가지 않게 줄을 바꿈
      // (큰 글씨에서 "이 맵에 N명" 줄이 버튼 아래로 깔리던 것). 날씨 아이콘·하루 시계(휴대폰은 아이콘 밑) 자리도 남김
      .setWordWrapWidth(
        isTouchDevice()
          ? Math.max(120, width - this.safe.left - this.safe.right - pad * 3 - 110 - 26 * z)
          : null,
        true,
      );
    this.weatherIcon.setScale(z);
    this.fps.setFontFamily(this.fontFamily()).setFontSize(size).setOrigin(0, 0);

    this.layoutToasts();
    this.layoutMinimap();
  }

  /** 지도 자리: 화면 크기·안전 영역·HUD 글 아래 끝 (글 줄 수가 바뀌면 update에서도) */
  private layoutMinimap() {
    const { width, height } = this.scale;
    this.minimap.layout({
      width,
      height,
      safe: this.safe,
      zoom: this.zoom,
      hudBottom: this.hudBottom(),
      // 날씨 아이콘은 글 오른쪽에 붙어 있음
      hudRight: Math.max(
        this.lines.x + this.lines.width,
        this.plate ? this.plateRight : 0,
        this.weatherIcon.visible ? this.weatherIcon.x + this.weatherIcon.displayWidth : 0,
        this.dial.visible ? this.dial.x + DIAL_W * this.zoom : 0,
      ),
    });
  }

  private layoutToasts() {
    const { width, height } = this.scale;
    const size = this.fontSize();
    const chat = document.querySelector<HTMLElement>('.chat-root');
    // 채팅 줄이 늘어 채팅창이 커지면 알림을 다시 그 위로 (첫눈 안내가 채팅 줄을 덮던 것)
    if (chat && !this.chatWatch && typeof ResizeObserver !== 'undefined') {
      this.chatWatch = new ResizeObserver(() => this.layoutToasts());
      this.chatWatch.observe(chat);
    }
    const r = chat?.getBoundingClientRect();
    // 접혀 있으면(휴대폰 가로) 크기가 0이라 쓰지 않음
    const chatTop = r && r.height > 0 ? Math.round(r.top) - 8 : height;
    const touch = isTouchDevice();
    const portrait = touch && height > 520;
    // 휴대폰은 아래쪽에 툴바·채팅·조작 버튼이 있어서 화면 가운데쯤에, 채팅창보다 위
    // PC: 아래 채팅 칸 바로 위 (좁은 창에서는 채팅·툴바가 높아서 130px 위로는 가려짐)
    // 휴대폰 세로에서 작은 지도가 조이스틱 위에 있으면 그 위까지 (넓은 알림이 지도를 가리던 것)
    const mapTop = portrait ? this.minimap.lowTop(height) : null;
    const bottom = touch
      ? Math.min(Math.round(height * 0.45), chatTop, mapTop === null ? height : mapTop - 8)
      : Math.min(height - 130 - this.safe.bottom, chatTop);
    for (const t of this.toasts) t.setFontSize(size).setWordWrapWidth(this.toastWidth(), true);
    const { ys, keep } = stackToasts(
      this.toasts.map((t) => t.height),
      {
        bottom,
        // 휴대폰 세로: 오른쪽 위 단추 줄(의견·로그아웃·소리·도움말·전체 화면, 약 230px) 아래에서만
        // (위로 쌓인 알림의 오른쪽 끝이 단추에 가려 잘리던 것). 가로: 위쪽 단추 줄 아래
        minTop: Math.round((portrait ? 240 : touch ? 44 : 8) + this.safe.top),
        // 휴대폰 세로: 조작 버튼(아래 약 410px) 위까지
        maxBottom: portrait
          ? mapTop === null
            ? Math.max(bottom, height - 414 - this.safe.bottom)
            : bottom
          : height - 8,
        gap: 2 * this.zoom,
      },
    );
    // 자리가 모자라 넘친 오래된 알림은 뺌
    const extra = this.toasts.length - keep;
    for (const t of this.toasts.slice(0, extra)) {
      this.tweens.killTweensOf(t);
      t.destroy();
    }
    this.toasts = this.toasts.slice(extra);
    this.toasts.forEach((t, i) => t.setPosition(width / 2, ys[i + extra]!));
  }
}
