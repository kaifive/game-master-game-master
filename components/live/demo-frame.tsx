"use client";

import type { CSSProperties } from "react";
import { CheckIcon } from "@/components/icons/game";
import { useReducedMotion } from "@/components/motion";
import { cx } from "@/lib/ui";
import { DEMO_LOOP_MS } from "./games/demo-kit";
import { RibbonStrip, ribbonLeft, StaffDial } from "@/components/games/perception/scenes";
import { Present } from "./games/flyby";
import type { LiveRenderer, PhoneDemo } from "./types";

/**
 * The team's phone beside the demo's TV (Khai, 2026-12-19: "it needs to show
 * that the submission happens on the controller phone"): it shows the
 * game's prompt and buttons, a finger taps the answer in, and the
 * phone says Sent, in time with the demo's loop. A still frame shows the
 * answer tapped and Sent.
 */
function TeamPhone({
  demo,
  size,
  still,
}: {
  demo: PhoneDemo;
  size: "tv" | "phone";
  still: boolean;
}) {
  const moving = !still;
  // Written out in full, so Tailwind finds each class.
  const ANIM = {
    "gm-phone-before": "motion-safe:animate-[gm-phone-before_var(--gm-demo-loop)_linear_infinite]",
    "gm-phone-after": "motion-safe:animate-[gm-phone-after_var(--gm-demo-loop)_linear_infinite]",
    "gm-phone-press": "motion-safe:animate-[gm-phone-press_var(--gm-demo-loop)_linear_infinite]",
    "gm-phone-finger": "motion-safe:animate-[gm-phone-finger_var(--gm-demo-loop)_linear_infinite]",
    "gm-phone-sent": "motion-safe:animate-[gm-phone-sent_var(--gm-demo-loop)_linear_infinite]",
  } as const;
  const anim = (name: keyof typeof ANIM) => (moving ? ANIM[name] : "");
  const cols = demo.cols ?? demo.keys.length;
  return (
    <div
      data-testid="demo-phone"
      aria-hidden="true"
      className="grid justify-items-center gap-[1vh]"
      style={{ "--gm-demo-loop": `${String(demo.loopMs ?? DEMO_LOOP_MS)}ms` } as CSSProperties}
    >
      <div className={cx("relative", size === "tv" ? "h-[30vh]" : "h-40")}>
        <div className="relative aspect-[9/17] h-full overflow-hidden rounded-[12%/6%] bg-gm-surface shadow-xl ring-[0.7vh] ring-gm-text">
          <div className="[container-type:size] absolute inset-0">
            <div className="grid h-full content-between gap-[3cqh] p-[6cqw] pt-[9cqh]">
              <span className="absolute top-[2.5cqh] left-1/2 h-[1.6cqh] w-[30%] -translate-x-1/2 rounded-full bg-gm-text/30" />
              <p className="m-0 text-center font-gm-display text-[7.5cqh] leading-tight font-bold text-balance text-gm-text">
                {demo.top}
              </p>
              {demo.scene && <PhoneScene scene={demo.scene} still={still} anim={anim} />}
              {demo.field !== undefined && (
                <span className="grid place-items-center rounded-gm bg-gm-tile-present py-[1.5cqh] font-gm-display text-[11cqh] leading-none font-bold text-gm-tile-present-ink tabular-nums">
                  {moving && demo.before !== undefined && (
                    <span className={cx("col-start-1 row-start-1", anim("gm-phone-before"))}>
                      {demo.before}
                    </span>
                  )}
                  <span
                    data-field
                    className={cx(
                      "col-start-1 row-start-1",
                      moving && "opacity-0",
                      anim("gm-phone-after"),
                    )}
                  >
                    {demo.field}
                  </span>
                </span>
              )}
              <div
                className="grid gap-[2.5cqw]"
                style={{ gridTemplateColumns: `repeat(${String(cols)}, minmax(0, 1fr))` }}
              >
                {demo.keys.map((k, i) => {
                  const tapped = i === demo.tap;
                  const many = demo.keys.length > 3;
                  return (
                    <span
                      key={`${k}-${String(i)}`}
                      data-tapped={tapped ? "" : undefined}
                      className={cx(
                        "relative grid place-items-center rounded-[1.2cqh] bg-gm-tile-present text-center font-gm-display leading-none font-bold text-gm-tile-present-ink",
                        k.length > 6 && "!text-[6cqh] leading-tight",
                        many
                          ? "aspect-square text-[6.5cqh]"
                          : demo.keys.length <= 2
                            ? "min-h-[26cqh] px-[1cqw] text-[9cqh]"
                            : "min-h-[16cqh] px-[1cqw] text-[8cqh]",
                        tapped && still && "bg-gm-accent text-gm-text-on-accent",
                      )}
                    >
                      {tapped && moving && (
                        <span
                          className={cx(
                            "absolute inset-0 rounded-[1.2cqh] bg-gm-accent opacity-0",
                            anim("gm-phone-press"),
                          )}
                        />
                      )}
                      <span
                        className={cx(
                          "relative",
                          tapped &&
                            moving &&
                            "motion-safe:animate-[gm-phone-ink_var(--gm-demo-loop)_linear_infinite]",
                        )}
                      >
                        {k === "gift" ? <Present i={0} className="w-[9cqh]" /> : k}
                      </span>
                      {tapped && moving && (
                        // The fingertip coming down on the button.
                        <span
                          className={cx(
                            "absolute top-[45%] left-[55%] size-[9cqh] rounded-full bg-gm-text/45 opacity-0 ring-[0.6cqh] ring-gm-text/70",
                            anim("gm-phone-finger"),
                          )}
                        />
                      )}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
          {/*
            Sent: over the whole screen while moving; a badge at the foot when still.
            It flashes over the buttons on purpose, like a status (the layout sweep
            leaves those out).
          */}
          {!demo.scene && (
            <span
              aria-live="off"
              className={cx(
                "absolute grid place-items-center bg-gm-tile-correct font-gm-display leading-none font-bold text-gm-tile-correct-ink",
                moving
                  ? cx("inset-0 text-[clamp(1.2rem,4.4vh,3rem)] opacity-0", anim("gm-phone-sent"))
                  : "inset-x-[8%] bottom-[4%] rounded-full py-[0.3em] text-[clamp(1rem,3vh,2rem)] shadow-md",
              )}
            >
              <span className="inline-flex items-center gap-[0.25em]">
                <CheckIcon size={size === "tv" ? 36 : 22} />
                Sent
              </span>
            </span>
          )}
        </div>
      </div>
      <span
        className={cx(
          "font-gm-display font-bold whitespace-nowrap",
          size === "tv" ? "text-[clamp(1rem,2.6vh,2rem)]" : "text-base",
        )}
      >
        Your team&apos;s phone
      </span>
    </div>
  );
}

type Anim = (name: "gm-phone-before" | "gm-phone-after" | "gm-phone-finger") => string;

/**
 * The real phone's drawing in the demo (S24-AC16): the ribbon uncut then
 * cut where the finger taps, or the staff lying flat then turned, over the
 * real phone's line of help.
 */
function PhoneScene({
  scene,
  still,
  anim,
}: {
  scene: NonNullable<PhoneDemo["scene"]>;
  still: boolean;
  anim: Anim;
}) {
  const moving = !still;
  const draw = (done: boolean) =>
    scene.kind === "ribbon" ? (
      <RibbonStrip cut={done ? scene.at : null} />
    ) : (
      <StaffDial angle={done ? scene.angle : 0} max={scene.max} />
    );
  // The fingertip comes down on the cut, or on the staff's end.
  const finger =
    scene.kind === "ribbon"
      ? { left: `${String(ribbonLeft(scene.at))}%`, top: "45%" }
      : { left: "68%", top: "30%" };
  return (
    <>
      <div className="relative grid">
        {moving && (
          <div className={cx("col-start-1 row-start-1", anim("gm-phone-before"))}>
            {draw(false)}
          </div>
        )}
        <div
          className={cx("col-start-1 row-start-1", moving && "opacity-0", anim("gm-phone-after"))}
        >
          {draw(true)}
        </div>
        {moving && (
          <span
            className={cx(
              "absolute size-[9cqh] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gm-text/45 opacity-0 ring-[0.6cqh] ring-gm-text/70",
              anim("gm-phone-finger"),
            )}
            style={finger}
          />
        )}
      </div>
      <p className="m-0 text-center text-[5.5cqh] leading-tight font-bold text-balance text-gm-text-muted">
        {scene.line}
      </p>
    </>
  );
}

/**
 * How to play, on the TV (S24-AC4): the game's short looping demo on a drawn
 * TV, the team's phone beside it taking the answer, and the lines under it.
 * Under reduced motion the demo holds still.
 */
export function DemoFrame({
  renderer,
  line,
  timeout,
  size = "tv",
}: {
  renderer: LiveRenderer | undefined;
  line: string;
  /** What happens if a team runs out of time. */
  timeout?: string | undefined;
  size?: "tv" | "phone";
}) {
  const still = useReducedMotion();
  const Demo = renderer?.Demo;
  return (
    <figure
      aria-label="How to play"
      data-still={still ? "" : undefined}
      className="m-0 grid justify-items-center gap-[2vh] text-center"
    >
      {Demo && (
        <div
          className={cx(
            "flex items-start justify-center",
            size === "tv" ? "gap-[5vh]" : "w-full gap-4",
          )}
        >
          <div
            aria-hidden="true"
            className={cx(
              "grid place-items-center overflow-hidden rounded-gm bg-gm-surface ring-[0.8vh] ring-gm-border",
              size === "tv" ? "aspect-video h-[30vh]" : "aspect-video min-w-0 flex-1",
            )}
          >
            <Demo still={still} />
          </div>
          {renderer.phone && <TeamPhone demo={renderer.phone} size={size} still={still} />}
        </div>
      )}
      <figcaption className="grid max-w-[56ch] gap-[1.2vh]">
        <span
          className={cx(
            "font-gm-display font-bold text-balance",
            size === "tv" ? "text-[clamp(1.4rem,3.4vh,2.6rem)]" : "text-xl",
          )}
        >
          {line}
        </span>
        {renderer?.how && (
          <span
            className={cx(
              "font-bold text-balance text-gm-text-muted",
              size === "tv" ? "text-[clamp(1.1rem,2.6vh,2rem)]" : "text-lg",
            )}
          >
            {renderer.how}
          </span>
        )}
        {timeout && (
          <span
            className={cx(
              "font-bold text-balance text-gm-tile-correct",
              size === "tv" ? "text-[clamp(1.1rem,2.6vh,2rem)]" : "text-lg",
            )}
          >
            {timeout}
          </span>
        )}
      </figcaption>
    </figure>
  );
}
