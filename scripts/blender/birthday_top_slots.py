# 생일 케이크 윗면의 토핑 자리를 다시 만듭니다. (이민정)
# Blender 에서 design/blender/birthdayglobe.blend 를 연 채로 실행한 뒤 export_birthday.py 로 내보냅니다:
#   exec(open("scripts/blender/birthday_top_slots.py", encoding="utf-8").read())
#
# - 가장자리(edge): 케이크 가장자리를 빙 두르는 크림 자리 EDGE_COUNT 개. 크림이 케이크를 한 바퀴 두른 것처럼 놓입니다.
# - 안쪽(inner): 그 안쪽 두 줄의 사탕 · 별 젤리 자리. 초와 겹치는 자리는 뺍니다.
#   줄마다 각도를 반 칸씩 엇갈려, 어떤 순서로 올려도 한곳에 뭉치지 않게 고르게 퍼집니다.
# 자리 높이는 케이크 윗면(Cake_Icing · Cake_Body)에 위에서 쏜 광선이 닿는 곳입니다.
# 결과는 장면의 birthday_slots["top"] 에 저장됩니다 (옆면 side · 바닥 floor 자리는 그대로).

import json
import math

import bpy
from mathutils import Vector

EDGE_R = 0.565  # 크림 자리의 반지름 (케이크 윗면 가장자리 바로 안쪽)
EDGE_COUNT = 20
INNER = [(0.44, 14), (0.315, 9)]  # 안쪽 줄: (반지름, 자리 수). 줄 사이 · 자리 사이를 토핑 하나보다 넓게 두어 겹치지 않게
CANDLE_CLEAR = 0.1  # 초에서 이만큼 떨어진 자리만 씁니다

scene = bpy.context.scene
data = json.loads(scene["birthday_slots"])
candles = [(x, y) for x, y, _ in json.loads(scene["flame_points"])]
depsgraph = bpy.context.evaluated_depsgraph_get()
cake = [bpy.data.objects[name] for name in ("Cake_Icing", "Cake_Body")]


def surface(x, y):
    """(x, y) 에서 케이크 윗면의 높이"""
    top = None
    for obj in cake:
        inverse = obj.matrix_world.inverted()
        hit, at, _, _ = obj.evaluated_get(depsgraph).ray_cast(inverse @ Vector((x, y, 3.0)), (inverse.to_3x3() @ Vector((0, 0, -1))).normalized())
        if hit:
            z = (obj.matrix_world @ at).z
            top = z if top is None else max(top, z)
    return top


def ring(radius, count, offset, kind):
    items = []
    for i in range(count):
        a = 2 * math.pi * (i + offset) / count - math.pi / 2  # i = 0 이 정면(명판 쪽, -y)
        x, y = radius * math.cos(a), radius * math.sin(a)
        if min(math.hypot(x - cx, y - cy) for cx, cy in candles) < CANDLE_CLEAR:
            continue
        z = surface(x, y)
        if z is None:
            continue
        # 토핑마다 조금씩 다른 방향을 보게 (정해진 값이라 실행할 때마다 같음)
        yaw = (i * 2.399 + radius * 7) % (2 * math.pi)
        items.append({"kind": "top", "ring": kind, "pos": [x, y, z - 0.003], "yaw": yaw})
    return items


top = ring(EDGE_R, EDGE_COUNT, 0, "edge")
for n, (radius, count) in enumerate(INNER):
    top += ring(radius, count, 0.5 * ((n + 1) % 2), "inner")
data["top"] = top
scene["birthday_slots"] = json.dumps(data)
print("케이크 윗면 자리:", sum(i["ring"] == "edge" for i in top), "가장자리,", sum(i["ring"] == "inner" for i in top), "안쪽")
