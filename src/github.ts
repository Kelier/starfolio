import { mapRepo, type Star } from "./repo";
import type { Account, Library, Repo } from "./types";

export class ImportError extends Error {}

/** 只提取用户标识，始终由程序构造 GitHub API 地址。 */
export function username(input: string): string {
	const value = input.trim();
	const profile = value.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([a-z0-9-]+)\/?(?:[?#].*)?$/i);
	const login = profile?.[1] ?? value.replace(/^@/, "");
	if (login.length > 39 || !/^([a-z0-9]+-)*[a-z0-9]+$/i.test(login))
		throw new ImportError("请输入 GitHub 用户名或个人主页链接。");
	return login;
}

/** 匿名读取公开数据，提示限额恢复时间。 */
async function request(path: string, signal: AbortSignal) {
	const res = await fetch("https://api.github.com" + path, {
		signal: AbortSignal.any([signal, AbortSignal.timeout(35000)]),
		credentials: "omit",
		cache: "no-store",
		headers: {
			Accept: path.includes("/starred?") ? "application/vnd.github.star+json" : "application/vnd.github+json",
		},
	});
	if (res.status === 404) throw new ImportError("找不到此账号，请检查用户名。");
	if (res.status === 429 || res.status === 403) {
		const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
		const when =
			reset > Date.now() ? new Date(reset).toLocaleTimeString("zh-CN", { hour12: false }) + " 后" : "稍后";
		throw new ImportError("GitHub 暂时限制了请求，请" + when + "重试。");
	}
	if (!res.ok) throw new ImportError("GitHub 暂时无法响应，请稍后重试。");
	return res;
}

/** 先解析账号，再按页读取；刷新时校验 ID，防止旧用户名易主。 */
export async function fetchStars(
	input: string,
	signal: AbortSignal,
	progress: (text: string) => void,
	expectedId?: number,
): Promise<Library> {
	const login = username(input);
	const profile = await request("/users/" + login, signal);
	const user = await profile.json();
	if (!Number.isSafeInteger(user.id) || !user.login || !user.avatar_url)
		throw new ImportError("无法识别该账号。");
	if (expectedId !== undefined && user.id !== expectedId)
		throw new ImportError("用户名对应的账号已变更，请重新导入。");
	const account: Account = { id: user.id, login: user.login, avatar: user.avatar_url };
	const repos = new Map<string, Repo>();
	let total = 1;
	for (let page = 1; page <= total; page++) {
		const res = await request(
			"/users/" + encodeURIComponent(account.login) + "/starred?per_page=100&page=" + page,
			signal,
		);
		const link = res.headers.get("link") || "";
		if (page === 1) total = Number(link.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] || 1);
		const entries: Star[] = await res.json();
		if (page === total && link.includes('rel="next"')) total++;
		if (!Array.isArray(entries) || (page < total && entries.length !== 100))
			throw new ImportError("收藏列表不完整，请重试。");
		for (const entry of entries) {
			const repo = mapRepo(entry);
			if (repos.has(repo.id)) throw new ImportError("导入过程中收藏发生了变化，请重试。");
			repos.set(repo.id, repo);
		}
		progress("第 " + page + " / " + total + " 页 · 已读取 " + repos.size + " 个仓库");
	}
	signal.throwIfAborted();
	return { ...account, syncedAt: new Date().toISOString(), repos: [...repos.values()] };
}
