# 새해 스노우볼 마당을 눈 덮인 마당으로 다듬습니다. (이민정)
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다 (양 다리를 바꿨다면 scripts/blender/sheep_legs.py 다음에):
#   exec(open("scripts/blender/newyear_snow.py", encoding="utf-8").read())
#
# - 담장 아래 둘레에 따로 놓여 있던 작은 눈덩이(Wall_Snow 재질의 작은 조각)를 뺍니다.
#   마당 전체가 눈이 되어, 이 눈덩이들이 돌멩이처럼 보였습니다. 지붕 위에 쌓인 눈은 그대로 둡니다.
# - 양의 발마다 둘레에 눈이 볼록하게 쌓인 둔덕을 만들어 발끝이 눈에 살짝 묻히게 합니다.
#   둔덕은 마당(Yard) 메시에 붙여 마당과 같은 재질이라, 웹에서 같은 눈 무늬로 그려집니다 (SnowGlobeGlb.tsx 의 W_Yard).
# 원래 모양은 파일 안의 HanokWall_before · Yard_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

MOUND_R = 0.105  # 둔덕 반지름
MOUND_H = 0.032  # 둔덕이 마당 위로 솟은 높이 (발끝의 갈색 부분이 반쯤 묻힘)
RINGS = 12
AROUND = 40


def backup(obj):
    name = obj.name + "_before"
    if name not in bpy.data.meshes:
        keep = obj.data.copy()
        keep.name = name
        keep.use_fake_user = True
    return bpy.data.meshes[name]


def islands(bm):
    bm.verts.ensure_lookup_table()
    seen = set()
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
        yield part


# ── 담장 아래 작은 눈덩이 빼기 ──
wall = bpy.data.objects["HanokWall"]
source = backup(wall)
snow_index = [m.name for m in source.materials].index("Wall_Snow")
bm = bmesh.new()
bm.from_mesh(source)
lumps = [part for part in islands(bm) if len(part) < 200 and all(f.material_index == snow_index for v in part for f in v.link_faces)]
bmesh.ops.delete(bm, geom=[v for part in lumps for v in part], context="VERTS")
bm.to_mesh(wall.data)
bm.free()
wall.data.update()

# ── 양 발 둘레의 눈 둔덕 ──
yard = bpy.data.objects["Yard"]
ground = backup(yard)
sheep = bpy.data.objects["Sheep"]
leg_index = [m.name for m in sheep.data.materials].index("Sheep_Hoof")
# 발 자리: 양 메시에서 발굽 조각마다의 가운데 (x, y)
hbm = bmesh.new()
hbm.from_mesh(sheep.data)
feet = []
for part in islands(hbm):
    if any(f.material_index == leg_index for v in part for f in v.link_faces):
        pts = [sheep.matrix_world @ v.co for v in part]
        feet.append(Vector((sum(p.x for p in pts) / len(pts), sum(p.y for p in pts) / len(pts))))
hbm.free()

bm = bmesh.new()
bm.from_mesh(ground)
tree = BVHTree.FromBMesh(bm)
to_local = yard.matrix_world.inverted()


def surface(x, y):
    hit = tree.ray_cast(to_local @ Vector((x, y, 2.0)), Vector((0, 0, -1)))
    return hit[0].z if hit[0] else 0.198


for foot in feet:
    rings = []
    for r in range(RINGS + 1):
        t = r / RINGS
        radius = MOUND_R * t
        lift = MOUND_H * (1 - t * t) ** 2  # 가운데가 볼록하고 가장자리는 마당으로 매끈하게 이어짐
        if r == 0:
            rings.append([bm.verts.new((foot.x, foot.y, surface(foot.x, foot.y) + lift))])
            continue
        ring = []
        for k in range(AROUND):
            a = 2 * math.pi * k / AROUND
            x, y = foot.x + math.cos(a) * radius, foot.y + math.sin(a) * radius
            # 가장자리는 마당 바로 아래로 살짝 넣어 틈이 보이지 않게
            ring.append(bm.verts.new((x, y, surface(x, y) + lift - (0.002 if r == RINGS else 0))))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        for k in range(AROUND):
            if len(lower) == 1:
                face = bm.faces.new((lower[0], upper[k], upper[(k + 1) % AROUND]))
            else:
                face = bm.faces.new((lower[k], upper[k], upper[(k + 1) % AROUND], lower[(k + 1) % AROUND]))
            face.smooth = True
bm.normal_update()
bm.to_mesh(yard.data)
bm.free()
yard.data.update()
print(f"담장 아래 눈덩이 {len(lumps)}개 뺌, 양 발 {len(feet)}개에 눈 둔덕")
