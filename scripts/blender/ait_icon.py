# 앱인토스(토스 미니앱) 목록에 보이는 작은 앱 아이콘 시안을 렌더합니다. (이민정, 2026-11-30)
# Blender 에서 design/blender/snowglobe.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/ait_icon.py", encoding="utf-8").read())
# 원본 파일은 바꾸지 않습니다: 숨긴 물체 · 카메라 · 렌더 설정을 렌더 뒤 되돌리고, 임시로 만든 물체는 지웁니다.
# 배경 없이(투명) 렌더하고, 남색 배경 합성은 렌더 뒤 이미지로 합니다 (design/ait-store/ 의 logo-600-*.png).
#
# 시안
#  - snowglobe: 통통한 스노우볼 하나. 유리구를 크게, 받침대는 낮고 짧게(원래 받침대 대신 임시 받침대), 안에는 트리만
#  - ornament : 메시지 오너먼트 하나. 윤기 나는 빨간 볼 + 금빛 꼭지 · 고리 + 앞면에 금빛 하트

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

scene = bpy.context.scene


def render_to(path, setup):
    """setup() 이 (숨길 물체 이름들, 임시 물체들, 카메라 설정) 을 돌려주면, 렌더한 뒤 모두 되돌립니다"""
    hide_names, temps, cam_target, cam_dir, ortho = setup()
    state = {}
    for n in hide_names:
        o = bpy.data.objects.get(n)
        if o:
            state[n] = (o.hide_get(), o.hide_render)
            o.hide_set(True)
            o.hide_render = True
    prev = (scene.camera, scene.render.resolution_x, scene.render.resolution_y, scene.render.film_transparent, scene.render.filepath)
    cd = bpy.data.cameras.new("Icon_Cam")
    cam = bpy.data.objects.new("Icon_Cam", cd)
    scene.collection.objects.link(cam)
    cd.type = "ORTHO"
    cd.ortho_scale = ortho
    d = Vector(cam_dir).normalized()
    cam.location = Vector(cam_target) + d * 8
    cam.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
    try:
        scene.camera = cam
        scene.render.resolution_x = scene.render.resolution_y = 1200
        scene.render.resolution_percentage = 100
        scene.render.film_transparent = True
        scene.render.image_settings.file_format = "PNG"
        scene.render.image_settings.color_mode = "RGBA"
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
    finally:
        scene.camera, scene.render.resolution_x, scene.render.resolution_y, scene.render.film_transparent, scene.render.filepath = prev
        for n, (h, hr) in state.items():
            o = bpy.data.objects[n]
            o.hide_set(h)
            o.hide_render = hr
        for o in temps + [cam]:
            data = o.data
            bpy.data.objects.remove(o)
            if isinstance(data, bpy.types.Mesh):
                bpy.data.meshes.remove(data)
            elif isinstance(data, bpy.types.Camera):
                bpy.data.cameras.remove(data)


def revolve_mesh(name, profile, segs, mat):
    """옆모습 (반지름, 높이) 를 돌린 닫힌 덩어리 (처음 · 끝 반지름 0)"""
    bm = bmesh.new()
    rings = []
    for r, z in profile[1:-1]:
        rings.append([bm.verts.new((math.cos(2 * math.pi * k / segs) * r, math.sin(2 * math.pi * k / segs) * r, z)) for k in range(segs)])
    for a, b in zip(rings, rings[1:]):
        for k in range(segs):
            f = bm.faces.new((a[k], a[(k + 1) % segs], b[(k + 1) % segs], b[k]))
            f.smooth = True
    bottom = bm.verts.new((0, 0, profile[0][1]))
    top = bm.verts.new((0, 0, profile[-1][1]))
    for k in range(segs):
        bm.faces.new((rings[0][(k + 1) % segs], rings[0][k], bottom)).smooth = True
        bm.faces.new((rings[-1][k], rings[-1][(k + 1) % segs], top)).smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(mat)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    return obj


def simple_mat(name, color, rough, metal=0.0, coat=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = next(n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
    rgb = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    lin = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
    bsdf.inputs["Base Color"].default_value = (*lin, 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    for key in ("Coat Weight", "Clearcoat"):
        if key in bsdf.inputs:
            bsdf.inputs[key].default_value = coat
    return mat


PROPS = ["Reindeer", "GingerHouse", "Santa", "Mailbox", "Sleigh", "Snowman", "Glitter_Gold", "Glitter_Snow"] + ["Gift_" + k for k in "ABCDEF"]
BASE = [o.name for o in bpy.data.objects if o.name.startswith("Base_")]


def setup_snowglobe():
    # 낮고 짧은 받침대: 유리구 아래를 감싸는 빨간 받침 + 금빛 띠 두 줄 (원래 받침대의 재질을 씀)
    red = bpy.data.materials["Base_RedMat"]
    gold = bpy.data.materials["Gold"]
    body = revolve_mesh("Icon_Base", [(0, -0.3), (0.86, -0.3), (0.95, -0.27), (0.99, -0.2), (1.0, -0.05), (0.98, 0.04), (0.92, 0.07), (0, 0.07)], 96, red)
    rims = []
    for z in (-0.04, -0.22):
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=96, radius1=1.005, radius2=1.005, depth=0.018)
        mesh = bpy.data.meshes.new("Icon_Rim")
        bm.to_mesh(mesh)
        bm.free()
        mesh.materials.append(gold)
        for p in mesh.polygons:
            p.use_smooth = True
        o = bpy.data.objects.new("Icon_Rim", mesh)
        o.location = (0, 0, z)
        scene.collection.objects.link(o)
        rims.append(o)
    return PROPS + BASE, [body] + rims, (0, 0, 0.62), (0, -1, 0.2), 2.5


def swirl_mat(name, body_hex, second_hex, second_metal):
    """앱의 볼 오너먼트 줄무늬(OrnamentGlb.tsx 의 swirl)와 같은 무늬: 두 색이 같은 굵기로 비스듬히 감기는 줄 (한 바퀴에 5줄).
    공의 가운데를 기준으로 경도 + 위도로 sin 을 그려 두 재질을 섞습니다"""
    body = simple_mat(name + "_A", body_hex, 0.18, coat=1.0)
    second = simple_mat(name + "_B", second_hex, 0.25 if second_metal else 0.3, metal=1.0 if second_metal else 0.0, coat=0.0 if second_metal else 1.0)
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    mix = nt.nodes.new("ShaderNodeMixShader")
    bsdf_a = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf_b = nt.nodes.new("ShaderNodeBsdfPrincipled")
    for target, source in ((bsdf_a, body), (bsdf_b, second)):
        src = next(n for n in source.node_tree.nodes if n.type == "BSDF_PRINCIPLED")
        for key in ("Base Color", "Roughness", "Metallic", "Coat Weight"):
            if key in src.inputs and key in target.inputs:
                target.inputs[key].default_value = src.inputs[key].default_value
    tc = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(tc.outputs["Object"], sep.inputs[0])

    def math_node(op, a, b=None, clamp=False):
        n = nt.nodes.new("ShaderNodeMath")
        n.operation = op
        n.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                n.inputs[i].default_value = v
            else:
                nt.links.new(v, n.inputs[i])
        return n.outputs[0]

    vlen = nt.nodes.new("ShaderNodeVectorMath")
    vlen.operation = "LENGTH"
    nt.links.new(tc.outputs["Object"], vlen.inputs[0])
    lng = math_node("ARCTAN2", sep.outputs["X"], math_node("MULTIPLY", sep.outputs["Y"], -1.0))  # 앞(-Y) 기준 경도
    lat = math_node("ARCCOSINE", math_node("DIVIDE", sep.outputs["Z"], vlen.outputs["Value"]))
    wave = math_node("SINE", math_node("MULTIPLY", math_node("ADD", lng, lat), 5.0))
    factor = math_node("ADD", math_node("MULTIPLY", wave, 10.0), 0.5, clamp=True)
    nt.links.new(factor, mix.inputs[0])
    nt.links.new(bsdf_a.outputs[0], mix.inputs[1])
    nt.links.new(bsdf_b.outputs[0], mix.inputs[2])
    nt.links.new(mix.outputs[0], out.inputs[0])
    return mat


def setup_ornament():
    # 볼 오너먼트: 공 + 금빛 꼭지 + 고리. 무늬는 ICON_STYLE 로 고름 (스노우볼 장면은 모두 렌더에서 뺌)
    #  - "heart": 빨간 공 + 앞면 금빛 하트
    #  - "stripe_white": 앱의 "빨강" 볼과 같은 빨강 + 흰색 줄무늬
    #  - "stripe_gold": 앱의 "빨강과 금색" 볼과 같은 짙은 빨강 + 금색 줄무늬
    style = globals().get("ICON_STYLE", "heart")
    gold = simple_mat("Icon_OrnGold", "#E2B04A", 0.25, metal=1.0)
    if style == "stripe_white":
        red = swirl_mat("Icon_OrnSwirlWhite", "#D7262F", "#FFF9F0", False)
    elif style == "stripe_gold":
        red = swirl_mat("Icon_OrnSwirlGold", "#B3101D", "#E3BD74", True)
    else:
        red = simple_mat("Icon_OrnRed", "#D7262F", 0.18, coat=1.0)
    c = Vector((0, 0, 0.55))  # 스노우볼 자리 (같은 조명을 받게)
    R = 1.0
    ball = revolve_mesh("Icon_Ball", [(R * math.sin(math.pi * k / 48), -R * math.cos(math.pi * k / 48)) for k in range(49)], 96, red)
    ball.location = c
    cap = revolve_mesh("Icon_Cap", [(0, 0.86), (0.3, 0.86), (0.33, 0.9), (0.33, 1.12), (0.3, 1.16), (0.12, 1.2), (0, 1.2)], 64, gold)
    cap.location = c
    # 꼭지의 세로 골 대신 가로 띠 두 줄로 금속 느낌
    bm = bmesh.new()
    bmesh.ops.create_circle(bm, segments=48, radius=0.14)
    ring_pts = [Vector((math.cos(2 * math.pi * k / 48) * 0.16, 0, 1.36 + math.sin(2 * math.pi * k / 48) * 0.16)) for k in range(48)]
    bm.free()
    bm = bmesh.new()
    prev = None
    first = None
    tube = 0.035
    for i, p in enumerate(ring_pts + [ring_pts[0]]):
        nxt = ring_pts[(i + 1) % 48]
        t = (nxt - p).normalized()
        n1 = Vector((0, 1, 0))
        n2 = t.cross(n1).normalized()
        ring = [bm.verts.new(p + n1 * math.cos(2 * math.pi * k / 12) * tube + n2 * math.sin(2 * math.pi * k / 12) * tube) for k in range(12)]
        if prev:
            for k in range(12):
                bm.faces.new((prev[k], prev[(k + 1) % 12], ring[(k + 1) % 12], ring[k])).smooth = True
        prev = ring
    loop_mesh = bpy.data.meshes.new("Icon_Loop")
    bm.to_mesh(loop_mesh)
    bm.free()
    loop_mesh.materials.append(gold)
    loop = bpy.data.objects.new("Icon_Loop", loop_mesh)
    loop.location = c
    scene.collection.objects.link(loop)
    # 앞면 하트 (도톰한 하트 윤곽을 겹겹이 쌓아 부풀림)
    bm = bmesh.new()
    outline = []
    for k in range(48):
        t = 2 * math.pi * k / 48
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        outline.append((x / 17 * 0.42, (z + 2) / 17 * 0.42))
    layers = []
    for i in range(1, 8):
        a = math.pi * i / 8
        s, y = math.sin(a) ** 0.6, -math.cos(a) * 0.07
        layers.append([bm.verts.new((x * s, y, z * s)) for x, z in outline])
    for a_, b_ in zip(layers, layers[1:]):
        for k in range(48):
            bm.faces.new((a_[k], a_[(k + 1) % 48], b_[(k + 1) % 48], b_[k])).smooth = True
    back, front = bm.verts.new((0, 0.07, 0)), bm.verts.new((0, -0.07, 0))
    for k in range(48):
        bm.faces.new((layers[0][(k + 1) % 48], layers[0][k], back)).smooth = True
        bm.faces.new((layers[-1][k], layers[-1][(k + 1) % 48], front)).smooth = True
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    heart_mesh = bpy.data.meshes.new("Icon_Heart")
    bm.to_mesh(heart_mesh)
    bm.free()
    heart_mesh.materials.append(gold)
    heart = bpy.data.objects.new("Icon_Heart", heart_mesh)
    heart.location = c + Vector((0, -1.035, 0.02))  # 공 표면 밖으로 (안으로 묻히면 가운데가 비어 보임)
    heart.rotation_euler = (math.radians(-8), 0, 0)
    scene.collection.objects.link(heart)
    parts = [ball, cap, loop, heart]
    if style != "heart":  # 줄무늬 공에는 하트를 달지 않음
        bpy.data.objects.remove(heart)
        bpy.data.meshes.remove(heart_mesh)
        parts = [ball, cap, loop]
    # 장면의 다른 물체는 모두 렌더에서 뺌 (화면에서 숨겨져 있어도 렌더에 잡히는 배경판 등까지). 오너먼트 자신은 빼지 않음
    keep = {o.name for o in parts}
    everything = [o.name for o in bpy.data.objects if o.type in ("MESH", "CURVE", "FONT") and o.name not in keep]
    return everything, parts, tuple(c + Vector((0, 0, 0.2))), (0.18, -1, 0.22), 3.1


DIR = r"C:\\Users\\user\\AppData\\Local\\Temp\\claude\\b41b368536fc6d0b\\3ef36ae1-a7c2-4b55-a3c7-9278e0cc28fa\\scratchpad"
ONLY = globals().get("ICON_ONLY")  # "snowglobe" · "ornament" 중 하나만 다시 렌더할 때
if ONLY in (None, "snowglobe"):
    render_to(DIR + r"\\icon_globe_raw.png", setup_snowglobe)
if ONLY in (None, "ornament"):
    render_to(DIR + r"\\icon_orn_" + globals().get("ICON_STYLE", "heart") + "_raw.png", setup_ornament)
print("rendered, dirty:", bpy.data.is_dirty)
