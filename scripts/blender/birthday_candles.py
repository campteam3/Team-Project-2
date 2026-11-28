# 생일 케이크의 초를 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_candles.py", encoding="utf-8").read())
#
# - 초: 네모난 기둥이던 것을 매끈한 원기둥으로. 흰 초에 분홍 띠 두 줄이 비스듬히 감겨 올라갑니다.
#   띠는 그림이 아니라 면으로 나눠 두 재질(Candle_Body 흰색 · Candle_Stripe 분홍)을 칠합니다.
#   원기둥의 세로 칸을 비틀어 만들어서, 띠 가장자리가 계단 없이 매끈한 사선입니다 (웹 · Blender 렌더 모두 같게).
#   윗부분은 원래 모델처럼 연필 끝처럼 뾰족하게 모입니다 (띠도 끝까지 이어짐).
# - 심지: 짧게. 불꽃 모형(Candle_Flame)을 심지 끝까지 내립니다.
#   웹은 불꽃 모형을 숨기고 그 자리(맨 아래)에 일렁이는 불꽃을 그리므로, 내보내기(export_birthday.py)가 새 자리를 다시 적습니다.
# 초가 꽂힌 자리와 기울기는 원래 모델 그대로입니다. 원래 모양은 파일 안의 Cake_Candles_before 에 남겨 두고,
# 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy
from mathutils import Vector

RADIUS = 0.021  # 초 반지름
AROUND = 24  # 둘레 칸 수 (띠 한 줄 = 4칸, 흰 사이 = 8칸)
STRIPE = 4  # 한 띠의 칸 수
PERIOD = 12  # 띠 하나 + 흰 사이의 칸 수 (24칸에 띠 두 줄)
TURNS_PER_UNIT = 9.0  # 높이 1 에 감기는 바퀴 수
RINGS = 28  # 높이 칸 수 (사선이 매끈하게)
WICK = 0.012  # 초 윗면에서 불꽃까지 보이는 심지 길이
WICK_RADIUS = 0.0032
CONE = 0.05  # 뾰족한 윗부분의 길이 (원래 모델과 같게)
CONE_RINGS = 8

candles = bpy.data.objects["Cake_Candles"]
if "Cake_Candles_before" not in bpy.data.meshes:
    keep = candles.data.copy()
    keep.name = "Cake_Candles_before"
    keep.use_fake_user = True
source = bpy.data.meshes["Cake_Candles_before"]

# 재질: 흰 초 · 분홍 띠 · 심지 · 불꽃
body = bpy.data.materials["Candle_Body"]
if "Candle_Stripe" not in bpy.data.materials:
    stripe = body.copy()
    stripe.name = "Candle_Stripe"
stripe = bpy.data.materials["Candle_Stripe"]
for material, color in ((body, (1.0, 0.97, 0.97, 1)), (stripe, (1.0, 0.43, 0.62, 1))):
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = 0.3
mesh = candles.data
for material in (body, stripe):
    if material.name not in [m.name for m in mesh.materials]:
        mesh.materials.append(material)
MAT = {m.name: i for i, m in enumerate(mesh.materials)}

world = candles.matrix_world
to_local = world.inverted()

# 원래 모양을 조각으로 나눕니다
bm = bmesh.new()
bm.from_mesh(source)
bm.verts.ensure_lookup_table()
seen = set()
parts = []
for v in bm.verts:
    if v.index in seen:
        continue
    stack, part = [v], [v]
    seen.add(v.index)
    while stack:
        x = stack.pop()
        for edge in x.link_edges:
            y = edge.other_vert(x)
            if y.index not in seen:
                seen.add(y.index)
                stack.append(y)
                part.append(y)
    points = [world @ p.co for p in part]
    parts.append({"verts": part, "points": points, "count": len(part)})

flames = [p for p in parts if p["count"] > 60]  # 불꽃 모형 (점이 많음)
others = [p for p in parts if p["count"] <= 60]


def xy(points):
    return Vector((sum(p.x for p in points) / len(points), sum(p.y for p in points) / len(points)))


def height(p):
    return max(q.z for q in p["points"]) - min(q.z for q in p["points"])


def spread(p):
    c = xy(p["points"])
    return max(math.hypot(q.x - c.x, q.y - c.y) for q in p["points"])


def top_xy(p):
    high = sorted(p["points"], key=lambda q: -q.z)[:4]
    return xy(high)


# 조각 나누기: 길쭉한 기둥(높이 0.2 넘음) · 짧은 윗부분(굵음) · 심지(아주 가늚)
columns = [p for p in others if height(p) > 0.2]
tips = [p for p in others if height(p) <= 0.2 and spread(p) > 0.012]

new_parts = []
for flame in flames:
    flame_xy = xy(flame["points"])
    # 초는 기울어 있어서, 기둥의 맨 위 가운데가 불꽃 바로 아래인 것을 고릅니다
    column = min(columns, key=lambda p: (top_xy(p) - flame_xy).length)
    tip = min(tips, key=lambda p: (xy(p["points"]) - flame_xy).length)
    # 초의 축: 기둥 맨 아래 가운데 → 윗부분 맨 위 가운데
    low = sorted(column["points"], key=lambda q: q.z)[:4]
    high = sorted(tip["points"], key=lambda q: -q.z)[:4]
    bottom = sum(low, Vector()) / len(low)
    top = sum(high, Vector()) / len(high)
    # top = 뾰족한 끝 (원래 모델의 꼭짓점)
    new_parts.append((bottom, top, flame))
print("기둥", len(columns), "윗부분", len(tips), "불꽃", len(flames))

# 원래 초 · 심지는 지우고, 불꽃 모형만 남깁니다
keep_flames = {id(p) for p in flames}
bmesh.ops.delete(bm, geom=[v for p in others for v in p["verts"]], context="VERTS")


def frame(axis):
    """축에 수직인 두 방향"""
    side = axis.cross(Vector((0, 0, 1)))
    if side.length < 1e-6:
        side = Vector((1, 0, 0))
    side.normalize()
    return side, axis.cross(side).normalized()


for bottom, top, flame in new_parts:
    axis = (top - bottom).normalized()
    length = (top - bottom).length
    body_length = length - CONE  # 원기둥 부분 (그 위는 뾰족한 끝)
    side, front = frame(axis)
    turn = TURNS_PER_UNIT * 2 * math.pi
    # 높이 칸: 원기둥 RINGS 칸 + 뾰족한 끝 CONE_RINGS 칸. 끝으로 갈수록 반지름이 줄어듭니다 (연필 끝처럼 곧게)
    heights = [body_length * r / RINGS for r in range(RINGS + 1)]
    heights += [body_length + CONE * r / CONE_RINGS for r in range(1, CONE_RINGS)]
    rings = []
    for h in heights:
        radius = RADIUS if h <= body_length else RADIUS * (1 - (h - body_length) / CONE)
        twist = turn * h  # 위로 갈수록 칸이 돌아가 세로 칸이 나선이 됩니다
        ring = []
        for k in range(AROUND):
            a = 2 * math.pi * k / AROUND + twist
            p = bottom + axis * h + (side * math.cos(a) + front * math.sin(a)) * radius
            ring.append(bm.verts.new(to_local @ p))
        rings.append(ring)
    for r in range(len(rings) - 1):
        for k in range(AROUND):
            face = bm.faces.new((rings[r][k], rings[r][(k + 1) % AROUND], rings[r + 1][(k + 1) % AROUND], rings[r + 1][k]))
            face.material_index = MAT["Candle_Stripe"] if (k % PERIOD) < STRIPE else MAT["Candle_Body"]
            face.smooth = True
    apex = bm.verts.new(to_local @ top)
    for k in range(AROUND):
        face = bm.faces.new((rings[-1][k], rings[-1][(k + 1) % AROUND], apex))
        face.material_index = MAT["Candle_Stripe"] if (k % PERIOD) < STRIPE else MAT["Candle_Body"]
        face.smooth = True
    # 아랫면은 케이크 속이라 막지 않습니다
    # 불꽃 모형: 맨 아래가 심지 끝에 오도록 내립니다
    flame_bottom = min(q.z for q in flame["points"])
    wick_top = top + axis * WICK
    drop = flame_bottom - wick_top.z
    for v in flame["verts"]:
        v.co = to_local @ ((world @ v.co) - Vector((0, 0, drop)))
    # 심지: 윗면에서 불꽃 속까지 (짧게)
    wick_rings = []
    for r, h in enumerate((-0.004, WICK + 0.004)):
        ring = []
        for k in range(6):
            a = 2 * math.pi * k / 6
            p = top + axis * h + (side * math.cos(a) + front * math.sin(a)) * WICK_RADIUS
            ring.append(bm.verts.new(to_local @ p))
        wick_rings.append(ring)
    for k in range(6):
        face = bm.faces.new((wick_rings[0][k], wick_rings[0][(k + 1) % 6], wick_rings[1][(k + 1) % 6], wick_rings[1][k]))
        face.material_index = MAT["Candle_Wick"]
    bm.faces.new(list(reversed(wick_rings[1]))).material_index = MAT["Candle_Wick"]

bm.normal_update()
bm.to_mesh(mesh)
bm.free()
mesh.update()
print(f"초 {len(new_parts)}개를 다시 만들었습니다 (반지름 {RADIUS}, 띠 두 줄, 심지 {WICK})")
