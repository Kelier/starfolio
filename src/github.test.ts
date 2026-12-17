import { fetchStars, SignedOut, session } from "./github";
import api from "../netlify/functions/api";
import { randomBytes } from "node:crypto";

const BASE = "https://example.org";
const ACCOUNT = { id: 12, login: "demo-user", avatar: "https://avatars.githubusercontent.com/u/12" };
const signal = new AbortController().signal;
const initial = process.env;
beforeEach(() => {
	process.env = {
		...initial,
		URL: BASE,
		STARFOLIO_SESSION_KEY: randomBytes(32).toString("hex"),
		STARFOLIO_CLIENT_SECRET: "fixture",
		STARFOLIO_CLIENT_ID: "example",
	};
});
afterEach(() => {
	jest.restoreAllMocks();
	process.env = initial;
});

/** 模拟 GitHub 同意授权及回调，客户端只能看见加密 Cookie。 */
async function authorize() {
	const login = await api(new Request(BASE + "/api/login"));
	const target = new URL(login.headers.get("location")!);
	expect(target.origin).toBe("https://github.com");
	expect(target.searchParams.get("code_challenge_method")).toBe("S256");
	const state = target.searchParams.get("state");
	const cookie = login.headers.get("set-cookie")!.split(";")[0];
	const request = jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(Response.json({ access_token: "test-fixture-only" }))
		.mockResolvedValueOnce(Response.json(ACCOUNT));
	const result = await api(
		new Request(BASE + "/api/callback?code=fake&state=" + state, { headers: { cookie } }),
	);
	expect(result.headers.get("location")).toBe("/");
	const session = result.headers.getSetCookie().find((c) => c.startsWith("__Host-starfolio-session="))!;
	expect(session).toContain("HttpOnly");
	expect(session).not.toContain("test-fixture-only");
	return { cookie: session.split(";")[0], request };
}

test("未登录和无效会话无法读取任何仓库", async () => {
	const spy = jest.spyOn(global, "fetch");
	for (const cookie of ["", "__Host-starfolio-session=invalid"]) {
		const res = await api(new Request(BASE + "/api/stars?page=1", { headers: { cookie } }));
		expect(res.status).toBe(401);
		expect(res.headers.get("cache-control")).toContain("no-store");
	}
	expect(spy).not.toHaveBeenCalled();
});
test("禁止伪造回调和跨站退出", async () => {
	const res = await api(new Request(BASE + "/api/callback?code=fake&state=x"));
	expect(res.headers.get("location")).toBe("/?auth=expired");
	expect(
		(
			await api(
				new Request(BASE + "/api/logout", {
					method: "POST",
					headers: { origin: "https://other.invalid", "x-starfolio": "logout" },
				}),
			)
		).status,
	).toBe(403);
});
test("会话绑定 GitHub 身份，分页接口拒绝账号混用并只访问当前用户", async () => {
	const { cookie, request } = await authorize();
	request.mockResolvedValueOnce(Response.json({ ...ACCOUNT, avatar_url: ACCOUNT.avatar }));
	const me = await api(new Request(BASE + "/api/session", { headers: { cookie } }));
	expect((await me.json()).account).toEqual(ACCOUNT);
	const path = BASE + "/api/stars?page=1&login=other";
	expect((await api(new Request(path, { headers: { cookie, "x-starfolio-account": "13" } }))).status).toBe(
		409,
	);
	request.mockResolvedValueOnce(Response.json([]));
	const response = await api(new Request(path, { headers: { cookie, "x-starfolio-account": "12" } }));
	expect((await response.json()).repos).toEqual([]);
	expect(request).toHaveBeenLastCalledWith(
		"https://api.github.com/user/starred?per_page=100&page=1",
		expect.anything(),
	);
	const exit = await api(
		new Request(BASE + "/api/logout", { method: "POST", headers: { origin: BASE, "x-starfolio": "logout" } }),
	);
	expect(exit.headers.get("set-cookie")).toContain("__Host-starfolio-session=;");
});
test("撤销授权后清除 Cookie", async () => {
	const { cookie, request } = await authorize();
	request.mockResolvedValueOnce(new Response(null, { status: 401 }));
	const res = await api(new Request(BASE + "/api/session", { headers: { cookie } }));
	expect(res.status).toBe(401);
	expect(res.headers.get("set-cookie")).toContain("Max-Age=0");
});
test("多页同步中账号变化时丢弃已读数据", async () => {
	jest
		.spyOn(global, "fetch")
		.mockResolvedValueOnce(
			Response.json({
				accountId: 12,
				repos: Array.from({ length: 100 }, (_, i) => ({ id: String(i) })),
				more: true,
				total: 2,
			}),
		)
		.mockResolvedValueOnce(Response.json({ accountId: 19, repos: [], more: false, total: 2 }));
	await expect(fetchStars(ACCOUNT, signal, () => {})).rejects.toThrow(SignedOut);
});

test("区分未配置登录和已启用但未登录的访客", async () => {
	const request = jest.spyOn(global, "fetch");
	const key = process.env.STARFOLIO_SESSION_KEY;
	delete process.env.STARFOLIO_SESSION_KEY;
	request.mockResolvedValueOnce(await api(new Request(BASE + "/api/session")));
	expect(await session()).toEqual({ account: null, configured: false });
	process.env.STARFOLIO_SESSION_KEY = key;
	request.mockResolvedValueOnce(await api(new Request(BASE + "/api/session")));
	expect(await session()).toEqual({ account: null, configured: true });
});
