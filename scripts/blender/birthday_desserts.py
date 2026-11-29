# 생일 스노우볼의 케이크 둘레에 선물 상자 대신 놓을 수 있는 컵케이크 · 마카롱을 만듭니다. (이민정, 2026-11-29)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_desserts.py", encoding="utf-8").read())
# 몇 번을 실행해도 같은 결과가 나옵니다 (있던 Desserts 물체를 지우고 다시 만듭니다).
#
# - 선물 상자(Gift_*)와 같은 자리를 쓰므로 Blender 에서는 둘이 겹쳐 보입니다. 웹에서는 꾸미기에서 고른 하나만 보입니다.
# - 컵케이크 · 마카롱을 묶음(CLUSTERS)으로 케이크 둘레에 놓습니다. 묶음 안은 바짝, 묶음 사이는 고르게 띄우고, 서로 · 고깔모자 · 풍선 추와 겹치지 않습니다.
# - 웹에서는 꾸미기의 "디저트"(소품 값 "desserts")로 켜고 끕니다. "선물"을 켜면 꺼집니다 (lib/theme.ts 의 toggleProp, SnowGlobeGlb.tsx 가 w_Desserts 를 숨김).
#
# 모양 (레퍼런스 이미지를 보고 맞춤)
# - 컵케이크: 세로 주름마다 색이 다른 줄무늬 종이컵(윗단은 지그재그) · 컵 위로 살짝 보이는 빵 ·
#   별깍지로 돌려 짠 것처럼 결(골)이 난 넓적한 크림 띠가 세 바퀴쯤 감겨 올라가 뾰족하게 끝남 · 길쭉한 파스텔 스프링클 · 몇 개에만 꼭지 달린 체리
# - 마카롱: 뚱카롱처럼 볼록한 윗덮개 · 덮개 아래 우글거리는 테두리(피에) · 덮개 가장자리까지 찬 두툼한 흰 크림 · 조금 낮은 아랫덮개. 두 개 쌓기 · 하나 · 옆에 기대기를 섞음

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

COLLECTION = bpy.data.collections["SnowGlobe"]
GROUND = 0.04  # 받침대 윗면 (선물 상자가 놓였던 높이)
SCALE = 1.35  # 디저트 전체 크기 (선물 상자와 비슷한 부피로 보이게)
CHERRY_ON = {0, 3, 5, 7}  # 체리를 올리는 컵케이크 (몇 개에만)

# 케이크 · 고깔모자와 같은 파스텔. 웹의 밝은 조명에서 옅어 보이지 않게 조금 진하게 둡니다
COLORS = {
    "Dessert_Wrap_Pink": ("#F2A7BE", 0.5),
    "Dessert_Wrap_Blue": ("#9FD0EC", 0.5),
    "Dessert_Wrap_Butter": ("#F2D486", 0.5),
    "Dessert_Wrap_Lilac": ("#C3B1EA", 0.5),
    "Dessert_Sponge": ("#E9C58F", 0.75),
    "Dessert_Cream_Pink": ("#F5A9C0", 0.35),
    "Dessert_Cream_White": ("#FFF6EC", 0.35),
    "Dessert_Cream_Lilac": ("#D2C1F0", 0.35),
    "Dessert_Cream_Mint": ("#B5E3D5", 0.35),
    "Dessert_Cherry": ("#D3243A", 0.12),
    "Dessert_Stem": ("#7A4A2A", 0.6),
    "Dessert_Dot_Pink": ("#F59AB8", 0.3),
    "Dessert_Dot_Blue": ("#86C3EE", 0.3),
    "Dessert_Dot_Yellow": ("#FFF1D6", 0.3),
    "Dessert_Dot_Green": ("#86D4AE", 0.3),
    "Dessert_Dot_Purple": ("#B59CEB", 0.3),
    "Dessert_Mac_Pink": ("#F2AFC2", 0.55),
    "Dessert_Mac_Mint": ("#A8DCCD", 0.55),
    "Dessert_Mac_Lilac": ("#CDBDEE", 0.55),
    "Dessert_Mac_Butter": ("#F3D693", 0.55),
    "Dessert_Mac_Cream": ("#FFF9F2", 0.5),
}
NAMES = list(COLORS)
M = {name: i for i, name in enumerate(NAMES)}


def srgb(hex_color):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [lin(int(hex_color[i : i + 2], 16)) for i in (1, 3, 5)] + [1]


def material(name):
    hex_color, rough = COLORS[name]
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb(hex_color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = 0.0
    mat.diffuse_color = srgb(hex_color)
    return mat


def grid(bm, rings, mat, closed=True, face_mat=None):
    """점 고리들을 차례로 이어 면을 만듭니다. face_mat(고리 번호, 칸 번호) 로 칸마다 재질을 고를 수 있습니다."""
    n = len(rings[0])
    for i in range(len(rings) - 1):
        for s in range(n if closed else n - 1):
            face = bm.faces.new((rings[i][s], rings[i][(s + 1) % n], rings[i + 1][(s + 1) % n], rings[i + 1][s]))
            face.material_index = face_mat(i, s) if face_mat else mat
            face.smooth = True


def revolve(bm, place, profile, segments, mat, radial=None):
    """옆모습 (반지름, 높이) 점들을 세로축으로 돌려 만든 면. radial(각도, 점 번호) 로 반지름을 고칠 수 있습니다."""
    rings = []
    for i, (r, z) in enumerate(profile):
        ring = []
        for s in range(segments):
            a = 2 * math.pi * s / segments
            rr = r * (radial(a, i) if radial else 1)
            ring.append(bm.verts.new(place @ Vector((math.cos(a) * rr, math.sin(a) * rr, z))))
        rings.append(ring)
    grid(bm, rings, mat)
    return rings


def cap(bm, ring, mat):
    face = bm.faces.new(ring)
    face.material_index = mat


def ball(bm, center, radius, mat, subdivisions=2, squash=1.0):
    made = bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=radius)
    for v in made["verts"]:
        v.co = center + Vector((v.co.x, v.co.y, v.co.z * squash))
    for face in {f for v in made["verts"] for f in v.link_faces}:
        face.material_index = mat
        face.smooth = True


# ── 컵케이크
CUP_R = 0.07  # 컵 아래 반지름
CUP_TOP = CUP_R * 1.3  # 컵 위 반지름
CUP_H = 0.085
PLEATS = 24  # 세로 주름 수 (주름 하나가 줄무늬 한 칸)
WRAP_ORDER = ["Dessert_Wrap_Pink", "Dessert_Wrap_Blue", "Dessert_Wrap_Butter", "Dessert_Wrap_Lilac"]
SPONGE_TOP = CUP_H + 0.01  # 컵 위로 보이는 빵의 가장자리 높이 (레퍼런스처럼 얇은 띠만 보이게)

# 크림 띠: 별깍지로 짠 크림. 바깥에서 시작해 안쪽으로 감기며 올라가 꼭대기에서 뾰족하게 끝납니다.
# 띠의 단면은 넓적한 타원에 골(결)이 RIDGES 줄 나 있고, 바깥쪽이 아래로 숙어 있어 윗단 띠가 아랫단 위에 접히듯 얹힙니다.
TURNS = 2.4
FROST_R = 0.071  # 첫 바퀴 띠 가운데의 반지름
FROST_RISE = 0.118
TUBE = 0.033  # 띠 굵기
BAND_W = 1.18  # 단면 가로 (굵기 대비)
BAND_H = 0.98  # 단면 세로: 통통하게
BAND_TILT = math.radians(-14)  # 단면을 바깥쪽이 아래로 가게 기울임
RIDGES = 5  # 단면의 골 수 (별깍지의 날 수)
RIDGE_DEPTH = 0.15
AROUND = 20  # 단면 둘레 점 수 (골 하나에 네 점. 웹 용량 때문에 결이 보이는 최소한으로)


def frost_path(u, swirl):
    """크림 띠의 u(0 → 1) 자리: 띠 가운데, 바깥 방향, 굵기"""
    a = swirl + 2 * math.pi * TURNS * u
    radius = FROST_R * (1 - u**2) ** 0.7 + 0.003  # 둘째 단까지는 넓게, 꼭대기에서 둥글게 모임
    z = SPONGE_TOP + 0.014 + FROST_RISE * u**0.92
    tube = TUBE * (1 - 0.35 * u)
    tube *= min(1.0, 0.4 + u / 0.04 * 0.6)  # 짜기 시작한 끝은 가늘게
    tube *= min(1.0, ((1 - u) / 0.12) ** 0.6 + 0.1)  # 꼭대기는 뾰족하게
    z += 0.018 * max(0.0, (u - 0.88) / 0.12) ** 1.5  # 끝이 살짝 들려 올라감
    out = Vector((math.cos(a), math.sin(a), 0))
    return Vector((out.x * radius, out.y * radius, z)), out, tube


def band_offset(out, phi, tube, u, lift=0.0):
    """크림 띠 단면 위의 한 점 (띠 가운데에서 본 자리). phi 는 단면을 도는 각도 (0 = 바깥, π/2 = 위)"""
    groove = 1 + RIDGE_DEPTH * math.cos(RIDGES * phi + u * 2.4)  # 골이 띠를 따라 아주 살짝 비틀리며 이어짐
    x, y = math.cos(phi) * BAND_W * groove, math.sin(phi) * BAND_H * groove
    c, s = math.cos(BAND_TILT), math.sin(BAND_TILT)
    x, y = x * c - y * s, x * s + y * c
    grow = (tube + lift) / max(tube, 1e-6)
    return out * x * tube * grow + Vector((0, 0, 1)) * y * tube * grow


def frost_point(u, phi, swirl, lift=0.0):
    """크림 띠 겉면의 한 점. lift 만큼 겉면 밖으로 띄움"""
    center, out, tube = frost_path(u, swirl)
    return center + band_offset(out, phi, tube, u, lift)


def add_cupcake(bm, origin, yaw, size, cream, stripe_shift, cherry, rng):
    place = Matrix.Translation(origin) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(size * SCALE, 4)
    seg = PLEATS * 4
    fold = [1, 0, -1, 0]  # 주름 하나 안에서 바깥 · 가운데 · 안 · 가운데
    # 종이컵 바깥: 주름진 원뿔대, 윗단은 주름 끝마다 솟은 지그재그
    rings = []
    for k, t in enumerate((0, 0.5, 1)):
        r = CUP_R + (CUP_TOP - CUP_R) * t
        ring = []
        for s in range(seg):
            a = 2 * math.pi * s / seg
            rr = r * (1 + 0.035 * fold[s % 4])
            z = CUP_H * t + (0.006 * fold[s % 4] if k == 2 else 0)
            ring.append(bm.verts.new(place @ Vector((math.cos(a) * rr, math.sin(a) * rr, z))))
        rings.append(ring)
    stripe = lambda i, s: M[WRAP_ORDER[(s // 4 + stripe_shift) % 4]]
    grid(bm, rings, 0, face_mat=stripe)
    # 컵 안쪽 벽: 위에서 봤을 때 종이 두께가 보이게
    inner = [bm.verts.new(place @ Vector((math.cos(2 * math.pi * s / seg) * CUP_TOP * 0.95, math.sin(2 * math.pi * s / seg) * CUP_TOP * 0.95, CUP_H - 0.004))) for s in range(seg)]
    grid(bm, [inner, rings[2]], 0, face_mat=stripe)
    cap(bm, list(reversed(rings[0])), M[WRAP_ORDER[stripe_shift % 4]])
    # 빵: 컵 위로 둥글게 부푼 머리
    dome = [(CUP_TOP * 0.95, CUP_H - 0.006), (CUP_TOP * 0.99, SPONGE_TOP - 0.008), (CUP_TOP * 0.96, SPONGE_TOP + 0.004), (CUP_TOP * 0.7, SPONGE_TOP + 0.018), (0.002, SPONGE_TOP + 0.024)]
    revolve(bm, place, dome, 32, M["Dessert_Sponge"])

    # 크림: 결이 있는 넓적한 띠를 감아 올림
    swirl = rng.uniform(0, 2 * math.pi)
    steps = int(TURNS * 18)
    tube_rings = []
    for i in range(steps + 1):
        u = i / steps
        tube_rings.append([bm.verts.new(place @ frost_point(u, 2 * math.pi * k / AROUND, swirl)) for k in range(AROUND)])
    grid(bm, tube_rings, M[cream])
    cap(bm, list(reversed(tube_rings[0])), M[cream])
    cap(bm, tube_rings[-1], M[cream])
    # 맨 아래 한 바퀴: 띠는 감아 올라가므로 첫 바퀴 아래에 빵이 드러나는 틈이 생깁니다. 같은 결의 크림 고리를 깔아 빵 위를 빈틈없이 덮습니다
    base_rings = []
    for j in range(24):
        a = swirl + 2 * math.pi * j / 24
        out = Vector((math.cos(a), math.sin(a), 0))
        center = out * (FROST_R + 0.001) + Vector((0, 0, SPONGE_TOP + 0.01))
        base_rings.append([bm.verts.new(place @ (center + band_offset(out, 2 * math.pi * k / AROUND, TUBE, j / 24))) for k in range(AROUND)])
    grid(bm, base_rings + [base_rings[0]], M[cream])
    # 띠 안쪽을 메우는 크림 (띠 사이로 속이 비어 보이지 않게)
    core = [(FROST_R * 0.95, SPONGE_TOP + 0.004), (FROST_R * 0.85, SPONGE_TOP + 0.055), (FROST_R * 0.5, SPONGE_TOP + 0.1), (0.002, SPONGE_TOP + 0.125)]
    revolve(bm, place, core, 32, M[cream])

    # 스프링클: 길쭉한 파스텔 막대를 크림 띠의 바깥 · 윗면에 여러 방향으로 얹음
    dots = ["Dessert_Dot_Pink", "Dessert_Dot_Blue", "Dessert_Dot_Yellow", "Dessert_Dot_Green", "Dessert_Dot_Purple"]
    for k in range(16):
        u = rng.uniform(0.05, 0.86)
        phi = rng.uniform(-0.15, 1.5)
        spot = frost_point(u, phi, swirl, lift=0.002)
        along = (frost_path(u + 0.01, swirl)[0] - frost_path(u - 0.01, swirl)[0]).normalized()
        normal = (spot - frost_path(u, swirl)[0]).normalized()
        along = Matrix.Rotation(rng.uniform(-1.2, 1.2), 3, normal) @ along
        side = normal.cross(along).normalized()
        turn = Matrix((along, side, normal)).transposed()  # 막대의 길이 방향 = along
        rod = bmesh.ops.create_icosphere(bm, subdivisions=1, radius=1)
        for v in rod["verts"]:
            v.co = place @ (spot + turn @ Vector((v.co.x * 0.0115, v.co.y * 0.0042, v.co.z * 0.0042)))
        for face in {f for v in rod["verts"] for f in v.link_faces}:
            face.material_index = M[dots[k % 5]]
            face.smooth = True

    # 체리: 꼭대기에 얹고, 꼭지가 비스듬히 솟음
    if cherry:
        top, _, _ = frost_path(1.0, swirl)
        cherry_c = top + Vector((0, 0, 0.012))
        ball(bm, place @ cherry_c, 0.024 * size * SCALE, M["Dessert_Cherry"], subdivisions=2, squash=0.9)
        prev = None
        for i in range(9):
            t = i / 8
            p = cherry_c + Vector((0.022 * t**1.6, 0.004 * t, 0.018 + 0.045 * t - 0.01 * t * t))
            ring = [bm.verts.new(place @ (p + Vector((math.cos(a), math.sin(a), 0)) * 0.0024)) for a in (2 * math.pi * q / 6 for q in range(6))]
            if prev:
                grid(bm, [prev, ring], M["Dessert_Stem"])
            prev = ring
        cap(bm, prev, M["Dessert_Stem"])


# ── 마카롱
MAC_R = 0.055
MAC_CREAM = 0.3  # 크림 반 두께 (반지름 대비). 뚱카롱처럼 두툼하게
MAC_FOOT = 0.13  # 피에(우글거리는 테두리) 높이
MAC_TOP = 0.55  # 윗덮개 지붕 높이: 볼록하게
MAC_BOTTOM = 0.3  # 아랫덮개 지붕 높이
MAC_HALF_UP = (MAC_CREAM * 0.8 + MAC_FOOT + MAC_TOP) * MAC_R  # 가운데에서 꼭대기까지 (덮개는 크림 두께의 0.8 에서 시작)
MAC_HALF_DOWN = (MAC_CREAM * 0.8 + MAC_FOOT + MAC_BOTTOM) * MAC_R


def add_macaron(bm, place, color, seed):
    R = MAC_R
    shell, cream = M[color], M["Dessert_Mac_Cream"]
    # 크림: 덮개보다 조금 안으로 들어간, 옆이 둥글게 부푼 두툼한 원판
    c = MAC_CREAM * R
    profile = [(0.85 * R, -c), (0.95 * R, -0.75 * c), (0.99 * R, -0.35 * c), (1.0 * R, 0), (0.99 * R, 0.35 * c), (0.95 * R, 0.75 * c), (0.85 * R, c)]
    rings = revolve(bm, place, profile, 24, cream)
    cap(bm, list(reversed(rings[0])), cream)
    cap(bm, rings[-1], cream)
    for side, dome_h in ((1, MAC_TOP), (-1, MAC_BOTTOM)):
        base = MAC_CREAM * 0.8
        # 피에: 크림 바로 위에서 바깥으로 부풀었다가 덮개 가장자리로 이어짐. 오돌토돌하게
        foot = [(0.84, base), (0.98, base + 0.025), (1.05, base + 0.06), (1.04, base + 0.1), (0.99, base + MAC_FOOT)]
        # 지붕: 가장자리는 둥글고 위는 넓게 판판한 모양 (초타원)
        n = 2.15  # 2 에 가까울수록 둥글게 부푼 지붕
        roof = []
        for k in range(1, 6):
            th = k / 5 * math.pi / 2
            roof.append((0.99 * math.cos(th) ** (2 / n), base + MAC_FOOT + dome_h * math.sin(th) ** (2 / n)))
        roof[-1] = (0.004, roof[-1][1])
        profile = [(r * R, side * z * R) for r, z in foot + roof]
        rough = random.Random(seed * 7 + side)
        phase = [rough.uniform(0, 6.3) for _ in range(4)]

        def ruffle(a, i):
            if i == 0 or i >= len(foot):
                return 1
            # 테두리 가운데 두 줄이 가장 우글거리고, 위아래로 갈수록 덜합니다
            # 무늬가 칸 수(32)에 비해 너무 촘촘하면 뾰족하게 깨지므로, 칸 4개 이상에 한 번 오르내리는 굵은 혹들을 섞습니다
            bump = 0.55 * math.sin(a * 8 + phase[0] + 1.7 * i) + 0.35 * math.sin(a * 7 + phase[1] - 2.3 * i) + 0.3 * math.sin(a * 3 + phase[2] + i)
            return 1 + (0.04 if i in (2, 3) else 0.022) * bump

        shell_rings = revolve(bm, place, profile, 32, shell, ruffle)
        cap(bm, shell_rings[0], shell)


def add_macaron_stack(bm, origin, yaw, colors, seed):
    """마카롱을 곧게 쌓되, 위로 갈수록 조금씩 어긋나고 살짝 기울게. 바닥에서 차지하는 넓이는 MAC_FOOTPRINT 안"""
    turn = Matrix.Translation(origin) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Scale(SCALE, 4)
    for i, color in enumerate(colors):
        z = MAC_HALF_DOWN + i * (MAC_HALF_UP + MAC_HALF_DOWN + 0.001)
        place = turn @ Matrix.Translation((0.004 * i, -0.003 * i, z)) @ Matrix.Rotation(math.radians(2 - 5 * i), 4, "X")
        add_macaron(bm, place, color, seed * 5 + i)


LEAN = math.radians(68)  # 기대는 마카롱이 바닥에서 일어선 각도


def add_leaning_macaron(bm, origin, toward, color, seed):
    """옆의 디저트 쪽으로 기대어 선 마카롱. toward: 기댈 쪽 (바닥 위 방향)"""
    d = Vector((toward.x, toward.y, 0)).normalized()
    axis = Vector((0, 0, 1)).cross(d)
    R = MAC_R * SCALE
    # 윗가장자리가 기댈 쪽으로 넘어가게 세웁니다 (아랫덮개가 기댈 쪽을 바라봄). 반대편 아래 가장자리가 바닥에 닿도록
    # 가운데 높이 = 반지름 · sin + 아랫덮개 두께 · cos
    height = R * math.sin(LEAN) + MAC_HALF_DOWN * SCALE * math.cos(LEAN)
    place = Matrix.Translation(origin + Vector((0, 0, height))) @ Matrix.Rotation(-LEAN, 4, axis) @ Matrix.Scale(SCALE, 4)
    add_macaron(bm, place, color, seed)


# 바닥에서 차지하는 원의 반지름 (겹침 검사용)
CUP_FOOTPRINT = (FROST_R + 0.003 + TUBE * BAND_W * (1 + RIDGE_DEPTH)) * SCALE  # 크림이 컵 밖으로 넘친 데까지
MAC_FOOTPRINT = (MAC_R * 1.09 + 0.006) * SCALE  # 피에의 우글거림 + 쌓을 때 어긋남
CAKE_EDGE = 0.79  # 케이크 밑 크림의 바깥 반지름
GAP = 0.012  # 이웃 사이 최소 간격
# 움직이지 않는 것: 고깔모자 (birthday_party.py 의 HATS), 풍선 줄 끝의 추 (Balloons_L · R 의 바닥)
OBSTACLES = [(Vector((-0.36, -0.80, 0)), 0.13), (Vector((0.37, -0.79, 0)), 0.115), (Vector((-0.95, 0.1, 0)), 0.055), (Vector((0.956, 0.1, 0)), 0.055)]

# 디저트 자리는 아래에서 새로 정합니다 (선물 상자는 그대로 둠)
# 디저트 묶음: 규칙적으로 번갈아 놓지 않고, 컵케이크끼리 붙은 묶음 · 마카롱과 컵케이크 묶음 · 혼자 놓인 것을 섞습니다.
# cup: 컵케이크 (숫자는 크기, 제각각), stack: 마카롱 두 개 쌓음, one: 마카롱 하나, lean: 앞 디저트에 기댄 마카롱
# 묶음 안은 바짝 붙이고(TIGHT, 기댄 마카롱은 LEAN_GAP), 묶음 사이에 남는 자리를 고르게 나눕니다.
CLUSTERS = [
    [("cup", 1.04), ("cup", 0.8)],
    [("stack", 0), ("lean", 0)],
    [("cup", 0.92)],
    [("one", 0), ("cup", 0.86), ("cup", 1.02)],
    [("stack", 0)],
    [("cup", 0.95), ("lean", 0)],
    [("cup", 1.0), ("cup", 0.84), ("one", 0)],
    [("stack", 0), ("cup", 0.9)],
]
TIGHT = 0.008  # 묶음 안의 틈
LEAN_GAP = 0.003  # 기댄 마카롱과 기댄 대상 사이 (닿을 듯 말 듯)
# 기댄 마카롱이 기댄 반대쪽으로 차지하는 넓이 (윗덮개가 그쪽을 향함)
LEAN_FOOTPRINT = (MAC_R * math.cos(LEAN) + MAC_HALF_UP * math.sin(LEAN) + 0.004) * SCALE


def lean_need(x):
    """기댄 마카롱 가운데와 기댄 대상 x 가운데 사이 거리 (닿기 직전까지)"""
    # 윗가장자리는 크림 높이에서, 아랫덮개 옆면은 컵 · 마카롱 옆면 높이에서 닿습니다. 둘 중 먼저 닿는 쪽
    rim = MAC_R * SCALE * math.cos(LEAN) + x["foot"]
    body = x["foot"] if not x["cup"] else CUP_TOP * 1.035 * SCALE * x["size"]
    side = MAC_HALF_DOWN * SCALE * math.sin(LEAN) + body
    return max(rim, side) + LEAN_GAP


def make_item(kind, size):
    cup = kind == "cup"
    foot = CUP_FOOTPRINT * size if cup else (LEAN_FOOTPRINT if kind == "lean" else MAC_FOOTPRINT)
    # 케이크에 닿지 않을 만큼 떨어진 둘레
    return {"kind": kind, "cup": cup, "size": size, "foot": foot, "radius": CAKE_EDGE + foot + 0.01, "angle": 0.0}


clusters = [[make_item(kind, size) for kind, size in group] for group in CLUSTERS]
items = [item for group in clusters for item in group]


def where(item):
    return Vector((math.cos(item["angle"]) * item["radius"], math.sin(item["angle"]) * item["radius"], 0))


def apart(r1, f1, r2, f2, gap=GAP, need=None):
    """반지름 r1 · r2 둘레에 놓인 두 원(바닥 반지름 f1 · f2)이 gap 을 두고 떨어지려면 벌어져야 하는 각도 (need 를 주면 그 거리)"""
    need = f1 + f2 + gap if need is None else need
    c = (r1 * r1 + r2 * r2 - need * need) / (2 * r1 * r2)
    return math.acos(max(-1.0, min(1.0, c)))


def inner(x, y):
    """묶음 안 이웃한 두 디저트 사이 각도. 기댄 마카롱은 기댄 대상에 닿기 직전까지 붙입니다"""
    if y["kind"] == "lean":
        return apart(x["radius"], 0, y["radius"], 0, need=lean_need(x))
    return apart(x["radius"], x["foot"], y["radius"], y["foot"], TIGHT)


def span(group):
    """묶음 하나가 차지하는 각도 (첫 디저트 가운데 → 마지막 디저트 가운데)"""
    return sum(inner(x, y) for x, y in zip(group, group[1:]))


# 장애물을 각도 순으로 (위에서 볼 때 시계 반대 방향). 장애물 사이의 세 구간에 묶음을 나눠 놓습니다.
# 앞쪽 리본 매듭 앞(두 고깔모자 사이)은 비워 둡니다.
stops = sorted(((math.atan2(p.y, p.x) % (2 * math.pi), p.length, r) for p, r in OBSTACLES), key=lambda t: t[0])
hat_r = math.atan2(OBSTACLES[1][0].y, OBSTACLES[1][0].x) % (2 * math.pi)
start = next(i for i, t in enumerate(stops) if abs(t[0] - hat_r) < 1e-6)
stops = stops[start:] + stops[:start]  # 오른쪽 고깔모자부터
arcs = []
for k in range(3):  # 오른쪽 모자 → 오른쪽 추 → 왼쪽 추 → 왼쪽 모자
    a, b = stops[k], stops[k + 1]
    arcs.append((a, b, (b[0] - a[0]) % (2 * math.pi)))


def plan(cuts):
    """묶음을 cuts 에서 잘라 세 구간에 나눴을 때, 구간마다 묶음 사이에 남는 각도"""
    result = []
    bounds = [0, *cuts, len(clusters)]
    for (a, b, length), lo, hi in zip(arcs, bounds, bounds[1:]):
        groups = clusters[lo:hi]
        if not groups:
            result.append((length, []))
            continue
        first, last = groups[0][0], groups[-1][-1]
        need = apart(a[1], a[2], first["radius"], first["foot"]) + apart(last["radius"], last["foot"], b[1], b[2])
        need += sum(span(g) for g in groups)
        need += sum(apart(g[-1]["radius"], g[-1]["foot"], h[0]["radius"], h[0]["foot"]) for g, h in zip(groups, groups[1:]))
        result.append(((length - need) / (len(groups) + 1), groups))
    return result


# 묶음 순서를 한 칸씩 돌려 보며, 세 구간 모두에 묶음 사이 틈이 가장 넉넉하게 남는 순서 · 자르는 곳을 고릅니다
n = len(clusters)
original = clusters
choices = []
for shift in range(n):
    clusters = original[shift:] + original[:shift]
    for c1 in range(n + 1):
        for c2 in range(c1, n + 1):
            choices.append((min(slack for slack, _ in plan((c1, c2))), shift, (c1, c2)))
_, shift, best = max(choices)
clusters = original[shift:] + original[:shift]
items = [item for group in clusters for item in group]
for (a, b, length), (slack, groups) in zip(arcs, plan(best)):
    angle, prev = a[0], (a[1], a[2])
    for group in groups:
        angle += apart(prev[0], prev[1], group[0]["radius"], group[0]["foot"]) + slack
        group[0]["angle"] = angle
        for x, y in zip(group, group[1:]):
            angle += inner(x, y)
            y["angle"] = angle
        prev = (group[-1]["radius"], group[-1]["foot"])
# 기댄 마카롱은 바로 앞 디저트 쪽으로 기댑니다
for group in clusters:
    for x, y in zip(group, group[1:]):
        if y["kind"] == "lean":
            y["toward"] = where(x) - where(y)
            y["leans_on"] = x
# 겹침 검사. 기댄 마카롱과 기댄 대상은 lean_need 로 따로 잽니다 (기댄 쪽으로는 바닥 원보다 덜 차지함)
pairs = [(a, b) for a in items for b in items if a is not b and b.get("leans_on") is not a and a.get("leans_on") is not b]
worst = min((where(a) - where(b)).length - a["foot"] - b["foot"] for a, b in pairs)
lean_gaps = [round((where(y) - where(y["leans_on"])).length - lean_need(y["leans_on"]) + LEAN_GAP, 4) for y in items if "leans_on" in y]
print("기댄 마카롱과 대상 사이", lean_gaps)
worst_fixed = min((where(a) - p).length - a["foot"] - r for a in items for p, r in OBSTACLES)
print("묶음 자르는 곳", best, "· 묶음 사이 남는 각도", [round(math.degrees(sl), 1) for sl, _ in plan(best)], "· 가장 가까운 틈: 디저트끼리", round(worst, 4), "모자 · 풍선 추와", round(worst_fixed, 4))

CREAMS = ["Dessert_Cream_Pink", "Dessert_Cream_White", "Dessert_Cream_Lilac", "Dessert_Cream_Mint"]
MACS = [["Dessert_Mac_Pink", "Dessert_Mac_Mint"], ["Dessert_Mac_Lilac", "Dessert_Mac_Butter"], ["Dessert_Mac_Mint", "Dessert_Mac_Pink"], ["Dessert_Mac_Butter", "Dessert_Mac_Lilac"]]

mats = [material(n) for n in NAMES]
rng = random.Random(29)
bm = bmesh.new()
cupcakes = macarons = 0
MAC_ONE = ["Dessert_Mac_Pink", "Dessert_Mac_Mint", "Dessert_Mac_Lilac", "Dessert_Mac_Butter"]
for i, item in enumerate(items):
    spot = where(item) + Vector((0, 0, GROUND))
    yaw = item["angle"] + math.radians(37 * i)
    if item["cup"]:
        add_cupcake(bm, spot, yaw, item["size"], CREAMS[cupcakes % 4], cupcakes, cupcakes in CHERRY_ON, rng)
        cupcakes += 1
    elif item["kind"] == "lean":
        add_leaning_macaron(bm, spot, item["toward"], MAC_ONE[(macarons + 2) % 4], 40 + i)
        macarons += 1
    else:
        add_macaron_stack(bm, spot, yaw, MACS[macarons % 4] if item["kind"] == "stack" else [MAC_ONE[macarons % 4]], macarons)
        macarons += 1
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

old = bpy.data.objects.get("Desserts")
if old:
    data = old.data
    bpy.data.objects.remove(old)
    bpy.data.meshes.remove(data)
mesh = bpy.data.meshes.new("Desserts")
bm.to_mesh(mesh)
bm.free()
for m in mats:
    mesh.materials.append(m)
obj = bpy.data.objects.new("Desserts", mesh)
COLLECTION.objects.link(obj)
mesh.calc_loop_triangles()
print("items", len(items), "cupcakes", cupcakes, "macaron stacks", macarons, "tris", len(mesh.loop_triangles))
