import { describe, expect, it } from 'vitest';
import type { SyncFields } from '../../domain/taskSync';
import { fakeGoogle } from './fakeGoogle';
import { GoogleTasksClient } from './googleTasks';

const KEY = '0123456789abcdef0123456789abcdef';
const link = { url: 'https://script.google.com/macros/s/AKfy/exec', key: KEY };
const fields = (title: string, p: Partial<SyncFields> = {}): SyncFields => ({
  title,
  notes: '',
  due: '2026-12-28',
  done: false,
  ...p,
});

describe('Google Tasks through the real script', () => {
  it('creates its own list once, then creates, changes and deletes tasks in it', async () => {
    const google = fakeGoogle(KEY);
    const client = new GoogleTasksClient(link, google.fetch);
    const { listId, tasks } = await client.pull();
    expect(tasks).toEqual([]);
    expect((await client.pull()).listId).toBe(listId);
    expect(google.lists.map((l) => l.title)).toEqual(['Groceries', 'PO Pocket']);

    const made = await client.push(listId, [
      { op: 'create', taskId: 'a', fields: fields('One', { notes: 'n', done: true }) },
      { op: 'create', taskId: 'b', fields: fields('Two') },
      { op: 'create', taskId: 'c', fields: fields('Three') },
    ]);
    const [one, two] = made.map((r) => r.id!);
    await client.push(listId, [
      { op: 'update', taskId: 'a', remoteId: one!, fields: fields('One!') },
      { op: 'delete', taskId: 'b', remoteId: two! },
    ]);
    const after = await client.pull();
    expect(after.tasks).toMatchObject([
      { ...fields('One!'), deleted: false },
      { title: 'Two', deleted: true },
      { title: 'Three', deleted: false },
    ]);
    expect(google.items.other).toEqual([{ id: 'milk', title: 'Milk' }]);
  });

  it('cannot touch a task of another list, and reports each failure', async () => {
    const google = fakeGoogle(KEY);
    const client = new GoogleTasksClient(link, google.fetch);
    const { listId } = await client.pull();
    const res = await client.push(listId, [{ op: 'delete', taskId: 'x', remoteId: 'milk' }]);
    expect(res[0]?.ok).toBe(false);
    await expect(client.push('other', [])).rejects.toMatchObject({ code: 'script' });
    expect(google.items.other).toHaveLength(1);
  });

  it('tells what is missing in the setup', async () => {
    const code = async (f: typeof fetch, k = KEY) =>
      new GoogleTasksClient({ ...link, key: k }, f).pull().then(
        () => 'ok',
        (e: { code: string }) => e.code,
      );
    const answer = (body: string) => (async () => new Response(body)) as unknown as typeof fetch;
    const old = JSON.stringify({
      ok: false,
      error: 'script',
      message: 'Error: Unknown action',
    });
    expect(await code(fakeGoogle(KEY, { service: false }).fetch)).toBe('service_off');
    expect(await code(fakeGoogle(KEY).fetch, 'f'.repeat(32))).toBe('key');
    expect(await code(answer(old))).toBe('script_old');
    expect(await code(answer('<html>'))).toBe('access');
  });
});
