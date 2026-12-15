import type { Vector3 } from "three";
export function ambience() {
  const ctx = new AudioContext(),
    master = ctx.createGain();
  master.connect(ctx.destination);
  master.gain.value = 0.34;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  function sourceAt(x: number, y: number, z: number) {
    const pan = ctx.createPanner();
    pan.setPosition(x, y, z);
    pan.refDistance = 1.4;
    pan.connect(master);
    return pan;
  }
  function hum(
    x: number,
    y: number,
    z: number,
    frequency: number,
    gain: number,
  ) {
    const pan = sourceAt(x, y, z);
    for (const ratio of [1, 2.006, 3]) {
      const osc = ctx.createOscillator(),
        level = ctx.createGain();
      level.gain.value = gain / ratio;
      osc.frequency.value = frequency * ratio;
      osc.connect(level).connect(pan);
      osc.start();
    }
  }
  hum(-5.5, 14.5, -11.8, 76, 0.033);
  hum(4, 16, -5, 68, 0.066);
  hum(-5, 1, 3.5, 100, 0.023);
  hum(0, 3.25, 3, 50, 0.039);
  hum(-10, 2, -4, 84, 0.054);
  const outlets = [
    sourceAt(0.6, 0.1, -2),
    sourceAt(-0.6, 0.1, 10),
    sourceAt(-0.6, 0.1, -14),
  ];
  const tileTable = sourceAt(-7.46, 12.94, -11);
  let tileAt = 0;
  function tileClick(t: number) {
    const src = ctx.createBufferSource(),
      res = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    src.buffer = noise;
    res.type = "bandpass";
    res.Q.value = 3;
    res.frequency.value = 2000 + Math.random() * 950;
    gain.gain.setValueAtTime(0.44, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.053);
    src.connect(res).connect(gain).connect(tileTable);
    src.start(t, Math.random());
    src.stop(t + 0.071);
  }
  let dripAt = 0;
  function drop(now: number) {
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    const freq = 590 + Math.random() * 690;
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.58, now + 0.046);
    gain.gain.setValueAtTime(0.034, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.133);
    osc
      .connect(gain)
      .connect(outlets[Math.floor(Math.random() * outlets.length)]);
    osc.start(now);
    osc.stop(now + 0.14);
    dripAt = now + 0.16 + Math.random() * 0.94;
  }
  function layer(freq: number, volume: number, x?: number, z = 0) {
    const src = ctx.createBufferSource(),
      filter = ctx.createBiquadFilter(),
      gain = ctx.createGain();
    src.buffer = noise;
    src.loop = true;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    filter.type = "lowpass";
    filter.frequency.value = freq;
    gain.gain.value = volume;
    src.connect(filter).connect(gain);
    if (x !== undefined) {
      gain.connect(sourceAt(x, 1.6, z));
    } else gain.connect(master);
    src.start();
    return gain;
  }
  const rain = layer(4400, 0.24);
  layer(155, 0.64);
  layer(7400, 0.44, 2, 0);
  layer(5400, 0.52, -2, -12);
  layer(360, 0.92, -1, 8);
  const step = layer(650, 0),
    splash = layer(3850, 0),
    wind = layer(290, 0);

  return {
    ctx,
    clink(x: number, z: number, high: boolean) {
      const pan = sourceAt(x, 1.18, z);
      for (const partial of [1, 1.52, 2.68]) {
        const osc = ctx.createOscillator(),
          gain = ctx.createGain(),
          t = ctx.currentTime;
        osc.frequency.value = (high ? 995 : 614) * partial;
        gain.gain.setValueAtTime(0.064 / partial, t);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.48 / partial);
        osc.connect(gain).connect(pan);
        osc.start(t);
        osc.stop(t + 0.51);
        if (partial === 1) osc.onended = () => pan.disconnect();
      }
    },
    update(p: Vector3, f: Vector3, walk: boolean) {
      ctx.listener.setPosition(p.x, p.y, p.z);
      ctx.listener.setOrientation(f.x, f.y, f.z, 0, 1, 0);
      const inside =
        (p.y < 4 || (p.y > 12 && p.y < 15 && p.x < 0 && p.z < -7.5)) &&
        Math.abs(p.x) > 1.6 &&
        Math.abs(p.x) < 9.5 &&
        Math.abs(p.z - Math.round(p.z / 12) * 12) < 4.5;
      if (ctx.state === "running" && ctx.currentTime > dripAt)
        drop(ctx.currentTime);
      if (p.y > 10 && ctx.state === "running" && ctx.currentTime > tileAt) {
        tileClick(ctx.currentTime);
        if (Math.random() > 0.35) tileClick(ctx.currentTime + 0.077);
        tileAt = ctx.currentTime + 1 + Math.random() * 2.4;
      }
      wind.gain.setTargetAtTime(
        (inside ? 0 : Math.max(0, p.y - 10)) *
          (0.06 + 0.023 * Math.sin(0.7 * ctx.currentTime)),
        ctx.currentTime,
        0.3,
      );
      rain.gain.setTargetAtTime(inside ? 0.068 : 0.24, ctx.currentTime, 0.24);
      if (walk) {
        if (!inside) {
          splash.gain.setValueAtTime(
            0.085 + Math.random() * 0.08,
            ctx.currentTime,
          );
          splash.gain.setTargetAtTime(0.0001, ctx.currentTime + 0.02, 0.047);
        }
        step.gain.setValueAtTime(0.48 + Math.random() * 0.1, ctx.currentTime);
        step.gain.setTargetAtTime(0.001, ctx.currentTime, 0.045);
      }
    },
  };
}
