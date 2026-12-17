import { parseBackup } from "./backup";
import type { Library } from "./types";
const AVATAR = "https://avatars.githubusercontent.com/u/720?v=4";
const DATE = "2026-12-17T03:00:00Z";
const BACKUP: Library = {
	id: 720,
	login: "Octocat",
	avatar: AVATAR,
	syncedAt: DATE,
	repos: [
		{
			id: "abc",
			nameWithOwner: "example/repo",
			description: null,
			isPrivate: false,
			isArchived: false,
			starredAt: DATE,
			pushedAt: null,
			avatar: AVATAR,
			primaryLanguage: { name: "TypeScript", color: "#3178c6" },
			topics: ["web"],
			stargazerCount: 100,
			forkCount: 5,
		},
	],
};
test("公开收藏文件可往返，未知属性不会写入缓存", () => {
	const repo = BACKUP.repos[0];
	expect(
		parseBackup(
			JSON.stringify({
				...BACKUP,
				secret: "omit",
				repos: [{ ...repo, secret: "omit", primaryLanguage: { ...repo.primaryLanguage, secret: "omit" } }],
			}),
		),
	).toEqual(BACKUP);
});
test.each([
	{ id: "__proto__" },
	{ isPrivate: true },
	{ nameWithOwner: "example/.." },
	{ avatar: "https://example.com/track" },
	{ topics: [null] },
	{ starredAt: "x" },
	{ forkCount: -1 },
])("拒绝异常仓库 %p", (values) => {
	expect(() =>
		parseBackup(JSON.stringify({ ...BACKUP, repos: [{ ...BACKUP.repos[0], ...values }] })),
	).toThrow("文件无效");
});
test("拒绝损坏文件、重复仓库和无效身份", () => {
	for (const text of [
		"{",
		JSON.stringify({ ...BACKUP, id: 0 }),
		JSON.stringify({ ...BACKUP, repos: [...BACKUP.repos, ...BACKUP.repos] }),
	])
		expect(() => parseBackup(text)).toThrow("文件无效");
});
