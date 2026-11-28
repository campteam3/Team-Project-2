# 생일 케이크에 두른 리본을 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_ribbon.py", encoding="utf-8").read())
#
# - 띠: 같은 높이 · 같은 너비로 케이크 몸통을 빙 두릅니다. 각도마다 몸통 표면을 재서 그 바로 바깥에 붙이므로
#   꼬이거나 떠 있는 곳이 없습니다. 높이는 아래 조개 크림(위 끝 0.216)과 흘러내린 아이싱 사이입니다.
# - 나비 리본(정면): 광택 나는 새틴 리본입니다.
#     고리 두 개: 가운데에서 좁게 모였다가 바깥으로 갈수록 넓게 퍼지며 부풀고, 끝은 열려 있습니다
#     꼬리 두 개: 넓게 퍼지며 아래로 늘어지고, 살짝 뒤틀리며, 끝은 V 자로 잘립니다
#     가운데: 리본이 한 번 감싸고, 그 위에 금테 두른 하트 보석, 아래에 작은 하트 장식이 매달립니다
#   리본 전체를 케이크 둘레의 곡면을 따라 감싸서, 위나 옆에서 봐도 케이크에 붙은 리본으로 보입니다.
#   어느 점도 케이크 · 조개 크림 · 아이싱 안으로 들어가지 않게, 표면을 재서 바깥으로 밀어 둡니다.
# 리본 두께는 물체의 두께 수정자(Solidify)가 줍니다. 여기서는 얇은 면만 만듭니다.
# 원래 모양은 파일 안의 Cake_Ribbon_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy
from mathutils import Vector

# ── 띠
BAND_BOTTOM = 0.222  # 띠 아래 끝 높이 (조개 크림 위 끝 0.216 바로 위)
BAND_TOP = 0.272  # 띠 위 끝 높이
GAP = 0.005  # 몸통 표면에서 띠 가운데까지
AROUND = 160  # 둘레를 나눈 칸 수
ROWS = 4  # 위아래 줄 수

# ── 나비 리본 (장면 단위, 케이크 지름은 약 1.3)
BOW_ANGLE = -90  # 정면 (도)
LOOP_LENGTH = 0.150  # 고리가 옆으로 뻗은 길이
LOOP_DEPTH = 0.085  # 고리가 부푼 앞뒤 두께 (위에서 보면 둥근 고리 구멍의 폭)
LOOP_PINCH = 0.022  # 가운데로 모인 곳의 너비
LOOP_WIDTH = 0.092  # 고리 바깥쪽 너비 (가장 넓은 곳)
LOOP_TILT = 9  # 고리를 위로 들어 올린 각도 (도). 거의 수평으로 펼쳐집니다
TAIL_LENGTH = 0.200  # 꼬리 길이 (받침대에 닿으면 그 위에 늘어집니다)
TAIL_START = 0.030  # 꼬리 시작 너비
TAIL_END = 0.066  # 꼬리 끝 너비
TAIL_SPREAD = 30  # 꼬리가 벌어지는 각도 (도, 아래 방향에서)
TAIL_TWIST = 0.35  # 꼬리가 뒤틀리는 정도 (라디안)
KNOT_WIDTH = 0.036  # 가운데를 감싼 리본의 너비
KNOT_SPAN = 0.020  # 감싼 리본의 가로 반폭
GEM_WIDTH = 0.052  # 가운데 하트 보석의 가로
CHARM_WIDTH = 0.020  # 매달린 작은 하트의 가로
CLEAR = 0.006  # 케이크 표면에서 리본까지 띄우는 최소 거리

ribbon = bpy.data.objects["Cake_Ribbon"]
if "Cake_Ribbon_before" not in bpy.data.meshes:
    keep = ribbon.data.copy()
    keep.name = "Cake_Ribbon_before"
    keep.use_fake_user = True


# ── 재질: 광택 나는 새틴 · 분홍 보석 · 금테
def satin():
    material = bpy.data.materials["Cake_Ribbon"]
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = (0.96, 0.58, 0.70, 1)
    shader.inputs["Roughness"].default_value = 0.24
    shader.inputs["Anisotropic"].default_value = 0.65  # 결 방향으로 길게 번지는 새틴 광택
    shader.inputs["Sheen Weight"].default_value = 0.35
    shader.inputs["Sheen Tint"].default_value = (1, 0.92, 0.95, 1)
    shader.inputs["Coat Weight"].default_value = 0.15
    shader.inputs["Coat Roughness"].default_value = 0.2
    shader.inputs["Specular IOR Level"].default_value = 0.6
    return material


def plain_material(name, color, metallic, roughness, extra=None):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    for key, value in (extra or {}).items():
        shader.inputs[key].default_value = value
    return material


materials = [satin(),
             plain_material("Ribbon_Gem", (0.96, 0.40, 0.62, 1), 0.0, 0.05, {"Coat Weight": 1.0, "Specular IOR Level": 1.0, "IOR": 2.0}),
             plain_material("Ribbon_Gold", (1.0, 0.78, 0.45, 1), 1.0, 0.22)]
mesh_materials = ribbon.data.materials
for material in materials:
    if material.name not in [m.name for m in mesh_materials]:
        mesh_materials.append(material)
SATIN, GEM, GOLD = (list(m.name for m in mesh_materials).index(x.name) for x in materials)

depsgraph = bpy.context.evaluated_depsgraph_get()
cake_parts = [bpy.data.objects[n].evaluated_get(depsgraph) for n in ("Cake_Body", "Cake_BottomCream", "Cake_Icing")]
stand = bpy.data.objects["Stand_Body"].evaluated_get(depsgraph)


def floor_height(point):
    """그 자리의 받침대 윗면 높이"""
    inv = stand.matrix_world.inverted()
    ok, hit, _, _ = stand.ray_cast(inv @ Vector((point.x, point.y, 1.0)), (inv.to_3x3() @ Vector((0, 0, -1))).normalized())
    return (stand.matrix_world @ hit).z if ok else -1.0
body = cake_parts[0]
world = ribbon.matrix_world
to_local = world.inverted()


def surface_radius(angle, z):
    """케이크 몸통 표면까지의 거리 (그 각도 · 높이에서)"""
    out = Vector((math.cos(angle), math.sin(angle), 0))
    inv = body.matrix_world.inverted()
    ok, hit, _, _ = body.ray_cast(inv @ (Vector((0, 0, z)) + out * 1.2), (inv.to_3x3() @ -out).normalized())
    return math.hypot(*(body.matrix_world @ hit).xy) if ok else 0.64


def cake_depth(point):
    """point 에서 케이크 바깥쪽(가운데에서 멀어지는 방향)으로 본 케이크 표면의 높이. 표면이 없으면 None"""
    out = Vector((point.x, point.y, 0)).normalized()
    best = None
    for part in cake_parts:
        inv = part.matrix_world.inverted()
        ok, hit, _, _ = part.ray_cast(inv @ (point + out * 0.5), (inv.to_3x3() @ -out).normalized())
        if ok:
            depth = (part.matrix_world @ hit - point).dot(out)
            best = depth if best is None else max(best, depth)
    return best


bm = bmesh.new()


def strip(rows, closed=False, material=SATIN):
    """rows: 줄마다 점 목록. 리본 한 장을 이어 붙입니다"""
    made = [[bm.verts.new(to_local @ p) for p in row] for row in rows]
    count = len(made) if closed else len(made) - 1
    for i in range(count):
        a, b = made[i], made[(i + 1) % len(made)]
        for j in range(len(a) - 1):
            face = bm.faces.new((a[j], a[j + 1], b[j + 1], b[j]))
            face.material_index = material
            face.smooth = True
    return made


# ── 띠
front = math.radians(BOW_ANGLE)
rings = []
for i in range(AROUND):
    angle = front + 2 * math.pi * i / AROUND  # 이음매는 매듭 뒤에 숨깁니다
    rings.append([
        Vector((math.cos(angle), math.sin(angle), 0)) * (surface_radius(angle, z) + GAP) + Vector((0, 0, z))
        for z in (BAND_BOTTOM + (BAND_TOP - BAND_BOTTOM) * j / (ROWS - 1) for j in range(ROWS))
    ])
strip(rings, closed=True)

# ── 나비 리본: 정면을 기준으로 (가로 x, 세로 y, 앞으로 d) 에 그린 뒤 케이크 둘레의 곡면에 감쌉니다
CENTER_Z = (BAND_BOTTOM + BAND_TOP) / 2
RADIUS = surface_radius(front, CENTER_Z) + GAP


def wrap(x, y, d):
    angle = front + x / RADIUS  # 옆으로 갈수록 케이크 둘레를 따라 돕니다
    return Vector((math.cos(angle), math.sin(angle), 0)) * (RADIUS + d) + Vector((0, 0, CENTER_Z + y))


def lift(rows):
    """줄마다 케이크 안으로 들어간 만큼 바깥으로 밉니다. 미는 거리를 줄을 따라 부드럽게 이어서
    리본이 끊기거나 찌그러지지 않고, 케이크 표면을 타고 넘어가듯 휩니다."""
    need = []
    for row in rows:
        worst = 0.0
        for p in row:
            depth = cake_depth(p)
            if depth is not None:
                worst = max(worst, depth + CLEAR)
        need.append(worst)
    smooth = need[:]
    for _ in range(5):
        blurred = [(smooth[max(i - 1, 0)] + 2 * smooth[i] + smooth[min(i + 1, len(smooth) - 1)]) / 4 for i in range(len(smooth))]
        smooth = [max(a, b) for a, b in zip(need, blurred)]
    return [[p + Vector((p.x, p.y, 0)).normalized() * push for p in row] for row, push in zip(rows, smooth)]


bow_points = []


def loop(side):
    """고리 하나: 둥근 관처럼 부푼 리본 고리. 위에서 내려다보면 둥근 물방울 모양 구멍이 보이고,
    바깥 끝은 둥글게 말려 있다가 가운데로 갈수록 좁아져 매듭에서 반대쪽 고리와 만납니다 (종이처럼 접힌 모양이 아님).
    리본 너비는 위아래 방향이라, 정면에서는 바깥으로 넓게 퍼진 나비 날개로 보입니다."""
    tilt = math.radians(LOOP_TILT)
    rows = []
    steps, across = 36, 5
    for i in range(steps + 1):
        t = i / steps
        a = 2 * math.pi * t
        reach = LOOP_LENGTH * (1 - math.cos(a)) / 2  # 옆으로 나갔다 돌아오기
        # 물방울 모양 단면: 매듭(가운데 깊이)에서 출발해 뒷장으로 둥글게 나갔다가, 바깥 끝을 돌아 앞장으로 돌아옵니다
        depth = LOOP_DEPTH / 2 - (LOOP_DEPTH / 2) * math.sin(a) * math.sin(a / 2) ** 0.6
        q = reach / LOOP_LENGTH  # 가운데 0 ~ 바깥 끝 1
        width = LOOP_PINCH + (LOOP_WIDTH - LOOP_PINCH) * q**0.55
        if q > 0.7:  # 바깥 끝은 둥글게 (네모나게 잘린 듯 보이지 않게)
            width *= math.sqrt(max(0.0, 1 - 0.6 * ((q - 0.7) / 0.3) ** 2))
        x = side * reach * math.cos(tilt)
        y = reach * math.sin(tilt) - 0.004 * math.sin(math.pi * t)  # 바깥 끝이 살짝 처짐
        row = []
        for k in range(across):
            u = k / (across - 1) * 2 - 1  # -1 (아래 가장자리) ~ 1 (위 가장자리)
            # 너비 가운데가 고리 바깥쪽으로 살짝 부풀어, 새틴이 팽팽하게 둥근 결이 됩니다
            bulge = 0.005 * (1 - u * u) * math.sin(math.pi * t) * (-1 if t < 0.5 else 1)
            row.append(wrap(x, y + u * width / 2, CLEAR + depth + bulge))
        rows.append(row)
    bow_points.extend(strip(lift(rows)))


def tail(side):
    """늘어진 꼬리 하나. 넓게 퍼지며 살짝 뒤틀리고, 끝은 V 자로 잘립니다"""
    spread = math.radians(TAIL_SPREAD)
    rows = []
    steps, across = 18, 5
    for i in range(steps + 1):
        s = i / steps
        bend = spread * (0.75 + 0.25 * s)  # 아래로 갈수록 조금 더 벌어집니다
        down = Vector((side * math.sin(bend), -math.cos(bend)))  # 꼬리가 내려가는 방향 (가로, 세로)
        wide = Vector((math.cos(bend), side * math.sin(bend)))  # 꼬리 너비 방향
        center = Vector((side * 0.006, -0.010)) + down * (TAIL_LENGTH * s)
        depth = CLEAR + 0.018 + 0.010 * math.sin(math.pi * s)  # 가운데가 살짝 앞으로 부푼 결
        half = (TAIL_START + (TAIL_END - TAIL_START) * s**0.8) / 2
        twist = side * TAIL_TWIST * math.sin(math.pi * s * 0.9)  # 너비 방향이 앞뒤로 살짝 돌아갑니다
        row = []
        for k in range(across):
            u = k / (across - 1) * 2 - 1
            notch = 0.026 * (1 - abs(u)) * max(0.0, (s - 0.85) / 0.15)  # 끝의 V 자: 가운데가 덜 내려옵니다
            p = center + wide * (u * half * math.cos(twist)) - down * notch
            row.append(wrap(p.x, p.y, depth + u * half * math.sin(twist) + 0.004 * (1 - u * u)))
        rows.append(row)
    rows = lift(rows)
    for row in rows:  # 받침대에 닿는 곳은 받침대 위에 늘어지게 합니다
        for point in row:
            point.z = max(point.z, floor_height(point) + 0.008)
    bow_points.extend(strip(rows))


def knot():
    """모인 가운데를 평평한 리본이 한 번 감쌉니다"""
    rows = []
    steps = 28
    middle = CLEAR + LOOP_DEPTH / 2  # 고리들이 모인 깊이
    half = 0.010  # 감싼 리본의 앞뒤 반폭: 얇게 눌려 옆에서 봐도 평평합니다
    for i in range(steps):
        a = 2 * math.pi * i / steps
        x = KNOT_SPAN * math.sin(a)
        d = middle - half * math.cos(a)
        rows.append([wrap(x, -KNOT_WIDTH / 2, d), wrap(x, 0, d + 0.002 * math.cos(a)), wrap(x, KNOT_WIDTH / 2, d)])
    made = strip(rows, closed=True)
    for edge in (0, -1):  # 위아래 열린 곳을 막아, 위에서 내려다봐도 속이 비어 보이지 않게
        ring = [row[edge] for row in made]
        face = bm.faces.new(ring if edge == 0 else list(reversed(ring)))
        face.material_index = SATIN
        face.smooth = True
    bow_points.extend(made)
    return middle + half  # 감싼 리본 앞면의 높이


def heart_outline(n, width):
    """하트 윤곽 (가로 = width, 아래 꼭지 → 위)"""
    pts = []
    for i in range(n):
        t = 2 * math.pi * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x / 32 * width, (y + 4) / 32 * width))
    return pts


def heart_gem(center_y, front_d, width, rim=True):
    """앞이 볼록한 하트 보석 + 금테. center_y: 하트 가운데 높이, front_d: 뒷면이 놓일 앞 높이"""
    outline = heart_outline(48, width)
    back = [bm.verts.new(to_local @ wrap(x, center_y + y, front_d)) for x, y in outline]
    rings_ = [back]
    for j, (scale, rise) in enumerate(((0.75, 0.15), (0.45, 0.23), (0.0, 0.26))):
        if scale == 0:
            top = bm.verts.new(to_local @ wrap(0, center_y, front_d + width * rise))
            prev = rings_[-1]
            for i in range(len(prev)):
                f = bm.faces.new((prev[i], prev[(i + 1) % len(prev)], top))
                f.material_index = GEM
            break
        ring = [bm.verts.new(to_local @ wrap(x * scale, center_y + y * scale, front_d + width * rise * (1 - scale * 0.2))) for x, y in outline]
        prev = rings_[-1]
        for i in range(len(ring)):
            f = bm.faces.new((prev[i], prev[(i + 1) % len(ring)], ring[(i + 1) % len(ring)], ring[i]))
            f.material_index = GEM  # 면을 각지게 두어 보석처럼 반짝입니다
        rings_.append(ring)
    bm.faces.new(list(reversed(back))).material_index = GEM
    if rim:  # 금테: 윤곽을 따라 도는 가는 관
        tube = []
        for x, y in outline:
            p = Vector((x, y))
            n = p.normalized() if p.length else Vector((0, 1))
            tube.append([wrap(x + n.x * 0.0035 * math.cos(b), center_y + y + n.y * 0.0035 * math.cos(b), front_d + 0.003 + 0.0035 * math.sin(b))
                         for b in (2 * math.pi * k / 6 for k in range(7))])
        strip(tube, closed=True, material=GOLD)


def charm(top_y, front_d):
    """보석 아래에 매달린 작은 하트 (금 고리 줄 + 작은 하트)"""
    links = 3
    for k in range(links):
        y = top_y - 0.003 - k * 0.0065  # 고리끼리 맞닿게 (첫 고리는 큰 하트의 아래 꼭지에 걸림)
        made = bmesh.ops.create_uvsphere(bm, u_segments=8, v_segments=6, radius=1.0)["verts"]
        for v in made:
            x, yy, z = v.co
            v.co = to_local @ wrap(x * 0.0025, y + yy * 0.0035, front_d + z * 0.0025)
        for f in {f for v in made for f in v.link_faces}:
            f.material_index = GOLD
            f.smooth = True
    # 작은 하트: 위쪽 가운데(골)가 마지막 고리에 닿게 매답니다
    heart_gem(top_y - 0.003 - (links - 1) * 0.0065 - 0.0035 - CHARM_WIDTH * 0.26, front_d, CHARM_WIDTH)


tail(-1)
tail(1)
loop(-1)
loop(1)
knot_front = knot()
def ribbon_front(x_half, y_low, y_high):
    """가운데 둘레(가로 ±x_half, 세로 y_low~y_high)에 있는 리본 면 가운데 가장 앞으로 나온 깊이.
    리본 두께(두께 수정자, 바깥으로 절반)까지 더해, 보석을 그보다 앞에 두면 파묻히지 않습니다."""
    half_thick = ribbon.modifiers["Solidify"].thickness * ribbon.scale.x / 2 if "Solidify" in ribbon.modifiers else 0.004
    best = knot_front
    for row in bow_points:
        for v in row:
            p = world @ v.co
            x = (math.atan2(p.y, p.x) - front) * RADIUS
            y = p.z - CENTER_Z
            if abs(x) <= x_half and y_low <= y <= y_high:
                best = max(best, math.hypot(p.x, p.y) - RADIUS)
    return best + half_thick


gem_y = 0.002
gem_back = ribbon_front(GEM_WIDTH / 2 + 0.004, gem_y - GEM_WIDTH * 0.6, gem_y + GEM_WIDTH * 0.5) + 0.003
heart_gem(gem_y, gem_back, GEM_WIDTH)  # 보석은 낮게 볼록하고, 리본 면 바로 앞에 붙어 파묻히지 않습니다
charm_top = gem_y - GEM_WIDTH * 0.40  # 큰 하트의 아래 꼭지
# 줄과 작은 하트는 큰 하트와 같은 깊이에 매달아 앞뒤로 떨어져 보이지 않게 합니다 (뒤의 리본보다는 앞)
charm(charm_top, max(gem_back + 0.002, ribbon_front(CHARM_WIDTH / 2 + 0.004, charm_top - 0.05, charm_top) + 0.004))

inside = sum(1 for row in bow_points for v in row if (cake_depth(world @ v.co) or -1) > 0)
bm.normal_update()
bm.to_mesh(ribbon.data)
bm.free()
ribbon.data.update()
print(f"띠: 높이 {BAND_BOTTOM}~{BAND_TOP}. 나비 리본: 케이크 안에 들어간 점 {inside}개")
