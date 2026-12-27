import { mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { startFakeGitHub } from "../../tests/backup/fake-github.ts";
import { dataKey, fileKey, indexKey } from "./layout.ts";
import { deleteOld, openFolder, openRepository, type Store } from "./stores.ts";

let github: Awaited<ReturnType<typeof startFakeGitHub>>;
let folder: string;
beforeEach(async () => {
  github = await startFakeGitHub("owner/backups", "token");
  vi.stubEnv("GITHUB_API_URL", github.url);
  vi.stubEnv("BACKUP_REPOSITORY", "owner/backups");
  vi.stubEnv("BACKUP_TOKEN", "token");
  folder = await mkdtemp(join(tmpdir(), "backups-"));
});
afterEach(async () => {
  vi.unstubAllEnvs();
  await github.stop();
  await rm(folder, { recursive: true });
});

const read = async (store: Store, key: string) => new TextDecoder().decode(await store.read(key));

it.each(["repository", "folder"])(
  "saves, reads, replaces, and deletes in the %s",
  async (place) => {
    const open = () => (place === "folder" ? openFolder(folder) : openRepository());
    const store = await open();
    await store.write("a.json", "one");
    await store.write("a.json", "two");
    await store.write("b.json", "three");
    await store.remove("b.json");
    for (const same of [store, await open()]) {
      expect(await same.list()).toEqual(["a.json"]);
      expect(await read(same, "a.json")).toBe("two");
    }
  },
);

it("never uses a public repository", async () => {
  github.state.isPrivate = false;
  await expect(openRepository()).rejects.toThrow("has to be private");
});

it("does not show the token when it does not work", async () => {
  vi.stubEnv("BACKUP_TOKEN", "expired-token");
  await expect(openRepository()).rejects.toThrow(/^GitHub answered 404 .*Not Found$/);
});

it("explains it when there is no connection", async () => {
  const store = await openRepository();
  await store.write("a", "1");
  await github.stop();
  await expect(store.read("a")).rejects.toThrow("Check the internet connection");
  await expect(openRepository()).rejects.toThrow("Check the internet connection");
});

it("starts another release when one is full", async () => {
  await (await openRepository()).write("first", "1");
  const [release] = github.state.releases;
  const [asset] = release!.assets;
  for (let i = 1; i < 1000; i++) release!.assets.push({ ...asset!, id: -i, name: `file-${i}` });
  await (await openRepository()).write("last", "2");
  expect(github.state.releases).toHaveLength(2);
  const store = await openRepository();
  expect(await store.list()).toHaveLength(1001);
  expect(await read(store, "last")).toBe("2");
});

it("waits when GitHub asks for it", async () => {
  const store = await openRepository();
  github.state.limitedRequests = 2;
  await store.write("a", "1");
  expect(await read(store, "a")).toBe("1");
});

it("does not count an upload that failed, and does it again", async () => {
  await (await openRepository()).write("a", "1");
  github.state.releases[0]!.assets[0]!.state = "starter";
  const store = await openRepository();
  expect(await store.list()).toEqual([]);
  await store.write("a", "2");
  expect(await store.list()).toEqual(["a"]);
});

it("notices a file that did not arrive complete", async () => {
  const store = await openRepository();
  await store.write("a", "complete");
  github.state.releases[0]!.assets[0]!.content = Buffer.from("comp");
  await expect(store.read("a")).rejects.toThrow("did not arrive complete");
});

it("says when the disk is not connected", async () => {
  await expect(openFolder(join(folder, "missing"))).rejects.toThrow("Connect the disk");
});

it("deletes the old backups of the disk, and nothing else that is there", async () => {
  const store = await openFolder(folder);
  const [first, both, last] = ["1", "2", "3"].map((name) => fileKey({ bucket: "news", name }));
  const old = "2026-12-01T07-23-00Z";
  const recent = "2026-12-20T07-23-00Z";
  for (const key of [first!, both!, last!]) await store.write(key, "file");
  for (const [name, files] of [
    [old, [first, both]],
    [recent, [both, last]],
  ] as const) {
    await store.write(dataKey(name), "data");
    await store.write(indexKey(name), JSON.stringify({ files }));
  }
  const others = ["code.zip", "2020.json", "photo.age"];
  for (const name of others) await writeFile(join(folder, name), "mine");

  expect(await deleteOld(store, new Date("2026-12-27T12:00:00Z"), 14)).toBe(3);
  expect((await readdir(folder)).sort()).toEqual(
    [...others, both, last, dataKey(recent), indexKey(recent)].sort(),
  );
});
