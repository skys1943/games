"""標題主視覺：把原圖往左、往上補暗部，另外抽出火光與手上金光兩張發光層。
用法：python tools/title_art.py <原圖 png> <輸出資料夾>（需要 pillow、numpy）
輸出 title.webp、title-fire.webp、title-gold.webp；三張比例相同，疊在一起剛好對齊。"""
import sys
import numpy as np
from PIL import Image

LEFT, TOP, RIGHT = 350, 146, 90  # 左邊補、上面補、右邊裁（像素）
src = Image.open(sys.argv[1]).convert('RGB')
out = sys.argv[2]
W0, H0 = src.size
a = np.asarray(src).astype(np.float32)
rng = np.random.default_rng(7)


def blur(arr, r):
    """高斯模糊；邊緣往外複製，免得變暗。Pillow 的模糊不吃浮點數，所以自己算。"""
    p = int(r * 3)
    k = np.exp(-0.5 * (np.arange(-p, p + 1) / r) ** 2)
    k = (k / k.sum()).astype(np.float32)
    for axis in (0, 1):
        b = np.pad(arr, [(p, p) if i == axis else (0, 0) for i in range(3)], "edge")
        n = 2 ** int(np.ceil(np.log2(b.shape[axis] + 2 * p)))  # 2 的次方，FFT 最快
        shape = [-1 if i == axis else 1 for i in range(3)]
        f = np.fft.irfft(np.fft.rfft(b, n, axis) * np.fft.rfft(k, n).reshape(shape), n, axis)
        arr = np.take(f, range(2 * p, 2 * p + arr.shape[axis]), axis).astype(np.float32)
    return arr


# 上方：每一欄取附近背景的中位數往上延伸（中位數會略過王冠碎片），再加淡淡的煙
row = a[:8].mean(0)
wide = np.pad(row, ((60, 60), (0, 0)), 'edge')
back = np.stack([np.median(wide[i:i + 121], 0) for i in range(W0)])
back = blur(np.repeat(back[None], 3, 0), 24)[:1]


def smoke(h, w):
    n = sum(blur(rng.normal(0, 1, (h, w, 1)).astype(np.float32), r) * r * amp for r, amp in ((60, 1.0), (24, 0.6), (9, 0.3)))
    return n[..., :1] / n.std()


# 接縫往下漸層混進原圖；碎片本身（跟背景差很多的像素）保留
FADE = 70
sky = back * (1 + 0.13 * smoke(TOP + FADE, W0))  # 煙一路延伸到漸層裡，接縫才不會有一條線
head = a[:FADE]
shard = (np.abs(head - back).max(-1, keepdims=True) > 26).astype(np.float32).repeat(3, 2)
shard = np.clip(blur(shard, 2.5) * 2.5, 0, 1)
in_crown = np.clip(np.minimum(np.arange(W0) - 990, 1420 - np.arange(W0)) / 40, 0, 1)[None, :, None]
ramp = np.linspace(1, 0, FADE)[:, None, None] ** 1.5
t = ramp * (1 - shard * in_crown)
a[:FADE] = head * (1 - t) + sky[TOP:] * t
full = np.concatenate([sky[:TOP], a])
# 左邊：鏡射後大幅模糊，往外漸暗
side = blur(full[:, :LEFT][:, ::-1], 26)
full = np.concatenate([side, full], 1)[:, :LEFT + W0 - RIGHT]
H, W = full.shape[:2]
# 左邊接縫：在附近混入模糊版
soft = blur(full, 14)
xs, ys = np.arange(W)[None, :, None], np.arange(H)[:, None, None]
m = np.clip(1 - np.abs(xs - LEFT) / 90, 0, 1)
full = full * (1 - m) + soft * m
# 暗角：左與上漸暗
full *= 0.35 + 0.65 * np.clip(xs / (LEFT * 1.5), 0, 1)
v = np.clip(ys / (TOP * 1.9), 0, 1)
full *= 0.3 + 0.7 * v * v * (3 - 2 * v)
pad = (xs < LEFT) | (ys < TOP)
full += pad * rng.normal(0, 2.2, (H, W, 1))
full = np.clip(full, 0, 255)
print(W, H)
Image.fromarray(full.astype(np.uint8)).save(f'{out}/title.webp', quality=86, method=6)

# 發光層：只留又亮又暖的像素，縮小後模糊，用 screen 疊上去閃
r, g, b = full[..., 0], full[..., 1], full[..., 2]
warm = np.clip((r - 120) / 110, 0, 1) * np.clip((r - b - 60) / 80, 0, 1)
ox, oy = np.arange(W)[None] - LEFT, np.arange(H)[:, None] - TOP


def box(x, y, rx, ry):
    return np.clip(1.6 - 1.6 * np.sqrt(((ox - x) / rx) ** 2 + ((oy - y) / ry) ** 2), 0, 1)


gold = np.maximum.reduce([box(1420, 660, 190, 230), box(1180, 235, 75, 110), box(1240, 135, 70, 40)])
bell = ((ox > 700) & (ox < 1060) & (oy < 330))
body = box(1130, 560, 330, 520)
fire = np.clip(1 - gold * 1.5, 0, 1) * (1 - bell * 0.8) * (1 - body * 0.8)
for name, mask in (('gold', gold), ('fire', fire)):
    lay = full * (warm * mask)[..., None]
    lay = np.clip(lay * 0.5 + blur(lay, 16) * 1.3, 0, 255).astype(np.uint8)
    Image.fromarray(lay).resize((W // 3, H // 3), Image.LANCZOS).save(f'{out}/title-{name}.webp', quality=80, method=6)
