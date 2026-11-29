# 새해 스노우볼 받침대를 한옥 기단으로 바꿉니다. (이민정)
# 먼저 그림 두 장을 만들고(python scripts/blender/newyear_base_textures.py),
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/newyear_base.py", encoding="utf-8").read())
#
# - 기와 처마(Base_Eave) · 명판은 그대로 둡니다.
# - 몸통(Base_Body): 아래는 화강석 두 단 계단, 그 위는 네모난 화강석 벽, 처마 바로 아래는 회색 벽돌 띠 (고궁 담장처럼).
#   크리스마스 받침대의 빨간 원통 모양에서 바꿨습니다. 명판이 붙는 자리의 굵기는 원래와 거의 같습니다.
# - 크리스마스 받침대에서 온 금테 두 줄(Base_GoldRim_Top · Bottom)과 금 문양(Base_Relief_newyear)은
#   Base_Old 묶음으로 옮겨 숨깁니다 (웹으로 내보내지 않음). 지우지 않았으니 되돌릴 수 있습니다.
# 원래 몸통 모양은 파일 안의 Base_Body_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math
import os

import bmesh
import bpy

ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
TEX = os.path.join(ROOT, "design", "blender", "textures")
AROUND = 128

body = bpy.data.objects["Base_Body"]
if "Base_Body_before" not in bpy.data.meshes:
    keep = body.data.copy()
    keep.name = "Base_Body_before"
    keep.use_fake_user = True


def image_material(name, file, roughness):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    nodes = material.node_tree.nodes
    shader = next(n for n in nodes if n.type == "BSDF_PRINCIPLED")
    tex = next((n for n in nodes if n.type == "TEX_IMAGE"), None) or nodes.new("ShaderNodeTexImage")
    tex.image = bpy.data.images.load(os.path.join(TEX, file), check_existing=True)
    tex.image.reload()
    material.node_tree.links.new(tex.outputs["Color"], shader.inputs["Base Color"])
    shader.inputs["Roughness"].default_value = roughness
    return material


stone = image_material("Base_Stone", "newyear_stone.jpg", 0.85)
brick = image_material("Base_Brick", "newyear_brick.jpg", 0.8)
red = bpy.data.materials["Base_RedMat"]
MATS = [stone, brick, red]
STONE, BRICK, RED = 0, 1, 2

# 옆모습: (반지름, 높이) 점들을 이은 띠. 띠마다 재질, 그림을 한 바퀴에 몇 번 반복할지(repeat), 그림의 세로 범위(v0 → v1)
# 그림 세로: 화강석 그림은 5줄(한 줄 0.2), 벽돌 그림은 띠 하나
SECTIONS = [
    # 바닥면: 가운데에서 바깥 둘레까지 막습니다 (낮은 각도에서 보면 뚫려 보였음)
    (STONE, 5, (0.0, 0.0), [(0.0, -0.655), (1.13, -0.655)]),
    # 아래 계단 (큰 돌 한 줄): 바닥 → 둥근 모서리 → 옆면 → 윗면
    (STONE, 5, (0.0, 0.2), [(1.13, -0.655), (1.185, -0.648), (1.195, -0.632), (1.195, -0.582), (1.185, -0.568), (1.17, -0.565)]),
    (STONE, 5, (0.2, 0.24), [(1.17, -0.565), (1.115, -0.565)]),
    # 둘째 계단
    (STONE, 6, (0.4, 0.6), [(1.115, -0.565), (1.112, -0.556), (1.112, -0.486), (1.104, -0.474), (1.09, -0.471)]),
    (STONE, 6, (0.6, 0.64), [(1.09, -0.471), (1.065, -0.471)]),
    # 화강석 벽 (5줄)
    # 명판이 붙는 높이라 원래 몸통과 같은 굵기로 둡니다 (굵으면 명판이 묻힘)
    (STONE, 6, (0.0, 1.0), [(1.065, -0.471), (1.062, -0.46), (1.035, -0.35), (0.992, -0.225), (0.97, -0.16)]),
    # 회색 벽돌 띠 (처마 바로 아래, 3줄). 명판 윗선에 걸리지 않게 처마 쪽으로 좁혔습니다.
    # 그림의 위(v = 0)가 처마 쪽이라 거꾸로 붙입니다
    (BRICK, 6, (1.0, 0.0), [(0.97, -0.16), (0.955, -0.095)]),
    # 처마 속 윗부분. 처마를 좁혀 끝이 조금 보이므로 벽돌 띠 맨 위와 같은 색으로 둡니다
    (BRICK, 1, (0.0, 0.0), [(0.955, -0.095), (0.96, 0.0), (0.92, 0.05), (0.0, 0.05)]),
]

bm = bmesh.new()
uv = bm.loops.layers.uv.new("UVMap")
for material, repeat, (v0, v1), points in SECTIONS:
    # 띠 안에서 그림 세로 위치: 이어진 길이에 비례
    lengths = [0.0]
    for a, b in zip(points, points[1:]):
        lengths.append(lengths[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
    total = lengths[-1] or 1.0
    rings = []
    for (r, z), length in zip(points, lengths):
        v = v0 + (v1 - v0) * length / total
        ring = [bm.verts.new((r * math.cos(2 * math.pi * k / AROUND), r * math.sin(2 * math.pi * k / AROUND), z)) for k in range(AROUND)]
        rings.append((ring, v, r))
    for (lower, va, ra), (upper, vb, rb) in zip(rings, rings[1:]):
        for k in range(AROUND):
            k2 = (k + 1) % AROUND
            if ra < 1e-6:
                face = bm.faces.new((lower[k], upper[k2], upper[k]))
            elif rb < 1e-6:
                face = bm.faces.new((lower[k], lower[k2], upper[k]))
            else:
                face = bm.faces.new((lower[k], lower[k2], upper[k2], upper[k]))
            face.material_index = material
            face.smooth = True
            u0 = repeat * k / AROUND
            u1 = repeat * (k + 1) / AROUND  # 이음매에서 1 을 넘어 그림이 그대로 이어집니다
            if ra < 1e-6:
                corners = [(0.03, 0.1)] * 3  # 바닥면은 돌 하나의 가운데 색으로 (그림이 방사형으로 늘어나지 않게)
            else:
                corners = [(u0, va), (u1, va), (u1, vb), (u0, vb)]
            for loop, (cu, cv) in zip(face.loops, corners):
                loop[uv].uv = (cu, cv)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

mesh = body.data
if [m.name for m in mesh.materials] != [m.name for m in MATS]:
    mesh.materials.clear()
    for m in MATS:
        mesh.materials.append(m)
bm.to_mesh(mesh)
bm.free()
mesh.update()

# 크리스마스 받침대의 금테 · 금 문양은 숨김 묶음으로
old = bpy.data.collections.get("Base_Old") or bpy.data.collections.new("Base_Old")
if old.name not in bpy.context.scene.collection.children:
    bpy.context.scene.collection.children.link(old)
for name in ("Base_GoldRim_Top", "Base_GoldRim_Bottom", "Base_Relief_newyear"):
    obj = bpy.data.objects.get(name)
    if obj and old not in obj.users_collection:
        for c in list(obj.users_collection):
            c.objects.unlink(obj)
        old.objects.link(obj)


def find(layer, name):
    if layer.name == name:
        return layer
    for child in layer.children:
        found = find(child, name)
        if found:
            return found


find(bpy.context.view_layer.layer_collection, "Base_Old").exclude = True
print("받침대: 한옥 기단 (화강석 계단 · 화강석 벽 · 회색 벽돌 띠)")
