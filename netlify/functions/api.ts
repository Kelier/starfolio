import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { mapRepo, type Star } from "../../src/repo";

export const config = { path: "/api/*" };
const STATE = "__Host-starfolio-flow";
const SESSION = "__Host-starfolio-session";
const MAX_AGE = 8 * 60 * 60;
type Auth = { accountId: number; token: string };
type Flow = { state: string; verifier: string };

/** 使用带认证的加密保护 HttpOnly Cookie。用途绑定可防止交换两种 Cookie。 */
function seal(key: Buffer, name: string, data: Auth | Flow, ttl: number) {
	const iv = randomBytes(12);
	const cipher = createCipheriv("aes-256-gcm", key, iv);
	cipher.setAAD(Buffer.from(name));
	const encrypted = Buffer.concat([
		cipher.update(JSON.stringify({ data, expires: Date.now() + ttl * 1000 })),
		cipher.final(),
	]);
	return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64url");
}

/** 验签或时间校验失败时按未登录处理。 */
function read<T>(req: Request, key: Buffer, name: string): T | null {
	const part = req.headers
		.get("cookie")
		?.split(/;\s*/)
		.find((s) => s.startsWith(name + "="));
	if (!part) return null;
	try {
		const raw = Buffer.from(part.slice(name.length + 1), "base64url");
		const decipher = createDecipheriv("aes-256-gcm", key, raw.subarray(0, 12));
		decipher.setAAD(Buffer.from(name));
		decipher.setAuthTag(raw.subarray(12, 28));
		const value = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString());
		return value.expires > Date.now() ? value.data : null;
	} catch {
		return null;
	}
}

/** 会话 Cookie 仅发送到本站的 HTTPS 请求。 */
function cookie(headers: Headers, name: string, value = "", ttl = 0) {
	headers.append(
		"Set-Cookie",
		name + "=" + value + "; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=" + ttl,
	);
}

/** 不接受用户提供的 GitHub 地址或用户名。 */
async function github(token: string, page?: number) {
	const path = page ? "/user/starred?per_page=100&page=" + page : "/user";
	return await fetch("https://api.github.com" + path, {
		headers: {
			Authorization: "Bearer " + token,
			Accept: page ? "application/vnd.github.star+json" : "application/vnd.github+json",
			"User-Agent": "Starfolio",
		},
		signal: AbortSignal.timeout(18000),
		redirect: "error",
	});
}

/** 授权、会话验证与分页读取统一在函数端执行。 */
export default async function handler(req: Request): Promise<Response> {
	const url = new URL(req.url);
	const origin = process.env.URL || url.origin;
	const headers = new Headers({
		"Cache-Control": "private, no-store",
		"Netlify-CDN-Cache-Control": "no-store",
		Vary: "Cookie",
		"Referrer-Policy": "no-referrer",
	});
	const json = (data: unknown, status = 200) => Response.json(data, { status, headers });
	const redirect = (location: string) => {
		headers.set("Location", location);
		return new Response(null, { status: 303, headers });
	};
	const client = process.env.STARFOLIO_CLIENT_ID;
	const secret = process.env.STARFOLIO_CLIENT_SECRET;
	const key = Buffer.from(process.env.STARFOLIO_SESSION_KEY || "", "hex");
	const callback = origin + "/api/callback";
	const path = url.pathname;
	if (req.method === "POST" && path === "/api/logout") {
		if (req.headers.get("origin") !== origin || req.headers.get("x-starfolio") !== "logout")
			return json({}, 403);
		cookie(headers, SESSION);
		cookie(headers, STATE);
		return json({ ok: true });
	}
	if (req.method !== "GET") return json({}, 405);
	if (!client || !secret || key.length !== 32) {
		if (path === "/api/session") return json({ account: null, configured: false });
		if (path === "/api/login" || path === "/api/callback") return redirect("/?auth=setup");
		return json({}, 401);
	}
	try {
		if (path === "/api/login") {
			const flow = {
				state: randomBytes(32).toString("base64url"),
				verifier: randomBytes(48).toString("base64url"),
			};
			cookie(headers, STATE, seal(key, STATE, flow, 600), 600);
			const params = new URLSearchParams({
				client_id: client,
				redirect_uri: callback,
				state: flow.state,
				code_challenge: createHash("sha256").update(flow.verifier).digest("base64url"),
				code_challenge_method: "S256",
				prompt: "select_account",
			});
			return redirect("https://github.com/login/oauth/authorize?" + params);
		}
		if (path === "/api/callback") {
			const flow = read<Flow>(req, key, STATE);
			cookie(headers, STATE);
			const code = url.searchParams.get("code");
			if (!flow || flow.state !== url.searchParams.get("state")) return redirect("/?auth=expired");
			if (!code || url.searchParams.has("error")) return redirect("/?auth=cancelled");
			const res = await fetch("https://github.com/login/oauth/access_token", {
				method: "POST",
				headers: { Accept: "application/json" },
				body: new URLSearchParams({
					client_id: client,
					client_secret: secret,
					code,
					redirect_uri: callback,
					code_verifier: flow.verifier,
				}),
				signal: AbortSignal.timeout(12000),
				redirect: "error",
			});
			if (!res.ok) return redirect("/?auth=failed");
			const data = await res.json();
			if (!data.access_token) return redirect("/?auth=failed");
			const user = await github(data.access_token);
			if (!user.ok) return redirect("/?auth=failed");
			const { id } = await user.json();
			if (!Number.isSafeInteger(id)) return redirect("/?auth=failed");
			const ttl = Math.min(data.expires_in || MAX_AGE, MAX_AGE);
			cookie(headers, SESSION, seal(key, SESSION, { accountId: id, token: data.access_token }, ttl), ttl);
			return redirect("/");
		}
		const auth = read<Auth>(req, key, SESSION);
		if (!auth) return path === "/api/session" ? json({ configured: true, account: null }) : json({}, 401);
		if (path !== "/api/stars" && path !== "/api/session") return json({}, 404);
		const page = path === "/api/stars" ? Number(url.searchParams.get("page")) : undefined;
		if (page !== undefined) {
			if (!Number.isSafeInteger(page) || page < 1) return json({}, 400);
			if (req.headers.get("x-starfolio-account") !== String(auth.accountId)) return json({}, 409);
		}
		const response = await github(auth.token, page);
		if (response.status === 401) {
			cookie(headers, SESSION);
			return json({}, 401);
		}
		if (!response.ok) return json({}, response.status === 403 ? 403 : 502);
		if (!page) {
			const { id, login, avatar_url } = await response.json();
			if (id !== auth.accountId) {
				cookie(headers, SESSION);
				return json({}, 401);
			}
			return json({ configured: true, account: { id, login, avatar: avatar_url } });
		}
		const links = response.headers.get("link") || "";
		const total = Number(links.match(/[?&]page=(\d+)[^>]*>; rel="last"/)?.[1] || page);
		const entries: Star[] = await response.json();
		return json({
			accountId: auth.accountId,
			repos: entries.map(mapRepo),
			total,
			more: links.includes('rel="next"'),
		});
	} catch {
		return path === "/api/callback" ? redirect("/?auth=failed") : json({}, 502);
	}
}
