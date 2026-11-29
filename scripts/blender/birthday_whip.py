# 생일 케이크 장식 "키스 초콜릿(머랭 쿠키)"을 휘핑크림을 짠 모양으로 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/birthday_whip.py", encoding="utf-8").read())
#
# - 별 모양 깍지로 짠 크림처럼, 둥근 결(LOBES 줄)이 위로 갈수록 비틀리며 올라가 끝이 뾰족하게 모입니다.
# - 아래는 통통하게 부풀고, 끝은 가운데에서 똑바로 뾰족하게 모입니다.
# - 결마다 가운데에 또렷한 모서리 한 줄: 결의 양쪽이 둥글게 부풀어 가운데에서 만나 꺾입니다 (별 깍지로 짠 크림처럼).
# - 전체는 뾰족한 원뿔이 아니라, 짠 크림이 둥근 단으로 겹겹이 쌓이며 올라가 끝만 작게 뾰족한 모양입니다.
# - 크기 · 바닥 높이 · 재질(Top_KissMain)은 원래 장식과 같게 둡니다 (웹이 같은 크기로 케이크에 올림).
# 원래 모양은 파일 안의 Top_Kiss_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math

import bmesh
import bpy

LOBES = 5  # 크림 결의 줄 수
TURNS = 0.8  # 바닥에서 끝까지 비틀리는 바퀴 수
WIDTH = 2.0  # 지름 (원래 장식과 비슷하게)
HEIGHT = 1.8  # 높이
GROOVE = 0.22  # 결 사이 골의 깊이 (반지름 비율)
RIDGE = 0.86  # 결 가운데 모서리의 날카로움 (작을수록 모서리가 또렷, 1 이면 모서리 없이 둥긂)
TIERS = 2.0  # 둥근 단이 쌓인 수
TIER_DEPTH = 0.2  # 단과 단 사이가 잘록한 정도 (반지름 비율)
UPPER = 0.84  # 위쪽 단의 크기 (아래 단에 견준 비율)
AROUND = 125  # 둘레 칸 수
RINGS = 40  # 높이 칸 수

obj = bpy.data.objects["Top_Kiss"]
if "Top_Kiss_before" not in bpy.data.meshes:
    keep = obj.data.copy()
    keep.name = "Top_Kiss_before"
    keep.use_fake_user = True


def radius(t):
    """높이 t(0 바닥 ~ 1 끝)의 바깥 반지름: 아래는 둥글게 부풀고 위로 갈수록 곧게 모입니다"""
    base = WIDTH / 2
    # 바닥 가장자리는 둥글게 말려 들어가고(0 ~ 0.08), 0.15 쯤이 가장 넓고, 끝으로 갈수록 좁아집니다
    round_bottom = math.sin(min(t / 0.1, 1) * math.pi / 2) ** 0.5
    # 아래 3/4 은 통통하게 둥근 어깨까지 넓고, 그 위는 가늘게 모여 끝이 크림 꼬리처럼 뾰족합니다
    body = (1 - (t / 1.0) ** 2.0) ** 0.55 if t < 0.72 else (1 - 0.72 ** 2.0) ** 0.55 * ((1 - t) / 0.28) ** 1.4
    tier = 1 - TIER_DEPTH + TIER_DEPTH * abs(math.sin(math.pi * TIERS * t + 0.35)) ** 0.6
    # 위쪽 단은 아래 단보다 작게 (단 사이 잘록한 곳부터 부드럽게 줄어듦)
    k = min(max((t - 0.36) / 0.14, 0), 1)
    upper = 1 - (1 - UPPER) * k * k * (3 - 2 * k)
    return base * round_bottom * body * tier * upper


def lobe(a):
    """둘레 각 a 에서 크림 결의 볼록함 (0 골 ~ 1 결 꼭대기).
    결의 양쪽 절반이 둥글게 부풀어 가운데에서 만나며 꺾입니다. 그 자리가 결 가운데의 모서리 한 줄입니다."""
    u = (LOBES * a / (2 * math.pi)) % 1
    side = 1 - abs(2 * u - 1)  # 골 0 → 가운데 1 → 골 0 (가운데에서 꺾임)
    # 사인 곡선을 꼭대기 전에서 끊어 이어 붙이므로, 양쪽은 둥글고 가운데는 비스듬히 만나 꺾입니다
    return math.sin(side * RIDGE * math.pi / 2) / math.sin(RIDGE * math.pi / 2)


bm = bmesh.new()
rings = []
for r in range(RINGS + 1):
    t = r / RINGS
    # 끝으로 갈수록 더 빨리 비틀림 (짤 때처럼)
    twist = TURNS * 2 * math.pi * (t ** 1.1)
    R = radius(t)
    groove = GROOVE * (1 - 0.4 * t)  # 끝으로 갈수록 결이 얕아짐
    z = HEIGHT * t
    ring = []
    for k in range(AROUND):
        a = 2 * math.pi * k / AROUND
        rr = R * (1 - groove + groove * lobe(a - twist))
        x = math.cos(a) * rr
        y = math.sin(a) * rr
        ring.append(bm.verts.new((x, y, z)))
    rings.append(ring)
for r in range(RINGS):
    for k in range(AROUND):
        bm.faces.new((rings[r][k], rings[r][(k + 1) % AROUND], rings[r + 1][(k + 1) % AROUND], rings[r + 1][k]))
# 맨 끝: 가운데 한 점으로 모읍니다
tip = bm.verts.new((0, 0, HEIGHT + 0.03))
for k in range(AROUND):
    bm.faces.new((rings[-1][k], rings[-1][(k + 1) % AROUND], tip))
# 바닥: 맨 아래 줄은 반지름이 0 이라 한 점에 모여 저절로 막힙니다. 겹친 점을 합칩니다
bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
for f in bm.faces:
    f.smooth = True
bm.normal_update()

mesh = obj.data
materials = list(mesh.materials)
bm.to_mesh(mesh)
bm.free()
mesh.materials.clear()
for m in materials:
    mesh.materials.append(m)
mesh.update()
# 원래 장식에 있던 Subsurf 는 끕니다: 이미 촘촘해서 부드럽게 나누면 면이 4배로 늘어 웹에 무겁습니다
# (장식은 케이크에 여러 개 올라가므로 하나가 가벼워야 합니다)
sub = obj.modifiers.get("Subsurf")
if sub:
    sub.levels = 0
    sub.render_levels = 0
print(f"휘핑크림 장식: 결 {LOBES}줄, {TURNS}바퀴, 지름 {WIDTH}, 높이 {HEIGHT}")
