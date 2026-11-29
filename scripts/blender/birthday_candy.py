# 생일 케이크 장식 "사탕"을 가운데 띠가 둘러진 투명한 막대사탕 머리 모양으로 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_candy.py", encoding="utf-8").read())
#
# - 동그란 사탕 가운데에 납작한 띠가 한 바퀴 둘러지고, 띠는 구슬보다 살짝 튀어나와 모서리가 둥급니다 (참고 사진처럼, 막대는 없음).
# - 옆모습 선 하나를 세로축으로 돌려 만들어서 구슬과 띠가 한 덩어리로 매끈하게 이어집니다.
# - 재질 Top_CandyMain 은 투명한 사탕으로 (빛이 비쳐 들어가는 유리 같은 재질, 매끈한 광택).
# - 크기 · 바닥 높이는 원래 사탕과 같습니다 (지름 1, 바닥 -0.04).
# 원래 모양은 파일 안의 Top_Candy_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy

R = 0.5  # 구슬 반지름
CENTER = 0.46  # 구슬 가운데 높이 (원래 사탕과 같게)
BAND_H = 0.2  # 띠의 높이
BAND_OUT = 0.035  # 띠가 구슬 밖으로 튀어나온 정도
BAND_ROUND = 0.03  # 띠 모서리의 둥근 정도
AROUND = 48  # 둘레 칸 수
ARC = 14  # 구슬 위 · 아래 곡면의 칸 수
CORNER = 6  # 띠 모서리 하나의 칸 수

obj = bpy.data.objects["Top_Candy"]
if "Top_Candy_before" not in bpy.data.meshes:
    keep = obj.data.copy()
    keep.name = "Top_Candy_before"
    keep.use_fake_user = True

# ── 옆모습 선 (반지름, 높이): 아래 끝 → 띠 → 위 끝 ──
half = BAND_H / 2
band_r = math.sqrt(R * R - half * half) + BAND_OUT  # 띠 바깥 반지름
edge_r = math.sqrt(R * R - half * half)  # 띠가 구슬과 만나는 곳의 구슬 반지름
start = math.asin(half / R)  # 띠 가장자리의 구슬 각도

profile = []
# 아래 곡면: 아래 끝(-90°)부터 띠 아래 가장자리까지
for i in range(ARC + 1):
    a = -math.pi / 2 + (math.pi / 2 - start) * i / ARC
    profile.append((R * math.cos(a), CENTER + R * math.sin(a)))
# 띠 아랫면: 구슬에서 밖으로 나와 둥근 모서리를 돌아 옆면으로
def corner(cx, cz, a0, a1):
    for i in range(1, CORNER + 1):
        a = a0 + (a1 - a0) * i / CORNER
        profile.append((cx + BAND_ROUND * math.cos(a), cz + BAND_ROUND * math.sin(a)))
corner(band_r - BAND_ROUND, CENTER - half + BAND_ROUND, -math.pi / 2, 0)
corner(band_r - BAND_ROUND, CENTER + half - BAND_ROUND, 0, math.pi / 2)
profile.append((edge_r, CENTER + half))
# 위 곡면: 띠 위 가장자리부터 위 끝(+90°)까지
for i in range(1, ARC + 1):
    a = start + (math.pi / 2 - start) * i / ARC
    profile.append((R * math.cos(a), CENTER + R * math.sin(a)))

# ── 세로축으로 돌려 면 만들기 ──
bm = bmesh.new()
rings = []
for r, z in profile:
    if r < 1e-6:
        rings.append([bm.verts.new((0, 0, z))])
        continue
    rings.append([bm.verts.new((r * math.cos(2 * math.pi * k / AROUND), r * math.sin(2 * math.pi * k / AROUND), z)) for k in range(AROUND)])
for lower, upper in zip(rings, rings[1:]):
    for k in range(AROUND):
        if len(lower) == 1:
            bm.faces.new((lower[0], upper[k], upper[(k + 1) % AROUND]))
        elif len(upper) == 1:
            bm.faces.new((lower[k], lower[(k + 1) % AROUND], upper[0]))
        else:
            bm.faces.new((lower[k], lower[(k + 1) % AROUND], upper[(k + 1) % AROUND], upper[k]))
for f in bm.faces:
    f.smooth = True
# 면 방향을 모두 바깥으로 (아래 끝의 부채꼴 면이 안쪽을 보면 웹에서 뒷면으로 빠져 바닥에 구멍처럼 보입니다)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.normal_update()

mesh = obj.data
materials = list(mesh.materials)
bm.to_mesh(mesh)
bm.free()
mesh.materials.clear()
for m in materials:
    mesh.materials.append(m)
mesh.update()

# ── 투명한 사탕 재질 ──
material = bpy.data.materials["Top_CandyMain"]
shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
shader.inputs["Transmission Weight"].default_value = 1.0
shader.inputs["Roughness"].default_value = 0.04
shader.inputs["IOR"].default_value = 1.45
shader.inputs["Coat Weight"].default_value = 1.0
shader.inputs["Coat Roughness"].default_value = 0.02
print(f"사탕: 지름 {R * 2}, 띠 높이 {BAND_H}, 띠 튀어나옴 {BAND_OUT}, 투명 재질")
