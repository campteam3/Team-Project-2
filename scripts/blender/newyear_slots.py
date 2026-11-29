# 새해 스노우볼 양 몸의 장식 자리(Slots 의 Slot_00 ~ Slot_38)를 다시 잡습니다. (이민정)
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다 (양 다리를 바꿨다면 scripts/blender/sheep_legs.py 다음에):
#   exec(open("scripts/blender/newyear_slots.py", encoding="utf-8").read())
#
# 지키는 것
#  - 장식이 털 위에 착 붙어 보이게: 장식이 덮는 넓이의 털 높이(가운데값)에 털 끝이 살짝 묻히는 자리를 둡니다.
#    두꺼운 복주머니는 조금 더 묻히고, 얇은 노리개 · 방패연은 살짝만 묻히도록 웹(lib/snowglobe.ts 의 NEWYEAR_BACK)이 모양마다 밀어 줍니다.
#  - 장식의 앞면이 보이게: 앞면(로컬 -Y)이 털 바깥을 보고, 위(로컬 +Z)는 하늘 쪽입니다.
#    겉면 기울기를 따라 눕지만, 양 꼭대기에서도 앞면이 하늘만 보지 않도록 위로 젖혀지는 각도를 TILT_MAX 까지로 둡니다.
#  - 장식마다 앞면 방향을 축으로 ±ROLL 안에서 조금씩 기울여 각도를 다양하게 합니다 (뒤집히지는 않음).
#  - 꼬리보다 아래에는 달지 않습니다 (장식 가운데 높이 MIN_Z 이상). 꼬리 바로 위 · 얼굴 앞 · 얼굴 바로 위 털 한 줄 · 귀 둘레도 비웁니다.
#    몸통 양옆(귀 뒤 · 아래)은 열어 두어 등 쪽으로만 몰리지 않게 합니다.
#  - 자리끼리 될 수 있는 한 멀리: 후보 점 중에서 이미 고른 자리와 가장 먼 점을 하나씩 고릅니다.
# sheep_legs.py 를 다시 돌리면 자리가 예전 높이로 돌아가므로, 그 뒤에는 이 스크립트도 다시 돌립니다.
# 자리 크기(scale 0.05)는 원래와 같습니다. 원래 자리는 파일 안의 Slots_before 묶음(숨김)에 남겨 둡니다.

import math
import random

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

COUNT = 39  # DB 의 ornament_limit 과 같게
SIZE = 0.05  # 자리 크기 (장식 원형의 가장 긴 쪽이 2 라 장식 높이는 약 0.1, 웹에서 메시지 장식은 1.25 배)
FUR = 0.0105  # 웹에서 털 겹이 바깥으로 자라는 길이 (SnowGlobeGlb.tsx 의 SHEEP_FUR)
SINK = 0.5  # 장식 뒷면이 털 끝에서 털 속으로 들어가는 정도 (털 길이에 대한 비율. 살짝 묻혀 붙어 보이게)
HALF = 0.06  # 장식이 털을 덮는 넓이의 절반 (웹 크기 기준)
TILT_MAX = math.radians(90)  # 앞면이 위로 젖혀지는 가장 큰 각도: 겉면 기울기를 그대로 따라 머리 · 등 꼭대기에서는 털 위에 눕습니다
MIN_Z = 0.56  # 장식 가운데의 가장 낮은 높이 (꼬리 가운데 약 0.52, 꼬리 아래끝 0.46)
TAIL = Vector((0.0, 0.62, 0.52))  # 꼬리 가운데. 이 둘레 TAIL_R 안은 비웁니다
TAIL_R = 0.13
ROLL = math.radians(25)  # 장식마다 앞면 방향을 축으로 돌리는 각도의 최대 (뒤집히지 않는 범위에서 다양하게)
EARS = [Vector((-0.28, -0.08, 0.72)), Vector((0.28, -0.08, 0.72))]  # 양 귀의 가운데
AXIS = Vector((0.0, 0.14, 0.0))  # 양 몸의 세로축이 지나는 (x, y). 꼭대기에서 앞면이 볼 바깥쪽을 정할 때 씁니다

sheep = bpy.data.objects["Sheep"]
names = [m.name for m in sheep.data.materials]
wool = names.index("Sheep_Wool")
world = sheep.matrix_world
mesh = sheep.data
tree = BVHTree.FromPolygons([world @ v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons])
turn = world.to_3x3()
wool_ids = sorted({i for p in mesh.polygons if p.material_index == wool for i in p.vertices})
wool_points = [world @ mesh.vertices[i].co for i in wool_ids]
wool_normals = [(turn @ mesh.vertices[i].normal).normalized() for i in wool_ids]
BODY = Vector((AXIS.x, AXIS.y, 0.6))  # 양 몸의 가운데쯤
kd = KDTree(len(wool_points))
for i, p in enumerate(wool_points):
    kd.insert(p, i)
kd.balance()
wool_tree = BVHTree.FromPolygons([world @ v.co for v in mesh.vertices], [p.vertices for p in mesh.polygons if p.material_index == wool])


def blocked(point):
    """얼굴 · 귀를 가리는 자리, 꼬리 둘레"""
    if (point - TAIL).length < TAIL_R:
        return True
    # 얼굴 앞
    if point.y < -0.15 and abs(point.x) < 0.26:
        return True
    # 얼굴 바로 위 털 한 줄 (귀 높이 둘레까지). 머리 꼭대기 뒤쪽은 괜찮음
    if point.y < 0.05 and abs(point.x) < 0.3 and point.z < 0.93:
        return True
    # 귀 둘레 (몸통 양옆은 귀에서 떨어진 곳부터 달 수 있음)
    for ear in EARS:
        if (point - ear).length < 0.14:
            return True
    return False


def frame(point):
    """그 자리의 바깥 방향(앞면이 보는 쪽)과 위 방향"""
    # 매끈한 바깥 방향: 둘레 털 점들의 면 방향을 평균 (털 뭉치 하나하나의 울퉁불퉁함을 무시).
    # 몸 가운데를 향하는 방향(털 뭉치 사이 오목한 곳)은 빼고 셉니다
    away = (point - BODY).normalized()
    normal = Vector()
    for _, index, _ in kd.find_range(point, 0.12):
        if wool_normals[index].dot(away) > 0:
            normal += wool_normals[index]
    radial = Vector((point.x - AXIS.x, point.y - AXIS.y, 0))
    if normal.length < 1e-4:
        normal = away.copy()
    normal = normal.normalized()
    horizontal = Vector((normal.x, normal.y, 0))
    if horizontal.length < 0.2:  # 꼭대기: 몸의 세로축에서 바깥쪽
        horizontal = radial if radial.length > 1e-4 else Vector((0, -1, 0))
    horizontal.normalize()
    tilt = min(math.asin(max(-1.0, min(1.0, normal.z))), TILT_MAX)
    tilt = max(tilt, 0.0)  # 아래를 보지 않게
    out = (horizontal * math.cos(tilt) + Vector((0, 0, 1)) * math.sin(tilt)).normalized()
    up = (Vector((0, 0, 1)) - out * out.z).normalized()
    return out, up


def place(point):
    """장식이 덮는 넓이 안의 털보다 바깥에 놓이는 자리 가운데"""
    out, up = frame(point)
    side = up.cross(out).normalized()
    reaches = []
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            start = point + side * (a * HALF) + up * (b * HALF) + out * 0.25
            hit = wool_tree.ray_cast(start, -out, 0.3)  # 몸 반대편 털에는 닿지 않는 길이
            if hit[0] is not None:
                reaches.append((hit[0] - point).dot(out))
    # 장식이 덮는 넓이의 털 높이 가운데값: 튀어나온 털 뭉치 하나에 떠 있지 않고, 오목한 곳에 빠지지도 않게
    reaches.sort()
    reach = reaches[len(reaches) // 2] if reaches else 0.0
    return point + out * (reach + FUR * (1 - SINK)), out, up


# 후보: 양털 표면 점 중 꼬리보다 위 · 얼굴 · 귀 · 꼬리를 피한 곳 (바깥을 보는 점만)
candidates = []
for p in wool_points[::3]:
    if p.z < MIN_Z - 0.03 or blocked(p):
        continue
    # 겉에 드러난 점인지: 바깥(몸의 가운데에서 먼 쪽)으로 쏘아 털에 다시 맞지 않아야 함
    away = (p - BODY).normalized()
    hit = tree.ray_cast(p + away * 0.004, away, 1.0)
    if hit[0] is not None:
        continue
    candidates.append(p)

placed = []
for p in candidates:
    centre, out, up = place(p)
    if centre.z < MIN_Z or blocked(centre):
        continue
    # 장식 앞쪽이 털에 가리지 않는지 (앞으로 쏘아 털에 맞으면 털 속)
    if wool_tree.ray_cast(centre, out, 0.4)[0] is not None:
        continue
    placed.append((centre, out, up))

# 정면에 가장 가까운 꼭대기 점부터 시작해, 이미 고른 자리에서 가장 먼 점을 하나씩 고릅니다
chosen = [min(placed, key=lambda c: (c[0].y, -c[0].z))]
while len(chosen) < COUNT:
    best = max(placed, key=lambda c: min((c[0] - o[0]).length for o in chosen))
    chosen.append(best)
closest = min((a[0] - b[0]).length for i, a in enumerate(chosen) for b in chosen[i + 1 :])

# 정면(-Y)에서 가까운 순으로 번호를 매깁니다 (웹은 앞쪽 자리부터 씀)
chosen.sort(key=lambda c: (round(abs(math.atan2(c[0].x, -c[0].y)), 2), -c[0].z))

slots_coll = bpy.data.collections["Slots"]
keep = bpy.data.collections.get("Slots_before")
if keep is None:
    keep = bpy.data.collections.new("Slots_before")
    bpy.context.scene.collection.children.link(keep)
    for slot in list(slots_coll.objects):
        copy = slot.copy()
        copy.name = "Before_" + slot.name
        keep.objects.link(copy)


def find(layer, name):
    if layer.name == name:
        return layer
    for child in layer.children:
        found = find(child, name)
        if found:
            return found


find(bpy.context.view_layer.layer_collection, "Slots_before").exclude = True

slots = sorted([o for o in slots_coll.objects if o.name.startswith("Slot_")], key=lambda o: o.name)
assert len(slots) == COUNT, len(slots)
rng = random.Random(2027)
for slot, (centre, out, up) in zip(slots, chosen):
    # 장식마다 조금씩 다른 각도로 기울입니다. 위(로컬 +Z)가 하늘 쪽에 남아 뒤집히지는 않습니다
    up = (Matrix.Rotation(rng.uniform(-ROLL, ROLL), 3, out) @ up).normalized()
    side = up.cross(out).normalized()  # 로컬 +X
    # 로컬 -Y = out, 로컬 +Z = up  →  로컬 +Y = -out
    rotation = Matrix((side, -out, up)).transposed()
    slot.parent = None
    slot.matrix_world = Matrix.Translation(centre) @ rotation.to_4x4() @ Matrix.Scale(SIZE, 4)
print(f"장식 자리 {len(chosen)}개 (후보 {len(placed)}), 자리 사이 가장 가까운 거리 {closest:.3f}")
