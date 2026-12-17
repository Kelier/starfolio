import type { Checkpoint } from "./storage";
import { fetchStars, username } from "./github";
import { mapRepo, type Star } from "./repo";

const PROFILE = { login: "Octocat", id: 720, avatar_url: "https://avatars.githubusercontent.com/u/720" };
const STAR: Star = {
	starred_at: "2026-12-17T01:00:00Z",
	repo: {
		node_id: "a",
		full_name: "example/project",
		visibility: "public",
		private: false,
		description: null,
		owner: { avatar_url: PROFILE.avatar_url },
		language: "TypeScript",
		archived: false,
		pushed_at: null,
		topics: [],
		stargazers_count: 99,
		forks_count: 3,
	},
};
const FIRST = Array.from({ length: 100 }, (_, i) => ({
	...STAR,
	repo: { ...STAR.repo, node_id: String(i) },
}));
const NEXT = {
	headers: {
		Link: '<https://api.github.com/user/720/starred?per_page=100&page=2>; rel="next", <https://api.github.com/user/720/starred?per_page=100&page=2>; rel="last"',
	},
};
const signal = new AbortController().signal;

afterEach(() => {
	jest.restoreAllMocks();
});

test.each([
	"octocat",
	" @octocat ",
	"https://github.com/octocat",
	"github.com/octocat/",
	"https://github.com/stars/octocat",
	"https://github.com/octocat?tab=stars",
	"https://www.github.com/octocat?tab=stars",
])("从 %s 提取用户名", (value) => {
	expect(username(value)).toBe("octocat");
});
test.each([
	"",
	"-octocat",
	"https://github.com/octocat/demo",
	"https://github.com.evil.test/user",
	"https://example.org/octocat",
	"a--b",
	"x".repeat(40),
])("拒绝无效用户名和非个人主页 %s", (value) => {
	expect(() => username(value)).toThrow("用户名");
});
test("匿名按顺序读取所有分页，保留账号 ID 及收藏时间", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(PROFILE))
		.mockResolvedValueOnce(Response.json(FIRST, NEXT))
		.mockResolvedValueOnce(Response.json([STAR]));
	const progress = jest.fn();
	const result = await fetchStars("https://github.com/octocat?tab=stars", signal, progress);
	expect(request.mock.calls.map(([url]) => url)).toEqual([
		"https://api.github.com/users/octocat",
		"https://api.github.com/users/Octocat/starred?per_page=100&page=1",
		"https://api.github.com/users/Octocat/starred?per_page=100&page=2",
	]);
	expect(request.mock.calls[1][1]).toMatchObject({
		credentials: "omit",
		headers: { Accept: "application/vnd.github.star+json" },
	});
	expect(result.repos).toHaveLength(101);
	expect(result.id).toBe(PROFILE.id);
	expect(result.repos[100].starredAt).toBe(STAR.starred_at);
	expect(progress).toHaveBeenCalledTimes(2);
});
test("空收藏也是有效的分析结果", async () => {
	jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(PROFILE))
		.mockResolvedValueOnce(Response.json([]));
	expect((await fetchStars("Octocat", signal, jest.fn())).repos).toEqual([]);
});
test("刷新时阻止同名账号覆盖其他人的收藏", async () => {
	jest.spyOn(global, "fetch").mockResolvedValueOnce(Response.json(PROFILE));
	await expect(fetchStars("Octocat", signal, jest.fn(), 721)).rejects.toThrow("变更");
});
test("中途限流时不返回残缺的列表", async () => {
	jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(PROFILE))
		.mockResolvedValueOnce(Response.json(FIRST, NEXT))
		.mockResolvedValueOnce(new Response(null, { status: 403 }));
	await expect(fetchStars("octocat", signal, jest.fn())).rejects.toThrow("限制");
});
test("标明不存在的账号", async () => {
	jest.spyOn(global, "fetch").mockResolvedValueOnce(new Response(null, { status: 404 }));
	await expect(fetchStars("unknown", signal, jest.fn())).rejects.toThrow("找不到");
});
test("只允许公开仓库", () => {
	expect(() => mapRepo({ ...STAR, repo: { ...STAR.repo, private: true } })).toThrow();
	expect(() => mapRepo({ ...STAR, repo: { ...STAR.repo, visibility: "internal" } })).toThrow();
});

/** 构造发生在多页大收藏之间的网络中断。 */
function pages() {
	const second = FIRST.map((item) => ({ ...item, repo: { ...item.repo, node_id: "b" + item.repo.node_id } }));
	const third = FIRST.map((item) => ({ ...item, repo: { ...item.repo, node_id: "c" + item.repo.node_id } }));
	const nextLink = {
		headers: { Link: '<https://api.github.com/user/720/starred?per_page=100&page=4>; rel="next"' },
	};
	const firstPage = () =>
		Response.json(FIRST, {
			headers: {
				Link: '<https://api.github.com/user/720/starred?per_page=100&page=2>; rel="next", <https://api.github.com/user/720/starred?per_page=100&page=4>; rel="last"',
			},
		});
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json(PROFILE))
		.mockResolvedValueOnce(firstPage())
		.mockResolvedValueOnce(Response.json(second, nextLink))
		.mockResolvedValueOnce(Response.json(third, nextLink))
		.mockRejectedValueOnce(new Error("网络中断"))
		.mockResolvedValueOnce(Response.json(PROFILE))
		.mockResolvedValueOnce(firstPage());
	let partial: Checkpoint | null = null;
	/** 模拟浏览器保存的进度。 */
	async function save(id: number, next?: Checkpoint | null) {
		if (id !== PROFILE.id) throw new Error("不能跨账号读取进度");
		if (next !== undefined) partial = next;
		return partial;
	}
	return { request, save, second, third, nextLink };
}

test("中断后核对首尾页，跳过中间页并保留顺序", async () => {
	const { request, save, third, second, nextLink } = pages();
	await expect(fetchStars("octocat", signal, jest.fn(), undefined, save)).rejects.toThrow("已保存 300");
	request.mockResolvedValueOnce(Response.json(third, nextLink)).mockResolvedValueOnce(Response.json([STAR]));
	const library = await fetchStars("octocat", signal, jest.fn(), undefined, save);
	expect(library.repos).toEqual([...FIRST, ...second, ...third, STAR].map(mapRepo));
	expect(request.mock.calls.slice(6).map(([url]) => new URL(String(url)).searchParams.get("page"))).toEqual([
		"1",
		"3",
		"4",
	]);
});

test("中断后若边界变化则清除进度，不能拼接两份不同的收藏", async () => {
	const { request, save, third, nextLink } = pages();
	await expect(fetchStars("octocat", signal, jest.fn(), undefined, save)).rejects.toThrow("已保存 300");
	request.mockResolvedValueOnce(Response.json(third.reverse(), nextLink));
	await expect(fetchStars("octocat", signal, jest.fn(), undefined, save)).rejects.toThrow("已变化");
	expect(await save(PROFILE.id)).toBeNull();
});

test("遵守重试时间，换账号也不会重复请求，到期后正常恢复", async () => {
	const descriptor = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
	const memory = new Map();
	Object.defineProperty(globalThis, "localStorage", {
		value: { getItem: memory.get.bind(memory), setItem: memory.set.bind(memory) },
		configurable: true,
	});
	try {
		const now = Date.now();
		const clock = jest.spyOn(Date, "now").mockReturnValue(now);
		const request = jest
			.spyOn(global, "fetch")
			.mockResolvedValueOnce(new Response(null, { status: 429, headers: { "Retry-After": "90" } }))
			.mockResolvedValueOnce(Response.json(PROFILE))
			.mockResolvedValueOnce(Response.json([]));
		await expect(fetchStars("octocat", signal, jest.fn())).rejects.toThrow("暂时限制");
		clock.mockReturnValue(now + 80000);
		await expect(fetchStars("other", signal, jest.fn())).rejects.toThrow("暂时限制");
		expect(request).toHaveBeenCalledTimes(1);
		clock.mockReturnValue(now + 91000);
		expect((await fetchStars("octocat", signal, jest.fn())).repos).toEqual([]);
	} finally {
		if (descriptor) Object.defineProperty(globalThis, "localStorage", descriptor);
		else Reflect.deleteProperty(globalThis, "localStorage");
	}
});
