/** Deterministic physics: every state is a pure function of (params, t). SI units. */
export const rad = (deg: number) => (deg * Math.PI) / 180;

export function projectile(v0: number, angle: number, g: number, t: number) {
  const vx = v0 * Math.cos(rad(angle));
  const vy0 = v0 * Math.sin(rad(angle));
  const flightTime = (2 * vy0) / g;
  const time = Math.min(Math.max(t, 0), flightTime);
  const x = vx * time;
  const y = Math.max(0, vy0 * time - (g * time * time) / 2);
  const vy = vy0 - g * time;
  return { x, y, vx, vy, speed: Math.hypot(vx, vy), flightTime, range: vx * flightTime, maxHeight: (vy0 * vy0) / (2 * g) };
}

export function pendulum(length: number, theta0: number, g: number, t: number) {
  // RK4 with a fixed step so any frame can be computed independently and identically.
  let theta = rad(theta0);
  let omega = 0;
  const acc = (a: number) => (-g / length) * Math.sin(a);
  const step = 1 / 240;
  for (let done = 0; done < t - 1e-9; done += step) {
    const h = Math.min(step, t - done);
    const k1 = omega, l1 = acc(theta);
    const k2 = omega + (h / 2) * l1, l2 = acc(theta + (h / 2) * k1);
    const k3 = omega + (h / 2) * l2, l3 = acc(theta + (h / 2) * k2);
    const k4 = omega + h * l3, l4 = acc(theta + h * k3);
    theta += (h / 6) * (k1 + 2 * k2 + 2 * k3 + k4);
    omega += (h / 6) * (l1 + 2 * l2 + 2 * l3 + l4);
  }
  const a0 = rad(theta0);
  const period = 2 * Math.PI * Math.sqrt(length / g) * (1 + a0 ** 2 / 16 + (11 * a0 ** 4) / 3072);
  const energyPerKg = (length * omega) ** 2 / 2 + g * length * (1 - Math.cos(theta));
  return { theta, omega, period, energyPerKg };
}

export function spring(mass: number, k: number, amplitude: number, t: number) {
  const w = Math.sqrt(k / mass);
  const x = amplitude * Math.cos(w * t);
  const v = -amplitude * w * Math.sin(w * t);
  return { x, v, a: -w * w * x, period: (2 * Math.PI) / w, kinetic: (mass * v * v) / 2, potential: (k * x * x) / 2 };
}

export const RAMP_LENGTH = 8;

export function incline(angle: number, mu: number, mass: number, g: number, t: number) {
  const th = rad(angle);
  const normal = mass * g * Math.cos(th);
  const pull = mass * g * Math.sin(th);
  const friction = Math.min(pull, mu * normal);
  const acceleration = Math.max(0, (pull - friction) / mass);
  const endTime = acceleration > 1e-9 ? Math.sqrt((2 * RAMP_LENGTH) / acceleration) : Infinity;
  const time = Math.min(t, endTime);
  return { normal, friction, acceleration, distance: (acceleration * time * time) / 2, speed: acceleration * time };
}

export const radiusFor = (mass: number) => 0.4 * Math.cbrt(mass);

export function collision(m1: number, m2: number, v1: number, v2: number, e: number, t: number) {
  const r1 = radiusFor(m1), r2 = radiusFor(m2);
  const x1 = -5, x2 = 5;
  const closing = v1 - v2;
  const hitTime = closing > 0 ? (x2 - x1 - r1 - r2) / closing : Infinity;
  const total = m1 * v1 + m2 * v2;
  const u1 = (total - m2 * e * closing) / (m1 + m2);
  const u2 = (total + m1 * e * closing) / (m1 + m2);
  const hit = t >= hitTime;
  const before = Math.min(t, hitTime), after = hit ? t - hitTime : 0;
  const a = hit ? u1 : v1, b = hit ? u2 : v2;
  return {
    x1: x1 + v1 * before + u1 * after, x2: x2 + v2 * before + u2 * after, v1: a, v2: b, r1, r2, hit, hitTime,
    momentum: m1 * a + m2 * b, kinetic: (m1 * a * a + m2 * b * b) / 2,
  };
}
