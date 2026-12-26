"""Build two Windows ANI resources. The system plays them at 30 fps."""
import math
import struct

FRAMES = 24
SIZES = (32, 40, 48, 64, 96)
PAPER, INK, GOLD = (250, 252, 252), (18, 16, 16), (22, 193, 255)  # BGR


def outlined(distance, radius, scale):
    """Opaque gold, then a dark keyline and white surround with smooth edges."""
    t = (distance - radius) * scale
    if t >= 2.0 * scale + 0.5:
        return b"\0\0\0\0"
    if t <= -0.5:
        return bytes((*GOLD, 255))
    if t < 0.5:
        a, b, f = GOLD, INK, t + 0.5
    elif t < scale - 0.5:
        return bytes((*INK, 255))
    elif t < scale + 0.5:
        a, b, f = INK, PAPER, t - scale + 0.5
    else:
        return bytes((*PAPER, round(255 * min(1, 2 * scale + 0.5 - t))))
    return bytes([round(x + (y - x) * f) for x, y in zip(a, b)] + [255])


def bitmap(size, frame, working):
    scale = size / 32
    angle = frame * math.tau / FRAMES
    length = math.tau * 0.71
    offset, radius, stroke, dot = (8.3, 4.0, 0.98, 3.8) if working else (0, 8.9, 1.42, 2.35)
    tips = [(math.cos(a) * radius, math.sin(a) * radius) for a in (angle, angle - length)]
    pitch = (size + 31) // 32 * 4
    mask = bytearray(pitch * size)
    rgba = bytearray()
    for row in range(size):  # DIB rows run from bottom to top.
        y = (size / 2 - row - 0.5) / scale
        for col in range(size):
            x = (col + 0.5 - size / 2) / scale
            r = math.hypot(x, y)
            dx, dy = x - offset, y + offset
            dist = abs(math.hypot(dx, dy) - radius)
            if dist < stroke + 2.5 and (angle - math.atan2(dy, dx)) % math.tau > length:
                dist = min(math.hypot(dx - tx, dy - ty) for tx, ty in tips)
            # Keep the hotspot and its dot fixed while the arc moves.
            color = outlined(r, dot, scale) if r - dot < dist - stroke else outlined(dist, stroke, scale)
            rgba.extend(color)
            if not color[3]:
                mask[row * pitch + col // 8] |= 0x80 >> (col % 8)
    header = struct.pack("<IiiHH6I", 40, size, size * 2, 1, 32, 0, len(rgba), 0, 0, 0, 0)
    return header + rgba + mask


def frame_data(index, working):
    directory = struct.pack("<HHH", 0, 2, len(SIZES))
    offset = len(directory) + 16 * len(SIZES)
    images = bytearray()
    for n in SIZES:
        dib = bitmap(n, index, working)
        directory += struct.pack("<4BHHII", n, n, 0, 0, n // 2, n // 2, len(dib), offset + len(images))
        images.extend(dib)
    return directory + images


def chunk(name, data):
    return name + struct.pack("<I", len(data)) + data + b"\0" * (len(data) % 2)


def animation(working):
    header = struct.pack("<9I", 36, FRAMES, FRAMES, 0, 0, 0, 0, 2, 1)
    frames = b"".join(chunk(b"icon", frame_data(i, working)) for i in range(FRAMES))
    return chunk(b"RIFF", b"ACON" + chunk(b"anih", header) + chunk(b"LIST", b"fram" + frames))
