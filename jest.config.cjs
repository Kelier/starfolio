module.exports = {
	testEnvironment: "node",
	transform: { "^.+\\.ts$": ["ts-jest", { tsconfig: { module: "CommonJS", moduleResolution: "node" } }] },
};
