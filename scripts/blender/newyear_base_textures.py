# 새해 스노우볼 받침대(한옥 기단)에 입히는 그림 두 장을 만듭니다. (이민정)
# 저장소 맨 위 폴더에서 실행합니다 (Pillow 필요):  python scripts/blender/newyear_base_textures.py
#   design/blender/textures/newyear_stone.jpg  화강석 벽: 네모난 돌을 밝은 줄눈 사이로 엇갈려 쌓은 결
#   design/blender/textures/newyear_brick.jpg  벽돌 띠: 기와 바로 아래 회색 벽돌 3줄
#   design/blender/textures/newyear_eave_mak.png  기와 끝 막새 문양: 왼쪽 반은 둥근 수막새, 오른쪽 반은 반달 암막새
# (고궁 담장처럼 기와 아래 벽돌, 그 아래 화강석. 벽 그림은 가로로 이어 붙여도 끊기지 않음)
# 그다음 Blender 에서 scripts/blender/newyear_base.py 를 실행합니다.

import math
import os
import random

from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(ROOT, "design", "blender", "textures")
os.makedirs(OUT, exist_ok=True)
rng = random.Random(2027)


def granite(width=2048, height=512, rows=5):
    """화강석 벽: 거의 네모난 돌을 밝은 줄눈 사이로 엇갈려 쌓습니다 (줄마다 반 칸씩 밀림). 가로로 이어 붙여도 끊기지 않습니다"""
    mortar_color = (214, 204, 186)
    img = Image.new("RGB", (width, height), mortar_color)
    draw = ImageDraw.Draw(img)
    row_h = height / rows
    per_row = 16  # 한 줄의 돌 수 (그림 한 장에)
    w = width / per_row
    gap = 9  # 줄눈 두께
    for r in range(rows):
        y0, y1 = r * row_h, (r + 1) * row_h
        shift = w / 2 if r % 2 else 0
        for i in range(-1, per_row + 1):
            x0 = i * w + shift
            base = rng.uniform(150, 176)
            tint = (int(base + rng.uniform(0, 6)), int(base - rng.uniform(0, 4)), int(base - rng.uniform(4, 12)))
            draw.rounded_rectangle([x0 + gap / 2, y0 + gap / 2, x0 + w - gap / 2, y1 - gap / 2], radius=4, fill=tint)
            # 돌 아랫면 그늘 · 윗면 빛 (조금 도드라져 보이게)
            draw.line([x0 + gap, y1 - gap / 2 - 3, x0 + w - gap, y1 - gap / 2 - 3], fill=tuple(int(c * 0.8) for c in tint), width=4)
            draw.line([x0 + gap, y0 + gap / 2 + 2, x0 + w - gap, y0 + gap / 2 + 2], fill=tuple(min(255, c + 16) for c in tint), width=2)
    # 화강석 알갱이: 검은 점 · 흰 점이 촘촘히
    px = img.load()
    for _ in range(width * height // 3):
        x, y = rng.randrange(width), rng.randrange(height)
        c = px[x, y]
        if c == mortar_color:
            continue
        d = rng.choice((-60, -38, -20, 18, 34))
        px[x, y] = tuple(max(0, min(255, v + d)) for v in c)
    return img.filter(ImageFilter.GaussianBlur(0.5))


def brick(width=2048, height=160, rows=3):
    """회색 벽돌 띠: 보랏빛이 살짝 도는 회색 벽돌을 두꺼운 밝은 줄눈 사이로 엇갈려 쌓습니다 (고궁 담장 사진처럼). 가로로 이어 붙여도 끊기지 않습니다"""
    mortar_color = (228, 220, 202)
    img = Image.new("RGB", (width, height), mortar_color)
    draw = ImageDraw.Draw(img)
    top = 16  # 맨 위 짙은 띠 (기와 바로 아래)
    draw.rectangle([0, 0, width, top], fill=mortar_color)
    row_h = (height - top) / rows
    per_row = 14
    w = width / per_row
    gap = 12
    for r in range(rows):
        y0, y1 = top + r * row_h, top + (r + 1) * row_h
        shift = w / 2 if r % 2 else 0
        for i in range(-1, per_row + 1):
            x0 = i * w + shift
            tone = rng.uniform(-14, 14)
            tint = (int(150 + tone), int(132 + tone), int(130 + tone))
            draw.rectangle([x0 + gap / 2, y0 + gap / 2, x0 + w - gap / 2, y1 - gap / 2], fill=tint)
    px = img.load()
    for _ in range(width * height // 8):
        x, y = rng.randrange(width), rng.randrange(height)
        c = px[x, y]
        if c == mortar_color:
            continue
        d = rng.choice((-18, -10, 10))
        px[x, y] = tuple(max(0, min(255, v + d)) for v in c)
    return img.filter(ImageFilter.GaussianBlur(0.5))


# 막새 문양 (scripts/blender/newyear_eave.py 의 UV 와 맞춤): 기와와 같은 먹색, 돋은 곳은 밝고 파인 곳은 어둡게
MAK_BASE = (58, 62, 74)
MAK_RAISED = (104, 110, 126)
MAK_SHADOW = (36, 39, 48)
PLATE_HALF, PLATE_TOP, PLATE_MID, PLATE_DROP = 0.06, -0.012, -0.03, 0.04  # newyear_eave.py 와 같게


def raised(draw, shape, fn, offset=4):
    """돋을새김: 오른쪽 아래로 그늘을 먼저 그리고 그 위에 밝은 면"""
    fn(draw, shape, MAK_SHADOW, offset)
    fn(draw, shape, MAK_RAISED, 0)


def mak(size=512):
    img = Image.new("RGB", (size * 2, size), MAK_BASE)
    draw = ImageDraw.Draw(img)
    c = size / 2
    R = size / 2

    def ring(d, r, color, o):
        r0, r1 = r
        d.ellipse([c - R * r1 + o, c - R * r1 + o, c + R * r1 + o, c + R * r1 + o], fill=color)
        d.ellipse([c - R * r0 + o, c - R * r0 + o, c + R * r0 + o, c + R * r0 + o], fill=MAK_BASE)

    def bar(d, box, color, o):
        x0, y0, x1, y1 = box
        d.rectangle([c + R * x0 + o, c + R * y0 + o, c + R * x1 + o, c + R * y1 + o], fill=color)

    # 수막새 (왼쪽 반): 바깥 테, 안쪽 가는 테, 가운데 수(壽) 자를 단순하게 줄인 무늬
    raised(draw, (0.8, 0.98), ring)
    raised(draw, (0.6, 0.67), ring, 3)
    for y in (-0.36, 0.0, 0.36):
        raised(draw, (-0.4, y - 0.06, 0.4, y + 0.06), bar, 3)
    raised(draw, (-0.06, -0.48, 0.06, 0.48), bar, 3)
    for x in (-0.4, 0.34):
        raised(draw, (x, -0.36, x + 0.06, -0.18), bar, 3)
        raised(draw, (x, 0.18, x + 0.06, 0.36), bar, 3)

    # 암막새 (오른쪽 반): 반달 판의 둘레를 따라 돋은 테, 가운데 둥근 꽃 하나와 양옆으로 뻗는 덩굴 선
    def plate_point(px, pz):
        u = 0.5 + 0.5 * px / PLATE_HALF
        v = (pz - (PLATE_MID - PLATE_DROP)) / (PLATE_TOP - (PLATE_MID - PLATE_DROP))
        return (size + u * size, (1 - v) * size)

    def outline(shrink):
        top = PLATE_TOP - shrink * 0.6
        pts = [(-PLATE_HALF + shrink, top), (PLATE_HALF - shrink, top)]
        for i in range(25):
            t = -math.pi * i / 24
            pts.append(((PLATE_HALF - shrink) * math.cos(t), PLATE_MID + (PLATE_DROP - shrink) * math.sin(t)))
        return [plate_point(x, z) for x, z in pts]

    draw.polygon([(x + 3, y + 3) for x, y in outline(0.0)], fill=MAK_SHADOW)
    draw.polygon(outline(0.0), fill=MAK_RAISED)
    draw.polygon(outline(0.0055), fill=MAK_BASE)
    cx, cy = plate_point(0, PLATE_MID - 0.012)
    r = size * 0.1
    for color, o in ((MAK_SHADOW, 3), (MAK_RAISED, 0)):
        draw.ellipse([cx - r + o, cy - r + o, cx + r + o, cy + r + o], fill=color)
        for side in (-1, 1):
            draw.arc([cx + side * size * 0.06 - size * 0.18 + o, cy - size * 0.2 + o, cx + side * size * 0.06 + size * 0.18 + o, cy + size * 0.12 + o],
                     start=20 if side > 0 else 110, end=70 if side > 0 else 160, fill=color, width=int(size * 0.035))
    draw.ellipse([cx - r * 0.45, cy - r * 0.45, cx + r * 0.45, cy + r * 0.45], fill=MAK_BASE)
    return img.filter(ImageFilter.GaussianBlur(1.2))


# 웹 모델 용량을 줄이려고 벽 그림은 JPG 로 저장합니다 (화강석 알갱이가 PNG 로는 1MB 가 넘음)
granite().resize((1024, 256), Image.LANCZOS).save(os.path.join(OUT, "newyear_stone.jpg"), quality=82)
brick().resize((1024, 80), Image.LANCZOS).save(os.path.join(OUT, "newyear_brick.jpg"), quality=85)
mak().save(os.path.join(OUT, "newyear_eave_mak.png"))
print("받침대 그림:", OUT)
