import type { Marks } from "./catalog";
import type { Library } from "./types";

// 用公开组织或作者 ID 取头像，避免组织页面返回通用占位图。
const AVATARS: Record<string, number> = {
	vercel: 14985020,
	mrdoob: 97088,
	openai: 14957082,
	"remotion-dev": 85344006,
	ollama: 151674099,
	excalidraw: 59452120,
	anthropics: 76263028,
	vuejs: 6128107,
	"n8n-io": 45487711,
	blender: 52924476,
	godotengine: 6318500,
	microsoft: 6154722,
	supabase: 54469796,
	sindresorhus: 170270,
	"Adobe-CEP": 7475984,
	"shadcn-ui": 139895814,
	obsidianmd: 65011256,
	FFmpeg: 729418,
	github: 9919,
	grafana: 7195757,
	OWASP: 155815,
	facebook: 349478847,
	pytorch: 21003710,
	huggingface: 25720743,
	"rust-lang": 5430905,
	"umami-software": 105618662,
	"Comfy-Org": 166579949,
	denoland: 42048915,
	modelcontextprotocol: 182288589,
	freeCodeCamp: 9892522,
	jupyter: 7388996,
	vitejs: 65625612,
	tailwindlabs: 67109815,
	kubernetes: 13629408,
	musescore: 380563,
	elastic: 6764390,
};

// 固定的示例书架，仅演示交互。时间和统计数字不代表 GitHub 实时数据。
const PROJECTS: [string, string, string, string, number][] = [
	[
		"vercel/next.js",
		"用 React 构建全栈网站，支持文件路由、服务端渲染和静态生成。",
		"TypeScript",
		"react frontend nextjs",
		138200,
	],
	[
		"mrdoob/three.js",
		"在浏览器里搭建三维场景，控制相机、灯光与材质。",
		"JavaScript",
		"threejs webgl 3d",
		112000,
	],
	["openai/whisper", "将多语言语音转写成文字，也能用来生成视频字幕。", "Python", "speech audio asr", 89700],
	[
		"remotion-dev/remotion",
		"用 React 编写时间轴、转场和字幕，批量生成视频。",
		"TypeScript",
		"remotion video",
		32700,
	],
	["ollama/ollama", "在本地运行和管理大语言模型，通过命令行或 API 调用。", "Go", "llm ollama cli", 159000],
	[
		"excalidraw/excalidraw",
		"手绘风格的协作白板，为讨论快速画出流程图和线框图。",
		"TypeScript",
		"drawing design canvas",
		104000,
	],
	[
		"anthropics/skills",
		"为 Claude Code 提供可复用的 Agent 技能与示例。",
		"Python",
		"agent skills claude-code",
		81200,
	],
	["vuejs/core", "渐进式前端框架，用响应式状态和组件构建应用。", "TypeScript", "vue frontend", 52500],
	[
		"n8n-io/n8n",
		"用可视化节点连接服务和 AI 助手，自动执行重复工作。",
		"TypeScript",
		"automation workflow n8n",
		161000,
	],
	["blender/blender", "开源三维创作套件，涵盖建模、动画、模拟和渲染。", "C++", "blender 3d rendering", 17500],
	[
		"godotengine/godot",
		"制作跨平台的 2D 和 3D 游戏，内置场景编辑和物理模拟。",
		"C++",
		"godot game gamedev",
		100800,
	],
	[
		"microsoft/vscode",
		"可扩展的代码编辑器，集成终端、调试器和版本管理。",
		"TypeScript",
		"editor vscode code",
		180000,
	],
	[
		"supabase/supabase",
		"以 PostgreSQL 为核心的后端平台，提供认证、存储和实时订阅。",
		"TypeScript",
		"database postgres",
		89000,
	],
	["sindresorhus/awesome", "按主题整理技术资源和工具清单。", "Markdown", "awesome resources", 401000],
	["Adobe-CEP/Samples", "图像创作软件的扩展示例与开发资料。", "JavaScript", "image extension", 2700],
	["shadcn-ui/ui", "便于定制的 React 界面组件集合。", "TypeScript", "ui components react", 99000],
	[
		"obsidianmd/obsidian-releases",
		"本地 Markdown 笔记和知识库工具的发布记录。",
		"JavaScript",
		"notes obsidian",
		16200,
	],
	["FFmpeg/FFmpeg", "音视频转码、裁剪与格式转换工具。", "C", "ffmpeg video cli", 56000],
	["github/gitignore", "为不同开发环境准备的 Git 忽略规则合集。", "Shell", "git developer", 169000],
	["grafana/grafana", "监控应用性能与基础设施，搭建可交互的数据面板。", "Go", "monitoring devops", 73300],
	["OWASP/CheatSheetSeries", "常见网络安全问题的防范清单。", "Markdown", "security cybersecurity", 30800],
	["facebook/react", "用于构建用户界面的 JavaScript 库。", "JavaScript", "react ui library", 239000],
	["pytorch/pytorch", "面向深度学习的张量计算和模型训练框架。", "Python", "pytorch machine-learning", 93900],
	["huggingface/transformers", "加载、微调和评估预训练模型。", "Python", "transformers llm", 158000],
	["rust-lang/rust", "注重性能与内存安全的系统编程语言。", "Rust", "rust compiler", 106000],
	[
		"umami-software/umami",
		"分析网站访问来源与转化，评估营销活动表现。",
		"TypeScript",
		"marketing analytics",
		32000,
	],
	["Comfy-Org/ComfyUI", "用节点编排图像生成及后期处理流程。", "Python", "comfyui image", 95600],
	["denoland/deno", "内置测试、格式化与依赖管理的 JavaScript 运行时。", "Rust", "runtime cli", 105000],
	[
		"modelcontextprotocol/servers",
		"MCP 服务示例，帮助智能体连接外部工具。",
		"TypeScript",
		"mcp agent",
		79500,
	],
	[
		"freeCodeCamp/freeCodeCamp",
		"通过交互式编程课程和实践项目系统学习开发。",
		"TypeScript",
		"learning education courses",
		429000,
	],
	["jupyter/notebook", "在同一份笔记里组合代码、图表和解释。", "Python", "notes notebook", 13000],
	["vitejs/vite", "快速启动前端开发服务器，支持热更新与生产构建。", "TypeScript", "vite frontend", 76800],
	[
		"tailwindlabs/tailwindcss",
		"通过实用类组织页面样式，快速实现响应式布局。",
		"TypeScript",
		"css frontend",
		91400,
	],
	["kubernetes/kubernetes", "编排容器化应用的部署、扩缩容和运行。", "Go", "kubernetes devops", 120000],
	["musescore/MuseScore", "创作、编辑和播放乐谱的免费音乐软件。", "C++", "music audio", 13900],
	["elastic/elasticsearch", "分布式搜索和数据分析引擎。", "Java", "database search", 76000],
];
export const DEMO_MARKS: Marks = {
	"demo-1": { later: true },
	"demo-5": { later: true },
	"demo-8": { later: true },
	"demo-6": { reviewed: true },
	"demo-9": { reviewed: true },
};

/** 用相对日期生成可操作的示例，永不读取访客或站点所有者的数据。 */
export function demoLibrary(): Library {
	const ago = (days: number) => {
		const d = new Date();
		d.setDate(d.getDate() - days);
		return d.toISOString();
	};
	return {
		id: 0,
		login: "示例收藏",
		avatar: "",
		syncedAt: ago(0),
		repos: PROJECTS.map(([nameWithOwner, description, name, topics, stargazerCount], i) => ({
			id: "demo-" + i,
			nameWithOwner,
			description,
			topics: topics.split(" "),
			stargazerCount,
			forkCount: Math.round(stargazerCount / (6 + (i % 9))),
			primaryLanguage: {
				name,
				color:
					(
						{ Python: "#3572a5", JavaScript: "#e6c429", TypeScript: "#3178c6", Go: "#00add8" } as Record<
							string,
							string
						>
					)[name] || null,
			},
			avatar: "https://avatars.githubusercontent.com/u/" + AVATARS[nameWithOwner.split("/")[0]] + "?s=96",
			isPrivate: false,
			isArchived: false,
			starredAt: ago(i < 8 ? [0, 0, 1, 2, 2, 2, 4, 6][i] : Math.round(8 + ((i - 8) / 27) ** 1.3 * 350)),
			pushedAt: ago((i * 11) % 17),
		})),
	};
}
