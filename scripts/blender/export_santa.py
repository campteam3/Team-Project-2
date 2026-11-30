# 크리스마스 스노우볼의 산타(Santa)를 웹용 파일 public/models/santa.glb 로 내보냅니다. (이민정, 2026-11-29)
# Blender 에서 design/blender/snowglobe.blend 를 연 채로, scripts/blender/santa.py 를 돌린 뒤 실행합니다:
#   exec(open("scripts/blender/export_santa.py", encoding="utf-8").read())
# 좌표는 스노우볼 모델(snowglobe.glb · props.glb)과 같아서 웹에서 옮기지 않고 그대로 놓입니다.
# 웹에서는 물체 이름 w_Santa, 재질 이름 W_Santa_... 로 읽습니다 (다른 모델과 같은 규칙). 원본 이름은 내보낸 뒤 되돌립니다.
# npm run build 때 scripts/compress-models.mjs 가 이 파일도 압축합니다.

import os

import bpy

ROOT = os.path.normpath(os.path.join(os.path.dirname(bpy.data.filepath), "..", ".."))
santa = bpy.data.objects["Santa"]
renamed = [(santa, santa.name)]
santa.name = "w_Santa"
for material in santa.data.materials:
    renamed.append((material, material.name))
    material.name = "W_" + material.name
try:
    bpy.ops.object.select_all(action="DESELECT")
    santa.select_set(True)
    bpy.context.view_layer.objects.active = santa
    bpy.ops.export_scene.gltf(
        filepath=os.path.join(ROOT, "public", "models", "santa.glb"),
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
print("santa export done")
