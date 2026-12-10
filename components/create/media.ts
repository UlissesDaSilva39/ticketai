// Browser-only helpers for Create content: decode audio, waveform levels, the 9:16 / square card,
// the video (card + clip) and a WAV of the clip. Everything is made on the creator's own device.

export type CardInfo = {
  kicker: string;
  title: string;
  names: string;
  chips: string[];
  footer: string;
  image?: HTMLImageElement | null;
};

export async function decode(url: string): Promise<AudioBuffer> {
  const res = await fetch(url);
  if (!res.ok) throw new Error("Couldn't load the audio.");
  const data = await res.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new Ctx();
  try {
    return await ctx.decodeAudioData(data);
  } finally {
    void ctx.close();
  }
}

/** Loudness per slice (0..1), for the waveform and "Best part". */
export function levels(buf: AudioBuffer, slices: number) {
  const ch = buf.getChannelData(0);
  const size = Math.max(1, Math.floor(ch.length / slices));
  const out: number[] = [];
  for (let i = 0; i < slices; i++) {
    let sum = 0;
    const start = i * size;
    for (let j = 0; j < size; j += 16) sum += Math.abs(ch[start + j] ?? 0);
    out.push(sum / (size / 16));
  }
  const max = Math.max(...out, 1e-6);
  return out.map((v) => v / max);
}

export function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    lines[maxLines - 1] = `${lines[maxLines - 1].replace(/\s+\S*$/, "")}…`;
  }
  return lines;
}

/**
 * Draws the card. progress (0..1) moves the playhead on the waveform in the video.
 * Square cards put the waveform in the middle; 9:16 cards leave room for the app's buttons.
 */
export function drawCard(ctx: CanvasRenderingContext2D, w: number, h: number, info: CardInfo, wave: number[], progress = -1) {
  const s = w / 1080;
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, "#3b2fc9");
  g.addColorStop(0.55, "#111114");
  g.addColorStop(1, "#000000");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  if (info.image) {
    const img = info.image;
    const r = Math.max(w / img.width, h / img.height);
    ctx.globalAlpha = 0.35;
    ctx.drawImage(img, (w - img.width * r) / 2, (h - img.height * r) / 2, img.width * r, img.height * r);
    ctx.globalAlpha = 1;
    const shade = ctx.createLinearGradient(0, 0, 0, h);
    shade.addColorStop(0, "rgba(0,0,0,0.25)");
    shade.addColorStop(1, "rgba(0,0,0,0.85)");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, w, h);
  }
  const pad = 80 * s;
  const tall = h > w * 1.4;
  let y = (tall ? 260 : 110) * s;
  ctx.textBaseline = "top";
  ctx.fillStyle = "#34d399";
  ctx.font = `800 ${34 * s}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
  ctx.fillText(info.kicker.toUpperCase(), pad, y);
  y += 60 * s;
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${(tall ? 96 : 84) * s}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
  for (const l of wrap(ctx, info.title, w - pad * 2, 3)) {
    ctx.fillText(l, pad, y);
    y += (tall ? 108 : 94) * s;
  }
  if (info.names) {
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.font = `500 ${38 * s}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
    for (const l of wrap(ctx, info.names, w - pad * 2, 2)) {
      ctx.fillText(l, pad, y + 10 * s);
      y += 48 * s;
    }
  }
  // Waveform
  const waveTop = tall ? h * 0.56 : h * 0.55;
  const waveH = (tall ? 260 : 220) * s;
  if (wave.length) {
    const n = wave.length;
    const bw = (w - pad * 2) / n;
    for (let i = 0; i < n; i++) {
      const bh = Math.max(6 * s, wave[i] * waveH);
      const played = progress >= 0 ? i / n <= progress : true;
      ctx.fillStyle = played ? "#34d399" : "rgba(255,255,255,0.3)";
      const x = pad + i * bw;
      ctx.fillRect(x + bw * 0.2, waveTop + (waveH - bh) / 2, bw * 0.6, bh);
    }
  }
  // Chips: BPM, key, genre
  let cx = pad;
  const cy = waveTop + waveH + 50 * s;
  ctx.font = `700 ${30 * s}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
  for (const c of info.chips.filter(Boolean)) {
    const tw = ctx.measureText(c).width + 36 * s;
    if (cx + tw > w - pad) break;
    ctx.fillStyle = "rgba(255,255,255,0.16)";
    ctx.beginPath();
    ctx.roundRect(cx, cy, tw, 56 * s, 12 * s);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(c, cx + 18 * s, cy + 12 * s);
    cx += tw + 16 * s;
  }
  ctx.fillStyle = "rgba(255,255,255,0.6)";
  ctx.font = `500 ${28 * s}px system-ui, -apple-system, Segoe UI, Arial, sans-serif`;
  ctx.fillText(info.footer, pad, h - (tall ? 300 : 90) * s);
}

export function canvasBlob(canvas: HTMLCanvasElement, type = "image/png"): Promise<Blob | null> {
  return new Promise((resolve) => {
    try {
      canvas.toBlob((b) => resolve(b), type, 0.92);
    } catch {
      resolve(null);
    }
  });
}

/** The best format this browser can record: MP4 where supported (Instagram/TikTok accept it), else WebM. */
export function videoFormat(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  for (const mime of ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1,mp4a", "video/mp4"]) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext: "mp4" };
  for (const mime of ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"]) if (MediaRecorder.isTypeSupported(mime)) return { mime, ext: "webm" };
  return null;
}

/** Records the 9:16 video in real time: the card with a moving playhead, and the clip as its soundtrack. */
export async function makeVideo(buf: AudioBuffer, start: number, len: number, info: CardInfo, wave: number[], onProgress: (p: number) => void): Promise<{ blob: Blob; ext: "mp4" | "webm" }> {
  const fmt = videoFormat();
  if (!fmt) throw new Error("This browser can't make videos. Try Chrome, Edge or Safari, or share the card.");
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1280;
  const ctx = canvas.getContext("2d")!;
  drawCard(ctx, 720, 1280, info, wave, 0);
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new Ctx();
  const dest = ac.createMediaStreamDestination();
  const src = ac.createBufferSource();
  src.buffer = buf;
  const gain = ac.createGain();
  src.connect(gain).connect(dest);
  // Soft fade in and out so the clip doesn't click.
  const t0 = ac.currentTime + 0.1;
  gain.gain.setValueAtTime(0, t0);
  gain.gain.linearRampToValueAtTime(1, t0 + 0.4);
  gain.gain.setValueAtTime(1, t0 + len - 0.8);
  gain.gain.linearRampToValueAtTime(0, t0 + len);
  const stream = new MediaStream([...canvas.captureStream(30).getVideoTracks(), ...dest.stream.getAudioTracks()]);
  const rec = new MediaRecorder(stream, { mimeType: fmt.mime, videoBitsPerSecond: 3_500_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((resolve) => (rec.onstop = () => resolve()));
  rec.start(250);
  src.start(t0, Math.min(start, Math.max(0, buf.duration - 1)), len);
  await new Promise<void>((resolve) => {
    const tick = () => {
      const p = Math.min(1, Math.max(0, (ac.currentTime - t0) / len));
      drawCard(ctx, 720, 1280, info, wave, p);
      onProgress(p);
      if (p >= 1) return resolve();
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  void ac.close();
  return { blob: new Blob(chunks, { type: fmt.mime.split(";")[0] }), ext: fmt.ext };
}

/** The clip on its own, as a WAV (works everywhere; most apps take it as a sound). */
export function clipWav(buf: AudioBuffer, start: number, len: number): Blob {
  const rate = buf.sampleRate;
  const from = Math.floor(start * rate);
  const n = Math.min(buf.length - from, Math.floor(len * rate));
  const chans = Math.min(2, buf.numberOfChannels);
  const data = new DataView(new ArrayBuffer(44 + n * chans * 2));
  const str = (o: number, s: string) => [...s].forEach((c, i) => data.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  data.setUint32(4, 36 + n * chans * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, chans, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * chans * 2, true);
  data.setUint16(32, chans * 2, true);
  data.setUint16(34, 16, true);
  str(36, "data");
  data.setUint32(40, n * chans * 2, true);
  const ch = Array.from({ length: chans }, (_, c) => buf.getChannelData(c));
  let o = 44;
  const fade = Math.floor(rate * 0.3);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / fade, (n - i) / fade);
    for (let c = 0; c < chans; c++) {
      const v = Math.max(-1, Math.min(1, ch[c][from + i] * env));
      data.setInt16(o, v < 0 ? v * 0x8000 : v * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([data.buffer], { type: "audio/wav" });
}

export function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "grid";
