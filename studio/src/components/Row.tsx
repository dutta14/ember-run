import { For, Show, createEffect, createSignal, on, onCleanup, type JSX } from 'solid-js';
import type { Tunable } from '../../../src/studio-api/index';
import { t, type CopyKey } from '../copy';
import { useStudio } from '../context';
import {
  fieldText,
  formatRange,
  formatValue,
  hex,
  outOfRange,
  parseEntry,
  shownRange,
  shownStep,
  shownUnit,
  nudge,
  spokenRange,
  spokenValue,
  toShown,
  toStored,
  type ParseError,
} from '../format';
import { Icon } from '../icons';
import { animalName } from '../store';

/** `text` with every case-insensitive match of `query` wrapped in `<mark class="st-hl">`. */
export function Highlight(props: { text: string; query: string }): JSX.Element {
  const parts = (): { s: string; hit: boolean }[] => {
    const q = props.query.trim().toLowerCase();
    if (!q) return [{ s: props.text, hit: false }];
    const out: { s: string; hit: boolean }[] = [];
    const low = props.text.toLowerCase();
    let at = 0;
    for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, at)) {
      if (i > at) out.push({ s: props.text.slice(at, i), hit: false });
      out.push({ s: props.text.slice(i, i + q.length), hit: true });
      at = i + q.length;
    }
    if (at < props.text.length) out.push({ s: props.text.slice(at), hit: false });
    return out;
  };
  return <For each={parts()}>{(p) => (p.hit ? <mark class="st-hl">{p.s}</mark> : p.s)}</For>;
}

type RowKind = 'slider' | 'free' | 'fixed' | 'color' | 'readonly';

function rowKind(m: Tunable): RowKind {
  if (!m.tunable) return 'readonly';
  if (m.kind === 'color') return 'color';
  if (!m.range) return 'free';
  if (m.range[0] === m.range[1]) return 'fixed';
  return 'slider';
}

const idOf = (key: string): string => `r-${key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;

/** One value row (design-spec §5.3.3, rows mockup): label, control, unit and marks, actions, meta, note, details. */
export function Row(props: { m: Tunable; query: string; showKey: boolean }): JSX.Element {
  const s = useStudio();
  const m = (): Tunable => props.m;
  const id = (): string => idOf(m().key);
  const live = (): number => s.values.live[m().key] ?? m().value;
  const saved = (): number => s.values.saved[m().key] ?? m().savedValue;
  const changed = (): boolean => s.isChanged(m().key);
  const kind = (): RowKind => rowKind(m());
  const [details, setDetails] = createSignal(false);
  const [error, setError] = createSignal<ParseError | null>(null);
  const [flash, setFlash] = createSignal(false);
  let el!: HTMLDivElement;

  const out = (): boolean => outOfRange(m(), live());
  const others = (): string =>
    m()
      .animals.filter((a) => a !== s.view.animal)
      .map(animalName)
      .join(', ');
  const shared = (): boolean => m().animals.length > 1;

  const desc = (): string => {
    const bits: string[] = [];
    if (changed()) bits.push(t('studio.row.saved.sr', { 'saved.sr': spokenValue(m(), saved()) }));
    if (m().provisional && m().range) bits.push(t('studio.row.provisional.sr'));
    if (out()) bits.push(t('studio.row.outOfRange.sr', { 'range.sr': spokenRange(m()) }));
    if (shared()) bits.push(t('studio.row.shared.sr', { names: others() }));
    return bits.join(' ');
  };

  createEffect(
    on(s.focusRow, (req) => {
      if (!req || req.key !== m().key) return;
      queueMicrotask(() => {
        el.scrollIntoView?.({ block: 'center' });
        el.querySelector<HTMLElement>('input, button')?.focus();
        setFlash(true);
        setTimeout(() => setFlash(false), 1500);
      });
    }),
  );

  return (
    <div
      ref={el}
      class={`st-row ${flash() ? 'st-row--show' : ''}`}
      role="group"
      aria-labelledby={`${id()}-lbl`}
      aria-describedby={changed() || kind() === 'readonly' || kind() === 'free' || kind() === 'fixed' || out() ? `${id()}-meta` : undefined}
      data-key={m().key}
    >
      <div class="st-row__gutter">
        <Show when={changed()}>
          <span class="st-dot" aria-hidden="true" />
          <span class="st-sr">{t('studio.row.unsaved.sr')}</span>
        </Show>
      </div>
      <div class="st-row__label" id={`${id()}-lbl`}>
        <Highlight text={m().label} query={props.query} />
      </div>
      <Show when={props.showKey}>
        <div class="st-row__key">
          <Highlight text={m().key} query={props.query} />
        </div>
      </Show>
      <div class="st-row__control">
        <Show when={kind() === 'readonly'}>
          <span class="st-row__readonly-value">{formatValue(m(), live())}</span>
        </Show>
        <Show when={kind() === 'slider'}>
          <Slider m={m()} id={id()} live={live()} saved={saved()} changed={changed()} />
        </Show>
        <Show when={kind() === 'color'}>
          <ColorControl m={m()} live={live()} saved={saved()} error={error()} setError={setError} id={id()} />
        </Show>
        <Show when={kind() === 'slider' || kind() === 'free' || kind() === 'fixed'}>
          <NumberField m={m()} id={id()} live={live()} wide={kind() !== 'slider'} out={out()} error={error()} setError={setError} />
          <span class="st-row__unit" aria-hidden={shownUnit(m()) ? 'false' : 'true'}>
            {shownUnit(m())}
          </span>
          <Show when={m().provisional && kind() === 'slider'}>
            <span class="st-mark--provisional" title={t('studio.row.provisional.tip', { range: formatRange(m()) })}>
              ≈
            </span>
          </Show>
        </Show>
      </div>
      <div class="st-row__actions">
        <Show when={changed() && kind() !== 'readonly'}>
          <button
            type="button"
            class="st-iconbtn"
            aria-label={t('studio.row.reset.sr', { label: m().label, 'saved.sr': spokenValue(m(), saved()) })}
            title={t('studio.row.reset', { saved: formatValue(m(), saved()) })}
            onClick={() => s.reset(m().key)}
          >
            <Icon name="reset" />
          </button>
        </Show>
        <button
          type="button"
          class="st-iconbtn"
          aria-label={t('studio.row.details.sr', { label: m().label })}
          title={t('studio.row.details')}
          aria-expanded={details() ? 'true' : 'false'}
          aria-controls={details() ? `${id()}-det` : undefined}
          onClick={() => setDetails(!details())}
        >
          <Icon name="info" />
        </button>
      </div>
      <Show when={error()}>
        {(err) => (
          <div class="st-field__error" id={`${id()}-err`}>
            <Icon name="alertCircle" />
            <span>{t(`studio.input.error.${err()}` as CopyKey)}</span>
          </div>
        )}
      </Show>
      <RowMeta m={m()} id={id()} kind={kind()} changed={changed()} out={out()} live={live()} saved={saved()} />
      <Show when={kind() === 'readonly'}>
        <div class="st-row__note">{m().note ?? t('studio.row.readOnly.noNote')}</div>
      </Show>
      <Show when={shared()}>
        <div class="st-row__note st-mark--shared">
          <Icon name="link" />
          {t('studio.row.shared', { names: others() })}
        </div>
      </Show>
      <Show when={kind() === 'slider' || kind() === 'color'}>
        <span class="st-sr" id={`${id()}-desc`}>
          {desc()}
        </span>
      </Show>
      <Show when={details()}>
        <Details m={m()} id={id()} />
      </Show>
    </div>
  );
}

function RowMeta(props: { m: Tunable; id: string; kind: RowKind; changed: boolean; out: boolean; live: number; saved: number }): JSX.Element {
  const bits = (): JSX.Element[] => {
    const out: JSX.Element[] = [];
    const m = props.m;
    if (props.kind === 'readonly')
      out.push(
        <span class="st-mark--readonly">
          <Icon name="lock" />
          {t('studio.row.readOnly')}
        </span>,
      );
    if (props.kind === 'free') out.push(<span>{t('studio.row.noRange')}</span>);
    if (props.kind === 'fixed' && m.range) out.push(<span>{t('studio.row.fixed', { value: formatValue(m, m.range[0]) })}</span>);
    if (props.changed) out.push(<span>{t('studio.row.saved', { saved: formatValue(m, props.saved) })}</span>);
    if (props.out && props.kind !== 'fixed')
      out.push(
        <span class="st-mark--range">
          <Icon name="alert" />
          {t(props.changed ? 'studio.row.outOfRange' : 'studio.row.outOfRange.saved', { range: formatRange(m) })}
        </span>,
      );
    return out;
  };
  return (
    <div class="st-row__meta" id={`${props.id}-meta`}>
      <For each={bits()}>
        {(b, i) => (
          <>
            <Show when={i() > 0}>
              <span class="st-sep" aria-hidden="true">
                {' · '}
              </span>
            </Show>
            {b}
          </>
        )}
      </For>
    </div>
  );
}

function Details(props: { m: Tunable; id: string }): JSX.Element {
  const s = useStudio();
  const [copied, setCopied] = createSignal<'idle' | 'ok' | 'fail'>('idle');
  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(props.m.key);
      setCopied('ok');
      s.announce(t('studio.live.copied'));
    } catch {
      setCopied('fail');
      s.announce(t('studio.live.copyFailed'));
    }
    setTimeout(() => setCopied('idle'), 2000);
  }
  return (
    <div class="st-row__details" id={`${props.id}-det`}>
      <div class="st-row__details-key">
        <span>{t('studio.row.details.key')}</span>
        <code>{props.m.key}</code>
        <button type="button" class="st-btn st-btn--sm" aria-label={t('studio.row.details.copy.sr', { key: props.m.key })} onClick={() => void copy()}>
          {copied() === 'ok' ? t('studio.row.details.copied') : copied() === 'fail' ? t('studio.row.details.copyFailed') : t('studio.row.details.copy')}
        </button>
      </div>
      <Show when={props.m.note && props.m.tunable}>
        <p>{props.m.note}</p>
      </Show>
      <Show when={props.m.range}>
        <p>
          {props.m.provisional
            ? t('studio.row.provisional.tip', { range: formatRange(props.m) })
            : t('studio.row.details.range', { range: formatRange(props.m) })}
        </p>
      </Show>
    </div>
  );
}

/** The slider: a drag is one undo step on release; keys are nudges that merge (history NUDGE_MS); Alt is a tenth step. */
function Slider(props: { m: Tunable; id: string; live: number; saved: number; changed: boolean }): JSX.Element {
  const s = useStudio();
  let before: number | null = null;
  let dragging = false;
  // Set by a pointer press, cleared by a key: the native `change` that ends a drag comes after `pointerup`.
  let viaPointer = false;
  const [drag, setDrag] = createSignal(false);
  const range = (): readonly [number, number] => shownRange(props.m) ?? [0, 1];
  const step = (): number => shownStep(props.m);
  const span = (): number => range()[1] - range()[0];
  const shown = (): number => toShown(props.m, props.live);
  const clamped = (): number => Math.min(range()[1], Math.max(range()[0], shown()));
  const fill = (): number => (span() > 0 ? ((clamped() - range()[0]) / span()) * 100 : 0);
  const savedAt = (): number => (span() > 0 ? ((Math.min(range()[1], Math.max(range()[0], toShown(props.m, props.saved))) - range()[0]) / span()) * 100 : 0);
  const notch = (): 'max' | 'min' | null => (shown() > range()[1] + 1e-9 ? 'max' : shown() < range()[0] - 1e-9 ? 'min' : null);

  const read = (e: Event): number => toStored(props.m, Number((e.currentTarget as HTMLInputElement).value));

  function onKeyDown(e: KeyboardEvent): void {
    viaPointer = false;
    const arrow = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    const page = e.key === 'PageUp' ? 1 : e.key === 'PageDown' ? -1 : 0;
    const fine = arrow !== 0 && e.altKey && props.m.kind !== 'int';
    if (page || (arrow && (fine || e.shiftKey))) {
      e.preventDefault();
      // Ten steps from where it is, on the step grid (not a ten-step grid); a tenth step is not snapped to the step.
      const dir = (arrow || page) > 0 ? 1 : -1;
      s.commit(props.m.key, props.live, nudge(props.m, props.live, dir, fine ? 'fine' : 'ten', true), props.m.key);
      return;
    }
    if (!dragging) before = props.live;
  }

  const end = (): void => {
    dragging = false;
    setDrag(false);
  };
  onCleanup(end);

  return (
    <span class={`st-slider ${drag() ? 'st-slider--drag' : ''}`}>
      <input
        type="range"
        min={range()[0]}
        max={range()[1]}
        step={step()}
        value={clamped()}
        style={{ '--st-fill': `${fill().toFixed(1)}%` }}
        aria-label={t('studio.row.slider.sr', { label: props.m.label })}
        aria-valuetext={t('studio.row.valuetext.sr', { 'value.sr': spokenValue(props.m, props.live) })}
        aria-describedby={`${props.id}-desc`}
        onPointerDown={() => {
          dragging = true;
          viaPointer = true;
          setDrag(true);
          before = props.live;
        }}
        onPointerUp={end}
        onPointerCancel={end}
        onKeyDown={onKeyDown}
        onInput={(e) => s.preview(props.m.key, read(e))}
        onChange={(e) => {
          const after = read(e);
          const from = before ?? props.live;
          s.commit(props.m.key, from, after, viaPointer ? undefined : props.m.key);
          before = null;
          viaPointer = false;
          end();
        }}
      />
      <Show when={props.changed && span() > 0}>
        <span class="st-slider__tick" style={{ 'inset-inline-start': `${savedAt().toFixed(1)}%` }} aria-hidden="true" />
      </Show>
      <Show when={notch()}>{(n) => <span class={`st-slider__notch st-slider__notch--${n()}`} aria-hidden="true" />}</Show>
    </span>
  );
}

/** A typed number: commits on Enter or blur, Escape puts the old text back; bad text is flagged and held back from save. */
function NumberField(props: {
  m: Tunable;
  id: string;
  live: number;
  wide: boolean;
  out: boolean;
  error: ParseError | null;
  setError: (e: ParseError | null) => void;
}): JSX.Element {
  const s = useStudio();
  return (
    <TextField
      class={`st-field ${props.wide ? 'st-field--wide' : ''} ${props.out ? 'st-field--range' : ''}`}
      inputmode="decimal"
      m={props.m}
      id={props.id}
      live={props.live}
      label={t('studio.row.field.sr', { label: props.m.label })}
      error={props.error}
      setError={props.setError}
      onCommit={(v, before) => s.commit(props.m.key, before, v)}
      onNudge={(dir, by) => s.commit(props.m.key, props.live, nudge(props.m, props.live, dir, by, false), props.m.key)}
    />
  );
}

function TextField(props: {
  class: string;
  inputmode?: 'decimal';
  m: Tunable;
  id: string;
  live: number;
  label: string;
  error: ParseError | null;
  setError: (e: ParseError | null) => void;
  onCommit: (v: number, before: number) => void;
  /** ↑/↓ in the field (design-spec §8): nudge and apply live, merged like slider key presses. */
  onNudge?: (dir: 1 | -1, by: 'step' | 'ten' | 'fine') => void;
}): JSX.Element {
  const s = useStudio();
  const [text, setText] = createSignal<string | null>(null);
  let before = props.live;
  const shown = (): string => text() ?? fieldText(props.m, props.live);

  function clearError(): void {
    props.setError(null);
    s.setInvalid(props.m.key, false);
  }

  function apply(): void {
    const raw = text();
    if (raw === null) return;
    const p = parseEntry(props.m, raw);
    if (!p.ok) {
      props.setError(p.error);
      s.setInvalid(props.m.key, true);
      return;
    }
    clearError();
    setText(null);
    props.onCommit(p.value, before);
    before = p.value;
  }

  return (
    <input
      class={props.class}
      type="text"
      inputmode={props.inputmode}
      spellcheck={false}
      value={shown()}
      aria-label={props.label}
      aria-invalid={props.error ? 'true' : undefined}
      aria-describedby={props.error ? `${props.id}-err` : undefined}
      onFocus={() => {
        before = props.live;
      }}
      onInput={(e) => setText(e.currentTarget.value)}
      onBlur={apply}
      onKeyDown={(e) => {
        if (props.onNudge && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
          e.preventDefault();
          apply();
          if (props.error) return;
          props.onNudge(e.key === 'ArrowUp' ? 1 : -1, e.shiftKey ? 'ten' : e.altKey ? 'fine' : 'step');
          before = props.live;
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          apply();
        } else if (e.key === 'Escape' && (text() !== null || props.error)) {
          e.preventDefault();
          e.stopPropagation();
          setText(null);
          clearError();
          e.currentTarget.value = fieldText(props.m, props.live);
        }
      }}
    />
  );
}

/** Swatch + hex field + a non-modal popover (Saved, Now, native picker; one undo step per native `change`). */
function ColorControl(props: {
  m: Tunable;
  id: string;
  live: number;
  saved: number;
  error: ParseError | null;
  setError: (e: ParseError | null) => void;
}): JSX.Element {
  const s = useStudio();
  const [open, setOpen] = createSignal(false);
  let swatch!: HTMLButtonElement;
  let pop: HTMLDivElement | undefined;
  let before = props.live;

  const close = (refocus: boolean): void => {
    setOpen(false);
    if (refocus) swatch.focus();
  };

  createEffect(() => {
    if (!open()) return;
    before = props.live;
    const onDown = (e: PointerEvent): void => {
      const target = e.target as Node;
      if (!pop?.contains(target) && !swatch.contains(target)) close(false);
    };
    document.addEventListener('pointerdown', onDown, true);
    onCleanup(() => document.removeEventListener('pointerdown', onDown, true));
  });

  return (
    <>
      <button
        ref={swatch}
        type="button"
        class="st-swatch"
        style={{ background: hex(props.live) }}
        aria-label={t('studio.color.swatch.sr', { label: props.m.label, hex: hex(props.live) })}
        aria-haspopup="dialog"
        aria-expanded={open() ? 'true' : 'false'}
        aria-describedby={`${props.id}-desc`}
        onClick={() => setOpen(!open())}
      />
      <TextField
        class="st-field st-field--hex"
        m={props.m}
        id={props.id}
        live={props.live}
        label={t('studio.color.hex.sr', { label: props.m.label })}
        error={props.error}
        setError={props.setError}
        onCommit={(v, b) => s.commit(props.m.key, b, v)}
      />
      <Show when={open()}>
        <div
          ref={pop}
          class="st-popover st-colorpop"
          role="dialog"
          aria-label={t('studio.color.popover.title', { label: props.m.label })}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              close(true);
            }
          }}
        >
          <div class="st-colorpop__swatches">
            <button
              type="button"
              class="st-colorpop__sw"
              aria-label={t('studio.color.saved.sr', { hex: hex(props.saved) })}
              onClick={() => s.commit(props.m.key, props.live, props.saved)}
            >
              <span class="st-colorpop__chip" style={{ background: hex(props.saved) }} />
              {t('studio.color.saved')}
            </button>
            <span class="st-colorpop__sw">
              <span class="st-colorpop__chip" style={{ background: hex(props.live) }} />
              {t('studio.color.now')}
            </span>
          </div>
          <label class="st-colorpop__row">
            {t('studio.color.pick')}
            <input
              class="st-colorpop__native"
              type="color"
              value={hex(props.live).toLowerCase()}
              onFocus={() => {
                before = props.live;
              }}
              onInput={(e) => s.preview(props.m.key, parseInt(e.currentTarget.value.slice(1), 16))}
              onChange={(e) => {
                const after = parseInt(e.currentTarget.value.slice(1), 16);
                s.commit(props.m.key, before, after);
                before = after;
              }}
            />
          </label>
        </div>
      </Show>
    </>
  );
}
