import { createHash } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";

type Asset = { id: number; name: string; state: string; digest: string; content: Buffer };
type Release = { id: number; tag_name: string; assets: Asset[] };

/** The part of the API of GitHub that the backups use, for one repository. */
export async function startFakeGitHub(repository: string, token: string) {
  const state = { isPrivate: true, limitedRequests: 0, releases: [] as Release[] };
  let lastId = 0;
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks);
    const url = new URL(request.url!, "http://fake");
    const path = url.pathname.replace(`/repos/${repository}`, "");
    const answer = (status: number, value?: unknown, headers = {}) => {
      response.writeHead(status, headers);
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    const page = <Item>(items: Item[]) => {
      const size = Number(url.searchParams.get("per_page") ?? 30);
      const start = (Number(url.searchParams.get("page") ?? 1) - 1) * size;
      return items.slice(start, start + size);
    };
    const describe = ({ id, tag_name }: Release) => ({
      id,
      tag_name,
      upload_url: `http://${request.headers.host}/repos/${repository}/releases/${id}/assets{?name,label}`,
    });
    const describeAsset = ({ id, name, state, digest }: Asset) => ({ id, name, state, digest });

    if (request.headers.authorization !== `Bearer ${token}` || path === url.pathname) {
      return answer(404, { message: "Not Found" });
    }
    if (request.method !== "GET" && state.limitedRequests > 0) {
      state.limitedRequests--;
      return answer(403, { message: "Secondary rate limit" }, { "retry-after": "0" });
    }
    if (path === "") return answer(200, { private: state.isPrivate });
    if (path === "/releases") {
      if (request.method === "GET") return answer(200, page(state.releases).map(describe));
      const { tag_name } = JSON.parse(body.toString()) as Release;
      const release = { id: ++lastId, tag_name, assets: [] };
      state.releases.push(release);
      return answer(201, describe(release));
    }
    const [, assetId] = /^\/releases\/assets\/(\d+)$/.exec(path) ?? [];
    if (assetId) {
      const release = state.releases.find(({ assets }) => assets.some(({ id }) => id === +assetId));
      const asset = release?.assets.find(({ id }) => id === +assetId);
      if (!release || !asset) return answer(404, { message: "Not Found" });
      if (request.method === "DELETE") {
        release.assets = release.assets.filter((item) => item !== asset);
        return answer(204);
      }
      response.writeHead(200);
      return response.end(asset.content);
    }
    const [, releaseId] = /^\/releases\/(\d+)\/assets$/.exec(path) ?? [];
    const release = state.releases.find(({ id }) => id === Number(releaseId));
    if (!release) return answer(404, { message: "Not Found" });
    if (request.method === "GET") return answer(200, page(release.assets).map(describeAsset));
    const name = url.searchParams.get("name")!;
    if (release.assets.length >= 1000 || release.assets.some((asset) => asset.name === name)) {
      return answer(422, { message: "Validation Failed" });
    }
    const digest = `sha256:${createHash("sha256").update(body).digest("hex")}`;
    // GitHub changes the names that have other characters.
    const saved = name.replace(/[^\w.-]/g, ".");
    const asset = { id: ++lastId, name: saved, state: "uploaded", digest, content: body };
    release.assets.push(asset);
    return answer(201, describeAsset(asset));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    state,
    url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    stop: () => new Promise((resolve) => server.close(resolve)),
  };
}
