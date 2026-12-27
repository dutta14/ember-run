import { parseManifest } from '../content/manifest';
import { validateEntry } from '../content/schema';
import { AudioEngine, renderSoundOffline } from './AudioEngine';
import { FakeAudioContext } from './fakeAudio';
import { SOUNDS, type SoundDef, type SoundId } from './soundBank';
import { resolveSounds, sound, soundErrors } from './sounds';

const entry = (id: string): Record<string, unknown> => ({
  contract: 1,
  id,
  type: 'audio',
  critical: false,
  source: { kind: 'procedural', generator: 'sfx', params: {} },
  licence: { origin: 'authored', spdx: 'MIT', author: 'Ember Run' },
});
const manifest = (...ids: string[]) => parseManifest(Object.fromEntries(ids.map((id) => [`/content/audio/${id}.json`, entry(id)])), {}, validateEntry);

/** An offline context on the fake graph; renders silence of the requested length. */
class FakeOffline extends FakeAudioContext {
  constructor(
    _channels: number,
    private readonly length: number,
  ) {
    super();
  }
  startRendering(): Promise<{ length: number; numberOfChannels: number; getChannelData: () => Float32Array }> {
    const data = new Float32Array(this.length);
    return Promise.resolve({ length: this.length, numberOfChannels: 1, getChannelData: () => data });
  }
}

describe('audio/sounds.ts', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('resolves every SoundId to its sound bank recipe through the shipped audio entries, with no load problem', () => {
    for (const id of Object.keys(SOUNDS) as SoundId[]) expect(sound(id), id).toBe(SOUNDS[id]);
    expect(soundErrors()).toEqual([]);
  });

  it('reports one error for an entry that names no recipe, keeps the rest, and never throws', () => {
    const table = resolveSounds(manifest('sfx-jump', 'sfx-howl', 'jump'));
    expect([...table.recipes.keys()]).toEqual(['jump']);
    // The pm-spec §4 template: `<json>: sound "sfx-nope" names no recipe`.
    expect(table.errors).toEqual(['content/audio/jump.json: sound "jump" names no recipe', 'content/audio/sfx-howl.json: sound "sfx-howl" names no recipe']);
  });

  it('has no recipe for a SoundId without an entry, and carries the manifest problems', () => {
    const table = resolveSounds(parseManifest({ '/content/audio/sfx-land.json': { ...entry('sfx-land'), critical: 'no' } }, {}, validateEntry));
    expect(table.recipes.get('land')).toBeUndefined();
    expect(table.errors).toEqual(['content/audio/sfx-land.json: "critical" must be true or false (got "no")']);
  });

  it('is what live playback plays: the recipe the resolver returns builds the voice', () => {
    const build = vi.spyOn(SOUNDS.jump as SoundDef, 'build');
    const ctx = new FakeAudioContext();
    const engine = new AudioEngine(() => ctx.asContext());
    engine.unlock();
    expect(engine.play('jump')).toBe(true);
    expect(build).toHaveBeenCalledTimes(1);
  });

  it('is what the offline render plays: the recipe the resolver returns builds the voice', async () => {
    vi.stubGlobal('OfflineAudioContext', FakeOffline);
    const build = vi.spyOn(SOUNDS.dash as SoundDef, 'build');
    await renderSoundOffline('dash', {}, 0.2);
    expect(build).toHaveBeenCalledTimes(1);
    expect(build.mock.calls[0]?.[2]).toBe(0.05);
  });

  it.each(Object.keys(SOUNDS) as SoundId[])('plays %s live and offline from the recipe the resolver returns, with the same build arguments', async (id) => {
    vi.stubGlobal('OfflineAudioContext', FakeOffline);
    const build = vi.spyOn(SOUNDS[id] as SoundDef, 'build');
    await renderSoundOffline(id, { i: 1 }, 0.2);
    const ctx = new FakeAudioContext();
    const engine = new AudioEngine(() => ctx.asContext());
    engine.unlock();
    expect(engine.play(id, { i: 1 }), 'live play reaches the recipe').toBe(true);
    expect(build).toHaveBeenCalledTimes(2);
    const [offline, live] = build.mock.calls;
    expect([offline?.[1], offline?.[2]]).toEqual([{ i: 1 }, 0.05]);
    expect(live?.[1]).toEqual({ i: 1 });
  });

  it('drops a live sound and renders offline without throwing for a SoundId the resolver has no recipe for', async () => {
    vi.resetModules();
    vi.doMock('./sounds', () => ({ sound: () => undefined }));
    vi.stubGlobal('OfflineAudioContext', FakeOffline);
    const mocked = await import('./AudioEngine');
    const ctx = new FakeAudioContext();
    const engine = new mocked.AudioEngine(() => ctx.asContext());
    engine.unlock();
    expect(engine.play('jump')).toBe(false);
    await expect(mocked.renderSoundOffline('jump', {}, 0.2)).resolves.toMatchObject({ id: 'jump' });
    vi.doUnmock('./sounds');
  });
});
