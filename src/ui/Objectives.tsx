import { For, Show, type JSX } from 'solid-js';
import { LEVEL_1_OBJECTIVES, type ObjectiveId } from '../config/rules/world';
import { t } from '../copy';
import { Icon } from './icons';

interface ObjectivesProps {
  objectives: Record<ObjectiveId, boolean>;
  /** Ids completed during the run that just ended (Run Over only). */
  fresh?: readonly ObjectiveId[];
  headingId: string;
  class?: string;
}

/** Level 1 objective list, shared by Title, Pause and Run Over. */
export function Objectives(props: ObjectivesProps): JSX.Element {
  const allDone = (): boolean => LEVEL_1_OBJECTIVES.every((o) => props.objectives[o.id]);
  const isNew = (id: ObjectiveId): boolean => props.fresh?.includes(id) ?? false;
  return (
    <section class={`obj ${props.class ?? ''}`} aria-labelledby={props.headingId} data-complete={allDone()}>
      <h2 id={props.headingId} class="obj-heading">
        <Show when={allDone()} fallback={t('title.objectivesHeading')}>
          <Icon name="star" size={14} class="obj-heading-icon" />
          {t('title.levelComplete')}
        </Show>
      </h2>
      <ul class="obj-list">
        <For each={LEVEL_1_OBJECTIVES}>
          {(o) => {
            const done = (): boolean => props.objectives[o.id];
            return (
              <li class="obj-item" data-done={done()} data-new={isNew(o.id)}>
                <Icon name={done() ? 'checkCircle' : 'circle'} size={20} class="obj-icon" />
                <span class="obj-text">{t(`obj.${o.id}`)}</span>
                <span class="sr-only">
                  , {done() ? t('obj.state.done') : t('obj.state.todo')}
                  {isNew(o.id) ? `, ${t('a11y.newThisRun')}` : ''}
                </span>
                <Show when={isNew(o.id)}>
                  <span class="obj-new" aria-hidden="true">
                    {t('obj.state.new')}
                  </span>
                </Show>
              </li>
            );
          }}
        </For>
      </ul>
      <Show when={allDone() && props.fresh === undefined && props.headingId === 'obj-heading'}>
        <p class="obj-sub">{t('title.levelCompleteSub')}</p>
      </Show>
    </section>
  );
}
