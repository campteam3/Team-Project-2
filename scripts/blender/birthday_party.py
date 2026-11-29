# 생일 스노우볼의 꾸미기 소품 두 가지를 만듭니다. (이민정, 2026-11-29)
#   Party_Hats     고깔모자 두 개: 케이크 앞 리본 매듭의 양옆 빈자리 (선물 상자와 겹치지 않음)
#   Party_Garland  삼각 깃발 가랜드: 케이크 뒤쪽 위, 왼쪽 꽃 풍선과 오른쪽 하트 풍선 사이에 늘어뜨림
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_party.py", encoding="utf-8").read())
# 몇 번을 실행해도 같은 결과가 나옵니다 (있던 물체 · 재질을 지우고 다시 만듭니다).
# 웹에서는 꾸미기의 "고깔모자"(prop: hats) · "가랜드"(prop: garland)로 켜고 끕니다 (SnowGlobeGlb.tsx 가 w_Party_Hats · w_Party_Garland 를 숨김).

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

COLLECTION = bpy.data.collections["SnowGlobe"]
GLASS_CENTER = Vector((0, 0, 0.66))  # 유리 구 반지름 1.28

# 케이크 · 풍선과 같은 파스텔 (lib/theme.ts 의 BIRTHDAY_CAKES 계열).
# 웹의 밝은 조명에서는 색이 옅게 보여 선물 상자 사이에 묻히므로, 케이크 색보다 한 단계 진하게 둡니다
COLORS = {
    "Party_Pink": ("#EC9FB5", 0.45, 0.0),
    "Party_Mint": ("#93CDBE", 0.45, 0.0),
    "Party_Butter": ("#EDC77A", 0.45, 0.0),
    "Party_Lilac": ("#BCA9E6", 0.45, 0.0),
    "Party_Cream": ("#FFF8EE", 0.5, 0.0),
    "Party_Gold": ("#E6C27A", 0.3, 1.0),
}


def srgb(hex_color):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [lin(int(hex_color[i : i + 2], 16)) for i in (1, 3, 5)] + [1]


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


def replace(name, bm, mats):
    old = bpy.data.objects.get(name)
    if old:
        data = old.data
        bpy.data.objects.remove(old)
        bpy.data.meshes.remove(data)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for m in mats:
        mesh.materials.append(m)
    obj = bpy.data.objects.new(name, mesh)
    COLLECTION.objects.link(obj)
    return obj


# ── 고깔모자 ── 바닥 가운데, 기울기(앞뒤 · 좌우, 도), 크기, 몸통 색, 줄무늬 색
HATS = [
    ((-0.36, -0.80, 0.04), (-4, -9), 1.0, "Party_Pink", "Party_Cream"),
    ((0.37, -0.79, 0.04), (-3, 11), 0.88, "Party_Mint", "Party_Butter"),
]
HAT_RADIUS = 0.105
HAT_HEIGHT = 0.32
SEGMENTS = 60
RINGS = 24
STRIPES = 6  # 비스듬히 감기는 줄무늬 수
STRIPE_WIDTH = 4  # 줄무늬 한 줄의 폭 (한 주기 SEGMENTS / STRIPES = 10 칸 가운데)
TWIST = math.pi * 0.9  # 아래에서 꼭대기까지 줄무늬가 감기는 각도


def add_hat(bm, mats, origin, tilt, size, body, stripe):
    m_body, m_stripe, m_gold, m_cream = (mats.index(body), mats.index(stripe), mats.index("Party_Gold"), mats.index("Party_Cream"))
    place = Matrix.Translation(origin) @ Matrix.Rotation(math.radians(tilt[0]), 4, "X") @ Matrix.Rotation(math.radians(tilt[1]), 4, "Y") @ Matrix.Scale(size, 4)
    rings = []
    for r in range(RINGS + 1):
        t = r / RINGS
        radius = HAT_RADIUS * (1 - t) + 0.004 * t
        z = HAT_HEIGHT * t
        # 높이에 따라 점들을 조금씩 돌려 둡니다. 그러면 세로 칸이 그대로 비스듬한 띠가 되어, 줄무늬 경계가 계단 없이 매끈합니다
        rings.append([bm.verts.new(place @ Vector((math.cos(a) * radius, math.sin(a) * radius, z))) for a in (2 * math.pi * s / SEGMENTS + TWIST * t for s in range(SEGMENTS))])
    for r in range(RINGS):
        for s in range(SEGMENTS):
            face = bm.faces.new((rings[r][s], rings[r][(s + 1) % SEGMENTS], rings[r + 1][(s + 1) % SEGMENTS], rings[r + 1][s]))
            # 비스듬히 감기는 줄무늬: 세로 칸 번호로만 나눕니다 (칸이 이미 비스듬히 돌아 있음)
            face.material_index = m_stripe if s % (SEGMENTS // STRIPES) < STRIPE_WIDTH else m_body
            face.smooth = True
    bottom = bm.faces.new(list(reversed(rings[0])))
    bottom.material_index = m_body
    # 아래 테두리: 물결치는 크림 프릴 (굵은 고리)
    tube = 0.018
    frill = []
    for s in range(SEGMENTS * 2):
        a = 2 * math.pi * s / (SEGMENTS * 2)
        wave = 1 + 0.18 * math.cos(a * 12)
        center = Vector((math.cos(a) * (HAT_RADIUS + 0.004), math.sin(a) * (HAT_RADIUS + 0.004), tube))
        out = Vector((math.cos(a), math.sin(a), 0))
        frill.append([bm.verts.new(place @ (center + (out * math.cos(b) + Vector((0, 0, 1)) * math.sin(b)) * tube * wave)) for b in (2 * math.pi * k / 8 for k in range(8))])
    n = len(frill)
    for s in range(n):
        for k in range(8):
            face = bm.faces.new((frill[s][k], frill[(s + 1) % n][k], frill[(s + 1) % n][(k + 1) % 8], frill[s][(k + 1) % 8]))
            face.material_index = m_cream
            face.smooth = True
    # 꼭대기 방울: 술처럼 울퉁불퉁한 금빛 공
    tip = place @ Vector((0, 0, HAT_HEIGHT + 0.022))
    ball = bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.03 * size)
    for v in ball["verts"]:
        d = v.co.normalized()
        bump = 1 + 0.16 * math.sin(d.x * 23) * math.sin(d.y * 19) * math.sin(d.z * 21)
        v.co = tip + v.co * bump
    for face in {f for v in ball["verts"] for f in v.link_faces}:
        face.material_index = m_gold
        face.smooth = True


# ── 가랜드 ── 줄의 왼쪽 끝 · 오른쪽 끝 · 가운데가 처지는 깊이, 깃발 수 · 크기
GARLAND_LEFT = Vector((-0.86, 0.52, 1.36))
GARLAND_RIGHT = Vector((0.84, 0.52, 1.34))
GARLAND_SAG = 0.17
FLAGS = 11
FLAG_W = 0.12
FLAG_H = 0.15
FLAG_THICK = 0.006
FLAG_COLORS = ["Party_Pink", "Party_Butter", "Party_Mint", "Party_Lilac"]
STRING_RADIUS = 0.0045


def garland_point(t):
    p = GARLAND_LEFT.lerp(GARLAND_RIGHT, t)
    p.z -= GARLAND_SAG * 4 * t * (1 - t)
    p.y -= 0.06 * 4 * t * (1 - t)  # 가운데가 살짝 앞으로 나와 둥글게 걸림
    return p


def add_garland(bm, mats):
    m_gold = mats.index("Party_Gold")
    # 줄
    prev = None
    steps = 48
    for i in range(steps + 1):
        p = garland_point(i / steps)
        ring = [bm.verts.new(p + Vector((0, math.cos(a), math.sin(a))) * STRING_RADIUS) for a in (2 * math.pi * k / 6 for k in range(6))]
        if prev:
            for k in range(6):
                face = bm.faces.new((prev[k], prev[(k + 1) % 6], ring[(k + 1) % 6], ring[k]))
                face.material_index = m_gold
                face.smooth = True
        prev = ring
    # 깃발: 줄을 따라 기울어진 끝이 뾰족한 세모, 두께가 있어 뒤에서도 보임
    for i in range(FLAGS):
        t = (i + 0.5) / FLAGS
        top = garland_point(t)
        tangent = (garland_point(min(t + 0.01, 1)) - garland_point(max(t - 0.01, 0))).normalized()
        down = Vector((0, 0, -1))
        down = (down - tangent * down.dot(tangent)).normalized()
        normal = tangent.cross(down).normalized()
        sway = math.radians(6 * math.sin(i * 1.7))  # 깃발마다 조금씩 다르게 흔들린 자세
        down = (Matrix.Rotation(sway, 3, normal) @ down).normalized()
        across = (Matrix.Rotation(sway, 3, normal) @ tangent).normalized()
        shape = [(-0.5, 0.0), (0.5, 0.0), (0.0, -1.0)]
        layers = []
        for side in (-1, 1):
            off = normal * FLAG_THICK * 0.5 * side
            layers.append([bm.verts.new(top + across * x * FLAG_W + down * (-y) * FLAG_H + off) for x, y in shape])
        mi = mats.index(FLAG_COLORS[i % len(FLAG_COLORS)])
        front, back = layers
        bm.faces.new(front).material_index = mi
        bm.faces.new(list(reversed(back))).material_index = mi
        for k in range(len(shape)):
            bm.faces.new((front[k], back[k], back[(k + 1) % len(shape)], front[(k + 1) % len(shape)])).material_index = mi


hat_names = ["Party_Pink", "Party_Mint", "Party_Cream", "Party_Butter", "Party_Gold"]
hat_mats = [material(n) for n in hat_names]
bm = bmesh.new()
for origin, tilt, size, body, stripe in HATS:
    add_hat(bm, hat_names, Vector(origin), tilt, size, body, stripe)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
hats = replace("Party_Hats", bm, hat_mats)

garland_names = ["Party_Gold"] + FLAG_COLORS
garland_mats = [material(n) for n in garland_names]
bm = bmesh.new()
add_garland(bm, garland_names)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
garland = replace("Party_Garland", bm, garland_mats)

far = max((garland.matrix_world @ v.co - GLASS_CENTER).length for v in garland.data.vertices)
print("hats faces", len(hats.data.polygons), "garland faces", len(garland.data.polygons), "garland farthest from glass center", round(far, 3), "(< 1.28)")
