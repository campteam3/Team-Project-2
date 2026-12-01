# 새해 스노우볼의 꾸미기 소품(소나무 · 한과 · 청사초롱 줄 · 복주머니 · 복조리 줄 · 제기 · 팽이)을 웹용 파일
# public/models/newyear-props.glb 로 내보냅니다. (이민정, 2026-11-30)
# Blender 에서 design/blender/newyear.blend 를 연 채로, scripts/blender/newyear_props2.py 를 돌린 뒤 실행합니다:
#   exec(open("scripts/blender/export_newyear_props2.py", encoding="utf-8").read())
# 좌표는 새해 스노우볼 모델(newyear.glb)과 같아서 웹에서 옮기지 않고 그대로 놓입니다.
# 웹에서는 물체 이름 w_Pine... · w_Hangwa · w_Lantern · w_BokjoriHang · w_JegiPaengi, 재질 이름 W_... 로 읽습니다. 원본 이름은 내보낸 뒤 되돌립니다.
# npm run build 때 scripts/compress-models.mjs 가 이 파일도 압축합니다.

import os

import bpy

ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
NAMES = ["Pine", "Pine_Needles", "Pine_Snow", "Pine_Magpie", "Hangwa", "Lantern", "BokjoriHang", "JegiPaengi"]
objects = [bpy.data.objects[name] for name in NAMES]
renamed = []
seen = set()
for obj in objects:
    renamed.append((obj, obj.name))
    obj.name = "w_" + obj.name
    for material in obj.data.materials:
        if material and material.name not in seen:
            renamed.append((material, material.name))
            material.name = "W_" + material.name
            seen.add(material.name)
try:
    bpy.ops.object.select_all(action="DESELECT")
    for obj in objects:
        obj.hide_set(False)
        obj.hide_viewport = False
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(ROOT, "public", "models", "newyear-props.glb"),
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_yup=True,
        export_cameras=False,
        export_lights=False,
        export_extras=False,
        export_animations=False,
    )
finally:
    for thing, name in renamed:
        thing.name = name
print("newyear-props export done")
