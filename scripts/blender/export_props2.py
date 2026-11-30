# 크리스마스 스노우볼의 산타 우체통(Mailbox) · 선물 실은 썰매(Sleigh)를 웹용 파일 public/models/props2.glb 로 내보냅니다. (이민정, 2026-11-29)
# Blender 에서 design/blender/snowglobe.blend 를 연 채로, scripts/blender/christmas_props2.py 를 돌린 뒤 실행합니다:
#   exec(open("scripts/blender/export_props2.py", encoding="utf-8").read())
# 좌표는 스노우볼 모델(snowglobe.glb · props.glb)과 같아서 웹에서 옮기지 않고 그대로 놓입니다 (비켜 간 자리는 웹에서 돌려 놓음).
# 웹에서는 물체 이름 w_Mailbox · w_Sleigh, 재질 이름 W_... 로 읽습니다. 원본 이름은 내보낸 뒤 되돌립니다.
# npm run build 때 scripts/compress-models.mjs 가 이 파일도 압축합니다.

import os

import bpy

ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
objects = [bpy.data.objects["Mailbox"], bpy.data.objects["Sleigh"]]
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
        obj.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(ROOT, "public", "models", "props2.glb"),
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
print("props2 export done")
