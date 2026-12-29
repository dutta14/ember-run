import { For, Show, createMemo, type JSX } from 'solid-js';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import { formatTime } from '../format';
import { Icon } from '../icons';
import { SPEEDS, stateName, type Speed } from '../store';
import { RadioGroup } from './RadioGroup';

const SPEED_KEY: Record<Speed, string> = { 1: '1', 0.5: 'half', 0.25: 'quarter', 0.1: 'tenth' };
const speedText = (v: Speed, sr = false): string => t(`studio.timeline.speed.${SPEED_KEY[v]}${sr ? '.sr' : ''}` as CopyKey);
const FRAME = 1 / 60;
const TICK = 0.1;

/** The timeline (design-spec §5.4): scrubber, frame step, play/pause, readout, speed and loop. */
export function Timeline(): JSX.Element {
  const s = useStudio();
  let track!: HTMLDivElement;
  const d = (): number => s.duration();
  const frac = (): number => (d() > 0 ? Math.min(1, s.view.time / d()) : 0);
  const ticks = createMemo(() => {
    const n = Math.floor(d() / TICK + 1e-6);
    return Array.from({ length: n + 1 }, (_, i) => ({ at: (i * TICK) / d(), major: i % 5 === 0 }));
  });
  const loops = (): boolean => s.stateInfo()?.loop ?? true;

  function onKey(e: KeyboardEvent): void {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const big = e.shiftKey ? 0.1 : FRAME;
    const map: Record<string, () => number> = {
      ArrowLeft: () => s.view.time - big,
      ArrowDown: () => s.view.time - big,
      ArrowRight: () => s.view.time + big,
      ArrowUp: () => s.view.time + big,
      Home: () => 0,
      End: () => d(),
      PageDown: () => s.view.time - 0.5,
      PageUp: () => s.view.time + 0.5,
    };
    const fn = map[e.key];
    if (!fn) return;
    e.preventDefault();
    s.seek(fn());
  }

  const timeAt = (x: number): number => {
    const r = track.getBoundingClientRect();
    return r.width > 0 ? ((x - r.left) / r.width) * d() : 0;
  };
  const onPointerDown = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    track.setPointerCapture?.(e.pointerId);
    track.focus();
    s.seek(timeAt(e.clientX));
  };
  const onPointerMove = (e: PointerEvent): void => {
    if (e.buttons & 1 && track.hasPointerCapture?.(e.pointerId)) s.seek(timeAt(e.clientX));
  };

  return (
    <section class="st-timeline" aria-label={t('studio.timeline.label.sr')} data-zone>
      <Show
        when={s.view.animal}
        fallback={<p class="st-empty st-empty--line st-timeline__empty">{t('studio.timeline.empty')}</p>}
      >
        <div
          ref={track}
          class="st-scrubber"
          role="slider"
          tabindex="0"
          aria-label={t('studio.timeline.scrubber.sr', { state: stateName(s.view.state) })}
          aria-valuemin="0"
          aria-valuemax={formatTime(d())}
          aria-valuenow={formatTime(s.view.time)}
          aria-valuetext={t('studio.timeline.scrubber.valuetext.sr', { time: formatTime(s.view.time), length: formatTime(d()) })}
          onKeyDown={onKey}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
        >
          <span class="st-scrubber__track">
            <span class="st-scrubber__fill" style={{ 'inline-size': `${(frac() * 100).toFixed(2)}%` }} />
          </span>
          <span class="st-scrubber__ticks" aria-hidden="true">
            <For each={ticks()}>
              {(tk) => (
                <span
                  class={`st-scrubber__tick ${tk.major ? 'st-scrubber__tick--major' : ''}`}
                  style={{ 'inset-inline-start': `${(tk.at * 100).toFixed(2)}%` }}
                />
              )}
            </For>
          </span>
          <span class="st-scrubber__thumb" style={{ 'inset-inline-start': `calc(7px + (100% - 14px) * ${frac().toFixed(4)})` }} />
        </div>
        <div class="st-timeline__controls">
          <button
            type="button"
            class="st-iconbtn st-iconbtn--32"
            aria-label={t('studio.timeline.back')}
            title={t('studio.timeline.back.tip')}
            aria-keyshortcuts=","
            onClick={() => s.step(-1)}
          >
            <Icon name="stepBack" />
          </button>
          <button
            type="button"
            class="st-iconbtn st-iconbtn--main"
            aria-label={t(s.view.playing ? 'studio.timeline.pause' : 'studio.timeline.play')}
            title={t(s.view.playing ? 'studio.timeline.pause.tip' : 'studio.timeline.play.tip')}
            aria-keyshortcuts="Space"
            data-zone-land
            onClick={() => s.setPlaying(!s.view.playing)}
          >
            <Icon name={s.view.playing ? 'pause' : 'play'} />
          </button>
          <button
            type="button"
            class="st-iconbtn st-iconbtn--32"
            aria-label={t('studio.timeline.forward')}
            title={t('studio.timeline.forward.tip')}
            aria-keyshortcuts="."
            onClick={() => s.step(1)}
          >
            <Icon name="stepForward" />
          </button>
          <span class="st-timeline__readout">{t('studio.timeline.readout', { time: formatTime(s.view.time), length: formatTime(d()) })}</span>
          <span class="st-timeline__kind" title={t(loops() ? 'studio.timeline.kind.loop' : 'studio.timeline.kind.once', { state: stateName(s.view.state) })}>
            {t(loops() ? 'studio.timeline.kind.loop' : 'studio.timeline.kind.once', { state: stateName(s.view.state) })}
          </span>
          <span class="st-timeline__spacer" />
          <span class="st-timeline__speed" title={t('studio.timeline.speed.tip')}>
            <span class="st-timeline__speed-label" id="st-speed-label">
              {t('studio.timeline.speed')}
            </span>
            <RadioGroup
              items={SPEEDS}
              selected={s.view.speed}
              onSelect={(v) => s.setSpeed(v)}
              labelledby="st-speed-label"
              class="st-segmented st-segmented--speed"
              itemClass="st-segmented__opt"
              itemLabel={(v) => speedText(v, true)}
              render={(v) => speedText(v)}
            />
          </span>
          <button
            type="button"
            class="st-toggle"
            aria-pressed={s.view.loop ? 'true' : 'false'}
            title={t('studio.timeline.loop.tip')}
            aria-keyshortcuts="L"
            onClick={() => s.setViewKept('loop', !s.view.loop)}
          >
            <Icon name="loop" />
            {t('studio.timeline.loop')}
          </button>
        </div>
      </Show>
    </section>
  );
}
