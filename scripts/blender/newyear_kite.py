# 새해 장식 방패연(Orn_Kite)을 다시 만듭니다. (이민정)
# scripts/blender/ornaments_v2.py (차명근) 의 방패연을 바탕으로 바꿨습니다:
#  - 종이 둘레의 테와 방구멍 둘레의 테를 뺌 (테두리 없이 종이 그대로)
#  - 방구멍 안에 창살: 가운데를 지나는 가로 · 세로 · 대각선 둘, 여덟 가닥의 대나무 살
#  - 대나무 살을 모두 종이 뒷면으로 옮기고, 맨 위 가로 살(머릿살)은 뺌
#  - 무늬(태극연): 위 절반 미색, 아래는 주황 · 초록 · 빨강 · 파랑 네 칸, 방구멍 위에 태극 원 (이마의 꼭지는 뺌).
#    무늬 색은 정해진 색(Kite_* 재질)이고, 보내는 사람이 고른 색(Orn_Main)은 꼬리 셋과 방구멍 창살에 들어갑니다
#    (복주머니 · 노리개와 같은 색 선택지). 크기는 그대로
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다. Orn_Kite 만 바꾸고 복주머니 · 노리개는 건드리지 않습니다:
#   exec(open("scripts/blender/newyear_kite.py", encoding="utf-8").read())
# 원형의 약속은 ornaments_v2.py 와 같습니다: 가운데가 원점, 앞면이 -Y, 위가 +Z. 재질 Orn_Main · Orn_Accent · Orn_Metal.

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

MAIN = bpy.data.materials["Orn_Main"]
ACCENT = bpy.data.materials["Orn_Accent"]
METAL = bpy.data.materials["Orn_Metal"]
TEMPLATES = bpy.data.collections["OrnamentTemplatesNewYear"]


class Shape:
    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def paint(self, verts, mat, smooth=True):
        if mat not in self.mats:
            self.mats.append(mat)
        index = self.mats.index(mat)
        made = set(verts)
        for face in {f for v in verts for f in v.link_faces}:
            if all(v in made for v in face.verts):
                face.material_index = index
                face.smooth = smooth
        return verts

    def ball(self, center, radii, mat, subdivisions=3, rotation=None):
        if isinstance(radii, (int, float)):
            radii = (radii, radii, radii)
        matrix = Matrix.Translation(center) @ (rotation or Matrix()) @ Matrix.Diagonal((*radii, 1))
        return self.paint(bmesh.ops.create_icosphere(self.bm, subdivisions=subdivisions, radius=1, matrix=matrix)["verts"], mat)

    def tube(self, points, radii, mat, segments=10, closed=False):
        points = [Vector(p) for p in points]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(points)
        count = len(points)
        rings = []
        normal = None
        for i, point in enumerate(points):
            ahead = points[(i + 1) % count] if (closed or i < count - 1) else point
            behind = points[i - 1] if (closed or i > 0) else point
            tangent = (ahead - behind).normalized()
            if normal is None:
                normal = tangent.orthogonal().normalized()
            normal = (normal - tangent * normal.dot(tangent)).normalized()
            binormal = tangent.cross(normal)
            rings.append([self.bm.verts.new(point + (normal * math.cos(a) + binormal * math.sin(a)) * radii[i]) for a in (2 * math.pi * k / segments for k in range(segments))])
        for i in range(count if closed else count - 1):
            a, b = rings[i], rings[(i + 1) % count]
            for k in range(segments):
                self.bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k]))
        if not closed:
            self.bm.faces.new(list(reversed(rings[0])))
            self.bm.faces.new(rings[-1])
        return self.paint([v for ring in rings for v in ring], mat)

    def revolve(self, profile, mat, segments=48, squash=1.0, shape=None, center=(0, 0, 0)):
        """(반지름, 높이) 점들을 Z 축 둘레로 돌린 회전체. squash: 앞뒤(Y)로 눌린 정도.
        shape(각도, 점 번호 비율) → 반지름에 곱할 값 (주름 · 물결)."""
        center = Vector(center)
        rings = []
        last = len(profile) - 1
        for index, (radius, height) in enumerate(profile):
            if radius <= 1e-6:
                rings.append([self.bm.verts.new(center + Vector((0, 0, height)))])
                continue
            ring = []
            for k in range(segments):
                a = 2 * math.pi * k / segments
                r = radius * (shape(a, index / last) if shape else 1.0)
                ring.append(self.bm.verts.new(center + Vector((r * math.cos(a), r * math.sin(a) * squash, height))))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for k in range(segments):
                k2 = (k + 1) % segments
                corners = list(dict.fromkeys([a[k % len(a)], a[k2 % len(a)], b[k2 % len(b)], b[k % len(b)]]))
                if len(corners) >= 3:
                    self.bm.faces.new(corners)
        return self.paint([v for ring in rings for v in ring], mat)

    def build(self, name, location):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.mats:
            mesh.materials.append(mat)
        obj = bpy.data.objects.get(name)
        if obj is None:
            obj = bpy.data.objects.new(name, mesh)
            TEMPLATES.objects.link(obj)
        else:
            old = obj.data
            obj.data = mesh
            if old.users == 0:
                bpy.data.meshes.remove(old)
        obj.matrix_world = Matrix.Translation(location)
        return obj


def circle(center, radius_x, radius_z, count, turn=0.0, y=None):
    """XZ 평면(앞을 보는 면)에 놓인 타원 위의 점들."""
    cx, cy, cz = center
    points = []
    for k in range(count):
        a = 2 * math.pi * k / count
        x, z = radius_x * math.cos(a), radius_z * math.sin(a)
        points.append((cx + x * math.cos(turn) - z * math.sin(turn), cy if y is None else y, cz + x * math.sin(turn) + z * math.cos(turn)))
    return points



# ═════════════ 방패연 ═════════════
# 가운데 방구멍이 뚫린 네모 연. 살짝 휜 종이, 종이 뒷면의 대나무 살, 방구멍 창살, 아래로 날리는 꼬리 셋.
# 무늬(태극연): 위 절반 미색, 아래는 주황 · 초록 · 빨강 · 파랑 네 칸, 방구멍 위에 태극 원.
# (머리동이연 · 허리동이연 · 눈깔허리동이연도 만들어 봤으나 흰 종이가 눈에 잘 안 띄어 태극연 하나만 둡니다)
W, H, TOP = 0.72, 0.8, 0.98  # 반너비, 반높이, 연의 맨 위
MID = TOP - H  # 연 가운데 높이
HOLE = 0.27
THICK = 0.03
RINGS = 10
ON = 0.012  # 무늬 조각이 종이 앞에 붙는 높이
angles = sorted({2 * math.pi * k / 64 for k in range(64)} | {math.atan2(sz * H, sx * W) % (2 * math.pi) for sx in (-1, 1) for sz in (-1, 1)})


def paper(x, z, lift=0.0):
    """연 종이 위의 점: 바람을 받은 듯 가운데가 앞으로 살짝 부풀어 있습니다."""
    bow = 0.1 * (1 - (x / W) ** 2) * (0.6 + 0.4 * (1 - ((z - MID) / H) ** 2))
    return Vector((x, -0.08 - bow - lift, z))


def spoke(angle, t):
    """방구멍 둘레(t=0)에서 종이 가장자리(t=1)까지, 가운데에서 angle 방향으로 뻗은 선 위의 점 (x, z)."""
    c, s_ = math.cos(angle), math.sin(angle)
    reach = min(W / abs(c) if abs(c) > 1e-9 else 1e9, H / abs(s_) if abs(s_) > 1e-9 else 1e9)
    r = HOLE + (reach - HOLE) * t
    return r * c, MID + r * s_


# 무늬 색은 정해진 색이라 웹에서 바꾸지 않습니다 (재질 이름이 Orn_Main · Orn_Accent 로 시작하지 않으면 웹이 그대로 그림).
# 보내는 사람이 고른 색(Orn_Main)은 꼬리 셋과 방구멍 창살에 들어갑니다.
def paint_material(name, color):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = 0.6
    shader.inputs["Metallic"].default_value = 0.0
    return material


def srgb(hex_color):
    c = [int(hex_color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4 for v in c) + (1.0,)


PAINT = {
    name: paint_material("Kite_" + name.capitalize(), srgb(color))
    for name, color in (("cream", "#F7F1E6"), ("orange", "#F5A84A"), ("green", "#6CC08A"), ("red", "#E4475B"), ("blue", "#4F86C9"))
}
CORNER = math.atan2(H, W)  # 가로선에서 아래 모서리까지 내려가는 각도


def four_colours(angle):
    """태극연 종이: 가운데에서 본 각도(0 = 오른쪽, 반시계)로 그 칸의 색"""
    a = angle % (2 * math.pi)
    if a < math.pi:
        return PAINT["cream"]
    if a < math.pi + CORNER:  # 왼쪽 가로선 ~ 왼쪽 아래 모서리
        return PAINT["orange"]
    if a < 1.5 * math.pi:
        return PAINT["green"]
    if a < 1.5 * math.pi + (math.pi / 2 - CORNER):
        return PAINT["red"]
    return PAINT["blue"]


def slot(self, material):
    if material not in self.mats:
        self.mats.append(material)
    return self.mats.index(material)


Shape.slot = slot


def disc(kite, cx, cz, r, colour, lift=ON, start=0.0, end=2 * math.pi, rings=14, around=96):
    """종이 앞에 얇게 붙인 원판(또는 부채꼴). colour: 재질, 또는 (x, z)(가운데 기준) → 재질"""
    if not callable(colour):
        rings, around = 2, min(around, 64)  # 한 가지 색이면 잘게 나눌 필요가 없음 (모델 용량)
    steps = max(4, round(around * (end - start) / (2 * math.pi)))
    full = end - start >= 2 * math.pi - 1e-6
    count = steps if full else steps + 1
    layers = []
    for layer_lift in (lift, lift - 0.008):
        centre = kite.bm.verts.new(paper(cx, cz, layer_lift))
        ring_verts = [
            [kite.bm.verts.new(paper(cx + r * q / rings * math.cos(start + (end - start) * k / steps), cz + r * q / rings * math.sin(start + (end - start) * k / steps), layer_lift)) for k in range(count)]
            for q in range(1, rings + 1)
        ]
        layers.append((centre, ring_verts))
    (c0, top), (_, bottom) = layers
    for k in range(steps):
        k2 = (k + 1) % count
        a = start + (end - start) * (k + 0.5) / steps
        for q in range(rings):
            m = r * (q + 0.5) / rings
            mat = colour(m * math.cos(a), m * math.sin(a)) if callable(colour) else colour
            corners = [c0, top[0][k], top[0][k2]] if q == 0 else [top[q - 1][k], top[q][k], top[q][k2], top[q - 1][k2]]
            face = kite.bm.faces.new(corners)
            face.material_index = kite.slot(mat)
        # 원판 옆면 (뒤는 종이에 붙어 있어 막지 않음)
        face = kite.bm.faces.new((top[-1][k], bottom[-1][k], bottom[-1][k2], top[-1][k2]))
        face.material_index = kite.slot(colour(0, 0) if callable(colour) else colour)


def taegeuk(r):
    def colour(x, z):
        """위 반은 빨강이되 오른쪽 작은 원은 파랑, 아래 반은 파랑이되 왼쪽 작은 원은 빨강"""
        half = r / 2
        red = math.hypot(x - half, z) >= half if z >= 0 else math.hypot(x + half, z) < half
        return PAINT["red"] if red else PAINT["blue"]

    return colour


def make_kite(name, location):
    kite = Shape()
    # 종이: 방구멍(원)에서 네모 가장자리까지 부챗살처럼 나눕니다 (구멍이 동그랗게 뚫리게). 앞면 · 뒷면 사이는 얇게 두고 둘레를 벽으로 막습니다
    layers = []
    for layer, lift in enumerate((0.0, -THICK)):
        verts = [[kite.bm.verts.new(paper(*spoke(angle, j / RINGS), lift)) for j in range(RINGS + 1)] for angle in angles]
        for i in range(len(angles)):
            i2 = (i + 1) % len(angles)
            a2 = angles[i2] if i2 else 2 * math.pi
            mat = four_colours((angles[i] + a2) / 2) if layer == 0 else PAINT["cream"]
            for j in range(RINGS):
                quad = [verts[i][j], verts[i][j + 1], verts[i2][j + 1], verts[i2][j]]
                face = kite.bm.faces.new(quad if layer == 0 else list(reversed(quad)))
                face.material_index = kite.slot(mat)
                face.smooth = True
        layers.append(verts)
    front, back = layers
    for i in range(len(angles)):
        i2 = (i + 1) % len(angles)
        for face in (kite.bm.faces.new((front[i][RINGS], back[i][RINGS], back[i2][RINGS], front[i2][RINGS])), kite.bm.faces.new((front[i][0], front[i2][0], back[i2][0], back[i][0]))):
            face.material_index = kite.slot(PAINT["cream"])

    # 방구멍 위의 태극 원
    disc(kite, 0, MID + H * 0.6, 0.2, taegeuk(0.2))

    # 대나무 살은 모두 종이 뒷면 (앞에서는 종이만, 방구멍으로 창살이 보임). 맨 위 머릿살은 없음
    back_lift = -THICK - 0.024
    for k in range(4):  # 방구멍 창살: 가로 · 세로 · 대각선 둘, 여덟 가닥. 보내는 사람이 고른 색
        a = math.pi * k / 4
        c, s_ = math.cos(a), math.sin(a)
        kite.tube([paper(HOLE * t * c, MID + HOLE * t * s_, back_lift) for t in (-1.04, -0.5, 0.0, 0.5, 1.04)], 0.022, MAIN, 6)

    def stick(start, end):
        (x0, z0), (x1, z1) = start, end
        kite.tube([paper(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, back_lift) for t in (k / 6 for k in range(7))], 0.026, ACCENT, 6)

    for side in (-1, 1):
        stick((side * W, MID), (side * HOLE * 1.1, MID))
        for up in (-1, 1):
            corner = (side * W * 0.96, MID + up * H * 0.96)
            reach = HOLE * 1.12 / math.hypot(corner[0], corner[1] - MID)
            stick(corner, (corner[0] * reach, MID + (corner[1] - MID) * reach))
    for up in (-1, 1):
        stick((0, MID + up * H), (0, MID + up * HOLE * 1.1))

    # 꼬리: 아래로 물결치며 날리는 띠 셋 (가운데가 가장 깁니다). 셋 다 보내는 사람이 고른 색
    for x, length, phase in ((-0.46, 0.34, 0.0), (0, 0.42, 1.6), (0.46, 0.34, 3.0)):
        steps = 12
        left, right = [], []
        for k in range(steps + 1):
            t = k / steps
            z = MID - H - length * t
            sway = 0.07 * math.sin(t * 5.2 + phase) * t
            y = -0.1 + 0.06 * math.sin(t * 6.5 + phase) * t
            half = 0.085 * (1 - 0.35 * t)
            left.append(kite.bm.verts.new((x + sway - half, y, z)))
            right.append(kite.bm.verts.new((x + sway + half, y, z)))
        for k in range(steps):
            face = kite.bm.faces.new((left[k], right[k], right[k + 1], left[k + 1]))
            face.material_index = kite.slot(MAIN)
            face.smooth = True
    kite.build(name, location)


make_kite("Orn_Kite", (6.6, 0, 0))
# 예전에 만들어 본 다른 무늬 원형은 지웁니다
for old in ("Orn_Kite_Head", "Orn_Kite_Waist", "Orn_Kite_Eye"):
    obj = bpy.data.objects.get(old)
    if obj:
        mesh = obj.data
        bpy.data.objects.remove(obj)
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
print("방패연: 태극연, 꼬리 · 방구멍 창살은 고른 색")
