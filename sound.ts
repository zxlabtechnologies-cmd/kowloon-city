import type { Vector3 } from "three";
export function ambience() {
  const ctx = new AudioContext(),
    master = ctx.createGain();
  master.connect(ctx.destination);
  master.gain.value = 0.34;
  const noise = ctx.createBuffer(1, ctx.sampleRate * 4, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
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
      const pan = ctx.createPanner();
      pan.setPosition(x, 1.6, z);
      pan.refDistance = 1.4;
      gain.connect(pan).connect(master);
    } else gain.connect(master);
    src.start();
    return gain;
  }
  const rain = layer(4400, 0.24);
  layer(155, 0.64);
  layer(7400, 0.44, 2, 0);
  layer(5400, 0.52, -2, -12);
  layer(360, 0.92, -1, 8);
  const step = layer(650, 0);
  return {
    ctx,
    update(p: Vector3, f: Vector3, walk: boolean) {
      ctx.listener.setPosition(p.x, p.y, p.z);
      ctx.listener.setOrientation(f.x, f.y, f.z, 0, 1, 0);
      rain.gain.setTargetAtTime(
        p.y < 4 && Math.abs(p.x) > 1.6 && Math.abs(p.x) < 9.5 ? 0.09 : 0.24,
        ctx.currentTime,
        0.24,
      );
      if (walk) {
        step.gain.value = 0.51;
        step.gain.setTargetAtTime(0.001, ctx.currentTime, 0.045);
      }
    },
  };
}
