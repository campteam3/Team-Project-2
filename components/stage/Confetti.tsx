"use client";

// 생일 스노우볼의 컨페티. 크리스마스의 눈처럼, 생일에서는 유리 안에서 컨페티가 펑 터집니다. (이민정)
//  - 평소: 처음부터 물속에 조각이 떠 있고, 2.5~4초에 한 번쯤 유리 안 위쪽에서 작게 한 번 펑.
//    조각이 아주 천천히 가라앉아서, 크리스마스의 눈처럼 늘 여러 조각이 떠다닙니다.
//  - 흔들면(흔들기 버튼 포함): 여러 곳에서 연달아 펑펑 터집니다.
//  - 유리 안은 물속이라, 펑 터진 조각은 물의 저항에 금방 멈추고 물살을 따라 천천히 돌며
//    느릿느릿 가라앉아 케이크 윗면이나 바닥에 눕고, 잠시 뒤 작아지며 사라집니다.
//  - 움직임 줄이기(prefers-reduced-motion): 터지지 않고, 흔들면 바닥에 조각이 조용히 생깁니다.
// 조각 종류 (참고 사진: 연보라 종이띠 · 은색 별 · 분홍 별 · 구멍 난 은색 스팽글 · 홀로그램 비닐 조각 · 살구빛 얇은 종이 · 돼지꼬리 리본)
// 조각은 종류마다 정해진 개수를 돌려 쓰므로, 계속 흔들어도 늘어나지 않습니다.
// 좌표는 스노우볼 모델과 같습니다 (유리 구의 가운데가 원점). 생일 유리 구는 반지름 1.28, 가운데가 0.11 위입니다.
// 바닥 · 케이크 높이는 public/models/birthday.glb 의 크기에서 잰 값입니다.

import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { foilEnvMap } from "@/components/snowglobe/SnowGlobeGlb";

const CENTER_Y = 0.11; // 생일 유리 구의 가운데 높이
const R = 1.28 * 0.93; // 조각이 닿는 유리 안쪽 면
const FLOOR = -0.5; // 유리 안 바닥 (받침대 윗면)
const CAKE_TOP = 0.05; // 케이크 윗면
const CAKE_TOP_R = 0.62; // 윗면에 내려앉는 반지름
const CAKE_R = 0.7; // 케이크 옆면
const CREAM_TOP = -0.33; // 케이크 아래 크림 띠 위
const CREAM_R = 0.8;

// 물: 조각의 빠르기가 물의 흐름(가운데 축을 도는 물살 + 가라앉기)을 따라가는 정도.
// 클수록 터진 조각이 금방 멈춥니다 (펑 퍼지는 거리 ≈ 터지는 빠르기 / WATER_DRAG)
const WATER_DRAG = 4.5;
const SWIRL = 0.05; // 평소 물살 (가운데 축을 도는 빠르기)
const STIR = 0.55; // 흔든 직후 물살이 더 세지는 만큼
const rand = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

// ── 조각 모양 ───────────────────────────────────────────
// 납작한 조각은 XY 평면에 그리고, 눕힐 때 X 축으로 90° 돌립니다.
function starGeometry() {
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? 1 : 0.45;
    if (i === 0) shape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else shape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  return new THREE.ShapeGeometry(shape);
}

// 스팽글: 가운데 구멍 난 동그라미가 살짝 오목합니다 (빛이 가운데로 모여 반짝)
function sequinGeometry() {
  const geometry = new THREE.RingGeometry(0.28, 1, 24, 2);
  const p = geometry.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const r = Math.hypot(p.getX(i), p.getY(i));
    p.setZ(i, (r - 0.28) * 0.28);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// 얇은 종이 조각: 삐뚤빼뚤한 오각형
function tissueGeometry() {
  const shape = new THREE.Shape();
  const corners = [
    [-1, -0.7],
    [0.6, -1],
    [1, 0.2],
    [0.2, 1],
    [-0.9, 0.5],
  ];
  corners.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
  return new THREE.ShapeGeometry(shape);
}

// 돼지꼬리 리본: 납작한 리본이 용수철처럼 2바퀴 반 감긴 모양 (세로 길이 1)
function curlGeometry() {
  const steps = 90;
  const turns = 2.5;
  const radius = 0.22;
  const width = 0.16;
  const positions: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    const y = t - 0.5;
    const x = Math.cos(a) * radius;
    const z = Math.sin(a) * radius;
    positions.push(x, y - width / 2, z, x, y + width / 2, z);
    if (i < steps) {
      const k = i * 2;
      index.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

// ── 조각 종류 ───────────────────────────────────────────
type Kind = {
  count: number; // 돌려 쓰는 개수
  weight: number; // 한 번 터질 때 섞이는 비율
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  colors: string[];
  size: () => [number, number, number]; // 조각 하나의 크기
  sink: number; // 물속에서 가라앉는 빠르기 (가벼운 종이는 느리게, 금속 스팽글은 조금 빠르게)
  curl?: boolean; // 돼지꼬리: 누울 때 옆으로 눕습니다
};

type Pool = {
  kind: Kind;
  mesh: THREE.InstancedMesh | null;
  pos: Float32Array;
  vel: Float32Array;
  spin: Float32Array; // 도는 축 · 빠르기 (축 * 빠르기)
  scale: Float32Array;
  quat: THREE.Quaternion[];
  phase: Float32Array; // 팔랑임 박자
  state: Uint8Array; // 0 없음 · 1 날아가는 중 · 2 누움
  age: Float32Array; // 누운 뒤 지난 시간
  stay: Float32Array; // 누워 있을 시간
  cursor: number;
  dirty: boolean;
};

const DEAD = 0;
const FLYING = 1;
const LANDED = 2;

function makePool(kind: Kind): Pool {
  return {
    kind,
    mesh: null,
    pos: new Float32Array(kind.count * 3),
    vel: new Float32Array(kind.count * 3),
    spin: new Float32Array(kind.count * 3),
    scale: new Float32Array(kind.count * 3),
    quat: Array.from({ length: kind.count }, () => new THREE.Quaternion()),
    phase: new Float32Array(kind.count),
    state: new Uint8Array(kind.count),
    age: new Float32Array(kind.count),
    stay: new Float32Array(kind.count),
    cursor: 0,
    dirty: true,
  };
}

const color = new THREE.Color();
const matrix = new THREE.Matrix4();
const position = new THREE.Vector3();
const size = new THREE.Vector3();
const axis = new THREE.Vector3();
const turn = new THREE.Quaternion();
const euler = new THREE.Euler();
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

// 조각 하나를 꺼내 씁니다 (다 쓰고 있으면 가장 오래된 것부터)
function take(pool: Pool) {
  const i = pool.cursor;
  pool.cursor = (pool.cursor + 1) % pool.kind.count;
  const [sx, sy, sz] = pool.kind.size();
  pool.scale.set([sx, sy, sz], i * 3);
  pool.quat[i].setFromEuler(euler.set(rand(0, Math.PI * 2), rand(0, Math.PI * 2), rand(0, Math.PI * 2)));
  pool.phase[i] = rand(0, Math.PI * 2);
  pool.age[i] = 0;
  pool.stay[i] = rand(5, 8);
  pool.mesh?.setColorAt(i, color.set(pick(pool.kind.colors)));
  if (pool.mesh?.instanceColor) pool.mesh.instanceColor.needsUpdate = true;
  return i;
}

function lieDown(pool: Pool, i: number) {
  pool.state[i] = LANDED;
  pool.age[i] = 0;
  // 납작한 조각은 바닥에 엎드리고(살짝 기울게), 돼지꼬리는 옆으로 눕습니다
  const yaw = rand(0, Math.PI * 2);
  if (pool.kind.curl) pool.quat[i].setFromEuler(euler.set(0, yaw, Math.PI / 2 + rand(-0.2, 0.2), "YXZ"));
  else pool.quat[i].setFromEuler(euler.set(-Math.PI / 2 + rand(-0.25, 0.25), yaw, 0, "YXZ"));
}

// 컨페티 색 조합 (생일 꾸미기의 "컨페티", lib/theme.ts 의 BIRTHDAY_PARTS 에서 고름. 저장 값은 눈 색깔과 같은 자리 "snow"). 이민정
// 조각 종류마다 섞이는 색들입니다. 별 · 스팽글은 은박이라 이 색이 금속 빛에 물듭니다.
// 세 가지가 잘 구분되지 않는다는 피드백으로 (이민정, 2026-11-29): 전에는 조각의 절반이 넘는 별 · 스팽글이 세 조합 모두 흰색 · 은색이라
// 무엇을 골라도 은빛으로 보였습니다. 별 · 스팽글까지 그 조합의 색으로 물들이고, 흰색은 거의 빼고, 채도를 올렸습니다.
type Palette = { strip: string[]; star: string[]; sequin: string[]; holo: string[]; tissue: string[]; curl: string[] };
const PALETTES: Record<string, Palette> = {
  // 파스텔 (기본): 분홍 · 연보라
  white: {
    strip: ["#ee9cc8", "#c39cf2", "#f6a9c4", "#b9a3f6"],
    star: ["#ff9fc6", "#c9a2ff", "#ffb6d3", "#dcc0ff", "#ffffff"],
    sequin: ["#ffa9cc", "#d0b2ff"],
    holo: ["#ffe4f2", "#efe2ff"],
    tissue: ["#ffbfd8", "#dac3ff", "#ffcfe0"],
    curl: ["#ef8bbb", "#b78df1", "#ffb3d1"],
  },
  // 샴페인 골드: 금빛
  gold: {
    strip: ["#f0c060", "#e6aa45", "#f6d58f", "#efbc80"],
    star: ["#f5c24c", "#e8a92b", "#ffd673", "#f8cc66"],
    sequin: ["#efbb40", "#ffd683"],
    holo: ["#fff0c4", "#ffe5aa"],
    tissue: ["#f8d39a", "#f2be86", "#fbe2b0"],
    curl: ["#e6aa45", "#f5cf76", "#d6973a"],
  },
  // 민트 블루: 민트 · 파랑. 배경 하늘과 섞이지 않게 다른 두 조합보다 진하게 둡니다
  blue: {
    strip: ["#3fbf9f", "#5b97ea", "#62d1b5", "#4aa9e6"],
    star: ["#40c8a6", "#5c9ff0", "#6fdcc0", "#6fb4f5"],
    sequin: ["#4fa8ec", "#46cfac"],
    holo: ["#c9f6ff", "#c6ffe9"],
    tissue: ["#8adfc6", "#93bdf2", "#a6ead6"],
    curl: ["#2fb594", "#4f92e6", "#5fd0b4"],
  },
};

type Props = { shakeSignal: number; reducedMotion: boolean; palette?: string };

export default function Confetti({ shakeSignal, reducedMotion, palette = "white" }: Props) {
  const gl = useThree((three) => three.gl);

  const kinds = useMemo<Kind[]>(() => {
    const colors = PALETTES[palette] ?? PALETTES.white;
    const env = foilEnvMap(gl);
    const paper = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
    const foil = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.22, envMap: env, envMapIntensity: 1.2, side: THREE.DoubleSide });
    const holo = new THREE.MeshPhysicalMaterial({
      color: "#f4f6ff",
      metalness: 0.5,
      roughness: 0.15,
      iridescence: 1,
      iridescenceIOR: 1.3,
      envMap: env,
      envMapIntensity: 1.3,
      transparent: true,
      opacity: 0.8,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    holo.iridescenceThicknessMinimum = 250;
    holo.iridescenceThicknessMaximum = 900;
    const tissue = new THREE.MeshStandardMaterial({ roughness: 0.95, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false });
    const plane = new THREE.PlaneGeometry(1, 1);
    const curlPaper = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
    return [
      // 연보라 · 분홍 종이띠
      { count: 225, weight: 0.14, geometry: plane, material: paper, colors: colors.strip, size: () => [rand(0.013, 0.017), rand(0.05, 0.08), 1], sink: 0.075 },
      // 별: 은색 · 흰색 · 분홍 (은박). 별과 스팽글이 가장 많습니다
      { count: 390, weight: 0.29, geometry: starGeometry(), material: foil, colors: colors.star, size: () => { const s = rand(0.022, 0.038); return [s, s, s]; }, sink: 0.095 },
      // 구멍 난 은색 스팽글
      { count: 375, weight: 0.28, geometry: sequinGeometry(), material: foil, colors: colors.sequin, size: () => { const s = rand(0.018, 0.026); return [s, s, s]; }, sink: 0.115 },
      // 홀로그램 비닐 조각 (가늘고 긴)
      { count: 150, weight: 0.1, geometry: plane, material: holo, colors: colors.holo, size: () => [rand(0.006, 0.01), rand(0.045, 0.07), 1], sink: 0.06 },
      // 살구빛 · 연보라 얇은 종이
      { count: 105, weight: 0.08, geometry: tissueGeometry(), material: tissue, colors: colors.tissue, size: () => { const s = rand(0.03, 0.045); return [s, s * rand(0.8, 1.2), s]; }, sink: 0.04 },
      // 돼지꼬리 리본
      { count: 135, weight: 0.1, geometry: curlGeometry(), material: curlPaper, colors: colors.curl, size: () => { const s = rand(0.05, 0.07); return [s, s, s]; }, sink: 0.07, curl: true },
    ];
  }, [gl, palette]);

  useEffect(
    () => () => {
      const seen = new Set<object>();
      for (const kind of kinds) {
        for (const item of [kind.geometry, kind.material]) {
          if (seen.has(item)) continue;
          seen.add(item);
          item.dispose();
        }
      }
    },
    [kinds],
  );

  const meshes = useRef<(THREE.InstancedMesh | null)[]>([]);
  const sim = useRef({
    pools: [] as Pool[],
    nextPop: 1.5, // 다음 평소 펑까지 남은 시간
    queue: [] as number[], // 흔들었을 때 연달아 터질 펑들의 남은 시간
    time: 0,
    stir: 0, // 흔든 뒤 남은 물살 (1 → 0)
    turn: 1, // 물이 도는 방향
    reduced: reducedMotion,
  });
  // 조각 묶음: 종류마다 하나. 처음엔 모두 숨겨 둡니다
  useEffect(() => {
    sim.current.pools = kinds.map((kind, n) => {
      const pool = makePool(kind);
      const mesh = meshes.current[n] ?? null;
      pool.mesh = mesh;
      if (mesh) {
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        for (let i = 0; i < kind.count; i++) {
          mesh.setMatrixAt(i, HIDDEN);
          mesh.setColorAt(i, color.set(kind.colors[0]));
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      return pool;
    });
    // 처음부터 물속에 조각이 떠 있게 (움직임 줄이기에서는 비워 둡니다)
    if (!sim.current.reduced) float(sim.current.pools, 260);
  }, [kinds]);

  useEffect(() => {
    sim.current.reduced = reducedMotion;
  }, [reducedMotion]);

  // 흔들기: 1초 동안 네다섯 번 펑펑 (움직임 줄이기에서는 바닥에 조각만 조용히 생깁니다)
  useEffect(() => {
    if (shakeSignal <= 0) return;
    const s = sim.current;
    if (s.reduced) {
      scatter(s.pools, 70);
      return;
    }
    const pops = 4 + Math.floor(Math.random() * 2);
    s.queue = Array.from({ length: pops }, (_, n) => (n * 1.0) / pops + rand(0, 0.1));
    s.nextPop = Math.max(s.nextPop, 3);
    s.stir = 1;
    s.turn = Math.random() < 0.5 ? -1 : 1;
  }, [shakeSignal]);

  useFrame((_, delta) => {
    const s = sim.current;
    const dt = Math.min(delta, 0.05);
    s.time += dt;
    s.stir = Math.max(0, s.stir - dt / 5);

    if (!s.reduced) {
      s.nextPop -= dt;
      if (s.nextPop <= 0) {
        pop(s.pools, 70, 0.75);
        s.nextPop = rand(2.5, 4);
      }
      for (let n = s.queue.length - 1; n >= 0; n--) {
        s.queue[n] -= dt;
        if (s.queue[n] <= 0) {
          pop(s.pools, 80, 1);
          s.queue.splice(n, 1);
        }
      }
    }

    const swirl = (SWIRL + s.stir * STIR) * s.turn;
    for (const pool of s.pools) step(pool, dt, s.time, swirl);
  });

  return (
    <group>
      {kinds.map((kind, n) => (
        <instancedMesh
          key={n}
          ref={(mesh) => {
            meshes.current[n] = mesh;
          }}
          args={[kind.geometry, kind.material, kind.count]}
          frustumCulled={false}
          renderOrder={5}
        />
      ))}
    </group>
  );
}

// 종류 비율대로 하나 고릅니다
function pickPool(pools: Pool[]) {
  let r = Math.random() * pools.reduce((sum, p) => sum + p.kind.weight, 0);
  for (const pool of pools) {
    r -= pool.kind.weight;
    if (r <= 0) return pool;
  }
  return pools[0];
}

// 펑: 유리 안 위쪽 한 곳에서 사방으로 터져 나갑니다 (위쪽으로 조금 더)
function pop(pools: Pool[], amount: number, power: number) {
  const a = rand(0, Math.PI * 2);
  const r = rand(0.1, 0.6);
  const ox = Math.cos(a) * r;
  const oz = Math.sin(a) * r;
  const oy = rand(0.4, 0.85);
  for (let n = 0; n < amount; n++) {
    const pool = pickPool(pools);
    const i = take(pool);
    // 방향: 공 모양으로 고르게 + 위로 조금
    const u = rand(-1, 1);
    const t = rand(0, Math.PI * 2);
    const ring = Math.sqrt(1 - u * u);
    const speed = rand(1.2, 3.4) * power;
    pool.pos.set([ox, oy, oz], i * 3);
    pool.vel.set([ring * Math.cos(t) * speed, (u * 0.8 + 0.3) * speed, ring * Math.sin(t) * speed], i * 3);
    axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(4, 8));
    pool.spin.set([axis.x, axis.y, axis.z], i * 3);
    pool.state[i] = FLYING;
  }
}

// 물속 여기저기에 조각을 띄워 둡니다 (케이크 속은 피해서)
function float(pools: Pool[], amount: number) {
  for (let n = 0; n < amount; n++) {
    const pool = pickPool(pools);
    const i = take(pool);
    let x = 0;
    let y = 0;
    let z = 0;
    for (;;) {
      x = rand(-R, R);
      y = rand(FLOOR + 0.1, CENTER_Y + R * 0.9);
      z = rand(-R, R);
      const inGlass = x * x + (y - CENTER_Y) ** 2 + z * z < R * R * 0.85;
      const inCake = y < CAKE_TOP + 0.05 && Math.hypot(x, z) < CREAM_R + 0.05;
      if (inGlass && !inCake) break;
    }
    pool.pos.set([x, y, z], i * 3);
    pool.vel.set([0, 0, 0], i * 3);
    axis.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(1, 1.6));
    pool.spin.set([axis.x, axis.y, axis.z], i * 3);
    pool.state[i] = FLYING;
  }
}

// 움직임 줄이기: 바닥 여기저기에 조각이 누운 채로 생깁니다
function scatter(pools: Pool[], amount: number) {
  for (let n = 0; n < amount; n++) {
    const pool = pickPool(pools);
    const i = take(pool);
    const a = rand(0, Math.PI * 2);
    const r = rand(CREAM_R + 0.03, 1.0);
    pool.pos.set([Math.cos(a) * r, FLOOR + 0.004, Math.sin(a) * r], i * 3);
    lieDown(pool, i);
  }
}

function step(pool: Pool, dt: number, time: number, swirl: number) {
  const { pos, vel, spin, state, kind } = pool;
  const mesh = pool.mesh;
  if (!mesh) return;
  let moved = false;
  const follow = 1 - Math.exp(-WATER_DRAG * dt); // 물의 흐름을 따라가는 정도
  const slow = Math.exp(-1.2 * dt); // 물속에서 도는 것도 느려집니다
  for (let i = 0; i < kind.count; i++) {
    if (state[i] === DEAD) continue;
    moved = true;
    const k = i * 3;
    let shrink = 1;
    if (state[i] === FLYING) {
      // 물속: 빠르기가 물의 흐름을 천천히 따라갑니다.
      // 물의 흐름 = 가운데 축을 도는 물살 + 조각마다 느릿하게 일렁이는 흔들림 + 가라앉기
      const phase = pool.phase[i];
      const sway = Math.sin(time * 1.1 + phase) * 0.07;
      const fx = -pos[k + 2] * swirl + Math.cos(phase) * sway;
      const fz = pos[k] * swirl + Math.sin(phase) * sway;
      const fy = -kind.sink + Math.sin(time * 0.8 + phase * 1.7) * 0.03;
      vel[k] += (fx - vel[k]) * follow;
      vel[k + 1] += (fy - vel[k + 1]) * follow;
      vel[k + 2] += (fz - vel[k + 2]) * follow;
      let x = pos[k] + vel[k] * dt;
      let y = pos[k + 1] + vel[k + 1] * dt;
      let z = pos[k + 2] + vel[k + 2] * dt;
      // 빙글빙글 돌기: 터질 때 빠르게 돌다가 물속에서 느긋하게 뒤집히는 정도로 느려집니다
      axis.set(spin[k], spin[k + 1], spin[k + 2]);
      let speed = axis.length();
      if (speed > 1.2) {
        speed = Math.max(1.2, speed * slow);
        axis.setLength(speed);
        spin[k] = axis.x;
        spin[k + 1] = axis.y;
        spin[k + 2] = axis.z;
      }
      if (speed > 0) pool.quat[i].premultiply(turn.setFromAxisAngle(axis.divideScalar(speed), speed * dt));
      // 유리 안쪽 면: 미끄러져 안으로
      const dy = y - CENTER_Y;
      const d = Math.hypot(x, dy, z);
      if (d > R) {
        const f = R / d;
        x *= f;
        z *= f;
        y = CENTER_Y + dy * f;
        vel[k] *= 0.3;
        vel[k + 2] *= 0.3;
      }
      // 케이크: 윗면에 내려앉거나, 옆면에 부딪혀 밖으로 밀려납니다
      const r = Math.hypot(x, z);
      const wasAbove = pos[k + 1] >= CAKE_TOP;
      if (y < CAKE_TOP && r < CAKE_R) {
        if (wasAbove && r < CAKE_TOP_R) {
          y = CAKE_TOP + 0.004;
          pos.set([x, y, z], k);
          lieDown(pool, i);
          continue;
        }
        if (r > 0.001) {
          x *= CAKE_R / r;
          z *= CAKE_R / r;
        }
      }
      if (y < CREAM_TOP && Math.hypot(x, z) < CREAM_R) {
        const rr = Math.hypot(x, z) || 1;
        x *= CREAM_R / rr;
        z *= CREAM_R / rr;
      }
      if (y < FLOOR) {
        y = FLOOR + 0.004;
        pos.set([x, y, z], k);
        lieDown(pool, i);
        continue;
      }
      pos[k] = x;
      pos[k + 1] = y;
      pos[k + 2] = z;
    } else {
      // 누운 조각: 잠시 있다가 작아지며 사라집니다
      pool.age[i] += dt;
      const over = pool.age[i] - pool.stay[i];
      if (over > 0) {
        shrink = 1 - over / 0.8;
        if (shrink <= 0) {
          state[i] = DEAD;
          mesh.setMatrixAt(i, HIDDEN);
          continue;
        }
      }
    }
    position.set(pos[k], pos[k + 1], pos[k + 2]);
    size.set(pool.scale[k] * shrink, pool.scale[k + 1] * shrink, pool.scale[k + 2] * shrink);
    mesh.setMatrixAt(i, matrix.compose(position, pool.quat[i], size));
  }
  if (moved || pool.dirty) {
    mesh.instanceMatrix.needsUpdate = true;
    pool.dirty = moved;
  }
}
