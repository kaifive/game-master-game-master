type ConfettiOptions = { colors: string[]; shapes?: ("circle" | "square")[] };

/**
 * Fires a confetti burst. canvas-confetti loads on the first call only
 * (S14-AC9), and skips itself for viewers who asked for reduced motion.
 */
export async function fireConfetti({ colors, shapes }: ConfettiOptions): Promise<void> {
  const { default: confetti } = await import("canvas-confetti");
  const wide = window.innerWidth >= 1024;
  await confetti({
    particleCount: wide ? 160 : 60,
    spread: wide ? 100 : 70,
    startVelocity: wide ? 45 : 35,
    origin: { y: 0.6 },
    colors,
    ...(shapes ? { shapes } : {}),
    disableForReducedMotion: true,
  });
}

/** Gaps between the raffle's three confetti waves (spec 32, S32-AC15). */
const RAFFLE_WAVES_MS = [0, 650, 1300];

/**
 * The raffle winner's confetti (S32-AC15): cannons from both lower corners,
 * angled in towards the name, in three waves over about 2 s, so it frames the
 * winner rather than burying it. Skipped for viewers who asked for reduced motion.
 */
export async function fireRaffleConfetti({ colors }: ConfettiOptions): Promise<void> {
  const { default: confetti } = await import("canvas-confetti");
  const wide = window.innerWidth >= 1024;
  const shot = (x: number, angle: number, scale: number) =>
    confetti({
      particleCount: Math.round((wide ? 110 : 45) * scale),
      angle,
      spread: 55,
      startVelocity: wide ? 70 : 45,
      origin: { x, y: 0.95 },
      ticks: 260,
      colors,
      disableForReducedMotion: true,
    });
  await Promise.all(
    RAFFLE_WAVES_MS.map(
      (ms, i) =>
        new Promise<void>((done) => {
          setTimeout(() => {
            const scale = i === 0 ? 1.3 : 0.8;
            void Promise.all([shot(0, 60, scale), shot(1, 120, scale)]).then(() => {
              done();
            });
          }, ms);
        }),
    ),
  );
}
