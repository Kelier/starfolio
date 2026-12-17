import { Button, Select } from "./ui";
import { demoLibrary, DEMO_MARKS } from "./demo";
import { Github, LogOut } from "lucide-react";
import { fetchStars, session, SignedOut } from "./github";
import "./theme.css";
import {
	Search,
	LayoutGrid as Grid,
	List,
	Bookmark,
	CircleCheck as Done,
	RefreshCw as Refresh,
	Sun,
	Moon,
	X as Close,
	Clock,
	Inbox as Empty,
	ArrowDownWideNarrow as Sort,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { Activity, dateLabel, Emblem } from "./Activity";
import { Repository, Avatar, Details } from "./Repository";
import { DOMAINS } from "./icons";
import {
	dayOf,
	DEFAULTS,
	filterItems,
	indexRepo,
	type Category,
	type Filters,
	type Mark,
	type Marks,
} from "./catalog";
import type { Account, Library } from "./types";
import "./style.css";

const PAGE = 36;
const SECTIONS = { 全部收藏: Grid, "近 7 天收藏": Clock, 稍后看: Bookmark, 已回顾: Done };
const ORDER = ["最近收藏", "最近推送", "最多 Star", "最早收藏"];

/** 选项按出现频次排列。 */
function options(title: string, values: string[]) {
	const groups = Object.groupBy(values, (s) => s);
	return [
		{ value: "", label: title },
		...Object.keys(groups)
			.sort((a, b) => groups[b]!.length - groups[a]!.length)
			.map((value) => ({ value, label: value, suffix: groups[value]!.length })),
	];
}

const AUTH_MESSAGES: Record<string, string> = {
	cancelled: "已取消 GitHub 授权，可以继续浏览示例。",
	failed: "GitHub 授权未完成，请重试。",
	expired: "授权已过期，请重新登录。",
	setup: "本站尚未启用 GitHub 登录，目前展示示例收藏。",
};
const DEMO = demoLibrary();

/** 授权回调只解析已知的错误类型，忽略其他链接参数。 */
function authNotice() {
	const value = new URLSearchParams(location.search).get("auth");
	return value && Object.hasOwn(AUTH_MESSAGES, value) ? AUTH_MESSAGES[value] : "";
}

/** 页面首次加载、跨标签登录和从浏览器缓存返回时重新确认会话。 */
function App() {
	const [account, setAccount] = useState<Account | null | undefined>();
	const [configured, setConfigured] = useState<boolean | null>(null);
	const [library, setLibrary] = useState<Library | null>(null);
	const [progress, setProgress] = useState("");
	const [error, setError] = useState(authNotice);
	const [success, setSuccess] = useState(false);
	const controller = useRef<AbortController | null>(null);
	const current = useRef<number | null>(null);
	const revision = useRef(0);
	useEffect(() => {
		if (!success) return;
		const timer = setTimeout(() => setSuccess(false), 3000);
		return () => clearTimeout(timer);
	}, [success]);

	/** 切换账号时立即丢弃旧列表和未完成的同步。 */
	function clear() {
		controller.current?.abort();
		controller.current = null;
		current.current = null;
		setAccount(null);
		setLibrary(null);
		setProgress("");
		setSuccess(false);
	}

	/** 每轮只接受当前账号的完整同步结果。 */
	async function refresh(user: Account) {
		if (controller.current) {
			controller.current.abort();
			return;
		}
		const task = new AbortController();
		controller.current = task;
		setProgress("正在读取");
		setError("");
		setSuccess(false);
		try {
			const next = await fetchStars(user, task.signal, (text) => {
				if (controller.current === task) setProgress(text);
			});
			if (controller.current !== task) return;
			setLibrary(next);
			setSuccess(true);
		} catch (err) {
			if (controller.current !== task) return;
			if (err instanceof SignedOut) {
				clear();
				setError("登录状态已变更，请重新登录。");
			} else
				setError(task.signal.aborted ? "已取消同步。" : "读取收藏失败，请检查网络或 GitHub 授权并重试。");
		} finally {
			if (controller.current === task) {
				controller.current = null;
				setProgress("");
			}
		}
	}

	/** 只有服务端确认过的账号才可以触发收藏加载。 */
	async function check() {
		const version = ++revision.current;
		try {
			const { configured: enabled, account: user } = await session();
			if (version !== revision.current) return;
			setConfigured(enabled);
			setError((prev) => (prev === AUTH_MESSAGES.setup || prev.startsWith("暂时无法确认") ? "" : prev));
			if (!user) {
				clear();
				return;
			}
			if (current.current === user.id) return;
			clear();
			current.current = user.id;
			setAccount(user);
			await refresh(user);
		} catch {
			if (version !== revision.current) return;
			clear();
			setConfigured(null);
			setError("暂时无法确认登录状态，请稍后重试。");
		}
	}
	useEffect(() => {
		if (location.search.includes("auth=")) history.replaceState(null, "", location.pathname);
		const visible = () => {
			if (!document.hidden) void check();
		};
		const restore = (e: PageTransitionEvent) => {
			if (e.persisted) void check();
		};
		const changed = (e: StorageEvent) => {
			if (e.key === "starfolio:logout") {
				revision.current++;
				clear();
			}
		};
		void check();
		document.addEventListener("visibilitychange", visible);
		window.addEventListener("pageshow", restore);
		window.addEventListener("storage", changed);
		const timer = setInterval(visible, 300000);
		return () => {
			clearInterval(timer);
			document.removeEventListener("visibilitychange", visible);
			window.removeEventListener("pageshow", restore);
			window.removeEventListener("storage", changed);
		};
	}, []);
	/** 退出时取消请求并通知其他同源页面。 */
	async function logout() {
		revision.current++;
		clear();
		setError("");
		try {
			const response = await fetch("/api/logout", { method: "POST", headers: { "X-Starfolio": "logout" } });
			if (!response.ok) throw new Error();
			localStorage.setItem("starfolio:logout", String(Date.now()));
		} catch {
			setError("退出未完成，请检查网络后重试。");
		}
	}
	// 部署刚启用登录时，已打开的示例页也能获得可用入口。
	useEffect(() => {
		if (configured !== false) return;
		const timer = setInterval(() => {
			if (!document.hidden) void check();
		}, 30000);
		return () => clearInterval(timer);
	}, [configured]);
	const leave = (
		<Button className="leave" variant="plain" aria-label="退出登录" title="退出登录" onClick={logout}>
			<LogOut />
		</Button>
	);
	const control = account ? (
		<Button
			className="sync"
			aria-label={progress ? "取消同步" : "同步 GitHub"}
			variant="outline"
			onClick={() => refresh(account)}
			leadingIcon={progress ? <Close /> : <Refresh />}
		>
			<span>{progress ? "取消" : "同步"}</span>
		</Button>
	) : !configured ? (
		<span className="auth-status" role="status">
			<Github aria-hidden />
			{configured === false ? "登录尚未启用" : "登录暂不可用"}
		</span>
	) : (
		<a href="/api/login" className="sf-button inverse sign-in" aria-label="用 GitHub 登录">
			<Github />
			<span>用 GitHub 登录</span>
			<b>登录</b>
		</a>
	);
	const notice = error ? (
		<div role="alert">
			{error}
			<Button
				size="xs"
				onClick={() => {
					if (error.startsWith("退出")) return void logout();
					if (account) return void refresh(account);
					if (configured && (Object.values(AUTH_MESSAGES).includes(error) || error.startsWith("登录状态")))
						return location.assign("/api/login");
					setError("");
					void check();
				}}
			>
				重试
			</Button>
			<Button size="xs" variant="plain" aria-label="关闭提示" onClick={() => setError("")}>
				<Close />
			</Button>
		</div>
	) : progress ? (
		<div className="sync-status" role="status">
			正在同步 GitHub · {progress}
		</div>
	) : success && library ? (
		<div className="undo" role="status">
			<Done />
			已同步 {library.repos.length} 个仓库
		</div>
	) : null;
	if (account === undefined || (account && !library))
		return (
			<main className="welcome">
				<Emblem />
				<h1>Starfolio</h1>
				{account ? (
					<>
						<p>@{account.login} 的 GitHub 收藏</p>
						{notice}
						{control}
						{leave}
					</>
				) : (
					<p role="status">正在确认登录状态…</p>
				)}
			</main>
		);
	return (
		<Workspace
			key={account?.id || 0}
			library={library || DEMO}
			control={control}
			notice={notice}
			leave={account ? leave : null}
		/>
	);
}
/** 账号隔离本地标记，按稳定的 GitHub 节点 ID 保留改名后的记录。 */
function Workspace({
	leave,
	library,
	control,
	notice,
}: {
	leave: React.ReactNode;
	library: Library;
	control: React.ReactNode;
	notice: React.ReactNode;
}) {
	const demo = library.id === 0;
	const key = "starfolio:v2:" + library.id;
	const [marks, setMarks] = useState<Marks>(() => {
		const defaults = demo ? DEMO_MARKS : {};
		try {
			return JSON.parse(localStorage.getItem(key) || "null") || defaults;
		} catch {
			return defaults;
		}
	});
	const [storageError, setStorageError] = useState(false);
	const [dark, setDark] = useState(localStorage.getItem("theme") === "dark");
	const [list, setList] = useState(localStorage.getItem("view") === "list");
	const [filters, setFilters] = useState(DEFAULTS);
	const [limit, setLimit] = useState(PAGE);
	const [selected, setSelected] = useState("");
	const [today, setToday] = useState(() => dayOf(new Date()));
	const [undo, setUndo] = useState<{ id: string; mark: Mark } | null>(null);
	const { scope, query, language, kind, tool, date, order } = filters;
	// 备注改动只重建该条索引，避免每次键入都对全部仓库运行规则。
	const base = useMemo(() => library.repos.map((r) => indexRepo(r)), [library]);
	const items = useMemo(() => base.map((r) => (marks[r.id] ? indexRepo(r, marks[r.id]) : r)), [base, marks]);
	const result = useMemo(() => filterItems(items, filters, today), [filters, items, today]);
	const detail = items.find((r) => r.id === selected);
	const counts = useMemo(() => Object.groupBy(items, (r) => r.category), [items]);
	const facets = useMemo(
		() => ({
			language: options(
				"全部语言",
				base.map((r) => r.language),
			),
			kind: options(
				"项目类型",
				base.flatMap((r) => r.types),
			),
			tool: options(
				"全部工具",
				base.flatMap((r) => r.tools),
			),
		}),
		[base],
	);
	const sections = [
		...Object.entries(SECTIONS).map(([label, Icon]) => ({
			label,
			Icon,
			count: filterItems(items, { ...DEFAULTS, scope: label }, today).length,
		})),
		...(Object.keys(DOMAINS) as Category[]).map((label) => ({
			label,
			Icon: DOMAINS[label][0],
			count: counts[label]?.length || 0,
		})),
	];
	useEffect(() => {
		document.documentElement.dataset.theme = dark ? "dark" : "light";
		localStorage.setItem("theme", dark ? "dark" : "light");
		localStorage.setItem("view", list ? "list" : "grid");
	}, [dark, list]);
	useEffect(() => {
		const timer = setInterval(() => setToday(dayOf(new Date())), 60000);
		/** 搜索快捷键不干扰输入框和弹层。 */
		function shortcut(event: KeyboardEvent) {
			if (document.querySelector('[role="dialog"],[role="listbox"]')) return;
			if ((event.metaKey || event.ctrlKey) && event.key === "k") {
				event.preventDefault();
				document.querySelector<HTMLInputElement>("#search")?.focus();
			}
		}
		window.addEventListener("keydown", shortcut);
		return () => {
			clearInterval(timer);
			window.removeEventListener("keydown", shortcut);
		};
	}, []);
	useEffect(() => {
		if (!undo) return;
		const timer = setTimeout(() => setUndo(null), 6500);
		return () => clearTimeout(timer);
	}, [undo]);
	/** 修改筛选时保留其他维度，恢复首批结果。 */
	function filter(patch: Partial<Filters>) {
		setFilters((old) => ({ ...old, ...patch }));
		setLimit(PAGE);
		window.scrollTo(0, 0);
	}
	/** 手动分类与备注只保存到当前浏览器，失败时保留当前草稿。 */
	function update(id: string, patch: Mark) {
		const next = { ...marks, [id]: { ...marks[id], ...patch } };
		setMarks(next);
		try {
			localStorage.setItem(key, JSON.stringify(next));
			setStorageError(false);
		} catch {
			setStorageError(true);
		}
	}
	const narrowed = !!(query || language || tool || kind || date);
	const warning = storageError && <div role="alert">浏览器存储不足，本次修改仅在当前页面有效。</div>;
	return (
		<>
			<aside>
				<div className="brand">
					<Emblem />
					Starfolio
				</div>
				<nav aria-label="收藏目录">
					{sections.map(({ label, Icon, count }, i) => (
						<div key={label}>
							{i === 4 && <h2>工作领域</h2>}
							<Button
								variant="plain"
								aria-pressed={scope === label}
								onClick={() => filter({ scope: label, date: 0 })}
							>
								<Icon />
								<span>{label}</span>
								<small>{count.toLocaleString()}</small>
							</Button>
						</div>
					))}
				</nav>
				<div className="account">
					{demo ? <Emblem /> : <Avatar name={library.login} src={library.avatar} />}
					<div>
						<b>{library.login}</b>
						<small>{demo ? "未登录" : "GitHub"}</small>
					</div>
					{leave}
					<Button aria-label={dark ? "切换浅色" : "切换深色"} variant="plain" onClick={() => setDark(!dark)}>
						{dark ? <Sun /> : <Moon />}
					</Button>
				</div>
			</aside>
			<main>
				<header>
					<div className="mobile-brand">
						<Emblem />
					</div>
					<div className="search">
						<Search />
						<input
							className="sf-input-form-input"
							id="search"
							aria-label="搜索收藏"
							type="search"
							value={query}
							onChange={(e) => filter({ query: e.target.value })}
							placeholder="搜索仓库、作者、主题或备注…"
						/>
						{!query && <kbd>⌘ K</kbd>}
					</div>
					{demo ? (
						<span className="sample">示例数据</span>
					) : (
						<span className="stamp">
							{new Date(library.syncedAt).toLocaleString("zh-CN", {
								month: "numeric",
								day: "numeric",
								hour: "2-digit",
								minute: "2-digit",
							})}{" "}
							已同步
						</span>
					)}
					{control}
					<Button
						className="mobile-theme"
						aria-label="切换主题"
						variant="plain"
						onClick={() => setDark(!dark)}
					>
						{dark ? <Sun /> : <Moon />}
					</Button>
					<div className="mobile-leave">{leave}</div>
				</header>
				{notice}
				{warning}
				<a href="#results" className="skip">
					跳过热力图，直接查看仓库
				</a>
				<Activity
					demo={demo}
					items={items}
					today={today}
					date={date}
					choose={(date) => filter({ date })}
					scope={(scope) =>
						filter({ ...DEFAULTS, scope, order: scope === "近 7 天更新" ? "最近推送" : "最近收藏" })
					}
				/>
				<section className="bar" id="results" tabIndex={-1}>
					<h1>
						{scope} <small aria-live="polite">{result.length.toLocaleString()}</small>
					</h1>
					<div className="mobile-scope">
						<Select
							size="s"
							aria-label="收藏目录"
							value={scope}
							options={[
								...sections.map(({ label, count }) => ({ label, value: label, suffix: count })),
								{ label: "近 7 天更新", value: "近 7 天更新" },
							]}
							onValueChange={(scope) => filter({ scope, date: 0 })}
						/>
						<b>{result.length.toLocaleString()}</b>
					</div>
					<div className="facets">
						{(["kind", "tool", "language"] as const).map((k) => (
							<Select
								key={k}
								size="s"
								variant="plain"
								aria-label={facets[k][0].label}
								menuMaxHeight={360}
								value={filters[k]}
								options={facets[k]}
								onValueChange={(v) => filter({ [k]: v })}
							/>
						))}
					</div>
					<Select
						aria-label="排序"
						size="s"
						variant="plain"
						prefix={<Sort />}
						value={order}
						options={ORDER.map((value) => ({ value, label: value }))}
						onValueChange={(order) => filter({ order })}
					/>
					<div className="view">
						<Button variant="plain" aria-label="网格视图" aria-pressed={!list} onClick={() => setList(false)}>
							<Grid />
						</Button>
						<Button variant="plain" aria-label="列表视图" aria-pressed={list} onClick={() => setList(true)}>
							<List />
						</Button>
					</div>
				</section>
				{narrowed && (
					<div className="reset">
						{!!date && (
							<Button size="xs" trailingIcon={<Close />} onClick={() => filter({ date: 0 })}>
								{dateLabel(date)}收藏
							</Button>
						)}
						<Button variant="plain" size="xs" onClick={() => filter({ ...DEFAULTS, scope, order })}>
							清空筛选
						</Button>
					</div>
				)}
				<section className={list ? "repos rows" : "repos"} aria-label="仓库">
					{result.slice(0, limit).map((item) => (
						<Repository
							key={item.id}
							item={item}
							today={today}
							byPush={order === "最近推送" || scope === "近 7 天更新"}
							open={() => setSelected(item.id)}
							later={() => {
								setUndo({ id: item.id, mark: { later: item.mark.later } });
								update(item.id, { later: !item.mark.later });
							}}
						/>
					))}
				</section>
				{!result.length && (
					<div className="empty">
						<Empty />
						<h3>
							{narrowed
								? "没有匹配的仓库"
								: scope === "稍后看"
									? "点击仓库右上角的书签，加入稍后看"
									: scope === "已回顾"
										? "在仓库详情中标记已回顾"
										: "这里还没有收藏"}
						</h3>
						<Button onClick={() => filter(DEFAULTS)}>查看全部收藏</Button>
					</div>
				)}
				{result.length > limit && (
					<Button className="more" onClick={() => setLimit(limit + PAGE)}>
						加载更多 · 还有 {result.length - limit} 个
					</Button>
				)}
			</main>
			{detail && (
				<Details
					item={detail}
					warning={warning}
					change={(patch) => update(detail.id, patch)}
					close={() => setSelected("")}
				/>
			)}
			{undo && !detail && (
				<div className="undo" role="status">
					{undo.mark.later ? "已移出稍后看" : "已加入稍后看"}
					<Button
						variant="plain"
						size="xs"
						onClick={() => {
							update(undo.id, undo.mark);
							setUndo(null);
						}}
					>
						撤销
					</Button>
				</div>
			)}
		</>
	);
}
createRoot(document.getElementById("root")!).render(<App />);
