import { bridgeScript } from '../../calendar/appsScript';

/**
 * Test helper: runs the real generated Apps Script against an in-memory Google account, and
 * answers like the deployed web app. Never imported by the app itself.
 */
export function fakeGoogle(key: string, { service = true } = {}) {
  type Item = Record<string, unknown> & { id: string };
  const lists: Item[] = [{ id: 'other', title: 'Groceries' }];
  const items: Record<string, Item[]> = { other: [{ id: 'milk', title: 'Milk' }] };
  let n = 0;
  let clock = Date.now();
  const stamp = () => new Date((clock += 1000)).toISOString();
  const find = (list: string, id: string) => {
    const t = items[list]?.find((x) => x.id === id);
    if (!t) throw new Error('Not found');
    return t;
  };
  const page = <T>(all: T[], token?: string) => {
    // Tiny pages, so paging is exercised.
    const from = Number(token ?? 0);
    const more = from + 2 < all.length;
    return { items: all.slice(from, from + 2), nextPageToken: more ? String(from + 2) : undefined };
  };
  const Tasks = {
    Tasklists: {
      list: (o: { pageToken?: string }) => page(lists, o.pageToken),
      insert: (l: { title: string }) => {
        const list = { ...l, id: `list-${++n}` };
        lists.push(list);
        items[list.id] = [];
        return list;
      },
    },
    Tasks: {
      list: (id: string, o: { pageToken?: string }) => page(items[id] ?? [], o.pageToken),
      insert: (t: object, id: string) => {
        const item = { ...t, id: `t-${++n}`, updated: stamp() };
        items[id]?.push(item);
        return item;
      },
      patch: (t: object, id: string, taskId: string) =>
        Object.assign(find(id, taskId), t, { updated: stamp() }),
      remove: (id: string, taskId: string) =>
        void Object.assign(find(id, taskId), { deleted: true, updated: stamp() }),
    },
  };
  const env = {
    Tasks: service ? Tasks : undefined,
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: {
      MimeType: { JSON: 'json' },
      createTextOutput: (text: string) => ({ setMimeType: () => text }),
    },
    CalendarApp: { getDefaultCalendar: () => ({ getName: () => 'me', getEvents: () => [] }) },
  };
  const doPost = new Function(...Object.keys(env), `${bridgeScript(key)}\nreturn doPost;`)(
    ...Object.values(env),
  ) as (e: object) => string;
  const post = (body: string) => doPost({ postData: { contents: body } });
  return {
    lists,
    items,
    post,
    /** The tasks of the PO Pocket list. */
    list: () => items[lists.find((l) => l.title === 'PO Pocket')?.id ?? ''] ?? [],
    edit: (id: string, patch: object) => {
      const t = Object.values(items)
        .flat()
        .find((x) => x.id === id);
      if (t) Object.assign(t, patch, { updated: stamp() });
    },
    fetch: (async (_url: string, init: RequestInit) =>
      new Response(post(String(init.body)))) as unknown as typeof fetch,
  };
}
