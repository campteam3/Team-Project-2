# 새해 스노우볼 받침대의 기와 처마(Base_Eave)를 다시 만듭니다. (이민정)
# scripts/blender/base_eave.py (차명근) 를 바탕으로, 고궁 담장 사진처럼 바꿨습니다:
#  - 처마가 바깥으로 나온 길이를 3/4 로 줄임 (SPREAD)
#  - 기와 간격을 넓힘: 수키와 56줄 → 42줄, 기와 · 막새도 그만큼 조금 키움
#  - 기와 끝의 금빛 막새를 빼고, 기와와 같은 먹색에 단순한 문양을 넣음
#    수막새(둥근 끝): 테 두 줄과 수(壽) 자를 줄인 무늬 / 암막새(반달 판): 둘레 테와 가운데 꽃 하나
#    문양은 그림(design/blender/textures/newyear_eave_mak.png, scripts/blender/newyear_base_textures.py 가 만듦)으로 입힙니다.
# 먼저 그림을 만들고(python scripts/blender/newyear_base_textures.py), Blender 에서 design/blender/newyear.blend 를 연 채로:
#   exec(open("scripts/blender/newyear_eave.py", encoding="utf-8").read())
# 재질: Eave_Tile · Eave_TileEnd (그대로), Eave_Mak (막새 얼굴, 새로 만듦). Eave_Gold 는 더 쓰지 않습니다.
# UV: Eave_Tile 은 base_eave.py 와 같음 (웹의 기와 턱 무늬용).
#   Eave_Mak 은 그림 자리: 왼쪽 반(u 0 ~ 0.5)이 수막새, 오른쪽 반(u 0.5 ~ 1)이 암막새입니다.

import math

import bmesh
import bpy
import os
from mathutils import Vector

NAME = "Base_Eave"


def own(name, source):
    """처마 전용 재질. 없으면 source 를 복사해 만듭니다."""
    material = bpy.data.materials.get(name)
    if material is None:
        material = bpy.data.materials[source].copy()
        material.name = name
    return material


TILE = own("Eave_Tile", "Wall_Tile")
TILE_END = own("Eave_TileEnd", "Wall_TileEnd")
ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
MAK = bpy.data.materials.get("Eave_Mak") or bpy.data.materials.new("Eave_Mak")
MAK.use_nodes = True
_nodes = MAK.node_tree.nodes
_shader = next(n for n in _nodes if n.type == "BSDF_PRINCIPLED")
_tex = next((n for n in _nodes if n.type == "TEX_IMAGE"), None) or _nodes.new("ShaderNodeTexImage")
_tex.image = bpy.data.images.load(os.path.join(ROOT, "design", "blender", "textures", "newyear_eave_mak.png"), check_existing=True)
_tex.image.reload()
_tex.extension = "EXTEND"
MAK.node_tree.links.new(_tex.outputs["Color"], _shader.inputs["Base Color"])
_shader.inputs["Roughness"].default_value = 0.45
MATS = [TILE, TILE_END, MAK]
TILES = 3  # 처마 길이 방향으로 포갠 기와 장 수 (웹에서 이 자리에 겹친 턱을 그립니다)

COUNT = 42  # 수키와 줄 수 (원래 56: 촘촘해서 넓힘)
SEGMENTS = COUNT * 4  # 지붕면을 둘레로 나눈 칸 (수키와 한 줄에 4칸)
# 지붕면의 옆모습 (반지름, 높이): 유리 쪽 → 처마 끝. 유리는 높이 0.088 에서 반지름 0.885 입니다.
# 처마가 치마처럼 넓게 퍼져 보여, 유리 둘레(반지름 0.888)에서 바깥으로 나온 길이를 SPREAD 배로 줄입니다 (원래 1)
SPREAD = 0.75


def pull(radius):
    return 0.888 + (radius - 0.888) * SPREAD


ROOF = [(pull(r), z) for r, z in [(0.888, 0.09), (0.93, 0.071), (0.975, 0.05), (1.02, 0.028), (1.06, 0.01), (1.095, -0.002), (1.122, -0.004)]]
# 처마 끝의 두께와 처마 밑 (몸통 속으로 들어가 끝납니다)
UNDER = [(pull(r), z) for r, z in [(1.128, -0.014), (1.122, -0.036), (1.06, -0.05), (0.99, -0.075), (0.93, -0.1)]]

bm = bmesh.new()
UV = bm.loops.layers.uv.new("UVMap")
# 지붕면을 따라 잰 길이로 기와 자리(v)를 정합니다
_lengths = [0.0]
for (r0, z0), (r1, z1) in zip(ROOF, ROOF[1:]):
    _lengths.append(_lengths[-1] + math.hypot(r1 - r0, z1 - z0))
ALONG = [TILES * length / _lengths[-1] for length in _lengths]


def set_uv(face, uvs):
    for loop, uv in zip(face.loops, uvs):
        loop[UV].uv = uv


def paint(faces, mat, smooth=True):
    for face in faces:
        face.material_index = MATS.index(mat)
        face.smooth = smooth


def trough(angle):
    """암키와 골: 수키와 줄 사이가 살짝 오목합니다. 0(수키와 아래) ~ 1(골 가운데)."""
    return 0.5 - 0.5 * math.cos(angle * COUNT)


# 지붕면과 처마 밑 (한 장으로 이어 돌립니다)
profile = ROOF + UNDER
rings = []
for index, (radius, height) in enumerate(profile):
    ring = []
    for k in range(SEGMENTS):
        a = 2 * math.pi * k / SEGMENTS
        dip = 0.012 * trough(a) if index < len(ROOF) else 0.0
        # 처마 끝은 골마다 아래로 조금 처집니다 (암막새의 둥근 턱)
        sag = 0.012 * trough(a) if index in (len(ROOF) - 1, len(ROOF), len(ROOF) + 1) else 0.0
        ring.append(bm.verts.new((radius * math.cos(a), radius * math.sin(a), height - dip - sag)))
    rings.append(ring)
for index, (a, b) in enumerate(zip(rings, rings[1:])):
    faces = [bm.faces.new((a[k], a[(k + 1) % SEGMENTS], b[(k + 1) % SEGMENTS], b[k])) for k in range(SEGMENTS)]
    edge = len(ROOF) - 1 <= index <= len(ROOF)  # 처마 끝의 두께 면
    paint(faces, TILE_END if edge else TILE)
    v0 = ALONG[min(index, len(ROOF) - 1)]
    v1 = ALONG[min(index + 1, len(ROOF) - 1)]
    for face in faces:
        set_uv(face, [(0, v0), (0, v0), (0, v1), (0, v1)])


def tube(points, radii, mat, segments, along=None, face=False):
    """along: 점마다의 기와 자리(v). face: 앞쪽 마구리에 막새 얼굴 UV(원)를 줍니다."""
    points = [Vector(p) for p in points]
    made = []
    normal = None
    for i, point in enumerate(points):
        ahead = points[min(i + 1, len(points) - 1)]
        behind = points[max(i - 1, 0)]
        tangent = (ahead - behind).normalized()
        if normal is None:
            normal = Vector((0, 0, 1))
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        binormal = tangent.cross(normal)
        made.append([bm.verts.new(point + (normal * math.cos(t) + binormal * math.sin(t)) * radii[i]) for t in (2 * math.pi * k / segments for k in range(segments))])
    faces = []
    for i, (a, b) in enumerate(zip(made, made[1:])):
        ring = [bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k])) for k in range(segments)]
        for quad in ring:
            set_uv(quad, [(1, along[i]), (1, along[i]), (1, along[i + 1]), (1, along[i + 1])] if along else [(2, 0)] * 4)
        faces += ring
    paint(faces, mat)
    back, front = bm.faces.new(list(reversed(made[0]))), bm.faces.new(made[-1])
    paint([back, front], mat, smooth=False)
    set_uv(back, [(2, 0)] * segments)
    circle = [(math.sin(t), math.cos(t)) for t in (2 * math.pi * k / segments for k in range(segments))]  # 위쪽이 (0, 1)
    # 막새 얼굴: 그림 왼쪽 반의 원
    set_uv(front, [(0.25 + 0.25 * x, 0.5 + 0.5 * y) for x, y in circle] if face else [(2, 0)] * segments)


# 수키와와 막새
for k in range(COUNT):
    a = 2 * math.pi * k / COUNT
    out = Vector((math.cos(a), math.sin(a), 0))
    spine = [out * radius + Vector((0, 0, height + 0.006)) for radius, height in ROOF]
    radii = [0.024 + 0.014 * i / (len(ROOF) - 1) for i in range(len(ROOF))]  # 바깥으로 갈수록 굵게 (줄 사이가 벌어지므로)
    tube(spine, radii, TILE, 6, along=ALONG)
    # 막새: 수키와 끝에 조금 더 큰 둥근 마구리. 기와와 같은 먹색, 얼굴에 문양
    tip = spine[-1]
    forward = (spine[-1] - spine[-2]).normalized()
    tube([tip - forward * 0.004, tip + forward * 0.016], [0.05, 0.05], TILE_END, 16)
    tube([tip + forward * 0.015, tip + forward * 0.02], [0.049, 0.049], MAK, 24, face=True)

# 암막새: 수키와 사이마다 처마 끝에서 아래로 늘어지는 반달 모양 판. 수막새보다 조금 뒤에 있습니다
PLATE_HALF, PLATE_TOP, PLATE_MID, PLATE_DROP = 0.06, -0.012, -0.03, 0.04  # newyear_base_textures.py 와 같게
outline = [(-PLATE_HALF, PLATE_TOP), (PLATE_HALF, PLATE_TOP)] + [(PLATE_HALF * math.cos(t), PLATE_MID + PLATE_DROP * math.sin(t)) for t in (-math.pi * i / 12 for i in range(13))]
for k in range(COUNT):
    a = 2 * math.pi * (k + 0.5) / COUNT
    out = Vector((math.cos(a), math.sin(a), 0))
    side = Vector((-math.sin(a), math.cos(a), 0))
    layers = [[bm.verts.new(out * radius + side * x + Vector((0, 0, z))) for x, z in outline] for radius in (pull(1.132), pull(1.112))]
    faces = [bm.faces.new(layers[0]), bm.faces.new(list(reversed(layers[1])))]
    count = len(outline)
    faces += [bm.faces.new((layers[0][i], layers[1][i], layers[1][(i + 1) % count], layers[0][(i + 1) % count])) for i in range(count)]
    paint(faces, TILE_END, smooth=False)
    # 앞면(바깥쪽)에 문양: 그림 오른쪽 반
    paint(faces[:1], MAK, smooth=False)
    zb = PLATE_MID - PLATE_DROP
    set_uv(faces[0], [(0.75 + 0.25 * x / PLATE_HALF, (z - zb) / (PLATE_TOP - zb)) for x, z in outline])

bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
mesh = bpy.data.meshes.new(NAME)
bm.to_mesh(mesh)
bm.free()
for mat in MATS:
    mesh.materials.append(mat)
obj = bpy.data.objects.get(NAME)
if obj is None:
    obj = bpy.data.objects.new(NAME, mesh)
    bpy.data.collections["SnowGlobe"].objects.link(obj)
else:
    old = obj.data
    obj.data = mesh
    if old.users == 0:
        bpy.data.meshes.remove(old)
bpy.context.view_layer.update()
RESULT = f"처마: {NAME} 점 {len(mesh.vertices)}"
print(RESULT)
