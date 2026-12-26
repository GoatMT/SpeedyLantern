const buttonValue = (pad, index) => Math.max(0, Math.min(1, pad?.buttons?.[index]?.value ??
  (pad?.buttons?.[index]?.pressed ? 1 : 0)));

export function readGamepad(pad) {
  if (!pad?.connected) return { throttle: 0, brake: 0, steer: 0, boost: false, handbrake: false };
  const rawSteer = Math.max(-1, Math.min(1, pad.axes?.[0] ?? 0));
  const magnitude = Math.abs(rawSteer), deadzone = 0.12;
  const steer = magnitude <= deadzone ? 0 : Math.sign(rawSteer) *
    Math.pow((magnitude-deadzone)/(1-deadzone), 1.25);
  return {
    throttle: buttonValue(pad, 7),
    brake: buttonValue(pad, 6),
    steer,
    boost: !!pad.buttons?.[5]?.pressed,
    handbrake: !!pad.buttons?.[0]?.pressed
  };
}

export function activeGamepad() {
  if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') return null;
  return [...navigator.getGamepads()].find(pad => pad?.connected) || null;
}
