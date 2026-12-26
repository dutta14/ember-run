import { stageContent } from './prelude';

const ctl = vi.hoisted(() => ({ errors: [] as string[] }));
vi.mock('../../../audio/sounds', () => ({ soundErrors: () => ctl.errors }));

/** Stage the content, read the loader's errors before any build settles, then abandon the start. */
function errorsAtStart(): string[] {
  const staged = stageContent({ quality: 'low', swaps: [] }, (c) => c);
  staged.ready.catch(() => undefined);
  const errors = [...staged.attach().loader.errors];
  staged.abandon();
  return errors;
}

describe('stageContent: the sound resolver surfaces through the content loader (QA finding 3)', () => {
  it('lists a bad shipped sound entry in the loader errors (content.errors) without throwing', () => {
    ctl.errors = ['content/audio/sfx-howl.json: sound "sfx-howl" names no recipe'];
    expect(errorsAtStart()).toEqual(['content/audio/sfx-howl.json: sound "sfx-howl" names no recipe']);
  });

  it('adds nothing when every sound entry resolves', () => {
    ctl.errors = [];
    expect(errorsAtStart()).toEqual([]);
  });
});
