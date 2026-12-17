import { BATCH_SIZE, MissingAccount, RateLimit, page, profile, username, type Batch } from "../../src/public";

export const config = {
	path: "/api/stars/:login/:start",
	rateLimit: { windowLimit: 45, windowSize: 60, aggregateBy: ["ip"] },
};

/** 只接受规范的用户名和分页起点，不能由调用者指定上游 URL 或请求头。 */
export default async function stars(request: Request) {
	const url = new URL(request.url);
	const match = /^\/api\/stars\/([a-z0-9-]{1,39})\/([1-9]\d{0,5})$/.exec(url.pathname);
	const headers = { "Cache-Control": "no-store" };
	if (request.method !== "GET") return new Response(null, { status: 405, headers });
	const start = Number(match?.[2]);
	if (!match || url.search || (start - 1) % BATCH_SIZE !== 0)
		return new Response(null, { status: 400, headers });
	try {
		username(match[1]);
	} catch {
		return new Response(null, { status: 400, headers });
	}
	try {
		const signal = AbortSignal.any([request.signal, AbortSignal.timeout(25000)]);
		const account = await profile(match[1], signal);
		const batch: Batch = { account, start, pages: [], syncedAt: new Date().toISOString() };
		for (let index = start; index < start + BATCH_SIZE; index++) {
			const result = await page(account, index, signal);
			if ((result.more && result.repos.length !== 100) || (index > 1 && !result.repos.length))
				throw new Error();
			batch.pages.push(result);
			if (!result.more) break;
		}
		// 路径按账号和起始页隔离，只缓存公开字段，不缓存失败结果。
		return Response.json(batch, {
			headers: {
				"Cache-Control": "public, max-age=0, must-revalidate",
				"Netlify-CDN-Cache-Control": "public, durable, s-maxage=600",
			},
		});
	} catch (error) {
		if (error instanceof MissingAccount) return Response.json({ error: "missing" }, { status: 404, headers });
		if (error instanceof RateLimit) return Response.json({ retryAt: error.until }, { status: 429, headers });
		return Response.json({ error: "unavailable" }, { status: 502, headers });
	}
}
