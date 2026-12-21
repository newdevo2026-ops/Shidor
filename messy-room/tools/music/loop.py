"""Turns a finished track (a WAV from Suno) into a seamless game loop.

    python3 tools/music/loop.py <in.wav> <out-name> [--a SEC --b SEC]

It looks for two moments, A (after the intro) and B (before the ending), where the music is
the same (same chord, instruments and place in the beat), at least half the track apart.
The file it writes is: the intro (start..A), then A..B, where the last 1.5 s cross-fade from
the music before B into the music before A. Playing from 0 and looping A..B therefore never
jumps. Loudness is evened out to -19 LUFS, and the result goes to assets/sound/<out-name>.mp3.
It prints the loop points the game needs (TUNES in index.html). Needs numpy and ffmpeg.
"""
import json, subprocess, sys, tempfile, os, wave
import numpy as np

HOP = 1024          # analysis step at 48 kHz, about 21 ms
CF = 1.5            # cross-fade length, seconds
TARGET = -19.0      # LUFS


def read(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', path, '-f', 's16le', '-ac', '2', '-ar', '48000', '-'],
                         capture_output=True, check=True).stdout
    return 48000, np.frombuffer(raw, dtype=np.int16).reshape(-1, 2).astype(np.float32) / 32768


def features(mono, sr):
    """Per frame: 12 pitch classes (harmony) and 24 log bands (instruments), each scaled to unit length."""
    n = 4096
    win = np.hanning(n).astype(np.float32)
    frames = np.lib.stride_tricks.sliding_window_view(np.pad(mono, (n // 2, n // 2)), n)[::HOP]
    spec = np.abs(np.fft.rfft(frames * win, axis=1))
    freqs = np.fft.rfftfreq(n, 1 / sr)
    ok = (freqs > 60) & (freqs < 5000)
    pc = (np.round(12 * np.log2(freqs[ok] / 440)) % 12).astype(int)
    chroma = np.zeros((len(spec), 12), np.float32)
    for k in range(12):
        chroma[:, k] = spec[:, ok][:, pc == k].sum(1)
    edges = np.geomspace(60, 14000, 25)
    bands = np.stack([np.log1p(spec[:, (freqs >= lo) & (freqs < hi)].sum(1)) for lo, hi in zip(edges[:-1], edges[1:])], 1)
    out = []
    for f in (np.log1p(chroma * 10), bands):
        f = (f - f.mean(0)) / (f.std(0) + 1e-6)
        out.append(f / (np.linalg.norm(f, axis=1, keepdims=True) + 1e-6))
    return np.concatenate(out, 1) / np.sqrt(2)


def find_loop(x, sr):
    mono = x.mean(1)
    F = features(mono, sr)
    fps = sr / HOP
    n = len(F)
    # compare the cross-fade before each point and 4 s after it (what plays once the loop jumps back)
    WB, WA = int(CF * fps), int(4 * fps)
    dur = len(mono) / sr
    a_min, b_max = int(2 * fps), int((dur - 4.5) * fps)
    min_lag = int(max(45, .5 * dur) * fps)
    best = (-1, 0, 0)
    for lag in range(min_lag, n):
        sim = (F[:n - lag] * F[lag:]).sum(1)  # similarity of frame i with frame i+lag
        c = np.concatenate([[0], np.cumsum(sim)])
        i = np.arange(max(a_min, WB), min(n - lag - WA, b_max - lag))
        if len(i) == 0:
            continue
        score = (c[i + WA] - c[i - WB]) / (WA + WB)
        k = int(np.argmax(score))
        # a little preference for long loops, so the same bit does not come round too often
        s = score[k] + .04 * lag / n
        if s > best[0]:
            best = (s, int(i[k]), int(i[k] + lag))
    s, fa, fb = best
    a, b = fa * HOP, fb * HOP
    # line the beat up exactly: move A by up to 150 ms so the notes that start after A fall
    # where the ones after B would have (after the jump the rhythm carries on unbroken)
    hop, m = 240, int(.15 * sr)
    ob = onsets(mono[b:b + 4 * sr], sr, hop)
    best_d, best_c = 0, -1e9
    for d in range(-m, m + 1, hop // 2):
        oa = onsets(mono[a + d:a + d + 4 * sr], sr, hop)
        c = float(np.dot(ob, oa))
        if c > best_c:
            best_d, best_c = d, c
    a += best_d
    return a, b, float(s - .04 * (fb - fa) / n)


def onsets(seg, sr, hop):
    """How strongly new notes start, every hop samples (spectral flux), scaled to mean 0 and spread 1."""
    n = 1024
    fr = np.lib.stride_tricks.sliding_window_view(np.pad(seg, (n // 2, n // 2)), n)[::hop]
    S = np.log1p(np.abs(np.fft.rfft(fr * np.hanning(n), axis=1)))
    o = np.concatenate([[0], np.maximum(0, np.diff(S, axis=0)).sum(1)])
    return (o - o.mean()) / (o.std() + 1e-9)


def build(x, sr, a, b):
    c = int(CF * sr)
    out_part, in_part = x[b - c:b], x[a - c:a]
    rho = float(np.corrcoef(out_part.mean(1), in_part.mean(1))[0, 1])
    t = np.linspace(0, 1, c, dtype=np.float32)[:, None]
    # similar signals add up, so a straight fade keeps the level; different ones need equal power
    fo, fi = (1 - t, t) if rho > .5 else (np.cos(t * np.pi / 2), np.sin(t * np.pi / 2))
    body = x[a:b].copy()
    body[-c:] = out_part * fo + in_part * fi
    pad = x[a:a + sr]                        # one more second, so the loop end is never at the file's end
    return np.concatenate([x[:a], body, pad]), rho


def lufs(path):
    r = subprocess.run(['ffmpeg', '-hide_banner', '-i', path, '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'], capture_output=True, text=True)
    line = [l for l in r.stderr.splitlines() if l.strip().startswith('I:')][-1]
    return float(line.split()[1])


def main():
    src, name = sys.argv[1], sys.argv[2]
    sr, x = read(src)
    if '--a' in sys.argv:
        a, b, s = int(float(sys.argv[sys.argv.index('--a') + 1]) * sr), int(float(sys.argv[sys.argv.index('--b') + 1]) * sr), 0
    else:
        a, b, s = find_loop(x, sr)
    y, rho = build(x, sr, a, b)
    with tempfile.TemporaryDirectory() as d:
        tmp = os.path.join(d, 'l.wav')
        with wave.open(tmp, 'wb') as w:
            w.setnchannels(2); w.setsampwidth(2); w.setframerate(sr)
            w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
        gain = TARGET - lufs(tmp)
        out = os.path.join('assets', 'sound', name + '.mp3')
        subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', tmp, '-af', f'volume={gain:.2f}dB,alimiter=limit=0.89:level=false',
                        '-c:a', 'libmp3lame', '-b:a', '112k', out], check=True)
    print(json.dumps({'name': name, 'a': round(a / sr, 6), 'b': round(b / sr, 6), 'loop': round((b - a) / sr, 1),
                      'intro': round(a / sr, 1), 'match': round(s, 3), 'xfade_corr': round(rho, 2), 'gain_db': round(gain, 1),
                      'kb': os.path.getsize(out) // 1024}))


if __name__ == '__main__':
    main()
