# 크리스마스 스노우볼의 산타 (꾸미기 소품). 말랑한 피규어 느낌 (이민정, 2026-11-29)
# Blender 에서 design/blender/snowglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/santa.py", encoding="utf-8").read())
# 몇 번을 실행해도 같은 결과가 나옵니다 (있던 Santa 물체를 지우고 다시 만듭니다).
#
# 구와 원기둥을 붙이지 않고, 부위마다 옆모습 곡선(돌림면)과 곡선 뼈대(쓸기)로 매끈한 덩어리를 빚습니다.
#  - 몸: 아래가 넓은 달걀, 앞뒤로 조금 납작 · 허리띠는 몸을 따라 감기고 금빛 버클
#  - 머리: 옆으로 넓은 둥근 얼굴, 귀 · 볼터치 · 까만 눈(빛 점) · 둥근 코
#  - 수염: 얼굴 아래를 감싸며 가슴까지 내려오는 보송한 덩어리, 위로 말린 콧수염, 눈썹
#  - 모자: 옆으로 꺾여 늘어진 빨간 모자, 보송한 털 테두리와 방울
#  - 팔 · 손 · 털 소매, 짧은 다리 · 털 발목 · 갈색 장화
# 좌표: Z 가 위, 정면이 -Y. 아래 HEIGHT 높이로 만들고 PLACE 에 세웁니다.

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

HEIGHT = 0.43  # 모자 꼭대기까지 (루돌프는 0.56)
PLACE = (0.724, 0.154)  # 오른쪽 옆(조금 뒤): 앞 오른쪽 선물 상자 묶음과 과자집이 비켜 가는 오른쪽 뒤 자리 사이. 소품을 모두 켜도 겹치지 않고, 트리 앞 메시지 장식을 가리지 않음
FACING = 90.0  # 정면에서 돌린 각도 (도). 트리를 등지고 바깥쪽(유리 쪽)을 바라봄


def srgb(hex_color):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [lin(int(hex_color[i : i + 2], 16)) for i in (1, 3, 5)] + [1]


COLORS = {
    "Santa_Red": ("#DE3A40", 0.42, 0.0),
    "Santa_White": ("#FFF8F1", 0.7, 0.0),
    "Santa_Skin": ("#F8CFBC", 0.55, 0.0),
    "Santa_Blush": ("#F3A3A0", 0.6, 0.0),
    "Santa_Nose": ("#F2A29C", 0.4, 0.0),
    "Santa_Eye": ("#1E1A1C", 0.15, 0.0),
    "Santa_Mouth": ("#C9303A", 0.4, 0.0),
    "Santa_Belt": ("#2F2A2C", 0.4, 0.0),
    "Santa_Gold": ("#D6A84E", 0.3, 0.85),
    "Santa_Boot": ("#2B2729", 0.3, 0.0),
    "Santa_Glove": ("#C92F37", 0.45, 0.0),
}
NAMES = list(COLORS)
M = {n: i for i, n in enumerate(NAMES)}


def material(name):
    hex_color, rough, metal = COLORS[name]
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb(hex_color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    mat.diffuse_color = srgb(hex_color)
    return mat


bm = bmesh.new()


def loft(rings, mat, start_pole=None, end_pole=None, closed=True):
    """점 고리들을 이어 면을 만듭니다. 양 끝은 한 점(극)으로 모읍니다."""
    verts = [[bm.verts.new(p) for p in ring] for ring in rings]
    n = len(rings[0])
    for a, b in zip(verts, verts[1:]):
        for k in range(n if closed else n - 1):
            f = bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
            f.material_index = M[mat]
            f.smooth = True
    for pole, ring, flip in ((start_pole, verts[0], True), (end_pole, verts[-1], False)):
        if pole is None:
            continue
        pv = bm.verts.new(pole)
        for k in range(n):
            tri = (ring[k], ring[(k + 1) % n], pv)
            f = bm.faces.new(tuple(reversed(tri)) if flip else tri)
            f.material_index = M[mat]
            f.smooth = True
    return verts


def blob(center, profile, mat, segs=40, sx=1.0, sy=1.0, bump=None, front_cut=None):
    """옆모습 (반지름, 높이) 곡선을 돌린 덩어리. 처음 · 끝 점은 반지름 0 (극).
    sx · sy: 가로 · 앞뒤 비율, bump(각도, t): 반지름에 곱할 값 (보송한 결 등)"""
    c = Vector(center)
    rings = []
    inner = profile[1:-1]
    for i, (r, z) in enumerate(inner):
        t = (i + 1) / (len(profile) - 1)
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            rr = r * (bump(a, t) if bump else 1)
            p = Vector((math.sin(a) * rr * sx, -math.cos(a) * rr * sy, z))  # a=0 이 정면(-Y)
            if front_cut:
                p = front_cut(p, a, t)
            ring.append(c + p)
        rings.append(ring)
    return loft(rings, mat, c + Vector((0, 0, profile[0][1])), c + Vector((0, 0, profile[-1][1])))


def frames(spine):
    """곡선 뼈대를 따라가는 (방향, 옆, 위) 틀"""
    out = []
    t0 = (spine[1] - spine[0]).normalized()
    ref = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((1, 0, 0))
    n = t0.cross(ref).normalized()
    for i in range(len(spine)):
        t = (spine[min(i + 1, len(spine) - 1)] - spine[max(i - 1, 0)]).normalized()
        n = (n - t * n.dot(t)).normalized()
        out.append((t, n, t.cross(n).normalized()))
    return out


def sweep(spine, radii, mat, segs=20, round_ends=True, squash=1.0, bump=None, closed_loop=False):
    """곡선 뼈대를 따라 굵기가 변하는 관. 끝은 둥글게 닫습니다."""
    spine = [Vector(p) for p in spine]
    fr = frames(spine + ([spine[0], spine[1]] if closed_loop else []))[: len(spine)]
    rings = []
    for i, (p, r, (t, n, b)) in enumerate(zip(spine, radii, fr)):
        ring = []
        for k in range(segs):
            a = 2 * math.pi * k / segs
            rr = r * (bump(a, i / max(len(spine) - 1, 1)) if bump else 1)
            ring.append(p + n * math.cos(a) * rr + b * math.sin(a) * rr * squash)
        rings.append(ring)
    if closed_loop:
        rings.append(rings[0])
        verts = [[bm.verts.new(q) for q in ring] for ring in rings[:-1]]
        verts.append(verts[0])
        for a_, b_ in zip(verts, verts[1:]):
            for k in range(segs):
                f = bm.faces.new((a_[k], a_[(k + 1) % segs], b_[(k + 1) % segs], b_[k]))
                f.material_index = M[mat]
                f.smooth = True
        return
    start = spine[0] - fr[0][0] * radii[0] * 0.6 if round_ends else None
    end = spine[-1] + fr[-1][0] * radii[-1] * 0.6 if round_ends else None
    loft(rings, mat, start, end)


def fluff(amount, *freqs):
    """보송한 결: 각도 · 위치에 따라 살짝 오르내리는 반지름 배율"""
    def f(a, t):
        v = 0.0
        for i, fq in enumerate(freqs):
            v += math.sin(a * fq + t * (7 + 3 * i) + i * 1.7) / (i + 1)
        return 1 + amount * v
    return f


def curve(points, steps):
    """조절점을 부드럽게 잇는 곡선 (Catmull-Rom)"""
    pts = [Vector(p) for p in points]
    pts = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-2])
    return out


# ── 높이 1 기준으로 빚고, 마지막에 HEIGHT 로 줄입니다
def ring_revolve(center, loop, mat, segs=48, sy=1.0, bump=None):
    """닫힌 단면 (반지름, 높이) 고리를 세로축으로 돌린 도넛 모양 (털 밑단 등)"""
    c = Vector(center)
    rings = []
    for k in range(segs):
        a = 2 * math.pi * k / segs
        rr = bump(a, 0) if bump else 1
        rings.append([c + Vector((math.sin(a) * r * rr, -math.cos(a) * r * rr * sy, z)) for r, z in loop])
    verts = [[bm.verts.new(q) for q in ring] for ring in rings]
    n = len(loop)
    for i in range(segs):
        ra, rb = verts[i], verts[(i + 1) % segs]
        for j in range(n):
            f = bm.faces.new((ra[j], rb[j], rb[(j + 1) % n], ra[(j + 1) % n]))
            f.material_index = M[mat]
            f.smooth = True


def rounded_box(cx, cz, half_r, half_z, power=0.45, count=16):
    """모서리가 둥근 네모 단면 (반지름 방향 · 높이)"""
    out = []
    for k in range(count):
        a = 2 * math.pi * k / count
        c, s_ = math.cos(a), math.sin(a)
        out.append((cx + math.copysign(abs(c) ** power, c) * half_r, cz + math.copysign(abs(s_) ** power, s_) * half_z))
    return out


# 장화: 앞코가 둥글게 나온 낮은 덩어리 (검은 가죽)
for side in (-1, 1):
    blob((0.115 * side, -0.03, 0.0), [(0, 0.0), (0.088, 0.004), (0.1, 0.03), (0.095, 0.058), (0.075, 0.08), (0, 0.088)], "Santa_Boot", segs=32, sx=0.82, sy=1.2)
    # 빨간 바지 다리: 윗옷 털 밑단 아래로 짧게 보임, 위가 조금 넓음
    blob((0.11 * side, -0.005, 0.0), [(0, 0.05), (0.07, 0.055), (0.078, 0.1), (0.086, 0.16), (0.09, 0.21), (0, 0.23)], "Santa_Red", segs=28, sx=1.0, sy=0.95)

# 윗옷: 둥근 공이 아니라 아래가 살짝 퍼진 짧은 원통 (어깨는 수염 · 머리 밑으로 둥글게)
BODY = [(0, 0.19), (0.25, 0.2), (0.27, 0.24), (0.274, 0.32), (0.27, 0.41), (0.257, 0.49), (0.225, 0.56), (0.15, 0.615), (0, 0.635)]


def body_r(z):
    for (r1, z1), (r2, z2) in zip(BODY, BODY[1:]):
        if z1 <= z <= z2:
            return r1 + (r2 - r1) * (z - z1) / (z2 - z1)
    return 0.0


BODY_SY = 0.86
blob((0, 0, 0), BODY, "Santa_Red", segs=48, sy=BODY_SY)
# 윗옷 밑단의 두툼한 흰 털 띠 (아래로 살짝 퍼짐, 보송한 결)
ring_revolve((0, 0, 0), rounded_box(0.282, 0.205, 0.03, 0.045, 0.5, 18), "Santa_White", segs=56, sy=BODY_SY, bump=fluff(0.012, 9, 17))

# 허리띠: 윗옷을 따라 감기는 검은 띠 (모서리가 둥근)
belt = []
for z, out in ((0.3, 0.002), (0.306, 0.012), (0.318, 0.014), (0.342, 0.014), (0.354, 0.012), (0.36, 0.002)):
    r = body_r(z) + out
    belt.append([Vector((math.sin(a) * r, -math.cos(a) * r * BODY_SY, z)) for a in (2 * math.pi * k / 48 for k in range(48))])
loft(belt, "Santa_Belt", closed=True)
# 버클: 모서리가 둥근 네모 테두리 (금) + 가운데 띠 색 판
front_y = -body_r(0.33) * BODY_SY - 0.016
loop = []
for k in range(36):
    a = 2 * math.pi * k / 36
    x = math.copysign(abs(math.cos(a)) ** 0.35, math.cos(a)) * 0.042
    z = math.copysign(abs(math.sin(a)) ** 0.35, math.sin(a)) * 0.04
    loop.append((x, front_y - 0.004, 0.33 + z))
sweep(loop, [0.011] * 36, "Santa_Gold", segs=10, closed_loop=True)
blob((0, front_y + 0.002, 0.33), [(0, -0.028), (0.03, -0.024), (0.033, 0.0), (0.03, 0.024), (0, 0.028)], "Santa_Belt", segs=24, sx=0.95, sy=0.18)

# 팔: 짧은 소매가 어깨에서 허리띠 옆으로 내려옴 + 털 소매 끝 + 흰 장갑 낀 손
for side in (-1, 1):
    arm = curve([(0.19 * side, 0.0, 0.54), (0.26 * side, -0.01, 0.49), (0.295 * side, -0.035, 0.43), (0.305 * side, -0.05, 0.395)], 6)
    sweep(arm, [0.068 - 0.006 * i / (len(arm) - 1) for i in range(len(arm))], "Santa_Red", segs=24)
    tip = Vector(arm[-1])
    d = (Vector(arm[-1]) - Vector(arm[-3])).normalized()
    # 소매 끝 털: 옷 밑단 털 띠와 같은 매끈한 둥근 띠를 팔 방향으로 두름
    align = d.to_track_quat("Z", "Y").to_matrix().to_4x4()
    cuff_place = Matrix.Translation(tip + d * 0.004) @ align
    cuff = rounded_box(0.066, -0.006, 0.022, 0.034, 0.5, 16)  # 폭을 넓혀 팔 끝과 장갑 손목을 함께 덮음
    rings = []
    for k in range(36):
        a = 2 * math.pi * k / 36
        rings.append([cuff_place @ Vector((math.cos(a) * r, math.sin(a) * r, z)) for r, z in cuff])
    verts = [[bm.verts.new(q) for q in ring] for ring in rings]
    for i in range(36):
        ra, rb = verts[i], verts[(i + 1) % 36]
        for j in range(len(cuff)):
            f = bm.faces.new((ra[j], rb[j], rb[(j + 1) % len(cuff)], ra[(j + 1) % len(cuff)]))
            f.material_index = M["Santa_White"]
            f.smooth = True
    # 빨간 벙어리장갑: 통통한 손 덩어리 + 앞쪽 엄지
    hand = tip + d * 0.06
    # 장갑 손목: 소매 털 안쪽까지 들어가 이음새가 보이지 않게
    sweep([tip - d * 0.01, hand], [0.042, 0.044], "Santa_Glove", segs=20, round_ends=False)
    blob((hand.x, hand.y - 0.004, 0.0), [(0, hand.z - 0.052), (0.036, hand.z - 0.046), (0.053, hand.z - 0.016), (0.051, hand.z + 0.016), (0.038, hand.z + 0.036), (0, hand.z + 0.042)], "Santa_Glove", segs=24, sx=0.88, sy=1.0)
    thumb = curve([(hand.x - 0.022 * side, hand.y - 0.03, hand.z + 0.01), (hand.x - 0.036 * side, hand.y - 0.045, hand.z - 0.004), (hand.x - 0.04 * side, hand.y - 0.05, hand.z - 0.022)], 4)
    sweep(thumb, [0.021, 0.021, 0.02, 0.019, 0.018, 0.017, 0.016, 0.015, 0.014], "Santa_Glove", segs=14)

# 머리: 옆으로 넓은 둥근 얼굴
HEAD_C = Vector((0, 0.0, 0.0))
blob(HEAD_C, [(0, 0.6), (0.13, 0.615), (0.21, 0.66), (0.245, 0.74), (0.25, 0.81), (0.235, 0.88), (0.19, 0.94), (0.11, 0.98), (0, 0.99)], "Santa_Skin", segs=48, sx=1.0, sy=0.9)
for side in (-1, 1):
    blob((0.245 * side, 0.01, 0.0), [(0, 0.765), (0.03, 0.775), (0.042, 0.8), (0.035, 0.83), (0, 0.84)], "Santa_Skin", segs=20, sx=0.55, sy=1.0)


def face_y(x, z):
    """머리 앞면의 y (대략): 머리 옆모습을 앞쪽에서 잼"""
    prof = [(0.6, 0.0), (0.66, 0.21), (0.74, 0.245), (0.81, 0.25), (0.88, 0.235), (0.94, 0.19), (0.99, 0.0)]
    r = 0.0
    for (z1, r1), (z2, r2) in zip(prof, prof[1:]):
        if z1 <= z <= z2:
            r = r1 + (r2 - r1) * (z - z1) / (z2 - z1)
    return -math.sqrt(max(r * r - x * x, 0.0)) * 0.9


# 수염: 얼굴 아래를 감싸고 가슴까지 내려오는 보송한 덩어리. 앞쪽 윗부분은 입 높이에서 끝나 얼굴이 보이게
def beard_cut(p, a, t):
    front = math.cos(a)  # 1 = 정면
    # 아래쪽은 가운데로 모이며 앞 가운데가 살짝 뾰족하게 내려옴 (레퍼런스처럼)
    if p.z < 0.52:
        k = (0.52 - p.z) / 0.12
        p.x *= 1 - 0.3 * k ** 0.8
        side = abs(math.sin(a))  # 옆일수록 덜 내려와 가운데가 살짝 뾰족하게
        p.z -= 0.045 * max(0.0, front) ** 2 * (1 - side) * k
    if p.z > 0.715 and front > 0.2:
        # 얼굴 앞에서는 입 높이 위로 올라오지 않게 얼굴 안으로 눕힘
        k = min(1.0, (front - 0.2) / 0.5)
        p.z = p.z - (p.z - 0.715) * k
    return p


def beard_fur(a, t):
    # 보송한 결 + 아래쪽에 세로로 흐르는 수염 결
    return fluff(0.02, 7, 13)(a, t) + 0.022 * math.cos(a * 22) * max(0.0, 0.55 - t)


blob((0, -0.07, 0.0), [(0, 0.385), (0.14, 0.39), (0.23, 0.415), (0.28, 0.46), (0.3, 0.53), (0.302, 0.61), (0.29, 0.69), (0.26, 0.77), (0.21, 0.84), (0, 0.87)],
     "Santa_White", segs=64, sx=1.0, sy=0.72, bump=beard_fur, front_cut=beard_cut)
# 구레나룻: 귀 앞으로 모자 테두리까지
for side in (-1, 1):
    sweep(curve([(0.215 * side, -0.07, 0.72), (0.232 * side, -0.05, 0.8), (0.215 * side, -0.04, 0.88)], 5), [0.05, 0.048, 0.045, 0.04, 0.04, 0.038, 0.035, 0.035, 0.035, 0.032, 0.03],
          "Santa_White", segs=16, bump=fluff(0.08, 5, 9))

# 뒷머리: 모자 아래 뒤통수를 귀에서 귀까지 덮고 목덜미까지 내려오는 흰 머리카락 (산타는 대머리가 아님)
def hair_cut(p, a, t):
    front = math.cos(a)
    if front > -0.15:  # 앞쪽 절반은 머리 속으로 넣어 얼굴을 가리지 않게
        k = min(1.0, (front + 0.15) / 0.4)
        p.x *= 1 - 0.2 * k
        p.y *= 1 - 0.2 * k
    return p


blob((0, 0.012, 0.0), [(0, 0.6), (0.17, 0.62), (0.245, 0.67), (0.27, 0.74), (0.272, 0.81), (0.26, 0.88), (0.22, 0.93), (0, 0.95)],
     "Santa_White", segs=48, sx=1.0, sy=0.92, bump=fluff(0.03, 8, 13), front_cut=hair_cut)

# 콧수염: 가운데에서 양옆으로 퍼지며 끝이 위로 말림
for side in (-1, 1):
    spine = curve([(0.0, -0.232, 0.742), (0.06 * side, -0.232, 0.728), (0.12 * side, -0.212, 0.735), (0.16 * side, -0.185, 0.765), (0.165 * side, -0.175, 0.79)], 5)
    radii = [0.046 * (1 - 0.68 * (i / (len(spine) - 1)) ** 1.3) for i in range(len(spine))]
    sweep(spine, radii, "Santa_White", segs=18, squash=0.8)
# 입: 콧수염 아래 작은 미소
blob((0, -0.225, 0.0), [(0, 0.69), (0.03, 0.692), (0.042, 0.703), (0.036, 0.712), (0, 0.714)], "Santa_Mouth", segs=20, sx=1.0, sy=0.3)
# 코
blob((0, -0.24, 0.0), [(0, 0.74), (0.028, 0.745), (0.04, 0.765), (0.036, 0.786), (0.02, 0.797), (0, 0.8)], "Santa_Nose", segs=24, sx=1.08, sy=0.85)
# 볼터치 · 눈 · 눈의 빛 점 · 눈썹
for side in (-1, 1):
    x, z = 0.135 * side, 0.765
    blob((x, face_y(x, z) + 0.014, 0.0), [(0, z - 0.028), (0.03, z - 0.022), (0.04, z), (0.03, z + 0.022), (0, z + 0.028)], "Santa_Blush", segs=20, sx=1.0, sy=0.22)
    x, z = 0.085 * side, 0.83
    blob((x, face_y(x, z) + 0.008, 0.0), [(0, z - 0.03), (0.017, z - 0.025), (0.024, z), (0.017, z + 0.025), (0, z + 0.03)], "Santa_Eye", segs=20, sx=1.0, sy=0.55)
    blob((x + 0.007, face_y(x, z) - 0.006, 0.0), [(0, z + 0.006), (0.005, z + 0.008), (0.007, z + 0.012), (0.005, z + 0.016), (0, z + 0.018)], "Santa_White", segs=10, sx=1.0, sy=0.5)
    brow = curve([(0.05 * side, face_y(0.05, 0.885) + 0.004, 0.878), (0.09 * side, face_y(0.09, 0.892) + 0.002, 0.893), (0.13 * side, face_y(0.13, 0.885) + 0.004, 0.882)], 4)
    sweep(brow, [0.014, 0.017, 0.019, 0.019, 0.018, 0.016, 0.014, 0.012, 0.01], "Santa_White", segs=12, squash=0.75)

# 모자: 털 테두리 (보송한 고리)
brim = [(0.235 * math.sin(a), -0.235 * math.cos(a) * 0.92 + 0.005, 0.915 + 0.012 * math.cos(a)) for a in [2 * math.pi * k / 40 for k in range(40)]]
sweep(brim, [0.058] * 40, "Santa_White", segs=16, closed_loop=True, bump=fluff(0.02, 6, 11), squash=0.85)
# 모자 몸통: 레퍼런스처럼 한 덩어리 곡선. 털 테두리 위로 둥글게 솟은 몸통이 그대로 오른쪽으로 흘러가며 가늘어지고,
# 머리 오른쪽 바깥으로 둥글게 늘어져 끝에 방울이 매달립니다. 접힌 자국 · 꺾인 곳 없이 굵기와 휘는 정도가 한 번에 이어집니다.
# 단면 고리가 위로 갈수록 오른쪽으로 기울고(theta), 고리 가운데는 고리가 바라보는 쪽으로 이어집니다.
# 휘는 정도는 가는 쪽에서 조금 더 크게(u^1.3) 해서, 굵은 몸통에서는 안쪽이 겹치지 않습니다.
HAT_LEN = 0.64  # 모자 가운데 선의 길이
HAT_R = 0.236  # 털 테두리 위 모자 반지름
HAT_TURN = math.radians(160)  # 테두리에서 꼭지 끝까지 휘는 각도 (끝이 아래를 향함)
HAT_STRAIGHT = 0.15  # 테두리 위 이만큼(비율)은 기울지 않고 좌우 대칭으로 섬. 그 위부터 천천히 휘기 시작
hat_rings = []
center = Vector((0.0, 0.012, 0.93))
steps = 72
prev_theta = 0.0
for i in range(steps + 1):
    u = i / steps
    bend = max(0.0, (u - HAT_STRAIGHT) / (1 - HAT_STRAIGHT))
    theta = HAT_TURN * bend ** 1.5  # 굵은 쪽에서는 덜, 가는 쪽에서 더 휘어 안쪽이 눌려 모서리가 생기지 않게
    if i:
        mid = (theta + prev_theta) / 2
        center = center + Vector((math.sin(mid), 0.0, math.cos(mid))) * HAT_LEN / steps
    prev_theta = theta
    # 아래는 머리를 감싸며 둥글게 부풀었다가, 꼭지로 매끈하게 가늘어짐
    # (부풂은 sin² 이라 시작 · 끝 모두 기울기 0 으로 이어져 모서리가 생기지 않음)
    r = HAT_R * (1 + 0.1 * math.sin(math.pi * min(u / 0.6, 1.0)) ** 2) * (1 - u) ** 1.25 + 0.026
    side = Vector((math.cos(theta), 0.0, -math.sin(theta)))
    hat_rings.append([center + side * math.sin(a) * r + Vector((0, -math.cos(a) * r * 0.94, 0)) for a in (2 * math.pi * k / 56 for k in range(56))])
tip_center = center + Vector((math.sin(prev_theta), 0.0, math.cos(prev_theta))) * 0.02
hat_verts = loft(hat_rings, "Santa_Red", end_pole=tip_center)
# 표면을 한 번 더 부드럽게 다듬어 윤곽에 각이 남지 않게 (테두리에 닿는 아래 몇 줄은 그대로)
movable = [v for ring in hat_verts[4:] for v in ring]
for _ in range(12):
    bmesh.ops.smooth_laplacian_vert(bm, verts=movable, lambda_factor=0.6, lambda_border=0.0, use_x=True, use_y=True, use_z=True, preserve_volume=True)
# 굵은 쪽에서 천천히 휘게 한 만큼 높아진 모자를, 털 테두리 기준으로 세로만 살짝 눌러 낮춤 (매끈함은 그대로)
HAT_SQUASH = 0.84
hat_all = {v for ring in hat_verts for v in ring} | {v for v in bm.verts if (v.co - tip_center).length < 1e-6}
for v in hat_all:
    v.co.z = 0.93 + (v.co.z - 0.93) * HAT_SQUASH
tip_center.z = 0.93 + (tip_center.z - 0.93) * HAT_SQUASH
# 방울: 늘어진 꼭지 끝에 매달림
# 옆모습 점을 촘촘히 해서 각진 다면체처럼 보이지 않게
POM = [(0.07 * math.sin(math.pi * k / 16), -0.068 * math.cos(math.pi * k / 16)) for k in range(17)]
blob(tip_center + Vector((math.sin(prev_theta), 0.0, math.cos(prev_theta))) * 0.04, POM, "Santa_White", segs=40, bump=fluff(0.02, 7, 12))
print("hat tip", [round(v, 3) for v in tip_center])

# ── 크기 · 자리 맞추기
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
top = max(v.co.z for v in bm.verts)
scale = HEIGHT / top
ground = bpy.data.objects.get("Snow_Ground")
gz = 0.1
if ground:
    inv = ground.matrix_world.inverted()
    hit, loc, *_ = ground.ray_cast(inv @ Vector((PLACE[0], PLACE[1], 3)), (inv.to_3x3() @ Vector((0, 0, -1))).normalized())
    if hit:
        gz = (ground.matrix_world @ loc).z
bmesh.ops.transform(bm, verts=bm.verts, matrix=Matrix.Translation((PLACE[0], PLACE[1], gz - 0.004)) @ Matrix.Rotation(math.radians(FACING), 4, "Z") @ Matrix.Scale(scale, 4))

old = bpy.data.objects.get("Santa")
if old:
    data = old.data
    bpy.data.objects.remove(old)
    bpy.data.meshes.remove(data)
mesh = bpy.data.meshes.new("Santa")
bm.to_mesh(mesh)
bm.free()
for n in NAMES:
    mesh.materials.append(material(n))
obj = bpy.data.objects.new("Santa", mesh)
bpy.context.scene.collection.objects.link(obj)
mesh.calc_loop_triangles()
print("santa tris", len(mesh.loop_triangles), "ground", round(gz, 3))
