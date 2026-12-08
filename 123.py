#!/usr/bin/env python3
"""
南投縣 115 學年度國小英語朗讀比賽｜Threads 直式操作解說短影音自動生成腳本（防卡死高速版）
- 修復修正：將 FFmpeg log 導向暫存檔（徹底解決 Windows 雙向 Pipe 緩衝區塞滿導致卡死的問題）
- 加速與進度：採用 veryfast 編碼（速度提升 3 倍）並即時顯示渲染百分比進度
- 輸出規格：1080 x 1920 (9:16 直式滿版)、30fps、H.264 MP4

執行方式（於南投專案根目錄 CMD 執行）：
    python make_threads_promo.py
"""

import asyncio
import math
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path

import edge_tts
from PIL import Image, ImageDraw, ImageFont

# =========================================================
# 1. 影片與分鏡腳本設定
# =========================================================
WIDTH = 1080
HEIGHT = 1920
FPS = 30
OUT_VIDEO = "nantou_threads_promo.mp4"

CN_VOICE = "zh-TW-HsiaoChenNeural"
CN_RATE = "+12%"
CN_PITCH = "+3Hz"

SCENES = [
    {
        "id": "scene1",
        "badge": "南投 115 英語朗讀比賽",
        "title_l1": "帶選手練習還在叫家長",
        "title_l2": "用手機錄音再找檔案？",
        "narration": "帶南投英語朗讀比賽，還在叫家長用手機錄音再找檔案嗎？",
        "images": ["story1_1.jpg", "story2_1.jpg", "story3_1.jpg"],
        "story_title": "1. The Little Wooden Bird",
        "scene_caption": "官方三篇故事・全套免費練習",
        "pad_sec": 0.35,
    },
    {
        "id": "scene2",
        "badge": "步驟 1｜外師生動示範",
        "title_l1": "比賽金牌級生動語調",
        "title_l2": "可切慢速＋逐句亮燈跟讀",
        "narration": "這個免費網頁，內建比賽級生動示範，還能慢速逐句跟讀！",
        "images": ["story1_2.jpg"],
        "story_title": "1. The Little Wooden Bird",
        "scene_caption": "第二幕：小木鳥唱出美妙歌聲",
        "pad_sec": 0.35,
    },
    {
        "id": "scene3",
        "badge": "步驟 2｜免下載 App 直接錄",
        "title_l1": "按下紅色按鈕直接開口唸",
        "title_l2": "錄完馬上回放自我檢查",
        "narration": "練熟了直接按紅色錄音鍵開口唸，還能馬上回放檢查！",
        "images": ["story3_3.jpg"],
        "story_title": "3. The Golden Key",
        "scene_caption": "第三幕：物歸原主・誠實好品格",
        "pad_sec": 0.35,
    },
    {
        "id": "scene4",
        "badge": "步驟 3｜老師最愛神功能",
        "title_l1": "綠色按鈕一鍵傳到 LINE",
        "title_l2": "交作業、批改發音超省時！",
        "narration": "最神的是按下綠色按鈕，錄音檔直接一鍵傳進 LINE 群組交作業！",
        "images": ["story3_3.jpg"],
        "story_title": "3. The Golden Key",
        "scene_caption": "第三幕：物歸原主・誠實好品格",
        "pad_sec": 0.55,
    },
]


# =========================================================
# 2. 工具函式：FFmpeg、字型與圖片載入
# =========================================================
def resolve_ffmpeg() -> str:
    sys_ffmpeg = shutil.which("ffmpeg")
    if sys_ffmpeg:
        return sys_ffmpeg
    try:
        import imageio_ffmpeg
        return imageio_ffmpeg.get_ffmpeg_exe()
    except ImportError:
        raise RuntimeError("找不到 ffmpeg，請執行 `pip install imageio-ffmpeg`。")


def load_font(size: int, bold: bool = True) -> ImageFont.FreeTypeFont:
    candidates = [
        "C:/Windows/Fonts/msjhbd.ttc" if bold else "C:/Windows/Fonts/msjh.ttc",
        "C:/Windows/Fonts/msjh.ttc",
        "C:/Windows/Fonts/kaiu.ttf",
        "/System/Library/Fonts/PingFang.ttc",
        "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    ]
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size=size)
            except Exception:
                continue
    return ImageFont.load_default()


def load_story_image(filename: str, target_w: int, target_h: int) -> Image.Image:
    search_paths = [Path("images") / filename, Path(filename)]
    for p in search_paths:
        if p.exists():
            img = Image.open(p).convert("RGB")
            src_ratio = img.width / img.height
            dst_ratio = target_w / target_h
            if src_ratio > dst_ratio:
                new_w = int(img.height * dst_ratio)
                left = (img.width - new_w) // 2
                img = img.crop((left, 0, left + new_w, img.height))
            else:
                new_h = int(img.width / dst_ratio)
                top = (img.height - new_h) // 2
                img = img.crop((0, top, img.width, top + new_h))
            return img.resize((target_w, target_h), Image.Resampling.LANCZOS)

    fallback = Image.new("RGB", (target_w, target_h), (239, 230, 213))
    d = ImageDraw.Draw(fallback)
    d.text((40, target_h // 2 - 20), f"Story Illustration: {filename}", fill=(60, 90, 68), font=load_font(32))
    return fallback


def get_audio_duration(ffmpeg_exe: str, audio_path: Path) -> float:
    proc = subprocess.run(
        [ffmpeg_exe, "-i", str(audio_path)],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.PIPE,
        text=True,
        encoding="utf-8",
        errors="ignore",
    )
    m = re.search(r"Duration:\s*(\d+):(\d+):(\d+\.\d+)", proc.stderr)
    if not m:
        return 3.2
    hrs, mins, secs = float(m.group(1)), float(m.group(2)), float(m.group(3))
    return hrs * 3600 + mins * 60 + secs


# =========================================================
# 3. 合成四段旁白語音並取得精準秒數
# =========================================================
async def build_voiceovers(tmp_dir: Path, ffmpeg_exe: str) -> tuple[list[float], Path]:
    durations = []
    padded_clips = []

    for idx, sc in enumerate(SCENES):
        raw_mp3 = tmp_dir / f"raw_{idx}.mp3"
        padded_wav = tmp_dir / f"pad_{idx}.wav"

        comm = edge_tts.Communicate(
            text=sc["narration"],
            voice=CN_VOICE,
            rate=CN_RATE,
            pitch=CN_PITCH,
        )
        await comm.save(str(raw_mp3))

        speech_sec = get_audio_duration(ffmpeg_exe, raw_mp3)
        total_sec = round(speech_sec + sc["pad_sec"], 2)
        durations.append(total_sec)

        subprocess.run(
            [
                ffmpeg_exe, "-y",
                "-i", str(raw_mp3),
                "-af", f"apad=pad_dur={sc['pad_sec']}",
                "-t", str(total_sec),
                "-ar", "44100", "-ac", "1",
                str(padded_wav),
            ],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            check=True,
        )
        padded_clips.append(padded_wav)

    concat_list = tmp_dir / "concat.txt"
    concat_list.write_text(
        "\n".join(f"file '{p.as_posix()}'" for p in padded_clips),
        encoding="utf-8",
    )
    full_audio = tmp_dir / "full_voice.wav"
    subprocess.run(
        [
            ffmpeg_exe, "-y",
            "-f", "concat", "-safe", "0",
            "-i", str(concat_list),
            "-c", "copy",
            str(full_audio),
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        check=True,
    )
    return durations, full_audio


# =========================================================
# 4. 逐幀繪製 1080x1920 高質感直式操作動畫
# =========================================================
def draw_centered_text(draw: ImageDraw.ImageDraw, y: int, text: str, font: ImageFont.FreeTypeFont, fill: tuple) -> None:
    bbox = draw.textbbox((0, 0), text, font=font)
    w = bbox[2] - bbox[0]
    draw.text(((WIDTH - w) // 2, y), text, font=font, fill=fill)


def draw_tap_indicator(draw: ImageDraw.ImageDraw, cx: int, cy: int, progress: float) -> None:
    pulse = 0.5 + 0.5 * math.sin(progress * math.pi * 4)
    r_outer = int(34 + pulse * 18)
    draw.ellipse((cx - r_outer, cy - r_outer, cx + r_outer, cy + r_outer), outline=(255, 255, 255), width=5)
    draw.ellipse((cx - 22, cy - 22, cx + 22, cy + 22), fill=(255, 255, 255), outline=(16, 42, 67), width=4)


def render_frame(
    scene_idx: int,
    local_t: float,
    scene_dur: float,
    global_t: float,
    total_dur: float,
    img_cache: dict[str, Image.Image],
    fonts: dict[str, ImageFont.FreeTypeFont],
) -> Image.Image:
    sc = SCENES[scene_idx]
    progress = min(1.0, max(0.0, local_t / max(0.01, scene_dur)))

    canvas = Image.new("RGB", (WIDTH, HEIGHT), (16, 42, 67))
    draw = ImageDraw.Draw(canvas)

    draw.rectangle((0, 0, WIDTH, 14), fill=(6, 199, 85) if scene_idx == 3 else (217, 119, 6))

    badge_bg = (6, 199, 85) if scene_idx == 3 else (184, 122, 61)
    badge_w = 500
    badge_x = (WIDTH - badge_w) // 2
    draw.rounded_rectangle((badge_x, 58, badge_x + badge_w, 124), radius=33, fill=badge_bg)
    draw_centered_text(draw, 70, sc["badge"], fonts["badge"], (255, 255, 255))

    draw_centered_text(draw, 148, sc["title_l1"], fonts["h1"], (255, 255, 255))
    h2_color = (134, 239, 172) if scene_idx == 3 else (253, 224, 71)
    draw_centered_text(draw, 226, sc["title_l2"], fonts["h1"], h2_color)

    px1, py1, px2, py2 = 100, 330, 980, 1685
    draw.rounded_rectangle((px1 - 12, py1 - 12, px2 + 12, py2 + 12), radius=56, fill=(51, 78, 104))
    draw.rounded_rectangle((px1, py1, px2, py2), radius=46, fill=(250, 246, 238))

    draw.rounded_rectangle((px1 + 16, py1 + 16, px2 - 16, py1 + 104), radius=28, fill=(36, 59, 83))
    draw_centered_text(draw, py1 + 40, "南投縣 115 國小英語朗讀比賽｜互動教練", fonts["app_bar"], (255, 255, 255))

    draw.text((px1 + 36, py1 + 124), sc["story_title"], font=fonts["story_title"], fill=(16, 42, 67))
    slow_active = (scene_idx == 1)
    draw.rounded_rectangle(
        (px2 - 230, py1 + 120, px2 - 32, py1 + 166),
        radius=18,
        fill=(47, 111, 78) if slow_active else (226, 232, 240),
    )
    draw.text(
        (px2 - 210, py1 + 128),
        "0.75x 慢速跟讀",
        font=fonts["small_bold"],
        fill=(255, 255, 255) if slow_active else (71, 85, 105),
    )

    ix1, iy1 = px1 + 32, py1 + 184
    iw, ih = 816, 459
    imgs = sc["images"]
    img_idx = min(len(imgs) - 1, int(progress * len(imgs)))
    cur_img = img_cache[imgs[img_idx]]
    canvas.paste(cur_img, (ix1, iy1))
    draw.rectangle((ix1, iy1, ix1 + iw, iy1 + ih), outline=(203, 213, 225), width=3)

    draw.rectangle((ix1, iy1 + ih, ix1 + iw, iy1 + ih + 54), fill=(241, 245, 249))
    draw.text((ix1 + 20, iy1 + ih + 12), sc["scene_caption"], font=fonts["caption"], fill=(51, 65, 85))

    tx1, ty1 = px1 + 32, iy1 + ih + 72
    tx2, ty2 = px2 - 32, ty1 + 230
    draw.rounded_rectangle((tx1, ty1, tx2, ty2), radius=20, fill=(255, 255, 255), outline=(217, 226, 236), width=3)

    if scene_idx in (0, 1):
        lines = [
            "Lily took the bird home and put it on her desk.",
            "The next morning, she heard a beautiful song.",
            "The little wooden bird could sing!",
        ]
        highlight_idx = int((progress * 3)) % 3 if scene_idx == 1 else -1
    else:
        lines = [
            "Oliver gave the box back to the turtle.",
            "The turtle thanked Oliver and gave him a bell.",
            "Always be honest and help a new friend!",
        ]
        highlight_idx = -1

    for li, line_txt in enumerate(lines):
        ly = ty1 + 24 + li * 66
        if li == highlight_idx:
            draw.rounded_rectangle((tx1 + 16, ly - 6, tx2 - 16, ly + 46), radius=12, fill=(254, 240, 138))
        draw.text((tx1 + 26, ly), line_txt, font=fonts["en_text"], fill=(15, 23, 42))

    by1 = ty2 + 22
    by2 = by1 + 74
    play_color = (35, 86, 60) if scene_idx == 1 else (47, 111, 78)
    draw.rounded_rectangle((tx1, by1, tx1 + 395, by2), radius=18, fill=play_color)
    draw.text((tx1 + 92, by1 + 18), "▶ 播放本幕示範", font=fonts["btn"], fill=(255, 255, 255))

    draw.rounded_rectangle((tx1 + 415, by1, tx2, by2), radius=18, fill=(184, 122, 61))
    draw.text((tx1 + 505, by1 + 18), "▶ 全篇三幕連播", font=fonts["btn"], fill=(255, 255, 255))

    ry1 = by2 + 24
    ry2 = py2 - 28
    draw.rounded_rectangle((tx1, ry1, tx2, ry2), radius=24, fill=(255, 255, 255), outline=(203, 213, 225), width=3)
    draw.text((tx1 + 24, ry1 + 20), "自我朗讀錄音與一鍵交作業", font=fonts["rec_title"], fill=(16, 42, 67))

    wave_y = ry1 + 98
    for wi in range(28):
        wx = tx1 + 32 + wi * 27
        if scene_idx == 2:
            amp = int(10 + 26 * abs(math.sin(global_t * 14 + wi * 0.55)))
            bar_col = (220, 38, 38)
        else:
            amp = 8
            bar_col = (203, 213, 225)
        draw.rounded_rectangle((wx, wave_y - amp, wx + 14, wave_y + amp), radius=7, fill=bar_col)

    ab1 = ry2 - 104
    ab2 = ry2 - 22
    rec_active = (scene_idx == 2)
    draw.rounded_rectangle(
        (tx1 + 20, ab1, tx1 + 375, ab2),
        radius=20,
        fill=(220, 38, 38) if rec_active else (185, 28, 28),
    )
    rec_label = "● 正在錄音中..." if rec_active else "● 開始錄音"
    draw.text((tx1 + 95, ab1 + 22), rec_label, font=fonts["btn"], fill=(255, 255, 255))

    line_active = (scene_idx == 3)
    draw.rounded_rectangle(
        (tx1 + 395, ab1, tx2 - 20, ab2),
        radius=20,
        fill=(6, 199, 85) if line_active else (22, 163, 74),
    )
    draw.text((tx1 + 448, ab1 + 22), "傳送錄音到 LINE", font=fonts["btn"], fill=(255, 255, 255))

    if scene_idx == 1:
        draw_tap_indicator(draw, tx1 + 200, (by1 + by2) // 2, progress)
    elif scene_idx == 2:
        draw_tap_indicator(draw, tx1 + 195, (ab1 + ab2) // 2, progress)
    elif scene_idx == 3:
        draw_tap_indicator(draw, tx1 + 595, (ab1 + ab2) // 2, progress)
        if progress > 0.25:
            mx1, my1, mx2, my2 = px1 + 85, py1 + 540, px2 - 85, py1 + 880
            draw.rounded_rectangle((mx1 - 8, my1 - 8, mx2 + 8, my2 + 8), radius=34, fill=(6, 199, 85))
            draw.rounded_rectangle((mx1, my1, mx2, my2), radius=28, fill=(255, 255, 255))
            draw.rounded_rectangle((WIDTH // 2 - 58, my1 + 34, WIDTH // 2 + 58, my1 + 132), radius=28, fill=(6, 199, 85))
            draw_centered_text(draw, my1 + 60, "LINE", fonts["line_logo"], (255, 255, 255))
            draw_centered_text(draw, my1 + 162, "錄音檔已一鍵傳送給老師！", fonts["modal_h1"], (16, 42, 67))
            draw_centered_text(draw, my1 + 228, "免找檔案・家長孩子都會用", fonts["modal_sub"], (71, 85, 105))

    draw_centered_text(draw, 1730, "免下載 App・手機電腦點開就能練（連結在留言區）", fonts["cta"], (226, 232, 240))
    bar_x1, bar_x2 = 140, WIDTH - 140
    draw.rounded_rectangle((bar_x1, 1805, bar_x2, 1823), radius=9, fill=(51, 78, 104))
    fill_w = int((bar_x2 - bar_x1) * min(1.0, global_t / max(0.01, total_dur)))
    if fill_w > 12:
        draw.rounded_rectangle((bar_x1, 1805, bar_x1 + fill_w, 1823), radius=9, fill=(6, 199, 85))

    return canvas


# =========================================================
# 5. 主流程：生成語音＋無卡死管道直出 MP4
# =========================================================
async def main() -> None:
    ffmpeg_exe = resolve_ffmpeg()
    print("🎬 開始自動生成 Threads 直式操作解說短影音（防卡死高速版）...", flush=True)

    fonts = {
        "badge": load_font(34, bold=True),
        "h1": load_font(56, bold=True),
        "app_bar": load_font(30, bold=True),
        "story_title": load_font(30, bold=True),
        "small_bold": load_font(22, bold=True),
        "caption": load_font(24, bold=False),
        "en_text": load_font(27, bold=True),
        "btn": load_font(30, bold=True),
        "rec_title": load_font(28, bold=True),
        "line_logo": load_font(36, bold=True),
        "modal_h1": load_font(38, bold=True),
        "modal_sub": load_font(28, bold=False),
        "cta": load_font(32, bold=True),
    }

    img_cache: dict[str, Image.Image] = {}
    for sc in SCENES:
        for fn in sc["images"]:
            if fn not in img_cache:
                img_cache[fn] = load_story_image(fn, 816, 459)

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        print("🎙️ [1/2] 正在合成四段台灣女聲活力解說旁白...", flush=True)
        durations, full_audio = await build_voiceovers(tmp_dir, ffmpeg_exe)
        total_dur = sum(durations)
        scene_frame_counts = [int(round(d * FPS)) for d in durations]
        total_frames = sum(scene_frame_counts)
        print(f"      ✅ 語音合成完成，影片總長度：{total_dur:.2f} 秒（共 {total_frames} 幀）", flush=True)

        print(f"🎞️ [2/2] 正在渲染並壓製 {OUT_VIDEO}...", flush=True)
        ffmpeg_log = tmp_dir / "ffmpeg_encode.log"
        cmd = [
            ffmpeg_exe, "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{WIDTH}x{HEIGHT}",
            "-pix_fmt", "rgb24",
            "-r", str(FPS),
            "-i", "pipe:0",
            "-i", str(full_audio),
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "21",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "192k",
            "-shortest",
            OUT_VIDEO,
        ]

        with open(ffmpeg_log, "w", encoding="utf-8", errors="ignore") as log_f:
            proc = subprocess.Popen(
                cmd,
                stdin=subprocess.PIPE,
                stdout=subprocess.DEVNULL,
                stderr=log_f,
            )

            global_frame = 0
            for s_idx, (s_dur, num_frames) in enumerate(zip(durations, scene_frame_counts)):
                for f in range(num_frames):
                    local_t = f / FPS
                    global_t = global_frame / FPS
                    frame_img = render_frame(s_idx, local_t, s_dur, global_t, total_dur, img_cache, fonts)
                    proc.stdin.write(frame_img.tobytes())
                    global_frame += 1

                    if global_frame % 60 == 0 or global_frame == total_frames:
                        pct = int(global_frame * 100 / total_frames)
                        print(f"      渲染進度：{pct}% ({global_frame}/{total_frames} 幀)", flush=True)

            proc.stdin.close()
            proc.wait()

        if proc.returncode != 0:
            err_text = ffmpeg_log.read_text(encoding="utf-8", errors="ignore")
            raise RuntimeError(f"FFmpeg 影片封裝失敗：\n{err_text[-1500:]}")

    print(f"🎉 短影音製作完成！已儲存為：{Path(OUT_VIDEO).resolve()}", flush=True)


if __name__ == "__main__":
    asyncio.run(main())
