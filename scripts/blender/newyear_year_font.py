# 새해 스노우볼의 "2027" 글자를 Lilita One 글꼴로 다시 만듭니다. (이민정)
# Blender 에서 design/blender/newyear.blend 를 연 채로 실행합니다:
#   exec(open("scripts/blender/newyear_year_font.py", encoding="utf-8").read())
#
# - 글꼴: design/blender/fonts/LilitaOne-Regular.ttf (Google Fonts, SIL Open Font License, 같은 폴더의 LilitaOne-OFL.txt)
# - 만드는 방식은 원래 글자와 같습니다: 빨간 글자(Year_Red) 뒤에 조금 더 굵은 금테(Gold)를 깔아
#   일출 배경에서도 글자가 묻히지 않게 합니다. 금테는 빨간 글자보다 뒤로 BACK 만큼 밀려 있어서, 글자 뒷면은 전부 금박입니다.
# - 크기 · 자리는 원래 글자와 같게(같은 너비, 같은 가운데 높이) 맞춥니다.
# 원래 글자 모양은 파일 안의 Year2027_before 에 남겨 두고, 몇 번을 실행해도 같은 결과가 나옵니다.

import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
FONT = os.path.join(ROOT, "design", "blender", "fonts", "LilitaOne-Regular.ttf")
LAYERS = [(0.004, 0.022, "Year_Red"), (0.016, 0.012, "Gold")]  # (글자를 굵게 하는 정도, 두께, 재질): 빨간 글자, 그 뒤의 금테
BACK = 0.006  # 금테가 빨간 글자 뒷면보다 더 뒤로 나온 길이 (원래 글자와 같게)

year = bpy.data.objects["Year2027"]
if "Year2027_before" not in bpy.data.meshes:
    keep = year.data.copy()
    keep.name = "Year2027_before"
    keep.use_fake_user = True
before = bpy.data.meshes["Year2027_before"]
# 원래 글자의 너비와 가운데 높이 (물체 기준)
xs = [v.co.x for v in before.vertices]
zs = [v.co.z for v in before.vertices]
WIDTH = max(xs) - min(xs)
CENTER_Z = (max(zs) + min(zs)) / 2

font = bpy.data.fonts.load(FONT, check_existing=True)
curve = bpy.data.curves.new("Year2027_Text", "FONT")
curve.body = "2027"
curve.font = font
curve.align_x = "CENTER"
curve.align_y = "CENTER"
curve.size = 0.27
curve.bevel_depth = 0.006
curve.resolution_u = 3
text = bpy.data.objects.new("Year2027_Text", curve)
bpy.context.scene.collection.objects.link(text)

materials = [bpy.data.materials[name] for _, _, name in LAYERS]
bm = bmesh.new()
for index, (offset, depth, _) in enumerate(LAYERS):
    curve.offset = offset
    curve.extrude = depth
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(text.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    start = len(bm.faces)
    bm.from_mesh(mesh)
    bm.faces.ensure_lookup_table()
    for face in bm.faces[start:]:
        face.material_index = index
        face.smooth = False
    bpy.data.meshes.remove(mesh)
bpy.data.objects.remove(text)
bpy.data.curves.remove(curve)

# 글자는 XY 평면에 누워 있으므로 정면(-Y)을 보게 세우고, 원래 글자와 같은 너비 · 가운데 높이로
bmesh.ops.rotate(bm, verts=bm.verts[:], cent=(0, 0, 0), matrix=Matrix.Rotation(math.radians(90), 3, "X"))
xs = [v.co.x for v in bm.verts]
scale = WIDTH / (max(xs) - min(xs))
bmesh.ops.scale(bm, vec=(scale, scale, scale), verts=bm.verts[:])
xs = [v.co.x for v in bm.verts]
zs = [v.co.z for v in bm.verts]
bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector((-(max(xs) + min(xs)) / 2, 0, CENTER_Z - (max(zs) + min(zs)) / 2)))

# 금테 층을 뒤(+y)로 밀어, 빨간 글자 뒷면을 금박이 다 덮게 합니다
red_back = max(v.co.y for v in bm.verts if any(f.material_index == 0 for f in v.link_faces))
gold = [v for v in bm.verts if all(f.material_index == 1 for f in v.link_faces)]
bmesh.ops.translate(bm, verts=gold, vec=Vector((0, red_back + BACK - max(v.co.y for v in gold), 0)))

mesh = year.data
if [m.name for m in mesh.materials] != [m.name for m in materials]:
    mesh.materials.clear()
    for material in materials:
        mesh.materials.append(material)
bm.to_mesh(mesh)
bm.free()
mesh.update()
print(f"2027 글자: Lilita One (원래 너비 {WIDTH:.3f} 에 맞춤)")
