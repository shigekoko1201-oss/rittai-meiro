// 効果音はすべてその場で合成する
let ctx = null;
export const sound = { muted: false };
const tone = (freq, at = 0, dur = 0.12, type = 'sine', vol = 0.12, to = freq) => {
  const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
};
const SOUNDS = {
  step: () => tone(420, 0, 0.07, 'triangle', 0.1, 330),
  bump: () => tone(140, 0, 0.09, 'triangle', 0.14, 100),
  key: () => [660, 880, 1320].forEach((f, i) => tone(f, i * 0.07, 0.16)),
  switch: () => { tone(300, 0, 0.08, 'square', 0.04); tone(500, 0.08, 0.12, 'square', 0.04); },
  crumble: () => tone(200, 0, 0.25, 'sawtooth', 0.05, 60),
  lift: () => tone(260, 0.1, 0.5, 'sine', 0.1, 520),
  undo: () => tone(500, 0, 0.08, 'sine', 0.08, 380),
  goal: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.3, 'triangle', 0.13)),
};
export function play(name) {
  if (sound.muted) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
    SOUNDS[name]();
  } catch { /* 音が出せない環境でも遊べるようにする */ }
}
