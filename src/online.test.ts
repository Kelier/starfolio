import stars from "../netlify/functions/stars";
import { analyze } from "./online";
import { type Batch, type Page } from "./public";
import { type Repo } from "./types";

const ACCOUNT = { id: 123, login: "Octocat", avatar: "https://avatars.githubusercontent.com/u/123" };
const USER = { ...ACCOUNT, avatar_url: ACCOUNT.avatar, email: "omit" };
const SYNCED_AT = "2026-12-17T04:00:00Z";
const SIGNAL = new AbortController().signal;
const ENDPOINT = "https://example.org/api/stars/octocat/1";
const STAR = {
	starred_at: SYNCED_AT,
	repo: {
		node_id: "abc",
		full_name: "example/demo",
		private: false,
		visibility: "public",
		owner: { avatar_url: ACCOUNT.avatar },
		stargazers_count: 7,
		forks_count: 1,
	},
};

/** 构造跨批次的分页结果。 */
function batch(start: number): Batch {
	const pages: Page[] = [];
	for (let number = start; number <= Math.min(7, start + 5); number++) {
		const repos = Array.from(
			{ length: number === 7 ? 3 : 100 },
			(_, i) => ({ id: number + "-" + i, starredAt: SYNCED_AT }) as Repo,
		);
		pages.push({ repos, last: 7, more: number < 7 });
	}
	return { start, account: ACCOUNT, syncedAt: SYNCED_AT, pages };
}
afterEach(() => {
	jest.restoreAllMocks();
});

test("服务端仅查询公开接口，响应按白名单投影并缓存", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(USER))
		.mockResolvedValueOnce(Response.json([STAR]));
	const res = await stars(new Request(ENDPOINT, { headers: { Authorization: "unused" } }));
	expect(res.status).toBe(200);
	expect(res.headers.get("Netlify-CDN-Cache-Control")).toContain("durable");
	expect(request.mock.calls.map(([url]) => url)).toEqual([
		"https://api.github.com/users/octocat",
		"https://api.github.com/users/Octocat/starred?per_page=100&page=1",
	]);
	expect(request.mock.calls[0][1]?.headers).not.toHaveProperty("Authorization");
	const body = await res.json();
	expect(body.account).toEqual(ACCOUNT);
	expect(body.pages[0].repos[0].starredAt).toEqual(SYNCED_AT);
});

test.each([
	"/api/stars/a--b/1",
	"/api/stars/octocat/2",
	"/api/stars/octocat/1?url=x",
	"/api/stars/example.com/1",
	"/api/stars/abc/0",
])("拒绝非规范查询 %s", async (path) => {
	const request = jest.spyOn(global, "fetch");
	expect((await stars(new Request(new URL(path, ENDPOINT)))).status).toBe(400);
	expect(request).not.toHaveBeenCalled();
});

test("服务端不会缓存私有数据或不完整的结果", async () => {
	jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(USER))
		.mockResolvedValueOnce(Response.json([{ ...STAR, repo: { ...STAR.repo, private: true } }]));
	const res = await stars(new Request(ENDPOINT));
	expect(res.status).toBe(502);
	expect(res.headers.get("Cache-Control")).toBe("no-store");
	expect(await res.text()).not.toContain("example/demo");
});

test("根据链接在线分析多个批次，保留服务端采集时间", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(batch(1)))
		.mockResolvedValueOnce(Response.json(batch(7)));
	const data = await analyze("https://github.com/Octocat?tab=stars", SIGNAL, jest.fn());
	expect(request.mock.calls.map(([url]) => url)).toEqual(["/api/stars/octocat/1", "/api/stars/octocat/7"]);
	expect(data.repos).toHaveLength(603);
	expect(data.syncedAt).toBe(SYNCED_AT);
});

test("服务端异常时自动尝试浏览器公开 API", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(new Response(null, { status: 502 }))
		.mockResolvedValueOnce(Response.json(USER))
		.mockResolvedValueOnce(Response.json([STAR]));
	const data = await analyze("@octocat", SIGNAL, jest.fn());
	expect(data.repos).toHaveLength(1);
	expect(request.mock.calls[1][0]).toBe("https://api.github.com/users/octocat");
});

test("账号不存在时直接反馈，不重复直连", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json({ error: "missing" }, { status: 404 }));
	await expect(analyze("unknown", SIGNAL, jest.fn())).rejects.toThrow("找不到");
	expect(request).toHaveBeenCalledTimes(1);
});

test("不同账号的分页不能拼在同一份结果中", async () => {
	const other = { ...batch(7), account: { ...ACCOUNT, id: 999 } };
	jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(batch(1)))
		.mockResolvedValueOnce(Response.json(other));
	await expect(analyze("Octocat", SIGNAL, jest.fn())).rejects.toThrow("变化");
});

test("取消后不再请求其他数据源", async () => {
	const controller = new AbortController();
	const request = jest.spyOn(global, "fetch").mockImplementationOnce(async () => {
		controller.abort();
		throw new Error();
	});
	await expect(analyze("Octocat", controller.signal, jest.fn())).rejects.toMatchObject({
		name: "AbortError",
	});
	expect(request).toHaveBeenCalledTimes(1);
});
