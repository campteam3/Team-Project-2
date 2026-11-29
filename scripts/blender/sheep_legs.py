# 새해 스노우볼 양의 다리를 짧고 통통한 기둥으로 다시 만듭니다. (이민정)
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/sheep_legs.py", encoding="utf-8").read())
#
# - 다리: 몸에 비해 작은, 아래로 갈수록 살짝만 좁아지는 부드러운 기둥.
# - 다리 모양: 털 아래로 보이는 부분 전체가 계란 아래쪽처럼, 아래로 갈수록 자연스럽게 좁아져 둥근 발끝으로 모입니다.
#   발끝 부분은 짙은 갈색(발굽)입니다 (참고 그림처럼).
# - 다리 자리: 앞발 · 뒷발을 몸통 가운데 쪽으로 모읍니다.
#   윗부분은 털 속으로 들어가 보이지 않습니다.
# - 다리가 짧아 보이도록 양의 몸(털 · 얼굴 · 귀 · 눈 · 코 · 입)을 LOWER 만큼 내립니다.
#   양 몸에 메시지 장식이 달리는 자리(Slots 의 Slot_00 ~ 38)도 같은 만큼 내립니다.
# 원래 모양은 파일 안의 Sheep_before 에, 원래 자리 높이는 Slot 마다 before_z 값으로 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy
from mathutils import Vector

LOWER = 0.025  # 몸을 내리는 높이
FOOT_Z = 0.165  # 발바닥 높이 (원래 발굽과 같게, 마당에 살짝 묻힘)
TOP_Z = 0.37  # 기둥 윗끝 (털 속)
R_TOP = 0.056  # 다리가 가장 굵은 곳의 반지름
HOOF = 0.045  # 발끝의 갈색 부분 높이
EGG_TOP = 0.275  # 다리가 가장 굵어지는 높이 (털 아래끝보다 조금 위, 여기서부터 발끝까지가 계란 모양)
SHAPE = 2.0  # 계란 곡선의 모양 (2 는 타원, 작을수록 발끝이 더 가늘게 모임)
EGG_STEPS = 18
HOOF_COLOR = (0.17, 0.09, 0.055, 1)  # 짙은 갈색
AROUND = 32
LEGS = [(-0.12, -0.085), (0.12, -0.085), (-0.12, 0.3), (0.12, 0.3)]  # 다리 자리 (x, y). 원래는 앞 y -0.165 · 뒤 0.375

sheep = bpy.data.objects["Sheep"]
if "Sheep_before" not in bpy.data.meshes:
    keep = sheep.data.copy()
    keep.name = "Sheep_before"
    keep.use_fake_user = True
source = bpy.data.meshes["Sheep_before"]
MAT = {m.name: i for i, m in enumerate(source.materials)}

bm = bmesh.new()
bm.from_mesh(source)
bm.verts.ensure_lookup_table()

# 원래 다리(Sheep_Leg) · 발굽(Sheep_Hoof) 조각은 지우고, 나머지(몸)는 내립니다
remove = {MAT["Sheep_Leg"], MAT["Sheep_Hoof"]}
old = [v for v in bm.verts if v.link_faces and all(f.material_index in remove for f in v.link_faces)]
bmesh.ops.delete(bm, geom=old, context="VERTS")
for v in bm.verts:
    v.co.z -= LOWER


# 옆모습 선 (반지름, 높이): 발끝 가운데 → 계란 아래쪽처럼 둥글게 넓어지며 올라감 → 털 속에서는 곧은 기둥 → 윗끝
# 털 아래로 보이는 다리 전체가 하나의 곡선이라, 기둥에 반원을 붙인 것처럼 꺾이지 않고 아래로 갈수록 자연스럽게 좁아집니다.
def egg(z):
    t = min(max((z - FOOT_Z) / (EGG_TOP - FOOT_Z), 0), 1)  # 0: 발끝 ~ 1: 가장 굵은 곳(털 속)
    return R_TOP * (1 - (1 - t) ** SHAPE) ** (1 / SHAPE)


profile = [(0.0, FOOT_Z)]
for i in range(1, EGG_STEPS + 1):
    # 발끝 쪽은 곡선이 빨리 변하므로 촘촘하게
    z = FOOT_Z + (EGG_TOP - FOOT_Z) * (i / EGG_STEPS) ** 1.6
    profile.append((egg(z), z))
for i in range(1, 5):
    z = EGG_TOP + (TOP_Z - EGG_TOP) * i / 4
    profile.append((R_TOP, z))
profile.append((0.0, TOP_Z))

for cx, cy in LEGS:
    rings = []
    for r, z in profile:
        if r == 0:
            rings.append([bm.verts.new((cx, cy, z))])
        else:
            rings.append([bm.verts.new((cx + r * math.cos(2 * math.pi * k / AROUND), cy + r * math.sin(2 * math.pi * k / AROUND), z)) for k in range(AROUND)])
    for lower, upper in zip(rings, rings[1:]):
        zmid = (lower[0].co.z + upper[0].co.z) / 2
        mat = MAT["Sheep_Hoof"] if zmid < FOOT_Z + HOOF else MAT["Sheep_Leg"]
        for k in range(AROUND):
            if len(lower) == 1:
                f = bm.faces.new((lower[0], upper[(k + 1) % AROUND], upper[k]))
            elif len(upper) == 1:
                f = bm.faces.new((lower[k], lower[(k + 1) % AROUND], upper[0]))
            else:
                f = bm.faces.new((lower[k], lower[(k + 1) % AROUND], upper[(k + 1) % AROUND], upper[k]))
            f.material_index = mat
            f.smooth = True
bmesh.ops.recalc_face_normals(bm, faces=[f for f in bm.faces if f.material_index in remove])
bm.normal_update()

mesh = sheep.data
# 재질 목록은 원래와 같은 순서로 맞춰 둔 뒤 면을 넣습니다 (목록을 비우면 면마다의 재질 번호가 0 으로 돌아갑니다)
if [m.name for m in mesh.materials] != [m.name for m in source.materials]:
    mesh.materials.clear()
    for m in source.materials:
        mesh.materials.append(m)
bm.to_mesh(mesh)
bm.free()
mesh.update()

# 메시지 장식 자리도 몸과 같이 내립니다 (원래 높이는 before_z 에 남겨 둠)
for slot in bpy.data.collections["Slots"].all_objects:
    if "before_z" not in slot:
        slot["before_z"] = slot.location.z
    slot.location.z = slot["before_z"] - LOWER
# 발굽 색: 짙은 갈색 (참고 그림처럼)
hoof = bpy.data.materials["Sheep_Hoof"]
shader = next(n for n in hoof.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Base Color"].default_value = HOOF_COLOR
shader.inputs["Roughness"].default_value = 0.45
print(f"양 다리: 계란 모양(가장 굵은 반지름 {R_TOP}), 몸 {LOWER} 내림")
