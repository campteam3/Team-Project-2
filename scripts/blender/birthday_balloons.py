# 생일 스노우볼의 풍선을 다시 만듭니다. (이민정)
#   왼쪽 Balloons_L: 꽃 풍선 세 송이 (둥근 꽃잎 풍선 다섯 개 + 가운데 공)
#   오른쪽 Balloons_R: 하트 풍선 네 개 (비눗방울처럼 매끈하게 부푼 하트. 위쪽 골은 얕은 곡선, 크기가 서로 다름)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_balloons.py", encoding="utf-8").read())
# 크기 · 자리 · 색은 아래 FLOWERS · HEARTS 표에서 고칩니다. 몇 번을 실행해도 같은 결과가 나옵니다.
#
# 바탕으로 쓰는 모양 (파일 안에 남겨 둔 것):
#   Balloons_L_before  왼쪽의 원래 모양 (여기서 매듭 아래 바닥까지 내려가는 줄 한 가닥 + 추만 가져옵니다. 끝 76점)
#   Balloons_R_before  오른쪽의 원래 모양 (같은 방법으로 줄 한 가닥 + 추만 가져옵니다)
# 재질은 원래 풍선 재질을 그대로 씁니다 (웹에서 케이크 색에 따라 Balloon_Pink · Balloon_Rose 의 색이 바뀝니다).
# 새 재질은 둘입니다: 꽃 가운데 공의 Balloon_Center, 맨 아래 하트의 무지갯빛 Balloon_Rainbow.
# 웹에서는 components/snowglobe/SnowGlobeGlb.tsx 의 MATERIAL_TUNES 가 이름(W_Balloon_...)으로 질감을 입힙니다.

import math

import bmesh
import bpy
import numpy as np
from mathutils import Euler, Matrix, Vector

GLASS_CENTER = Vector((0, 0, 0.66))  # 유리 구 (반지름 1.28). 풍선은 가운데에서 1.2 안쪽에 둡니다
STRING_RADIUS = 0.0045

# ── 왼쪽: 꽃 풍선 ── 가운데 자리, 크기(꽃 반지름), 꽃잎 재질, 좌우로 돌림, 위아래로 기울임, 꽃잎 돌림 (도)
FLOWER_KNOT = (-0.86, 0.094, 0.328)  # 줄들이 모이는 매듭
FLOWERS = [
    ((-0.79, 0.06, 1.09), 0.265, "Balloon_Silver", 10, -8, 8),  # 가운데 큰 꽃
    ((-0.97, -0.12, 0.78), 0.200, "Balloon_Rainbow", 18, 4, -14),  # 왼쪽 아래, 앞쪽: 무지갯빛
    ((-0.61, 0.25, 0.87), 0.185, "Balloon_Pearl", -6, -5, 22),  # 오른쪽 아래, 뒤쪽
]

# ── 오른쪽: 하트 풍선 ── 아래 꼭지 자리, 위쪽 방향, 바라보는 방향, 가로 크기, 재질
HEART_KNOT = (0.843, 0.089, 0.377)
HEART_THICK = 0.31  # 반쪽 두께 (가로 대비). 앞뒤 전체는 가로의 0.62
HEARTS = [
    ((0.761, -0.070, 0.690), (-0.04, -0.20, 0.98), (0.42, -0.90, -0.16), 0.40, "Balloon_Rainbow"),  # 앞쪽 아래 (맨 아래): 무지갯빛
    ((0.619, 0.190, 0.853), (-0.25, 0.05, 0.97), (0.43, -0.89, 0.16), 0.34, "Balloon_Pearl"),  # 왼쪽 뒤 (가장 작음)
    ((0.860, 0.060, 0.890), (0.16, -0.08, 0.98), (0.63, -0.76, -0.16), 0.37, "Balloon_Pink"),  # 오른쪽
    ((0.700, 0.130, 1.060), (-0.04, 0.06, 1.00), (0.70, -0.71, 0.07), 0.45, "Balloon_Silver"),  # 맨 위 (가장 큼)
]


def add_string(bm, to_local, start, end, mat, sag=0.45):
    """풍선에서 매듭까지 살짝 휘어 내려오는 줄 (네모 단면의 가는 관)"""
    start, end = Vector(start), Vector(end)
    ctrl = Vector((start.x * 0.3 + end.x * 0.7, (start.y + end.y) / 2 + 0.025, start.z - sag * (start.z - end.z)))
    prev = None
    for i in range(13):
        t = i / 12
        p = (1 - t) ** 2 * start + 2 * (1 - t) * t * ctrl + t**2 * end
        ring = [bm.verts.new(to_local @ (p + Vector((math.cos(q * math.pi / 2), math.sin(q * math.pi / 2), 0)) * STRING_RADIUS)) for q in range(4)]
        if prev:
            for q in range(4):
                face = bm.faces.new((prev[q], prev[(q + 1) % 4], ring[(q + 1) % 4], ring[q]))
                face.material_index = mat
                face.smooth = True
        prev = ring


def paint(verts, mat):
    for face in {f for v in verts for f in v.link_faces}:
        face.material_index = mat
        face.smooth = True


# ───────────────────────── 왼쪽: 꽃 풍선 ─────────────────────────
def build_flowers():
    obj = bpy.data.objects["Balloons_L"]
    mesh = obj.data
    if "Balloon_Center" not in bpy.data.materials:  # 가운데 공: 따뜻한 주황
        center = bpy.data.materials["Balloon_Pearl"].copy()
        center.name = "Balloon_Center"
        shader = next(n for n in center.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = (0.96, 0.52, 0.10, 1)
        shader.inputs["Metallic"].default_value = 0.3
        shader.inputs["Roughness"].default_value = 0.3
    for extra in (bpy.data.materials["Balloon_Center"], rainbow_material()):
        if extra.name not in [m.name for m in mesh.materials]:
            mesh.materials.append(extra)
    mats = {m.name: i for i, m in enumerate(mesh.materials)}
    to_local = obj.matrix_world.inverted()
    # 바탕: 원래 파일에서 매듭 아래로 바닥까지 내려가는 줄 한 가닥(24점)과 바닥의 추(52점)만 남깁니다
    bm = bmesh.new()
    bm.from_mesh(bpy.data.meshes["Balloons_L_before"])
    bm.verts.ensure_lookup_table()
    keep_from = len(bm.verts) - 76
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index < keep_from], context="VERTS")

    def blob(center, frame, radii, mat, taper=0.0):
        """찌그러뜨린 공 하나. frame 의 열 = (바깥쪽, 옆, 두께) 방향. taper: 바깥쪽이 더 넓은 정도"""
        made = bmesh.ops.create_uvsphere(bm, u_segments=12, v_segments=8, radius=1.0)["verts"]
        for v in made:
            x, y, z = v.co
            widen = 1.0 + taper * z
            v.co = to_local @ (center + frame @ Vector((radii[0] * z, radii[1] * x * widen, radii[2] * y * (1 + taper * 0.4 * z))))
        paint(made, mat)

    for center, size, petal, yaw, pitch, roll in FLOWERS:
        center = Vector(center)
        turn = Euler((math.radians(pitch), 0, math.radians(yaw))).to_matrix()  # 기본은 정면(-Y)을 봅니다
        right, up, back = turn @ Vector((1, 0, 0)), turn @ Vector((0, 0, 1)), turn @ Vector((0, 1, 0))
        for i in range(5):
            angle = math.radians(roll) + i * 2 * math.pi / 5
            out = right * math.sin(angle) + up * math.cos(angle)  # 꽃잎이 뻗는 방향 (첫 꽃잎은 위)
            frame = Matrix((out, out.cross(back), back)).transposed()
            # 꽃잎: 길이 · 너비 · 두께. 이웃 꽃잎과 넉넉히 겹치는 통통한 타원
            blob(center + out * 0.50 * size, frame, (0.50 * size, 0.47 * size, 0.40 * size), mats[petal], taper=0.14)
        # 가운데 공: 앞뒤로 조금 길어서 뒤에서도 보입니다
        blob(center - back * 0.10 * size, Matrix((up, right, back)).transposed(), (0.27 * size, 0.27 * size, 0.36 * size), mats["Balloon_Center"])
        add_string(bm, to_local, center + back * 0.05 * size, FLOWER_KNOT, mats["Balloon_String"])
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    return obj


# ───────────────────────── 오른쪽: 하트 풍선 ─────────────────────────
# 비눗방울처럼 매끈하게 부푼 하트입니다: 가운데가 가장 볼록하고 사방으로 둥글게 내려가며, 어디에도 각이나 골이 지지 않습니다.
#   - 윤곽: 둥근 두 봉우리(원 두 개) + 아래 꼭지로 모이는 볼록한 옆선. 위쪽 골은 얕고 부드러운 곡선입니다.
#   - 두께: 가운데 한 점에서 가장자리까지 둥근 곡선으로 줄어듭니다 (가운데를 지나는 세로 골이 생기지 않게).
HEART_CENTER = (0.0, -0.08)  # 두께가 가장 두꺼운 곳 (가로를 1 로 볼 때, 봉우리 원의 가운데 높이가 0)
HEART_LOBE = (0.235, 0.265)  # 봉우리 원: 가운데의 좌우 거리, 반지름 (가로 = 2 × 둘의 합 = 1). 거리를 벌릴수록 위쪽 골이 깊어집니다
HEART_TIP = -0.70  # 아래 꼭지의 높이
HEART_FULL = 2.3  # 클수록 가장자리까지 빵빵합니다 (2 = 공처럼 둥근 단면)


def heart_radius(samples=720):
    """가운데 점에서 윤곽까지의 거리 (각도마다). 각도 0 = 위쪽 골, 가운데 번호 = 아래 꼭지"""
    cx, cy = HEART_CENTER
    d, r = HEART_LOBE
    # 아래 꼭지에서 봉우리 원에 그은 접선이 닿는 점 (오른쪽)
    dist = math.hypot(d, -HEART_TIP)
    reach = math.sqrt(dist * dist - r * r)
    base = math.atan2(-HEART_TIP, d)
    spread = math.atan2(r, reach)
    touch = (reach * math.cos(base - spread), HEART_TIP + reach * math.sin(base - spread))
    kite = [(0, HEART_TIP), touch, (d, 0), (-d, 0), (-touch[0], touch[1])]

    def inside(x, y):
        if math.hypot(abs(x) - d, y) <= r:
            return True
        sign = None
        for i in range(len(kite)):  # 볼록 다각형 안인지
            (x1, y1), (x2, y2) = kite[i], kite[(i + 1) % len(kite)]
            cross = (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)
            if abs(cross) < 1e-12:
                continue
            if sign is None:
                sign = cross > 0
            elif (cross > 0) != sign:
                return False
        return True

    raw = np.zeros(samples)
    for i in range(samples):
        angle = 2 * math.pi * i / samples
        dx, dy = math.sin(angle), math.cos(angle)
        lo, hi = 0.0, 1.5
        for _ in range(40):
            mid = (lo + hi) / 2
            if inside(cx + dx * mid, cy + dy * mid):
                lo = mid
            else:
                hi = mid
        raw[i] = lo
    angles = np.abs((np.arange(samples) / samples * 2 * np.pi + np.pi) % (2 * np.pi) - np.pi)  # 위에서 벌어진 각 (0 ~ π)
    raw *= 1 + 0.045 * np.exp(-(((angles - 2.35) / 0.42) ** 2))  # 옆선을 살짝 볼록하게
    # 윤곽을 부드럽게 다듬습니다 (골이 각지지 않게). 아래 꼭지는 뾰족함을 조금 남깁니다
    width = 7.5 / 360 * samples
    taps = np.arange(-int(width * 3), int(width * 3) + 1)
    kernel = np.exp(-0.5 * (taps / width) ** 2)
    kernel /= kernel.sum()
    smooth = np.array([(raw[(i + taps) % samples] * kernel).sum() for i in range(samples)])
    keep = 0.6 * np.exp(-(((angles - np.pi) / 0.22) ** 2))
    return smooth * (1 - keep) + raw * keep


def heart_points(around=40, rings=7):
    """하트 반쪽의 점 (x, y, 두께 0~1), 가로 = 1. 가운데 1점 + 고리들, 마지막 고리가 가장자리입니다."""
    radius = heart_radius()
    cx, cy = HEART_CENTER
    points = [(cx, cy, 1.0)]
    for j in range(1, rings + 1):
        s = math.sin(math.pi / 2 * j / rings)  # 가장자리 쪽을 촘촘하게
        thick = 0.0 if j == rings else (1 - s**HEART_FULL) ** (1 / HEART_FULL)
        for q in range(around):
            r = radius[int(round(q / around * len(radius))) % len(radius)] * s
            angle = 2 * math.pi * q / around
            points.append((cx + r * math.sin(angle), cy + r * math.cos(angle), thick))
    edge = points[-around:]
    left, right = min(p[0] for p in edge), max(p[0] for p in edge)
    bottom = min(p[1] for p in edge)
    return points, around, rings, bottom, right - left, max(p[1] for p in edge) - bottom


def rainbow_material():
    """무지갯빛 풍선 재질: 보는 각도에 따라 분홍 · 연보라 · 하늘 · 민트로 색이 도는 얇은 막 (비눗방울 같은 은박 풍선)"""
    if "Balloon_Rainbow" in bpy.data.materials:
        return bpy.data.materials["Balloon_Rainbow"]
    material = bpy.data.materials["Balloon_Silver"].copy()
    material.name = "Balloon_Rainbow"
    tree = material.node_tree
    shader = next(n for n in tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.90, 0.76, 0.96, 1)  # 내보낼 때 쓰이는 바탕색 (연보라)
    shader.inputs["Metallic"].default_value = 0.75
    shader.inputs["Roughness"].default_value = 0.12
    shader.inputs["Thin Film Thickness"].default_value = 430
    shader.inputs["Thin Film IOR"].default_value = 1.4
    # Blender 화면용: 보는 각도에 따라 색이 도는 무늬를 바탕색에 입힙니다 (웹은 얇은 막 값으로 따로 그립니다)
    facing = tree.nodes.new("ShaderNodeLayerWeight")
    facing.inputs["Blend"].default_value = 0.35
    ramp = tree.nodes.new("ShaderNodeValToRGB")
    stops = [(0.0, (1.0, 0.62, 0.86, 1)), (0.3, (0.80, 0.66, 1.0, 1)), (0.55, (0.60, 0.82, 1.0, 1)), (0.78, (0.66, 1.0, 0.88, 1)), (1.0, (1.0, 0.84, 0.72, 1))]
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = stops[0]
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = stops[-1]
    for position, color in stops[1:-1]:
        ramp.color_ramp.elements.new(position).color = color
    tree.links.new(facing.outputs["Facing"], ramp.inputs["Fac"])
    tree.links.new(ramp.outputs["Color"], shader.inputs["Base Color"])
    return material


def build_hearts():
    obj = bpy.data.objects["Balloons_R"]
    mesh = obj.data
    if "Balloon_Rainbow" not in [m.name for m in mesh.materials]:
        mesh.materials.append(rainbow_material())
    mats = {m.name: i for i, m in enumerate(mesh.materials)}
    to_local = obj.matrix_world.inverted()
    points, around, rings, bottom, outline_width, outline_height = heart_points()
    bm = bmesh.new()
    bm.from_mesh(bpy.data.meshes["Balloons_R_before"])
    bm.verts.ensure_lookup_table()
    keep_from = len(bm.verts) - 76  # 아래쪽 줄 한 가닥(24점) + 추(52점)만 남깁니다
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.index < keep_from], context="VERTS")

    for tip, up, facing, width, mat in HEARTS:
        tip, up, facing = Vector(tip), Vector(up).normalized(), Vector(facing).normalized()
        wide = up.cross(facing).normalized()
        facing = wide.cross(up).normalized()
        k = width / outline_width

        def place(x, y, z):
            return to_local @ (tip + wide * (x * k) + up * ((y - bottom) * k) + facing * (z * HEART_THICK * width))

        front = [bm.verts.new(place(x, y, z)) for x, y, z in points]
        seam = around * (rings - 1)  # 이 번호 뒤의 점(가장자리 고리)은 앞뒤가 함께 씁니다
        back = [front[i] if i > seam else bm.verts.new(place(x, y, -z)) for i, (x, y, z) in enumerate(points)]
        for side in (front, back):
            for q in range(around):
                bm.faces.new((side[0], side[1 + q], side[1 + (q + 1) % around]))
            for j in range(1, rings):
                for q in range(around):
                    a, b = side[1 + (j - 1) * around + q], side[1 + (j - 1) * around + (q + 1) % around]
                    bm.faces.new((a, b, side[1 + j * around + (q + 1) % around], side[1 + j * around + q]))
        # 아래 꼭지의 작은 매듭
        knot = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=1.0)["verts"]
        for v in knot:
            x, y, z = v.co
            v.co = to_local @ (tip - up * (0.025 * width) + wide * (x * 0.032 * width) + facing * (y * 0.028 * width) + up * (z * 0.042 * width))
        paint(set(front) | set(back) | set(knot), mats[mat])
        add_string(bm, to_local, tip - up * (0.055 * width), HEART_KNOT, mats["Balloon_String"], sag=0.5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    print(f"하트: 세로 ÷ 가로 = {outline_height / outline_width:.2f}, 앞뒤 ÷ 가로 = {2 * HEART_THICK:.2f}")
    return obj


for built in (build_flowers(), build_hearts()):
    reach = max(((built.matrix_world @ v.co) - GLASS_CENTER).length for v in built.data.vertices)
    print(f"{built.name}: 점 {len(built.data.vertices)}개, 유리 가운데에서 가장 먼 곳 {reach:.3f} (유리 1.28)")
