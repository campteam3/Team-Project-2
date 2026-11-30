# 새해 스노우볼 꾸미기 소품을 더 만듭니다. (이민정, 2026-11-30)
#  - 눈 쌓인 소나무 + 까치: 담장 대신 고르는 것 (담장 자리, 왼쪽). 새해 세화 '까치호랑이' 의 소나무 · 까치
#  - 한과: 떡국 대신 소반 위에 올리는 것 (약과 · 강정 · 곶감 등)
#  - 청사초롱: 양 뒤쪽 위에 줄로 걸림. 같은 줄에 거는 복주머니 · 복조리(바닥 복조리 대신)와 짝
#  - 제기 · 팽이: 윷 대신 고르는 것 (윷 자리, 오른쪽 옆)
# 열려 있는 design/blender/newyear.blend 안에서 돌립니다. NewYearProps2 컬렉션에 오브젝트를 만들고(이미 있으면 바꿔 끼움)
# 다른 오브젝트는 건드리지 않습니다. 내보내기는 export_newyear_props2.py (public/models/newyear-props.glb).
# 좌표: Z 가 위, 정면(명판 쪽)이 -Y, 유리 구의 가운데 (0, 0, 0.55) 반지름 1.

import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

PARTS = globals().get("PARTS", ("pine", "hangwa", "lantern", "jegi"))  # 다시 만들 것만 골라 돌릴 수 있게

COLL = bpy.data.collections.get("NewYearProps2")
if COLL is None:
    COLL = bpy.data.collections.new("NewYearProps2")
    bpy.context.scene.collection.children.link(COLL)


def material(name, color, roughness, metallic=0.0, emission=0.0, sss=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(node for node in mat.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    rgb = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    bsdf.inputs["Base Color"].default_value = (*linear, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    bsdf.inputs["Emission Color"].default_value = (*linear, 1)
    bsdf.inputs["Emission Strength"].default_value = emission
    mat.diffuse_color = (*linear, 1)
    return mat


class Shape:
    def __init__(self):
        self.bm = bmesh.new()
        self.mats = []

    def paint(self, verts, mat, smooth=True):
        if mat not in self.mats:
            self.mats.append(mat)
        index = self.mats.index(mat)
        made = set(verts)
        for face in {f for v in verts for f in v.link_faces}:
            if all(v in made for v in face.verts):
                face.material_index = index
                face.smooth = smooth
        return verts

    def ball(self, center, radii, mat, subdivisions=2, rotation=None):
        if isinstance(radii, (int, float)):
            radii = (radii, radii, radii)
        matrix = Matrix.Translation(center) @ (rotation or Matrix()) @ Matrix.Diagonal((*radii, 1))
        return self.paint([v for v in bmesh.ops.create_icosphere(self.bm, subdivisions=subdivisions, radius=1, matrix=matrix)["verts"] if v.is_valid], mat)

    def tube(self, points, radii, mat, segments=10, flat=1.0, up=None, caps=True):
        """points 를 따라가는 관. flat: 단면을 옆으로 넓힌 정도(1 이면 둥근 관). up: 단면의 위 방향을 정할 때."""
        points = [Vector(p) for p in points]
        if isinstance(radii, (int, float)):
            radii = [radii] * len(points)
        rings = []
        normal = None
        for i, point in enumerate(points):
            ahead = points[min(i + 1, len(points) - 1)]
            behind = points[max(i - 1, 0)]
            tangent = (ahead - behind).normalized()
            if normal is None:
                normal = Vector(up) if up is not None else (Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((1, 0, 0)))
            normal = (normal - tangent * normal.dot(tangent)).normalized()
            binormal = tangent.cross(normal)
            rings.append([self.bm.verts.new(point + (normal * math.cos(a) + binormal * math.sin(a) * flat) * radii[i]) for a in (2 * math.pi * k / segments for k in range(segments))])
        for a, b in zip(rings, rings[1:]):
            for k in range(segments):
                self.bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k]))
        verts = [v for ring in rings for v in ring]
        if caps:
            # 끝을 둥글게 닫습니다 (가운데 점 하나로 모음)
            for ring, point, sign in ((rings[0], points[0], -1), (rings[-1], points[-1], 1)):
                tangent = (points[-1] - points[-2]) if sign > 0 else (points[1] - points[0])
                tip = self.bm.verts.new(point + tangent.normalized() * sign * radii[0 if sign < 0 else -1] * 0.5)
                verts.append(tip)
                for k in range(segments):
                    face = (ring[k], ring[(k + 1) % segments], tip) if sign > 0 else (ring[(k + 1) % segments], ring[k], tip)
                    self.bm.faces.new(face)
        return self.paint(verts, mat)

    def build(self, name, smooth_steps=0):
        bmesh.ops.remove_doubles(self.bm, verts=self.bm.verts[:], dist=1e-6)
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces[:])
        mesh = bpy.data.meshes.new(name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.mats:
            mesh.materials.append(mat)
        obj = bpy.data.objects.get(name)
        if obj is None:
            obj = bpy.data.objects.new(name, mesh)
            COLL.objects.link(obj)
        else:
            old = obj.data
            obj.data = mesh
            if old.users == 0:
                bpy.data.meshes.remove(old)
        obj.matrix_world = Matrix()
        return obj


yard = bpy.data.objects["Yard"]


def ground_z(x, y):
    hit, location, _, _ = yard.ray_cast(yard.matrix_world.inverted() @ Vector((x, y, 2)), Vector((0, 0, -1)))
    return (yard.matrix_world @ location).z if hit else 0.2


GLASS = Vector((0, 0, 0.55))


def inside_glass(p, margin):
    return (p - GLASS).length < 1.0 - margin


def smooth_path(points, steps=3):
    """꺾인 점들을 부드러운 곡선으로 (Catmull-Rom)."""
    out = []
    pts = [points[0], *points, points[-1]]
    for i in range(1, len(pts) - 2):
        p0, p1, p2, p3 = pts[i - 1], pts[i], pts[i + 1], pts[i + 2]
        for s in range(steps):
            t = s / steps
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t * t * t))
    out.append(points[-1])
    return out


SNOW = material("NY2_Snow", "#F7F8FC", 0.55)


def blob_mesh(elements, resolution=0.0035, smooth=3):
    """메타볼로 덩어리들을 녹여 붙여 하나의 매끈한 면으로 만든 bmesh 를 돌려줍니다.
    elements: (모양 'BALL'|'ELLIPSOID', 가운데, 보이는 반지름, (x, y, z 비율), 회전 Quaternion 또는 None)"""
    mb = bpy.data.metaballs.new("NY2blob")
    mb.resolution = resolution
    mb.threshold = 0.6
    obj = bpy.data.objects.new("NY2blob", mb)
    bpy.context.scene.collection.objects.link(obj)
    for kind, co, visible, size, rot in elements:
        e = mb.elements.new(type=kind)
        e.co = co
        e.radius = visible / 0.574  # 덩어리 하나만 있을 때 보이는 반지름이 radius 의 0.574 배
        if kind == "ELLIPSOID":
            e.size_x, e.size_y, e.size_z = size
        if rot is not None:
            e.rotation = rot
    depsgraph = bpy.context.evaluated_depsgraph_get()
    depsgraph.update()
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph))
    bpy.data.objects.remove(obj)
    bpy.data.metaballs.remove(mb)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bpy.data.meshes.remove(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-5)
    for _ in range(smooth):
        bmesh.ops.smooth_vert(bm, verts=bm.verts[:], factor=0.5, use_axis_x=True, use_axis_y=True, use_axis_z=True)
    return bm


def merge_into(shape, bm, mat, matrix=None):
    """bmesh 를 Shape 에 옮겨 담습니다 (재질 하나)."""
    if matrix is not None:
        bm.transform(matrix)
    lookup = {}
    for v in bm.verts:
        lookup[v] = shape.bm.verts.new(v.co)
    made = []
    for f in bm.faces:
        made.append(shape.bm.faces.new([lookup[v] for v in f.verts]))
    shape.paint(list(lookup.values()), mat)
    bm.free()
    return made




def magpie(shape, at, forward, scale=1.25):
    """까치 (props_v2.py 의 담장 위 까치와 같은 모양 · 재질). at: 발 위 몸 가운데, forward: 부리 쪽."""
    BLACK = material("Magpie_Black", "#1B1D24", 0.35)
    WHITE = material("Magpie_White", "#F5F3EE", 0.6)
    BLUE = material("Magpie_Blue", "#2B4C9A", 0.25)
    BEAK = material("Magpie_Beak", "#2A2A2E", 0.4)
    forward = Vector((forward.x, forward.y, 0)).normalized()
    side_dir = Vector((0, 0, 1)).cross(forward)
    basis = Matrix((forward, side_dir, Vector((0, 0, 1)))).transposed()
    S = scale

    def bird(x, y, z):
        return at + basis @ (Vector((x, y, z)) * S)

    def turn(pitch=0.0, yaw=0.0):
        return (basis @ Matrix.Rotation(yaw, 3, "Z") @ Matrix.Rotation(-pitch, 3, "Y")).to_4x4()

    def sized(*r):
        return tuple(v * S for v in r)

    TILT = math.radians(18)
    shape.ball(bird(0, 0, 0), sized(0.05, 0.034, 0.035), BLACK, 3, turn(TILT))
    shape.ball(bird(0.004, 0, -0.013), sized(0.037, 0.031, 0.026), WHITE, 3, turn(TILT * 0.6))
    shape.ball(bird(0.03, 0, 0.012), sized(0.027, 0.03, 0.028), BLACK, 3)
    shape.ball(bird(0.046, 0, 0.036), sized(0.0255, 0.024, 0.024), BLACK, 3)
    shape.tube([bird(0.064, 0, 0.037), bird(0.082, 0, 0.034), bird(0.099, 0, 0.029)], [0.0085 * S, 0.0055 * S, 0.0012 * S], BEAK, 10, caps=False)
    for side in (-1, 1):
        shape.ball(bird(0.057, side * 0.0195, 0.042), sized(0.0052, 0.004, 0.0052), BEAK, 2)
        shape.ball(bird(0.0585, side * 0.0222, 0.0435), sized(0.0016, 0.0016, 0.0016), WHITE, 1)
        shape.ball(bird(0.008, side * 0.031, 0.014), sized(0.02, 0.008, 0.013), WHITE, 3, turn(TILT, side * 0.12))
        for k, (back, drop, length, width) in enumerate(((-0.012, 0.004, 0.034, 0.016), (-0.026, -0.002, 0.036, 0.013), (-0.042, -0.006, 0.034, 0.0095))):
            shape.ball(bird(back, side * (0.031 - 0.002 * k), drop), sized(length, 0.006, width), BLUE if k else BLACK, 3, turn(TILT * 0.4 - 0.1 * k, side * (0.14 + 0.04 * k)))
        knee, foot = bird(0.006, side * 0.013, -0.03), bird(0.012, side * 0.014, -0.046)
        shape.tube([knee, foot], 0.0032 * S, BEAK, 6)
        for toe in ((0.016, 0.0), (0.013, 0.008), (0.013, -0.008), (-0.01, 0.0)):
            shape.tube([foot, foot + basis @ Vector((toe[0], side * toe[1], -0.002)) * S], [0.0026 * S, 0.0012 * S], BEAK, 5)
    for spread, length, lift in ((0, 0.13, 0.03), (-1, 0.105, 0.022), (1, 0.105, 0.022)):
        root = bird(-0.04, spread * 0.006, 0.0)
        tip = bird(-0.04 - length, spread * 0.016, lift)
        shape.tube([root, root.lerp(tip, 0.5), tip], [0.0036 * S, 0.004 * S, 0.002 * S], BLUE if spread == 0 else BLACK, 10, flat=3.2)


# ═════════════════════════ 눈 쌓인 소나무 + 까치 ═════════════════════════
# 담장이 있던 왼쪽 호(142° ~ 232°, 반지름 0.775)를 따라 넓게 두르는 분재 같은 소나무.
# 구불구불한 줄기에서 긴 가지가 호를 따라 앞 · 뒤로 뻗고 끝이 처지며, 가지마다 납작한 솔잎 층이 얹혀 있습니다.
def build_pine():
    from mathutils.bvhtree import BVHTree
    rng = random.Random(2027)
    BARK = material("Pine_Bark", "#7E4A32", 0.75)
    NEEDLE = material("Pine_Needle", "#2F6E4A", 0.65)

    def P(deg, r, z):
        a = math.radians(deg)
        return Vector((math.cos(a) * r, math.sin(a) * r, z))

    def frame(deg):
        a = math.radians(deg)
        return Vector((math.cos(a), math.sin(a), 0)), Vector((-math.sin(a), math.cos(a), 0))  # 바깥, 호를 따라 (각도가 커지는 쪽 = 앞)

    BASE_DEG = 188
    base = P(BASE_DEG, 0.66, 0)
    base.z = ground_z(base.x, base.y) - 0.02
    out, along = frame(BASE_DEG)

    def tp(o, t, z):  # 줄기 둘레 좌표 (바깥, 호 방향, 높이)
        return base + out * o + along * t + Vector((0, 0, z))

    # 줄기: 레퍼런스처럼 좌우로 크게 꺾이며 오름
    trunk_pts = [tp(0, 0, 0), tp(-0.015, 0.045, 0.11), tp(0.02, -0.04, 0.22), tp(-0.035, 0.045, 0.33), tp(-0.03, -0.025, 0.44), tp(-0.06, 0.01, 0.54)]
    path = smooth_path(trunk_pts, 5)
    n = len(path)
    radii = [0.066 - 0.038 * (i / (n - 1)) ** 0.85 for i in range(n)]
    for i in range(min(6, n)):
        radii[i] *= 1 + 0.6 * (1 - i / 6) ** 2  # 밑동이 넓게 퍼짐
    tree = Shape()
    tree.tube(path, radii, BARK, 14)

    def trunk_at(t):
        k = t * (n - 1)
        i = min(int(k), n - 2)
        return path[i].lerp(path[i + 1], k - i), radii[i]

    # 솔잎 층: (이름, 각도, 반지름, 높이, 호 방향 길이, 폭, 붙는 곳: 줄기 높이 비율 또는 다른 층 이름)
    PADS = [
        # 비대칭: 앞쪽 가지는 길게 뻗으며 낮게 처지고, 뒤쪽 가지는 짧고 높게. 바깥 아래에 작은 층 하나
        ("top", 183, 0.6, 0.7, 0.27, 0.17, 1.0),
        ("top_f", 209, 0.63, 0.62, 0.17, 0.12, 0.86),
        ("back", 157, 0.64, 0.57, 0.14, 0.1, 0.7),
        ("front", 228, 0.66, 0.49, 0.2, 0.12, 0.55),
        ("front_end", 248, 0.68, 0.37, 0.19, 0.1, "front"),
        ("low_out", 176, 0.74, 0.37, 0.1, 0.075, 0.38),
    ]
    centers = {}
    green, snow_el = [], []
    for name, deg, r, z, length, width, root in PADS:
        center = P(deg, r, z)
        centers[name] = (center, width)
        o, t = frame(deg)
        # 가지: 붙는 곳에서 층 아래까지, 구불구불 꺾이며
        if isinstance(root, str):
            start = centers[root][0] - Vector((0, 0, centers[root][1] * 0.25))
            r0 = 0.016
        else:
            start, r0 = trunk_at(root)
            r0 *= 0.62
        end = center - Vector((0, 0, width * 0.22))
        mid1 = start.lerp(end, 0.35) + Vector((0, 0, 0.035)) + t * rng.uniform(-0.02, 0.02)
        mid2 = start.lerp(end, 0.7) + Vector((0, 0, 0.01)) - t * rng.uniform(-0.02, 0.02)
        branch = smooth_path([start, mid1, mid2, end], 4)
        m = len(branch)
        tree.tube(branch, [r0 * (1 - 0.55 * i / (m - 1)) for i in range(m)], BARK, 9)
        # 층: 호 방향으로 길쭉한 타원 둘레에 혹을 돌려 붙인 구름 모양
        green.append(("ELLIPSOID", tuple(center), width * 0.62, (length / width, 1.0, 0.5), Matrix((t, o, Vector((0, 0, 1)))).transposed().to_quaternion()))
        snow_el.append(("ELLIPSOID", tuple(center + Vector((0, 0, width * 0.2))), width * 0.52, (length / width, 1.0, 0.36), Matrix((t, o, Vector((0, 0, 1)))).transposed().to_quaternion()))
        lobes = 9
        spin = rng.uniform(0, math.tau)
        for k in range(lobes):
            a = spin + math.tau * k / lobes + rng.uniform(-0.15, 0.15)
            d = rng.uniform(0.72, 0.86)
            p = center + t * math.cos(a) * length * d + o * math.sin(a) * width * d + Vector((0, 0, rng.uniform(-0.25, 0.08) * width))
            lr = width * rng.uniform(0.36, 0.44)
            green.append(("ELLIPSOID", tuple(p), lr, (1.0, 1.0, 0.72), None))
            if rng.random() < 0.8:
                snow_el.append(("ELLIPSOID", tuple(center + (p - center) * 0.9 + Vector((0, 0, lr * 0.5))), lr * 0.76, (1.0, 1.0, 0.48), None))
    # 웹 용량 때문에 메타볼 해상도를 성기게 (매끈함은 다듬기로 유지)
    needles = blob_mesh(green, 0.0085, 4)
    snow_mesh = blob_mesh(snow_el, 0.0075, 4)
    snow_copy = snow_mesh.copy()
    leaf = Shape()
    merge_into(leaf, needles, NEEDLE)
    snow = Shape()
    merge_into(snow, snow_mesh, SNOW)
    # 밑동 둘레의 눈 더미
    for k in range(8):
        a = math.tau * k / 8 + 0.3
        p = base + Vector((math.cos(a) * 0.075, math.sin(a) * 0.075, 0.0))
        p.z = ground_z(p.x, p.y) + 0.004
        snow.ball(p, (0.05, 0.04, 0.018), SNOW, 2, Matrix.Rotation(a, 4, "Z"))

    # 까치: 꼭대기 층의 가장 높은 눈 위에 올라앉아 스노우볼 바깥(조금 앞쪽)을 봄 (몸 둘레가 눈에 묻히지 않게 둘레에서 가장 높은 곳에 맞춤)
    bird = Shape()
    perch, pw = centers["top"]
    snow_tree = BVHTree.FromBMesh(snow_copy)

    def snow_z(x, y):
        hit = snow_tree.ray_cast(Vector((x, y, 2.0)), Vector((0, 0, -1)))
        return hit[0].z if hit[0] is not None else -1.0

    best = None
    for i in range(-4, 5):
        for j in range(-4, 5):
            x, y = perch.x + i * 0.012, perch.y + j * 0.012
            z = snow_z(x, y)
            if best is None or z > best[2]:
                best = (x, y, z)
    bx, by, _ = best
    # 몸(꼬리 포함) 아래 둘레에서 가장 높은 눈 높이에 발을 둠
    out_dir = Vector((perch.x, perch.y, 0)).normalized()  # 스노우볼 바깥 방향
    face = (out_dir + Vector((0, -0.7, 0))).normalized()  # 바깥을 보되 앞쪽으로 조금 돌려 정면에서도 옆얼굴이 보이게
    ground = max(snow_z(bx + face.x * d + face.y * w, by + face.y * d - face.x * w) for d in (-0.2, -0.12, -0.06, 0.0, 0.04, 0.07) for w in (-0.03, 0.0, 0.03))
    magpie(bird, Vector((bx, by, ground + 0.046 * 1.15 + 0.004)), face, 1.15)
    snow_copy.free()

    tree.build("Pine")
    leaf.build("Pine_Needles")
    snow.build("Pine_Snow")
    bird.build("Pine_Magpie")


if "pine" in PARTS:
    build_pine()
    print("pine done")


# ═════════════════════════ 한과 (소반 위, 떡국 대신) ═════════════════════════
def lathe(shape, center, profile, mat, segments=32, radius_fn=None):
    """(반지름, 높이) 단면을 돌려 만든 그릇 · 판. radius_fn(각도) 로 둘레 모양(꽃 모양 등)을 바꿀 수 있습니다."""
    rings = []
    for r, h in profile:
        ring = []
        for k in range(segments):
            a = math.tau * k / segments
            rr = r * (radius_fn(a) if radius_fn else 1.0)
            ring.append(shape.bm.verts.new(center + Vector((math.cos(a) * rr, math.sin(a) * rr, h))))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for k in range(segments):
            shape.bm.faces.new((a[k], a[(k + 1) % segments], b[(k + 1) % segments], b[k]))
    if profile[0][0] > 1e-5:
        shape.bm.faces.new(list(reversed(rings[0])))
    if profile[-1][0] > 1e-5:
        shape.bm.faces.new(rings[-1])
    return shape.paint([v for r in rings for v in r], mat)


def polar_slab(shape, center, outline, top, mat, spin=0.0, segments=128, rings=14, edge=0.35):
    """위에서 본 둘레 outline(각도) 와 윗면 높이 top(u, 각도) 로 만든 납작한 과자 모양.
    u 는 가운데 0 → 둘레 1. 둘레는 둥글게 말려 바닥(z=0)으로 내려갑니다. edge: 둘레가 말리는 폭(높이 비율)."""
    grid = []
    us = [(i / rings) ** 0.8 for i in range(rings + 1)]
    for u in us:
        row = []
        for k in range(segments):
            a = math.tau * k / segments
            r = outline(a) * u
            row.append(shape.bm.verts.new(center + Vector((math.cos(a + spin) * r, math.sin(a + spin) * r, top(u, a)))))
        grid.append(row)
    # 둘레: 윗면 끝에서 둥글게 바닥까지
    for t in (0.35, 0.65, 0.88, 1.0):
        row = []
        for k in range(segments):
            a = math.tau * k / segments
            h = top(1.0, a)
            ang = t * math.pi / 2
            r = outline(a) * (1 + edge * h / outline(a) * math.sin(ang) * 0.9)
            z = h * math.cos(ang)
            row.append(shape.bm.verts.new(center + Vector((math.cos(a + spin) * r, math.sin(a + spin) * r, z))))
        grid.append(row)
    for r0, r1 in zip(grid, grid[1:]):
        for k in range(segments):
            shape.bm.faces.new((r0[k], r1[k], r1[(k + 1) % segments], r0[(k + 1) % segments]))
    shape.bm.faces.new(list(grid[-1]))
    verts = [v for row in grid for v in row]
    bmesh.ops.remove_doubles(shape.bm, verts=grid[0], dist=1e-7)
    return shape.paint([v for v in verts if v.is_valid], mat)


def build_hangwa():
    rng = random.Random(77)
    YAKGWA = material("Hangwa_Yakgwa", "#D9863F", 0.72)
    DISH = bpy.data.materials.get("Bowl_White") or material("Bowl_White", "#F4F1EA", 0.25)
    DASIK = [material("Hangwa_DasikYellow", "#EFD36A", 0.65), material("Hangwa_DasikGreen", "#7DB04E", 0.65), material("Hangwa_DasikPink", "#EBA0B3", 0.65)]
    GOTGAM = material("Hangwa_Gotgam", "#D8704A", 0.78)
    RECESS_MAT = material("Hangwa_GotgamTop", "#7A3A1E", 0.6)
    CALYX = material("Hangwa_Calyx", "#C9935E", 0.7)

    TOP = Vector((0.455, -0.39, 0.244))  # 소반 윗면 가운데 (안쪽 반지름 0.146)
    s = Shape()

    def pedestal(center, radius, foot_h):
        # 굽다리 접시: 낮은 굽 위에 바닥이 평평한 접시 (바닥 높이를 돌려줌)
        r = radius
        floor = foot_h + 0.0045
        lathe(s, center, [(r * 0.42, 0.0), (r * 0.46, 0.002), (r * 0.36, foot_h * 0.5), (r * 0.3, foot_h * 0.85), (r * 0.5, foot_h), (r * 0.95, foot_h + 0.006), (r, foot_h + 0.011),
                          (r * 0.97, foot_h + 0.0125), (r * 0.9, floor + 0.0015), (r * 0.86, floor), (0.0, floor)], DISH, 40)
        return center + Vector((0, 0, floor))

    def yakgwa(at, size, spin):
        # 꽃 약과 (레퍼런스): 둥근 꽃잎 16장이 홈으로 나뉘어 둘러 있고, 가운데 둥근 판에 볼록한 점 7개. 무광
        th = size * 0.36
        lobe = lambda a: abs(math.cos(8 * a)) ** 0.55
        outline = lambda a: size * (0.86 + 0.14 * lobe(a))

        def top(u, a):
            if u < 0.5:  # 가운데 원판: 평평하고 꽃잎보다 높음
                return th * (1.0 - 0.05 * (u / 0.5) ** 6)
            if u < 0.6:  # 원판을 두른 홈
                return th * (0.95 - 0.4 * math.sin((u - 0.5) / 0.1 * math.pi / 2) ** 1.5) if u < 0.55 else th * 0.6
            # 꽃잎: 한 번만 볼록한 베개, 꽃잎 사이는 홈
            w = (u - 0.6) / 0.4
            bump = max(0.0, 1 - ((w - 0.45) / 0.6) ** 2) ** 0.5
            return th * (0.48 + 0.3 * bump) * (0.68 + 0.32 * lobe(a))

        polar_slab(s, at, outline, top, YAKGWA, spin, 64, 10, 0.6)
        # 가운데 점 7개 (가운데 하나 + 둘레 여섯)
        for k in range(7):
            if k == 0:
                p = Vector((0, 0, 0))
            else:
                a = spin + math.tau * k / 6
                p = Vector((math.cos(a), math.sin(a), 0)) * size * 0.27
            s.ball(at + p + Vector((0, 0, th * 0.98)), (size * 0.08, size * 0.08, size * 0.06), YAKGWA, 2)
        return th

    def dasik(at, radius, height, mat):
        # 다식: 무늬 없는 도톰한 원통, 모서리만 살짝 둥글게
        lathe(s, at, [(0.0, 0.0), (radius * 0.94, 0.0), (radius, height * 0.1), (radius, height * 0.86), (radius * 0.97, height * 0.97), (radius * 0.9, height), (0.0, height)], mat, 32)

    def gotgam(at, size, spin, tilt=0.0, tilt_axis=0.0):
        # 곶감 (레퍼런스): 도톰하게 부푼 둥근 몸(무광, 분이 핀 주홍), 가운데가 오목하게 들어간 진갈색 원 안에 연갈색 꼭지
        r2 = random.Random(int(spin * 1000))
        waves = [(r2.uniform(0, math.tau), f, r2.uniform(0.02, 0.035)) for f in (2, 3, 5)]
        outline = lambda a: size * (1 + sum(w * math.sin(f * a + ph) for ph, f, w in waves))
        th = size * 0.72
        RECESS = 0.42  # 오목한 원의 반지름 비율

        def top(u, a):
            body = th * (1 - u ** 2.4) ** 0.6  # 둘레가 둥글게 부푼 도톰한 몸
            body = max(body, th * 0.1)
            # 가운데: 평평하게 꺼진 자리 → 둘레로 둥글게 솟는 턱
            rim = min(1.0, max(0.0, (u - RECESS) / 0.16))
            rim = rim * rim * (3 - 2 * rim)
            floor = th * 0.74
            wrinkle = 0.025 * th * math.sin(7 * a + spin) * math.sin(min(1.0, u) * math.pi)
            return floor + (body - floor) * rim + wrinkle if body > floor else body + wrinkle

        pivot = at + Vector((0, 0, 0))
        axis = Vector((math.cos(tilt_axis), math.sin(tilt_axis), 0))
        tilt_m = Matrix.Translation(pivot) @ Matrix.Rotation(tilt, 4, axis) @ Matrix.Translation(-pivot)
        verts = polar_slab(s, at, outline, top, GOTGAM, spin, 72, 14, 0.9)
        for v in verts:
            v.co = tilt_m @ v.co
        # 오목한 자리의 진갈색 원 (살짝 울퉁불퉁한 둘레)
        rr = lambda a: size * RECESS * (1 + 0.06 * math.sin(5 * a + spin) + 0.04 * math.sin(3 * a))
        recess_z = th * 0.74 - th * 0.03
        rv = polar_slab(s, at + Vector((0, 0, recess_z)), rr, lambda u, a: th * 0.04 * (1 - u ** 2) + th * 0.04, RECESS_MAT, spin, 48, 6, 0.4)
        for v in rv:
            v.co = tilt_m @ v.co
        # 연갈색 꼭지: 네 갈래가 둥글게 퍼진 받침
        cal = lambda a: size * 0.3 * (0.72 + 0.28 * abs(math.cos(2 * (a + 0.3))) ** 0.7) * (1 + 0.06 * math.sin(7 * a))
        cz = recess_z + th * 0.075
        cv = polar_slab(s, at + Vector((0, 0, cz)), cal, lambda u, a: th * 0.03 * (1 - 0.5 * u), CALYX, spin + 0.4, 48, 6, 0.4)
        for v in cv:
            v.co = tilt_m @ v.co
        # (bmesh 에 공을 새로 만들면 앞서 받아 둔 점 목록을 못 쓰게 되므로, 옮긴 뒤에 만듭니다)
        s.ball(tilt_m @ (at + Vector((0, 0, cz + th * 0.045))), (size * 0.07, size * 0.07, size * 0.05), CALYX, 2, Matrix.Rotation(tilt, 4, axis))

    # 1) 가운데 뒤: 굽다리 접시에 꽃 약과를 탑처럼 쌓음
    # 접시 자리: 소반 안쪽 테두리(12각형, 안쪽 거리 14.1cm)와 접시 사이 여백, 접시끼리의 간격이 모두 1.2cm 로 같도록 계산한 값
    plate = pedestal(TOP + Vector((0.0, 0.0647, 0)), 0.064, 0.02)
    size = 0.021
    th = size * 0.36
    layers = [(4, 0.03, 0.0), (4, 0.017, 1.0), (1, 0.0, 2.0)]  # 맨 아래 약과도 접시 바닥 안쪽에 들어가게
    for count, ring, level in layers:
        for k in range(count):
            a = math.tau * k / count + level * math.pi / 4
            p = plate + Vector((math.cos(a) * ring, math.sin(a) * ring, level * th * 1.08))
            yakgwa(p, size, rng.uniform(0, 1))
    # 2) 앞 오른쪽: 굽다리 접시에 원통 다식
    plate2 = pedestal(TOP + Vector((0.0497, -0.0557, 0)), 0.054, 0.013)
    for k in range(5):
        a = math.tau * k / 5 + 0.3
        dasik(plate2 + Vector((math.cos(a) * 0.031, math.sin(a) * 0.031, 0)), 0.0145, 0.013, DASIK[k % 3])
    dasik(plate2, 0.0145, 0.013, DASIK[1])
    dasik(plate2 + Vector((0, 0, 0.013)), 0.0145, 0.013, DASIK[0])
    # 3) 앞 왼쪽: 접시에 도톰한 곶감 두 개 (하나는 옆 곶감에 기대 비스듬히)
    plate3 = pedestal(TOP + Vector((-0.0659, -0.0431, 0)), 0.05, 0.008)
    gotgam(plate3 + Vector((-0.011, 0.008, 0)), 0.019, 0.3)
    gotgam(plate3 + Vector((0.017, -0.011, 0.004)), 0.0185, 1.4, math.radians(28), math.radians(-35))
    s.build("Hangwa")


if "hangwa" in PARTS:
    build_hangwa()
    print("hangwa done")


# ═════════════════════════ 청사초롱 줄 (짝 없이 따로) ═════════════════════════
# 생일 가랜드처럼 양 뒤쪽 위에 줄을 늘어뜨리고, 위는 붉은 · 아래는 푸른 네모난 초롱 5개를 매답니다. 줄 끝은 유리 안쪽에 닿습니다.
ROPE_LEFT = Vector((-0.56, 0.48, 1.16))
ROPE_RIGHT = Vector((0.56, 0.48, 1.16))
ROPE_SAG = 0.12


def rope_point(t):
    p = ROPE_LEFT.lerp(ROPE_RIGHT, t)
    p.z -= ROPE_SAG * 4 * t * (1 - t)
    return p


def build_lantern():
    BLUE = material("Lantern_Blue", "#2A4C9E", 0.65, 0.0, 0.3)
    RED = material("Lantern_Red", "#E0482B", 0.6, 0.0, 1.0)  # 위쪽은 안의 불빛이 비쳐 더 밝게
    ROPE = material("Lantern_Rope", "#C9B18A", 0.8)  # 은은한 삼베색 (짙은 줄은 눈에 너무 띄어서)
    GLOW = material("Lantern_Glow", "#FFC46B", 0.4, 0.0, 6.0)
    rng = random.Random(8)

    s = Shape()
    rope = [rope_point(i / 40) for i in range(41)]
    s.tube(rope, 0.004, ROPE, 6)
    for end in (rope[0], rope[-1]):
        s.ball(end, 0.008, ROPE, 2)

    W = 0.09  # 초롱 한 변
    RED_H, BLUE_H = 0.072, 0.094

    def lantern_box(top, rot, bevel=0.009):
        # 한 덩어리 상자 (모서리만 둥글게). 위 RED_H 는 붉은 비단, 아래는 푸른 비단
        H = RED_H + BLUE_H
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        bmesh.ops.scale(bm, vec=Vector((W, W, H)), verts=bm.verts[:])
        corner_edges = bm.edges[:]
        split = H / 2 - RED_H
        bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=(0, 0, split), plane_no=(0, 0, 1))
        keep = [e for e in bm.edges if not (abs(e.verts[0].co.z - split) < 1e-6 and abs(e.verts[1].co.z - split) < 1e-6)]
        bmesh.ops.bevel(bm, geom=keep, offset=bevel, segments=3, affect="EDGES", profile=0.5)
        # 밑면은 뚫려 있음 (아래에서 올려다보면 안이 보임). 벽에는 얇은 두께를 줌
        bm.normal_update()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.z < -0.9], context="FACES")
        bmesh.ops.solidify(bm, geom=bm.faces[:], thickness=0.0025)
        red_faces = [f for f in bm.faces if f.calc_center_median().z > split]
        bm.transform(Matrix.Translation(top) @ rot @ Matrix.Translation((0, 0, -H / 2)))
        s.mats.extend(m for m in (BLUE, RED) if m not in s.mats)
        lookup = {v: s.bm.verts.new(v.co) for v in bm.verts}
        red_set = set(red_faces)
        for f in bm.faces:
            nf = s.bm.faces.new([lookup[v] for v in f.verts])
            nf.material_index = s.mats.index(RED if f in red_set else BLUE)
            nf.smooth = True
        bm.free()

    for t in (0.1, 0.3, 0.5, 0.7, 0.9):
        hook = rope_point(t)
        drop = 0.045 + rng.uniform(-0.008, 0.008)
        sway = Matrix.Rotation(rng.uniform(-0.12, 0.12), 4, "Y") @ Matrix.Rotation(rng.uniform(-0.08, 0.08), 4, "X")
        spin = Matrix.Rotation(rng.uniform(-0.5, 0.5), 4, "Z")
        rot = (spin @ sway).to_3x3().to_4x4()
        up = rot.to_3x3() @ Vector((0, 0, 1))
        top = hook - up * drop
        s.tube([hook, top], 0.002, ROPE, 5)
        lantern_box(top, rot)
        # 안쪽 위의 불씨 (밑에서 보면 보임)
        s.ball(top - up * (RED_H * 0.75), 0.012, GLOW, 2)
    s.build("Lantern")


# ═════════════════════════ 복주머니 · 복조리 줄 (청사초롱 대신, 같은 줄) ═════════════════════════
# 줄에 복주머니 - 복조리 - 복주머니 - 복조리 - 복주머니 순서로 겁니다. 원래 바닥에 세운 복조리(Bokjori)와
# 새해 오너먼트 복주머니(Orn_Pouch, 둘 다 차명근 님 모델)는 그대로 두고 모양만 복사해 씁니다.
# 복주머니 색은 오너먼트 색(파랑 · 빨강 · 분홍, 가운데는 빨강)이고, 청사초롱처럼 은은하게 빛납니다.
HANG_SIZE = 0.72  # 거는 복조리 크기 (바닥 복조리 대비)
POUCH_H = 0.13  # 복주머니 높이


def copy_mesh_into(s, src, matrix, remap=None):
    """다른 오브젝트의 모양을 matrix 로 옮겨 s 에 담습니다. remap: {원래 재질 이름: 바꿀 재질}."""
    bm = bmesh.new()
    bm.from_mesh(src.data)
    bm.transform(matrix @ src.matrix_world)
    lookup = {v: s.bm.verts.new(v.co) for v in bm.verts}
    for f in bm.faces:
        mat = src.data.materials[f.material_index]
        if remap and mat.name in remap:
            mat = remap[mat.name]
        if mat not in s.mats:
            s.mats.append(mat)
        nf = s.bm.faces.new([lookup[v] for v in f.verts])
        nf.material_index = s.mats.index(mat)
        nf.smooth = f.smooth
    bm.free()


def build_bokjori_hang():
    bok = bpy.data.objects["Bokjori"]
    pouch = bpy.data.objects["Orn_Pouch"]
    ROPE = material("Lantern_Rope", "#C9B18A", 0.8)  # 은은한 삼베색 (짙은 줄은 눈에 너무 띄어서)
    ACCENT = material("NYPouch_Accent", "#F1E6CF", 0.6, 0.0, 0.25)
    METAL = material("NYPouch_Metal", "#F2C46D", 0.35, 0.6, 0.3)
    MAINS = {name: material("NYPouch_" + name, hexc, 0.55, 0.0, 0.45) for name, hexc in (("Blue", "#8FB8E8"), ("Red", "#C8363D"), ("Pink", "#E58FA8"))}
    s = Shape()
    rope = [rope_point(i / 40) for i in range(41)]
    s.tube(rope, 0.004, ROPE, 6)
    s.ball(rope[0], 0.008, ROPE, 2)
    s.ball(rope[-1], 0.008, ROPE, 2)

    # 복조리: 앞면(국자처럼 오목하게 파인 쪽)이 정면을 보고, 손잡이 끝이 줄 위로 살짝 솟음
    top = Vector((0.497, 0.517, 0.436))  # 원래 복조리의 손잡이 끝 (두 자루가 만나는 곳)
    spread_dir = Vector((0.648 - 0.385, 0.637 - 0.396, 0)).normalized()
    turn = math.atan2(spread_dir.y, spread_dir.x)
    rise = 0.03 * HANG_SIZE

    # 매달린 자리(줄)를 축으로 저마다 조금씩 흔들려 기운 각도: (정면에서 본 좌우 기울기, 앞뒤 기울기, 제자리 돌기) 도
    SWAY = {0.1: (9, -5, 14), 0.3: (-6, 3, -9), 0.5: (-7, 4, -10), 0.7: (-10, -3, 11), 0.9: (-10, 5, -15)}

    def swing(hook, t):
        side, fwd, spin = (math.radians(a) for a in SWAY[t])
        return Matrix.Translation(hook) @ Matrix.Rotation(side, 4, "Y") @ Matrix.Rotation(fwd, 4, "X") @ Matrix.Rotation(spin, 4, "Z") @ Matrix.Translation(-hook)

    for t in (0.3, 0.7):
        hook = rope_point(t)
        copy_mesh_into(s, bok, swing(hook, t) @ Matrix.Translation(hook + Vector((0, 0, rise))) @ Matrix.Rotation(-turn - math.pi / 2, 4, "Z") @ Matrix.Scale(HANG_SIZE, 4) @ Matrix.Translation(-top))

    # 복주머니: 끈 고리(맨 위)가 줄에 걸림. 오너먼트 원형은 x=4 에 놓여 있고 높이 약 1.97
    pv = [pouch.matrix_world @ v.co for v in pouch.data.vertices]
    p_top = Vector((sum(v.x for v in pv) / len(pv), sum(v.y for v in pv) / len(pv), max(v.z for v in pv)))
    p_scale = POUCH_H / (max(v.z for v in pv) - min(v.z for v in pv))
    for t, col in ((0.1, "Blue"), (0.5, "Red"), (0.9, "Pink")):
        hook = rope_point(t)
        copy_mesh_into(s, pouch, swing(hook, t) @ Matrix.Translation(hook - Vector((0, 0, 0.004))) @ Matrix.Scale(p_scale, 4) @ Matrix.Translation(-p_top),
                       {"Orn_Main": MAINS[col], "Orn_Accent": ACCENT, "Orn_Metal": METAL})
    s.build("BokjoriHang")


if "lantern" in PARTS:
    build_lantern()
    build_bokjori_hang()
    print("lantern done")


# ═════════════════════════ 제기 · 팽이 (윷 대신, 오른쪽 옆) ═════════════════════════
# 둥근 짚 멍석 위에 제기 두 개(동그란 받침에 넓적한 종이술 다발, 옆으로 누워 있음), 팽이 두 개(하나는 서서 돌고 하나는 쓰러짐). 색은 차분하게.
JEGI_SHIFT = Vector((0.0, 0.051))  # 멍석 ↔ 소반, 멍석 ↔ 복조리 간격이 같게 (둘 다 14.4cm) 맞춘 값


def build_jegi(shift=None):
    # shift: 멍석과 그 위 소품을 통째로 옮기는 양 (소반 · 복조리와의 간격을 맞출 때)
    SH = Vector(shift) if shift is not None else JEGI_SHIFT
    rng = random.Random(15)
    WOOD = material("Paengi_Wood", "#CFA06A", 0.6)
    TIP = material("Paengi_Tip", "#5B5C63", 0.35, 0.8)
    M = {
        "red": material("Toy_Red", "#C45A4E", 0.6),
        "cream": material("Toy_Cream", "#F1E6CF", 0.65),
        "blue": material("Toy_Blue", "#4F6E9E", 0.6),
        "green": material("Toy_Green", "#6E9A72", 0.6),
        "yellow": material("Toy_Yellow", "#E5BC5C", 0.6),
        "orange": material("Toy_Orange", "#D98A4A", 0.6),
        "pink": material("Toy_Pink", "#E2A0A0", 0.6),
        "teal": material("Toy_Teal", "#6FA6A6", 0.55),
    }
    s = Shape()

    # 둥근 짚 멍석: 짚을 꼬아 만든 줄을 가운데부터 나선으로 감아 엮은 깔개. 가장자리는 도톰하게 말림
    MAT_C = Vector((0.6, 0.004)) + SH
    MAT_R = 0.19
    MAT_H = 0.0075
    STRAW = material("Mat_Straw", "#CDAA6C", 0.85)
    STRAW_DARK = material("Mat_StrawDark", "#B08D55", 0.85)

    def gz(x, y):
        """멍석 위면 멍석 높이만큼 올린 바닥 높이."""
        z = ground_z(x, y)
        return z + MAT_H if (Vector((x, y)) - MAT_C).length < MAT_R else z

    pitch = 0.0095
    turns = MAT_R / pitch
    pts = []
    for i in range(int(turns * 36) + 1):
        th = i / 36 * math.tau
        r = pitch * th / math.tau + 0.002
        if r > MAT_R - 0.008:
            break
        x, y = MAT_C.x + math.cos(th) * r, MAT_C.y + math.sin(th) * r
        pts.append(Vector((x, y, ground_z(x, y) + 0.0035)))
    s.tube(pts, 0.0034, STRAW, 6, flat=1.45, up=(0, 0, 1))
    rim = [Vector((MAT_C.x + math.cos(t) * (MAT_R - 0.004), MAT_C.y + math.sin(t) * (MAT_R - 0.004), 0)) for t in (math.tau * k / 96 for k in range(97))]
    for p in rim:
        p.z = ground_z(p.x, p.y) + 0.0055
    s.tube(rim, 0.0058, STRAW_DARK, 8, caps=False)

    def paengi(colors):
        """팽이 한 개 (로컬: 뾰족한 끝이 원점, 위가 +Z). colors: (옆띠, 윗면 고리 색들 가운데부터)"""
        R, H = 0.046, 0.072
        band, rings = colors
        made = []
        made += lathe(s, Vector((0, 0, 0)), [(0.0, 0.004), (0.006, 0.006), (R * 0.55, H * 0.42), (R * 0.92, H * 0.72), (R, H * 0.8), (0.0, H * 0.8)], WOOD, 40)
        made += lathe(s, Vector((0, 0, 0)), [(0.0, H * 0.8), (R, H * 0.8), (R, H * 0.93), (0.0, H * 0.93)], M[band], 40)
        edges = [i / len(rings) for i in range(len(rings) + 1)]
        for k, (u0, u1) in enumerate(zip(edges, edges[1:])):
            made += lathe(s, Vector((0, 0, 0)), [(R * u0 * 0.98, H * 0.93 + 0.004 * (1 - u0)), (R * u1 * 0.98, H * 0.93 + 0.004 * (1 - u1))], M[rings[k]], 40)
        made += lathe(s, Vector((0, 0, 0)), [(0.0, -0.002), (0.0045, 0.0), (0.006, 0.006), (0.0, 0.006)], TIP, 16)
        return made

    def place(verts, matrix):
        for v in verts:
            v.co = matrix @ v.co

    # 팽이 1: 서서 도는 (조금 기운 채)
    at = Vector((0.6, -0.025, 0)) + SH.to_3d()
    at.z = gz(at.x, at.y) - 0.002
    place(paengi(("red", ["cream", "red", "cream", "blue"])), Matrix.Translation(at) @ Matrix.Rotation(math.radians(8), 4, Vector((1, 0.4, 0)).normalized()))
    # 팽이 2: 옆으로 쓰러진 (테두리가 땅에 닿게)
    at2 = Vector((0.672, 0.058, 0)) + SH.to_3d()
    verts = paengi(("green", ["yellow", "cream", "green"]))
    place(verts, Matrix.Rotation(math.radians(35), 4, "Z") @ Matrix.Rotation(math.radians(-62), 4, "X"))
    low = min(v.co.z for v in verts)
    place(verts, Matrix.Translation(Vector((at2.x, at2.y, gz(at2.x, at2.y) - low - 0.002))))

    def jegi(at, base_col, strip_cols, seed, heading):
        """제기 하나를 세운 모양으로 만든 뒤 옆으로 눕혀 바닥에 놓습니다. heading: 술이 향하는 방향(도)."""
        r2 = random.Random(seed)
        js = Shape()
        o = Vector((0, 0, 0))
        # 받침: 도톰한 동그란 판 + 작은 턱 (엽전을 싼 모양)
        lathe(js, o, [(0.0, 0.0), (0.026, 0.0), (0.0275, 0.0025), (0.0275, 0.008), (0.026, 0.0105), (0.0, 0.0105)], M[base_col], 36)
        lathe(js, o + Vector((0, 0, 0.0105)), [(0.0, 0.0), (0.014, 0.0), (0.0145, 0.0018), (0.014, 0.006), (0.0, 0.006)], M[base_col], 28)
        root = o + Vector((0, 0, 0.014))
        # 종이술: 넓적한 띠 28장이 가운데에 모여 뻗고, 바깥 것만 살짝 휘어 벌어짐
        count = 28
        for k in range(count):
            a = math.tau * k / count * 2.618 + r2.uniform(-0.1, 0.1)
            outer = r2.random()
            spread = 0.08 + 0.55 * outer ** 1.6
            length = r2.uniform(0.08, 0.105) * (1 - 0.25 * outer)
            out = Vector((math.cos(a), math.sin(a), 0))
            d = (Vector((0, 0, 1)) + out * spread).normalized()
            start = root + out * 0.005
            pts = [start + d * length * (i / 5) + out * length * 0.22 * spread * (i / 5) ** 2 for i in range(6)]
            js.tube(pts, [0.0011] * 6, M[strip_cols[k % len(strip_cols)]], 4, flat=4.8, up=tuple(out))
        js.ball(root + Vector((0, 0, 0.003)), (0.0075, 0.0075, 0.006), M[base_col], 2)
        # 옆으로 눕힘: 받침 테두리가 바닥에 닿고, 술은 바닥을 따라 뻗음 (바닥 밑으로 들어간 술은 바닥 위로 눌러 펴짐)
        lay = Matrix.Rotation(math.radians(heading), 4, "Z") @ Matrix.Rotation(math.radians(-84), 4, "X")
        js.bm.transform(lay)
        low = min(v.co.z for v in js.bm.verts if v.co.z < 0.03 and v.co.xy.length < 0.03)
        for v in js.bm.verts:
            v.co += Vector((at.x, at.y, 0))
            v.co.z += gz(at.x, at.y) - low - 0.001
        for v in js.bm.verts:
            floor = gz(v.co.x, v.co.y) + 0.0015
            if v.co.z < floor:
                v.co.z = floor + (floor - v.co.z) * 0.15
        # s 로 옮겨 담기 (재질 그대로)
        lookup = {v: s.bm.verts.new(v.co) for v in js.bm.verts}
        for f in js.bm.faces:
            mat = js.mats[f.material_index]
            if mat not in s.mats:
                s.mats.append(mat)
            nf = s.bm.faces.new([lookup[v] for v in f.verts])
            nf.material_index = s.mats.index(mat)
            nf.smooth = f.smooth
        js.bm.free()

    # 네 개가 한 묶음으로 보이게 가까이 (서로 닿지는 않게)
    jegi(Vector((0.522, 0.062, 0)) + SH.to_3d(), "teal", ["yellow", "orange"], 1, 150)
    jegi(Vector((0.668, -0.094, 0)) + SH.to_3d(), "cream", ["pink", "red"], 2, -72)
    s.build("JegiPaengi")


if "jegi" in PARTS:
    build_jegi()
    print("jegi done")
