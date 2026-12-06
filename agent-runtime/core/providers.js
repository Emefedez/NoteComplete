export const AGENT_PROVIDERS = Object.freeze([
  {
    id: 'claude',
    name: 'Claude Code',
    cli: 'claude',
    aliases: ['claude'],
    install: {
      npm: 'npm install -g @anthropic-ai/claude-code',
      linux: 'npm install -g @anthropic-ai/claude-code',
      wsl: 'npm install -g @anthropic-ai/claude-code',
      android: 'npm install -g @anthropic-ai/claude-code',
    },
    login: { command: ['claude', 'login'], envKeys: ['ANTHROPIC_API_KEY'] },
    capabilities: { terminal: true, sessions: true, permissions: true, streaming: true, mcp: true, vision: true },
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    cli: 'codex',
    aliases: ['codex'],
    install: {
      npm: 'npm install -g @openai/codex',
      linux: 'npm install -g @openai/codex',
      wsl: 'npm install -g @openai/codex',
      android: 'npm install -g @openai/codex',
    },
    login: { command: ['codex', 'login'], envKeys: ['OPENAI_API_KEY'] },
    capabilities: { terminal: true, sessions: true, permissions: true, streaming: true, mcp: true, vision: true },
  },
  {
    id: 'antigravity',
    name: 'Antigravity',
    cli: 'agy',
    aliases: ['agy', 'antigravity'],
    install: {
      linux: 'https://antigravity.google/download',
      wsl: 'https://antigravity.google/download',
    },
    login: { command: ['agy', 'login'], envKeys: ['GEMINI_API_KEY'] },
    capabilities: { terminal: true, sessions: true, permissions: true, streaming: true, mcp: true, vision: true },
  },
  {
    id: 'opencode',
    name: 'OpenCode',
    cli: 'opencode',
    aliases: ['opencode'],
    install: {
      npm: 'npm install -g opencode-ai',
      linux: 'curl -fsSL https://opencode.ai/install | bash',
      wsl: 'curl -fsSL https://opencode.ai/install | bash',
      android: 'npm install -g opencode-ai',
    },
    login: { command: ['opencode', 'auth', 'login'], envKeys: ['OPENAI_API_KEY', 'ANTHROPIC_API_KEY', 'GEMINI_API_KEY'] },
    capabilities: { terminal: true, sessions: true, permissions: true, streaming: true, mcp: true, vision: true },
  },
  {
    id: 'muse',
    name: 'Muse Code',
    cli: 'muse',
    aliases: ['muse'],
    install: {
      npm: 'npm install -g @muse/cli',
      linux: 'npm install -g @muse/cli',
      wsl: 'npm install -g @muse/cli',
    },
    login: { command: ['muse', 'login'], envKeys: [] },
    capabilities: { terminal: true, sessions: true, permissions: false, streaming: true, mcp: true, vision: true },
  },
  {
    id: 't3code',
    name: 'T3 Code',
    cli: 't3code',
    aliases: ['t3code', 't3-code'],
    install: {
      linux: 'AppImage / local service on :3773',
      wsl: 'AppImage inside WSL2 on :3773',
    },
    login: { command: [], envKeys: [] },
    capabilities: { terminal: false, sessions: true, permissions: false, streaming: true, mcp: false, vision: true },
  },
]);

export function providerById(id) {
  return AGENT_PROVIDERS.find((p) => p.id === id) || null;
}

export function listProviderDefinitions() {
  return AGENT_PROVIDERS.map((p) => ({
    ...p,
    install: { ...p.install },
    login: { ...p.login, command: [...(p.login.command || [])], envKeys: [...(p.login.envKeys || [])] },
    capabilities: { ...p.capabilities },
  }));
}
