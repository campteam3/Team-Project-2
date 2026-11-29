# 생일 케이크 장식 "별 젤리"를 투명하고 탱글한 별 젤리 + 안에 든 반짝이 가루로 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_jelly.py", encoding="utf-8").read())
#
# - 별: 팔이 통통하고 끝이 둥근 별. 가운데는 볼록하고, 가장자리는 도톰하게 말린 테두리가 한 줄 돕니다 (참고 사진처럼).
# - 두께: 원래보다 두껍게 (0.5 → THICK). 앞면은 원래처럼 y = 0, 뒤로 두꺼워집니다.
# - 반짝이 가루: 젤리 속에 작은 조각(GLITTER 개)이 흩어져 있습니다. 재질은 Top_JellyGlitter (은빛 반짝이).
# - 젤리 재질 Top_Jelly: 투명하고 매끈한 광택 (원래의 설탕 묻은 결은 뺌). 원래 재질은 Top_Jelly_before 로 남김.
# 원래 모양은 파일 안의 Top_Star_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다 (반짝이 자리도 같게).

import math
import random

import bmesh
import bpy

R_OUT = 0.96  # 별 끝까지의 반지름 (원래 별과 같게)
R_IN = 0.5  # 별 팔 사이 오목한 곳의 반지름 (클수록 통통한 별)
ROUND = 9.0  # 팔 끝 · 오목한 곳을 둥글리는 정도 (도, 클수록 둥긂)
THICK = 0.7  # 두께
RIM = 0.1  # 가장자리 도톰한 테두리의 높이 (두께 비율)
CENTER_Z = 0.07  # 별 가운데 높이 (원래 별과 같게)
AROUND = 120  # 둘레 칸 수
RINGS = 16  # 가운데 → 가장자리 칸 수
GLITTER = 1100  # 반짝이 조각 수
GLITTER_SIZE = (0.006, 0.013)

obj = bpy.data.objects["Top_Star"]
if "Top_Star_before" not in bpy.data.meshes:
    keep = obj.data.copy()
    keep.name = "Top_Star_before"
    keep.use_fake_user = True


def _star_radius(a):
    """곧은 변의 별(꼭짓점 10개)에서 각 a 방향 가장자리까지 반지름"""
    step = math.pi / 5
    k = math.floor((a - math.pi / 2) / step)
    a0 = math.pi / 2 + k * step
    r0, r1 = (R_OUT, R_IN) if k % 2 == 0 else (R_IN, R_OUT)
    p0 = (r0 * math.cos(a0), r0 * math.sin(a0))
    p1 = (r1 * math.cos(a0 + step), r1 * math.sin(a0 + step))
    # 방향 a 의 반직선과 변 p0-p1 의 교점
    dx, dy = math.cos(a), math.sin(a)
    ex, ey = p1[0] - p0[0], p1[1] - p0[1]
    t = (p0[0] * ey - p0[1] * ex) / (dx * ey - dy * ex)
    return t


# 곧은 별의 반지름을 둘레를 따라 부드럽게 고르면, 팔은 넓은 삼각형 그대로이고 끝과 오목한 곳만 둥글어집니다
_SAMPLES = 1440
_raw = [_star_radius(2 * math.pi * i / _SAMPLES) for i in range(_SAMPLES)]
_width = ROUND / 360 * _SAMPLES
_kernel = [math.exp(-0.5 * (j / _width) ** 2) for j in range(-int(3 * _width), int(3 * _width) + 1)]
_smooth = [sum(_raw[(i + j - len(_kernel) // 2) % _SAMPLES] * w for j, w in enumerate(_kernel)) / sum(_kernel) for i in range(_SAMPLES)]
_scale = R_OUT / max(_smooth)  # 둥글리며 줄어든 팔 끝을 원래 크기로


def outline(a):
    """각 a 방향의 별 가장자리까지 반지름 (위쪽 +z 가 한 팔의 끝)"""
    i = (a / (2 * math.pi) * _SAMPLES) % _SAMPLES
    i0 = int(i)
    f = i - i0
    return (_smooth[i0] * (1 - f) + _smooth[(i0 + 1) % _SAMPLES] * f) * _scale


def half_thickness(s):
    """가운데(0) → 가장자리(1)의 반 두께: 가운데는 볼록, 가장자리 바로 안쪽에 도톰한 테두리, 끝은 둥글게 말림"""
    dome = (1 - s ** 6) ** 0.4
    rim = 1 + RIM * math.exp(-(((s - 0.86) / 0.07) ** 2))
    flat = 0.9 + 0.1 * (1 - s * s)  # 가운데가 너무 부풀지 않게 조금 눌림
    return THICK / 2 * dome * rim * flat


# ── 젤리 몸통: 앞면과 뒷면을 가장자리에서 이어 붙인 볼록한 별 ──
bm = bmesh.new()
mid_y = -THICK / 2  # 두께의 가운데 (앞면이 y = 0)
front, back = [], []
for side, rows in ((1, front), (-1, back)):
    for r in range(RINGS + 1):
        s = r / RINGS
        h = half_thickness(s)
        if r == 0:
            rows.append([bm.verts.new((0, mid_y + side * h, CENTER_Z))])
            continue
        row = []
        for k in range(AROUND):
            a = 2 * math.pi * k / AROUND
            rr = outline(a) * s
            row.append(bm.verts.new((math.cos(a) * rr, mid_y + side * h, CENTER_Z + math.sin(a) * rr)))
        rows.append(row)
# 가장자리 줄(s = 1)은 앞뒤가 같은 자리 (두께 0) 이므로 하나로 씁니다
back[-1] = front[-1]
for rows, flip in ((front, False), (back, True)):
    for r in range(RINGS):
        lower, upper = rows[r], rows[r + 1]
        for k in range(AROUND):
            if len(lower) == 1:
                face = (lower[0], upper[k], upper[(k + 1) % AROUND])
            else:
                face = (lower[k], upper[k], upper[(k + 1) % AROUND], lower[(k + 1) % AROUND])
            bm.faces.new(tuple(reversed(face)) if flip else face)
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)

# ── 반짝이 가루: 젤리 속에 흩어진 작은 육각 조각 ──
rng = random.Random(7)
flakes = []
while len(flakes) < GLITTER:
    a = rng.uniform(0, 2 * math.pi)
    s = math.sqrt(rng.uniform(0, 1)) * 0.9
    y = mid_y + rng.uniform(-1, 1) * half_thickness(s) * 0.75
    rr = outline(a) * s
    flakes.append(((math.cos(a) * rr, y, CENTER_Z + math.sin(a) * rr), rng.uniform(*GLITTER_SIZE), (rng.uniform(0, math.pi), rng.uniform(0, math.pi), rng.uniform(0, math.pi))))
flake_faces = []
from mathutils import Euler, Vector  # noqa: E402

for (x, y, z), size, rot in flakes:
    turn = Euler(rot).to_matrix()
    ring = []
    for k in range(6):
        a = 2 * math.pi * k / 6
        p = turn @ Vector((math.cos(a) * size, math.sin(a) * size, 0))
        ring.append(bm.verts.new((x + p.x, y + p.y, z + p.z)))
    flake_faces.append(bm.faces.new(ring))

for f in bm.faces:
    f.smooth = True
for f in flake_faces:
    f.smooth = False
bm.normal_update()

# ── 재질: 젤리 + 반짝이 ──
jelly = bpy.data.materials["Top_Jelly"]
if "Top_Jelly_before" not in bpy.data.materials:
    old = jelly.copy()
    old.name = "Top_Jelly_before"
    old.use_fake_user = True
shader = next(n for n in jelly.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
for name in ("Roughness", "Normal", "Coat Normal", "Base Color"):
    for link in list(shader.inputs[name].links):
        jelly.node_tree.links.remove(link)
shader.inputs["Base Color"].default_value = (0.45, 0.72, 1.0, 1)
shader.inputs["Transmission Weight"].default_value = 1.0
shader.inputs["Roughness"].default_value = 0.05
shader.inputs["IOR"].default_value = 1.4
shader.inputs["Coat Weight"].default_value = 1.0
shader.inputs["Coat Roughness"].default_value = 0.03

glitter = bpy.data.materials.get("Top_JellyGlitter") or bpy.data.materials.new("Top_JellyGlitter")
glitter.use_nodes = True
g = next(n for n in glitter.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
g.inputs["Base Color"].default_value = (0.92, 0.94, 1.0, 1)
g.inputs["Metallic"].default_value = 1.0
g.inputs["Roughness"].default_value = 0.15
# 투명한 젤리 속에서도 보이도록 살짝 스스로 빛나게
g.inputs["Emission Color"].default_value = (1, 1, 1, 1)
g.inputs["Emission Strength"].default_value = 1.4

mesh = obj.data
bm.to_mesh(mesh)
bm.free()
mesh.materials.clear()
mesh.materials.append(jelly)
mesh.materials.append(glitter)
flake_count = GLITTER
for poly in mesh.polygons[len(mesh.polygons) - flake_count:]:
    poly.material_index = 1
mesh.update()
# 반짝이 조각은 부드럽게 나누면 뭉개지므로, 몸통이 이미 촘촘해 Subsurf 는 끕니다
sub = obj.modifiers.get("Subsurf")
if sub:
    sub.show_viewport = False
    sub.show_render = False
print(f"별 젤리: 두께 {THICK}, 반짝이 {GLITTER}개")
