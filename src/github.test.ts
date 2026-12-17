import { fetchStars, publicRepo } from "./github";

const STAR = {
	starred_at: "2026-12-17T01:00:00Z",
	repo: {
		node_id: "REPO",
		full_name: "example/demo",
		private: false,
		visibility: "public",
		description: null,
		owner: { avatar_url: "https://avatars.githubusercontent.com/u/1" },
		language: "Python",
		archived: false,
		pushed_at: null,
		stargazers_count: 5,
		forks_count: 1,
	},
};
afterEach(() => {
	jest.restoreAllMocks();
});

test("只允许公开数据进入快照", () => {
	expect(publicRepo(STAR).starredAt).toBe(STAR.starred_at);
	expect(() => publicRepo({ ...STAR, repo: { ...STAR.repo, private: true } })).toThrow();
	expect(() => publicRepo({ ...STAR, repo: { ...STAR.repo, visibility: "internal" } })).toThrow();
});
test("请求不带凭据且只访问公开 Star", async () => {
	const request = jest.spyOn(global, "fetch").mockResolvedValue(Response.json([STAR]));
	const library = await fetchStars(new AbortController().signal, () => {});
	expect(library.repos).toHaveLength(1);
	expect(request).toHaveBeenCalledWith(
		"https://api.github.com/users/Kelier/starred?per_page=100&page=1",
		expect.objectContaining({ credentials: "omit", headers: { Accept: "application/vnd.github.star+json" } }),
	);
});
test("分页失败时不返回部分数据", async () => {
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(
			Response.json(
				Array.from({ length: 100 }, (_, i) => ({ ...STAR, repo: { ...STAR.repo, node_id: String(i) } })),
				{ headers: { link: '<https://api.github.com/user/1/starred?per_page=100&page=2>; rel="last"' } },
			),
		)
		.mockResolvedValueOnce(new Response("", { status: 403 }));
	await expect(fetchStars(new AbortController().signal, () => {})).rejects.toThrow("403");
	expect(request).toHaveBeenCalledTimes(2);
});
