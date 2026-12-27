/** What every event has: its `type` tag. Each game declares its own union of event types over it. */
export interface BaseEvent {
  readonly type: string;
}

/** Where a system reports its events. A game's event array (Ember Run's `GameEvent[]`) is one, with no adapter. */
export interface EventSink<E extends BaseEvent> {
  push(event: E): unknown;
}
