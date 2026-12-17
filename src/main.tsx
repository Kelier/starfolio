import { Button, Select, Modal } from "./ui";
import { demoLibrary, DEMO_MARKS } from "./demo";
import { Github, ChevronDown } from "lucide-react";
import { ImportError, MissingAccount, username } from "./public";
import { analyze } from "./online";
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
import { savedLibrary, cachedLibrary } from "./storage";
import type { Library } from "./types";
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

const DEMO = demoLibrary();
const TARGET = new URLSearchParams(location.search).get("user")?.trim() || "";

/** 地址只包含公开账号，分类、搜索关键词和备注保留在本地。 */
function setAccountUrl(library: Library) {
	const url = new URL(location.href);
	if (library.id) url.searchParams.set("user", library.login);
	else url.searchParams.delete("user");
	history.replaceState(null, "", url);
	document.title = library.id ? "@" + library.login + " · Starfolio" : "Starfolio · GitHub 收藏";
}

/** 仅在所有分页成功后替换当前收藏，失败或取消时保留原来的工作区。 */
function App() {
	const [library, setLibrary] = useState<Library>();
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState(TARGET);
	const [progress, setProgress] = useState("");
	const [error, setError] = useState("");
	const [notice, setNotice] = useState("");
	const [saving, setSaving] = useState(false);
	const initial = useRef(true);
	const controller = useRef<AbortController | null>(null);
	useEffect(() => {
		void (async () => {
			let latest: Library | null = null;
			try {
				latest = await savedLibrary();
			} catch {
				/* 浏览器禁用缓存时可直接分析。 */
			}
			setLibrary(latest ?? DEMO);
		})();
	}, []);
	useEffect(() => {
		if (!library || !initial.current) return;
		initial.current = false;
		if (
			TARGET &&
			(!library.id ||
				library.login.toLowerCase() !== TARGET.toLowerCase() ||
				Date.now() - Date.parse(library.syncedAt) > 600000)
		) {
			setOpen(true);
			void run();
		} else if (library.id) setAccountUrl(library);
	}, [library]);
	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(""), 4000);
		return () => clearTimeout(timer);
	}, [notice]);
	const demo = !library?.id;

	/** 同一个分析任务可被取消，缓存提交期间不再响应重复操作。 */
	async function run(refresh = false) {
		if (!library || controller.current || saving) return;
		const task = new AbortController();
		controller.current = task;
		setError("");
		setNotice("");
		setProgress("正在读取公开 Stars…");
		try {
			const login = username(refresh ? library.login : draft);
			let next: Library;
			let cached = false;
			try {
				next = await analyze(
					login,
					task.signal,
					(text) => {
						if (controller.current === task) setProgress(text);
					},
					refresh ? library.id : undefined,
				);
			} catch (error) {
				if (
					refresh ||
					task.signal.aborted ||
					error instanceof MissingAccount ||
					login.toLowerCase() === library.login.toLowerCase()
				)
					throw error;
				// 仅在无法完成在线查询时展示相同账号上次已完成的结果。
				let previous: Library | null = null;
				try {
					previous = await cachedLibrary(login);
				} catch {
					/* 保留原始查询错误。 */
				}
				if (!previous) throw error;
				next = previous;
				cached = true;
			}
			if (task.signal.aborted) return;
			setSaving(true);
			setProgress("正在保存…");
			let saved = true;
			try {
				await savedLibrary(next, cached);
			} catch {
				saved = false;
			}
			setLibrary(next);
			setAccountUrl(next);
			setDraft("");
			setOpen(false);
			if (next.id !== library.id) window.scrollTo(0, 0);
			if (cached)
				setError(
					"在线更新失败，正在显示 @" +
						next.login +
						" 于 " +
						new Date(next.syncedAt).toLocaleString("zh-CN") +
						" 的分析结果。",
				);
			else if (saved)
				setNotice(
					"@" +
						next.login +
						" · 已" +
						(refresh ? "刷新" : "分析") +
						" " +
						next.repos.length.toLocaleString() +
						" 个仓库",
				);
			else setError("当前浏览器无法保存收藏，本次结果仅在当前页面有效。");
		} catch (err) {
			if (!task.signal.aborted)
				setError(err instanceof ImportError ? err.message : "读取失败，请检查网络后重试。");
		} finally {
			if (controller.current === task) {
				controller.current = null;
				setSaving(false);
				setProgress("");
			}
		}
	}

	/** 回到示例，保留各账号上次完整结果与本地标记。 */
	async function showDemo() {
		if (controller.current || saving) return;
		setSaving(true);
		try {
			await savedLibrary(null);
			setLibrary(DEMO);
			setAccountUrl(DEMO);
			setDraft("");
			setError("");
			setOpen(false);
			window.scrollTo(0, 0);
		} catch {
			setError("无法清除浏览器缓存，请稍后再试。");
		} finally {
			setSaving(false);
		}
	}

	/** 关闭分析窗口时保留输入内容，进度中的请求一并取消。 */
	function close() {
		if (saving) return;
		controller.current?.abort();
		if (library) setAccountUrl(library);
		setError("");
		setOpen(false);
	}
	if (!library)
		return (
			<main className="welcome">
				<Emblem />
				<p role="status">正在读取收藏…</p>
			</main>
		);

	const control = (
		<>
			{!demo && (
				<Button
					className="sync"
					variant="outline"
					disabled={saving}
					aria-label={progress ? "取消刷新" : "刷新收藏"}
					title={progress ? "取消刷新" : "刷新收藏"}
					onClick={() => (progress ? controller.current?.abort() : void run(true))}
					leadingIcon={progress ? <Close /> : <Refresh />}
				>
					<span>{progress ? "取消" : "刷新"}</span>
				</Button>
			)}
			<Button
				className={demo ? "import-button inverse" : "switch-account"}
				variant="plain"
				disabled={!!progress || saving}
				aria-label={demo ? "分析 GitHub 账号" : "切换账号"}
				title={demo ? "分析 GitHub 账号" : "切换账号 · @" + library.login}
				onClick={() => {
					setError("");
					setNotice("");
					setOpen(true);
				}}
			>
				{demo ? (
					<>
						<Github />
						<span>分析 GitHub 账号</span>
						<b>分析</b>
					</>
				) : (
					<>
						<Avatar name={library.login} src={library.avatar} />
						<span>切换账号</span>
						<ChevronDown />
					</>
				)}
			</Button>
		</>
	);

	const feedback = progress ? (
		<div className="sync-status" role="status">
			{progress}
		</div>
	) : error ? (
		<div role="alert">
			{error}
			<Button size="xs" variant="plain" aria-label="关闭提示" onClick={() => setError("")}>
				<Close />
			</Button>
		</div>
	) : notice ? (
		<div className="undo" role="status">
			<Done />
			{notice}
		</div>
	) : null;

	return (
		<>
			<Workspace key={library.id} library={library} control={control} notice={!open && feedback} />
			{open && (
				<Modal title={demo ? "分析 GitHub 账号" : "切换账号"} onClose={close}>
					<form
						className="import-form"
						onSubmit={(e) => {
							e.preventDefault();
							void run();
						}}
					>
						{!demo && (
							<div className="current-profile">
								<Avatar name={library.login} src={library.avatar} />
								<span>@{library.login}</span>
								<Button
									variant="plain"
									size="xs"
									onClick={showDemo}
									disabled={!!progress || saving}
									title="保留本机分析记录，返回示例"
								>
									返回示例
								</Button>
							</div>
						)}
						<label htmlFor="profile">GitHub 主页链接或用户名</label>
						<input
							id="profile"
							autoFocus
							value={draft}
							placeholder="https://github.com/octocat"
							spellCheck={false}
							autoCapitalize="none"
							autoCorrect="off"
							autoComplete="off"
							readOnly={!!progress || saving}
							aria-describedby="import-help"
							aria-invalid={!!error}
							onChange={(e) => {
								setDraft(e.target.value);
								setError("");
							}}
						/>
						<p id="import-help">自动分类公开 Stars，查看收藏趋势和近期更新。</p>
						{feedback}
						<div className="import-actions">
							{progress ? (
								<Button disabled={saving} onClick={() => controller.current?.abort()}>
									取消分析
								</Button>
							) : (
								<button className="sf-button inverse" type="submit" disabled={!draft.trim() || saving}>
									<Github />
									开始分析
								</button>
							)}
						</div>
					</form>
				</Modal>
			)}
		</>
	);
}

/** 账号隔离本地标记，按稳定的 GitHub 节点 ID 保留改名后的记录。 */
function Workspace({
	library,
	control,
	notice,
}: {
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
	const [dark, setDark] = useState(() => {
		try {
			return localStorage.getItem("theme") === "dark";
		} catch {
			return false;
		}
	});
	const [list, setList] = useState(() => {
		try {
			return localStorage.getItem("view") === "list";
		} catch {
			return false;
		}
	});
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
		try {
			localStorage.setItem("theme", dark ? "dark" : "light");
			localStorage.setItem("view", list ? "list" : "grid");
		} catch {
			/* 禁用存储时仍可切换当前页面视图。 */
		}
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
						<small>{demo ? "体验模式" : "公开收藏"}</small>
					</div>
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
							的数据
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
				</header>
				{notice}
				{warning}
				<a href="#results" className="skip">
					跳过热力图，直接查看仓库
				</a>
				<Activity
					login={demo ? undefined : library.login}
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
										: !demo && !items.length
											? "这个账号没有可见的公开收藏"
											: "这里还没有收藏"}
						</h3>
						{!demo && !items.length ? (
							<p>账号可能隐藏了收藏，或尚未标星任何仓库。</p>
						) : (
							<Button onClick={() => filter(DEFAULTS)}>查看全部收藏</Button>
						)}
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
