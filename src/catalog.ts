import type { Repo } from "./types";

// 按工作目的先匹配具体产物，再匹配通用平台。工具和项目类型单独索引。
const RULES = {
	视频与剪辑:
		/\b(videos?|films?|filmmaking|cinematic|cinema|footage|capcut|davinci resolve|ffmpeg|remotion|vidu|seedance|text2video|i2v|t2v|movie|lip sync|livestream|digital human|live streaming|vtuber|subtitles?)\b|视频|剪辑|短剧|电影|数字人|影视|字幕|直播/,
	游戏开发:
		/\b(games?|gaming|gamedev|gameplay|unity3d|godot|unreal engine|rpg|minecraft|steam|unity engine)\b|游戏|手游/,
	动画与三维:
		/\b(3d|three\.?js|webgl|webgpu|gltf|blender|motion graphics|animation[s]?|rendering|vfx|shaders?|gaussian splatting|vulkan|svg animation|glsl|rigging|opengl)\b|动画|三维|动效|建模|渲染|特效/,
	音频与音乐:
		/\b(audio|music|midi|speech|tts|asr|voice|whisper|sound|podcast|suno|song|spotify|mp3|transcription)\b|音频|音乐|语音|播客|配音|声音|声学/,
	设计与图像:
		/\b(designs?|designer|figma|images?|svg|icons?|photos?|graphics|fonts?|illustration|typography|drawing|canvas|photoshop|sketch|photography|comfyui|stable diffusion|diffusers|flux|pixel art|art|text2image|diffusion models?)\b|设计|图片|图像|图标|绘画|绘图|视觉|美术|字体|生图|画布/,
	网络安全:
		/\b(security|cybersecurity|infosec|osint|pentest|pentesting|vulnerability|hacking|malware|forensics|reverse engineering|privacy|encryption|ctf|passwords?)\b|安全|漏洞|逆向|隐私|加密|渗透/,
	办公与知识:
		/\b(knowledge|notes?|notion|obsidian|office|productivity|pdf|markdown|pptx?|excel|documents?|books?|reading|writing|slides?|wiki|presentation[s]?|translation|resume|ebook|blog|rss|todo|clipboard|calendar|email)\b|办公|文档|笔记|知识|写作|翻译|简历|阅读|书籍|演示|表格|论文|小说|博客|邮件/,
	营销与运营:
		/\b(seo|marketing|ecommerce|analytics|advertising|social media|growth|e commerce|crm)\b|营销|运营|增长|电商|广告|小红书|自媒体|舆情/,
	"Agent 与自动化":
		/\b(agents?|agentic|skills?|mcp|claude code|codex|openclaw|open ai assistants|opencode|automation|automate|automated|workflows?|n8n|copilot|bots?|chatbots?|claude|cursor|playwright|scraping|crawler|puppeteer|rpa|browser use)\b|智能体|自动化|助手|工作流|机器人|爬虫|采集/,
	"AI 与数据":
		/\b(ai|llms?|large language|neural|artificial intelligence|rag|models?|openai|gpt\w*|machine learning|deep learning|data science|big data|data analysis|pytorch|tensorflow|nlp|transformers?|chatgpt|ollama|visualization|charts?|inference|deepseek|gemini|qwen|ml|datasets?|embedding|statistics|trading|finance|quantitative)\b|模型|人工智能|机器学习|深度学习|量化|投资|数据分析|可视化|股票|金融/,
	前端开发:
		/\b(frontend|front end|react\w*|vue\w*|javascript|web|html5?|css\w*|svelte|angular|ui|tailwind\w*|nextjs|next\.js|components?|vite|webpack|jquery|website|nodejs|npm|chrome extension|browser extension)\b|前端|网页|组件|网站|小程序|浏览器插件/,
	运维与基础设施:
		/\b(kubernetes|k8s|docker|container|devops|cloud|linux|infrastructure|nginx|network\w*|proxy|vpn|dns|monitoring|deployment|serverless|homelab|self hosted|ci cd|aws|server|database|sql|mysql|redis|postgres\w*)\b|部署|服务器|数据库|容器|代理|运维|网络|监控|网关|自托管/,
	学习与资源:
		/\b(awesome\w*|learn\w*|resources?|tutorials?|courses?|guide|interviews?|cheatsheet|examples?|education|curated|university|algorithms?|roadmap|leetcode|lessons?)\b|学习|教程|课程|面试|资源|开源项目|合集|指南|算法|入门|教学/,
	软件开发:
		/\b(sdk|devtools?|developer|programming|terminal|shell|command line|cli|api|testing|framework|compiler|ide|code|git|vscode|editor|app|library|android|ios|macos|development|plugin|tool|rust|python|java|golang)\b|编程|开发|命令行|工具|应用|软件|代码|插件|框架|客户端|编辑器/,
};
export type Category = keyof typeof RULES | "待分类";
export const CATEGORIES = [...Object.keys(RULES), "待分类"] as Category[];
const TYPES = {
	Skill: /\bskills?\b|技能包/,
	MCP: /\bmcp\b|model context protocol/,
	插件: /\b(plugins?|extensions?|addons?)\b|插件|扩展/,
	命令行: /\b(cli|terminal|command line|shell)\b|命令行/,
	资源合集: /\b(awesome\w*|collection|curated|resources?|tutorials?|guide)\b|合集|集合|教程|指南/,
	应用: /\b(apps?|desktop|application|client|editor|platform)\b|客户端|应用|平台|编辑器/,
	模型: /\b(models? (training|weights|inference)|weights|checkpoint|inference|training)\b|模型|训练|推理/,
	库与框架: /\b(library|framework|sdk|components?|package)\b|框架|组件|函数库/,
};
// 中英文常用检索词，补足英文项目的中文搜索入口。
const ALIASES: Record<string, RegExp> = {
	"视频 剪辑 影片 短片": /\b(films?|cinematic|videos?|remotion|capcut|ffmpeg)\b|视频|剪辑/,
	"图像 图片 绘图": /\b(images?|drawing|photos?|stable diffusion|comfyui)\b|图片|绘图/,
	"三维 3d 建模 渲染": /\b(blender|3d|webgl|threejs|rendering)\b|三维|建模/,
	"动画 动效": /\b(animations?|motion graphics|gsap)\b|动效|动画/,
	"语音 配音": /\b(tts|speech|voice)\b|语音|配音/,
	"智能体 agent": /\bagents?\b|智能体/,
	"大模型 llm": /\b(llms?|large language models?)\b|大模型/,
	"爬虫 抓取": /\b(scraping|crawler|scraper)\b|爬虫/,
	"笔记 知识库": /\b(notes?|obsidian|notion|knowledge base)\b|笔记|知识库/,
	数据库: /\b(databases?|sql|postgres|mysql|redis)\b|数据库/,
	"教程 学习": /\b(learn|tutorials?|courses?)\b|教程/,
};
const TOOLS = [
	"Claude Code",
	"Codex",
	"ChatGPT",
	"OpenClaw",
	"OpenCode",
	"Cursor",
	"Gemini",
	"Copilot",
	"DeepSeek",
	"ComfyUI",
	"Blender",
	"Figma",
	"Remotion",
	"Three.js",
	"Godot",
	"Unity",
	"OpenAI",
	"Ollama",
	"React",
	"Vue",
	"Docker",
	"Obsidian",
	"Notion",
	"VS Code",
];

export interface Mark {
	category?: Category;
	later?: boolean;
	reviewed?: boolean;
	note?: string;
}
export type Marks = Record<string, Mark>;
export type Item = Repo & {
	category: Category;
	automatic: Category;
	tools: string[];
	types: string[];
	language: string;
	text: string;
	mark: Mark;
	day: number;
	pushed: number;
};

/** 按浏览器本地日历划分日期，避免夏令时和 UTC 跨日偏差。 */
export function dayOf(date: Date): number {
	return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000;
}

/** 领域得分综合名称、主题密度和简介，弱化泛用的编程工具词。 */
function classify(repo: Repo, language: string): Category {
	const normalize = (s: string) => s.toLowerCase().replace(/[-_]/g, " ");
	const name = normalize(repo.nameWithOwner.split("/")[1]);
	const description = normalize(repo.description || "");
	const topics = repo.topics.map(normalize);
	let best: Category = "待分类";
	let high = 0;
	for (const [key, pattern] of Object.entries(RULES)) {
		const matches = topics.filter((t) => pattern.test(t)).length;
		const first = description.search(pattern);
		let score =
			(pattern.test(name) ? 5 : 0) + Math.min(8, matches * 1.8) + (first < 0 ? 0 : first < 60 ? 4 : 1.5);
		if (key === "软件开发") score *= 0.32;
		if (key === "游戏开发" && /\b(game|games|godot|gamedev)\b/.test(name)) score += 2;
		if (key === "Agent 与自动化" && /^(openclaw|claude code|codex)$/.test(name)) score += 6;
		if (key === "前端开发" || key === "Agent 与自动化") score *= 0.78;
		if (score > high) {
			high = score;
			best = key as Category;
		}
	}
	if (high) return best;
	if (["CSS", "HTML", "Vue", "Svelte", "JavaScript", "TypeScript"].includes(language)) return "前端开发";
	return repo.primaryLanguage ? "软件开发" : "待分类";
}

/** 聚合 GitHub 仓库名、主题和描述。人工分类优先，原始结果保留供还原。 */
export function indexRepo(repo: Repo, mark: Mark = {}): Item {
	const language = repo.primaryLanguage?.name ?? "未标明";
	const source = [repo.nameWithOwner.split("/")[1], ...repo.topics, repo.description]
		.join(" ")
		.toLowerCase()
		.replace(/[-_]/g, " ");
	const automatic = classify(repo, language);
	const category = mark.category || automatic;
	const words = " " + source.replace(/[^a-z0-9]+/g, " ") + " ";
	const tools = TOOLS.filter(
		(tool) =>
			words.includes(" " + tool.toLowerCase().replace(".", " ") + " ") ||
			(tool === "Three.js" && words.includes(" threejs ")) ||
			(tool === "VS Code" && words.includes(" vscode ")),
	);
	const types = Object.entries(TYPES)
		.filter(([, pattern]) => pattern.test(source))
		.map(([key]) => key);
	const aliases = Object.keys(ALIASES).filter((k) => ALIASES[k].test(source));
	const text = [
		repo.nameWithOwner,
		source,
		...aliases,
		...repo.topics,
		repo.description,
		mark.note,
		category,
		language,
		...tools,
		...types,
	]
		.join(" ")
		.toLowerCase();
	return {
		...repo,
		language,
		category,
		automatic,
		tools,
		types,
		text,
		mark,
		day: dayOf(new Date(repo.starredAt)),
		pushed: repo.pushedAt ? dayOf(new Date(repo.pushedAt)) : -Infinity,
	};
}

export const DEFAULTS = {
	scope: "全部收藏",
	query: "",
	tool: "",
	kind: "",
	language: "",
	date: 0,
	order: "最近收藏",
};
export type Filters = typeof DEFAULTS;

/** 可在同一领域交叉检索多个词、工具、类型、语言和收藏日期。 */
export function filterItems(items: Item[], filters: Filters, today: number): Item[] {
	const { scope, query, language, tool, kind, date, order } = filters;
	const words = query.toLowerCase().trim().split(/\s+/);
	const results = items.filter((item) => {
		const visible =
			scope === "全部收藏" ||
			scope === item.category ||
			(scope === "稍后看" && item.mark.later) ||
			(scope === "已回顾" && item.mark.reviewed) ||
			(scope === "近 7 天收藏" && item.day > today - 7) ||
			(scope === "近 7 天更新" && item.pushed > today - 7);
		return (
			visible &&
			(!language || language === item.language) &&
			(!kind || item.types.includes(kind)) &&
			(!tool || item.tools.includes(tool)) &&
			(!date || date === item.day) &&
			words.every((w) => item.text.includes(w))
		);
	});
	if (order === "最多 Star") results.sort((a, b) => b.stargazerCount - a.stargazerCount);
	if (order === "最近推送") results.sort((a, b) => (b.pushedAt || "").localeCompare(a.pushedAt || ""));
	if (order === "最早收藏") results.reverse();
	return results;
}
