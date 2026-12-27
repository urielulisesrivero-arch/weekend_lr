import { createHash } from "node:crypto";
import { readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import {
  finishedBackups,
  indexKey,
  oldBackupKeys,
  partKey,
  unneededFileKeys,
  type Index,
} from "./layout.ts";
import { env } from "./services.ts";

/** A place that has backups. The private repository and the disk have the same files. */
export type Store = {
  list(): Promise<string[]>;
  read(key: string): Promise<Uint8Array>;
  write(key: string, content: Uint8Array | string): Promise<void>;
  remove(key: string): Promise<void>;
};

/** The most files that GitHub allows in a release. */
const RELEASE_FILES = 1000;

type Release = { id: number; tag_name: string; upload_url: string };
type Asset = { id: number; name: string; state: string; digest?: string | null };

const explainConnection = (cause: unknown): never => {
  throw new Error("Could not connect to GitHub. Check the internet connection and run it again", {
    cause,
  });
};

/** The releases of a private repository, because they have no limit of total size. */
export async function openRepository(): Promise<Store> {
  const api = process.env.GITHUB_API_URL || "https://api.github.com";
  const repository = `${api}/repos/${env("BACKUP_REPOSITORY")}`;
  const token = env("BACKUP_TOKEN");
  // GitHub asks for a second between changes.
  const pause = new URL(api).protocol === "https:" ? 1000 : 0;

  async function request(url: string, options: RequestInit = {}, attempt = 1): Promise<Response> {
    const response = await fetch(url, {
      ...options,
      headers: {
        accept: "application/vnd.github+json",
        "x-github-api-version": "2022-11-28",
        ...options.headers,
        authorization: `Bearer ${token}`,
      },
    }).catch(explainConnection);
    if (response.ok) return response;
    const seconds = Number(response.headers.get("retry-after") ?? 60);
    const isLimit =
      response.status === 429 || (response.status === 403 && response.headers.has("retry-after"));
    if (isLimit && attempt < 4 && seconds <= 120) {
      await wait(seconds * 1000);
      return request(url, options, attempt + 1);
    }
    const { message } = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(`GitHub answered ${response.status} to the backups repository: ${message}`);
  }

  async function listAll<Item>(url: string) {
    const items: Item[] = [];
    for (let page = 1; ; page++) {
      const response = await request(`${url}?per_page=100&page=${page}`);
      const next = (await response.json()) as Item[];
      items.push(...next);
      if (next.length < 100) return items;
    }
  }

  const { private: isPrivate } = (await (await request(repository)).json()) as { private: boolean };
  if (!isPrivate) throw new Error("The repository of the backups has to be private");

  const releases: { release: Release; assets: Map<string, Asset> }[] = [];
  for (const release of await listAll<Release>(`${repository}/releases`)) {
    const assets = await listAll<Asset>(`${repository}/releases/${release.id}/assets`);
    releases.push({ release, assets: new Map(assets.map((asset) => [asset.name, asset])) });
  }
  const find = (key: string) => releases.find(({ assets }) => assets.has(key))?.assets;

  async function remove(key: string) {
    const assets = find(key);
    if (!assets) return;
    await request(`${repository}/releases/assets/${assets.get(key)!.id}`, { method: "DELETE" });
    assets.delete(key);
    await wait(pause);
  }

  async function findRoom() {
    const withRoom = releases.find(({ assets }) => assets.size < RELEASE_FILES);
    if (withRoom) return withRoom;
    const response = await request(`${repository}/releases`, {
      method: "POST",
      body: JSON.stringify({ tag_name: `backups-${Date.now()}`, name: "Backups" }),
    });
    const created = { release: (await response.json()) as Release, assets: new Map() };
    releases.push(created);
    return created;
  }

  return {
    // An upload that failed can leave an empty file.
    list: async () =>
      releases.flatMap(({ assets }) =>
        [...assets.values()].filter(({ state }) => state === "uploaded").map(({ name }) => name),
      ),
    async read(key) {
      const asset = find(key)?.get(key);
      if (!asset) throw new Error(`The backups do not have ${key}`);
      const response = await request(`${repository}/releases/assets/${asset.id}`, {
        headers: { accept: "application/octet-stream" },
      });
      const content = new Uint8Array(await response.arrayBuffer().catch(explainConnection));
      const digest = `sha256:${createHash("sha256").update(content).digest("hex")}`;
      if (asset.digest && asset.digest !== digest)
        throw new Error(`${key} did not arrive complete`);
      return content;
    },
    async write(key, content) {
      await remove(key);
      const { release, assets } = await findRoom();
      const url = release.upload_url.replace(/\{.*$/, "");
      const response = await request(`${url}?name=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "content-type": "application/octet-stream" },
        body: Buffer.from(content),
      });
      assets.set(key, (await response.json()) as Asset);
      await wait(pause);
    },
    remove,
  };
}

/** A folder of a disk. */
export async function openFolder(folder: string): Promise<Store> {
  const list = () => readdir(folder);
  await list().catch(() => {
    throw new Error(`There is no folder ${folder}. Connect the disk, or create the folder`);
  });
  return {
    list,
    read: (key) => readFile(join(folder, key)),
    async write(key, content) {
      // If someone disconnects the disk in the middle, the file is not there with half of it.
      const part = join(folder, partKey(key));
      await writeFile(part, content, { flush: true });
      await rename(part, join(folder, key));
    },
    remove: (key) => rm(join(folder, key)),
  };
}

export async function readIndex(store: Store, name: string) {
  return JSON.parse(new TextDecoder().decode(await store.read(indexKey(name)))) as Index;
}

/** Call it only after a backup that worked, so there is always one. Returns how many it deleted. */
export async function deleteOld(store: Store, now: Date, days: number) {
  const keys = await store.list();
  const old = oldBackupKeys(keys, now, days);
  for (const key of old) await store.remove(key);
  const indexes: Index[] = [];
  for (const name of finishedBackups(keys.filter((key) => !old.includes(key)))) {
    indexes.push(await readIndex(store, name));
  }
  const files = unneededFileKeys(keys, indexes);
  for (const key of files) await store.remove(key);
  return old.length + files.length;
}
