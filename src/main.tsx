import { Button, Select } from "./ui";
import { fetchStars } from "./github";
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
import type { Library } from "./types";
import "./style.css";

const PAGE = 36;
const SECTIONS = { 全部收藏: Grid, "近 7 天收藏": Clock, 稍后看: Bookmark, 已回顾: Done };
const ORDER = ["最近收藏", "最近推送", "最多 Star", "最早收藏"];

const CACHE = "kelier:public-stars:v1";

/** 选择较新的公开快照。 */
async function load(): Promise<Library | null> {
	let local: Library | null = null;
	try {
		local = JSON.parse(localStorage.getItem(CACHE) || "null");
	} catch {
		/* 损坏的缓存由部署快照替代。 */
	}
	try {
		const response = await fetch("/library.json");
		if (!response.ok) return local;
		const built: Library = await response.json();
		return local && local.syncedAt > built.syncedAt ? local : built;
	} catch {
		return local;
	}
}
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

/** 应用入口。失败或取消同步时保留当前可用结果。 */
function App() {
	const [library, setLibrary] = useState<Library | null>();
	const [error, setError] = useState("");
	const [success, setSuccess] = useState(false);
	useEffect(() => {
		if (!success) return;
		const timer = setTimeout(() => setSuccess(false), 3500);
		return () => clearTimeout(timer);
	}, [success]);
	const [progress, setProgress] = useState("");
	const controller = useRef<AbortController | null>(null);
	useEffect(() => {
		void (async () => {
			try {
				setLibrary(await load());
			} catch {
				setError("读取本地收藏失败，请检查服务后重试。");
				setLibrary(null);
			}
		})();
	}, []);
	/** 串行同步，防止连续点击导致重复请求。 */
	async function refresh() {
		if (controller.current) {
			controller.current.abort();
			return;
		}
		const task = new AbortController();
		controller.current = task;
		setSuccess(false);
		setProgress("准备同步");
		setError("");
		try {
			const next = await fetchStars(task.signal, setProgress);
			try {
				localStorage.setItem(CACHE, JSON.stringify(next));
			} catch {
				localStorage.removeItem(CACHE);
			}
			setLibrary(next);
			setSuccess(true);
		} catch {
			setError(
				task.signal.aborted
					? "同步已取消，保留原有收藏。"
					: "同步失败，请检查网络或等待 GitHub 请求额度恢复后重试。",
			);
		} finally {
			controller.current = null;
			setProgress("");
		}
	}
	const notice = success ? (
		<div className="undo" role="status">
			<Done />
			已同步 {library?.repos.length.toLocaleString()} 个仓库
		</div>
	) : progress ? (
		<div className="sync-status" role="status">
			正在同步 GitHub · {progress}
		</div>
	) : (
		error && (
			<div role="alert">
				{error}
				<Button size="xs" onClick={refresh}>
					重试
				</Button>
				<Button size="xs" variant="plain" onClick={() => setError("")} aria-label="关闭提示">
					<Close />
				</Button>
			</div>
		)
	);
	const control = (
		<Button
			className={progress ? "sync running" : "sync"}
			aria-label={progress ? "取消同步" : "同步 GitHub"}
			variant="outline"
			size="s"
			onClick={refresh}
			leadingIcon={progress ? <Close /> : <Refresh />}
		>
			<span>{progress ? "取消 " + progress : "同步"}</span>
		</Button>
	);
	if (!library)
		return (
			<main className="welcome">
				<Emblem />
				<h1>Starfolio</h1>
				{notice}
				{library === undefined ? (
					"正在读取收藏…"
				) : (
					<>
						<p>从 GitHub 同步 Kelier 的公开 Star</p>
						{control}
					</>
				)}
			</main>
		);
	return <Workspace key={library.login} library={library} control={control} notice={notice} />;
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
	const key = "starfolio:" + library.login;
	const [marks, setMarks] = useState<Marks>(() => JSON.parse(localStorage.getItem(key) || "{}"));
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
					<Avatar name={library.login} src={library.avatar} />
					<div>
						<b>{library.login}</b>
						<small>GitHub</small>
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
					<span className="stamp">
						{new Date(library.syncedAt).toLocaleString("zh-CN", {
							month: "numeric",
							day: "numeric",
							hour: "2-digit",
							minute: "2-digit",
						})}{" "}
						已同步
					</span>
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
