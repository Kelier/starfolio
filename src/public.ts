import { mapRepo, type Star } from "./repo";
import type { Account, Repo } from "./types";

export class ImportError extends Error {}
export class MissingAccount extends ImportError {}
export class RateLimit extends ImportError {
	constructor(public until: number) {
		super(
			"GitHub 暂时限制了请求，" +
				new Date(until).toLocaleTimeString("zh-CN", { hour12: false }) +
				" 后可重试。",
		);
	}
}
export interface Page {
	repos: Repo[];
	last: number;
	more: boolean;
}
export interface Source {
	profile: (login: string, signal: AbortSignal) => Promise<Account>;
	page: (account: Account, page: number, signal: AbortSignal) => Promise<Page>;
}
export const BATCH_SIZE = 6;
export interface Batch {
	account: Account;
	start: number;
	pages: Page[];
	syncedAt: string;
}

/** 只提取用户标识，始终由程序构造 GitHub API 地址。 */
export function username(input: string): string {
	const value = input.trim();
	const profile = value.match(
		/^(?:https?:\/\/)?(?:www\.)?github\.com\/(?:stars\/)?([a-z0-9-]+)\/?(?:[?#].*)?$/i,
	);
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
	if (res.status === 404) throw new MissingAccount("找不到此账号，请检查用户名。");
	if (res.status === 429 || res.status === 403) {
		const retry = res.headers.get("retry-after");
		const remaining = res.headers.get("x-ratelimit-remaining");
		if (res.status === 403 && remaining !== "0" && !retry) {
			const body = await res.text();
			if (body && !/rate limit/i.test(body))
				throw new ImportError("GitHub 拒绝了本次请求，请确认账号是否公开。");
		}
		const reset = Number(res.headers.get("x-ratelimit-reset")) * 1000;
		const delay = retry
			? Number.isFinite(Number(retry))
				? Date.now() + Number(retry) * 1000
				: Date.parse(retry)
			: 0;
		const until = Math.max(remaining === "0" || remaining === null ? reset || 0 : 0, delay || 0);
		const retryAt = until > Date.now() ? until : Date.now() + 60000;
		throw new RateLimit(retryAt);
	}
	if (!res.ok) throw new ImportError("GitHub 暂时无法响应，请稍后重试。");
	return res;
}

/** 只选择公开资料中的账号标识和头像。 */
export async function profile(login: string, signal: AbortSignal): Promise<Account> {
	const response = await request("/users/" + username(login), signal);
	const user = await response.json();
	if (
		!Number.isSafeInteger(user.id) ||
		typeof user.login !== "string" ||
		user.login.toLowerCase() !== login.toLowerCase() ||
		typeof user.avatar_url !== "string"
	)
		throw new ImportError("无法识别该账号，请核对主页链接。");
	return { id: user.id, login: user.login, avatar: user.avatar_url };
}

/** 按 GitHub 分页头查找末页，过滤掉所有非公开字段。 */
export async function page(account: Account, number: number, signal: AbortSignal): Promise<Page> {
	const response = await request(
		"/users/" + encodeURIComponent(account.login) + "/starred?per_page=100&page=" + number,
		signal,
	);
	const link = response.headers.get("link") || "";
	const entries: Star[] = await response.json();
	if (!Array.isArray(entries)) throw new ImportError("收藏列表不完整，请重试。");
	const more = link.includes('rel="next"');
	const last = Number(link.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] || number + (more ? 1 : 0));
	return { repos: entries.map(mapRepo), last, more };
}
