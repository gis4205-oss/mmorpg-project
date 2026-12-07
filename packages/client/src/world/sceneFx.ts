// 장면 효과: 월드 카메라 후처리 셰이더 한 장 (그림 같은 깊이·빛).
// - 화면 위아래 흐림 (가운데 띠는 또렷 — 작은 모형을 들여다보는 느낌), 띠 가운데는 내 캐릭터 높이
// - 불빛 번짐 (불 켜진 창·등불·불 — 밝고 따뜻한 색 픽셀만 번짐)
// - 채도·대비·색 곱 (시간대 색감, world/sceneGrade.ts), 가장자리 어둡게
// HUD는 다른 장면(카메라)이라 흐려지지 않음. 밤 어둠·불빛 웅덩이(ambience.ts)는 HUD 장면이 이 위에 덮음.
// WebGL이 아니면(캔버스 렌더러) 아무것도 하지 않음.
import Phaser from 'phaser';
import { NO_GRADE, type Grade } from './sceneGrade.ts';

const KEY = 'SceneGrade';

/** 흐림 반지름 (월드 px — 화면 배율을 곱함). 가장 흐린 곳(화면 맨 위·아래)에서 */
const TILT_WORLD_PX = 2;
/** 번짐 반지름 (월드 px) */
const BLOOM_WORLD_PX = 2.5;

const FRAG = `
precision mediump float;
uniform sampler2D uMainSampler;
varying vec2 outTexCoord;
uniform vec2 uRes;
uniform float uTiltPx;
uniform float uFocusY;
uniform float uBloom;
uniform float uBloomPx;
uniform float uSat;
uniform float uContrast;
uniform vec3 uMul;
uniform float uVig;

const float GOLD = 2.39996323;
const float N = 12.0;

void main() {
  vec2 uv = outTexCoord;
  vec4 src = texture2D(uMainSampler, uv);
  vec3 base = src.rgb;
  vec3 col = base;
  // 맵 밖 여백(집 안이 화면보다 작을 때)은 투명 — 흐림이 섞은 만큼만 덮음 (아래 a)
  float a = src.a;
  // 위에서부터 0~1 (렌더 타깃은 아래가 0)
  float top = 1.0 - uv.y;
  if (uTiltPx > 0.0) {
    float r = uTiltPx * smoothstep(0.14, 0.5, abs(top - uFocusY));
    if (r > 0.5) {
      vec4 acc = src;
      for (float i = 0.0; i < N; i += 1.0) {
        float t = i * GOLD;
        float rr = r * sqrt((i + 0.5) / N);
        acc += texture2D(uMainSampler, uv + vec2(cos(t), sin(t)) * rr / uRes);
      }
      acc /= N + 1.0;
      col = acc.rgb;
      a = acc.a;
    }
  }
  if (uBloom > 0.0) {
    vec3 glow = vec3(0.0);
    for (float i = 0.0; i < N; i += 1.0) {
      float t = i * GOLD + 0.7;
      float rr = uBloomPx * sqrt((i + 0.5) / N);
      vec3 s = texture2D(uMainSampler, uv + vec2(cos(t), sin(t)) * rr / uRes).rgb;
      // 밝고 따뜻한 색(등불·창·불)만: 밝은 돌길·흰 벽은 번지지 않게
      float l = max(s.r, max(s.g, s.b));
      glow += s * smoothstep(0.8, 1.0, l) * smoothstep(0.15, 0.35, s.r - s.b);
    }
    col += glow / N * uBloom;
  }
  float luma = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(luma), col, uSat);
  col = (col - 0.5) * uContrast + 0.5;
  col *= uMul;
  vec2 v = (uv - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  col *= 1.0 - uVig * smoothstep(0.45, 1.05, length(v));
  // 렌더 타깃 색은 알파를 곱해 둔 값 (보통 섞기 ONE, ONE_MINUS_SRC_ALPHA) — 투명한 곳은 그대로 투명하게
  gl_FragColor = vec4(clamp(col, 0.0, 1.0) * min(a, 1.0), a);
}
`;

class SceneGradePipeline extends Phaser.Renderer.WebGL.Pipelines.PostFXPipeline {
  grade: Grade = NO_GRADE;
  zoom = 1;
  focusY = 0.5;
  /** 한 번이라도 그렸는지 (렌더 타깃이 생김 — 그 뒤로는 꺼도 다시 켤 때 검은 프레임이 없음) */
  drawn = false;

  constructor(game: Phaser.Game) {
    super({ game, name: KEY, fragShader: FRAG });
  }

  override onPreRender() {
    const g = this.grade;
    this.set2f('uRes', this.renderer.width, this.renderer.height);
    this.set1f('uTiltPx', g.tilt * TILT_WORLD_PX * this.zoom);
    this.set1f('uFocusY', this.focusY);
    this.set1f('uBloom', g.bloom);
    this.set1f('uBloomPx', BLOOM_WORLD_PX * this.zoom);
    this.set1f('uSat', g.sat);
    this.set1f('uContrast', g.contrast);
    this.set3f('uMul', g.r, g.g, g.b);
    this.set1f('uVig', g.vignette);
  }

  override onDraw(target: Phaser.Renderer.WebGL.RenderTarget) {
    // 보통 섞기로 그림: 지난 프레임 HUD의 밤 불빛 웅덩이(곱해 밝히기 — ambience.ts)가 남긴 섞기 상태 그대로면
    // 검은 화면에 곱해져 월드가 통째로 까매짐
    this.renderer.setBlendMode(Phaser.BlendModes.NORMAL, true);
    this.bindAndDraw(target);
    this.drawn = true;
  }
}

const isWebGL = (r: Phaser.Game['renderer']): r is Phaser.Renderer.WebGL.WebGLRenderer =>
  r instanceof Phaser.Renderer.WebGL.WebGLRenderer;

/**
 * 월드 장면에 하나 (맵마다 장면을 새로 만들면 함께 새로). HUD 장면이 매 프레임 apply(색감)을 부름.
 * 후처리는 장면을 만들 때 한 번만 붙이고 켜고 끄기만 함: 새로 붙인 첫 프레임은 렌더 타깃이 아직 없어
 * 월드가 한 번 까맣게 그려짐 (맵에 들어올 때는 카메라 fadeIn 뒤라 안 보임)
 */
export class SceneFx {
  private pipe: SceneGradePipeline | null = null;

  /** focus = 또렷하게 둘 월드 y (내 캐릭터 발) */
  constructor(
    private scene: Phaser.Scene,
    private focus: () => number | undefined,
  ) {
    const renderer = scene.game.renderer;
    if (!isWebGL(renderer)) return;
    // 같은 이름이면 두 번째부터는 무시됨
    renderer.pipelines.addPostPipeline(KEY, SceneGradePipeline);
    const cam = scene.cameras.main;
    cam.setPostPipeline(KEY);
    const got = cam.getPostPipeline(KEY);
    this.pipe = (Array.isArray(got) ? got[0] : got) as SceneGradePipeline | null;
    // 카메라를 없애도 Phaser는 후처리를 없애지 않음 → 맵을 옮길 때마다 렌더 타깃이 쌓이지 않게 직접 치움
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      if (this.pipe) cam.removePostPipeline(this.pipe);
      this.pipe = null;
    });
  }

  apply(grade: Grade) {
    const pipe = this.pipe;
    if (!pipe) return;
    // 끔: 후처리를 건너뜀 (화면 전체를 다시 그리는 비용도 없음). 단 처음 한 번은 그대로 그려 둠 —
    // 렌더 타깃이 없는 채로 나중에 켜면 그 프레임 월드가 까매짐 (처음 프레임은 맵 들어올 때 fadeIn에 가려짐)
    pipe.grade = grade;
    pipe.active = grade !== NO_GRADE || !pipe.drawn;
    if (grade === NO_GRADE) return;
    const cam = this.scene.cameras.main;
    pipe.zoom = cam.zoom;
    const y = this.focus();
    const view = cam.worldView;
    pipe.focusY =
      y === undefined || view.height <= 0
        ? 0.5
        : Phaser.Math.Clamp((y - view.y) / view.height, 0.2, 0.8);
  }
}
