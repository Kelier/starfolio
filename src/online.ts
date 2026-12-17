import { fetchStars } from "./github";
import { BATCH_SIZE, ImportError, MissingAccount, RateLimit, type Source, type Batch } from "./public";
import type { Library } from "./types";

/** 服务端按批次查询并缓存公开数据，浏览器仍按页校验完整性与保存进度。 */
export async function analyze(
	input: string,
	signal: AbortSignal,
	progress: (message: string) => void,
	expectedId?: number,
): Promise<Library> {
	let current: Batch | undefined;
	let syncedAt = "";
	let unavailable = false;
	let retryAt = 0;

	/** 任何异常响应均不得当作成功的空收藏。 */
	async function load(login: string, start: number) {
		try {
			const response = await fetch("/api/stars/" + login.toLowerCase() + "/" + start, {
				signal: AbortSignal.any([signal, AbortSignal.timeout(40000)]),
				credentials: "omit",
			});
			if (
				response.status === 404 &&
				response.headers.get("content-type")?.includes("application/json") &&
				(await response.json()).error === "missing"
			)
				throw new MissingAccount("找不到此账号，请检查用户名。");
			if (response.status === 429) {
				retryAt = Number((await response.json()).retryAt) || 0;
			}
			if (!response.ok) throw new Error();
			const data: Batch = await response.json();
			if (
				data.start !== start ||
				data.account.login.toLowerCase() !== login.toLowerCase() ||
				!Number.isSafeInteger(data.account.id) ||
				!Array.isArray(data.pages) ||
				!data.pages.length ||
				!Number.isFinite(Date.parse(data.syncedAt))
			)
				throw new Error();
			if (!syncedAt || data.syncedAt < syncedAt) syncedAt = data.syncedAt;
			return data;
		} catch (error) {
			if (!(error instanceof MissingAccount)) unavailable = true;
			throw error;
		}
	}

	const service: Source = {
		async profile(login) {
			current = await load(login, 1);
			return current.account;
		},
		async page(account, number) {
			const start = number - ((number - 1) % BATCH_SIZE);
			if (!current || current.start !== start) current = await load(account.login, start);
			const result = current.pages[number - start];
			if (
				current.account.id !== account.id ||
				!result ||
				!Number.isSafeInteger(result.last) ||
				result.last < number ||
				!Array.isArray(result.repos)
			)
				throw new ImportError("账号或收藏已发生变化，请重新分析。");
			return result;
		},
	};
	try {
		const library = await fetchStars(input, signal, progress, expectedId, undefined, service);
		return { ...library, syncedAt };
	} catch (error) {
		signal.throwIfAborted();
		if (!unavailable) throw error;
		// 服务不可用时，仍可通过浏览器公开接口读取；已有的浏览器限流记录继续生效。
		progress("正在通过 GitHub 公开接口读取…");
		try {
			return await fetchStars(input, signal, progress, expectedId ?? current?.account.id);
		} catch (directError) {
			if (retryAt && directError instanceof RateLimit)
				throw new RateLimit(Math.min(retryAt, directError.until));
			throw directError;
		}
	}
}
