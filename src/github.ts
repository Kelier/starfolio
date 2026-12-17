import { checkpoint, type Checkpoint } from "./storage";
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

const COOLDOWN_KEY = "starfolio:retryAt";
const DAY_MS = 86400000;

/** 遇到共享网络限流时，本机所有账号暂停在线请求，仍可使用本地文件。 */
function limited(until: number) {
	const time = new Date(until).toLocaleTimeString("zh-CN", { hour12: false });
	return new ImportError("GitHub 暂时限制了请求，" + time + " 后可重试。也可导入本地文件。");
}

/** 浏览器禁用本地存储时仍可正常发起请求。 */
function checkLimit() {
	let until = 0;
	try {
		until = Number(localStorage.getItem(COOLDOWN_KEY));
	} catch {
		return;
	}
	if (until > Date.now()) throw limited(until);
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
		try {
			localStorage.setItem(COOLDOWN_KEY, String(retryAt));
		} catch {
			/* 存储不可用时仍显示本次错误。 */
		}
		throw limited(retryAt);
	}
	if (!res.ok) throw new ImportError("GitHub 暂时无法响应，请稍后重试。");
	return res;
}

/** 仅在分页边界一致时复用旧数据，防止新增或取消收藏后发生错位。 */
function unchanged(previous: Repo[], current: Repo[]) {
	return (
		current.length === 100 &&
		current.every((repo, i) => previous[i]?.id === repo.id && previous[i].starredAt === repo.starredAt)
	);
}

/** 先解析账号，再按页读取；刷新时校验 ID，防止旧用户名易主。 */
export async function fetchStars(
	input: string,
	signal: AbortSignal,
	progress: (text: string) => void,
	expectedId?: number,
	save: typeof checkpoint = checkpoint,
): Promise<Library> {
	const login = username(input);
	checkLimit();
	const profile = await request("/users/" + login, signal);
	const user = await profile.json();
	if (!Number.isSafeInteger(user.id) || !user.login || !user.avatar_url)
		throw new ImportError("无法识别该账号。");
	if (expectedId !== undefined && user.id !== expectedId)
		throw new ImportError("用户名对应的账号已变更，请重新导入。");
	const account: Account = { id: user.id, login: user.login, avatar: user.avatar_url };

	/** 缓存写入失败时继续在线读取，避免存储配额影响正常使用。 */
	async function persist(value?: Checkpoint | null) {
		try {
			return await save(account.id, value);
		} catch {
			return null;
		}
	}
	const prior = await persist();
	const repos = new Map<string, Repo>();
	let total = 1;
	let startedAt = Date.now();
	let savedCount = 0;
	let boundary: Repo[] | undefined;
	try {
		for (let page = 1; page <= total; page++) {
			signal.throwIfAborted();
			const res = await request(
				"/users/" + encodeURIComponent(account.login) + "/starred?per_page=100&page=" + page,
				signal,
			);
			const link = res.headers.get("link") || "";
			if (page === 1) total = Number(link.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] || 1);
			const entries: Star[] = await res.json();
			if (page === total && link.includes('rel="next"')) total++;
			if (
				!Array.isArray(entries) ||
				(page < total && entries.length !== 100) ||
				(page > 1 && !entries.length)
			)
				throw new ImportError("收藏列表不完整，请重试。");
			const current = entries.map(mapRepo);
			// 恢复前重新核对第一页和上次保存的最后一页，中间已完成的页无需再次请求。
			if (
				page === 1 &&
				prior &&
				startedAt - prior.startedAt < DAY_MS &&
				prior.total === total &&
				prior.repos.length >= 300 &&
				unchanged(prior.repos, current)
			) {
				startedAt = prior.startedAt;
				savedCount = prior.repos.length;
				for (const repo of [...current, ...prior.repos.slice(100, -100)]) repos.set(repo.id, repo);
				boundary = prior.repos.slice(-100);
				page = savedCount / 100 - 1;
				progress("继续导入 · 正在核对第 " + (page + 1) + " 页");
				continue;
			} else if (page === 1 && prior) {
				await persist(null);
			} else if (boundary && !unchanged(boundary, current)) {
				await persist(null);
				savedCount = 0;
				throw new ImportError("收藏已变化，已清除旧进度，请重新导入。");
			}
			boundary = undefined;
			for (const repo of current) {
				if (repos.has(repo.id)) {
					await persist(null);
					savedCount = 0;
					throw new ImportError("导入过程中收藏发生了变化，请重试。");
				}
				repos.set(repo.id, repo);
			}
			if (
				page < total &&
				repos.size > savedCount &&
				(await persist({ startedAt, total, repos: [...repos.values()] }))
			)
				savedCount = repos.size;
			progress("第 " + page + " / " + total + " 页 · 已读取 " + repos.size + " 个仓库");
		}
	} catch (err) {
		if (!signal.aborted && savedCount) {
			const reason = err instanceof ImportError ? err.message : "读取失败，请检查网络后重试。";
			throw new ImportError(reason + " 已保存 " + savedCount + " 个仓库的进度。");
		}
		throw err;
	}
	signal.throwIfAborted();
	return { ...account, syncedAt: new Date().toISOString(), repos: [...repos.values()] };
}
