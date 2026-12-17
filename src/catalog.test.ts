import { dayOf, DEFAULTS, filterItems, indexRepo, type Filters } from "./catalog";
import type { Repo } from "./types";

const SAMPLE: Repo = {
	id: "example",
	nameWithOwner: "author/studio",
	description: "Create a cinematic short film with Claude Code and Blender.",
	avatar: "",
	isArchived: false,
	isPrivate: false,
	topics: [],
	primaryLanguage: { name: "Python", color: null },
	starredAt: "2026-12-17T10:00:00",
	pushedAt: "2026-10-01T10:00:00",
	forkCount: 2,
	stargazerCount: 20,
};
const TODAY = dayOf(new Date(SAMPLE.starredAt));
const MOVIE = indexRepo(SAMPLE);
const MOTION = indexRepo({
	...SAMPLE,
	id: "animation",
	nameWithOwner: "author/motion",
	topics: ["webgl", "animation", "motion-graphics", "claude-code", "agent-skills"],
	description: "Make games and 3D animations with Claude Code",
	starredAt: "2026-12-11T11:00:00",
	pushedAt: SAMPLE.starredAt,
	stargazerCount: 50,
});
const OLD = indexRepo(
	{
		...SAMPLE,
		id: "old",
		starredAt: "2026-12-10T23:59:59",
		pushedAt: null,
		description: null,
		primaryLanguage: null,
	},
	{ later: true },
);
const DATA = [MOVIE, MOTION, OLD];

/** 复用界面的默认筛选条件。 */
function find(patch: Partial<Filters>) {
	return filterItems(DATA, { ...DEFAULTS, ...patch }, TODAY).map((r) => r.id);
}

test("优先识别实际用途，保留多个可组合的工具标签", () => {
	expect(MOVIE.category).toBe("视频与剪辑");
	expect(MOVIE.tools).toEqual(["Claude Code", "Blender"]);
	expect(MOTION.category).toBe("动画与三维");
	expect(OLD.category).toBe("待分类");
});
test("搜索组合作者、主题、工具、中文领域和语言，不区分大小写", () => {
	expect(
		find({ query: "AuThor 动画 WEBGL", tool: "Claude Code", kind: "Skill", language: "Python" }),
	).toEqual(["animation"]);
	expect(find({ query: "film", tool: "Codex" })).toEqual([]);
	expect(find({ query: "短片 三维" })).toEqual(["example"]);
});
test("人工改类、备注检索、回顾及恢复自动分类", () => {
	const manual = indexRepo(SAMPLE, { category: "学习与资源", note: "电影案例", reviewed: true });
	expect(manual.category).toBe("学习与资源");
	expect(manual.automatic).toBe(MOVIE.category);
	expect(filterItems([manual], { ...DEFAULTS, scope: "已回顾", query: "案例" }, TODAY)).toHaveLength(1);
	expect(indexRepo(SAMPLE, { ...manual.mark, category: undefined }).category).toBe(MOVIE.category);
	expect(find({ scope: "稍后看" })).toEqual(["old"]);
});
test("最近七天按本地自然日计算，区分收藏和推送，忽略缺失的推送", () => {
	expect(find({ scope: "近 7 天收藏" })).toEqual(["example", "animation"]);
	expect(find({ scope: "近 7 天更新" })).toEqual(["animation"]);
	expect(find({ date: TODAY - 6 })).toEqual(["animation"]);
});
test("排序不改变默认快照，空推送放最后", () => {
	expect(find({ order: "最近推送" })).toEqual(["animation", "example", "old"]);
	expect(find({ order: "最多 Star" })[0]).toBe("animation");
	expect(find({ order: "最早收藏" })[0]).toBe("old");
	expect(find({})).toEqual(["example", "animation", "old"]);
});
