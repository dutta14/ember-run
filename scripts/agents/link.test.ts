// @vitest-environment node
import { openAgent } from './link.ts';

/** An agent that runs `script`. No spaces allowed: commands are split on them. */
const agent = (script: string, timeoutS = 10) => openAgent(`${process.execPath} -e ${script}`, timeoutS);

describe('external agent process', () => {
  it('passes lines both ways, in order', async () => {
    const { link, finish } = agent('process.stdin.pipe(process.stdout)');
    link.send('one');
    link.send('two');
    expect([await link.receive(), await link.receive()]).toEqual(['one', 'two']);
    finish();
  });

  it('delivers what an agent sent before it exited, then reports the exit', async () => {
    const { link } = agent('console.log("last");process.exitCode=3');
    expect(await link.receive()).toBe('last');
    await expect(link.receive()).rejects.toThrow('the agent exited early (code 3)');
    await expect(link.receive()).rejects.toThrow('the agent exited early (code 3)');
  });

  it('times out on a silent agent', async () => {
    const { link, kill } = agent('process.stdin.resume()', 0.05);
    await expect(link.receive()).rejects.toThrow('no message from the agent in 0.05 s');
    kill();
  });

  it('waits for a slow agent when the timeout is too long for a Node timer, instead of timing out at once', async () => {
    const { link, finish } = agent('setTimeout(()=>console.log("late"),50)', 1e10);
    expect(await link.receive()).toBe('late');
    finish();
  });

  it('reports a command that does not exist', async () => {
    await expect(openAgent('no-such-agent-command', 10).link.receive()).rejects.toThrow('could not start the agent');
  });
});
