"use client";

// 새해 스노우볼의 불꽃놀이. 눈(Snow.tsx) 대신 그립니다. (차명근, 화려한 빛줄기 · 떠다니는 스파클: 이민정)
//  - 평소: 2~3.5초에 한 번쯤 유리 안 위쪽에서 불꽃이 터집니다 (가끔 두 발이 함께).
//  - 불꽃: 사방으로 뻗는 빛줄기(꼬리가 남는 띠, 굵기가 줄기마다 다름)와 그 끝의 밝은 불티. 한 발 안에 금 · 분홍 · 하늘 · 연보라 · 민트가 섞이고,
//    터지는 순간 가운데가 번쩍입니다.
//  - 스파클: 다 탄 불꽃의 일부가 작은 스파클이 되어, 유리 안 물속처럼 천천히 떠다니며 은은하게 반짝이다 사라집니다.
//  - 흔들면(불꽃놀이 버튼 · 기기 흔들기): 여러 곳에서 불꽃이 연달아 터지고, 둘레의 스파클이 불꽃 바람에 밀려 퍼집니다 (물은 약하게만 휘저음).
//  - 물의 움직임은 크리스마스 눈(Snow.tsx)과 같습니다: 스노우볼을 돌리면 물이 늦게 따라 돌고, 빠르게 드래그하면 휘저어지고,
//    바닥에 내려앉은 스파클은 세게 흔들면 다시 떠오릅니다. 유리 안에는 늘 스파클이 조금(AMBIENT) 떠 있습니다.
//  - 움직임 줄이기(prefers-reduced-motion): 불꽃 없이 스파클만 조용히 떠다닙니다.
// 입자는 정해진 개수(COUNT)를 돌려 쓰므로, 오래 켜 두거나 계속 흔들어도 늘어나지 않습니다.
// 좌표는 스노우볼 모델과 같습니다 (유리 구의 가운데가 원점, 반지름 1).

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { MODEL } from "./SnowGlobeModel";

const COUNT = 3200; // 불꽃 · 떠다니는 스파클을 합친 입자 수 (돌려 씀)
const R = MODEL.glassRadius * 0.92; // 입자가 닿는 유리 안쪽 면
// 마당: 가운데가 살짝 솟은 언덕 (Snow.tsx 의 눈 바닥과 같은 모양). r2 = 가운데에서 떨어진 거리의 제곱
const groundAt = (r2: number) => -0.335 - 0.085 * r2;
const TRAIL = 0.5; // 빛줄기 꼬리에 남는 시간(초): 이만큼 지나온 길이 곡선으로 남음
const SPARK_DRAG = 1.15; // 불티의 공기 저항 (작을수록 멀리 퍼지고 오래 날아감)
const SPARK_GRAVITY = 0.32; // 불티가 아래로 휘어 떨어지는 세기

const DEAD = 0;
const SPARK = 1; // 터져 나가는 불꽃 (빛줄기)
const DUST = 2; // 떠다니는 스파클
const SETTLED = 3; // 마당에 앉아 옅어지는 중
const FLASH = 4; // 터지는 순간 가운데의 번쩍임

// 불꽃 색: 금색이 중심이고, 파스텔 분홍 · 하늘 · 연보라 · 민트 · 살구가 섞입니다 (참고 사진처럼)
const GOLD = new THREE.Color("#ffcf6b");
const PALETTE = ["#ffcf6b", "#ff6fb4", "#4fd6ff", "#a47cff", "#5eeeb0", "#ff9a5c"].map((hex) => new THREE.Color(hex));

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const VERTEX = /* glsl */ `
  uniform float uScale;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float modelScale = length(modelMatrix[0].xyz);
    gl_PointSize = max(aSize * modelScale * uScale * projectionMatrix[1][1] / -mv.z, 1.5);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0 || vAlpha < 0.01) discard;
    // 가운데가 밝고 가장자리로 부드럽게 번지는 빛 알갱이 + 십자로 반짝이는 빛살
    vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
    float cross = max(1.0 - smoothstep(0.0, 0.12, p.x), 1.0 - smoothstep(0.0, 0.12, p.y)) * (1.0 - d);
    float glow = pow(1.0 - d, 2.4) + 0.5 * (1.0 - smoothstep(0.0, 0.22, d)) + 0.35 * cross;
    gl_FragColor = vec4(vColor * 1.15, min(glow * vAlpha, 1.0));
  }
`;

// 빛줄기 띠: 불티마다 지나온 길을 곡선 띠로 그립니다 (불꽃 하나 = 띠 하나, 여러 개를 한 번에 그림).
// 지나온 길은 지금 자리 · 속도에서 거꾸로 거슬러 계산합니다: 공기 저항으로 예전엔 더 빨랐고, 중력 때문에 아래로 휘는 곡선.
// 굵기(iWidth)는 줄기마다 다르고, 꼬리로 갈수록 가늘고 옅어집니다. 브라우저의 선은 1픽셀로만 그려져서 직접 그립니다
const RIBBON_SEGMENTS = 8;
const RIBBON_VERTEX = /* glsl */ `
  uniform float uScale;
  uniform vec2 uResolution;
  uniform float uTrail;   // 꼬리에 남는 시간(초)
  uniform float uDrag;
  uniform float uGravity;
  attribute float aT;     // 0 머리 ~ 1 꼬리 끝
  attribute float aSide;  // -1 · 1 띠의 양쪽
  attribute vec3 iHead;
  attribute vec3 iVel;
  attribute float iWidth;
  attribute float iLength; // 0 ~ 1: 막 터진 불꽃은 아직 지나온 길이 짧아 꼬리도 짧음
  attribute vec4 iColor;
  varying vec4 vColor;
  varying float vSide;

  // 머리에서 tau 초 전의 자리: 예전엔 더 빨랐고(공기 저항), 중력으로 휘어 온 길
  vec3 past(float tau) {
    float k = (exp(uDrag * tau) - 1.0) / uDrag;
    return iHead - iVel * k - vec3(0.0, 0.5 * uGravity * tau * tau, 0.0);
  }

  void main() {
    float tau = aT * uTrail * iLength;
    vec4 here = projectionMatrix * modelViewMatrix * vec4(past(tau), 1.0);
    vec4 older = projectionMatrix * modelViewMatrix * vec4(past(tau + 0.02), 1.0);
    vec2 along = (here.xy / here.w - older.xy / older.w) * uResolution;
    vec2 normal = length(along) > 0.0001 ? normalize(vec2(-along.y, along.x)) : vec2(0.0, 1.0);
    float modelScale = length(modelMatrix[0].xyz);
    float pixels = max(iWidth * modelScale * uScale * projectionMatrix[1][1] / here.w, 0.8) * mix(1.0, 0.25, aT);
    here.xy += normal * aSide * pixels / uResolution * here.w;
    gl_Position = here;
    vColor = vec4(iColor.rgb, iColor.a * pow(1.0 - aT, 1.4));
    vSide = aSide;
  }
`;

const RIBBON_FRAGMENT = /* glsl */ `
  varying vec4 vColor;
  varying float vSide;

  void main() {
    if (vColor.a < 0.01) discard;
    // 띠의 가운데가 밝고 양쪽 가장자리로 부드럽게
    float edge = 1.0 - vSide * vSide;
    gl_FragColor = vec4(vColor.rgb * 1.2, vColor.a * edge);
  }
`;

type Props = {
  shakeSignal: number;
  reducedMotion: boolean;
  takeDragKick?: () => number; // 빠르게 드래그하면 물이 휘저어져 스파클이 날립니다
};

// 물의 움직임 (Snow.tsx 의 눈과 같은 물): 소용돌이의 촘촘함, 가만히 있을 때도 남은 약한 소용돌이
const EDDY = 5.2;
const EDDY_REST = 0.02;
// 늘 유리 안에 떠 있는 스파클 수 (모자라면 조금씩 새로 생김. 진짜 스노우볼처럼 흔들 거리가 늘 있게)
const AMBIENT = 340;

export default function Fireworks({ shakeSignal, reducedMotion, takeDragKick }: Props) {
  const root = useRef<THREE.Group>(null);
  const geometry = useRef<THREE.BufferGeometry>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const ribbon = useRef<THREE.InstancedBufferGeometry>(null);
  const ribbonMaterial = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uScale: { value: 400 } }), []);
  const ribbonUniforms = useMemo(
    () => ({
      uScale: { value: 400 },
      uResolution: { value: new THREE.Vector2(800, 800) },
      uTrail: { value: TRAIL },
      uDrag: { value: SPARK_DRAG },
      uGravity: { value: SPARK_GRAVITY },
    }),
    [],
  );

  const state = useRef({
    pos: new Float32Array(COUNT * 3),
    vel: new Float32Array(COUNT * 3),
    color: new Float32Array(COUNT * 3),
    size: new Float32Array(COUNT),
    alpha: new Float32Array(COUNT),
    life: new Float32Array(COUNT), // 남은 시간(초)
    span: new Float32Array(COUNT), // 처음 주어진 시간(초)
    seed: new Float32Array(COUNT),
    mode: new Uint8Array(COUNT),
    toDust: new Uint8Array(COUNT), // 불꽃이 다 타면 스파클로 남을지
    wake: new Float32Array(COUNT), // 바닥에 앉은 스파클이 이 세기보다 세게 흔들리면 다시 떠오름
    width: new Float32Array(COUNT), // 빛줄기 띠의 굵기
    // 빛줄기 띠: 입자마다 머리 자리 · 속도 · 굵기 · 색(RGBA, 투명도 0 이면 그리지 않음)
    ribbonHead: new Float32Array(COUNT * 3),
    ribbonVel: new Float32Array(COUNT * 3),
    ribbonWidth: new Float32Array(COUNT),
    ribbonLength: new Float32Array(COUNT),
    ribbonColor: new Float32Array(COUNT * 4),
    cursor: 0, // 다음에 쓸 입자 (끝까지 쓰면 가장 오래된 것부터 다시 씁니다)
    nextBurst: 1.0, // 다음 평소 불꽃까지 남은 시간
    queue: [] as number[], // 흔들었을 때 연달아 터질 불꽃들의 남은 시간
    drizzle: 0, // 다음 스파클까지 남은 시간 (늘 떠 있는 스파클 채우기 · 움직임 줄이기)
    time: 0,
    reduced: reducedMotion,
    // 유리 안 물의 상태 (Snow.tsx 와 같음)
    energy: 0, // 흔들림 세기 (0~1). 바닥의 스파클을 띄움. 금방 잦아듦
    stir: 0, // 물이 휘저어진 정도 (0~1). 소용돌이의 세기. 천천히 잦아듦
    tumble: 0, // 물이 위아래로 뒤집히는 빠르기
    tumbleAngle: 0, // 뒤집히는 방향
    waterSpin: 0, // 물이 도는 빠르기
    lastRot: Number.NaN, // 직전 프레임의 스노우볼 각도
  });

  useEffect(() => {
    const geo = geometry.current;
    const trail = ribbon.current;
    if (!geo || !trail) return;
    const s = state.current;
    for (const [name, array, itemSize] of [
      ["position", s.pos, 3],
      ["aColor", s.color, 3],
      ["aSize", s.size, 1],
      ["aAlpha", s.alpha, 1],
    ] as const) {
      const attribute = new THREE.BufferAttribute(array, itemSize);
      attribute.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, attribute);
    }
    // 빛줄기 띠: 띠 하나의 모양(머리 → 꼬리 RIBBON_SEGMENTS 마디, 양쪽)은 모두 같고, 불티마다 바뀌는 값만 따로 넘깁니다
    const points = (RIBBON_SEGMENTS + 1) * 2;
    const along = new Float32Array(points);
    const sides = new Float32Array(points);
    for (let n = 0; n <= RIBBON_SEGMENTS; n++) {
      along[n * 2] = along[n * 2 + 1] = n / RIBBON_SEGMENTS;
      sides[n * 2] = -1;
      sides[n * 2 + 1] = 1;
    }
    const faces: number[] = [];
    for (let n = 0; n < RIBBON_SEGMENTS; n++) {
      const v = n * 2;
      faces.push(v, v + 2, v + 1, v + 1, v + 2, v + 3);
    }
    trail.setAttribute("position", new THREE.BufferAttribute(new Float32Array(points * 3), 3)); // 쓰지 않지만 점 개수를 알려 줌
    trail.setAttribute("aT", new THREE.BufferAttribute(along, 1));
    trail.setAttribute("aSide", new THREE.BufferAttribute(sides, 1));
    trail.setIndex(faces);
    for (const [name, array, itemSize] of [
      ["iHead", s.ribbonHead, 3],
      ["iVel", s.ribbonVel, 3],
      ["iWidth", s.ribbonWidth, 1],
      ["iLength", s.ribbonLength, 1],
      ["iColor", s.ribbonColor, 4],
    ] as const) {
      const attribute = new THREE.InstancedBufferAttribute(array, itemSize);
      attribute.setUsage(THREE.DynamicDrawUsage);
      trail.setAttribute(name, attribute);
    }
    trail.instanceCount = COUNT;
  }, []);

  useEffect(() => {
    const s = state.current;
    s.reduced = reducedMotion;
    if (reducedMotion) {
      s.tumble = 0;
      s.waterSpin = 0;
      s.stir = 0;
    }
  }, [reducedMotion]);

  // 흔들기(불꽃놀이 버튼 · 기기 흔들기): 1.4초 동안 일고여덟 발이 연달아 터집니다.
  // 물을 통째로 뒤집지는 않고 약하게 휘젓기만 합니다 (눈처럼 뒤집히면 불꽃과 상관없이 스파클이 휙 돌아 어색함).
  // 스파클은 불꽃이 터질 때의 바람에 밀려 움직입니다 (아래 burst). 움직임 줄이기에서는 스파클만 한 번 흩뿌립니다
  useEffect(() => {
    if (shakeSignal <= 0) return;
    const s = state.current;
    if (s.reduced) {
      for (let n = 0; n < 110; n++) spawnDust(s, rand(-0.1, 0.75));
      return;
    }
    const shots = 6 + Math.floor(Math.random() * 3);
    s.queue = Array.from({ length: shots }, (_, n) => (n * 1.4) / shots + rand(0, 0.12));
    s.energy = Math.max(s.energy, 0.45);
    s.stir = Math.max(s.stir, 0.45);
  }, [shakeSignal]);

  useFrame((three, delta) => {
    const s = state.current;
    const geo = geometry.current;
    const trail = ribbon.current;
    const mat = material.current;
    const ribbonMat = ribbonMaterial.current;
    if (!geo || !mat || !trail || !ribbonMat || !geo.attributes.position || !trail.attributes.iHead) return;
    const dt = Math.min(delta, 0.05);
    s.time += dt;
    const reduced = s.reduced;

    // ── 물의 흐름 (Snow.tsx 와 같은 계산) ──
    const kick = takeDragKick ? takeDragKick() : 0;
    s.energy = Math.max(s.energy, kick * 0.55);
    const energy = s.energy;
    // 스노우볼이 돌면 안의 물은 한참 늦게 따라옵니다. 그 차이만큼 스파클이 휘돌고, 멈춘 뒤에도 물은 한동안 계속 돕니다
    const globe = root.current?.parent;
    const rotY = globe ? globe.rotation.y : 0;
    const turned = Number.isNaN(s.lastRot) || delta > 0.1 ? 0 : rotY - s.lastRot;
    s.lastRot = rotY;
    const globeSpin = reduced ? 0 : THREE.MathUtils.clamp(turned / Math.max(delta, 0.001), -7, 7);
    s.waterSpin += (globeSpin - s.waterSpin) * (1 - Math.exp(-dt / 2.6));
    const spin = reduced ? 0 : s.waterSpin - globeSpin;
    if (!reduced) s.stir = Math.max(s.stir, kick * 0.7, Math.min(1, Math.abs(spin) * 0.22));
    s.tumbleAngle += dt * 1.4;
    const axisX = Math.cos(s.tumbleAngle);
    const axisZ = Math.sin(s.tumbleAngle);
    const tumbleCos = Math.cos(s.tumble * dt);
    const tumbleSin = Math.sin(s.tumble * dt);
    const spinCos = Math.cos(spin * dt);
    const spinSin = Math.sin(spin * dt);
    const eddy = reduced ? 0 : EDDY_REST + 0.42 * Math.pow(s.stir, 1.5);
    const ripple = energy * 0.4;
    const pa = s.time * 0.23;
    const pb = s.time * 0.19 + 1.3;
    const pc = s.time * 0.17 + 2.1;

    // 늘 떠 있는 스파클: 모자라면 조금씩 채웁니다 (움직임 줄이기에서는 계속 조용히 흩뿌림)
    s.drizzle -= dt;
    if (s.drizzle <= 0) {
      let floating = 0;
      for (let i = 0; i < COUNT; i++) if (s.mode[i] === DUST || s.mode[i] === SETTLED) floating++;
      if (reduced || floating < AMBIENT) spawnDust(s, rand(-0.05, 0.75));
      s.drizzle = reduced ? rand(0.2, 0.4) : rand(0.02, 0.05);
    }

    if (reduced) {
      s.queue.length = 0;
    } else {
      s.nextBurst -= dt;
      if (s.nextBurst <= 0) {
        burst(s, 120, 0.65);
        if (Math.random() < 0.35) s.queue.push(rand(0.25, 0.6)); // 가끔 한 발 더
        s.nextBurst = rand(2, 3.5);
      }
      if (s.queue.length) {
        s.queue = s.queue.map((left) => left - dt);
        for (const left of s.queue) if (left <= 0) burst(s, 130, 0.7);
        s.queue = s.queue.filter((left) => left > 0);
        s.nextBurst = Math.max(s.nextBurst, 3); // 방금 많이 터졌으니 평소 불꽃은 잠시 쉽니다
      }
    }

    const { pos, vel, color, alpha, life, span, seed, mode, wake, width, ribbonHead, ribbonVel, ribbonWidth, ribbonLength, ribbonColor } = s;
    // 이 입자의 빛줄기 띠를 숨김 (네 점 모두 투명)
    const hide = (i: number) => {
      ribbonColor[i * 4 + 3] = 0;
    };
    for (let i = 0; i < COUNT; i++) {
      const x = i * 3;
      if (mode[i] === DEAD) {
        hide(i);
        continue;
      }
      // 바닥에 앉은 스파클: 세게 흔들리면 다시 떠올라 휘날립니다
      if (mode[i] === SETTLED && energy > wake[i]) {
        mode[i] = DUST;
        life[i] = span[i] = rand(6, 10);
        vel[x] = rand(-0.5, 0.5) * energy;
        vel[x + 1] = rand(0.4, 1.3) * energy;
        vel[x + 2] = rand(-0.5, 0.5) * energy;
      }
      life[i] -= dt;
      if (life[i] <= 0) {
        if (mode[i] === SPARK && s.toDust[i]) {
          // 불꽃이 식어 스파클이 됩니다: 제 색을 조금 밝게 남기고, 물속처럼 오래 떠다님
          mode[i] = DUST;
          life[i] = span[i] = rand(7, 12);
          color[x] = color[x] * 0.8 + 0.2;
          color[x + 1] = color[x + 1] * 0.8 + 0.2;
          color[x + 2] = color[x + 2] * 0.8 + 0.2;
          s.size[i] = sparkleSize();
        } else {
          mode[i] = DEAD;
          alpha[i] = 0;
          hide(i);
          continue;
        }
      }
      let drawTrail = false;
      if (mode[i] === FLASH) {
        // 번쩍임: 금방 커졌다가 사라짐
        const left = life[i] / span[i];
        alpha[i] = left * left;
        s.size[i] = 0.5 * (1.2 - left);
        hide(i);
        continue;
      }
      if (mode[i] === SPARK) {
        const drag = Math.exp(-SPARK_DRAG * dt);
        vel[x] *= drag;
        vel[x + 1] = vel[x + 1] * drag - SPARK_GRAVITY * dt;
        vel[x + 2] *= drag;
        // 곡선을 지나 거의 수직으로 떨어지기 시작하면 빨리 타서 사라짐 (비처럼 길게 흘러내리지 않게)
        const sideways = Math.hypot(vel[x], vel[x + 2]);
        const falling = vel[x + 1] < 0 ? THREE.MathUtils.clamp((-vel[x + 1] - sideways) / (-vel[x + 1] + 0.05), 0, 1) : 0;
        life[i] -= dt * 3 * falling;
        const left = Math.max(0, life[i]) / span[i];
        // 끝으로 갈수록 빠르게 반짝이며 사그라듦
        alpha[i] = Math.pow(left, 0.6) * (1 - 0.6 * falling) * (left < 0.35 ? 0.5 + 0.5 * Math.sin(s.time * 40 + seed[i]) : 1);
        drawTrail = true;
      } else if (mode[i] === DUST) {
        // 물과 함께 통째로 돕니다: 세로축으로 돌기, 위아래로 뒤집히기 (Snow.tsx 와 같음)
        const sx = pos[x] * spinCos + pos[x + 2] * spinSin;
        const sz = -pos[x] * spinSin + pos[x + 2] * spinCos;
        const sy = pos[x + 1];
        const along = (axisX * sx + axisZ * sz) * (1 - tumbleCos);
        pos[x] = sx * tumbleCos - axisZ * sy * tumbleSin + axisX * along;
        pos[x + 1] = sy * tumbleCos + (axisZ * sx - axisX * sz) * tumbleSin;
        pos[x + 2] = sz * tumbleCos + axisX * sy * tumbleSin + axisZ * along;
        const px0 = pos[x];
        const py0 = pos[x + 1];
        const pz0 = pos[x + 2];
        // 물속의 스파클처럼 살랑이며 아주 천천히 가라앉고, 소용돌이 · 흔들린 직후의 물살을 탑니다
        let ux = Math.sin(s.time * 0.6 + seed[i]) * 0.035;
        let uy = -0.03 + Math.sin(s.time * 0.45 + seed[i] * 2.3) * 0.02;
        let uz = Math.cos(s.time * 0.5 + seed[i] * 1.7) * 0.035;
        if (eddy > 0) {
          const ax = px0 * EDDY + pa;
          const ay = py0 * EDDY + pb;
          const az = pz0 * EDDY + pc;
          ux += eddy * (Math.sin(az) + Math.cos(ay));
          uy += eddy * (Math.sin(ax) + Math.cos(az));
          uz += eddy * (Math.sin(ay) + Math.cos(ax));
        }
        if (ripple > 0.01) {
          ux += ripple * Math.sin(s.time * 2.1 + seed[i]);
          uy += ripple * (0.45 + 0.7 * Math.sin(s.time * 1.7 + seed[i] * 2));
          uz += ripple * Math.sin(s.time * 2.4 + seed[i] * 3);
        }
        // 물은 유리를 뚫지 못하고 면을 따라 흐름: 유리 쪽으로 미는 흐름을 줄여 벽에 뭉치지 않게
        const far = Math.hypot(px0, py0, pz0);
        if (far > R * 0.7) {
          const toWall = (ux * px0 + uy * py0 + uz * pz0) / far;
          if (toWall > 0) {
            const near = Math.min(1, (far - R * 0.7) / (R * 0.26));
            ux -= (toWall * near * px0) / far;
            uy -= (toWall * near * py0) / far;
            uz -= (toWall * near * pz0) / far;
          }
        }
        const ease = 1 - Math.exp(-1.6 * dt);
        vel[x] += (ux - vel[x]) * ease;
        vel[x + 1] += (uy - vel[x + 1]) * ease;
        vel[x + 2] += (uz - vel[x + 2]) * ease;
        // 흔들리는 동안에는 사라지지 않고 계속 휘날림
        if (energy > 0.2) life[i] = Math.max(life[i], 2);
        const age = span[i] - life[i];
        const twinkle = Math.pow(0.5 + 0.5 * Math.sin(s.time * (1.6 + (seed[i] % 1.3)) + seed[i] * 4), 6);
        alpha[i] = Math.min(1, age * 1.5, life[i] * 0.6) * (0.42 + 0.58 * twinkle);
      } else {
        // 바닥에 앉은 스파클: 은은하게 남아 있다가 천천히 옅어짐 (그동안 흔들면 다시 떠오름)
        alpha[i] = Math.min(1, life[i] / 3) * (0.15 + 0.25 * Math.pow(0.5 + 0.5 * Math.sin(s.time * 1.3 + seed[i] * 4), 6));
        hide(i);
        continue;
      }
      let px = pos[x] + vel[x] * dt;
      let py = pos[x + 1] + vel[x + 1] * dt;
      let pz = pos[x + 2] + vel[x + 2] * dt;
      // 유리를 뚫지 않게 안쪽 면에서 멈춥니다
      const distance = Math.hypot(px, py, pz);
      if (distance > R) {
        const k = R / distance;
        px *= k;
        py *= k;
        pz *= k;
        vel[x] *= 0.3;
        vel[x + 2] *= 0.3;
      }
      // 마당에 닿으면 앉아서 옅어집니다
      const ground = groundAt(px * px + pz * pz) + 0.012;
      if (py < ground) {
        py = ground;
        if (mode[i] === DUST && energy > 0.3) {
          // 세게 흔들리는 중이면 바닥에 앉지 않고 바닥을 따라 흐름
          if (vel[x + 1] < 0) vel[x + 1] = 0;
        } else {
          mode[i] = SETTLED;
          life[i] = span[i] = rand(8, 14);
          wake[i] = rand(0.15, 0.6);
          drawTrail = false;
        }
      }
      pos[x] = px;
      pos[x + 1] = py;
      pos[x + 2] = pz;

      // 빛줄기: 머리는 불티 자리, 꼬리는 지나온 길 쪽 (속도가 줄면 꼬리도 짧아짐). 꼬리 끝은 투명
      if (!drawTrail) {
        hide(i);
      } else {
        // 띠의 머리 · 속도 (꼬리 곡선은 그래픽 카드가 거슬러 계산). 막 터진 불꽃은 아직 지나온 길이 짧아 꼬리를 그만큼만
        ribbonHead[x] = px;
        ribbonHead[x + 1] = py;
        ribbonHead[x + 2] = pz;
        ribbonVel[x] = vel[x];
        ribbonVel[x + 1] = vel[x + 1];
        ribbonVel[x + 2] = vel[x + 2];
        ribbonLength[i] = Math.min(1, (span[i] - life[i]) / TRAIL);
        ribbonWidth[i] = width[i];
        ribbonColor[i * 4] = color[x];
        ribbonColor[i * 4 + 1] = color[x + 1];
        ribbonColor[i * 4 + 2] = color[x + 2];
        ribbonColor[i * 4 + 3] = alpha[i];
      }
    }

    // 물은 빠를 때는 금방 느려지고, 느려진 뒤에는 오래 남습니다 (Snow.tsx 와 같음)
    s.energy = energy * Math.exp(-dt * (reduced ? 3 : 0.9));
    s.tumble = Math.max(0, s.tumble - s.tumble * (0.14 + 0.35 * s.tumble) * dt);
    s.stir *= Math.exp(-dt / 7);

    geo.attributes.position.needsUpdate = true;
    geo.attributes.aColor.needsUpdate = true;
    geo.attributes.aSize.needsUpdate = true;
    geo.attributes.aAlpha.needsUpdate = true;
    trail.attributes.iHead.needsUpdate = true;
    trail.attributes.iVel.needsUpdate = true;
    trail.attributes.iWidth.needsUpdate = true;
    trail.attributes.iLength.needsUpdate = true;
    trail.attributes.iColor.needsUpdate = true;
    ribbonMat.uniforms.uScale.value = three.gl.domElement.height * 0.5;
    ribbonMat.uniforms.uResolution.value.set(three.gl.domElement.width, three.gl.domElement.height);
    mat.uniforms.uScale.value = three.gl.domElement.height * 0.5;
  });

  return (
    <group ref={root} renderOrder={5}>
      <mesh frustumCulled={false} renderOrder={5}>
        <instancedBufferGeometry ref={ribbon} />
        <shaderMaterial
          ref={ribbonMaterial}
          vertexShader={RIBBON_VERTEX}
          fragmentShader={RIBBON_FRAGMENT}
          uniforms={ribbonUniforms}
          transparent
          depthWrite={false}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
        />
      </mesh>
      <points frustumCulled={false} renderOrder={6}>
        <bufferGeometry ref={geometry} />
        <shaderMaterial ref={material} vertexShader={VERTEX} fragmentShader={FRAGMENT} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </points>
    </group>
  );
}

type State = {
  pos: Float32Array;
  vel: Float32Array;
  color: Float32Array;
  size: Float32Array;
  alpha: Float32Array;
  life: Float32Array;
  span: Float32Array;
  seed: Float32Array;
  mode: Uint8Array;
  toDust: Uint8Array;
  width: Float32Array;
  cursor: number;
};

// 스파클 크기: 아주 작은 것이 많고, 가끔 큰 것이 섞임
const sparkleSize = () => 0.018 + 0.045 * Math.pow(Math.random(), 1.7);

function take(s: State) {
  const i = s.cursor;
  s.cursor = (s.cursor + 1) % COUNT;
  s.seed[i] = Math.random() * 6.283;
  return i;
}

function paint(s: State, i: number, tone: THREE.Color) {
  s.color[i * 3] = tone.r;
  s.color[i * 3 + 1] = tone.g;
  s.color[i * 3 + 2] = tone.b;
}

// 불꽃 한 발: 유리 안 위쪽, 가운데(2027 과 양)를 비켜난 자리에서 사방으로 빛줄기가 뻗습니다.
// 한 발의 색은 주된 색 하나에 금색과 다른 파스텔이 섞입니다. dustShare: 다 타고 스파클로 남는 비율
function burst(s: State, sparks: number, dustShare: number) {
  const angle = Math.random() * Math.PI * 2;
  const radius = rand(0.4, 0.58);
  const cx = Math.cos(angle) * radius;
  const cy = rand(0.28, 0.56);
  const cz = Math.sin(angle) * radius;
  const main = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const second = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  const speed = rand(0.55, 0.75);
  // 불꽃이 터질 때의 바람: 둘레에 떠 있던 스파클이 터진 자리에서 바깥으로 밀려났다가 물에 천천히 멈춥니다
  for (let i = 0; i < COUNT; i++) {
    if (s.mode[i] !== DUST) continue;
    const dx = s.pos[i * 3] - cx;
    const dy = s.pos[i * 3 + 1] - cy;
    const dz = s.pos[i * 3 + 2] - cz;
    const d = Math.hypot(dx, dy, dz);
    if (d > 0.5 || d < 1e-4) continue;
    const push = 0.55 * (1 - d / 0.5);
    s.vel[i * 3] += (dx / d) * push;
    s.vel[i * 3 + 1] += (dy / d) * push;
    s.vel[i * 3 + 2] += (dz / d) * push;
  }
  // 가운데 번쩍임
  const flash = take(s);
  s.pos.set([cx, cy, cz], flash * 3);
  s.vel.fill(0, flash * 3, flash * 3 + 3);
  paint(s, flash, GOLD);
  s.size[flash] = 0.1;
  s.life[flash] = s.span[flash] = 0.35;
  s.alpha[flash] = 1;
  s.mode[flash] = FLASH;
  s.toDust[flash] = 0;
  for (let n = 0; n < sparks; n++) {
    const i = take(s);
    const x = i * 3;
    // 공 모양으로 고르게 퍼지는 방향. 빠르기를 조금씩 달리해 겹겹의 빛줄기가 됩니다
    const u = Math.random() * 2 - 1;
    const turn = Math.random() * Math.PI * 2;
    const flat = Math.sqrt(1 - u * u);
    const v = speed * (Math.random() < 0.3 ? rand(0.4, 0.65) : rand(0.8, 1.08));
    s.pos[x] = cx;
    s.pos[x + 1] = cy;
    s.pos[x + 2] = cz;
    s.vel[x] = Math.cos(turn) * flat * v;
    s.vel[x + 1] = u * v + 0.08;
    s.vel[x + 2] = Math.sin(turn) * flat * v;
    const roll = Math.random();
    paint(s, i, roll < 0.3 ? GOLD : roll < 0.7 ? main : second);
    s.size[i] = rand(0.022, 0.036);
    // 빛줄기 띠의 굵기: 대부분 가늘고, 일부는 굵고 진한 줄기
    s.width[i] = Math.random() < 0.25 ? rand(0.012, 0.02) : rand(0.003, 0.008);
    s.life[i] = s.span[i] = rand(2.4, 3.4);
    s.alpha[i] = 1;
    s.mode[i] = SPARK;
    s.toDust[i] = Math.random() < dustShare ? 1 : 0;
  }
}

// 스파클 한 알을 유리 안 공중에 놓습니다 (움직임 줄이기용)
function spawnDust(s: State, y: number) {
  const i = take(s);
  const x = i * 3;
  const angle = Math.random() * Math.PI * 2;
  const radius = Math.sqrt(Math.random()) * Math.sqrt(Math.max(0, R * R - y * y)) * 0.9;
  s.pos[x] = Math.cos(angle) * radius;
  s.pos[x + 1] = y;
  s.pos[x + 2] = Math.sin(angle) * radius;
  s.vel[x] = s.vel[x + 1] = s.vel[x + 2] = 0;
  const tone = PALETTE[Math.floor(Math.random() * PALETTE.length)];
  s.color[x] = tone.r * 0.6 + 0.4;
  s.color[x + 1] = tone.g * 0.6 + 0.4;
  s.color[x + 2] = tone.b * 0.6 + 0.4;
  s.size[i] = sparkleSize();
  s.life[i] = s.span[i] = rand(7, 11);
  s.alpha[i] = 0;
  s.mode[i] = DUST;
  s.toDust[i] = 0;
}
