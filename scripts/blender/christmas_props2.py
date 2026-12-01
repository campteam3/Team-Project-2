# 크리스마스 스노우볼의 꾸미기 소품 두 가지: 산타 우체통(루돌프 대신) · 선물 실은 썰매(산타 대신). (이민정, 2026-11-29)
# Blender 에서 design/blender/snowglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/christmas_props2.py", encoding="utf-8").read())
# 몇 번을 실행해도 같은 결과가 나옵니다 (있던 Mailbox · Sleigh 물체를 지우고 다시 만듭니다).
#
# 산타(scripts/blender/santa.py)처럼 부위마다 옆모습 곡선 · 곡선 뼈대 · 둥근 상자로 매끈한 말랑한 피규어 느낌으로 빚고,
# 재질도 산타와 같은 이름(Santa_*)을 써서 웹에서 루돌프 · 산타와 같은 재질로 다듬어집니다 (SnowGlobeGlb.tsx 의 MATERIAL_TUNES).
#  - 우체통(루돌프 대신): 둥근 기둥 몸통 + 테두리가 있는 둥근 지붕 + 지붕에 쌓인 눈 + 편지 넣는 구멍(봉투가 걸쳐 있음) + 앞에 걸린 리스 + 받침
#  - 썰매(산타 대신): 모서리를 둥글게 깎은 옆판(뒤는 솟아 말리고 앞은 소용돌이) + 금빛 테두리 + 빨간 방석 의자 · 등받이 · 말이 쿠션 + 말려 올라간 금빛 날, 선물 상자 두 개
# 자리: 우체통은 트리 왼쪽 옆, 썰매는 트리 오른쪽 옆에 고정 (웹에서 옮기지 않음). 짝은 아래 설명 참고

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

# 짝: 눈사람 ↔ 과자집, 루돌프 ↔ 우체통, 산타 ↔ 썰매 (lib/theme.ts 의 SAME_SPOT). 캐릭터(눈사람 · 루돌프 · 산타)는 함께 놓을 수 있음
# 우체통: 트리 왼쪽 옆에 고정 (루돌프가 눈사람 옆으로 비켜 서는 자리. 루돌프와 짝이라 함께 놓이지 않음)
MAILBOX_ANGLE, MAILBOX_RADIUS = 167.5, 0.69
MAILBOX_PLACE = (MAILBOX_RADIUS * math.cos(math.radians(MAILBOX_ANGLE)), MAILBOX_RADIUS * math.sin(math.radians(MAILBOX_ANGLE)))
# 썰매: 트리 오른쪽 옆에 고정 (산타 자리. 산타와 짝이라 함께 놓이지 않음). 앞 오른쪽 선물 상자 묶음과 과자집이 비켜 서는 오른쪽 뒤 자리 사이
SLEIGH_ANGLE, SLEIGH_RADIUS = 22.0, 0.688
SLEIGH_PLACE = (SLEIGH_RADIUS * math.cos(math.radians(SLEIGH_ANGLE)), SLEIGH_RADIUS * math.sin(math.radians(SLEIGH_ANGLE)))
# 둘 다 정면이 스노우볼 바깥을 보도록 (스노우볼이 돌아도 뒷면이 바깥으로 보이지 않게). 가운데 축으로 돌려 비켜 놓아도 그대로 바깥을 봄
# 썰매 앞(말려 올라간 쪽, 모델의 +X)이 바깥을 보되, 35도 대각선으로 틀어 등받이가 트리에 바짝 붙어 보이지 않게
SLEIGH_TURN = math.degrees(math.atan2(SLEIGH_PLACE[1], SLEIGH_PLACE[0])) + 35.0
MAILBOX_TURN = MAILBOX_ANGLE + 90.0  # 우체통 정면(리스 · 입구, 모델의 -Y)
SLEIGH_SCALE = 0.85  # 루돌프 자리에 맞는 크기 (비켜 간 자리에서도 트리 · 유리 벽에 닿지 않게)


def srgb(hex_color):
    def lin(c):
        c = c / 255
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [lin(int(hex_color[i : i + 2], 16)) for i in (1, 3, 5)] + [1]


COLORS = {
    "Santa_Red": ("#DE3A40", 0.42, 0.0),
    "Santa_Glove": ("#C92F37", 0.45, 0.0),
    "Santa_White": ("#FFF8F1", 0.7, 0.0),
    "Santa_Gold": ("#D6A84E", 0.3, 0.85),
    "Santa_Boot": ("#2B2729", 0.3, 0.0),
    "Prop_Green": ("#2F8F5B", 0.42, 0.0),
    "Prop_Cream": ("#F3E6CF", 0.5, 0.0),
    "Prop_Holly": ("#3E8E4E", 0.35, 0.0),
    "Prop_HollyDark": ("#245C33", 0.5, 0.0),
    "Prop_RibbonRed": ("#A8121E", 0.35, 0.0),  # 썰매 리본: 몸통 빨강보다 진한 빨강
    "Prop_Light": ("#FFD36B", 0.3, 0.0),
}
NAMES = list(COLORS)
M = {n: i for i, n in enumerate(NAMES)}


def material(name):
    hex_color, rough, metal = COLORS[name]
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    bsdf.inputs["Base Color"].default_value = srgb(hex_color)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    mat.diffuse_color = srgb(hex_color)
    return mat


class Builder:
    def __init__(self):
        self.bm = bmesh.new()

    def loft(self, rings, mat, start_pole=None, end_pole=None, closed=True):
        bm = self.bm
        verts = [[bm.verts.new(p) for p in ring] for ring in rings]
        n = len(rings[0])
        for a, b in zip(verts, verts[1:]):
            for k in range(n if closed else n - 1):
                f = bm.faces.new((a[k], a[(k + 1) % n], b[(k + 1) % n], b[k]))
                f.material_index = M[mat]
                f.smooth = True
        for pole, ring, flip in ((start_pole, verts[0], True), (end_pole, verts[-1], False)):
            if pole is None:
                continue
            pv = bm.verts.new(pole)
            for k in range(n):
                tri = (ring[k], ring[(k + 1) % n], pv)
                f = bm.faces.new(tuple(reversed(tri)) if flip else tri)
                f.material_index = M[mat]
                f.smooth = True
        return verts

    def blob(self, center, profile, mat, segs=40, sx=1.0, sy=1.0, bump=None, deform=None):
        """옆모습 (반지름, 높이) 곡선을 돌린 덩어리 (처음 · 끝은 극). a=0 이 정면(-Y)"""
        c = Vector(center)
        rings = []
        for i, (r, z) in enumerate(profile[1:-1]):
            t = (i + 1) / (len(profile) - 1)
            ring = []
            for k in range(segs):
                a = 2 * math.pi * k / segs
                rr = r * (bump(a, t) if bump else 1)
                p = Vector((math.sin(a) * rr * sx, -math.cos(a) * rr * sy, z))
                if deform:
                    p = deform(p, a, t)
                ring.append(c + p)
            rings.append(ring)
        return self.loft(rings, mat, c + Vector((0, 0, profile[0][1])), c + Vector((0, 0, profile[-1][1])))

    def sweep(self, spine, radii, mat, segs=16, squash=1.0, closed_loop=False, round_ends=True):
        spine = [Vector(p) for p in spine]
        ext = spine + ([spine[0], spine[1]] if closed_loop else [])
        frames = []
        t0 = (ext[1] - ext[0]).normalized()
        ref = Vector((0, 0, 1)) if abs(t0.z) < 0.9 else Vector((1, 0, 0))
        n = t0.cross(ref).normalized()
        for i in range(len(spine)):
            t = (ext[min(i + 1, len(ext) - 1)] - ext[max(i - 1, 0)]).normalized() if not closed_loop else (ext[i + 1] - ext[i - 1 if i else len(spine) - 1]).normalized()
            n = (n - t * n.dot(t)).normalized()
            frames.append((t, n, t.cross(n).normalized()))
        rings = []
        for p, r, (t, nn, b) in zip(spine, radii, frames):
            rings.append([p + nn * math.cos(2 * math.pi * k / segs) * r + b * math.sin(2 * math.pi * k / segs) * r * squash for k in range(segs)])
        if closed_loop:
            bm = self.bm
            verts = [[bm.verts.new(q) for q in ring] for ring in rings]
            verts.append(verts[0])
            for a_, b_ in zip(verts, verts[1:]):
                for k in range(segs):
                    f = bm.faces.new((a_[k], a_[(k + 1) % segs], b_[(k + 1) % segs], b_[k]))
                    f.material_index = M[mat]
                    f.smooth = True
            return
        start = spine[0] - frames[0][0] * radii[0] * 0.6 if round_ends else None
        end = spine[-1] + frames[-1][0] * radii[-1] * 0.6 if round_ends else None
        self.loft(rings, mat, start, end)

    def rbox(self, center, half, mat, power=0.22, turn=None, segs=28, rings=16):
        """모서리가 둥근 상자 (초타원체). half: 가로 · 앞뒤 · 높이의 절반. power 가 작을수록 각진 상자에 가까움"""
        c = Vector(center)
        rot = turn or Matrix.Identity(3)

        def sp(v, e):
            return math.copysign(abs(v) ** e, v)

        out = []
        for i in range(1, rings):
            phi = -math.pi / 2 + math.pi * i / rings
            ring = []
            for k in range(segs):
                th = 2 * math.pi * k / segs
                x = half[0] * sp(math.cos(phi), power) * sp(math.cos(th), power)
                y = half[1] * sp(math.cos(phi), power) * sp(math.sin(th), power)
                z = half[2] * sp(math.sin(phi), power)
                ring.append(c + rot @ Vector((x, y, z)))
            out.append(ring)
        return self.loft(out, mat, c + rot @ Vector((0, 0, -half[2])), c + rot @ Vector((0, 0, half[2])))

    def finish(self, name, place, turn_deg, scale=1.0):
        bm = self.bm
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        ground = bpy.data.objects.get("Snow_Ground")
        gz = 0.1
        if ground:
            inv = ground.matrix_world.inverted()
            hit, loc, *_ = ground.ray_cast(inv @ Vector((place[0], place[1], 3)), (inv.to_3x3() @ Vector((0, 0, -1))).normalized())
            if hit:
                gz = (ground.matrix_world @ loc).z
        bmesh.ops.transform(bm, verts=bm.verts, matrix=Matrix.Translation((place[0], place[1], gz - 0.006)) @ Matrix.Rotation(math.radians(turn_deg), 4, "Z") @ Matrix.Scale(scale, 4))
        old = bpy.data.objects.get(name)
        if old:
            data = old.data
            bpy.data.objects.remove(old)
            bpy.data.meshes.remove(data)
        mesh = bpy.data.meshes.new(name)
        bm.to_mesh(mesh)
        bm.free()
        for n in NAMES:
            mesh.materials.append(material(n))
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        mesh.calc_loop_triangles()
        print(name, "tris", len(mesh.loop_triangles), "ground", round(gz, 3))
        return obj


def fluff(amount, *freqs):
    def f(a, t):
        return 1 + amount * sum(math.sin(a * fq + t * (7 + 3 * i) + i * 1.7) / (i + 1) for i, fq in enumerate(freqs))
    return f


def curve(points, steps):
    pts = [Vector(p) for p in points]
    pts = [pts[0]] + pts + [pts[-1]]
    out = []
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1 : i + 3]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(pts[-2])
    return out


def circle_profile(r, z0, z1, n=16):
    """위아래가 둥근 덩어리 옆모습: 반지름 r, 높이 z0 ~ z1"""
    h = (z1 - z0) / 2
    zc = (z0 + z1) / 2
    return [(r * math.sin(math.pi * k / n), zc - h * math.cos(math.pi * k / n)) for k in range(n + 1)]


def add_heart(b, center, size, depth, mat, turn=None):
    """도톰한 하트: 하트 윤곽을 겹겹이 줄여 쌓아 쿠션처럼 부풀림. 앞(-Y)을 바라봄"""
    c = Vector(center)
    rot = turn or Matrix.Identity(3)
    outline = []
    for k in range(40):
        t = 2 * math.pi * k / 40
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        outline.append((x / 17 * size, (z + 2) / 17 * size))
    rings = []
    for i in range(1, 8):
        a = math.pi * i / 8  # 뒤 → 앞
        scale, y = math.sin(a), -math.cos(a) * depth
        rings.append([c + rot @ Vector((x * scale, y, z * scale)) for x, z in outline])
    b.loft(rings, mat, c + rot @ Vector((0, depth, 0)), c + rot @ Vector((0, -depth, 0)))


def holly_leaf(b, base, axis, face, length, width, mat="Prop_Holly"):
    """호랑가시잎: 가장자리에 뾰족한 끝이 양쪽 두 개씩 있고, 가운데 잎맥을 따라 살짝 접힌 넓은 잎.
    base 에서 axis 방향으로 뻗고, face 쪽(앞)을 바라봄"""
    axis = Vector(axis).normalized()
    face = Vector(face).normalized()
    side = axis.cross(face).normalized()
    up = side.cross(axis).normalized()
    if up.dot(face) < 0:
        up = -up
    base = Vector(base)
    rings = []
    n = 24
    for i in range(1, n):
        u = i / n
        env = math.sin(math.pi * u) ** 0.7 * (1 - 0.2 * u)
        # 가장자리 물결: u = 1/3, 2/3 에서 뾰족하게 튀어나옴 (그 사이는 오목)
        scallop = 0.6 + 0.4 * (1 - abs(math.sin(3 * math.pi * u))) ** 2.2
        w = width * env * scallop
        arch = 0.12 * width * math.sin(math.pi * u)  # 잎이 앞쪽으로 살짝 휘어 볼록
        ring = []
        for j in range(10):
            a = 2 * math.pi * j / 10
            v, h = math.cos(a), math.sin(a)
            fold = 0.32 * abs(v) * w  # 잎맥에서 양옆이 앞으로 접혀 올라옴
            ring.append(base + axis * length * u + side * (v * w) + up * (fold + arch + h * width * 0.09))
        rings.append(ring)
    b.loft(rings, mat, base + up * width * 0.02, base + axis * length + up * width * 0.05)


def holly_cluster(b, center, face, size, spin, berries=True):
    """잎 세 장이 별처럼 모이고 가운데에 빨간 열매 세 알"""
    face = Vector(face).normalized()
    ref = Vector((0, 0, 1)) if abs(face.z) < 0.9 else Vector((1, 0, 0))
    e1 = ref.cross(face).normalized()
    e2 = face.cross(e1).normalized()
    c = Vector(center)
    for k in range(3):
        a = spin + 2 * math.pi * k / 3
        axis = e1 * math.cos(a) + e2 * math.sin(a)
        holly_leaf(b, c - face * size * 0.05, axis, face + axis * 0.15, size, size * 0.42)
    if berries:
        for k in range(3):
            a = spin + math.pi / 3 + 2 * math.pi * k / 3
            bc = c + face * size * 0.2 + (e1 * math.cos(a) + e2 * math.sin(a)) * size * 0.2
            b.blob(bc, circle_profile(size * 0.17, -size * 0.17, size * 0.17, 10), "Santa_Red", segs=14)


def pillow(b, origin, right, up, out, outline, center, depth, mat, layers=10, edge=0.55):
    """평면 윤곽(right · up 좌표)을 풍선처럼 부풀린 덩어리. 가장자리는 둥글고 가운데가 도톰함.
    윤곽은 center 에서 보아 한 바퀴 도는 모양이어야 함"""
    o = Vector(origin)
    cx, cy = center
    rings = []
    for i in range(1, layers):
        a = math.pi * i / layers  # 뒤 → 앞
        scale = math.sin(a) ** edge  # 가장자리 가까이에서 빨리 커져 테두리가 둥글게 (작을수록 판판하고 모서리가 또렷)
        off = -math.cos(a) * depth
        rings.append([o + right * (cx + (x - cx) * scale) + up * (cy + (y - cy) * scale) + out * off for x, y in outline])
    b.loft(rings, mat, o + right * cx + up * cy - out * depth, o + right * cx + up * cy + out * depth)


def smooth_outline(points, steps=6):
    pts = [Vector((x, y, 0)) for x, y in points]
    n = len(pts)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        for k in range(steps):
            t = k / steps
            q = 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)
            out.append((q.x, q.y))
    return out


# 리본 모양 (레퍼런스: 통통한 날개 두 개 + 둥근 사각 매듭 + 끝이 V 로 갈라진 꼬리 두 개). 크기 1 기준, 오른쪽 날개 · 꼬리만 적고 왼쪽은 뒤집음
BOW_WING = smooth_outline([(0.12, 0.1), (0.35, 0.3), (0.62, 0.5), (0.86, 0.52), (1.0, 0.36), (1.04, 0.05), (0.98, -0.22), (0.8, -0.32), (0.5, -0.24), (0.22, -0.12), (0.1, -0.04)])
BOW_WING_C = (0.62, 0.08)
def straight_outline(points, per_edge=6):
    """꼭짓점을 곧은 선으로 잇는 윤곽 (뾰족한 끝이 둥글게 뭉개지지 않음)"""
    out = []
    n = len(points)
    for i in range(n):
        (x0, y0), (x1, y1) = points[i], points[(i + 1) % n]
        for k in range(per_edge):
            t = k / per_edge
            out.append((x0 + (x1 - x0) * t, y0 + (y1 - y0) * t))
    return out


# 꼬리: 매듭에서 아래로 곧게 넓어지는 얇은 띠, 끝은 날카로운 V 자 두 갈래 (제비꼬리)
BOW_TAIL = straight_outline([(0.02, -0.08), (0.2, -0.1), (0.7, -1.04), (0.46, -0.86), (0.28, -1.1)], 8)
BOW_TAIL_C = (0.3, -0.62)
BOW_KNOT = smooth_outline([(-0.15, -0.16), (0.15, -0.16), (0.19, 0.0), (0.15, 0.17), (-0.15, 0.17), (-0.19, 0.0)], 5)


def ribbon_bow(b, center, right, up, out, size, mat="Santa_Red"):
    """레퍼런스 리본 모양 그대로: 통통한 날개 두 개 · 둥근 사각 매듭 · V 로 갈라진 꼬리 두 개. out 쪽(앞)을 바라봄"""
    c = Vector(center)
    right, up, out = Vector(right).normalized(), Vector(up).normalized(), Vector(out).normalized()
    for side in (-1, 1):
        r = right * side
        # 꼬리 (날개 뒤, 조금 납작)
        tail = [(x, y) for x, y in BOW_TAIL]
        if side < 0:
            tail = list(reversed(tail))
        pillow(b, c - out * size * 0.06, r * size, up * size, out, tail, BOW_TAIL_C, size * 0.035, mat, layers=8, edge=0.3)
        # 날개 (가운데가 도톰한 풍선 모양)
        wing = [(x, y) for x, y in BOW_WING]
        if side < 0:
            wing = list(reversed(wing))
        pillow(b, c, r * size, up * size, out, wing, BOW_WING_C, size * 0.2, mat, layers=10)
    # 매듭
    pillow(b, c + out * size * 0.07, right * size, up * size, out, BOW_KNOT, (0.0, 0.0), size * 0.2, mat, layers=10)


def add_bow(b, center, size, mat, turn=0.0):
    """리본 매듭: 양옆으로 둥글게 부푼 고리 두 개 + 가운데 매듭"""
    rot = Matrix.Rotation(turn, 3, "Z")
    c = Vector(center)
    for side in (-1, 1):
        loop = []
        for k in range(20):
            a = 2 * math.pi * k / 20
            loop.append(c + rot @ Vector((side * size * (0.55 + 0.5 * math.cos(a)), 0.0, size * 0.32 * math.sin(a) + size * 0.25)))
        b.sweep(loop, [size * 0.16] * 20, mat, segs=10, squash=0.55, closed_loop=True)
    b.blob(c + Vector((0, 0, size * 0.12)), circle_profile(size * 0.2, -size * 0.16, size * 0.2, 10), mat, segs=16)


def add_gift(b, center, half, box, ribbon, turn=0.0):
    rot = Matrix.Rotation(turn, 3, "Z")
    c = Vector(center)
    b.rbox(c, half, box, power=0.2, turn=rot)
    # 리본 두 줄 (상자를 감싸는 얇은 띠)
    b.rbox(c, (half[0] * 0.22, half[1] + 0.003, half[2] + 0.003), ribbon, power=0.2, turn=rot, segs=20, rings=12)
    b.rbox(c, (half[0] + 0.003, half[1] * 0.22, half[2] + 0.003), ribbon, power=0.2, turn=rot, segs=20, rings=12)
    add_bow(b, c + Vector((0, 0, half[2])), min(half[0], half[1]) * 0.85, ribbon, turn)


# ── 산타 우체통 ──────────────────────────────────────────
mb = Builder()
# 받침: 낮고 둥근 짙은 받침
mb.blob((0, 0, 0), [(0, 0.0), (0.1, 0.002), (0.112, 0.014), (0.108, 0.03), (0, 0.034)], "Santa_Boot", segs=44)
# 몸통: 둥근 기둥 (가운데가 아주 살짝 부푼)
mb.blob((0, 0, 0), [(0, 0.028), (0.088, 0.03), (0.094, 0.06), (0.097, 0.15), (0.095, 0.25), (0.09, 0.275), (0, 0.28)], "Santa_Red", segs=48)
# 지붕 테두리 (둥근 고리)
mb.sweep([(0.106 * math.sin(a), -0.106 * math.cos(a), 0.279) for a in (2 * math.pi * k / 48 for k in range(48))], [0.014] * 48, "Santa_Red", segs=14, closed_loop=True)
# 지붕: 테두리 위로 둥글게 솟은 돔
mb.blob((0, 0, 0), [(0, 0.27), (0.104, 0.275), (0.11, 0.29), (0.104, 0.315), (0.085, 0.345), (0.055, 0.365), (0, 0.372)], "Santa_Red", segs=48)
# 지붕에 쌓인 눈: 돔을 덮고 가장자리가 물결치며 흘러내림


def snow_drip(p, a, t):
    if t < 0.3:  # 가장자리 쪽: 몇 군데가 길게 흘러내림
        drip = max(0.0, math.sin(a * 5 + 0.6)) ** 3 * 0.022 + max(0.0, math.sin(a * 3 + 2.1)) ** 4 * 0.012
        p.z -= drip * (1 - t / 0.3)
    return p


mb.blob((0, 0, 0), [(0, 0.3), (0.1, 0.302), (0.112, 0.312), (0.108, 0.33), (0.088, 0.356), (0.058, 0.377), (0.025, 0.386), (0, 0.388)], "Santa_White", segs=48, bump=fluff(0.02, 7, 11), deform=snow_drip)
# 금빛 띠 (몸통 위쪽)
mb.sweep([(0.097 * math.sin(a), -0.097 * math.cos(a), 0.252) for a in (2 * math.pi * k / 48 for k in range(48))], [0.006] * 48, "Santa_Gold", segs=10, closed_loop=True)
# 편지 넣는 입구: 몸통 앞에 붙은 빨간 입구 덩어리. 까만 틈은 그 앞면 안쪽에만 있어서 옆에서 보면 빨간 입구만 보임
FRONT = -0.097
SLOT_Z = 0.2
SLOT_FACE = FRONT - 0.014  # 입구 앞면
mb.rbox((0, FRONT + 0.006, SLOT_Z), (0.062, 0.02, 0.024), "Santa_Red", power=0.3)
mb.rbox((0, SLOT_FACE + 0.003, SLOT_Z), (0.045, 0.004, 0.0085), "Santa_Boot", power=0.3, segs=24, rings=12)
slot_rim = []
for k in range(40):
    a = 2 * math.pi * k / 40
    c, s_ = math.cos(a), math.sin(a)
    slot_rim.append((math.copysign(abs(c) ** 0.3, c) * 0.053, SLOT_FACE - 0.001, SLOT_Z + math.copysign(abs(s_) ** 0.3, s_) * 0.016))
mb.sweep(slot_rim, [0.0055] * 40, "Santa_Red", segs=10, closed_loop=True)

# 편지: 하트 봉인이 달린 봉투가 입구 틈에 걸쳐 있음 (뒤쪽은 틈 속, 앞쪽은 밖으로 나와 살짝 처짐)
envelope_turn = Matrix.Rotation(math.radians(14), 3, "X") @ Matrix.Rotation(math.radians(5), 3, "Z")
envelope_c = Vector((0.003, SLOT_FACE - 0.016, SLOT_Z - 0.005))
mb.rbox(envelope_c, (0.036, 0.028, 0.003), "Prop_Cream", power=0.15, turn=envelope_turn, segs=20, rings=10)
for side in (-1, 1):
    flap = [envelope_c + envelope_turn @ Vector((0.034 * side, 0.01, 0.0033)), envelope_c + envelope_turn @ Vector((0.0, -0.008, 0.0033))]
    mb.sweep(flap, [0.0011, 0.0011], "Santa_Gold", segs=6)
heart_turn = envelope_turn @ Matrix.Rotation(math.radians(-90), 3, "X")  # 하트를 봉투 윗면에 눕힘
add_heart(mb, envelope_c + envelope_turn @ Vector((0.0, -0.009, 0.0045)), 0.011, 0.0028, "Santa_Red", heart_turn)

# 리스: 호랑가시잎 세 장이 별처럼 모인 묶음 여덟 개를 고리를 따라 가지런히 두르고, 묶음마다 빨간 열매 세 알. 아래에 윤기 나는 빨간 리본
WREATH_C = Vector((0.0, FRONT - 0.012, 0.115))
WREATH_R = 0.037
FACE = Vector((0, -1, 0))
# (잎이 촘촘해서 받침 고리는 두지 않음: 옆에서 보면 도넛처럼 드러남)
# 묶음 사이를 메우는 잎 (열매 없이, 고리 방향으로 눕힘)
for k in range(16):
    a = 2 * math.pi * (k + 0.5) / 16 + math.pi / 2
    radial = Vector((math.cos(a), 0, math.sin(a)))
    tangent = Vector((-math.sin(a), 0, math.cos(a)))
    p0 = WREATH_C + radial * WREATH_R + Vector((0, -0.002, 0))
    flip = 1 if k % 2 else -1
    holly_leaf(mb, p0 - tangent * 0.008 * flip, tangent * flip + radial * (0.55 if k % 2 else -0.45), FACE, 0.021, 0.009)
for k in range(8):
    a = 2 * math.pi * k / 8 + math.pi / 2
    radial = Vector((math.cos(a), 0, math.sin(a)))
    if k == 4:  # 아래쪽은 리본 자리
        continue
    holly_cluster(mb, WREATH_C + radial * WREATH_R + Vector((0, -0.007, 0)), FACE, 0.021, a + 0.4 * math.sin(k * 2.3))
ribbon_bow(mb, WREATH_C + Vector((0, -0.016, -WREATH_R + 0.004)), (1, 0, 0), (0, 0, 1), (0, -1, 0), 0.028, "Santa_Gold")  # 금색 리본
# 리스를 거는 금빛 고리
mb.sweep(curve([WREATH_C + Vector((0, 0.006, WREATH_R + 0.004)), WREATH_C + Vector((0, 0.0, WREATH_R + 0.016)), WREATH_C + Vector((0, 0.008, WREATH_R + 0.024))], 4), [0.0024] * 9, "Santa_Gold", segs=8)
mailbox = mb.finish("Mailbox", MAILBOX_PLACE, MAILBOX_TURN)

# ── 선물 실은 썰매 ──────────────────────────────────────
# 레퍼런스처럼 짜임새 있는 썰매: 모서리만 둥글게 깎은 옆판(뒤는 높게 솟아 말리고 앞은 소용돌이) + 윗가장자리를 따라 흐르는 금빛 테두리,
# 빨간 방석 의자 · 등받이 · 앞쪽 말이 쿠션, 앞에서 동그랗게 말려 올라가는 납작한 금빛 썰매 날과 네모난 다리. 의자 위에 선물 상자 두 개.
sl = Builder()
HALF_W = 0.1  # 옆판 안쪽면까지의 거리
PANEL_T = 0.022  # 옆판 두께

# 옆판 옆모습 (x 앞, z 위). 닫힌 곡선
SIDE = [(-0.17, 0.07), (0.0, 0.065), (0.12, 0.07), (0.163, 0.1), (0.172, 0.165), (0.155, 0.2), (0.115, 0.198), (0.06, 0.176), (-0.02, 0.174),
        (-0.09, 0.205), (-0.135, 0.27), (-0.16, 0.33), (-0.19, 0.352), (-0.214, 0.335), (-0.205, 0.26), (-0.19, 0.15)]


def closed_curve(points, steps):
    pts = [Vector((x, 0, z)) for x, z in points]
    n = len(pts)
    out = []
    for i in range(n):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[(i + 1) % n], pts[(i + 2) % n]
        for s_ in range(steps):
            t = s_ / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    return out


side_outline = closed_curve(SIDE, 5)


def add_panel(side):
    """옆판: 옆모습 곡선을 두께만큼 밀어낸 판, 모서리를 둥글게 깎음"""
    y_in, y_out = side * HALF_W, side * (HALF_W + PANEL_T)
    pb = bmesh.new()
    inner = [pb.verts.new((p.x, y_in, p.z)) for p in side_outline]
    outer = [pb.verts.new((p.x, y_out, p.z)) for p in side_outline]
    n = len(inner)
    f_in = pb.faces.new(inner)
    f_out = pb.faces.new(list(reversed(outer)))
    for k in range(n):
        pb.faces.new((inner[k], outer[k], outer[(k + 1) % n], inner[(k + 1) % n]))
    rim = [e for e in pb.edges if (e.verts[0].co.y - e.verts[1].co.y) == 0 and len(e.link_faces) == 2 and (f_in in e.link_faces or f_out in e.link_faces)]
    bmesh.ops.bevel(pb, geom=rim, offset=0.008, segments=4, profile=0.5, affect="EDGES")
    bmesh.ops.triangulate(pb, faces=[f for f in pb.faces if len(f.verts) > 4])
    bmesh.ops.recalc_face_normals(pb, faces=pb.faces)
    mesh = bpy.data.meshes.new("tmp_panel")
    pb.to_mesh(mesh)
    pb.free()
    offset = len(sl.bm.verts)
    sl.bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    sl.bm.verts.ensure_lookup_table()
    for v in sl.bm.verts[offset:]:
        for f in v.link_faces:
            f.material_index = M["Santa_Red"]
            f.smooth = True


def spiral(center, r0, r1, a0, turns, y, direction=1, steps=30):
    """소용돌이 (xz 평면, 반지름이 r0 → r1 로 줄며 감김)"""
    out = []
    for i in range(steps + 1):
        t = i / steps
        a = a0 + direction * 2 * math.pi * turns * t
        r = r0 + (r1 - r0) * t
        out.append(Vector((center[0] + math.cos(a) * r, y, center[1] + math.sin(a) * r)))
    return out


for side in (-1, 1):
    add_panel(side)
    y_trim = side * (HALF_W + PANEL_T * 0.5)
    # 금빛 테두리: 뒤 꼭대기 소용돌이 → 등받이 → 팔걸이 → 앞 꼭대기 → 앞면 → 앞 아래까지 한 줄로 끊김 없이
    edge = curve([(x, y_trim, z) for x, z in reversed(SIDE[2:13])], 6)
    edge = [Vector(p) for p in edge]
    back_curl = spiral((-0.197, 0.327), 0.026, 0.006, math.radians(80), 0.85, y_trim, direction=1)
    trim = list(reversed(back_curl)) + edge[1:]
    sl.sweep(trim, [0.0105] * len(trim), "Santa_Gold", segs=12)
    # 앞 꼭대기의 큰 소용돌이 장식 (테두리에서 안쪽으로 말려 들어감)
    front_curl = spiral((0.145, 0.176), 0.026, 0.006, math.radians(60), 0.95, y_trim + side * 0.002, direction=-1)
    sl.sweep(front_curl, [0.0095] * len(front_curl), "Santa_Gold", segs=12)

# 몸통 바닥 · 앞판: 옆판 사이를 채움
sl.rbox((-0.01, 0, 0.098), (0.165, HALF_W + 0.002, 0.03), "Santa_Glove", power=0.25)
# 의자 방석 · 등받이 · 앞쪽 말이 쿠션 (빨강, 둥근 상자)
sl.rbox((-0.045, 0, 0.145), (0.085, HALF_W - 0.004, 0.025), "Santa_Red", power=0.3)
sl.rbox((-0.155, 0, 0.225), (0.028, HALF_W - 0.004, 0.095), "Santa_Red", power=0.3, turn=Matrix.Rotation(math.radians(-18), 3, "Y"))
roll = [Vector((0.11, y, 0.16)) for y in (-HALF_W + 0.004, HALF_W - 0.004)]
sl.sweep(roll, [0.038, 0.038], "Santa_Red", segs=28, round_ends=False)

# 썰매 날: 납작한 금빛 막대가 앞에서 동그랗게 말려 올라감 + 네모난 다리
for side in (-1, 1):
    y = side * 0.082
    straight = [Vector((x, y, 0.012)) for x in (-0.2, -0.1, 0.0, 0.1, 0.17)]
    curl = spiral((0.19, 0.06), 0.048, 0.012, math.radians(-90), 1.1, y, direction=1, steps=36)
    runner = straight[:-1] + curl
    sl.sweep(runner, [0.011] * len(runner), "Santa_Gold", segs=12, squash=0.55)
    for x in (-0.12, 0.06):
        sl.rbox((x, y, 0.045), (0.016, 0.011, 0.03), "Santa_Gold", power=0.3, segs=20, rings=10)

# 옆면 가랜드: 옆판 바깥 아래쪽을 덮는 풍성한 호랑가시 가랜드 (앞에서 살짝 처졌다가 뒤로 올라감) + 가운데 큰 빨간 리본 + 열매 · 꼬마전구
for side in (-1, 1):
    out = Vector((0, side, 0))
    y = side * (HALF_W + PANEL_T + 0.008)
    swag = curve([(0.125, y, 0.14), (0.07, y, 0.112), (0.01, y, 0.105), (-0.05, y, 0.118), (-0.11, y, 0.16), (-0.16, y, 0.225)], 6)
    swag = [Vector(q) for q in swag]
    # (잎을 받치는 줄기는 두지 않음: 굵은 줄처럼 드러나서 잎만 이어 붙임)
    for i in range(1, len(swag) - 1):
        along = (swag[min(i + 1, len(swag) - 1)] - swag[i - 1]).normalized()
        normal = out.cross(along).normalized()
        if normal.z < 0:
            normal = -normal
        flip = 1 if i % 2 else -1
        holly_leaf(sl, swag[i] + out * 0.002, along + normal * 0.75 * flip, out, 0.036, 0.0145)
        if i % 3 == 0:
            holly_leaf(sl, swag[i] + out * 0.004, -along + normal * 0.4 * flip, out, 0.029, 0.012)
    # 열매 세 알 묶음 · 꼬마전구를 번갈아 (가운데 리본 자리 근처는 비워 리본과 겹치지 않게)
    bow_i = len(swag) // 2 - 3
    for j, i in enumerate(range(3, len(swag) - 2, 5)):
        if abs(i - bow_i) <= 5:
            continue
        spot = swag[i] + out * 0.012
        if j % 2 == 0:
            for k in range(3):
                a = 2 * math.pi * k / 3
                sl.blob(spot + Vector((math.cos(a) * 0.006, 0, math.sin(a) * 0.006)), circle_profile(0.0068, -0.0068, 0.0068, 10), "Santa_Red", segs=14)
        else:
            sl.blob(spot, circle_profile(0.0075, -0.0075, 0.0075, 10), "Prop_Light", segs=14)
    # 가운데 큰 리본
    mid = swag[bow_i]
    ribbon_bow(sl, mid + out * 0.016 + Vector((0, 0, 0.012)), (1, 0, 0), (0, 0, 1), out, 0.042, "Prop_RibbonRed")

# 선물: 크기 · 색이 다른 상자들을 의자 위에 풍성하게 쌓음
GIFTS = [
    # (가운데 x, y, 바닥 높이), (가로 · 앞뒤 · 높이 절반), 상자 색, 리본 색, 돌림(도)
    ((-0.105, -0.045, 0.17), (0.042, 0.04, 0.055), "Prop_Green", "Santa_Red", 8),
    ((-0.1, 0.05, 0.17), (0.04, 0.038, 0.042), "Santa_Red", "Santa_Gold", -12),
    ((-0.025, -0.05, 0.17), (0.032, 0.032, 0.034), "Santa_White", "Santa_Red", 18),
    ((-0.03, 0.04, 0.17), (0.036, 0.036, 0.03), "Prop_Cream", "Prop_Green", -6),
    ((0.04, 0.0, 0.17), (0.028, 0.03, 0.028), "Santa_Gold", "Santa_Red", 25),
    ((-0.1, -0.04, 0.17 + 0.11), (0.03, 0.028, 0.026), "Santa_White", "Prop_Green", -20),  # 초록 상자 위에 얹음
    ((-0.035, 0.03, 0.17 + 0.06), (0.024, 0.024, 0.022), "Santa_Red", "Santa_Gold", 30),  # 크림 상자 위에 얹음
]
for (x, y, bottom), half, box, ribbon, turn in GIFTS:
    add_gift(sl, (x, y, bottom + half[2]), half, box, ribbon, math.radians(turn))
sleigh = sl.finish("Sleigh", SLEIGH_PLACE, SLEIGH_TURN, SLEIGH_SCALE)
