"use client";

// 생일 스노우볼 안의 글리터. 눈(Snow.tsx) · 폭죽(Fireworks.tsx) 대신 그립니다. (이민정)
//  - 평소: 작은 반짝이 조각들이 물속처럼 천천히 돌며 떠다니고, 하나씩 빛을 받아 은은하게 반짝입니다.
//  - 흔들어도 반응하지 않는 장식입니다 (흔들면 컨페티가 터집니다: Confetti.tsx).
//  - 움직임 줄이기(prefers-reduced-motion): 제자리에서 반짝이기만 합니다.
// 좌표는 스노우볼 모델과 같습니다 (유리 구의 가운데가 원점). 생일 유리 구는 반지름 1.28, 가운데가 0.11 위입니다.

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";

const COUNT = 260;
const CENTER_Y = 0.11; // 생일 유리 구의 가운데 높이
const R = 1.28 * 0.86; // 조각이 닿는 유리 안쪽 면
const FLOOR = -0.36; // 이보다 아래로는 내려가지 않습니다 (케이크 받침 위)
const CEIL = CENTER_Y + R * 0.92;

// 조각 색: 샴페인 금 · 은 · 연분홍 · 연보라 (풍선 · 리본 색과 어울리게)
const COLORS = ["#f5c25a", "#ffdf9a", "#ffffff", "#f7a3c4", "#c7a6ff", "#f5c25a"].map((hex) => new THREE.Color(hex));

const rand = (min: number, max: number) => min + Math.random() * (max - min);

const VERTEX = /* glsl */ `
  uniform float uScale;
  uniform float uTime;
  uniform float uTwinkle;
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;
  varying vec3 vColor;
  varying float vShine;
  varying float vTilt;

  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mv;
    float modelScale = length(modelMatrix[0].xyz);
    // 반짝임: 조각마다 다른 박자로, 잠깐씩만 빛을 받습니다 (뾰족한 sin 봉우리)
    float phase = uTime * (0.4 + fract(aSeed * 7.13) * 0.6) * uTwinkle + aSeed * 31.0;
    float s = max(sin(phase), 0.0);
    vShine = pow(s, 18.0);
    vTilt = aSeed * 6.2831 + uTime * 0.4 * uTwinkle;
    float size = aSize * (1.0 + vShine * 1.1);
    gl_PointSize = max(size * modelScale * uScale * projectionMatrix[1][1] / -mv.z, 1.5);
    vColor = aColor;
  }
`;

const FRAGMENT = /* glsl */ `
  varying vec3 vColor;
  varying float vShine;
  varying float vTilt;

  void main() {
    vec2 p = gl_PointCoord - 0.5;
    // 조각: 살짝 돌아간 작은 마름모 (납작한 반짝이 한 장)
    float c = cos(vTilt), s = sin(vTilt);
    vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
    float flake = 1.0 - smoothstep(0.2, 0.26, abs(q.x) * 1.25 + abs(q.y));
    // 빛을 받을 때: 가운데에서 네 갈래로 뻗는 가는 빛줄기
    float rays = max(exp(-abs(p.x) * 40.0) , exp(-abs(p.y) * 40.0)) * (1.0 - smoothstep(0.1, 0.5, length(p)));
    float glow = exp(-dot(p, p) * 40.0);
    float body = flake * (0.5 + 0.3 * vShine);
    float light = vShine * (rays * 0.55 + glow * 0.5);
    float alpha = clamp(body * 0.75 + light, 0.0, 0.85);
    if (alpha < 0.02) discard;
    vec3 color = mix(vColor, vec3(1.0), clamp(light * 1.2, 0.0, 1.0)) * (1.0 + vShine * 0.6);
    gl_FragColor = vec4(color, alpha);
  }
`;

type Props = { reducedMotion: boolean };

// 조각을 유리 안 아무 데나 둡니다
function place(pos: Float32Array, i: number) {
  for (;;) {
    const x = rand(-R, R);
    const y = rand(FLOOR, CEIL);
    const z = rand(-R, R);
    if (x * x + (y - CENTER_Y) ** 2 + z * z < R * R) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      return;
    }
  }
}

export default function Glitter({ reducedMotion }: Props) {
  const geometry = useRef<THREE.BufferGeometry>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const uniforms = useMemo(() => ({ uScale: { value: 400 }, uTime: { value: 0 }, uTwinkle: { value: 1 } }), []);

  const state = useRef({
    pos: new Float32Array(COUNT * 3),
    vel: new Float32Array(COUNT * 3),
    bob: new Float32Array(COUNT), // 오르내리는 박자
    time: 0,
    reduced: reducedMotion,
  });

  useEffect(() => {
    const geo = geometry.current;
    if (!geo) return;
    const s = state.current;
    const color = new Float32Array(COUNT * 3);
    const size = new Float32Array(COUNT);
    const seed = new Float32Array(COUNT);
    for (let i = 0; i < COUNT; i++) {
      place(s.pos, i);
      s.bob[i] = Math.random() * Math.PI * 2;
      COLORS[i % COLORS.length].toArray(color, i * 3);
      size[i] = rand(0.022, 0.04);
      seed[i] = Math.random();
    }
    const position = new THREE.BufferAttribute(s.pos, 3);
    position.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute("position", position);
    geo.setAttribute("aColor", new THREE.BufferAttribute(color, 3));
    geo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
  }, []);

  useEffect(() => {
    state.current.reduced = reducedMotion;
  }, [reducedMotion]);

  useFrame((three, delta) => {
    const s = state.current;
    const dt = Math.min(delta, 0.05);
    s.time += dt;
    const mat = material.current;
    if (mat) {
      mat.uniforms.uScale.value = three.gl.domElement.height * 0.5;
      mat.uniforms.uTime.value = s.time;
      mat.uniforms.uTwinkle.value = s.reduced ? 0.5 : 1; // 움직임 줄이기: 반짝임도 느리게
    }
    const geo = geometry.current;
    // 입자 자리(position)는 첫 화면을 그린 뒤 useEffect 에서 넣으므로, 그 전의 프레임은 건너뜁니다 (차명근)
    if (!geo?.attributes.position || s.reduced) return;
    const swirl = 0.07; // 물이 가운데 축을 도는 빠르기
    const settle = 1 - Math.exp(-dt * 1.4); // 물의 흐름을 따라가는 정도
    const { pos, vel, bob } = s;
    for (let i = 0; i < COUNT; i++) {
      const k = i * 3;
      const x = pos[k];
      const y = pos[k + 1];
      const z = pos[k + 2];
      // 물의 흐름: 가운데 축을 천천히 돌고, 조각마다 다른 박자로 아주 조금 오르내립니다
      const fx = -z * swirl;
      const fz = x * swirl;
      const fy = Math.sin(s.time * 0.35 + bob[i]) * 0.035 - 0.004;
      vel[k] += (fx - vel[k]) * settle;
      vel[k + 1] += (fy - vel[k + 1]) * settle;
      vel[k + 2] += (fz - vel[k + 2]) * settle;
      let nx = x + vel[k] * dt;
      let ny = y + vel[k + 1] * dt;
      let nz = z + vel[k + 2] * dt;
      // 유리 안쪽 면에 닿으면 안으로 미끄러집니다
      const dy = ny - CENTER_Y;
      const d = Math.sqrt(nx * nx + dy * dy + nz * nz);
      if (d > R) {
        const t = R / d;
        nx *= t;
        nz *= t;
        ny = CENTER_Y + dy * t;
        const dot = (vel[k] * nx + vel[k + 1] * (ny - CENTER_Y) + vel[k + 2] * nz) / R;
        if (dot > 0) {
          vel[k] -= (dot * nx) / R;
          vel[k + 1] -= (dot * (ny - CENTER_Y)) / R;
          vel[k + 2] -= (dot * nz) / R;
        }
      }
      if (ny < FLOOR) {
        ny = FLOOR;
        vel[k + 1] = Math.abs(vel[k + 1]) * 0.5 + 0.02;
      }
      pos[k] = nx;
      pos[k + 1] = ny;
      pos[k + 2] = nz;
    }
    geo.attributes.position.needsUpdate = true;
  });

  return (
    <points frustumCulled={false} renderOrder={5}>
      <bufferGeometry ref={geometry} />
      <shaderMaterial ref={material} vertexShader={VERTEX} fragmentShader={FRAGMENT} uniforms={uniforms} transparent depthWrite={false} />
    </points>
  );
}
