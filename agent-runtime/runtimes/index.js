import { RUNTIME_KINDS } from '../core/protocol.js';
import { MockAgentRuntime } from '../core/mock-runtime.js';
import { NativeRuntime } from './native-runtime.js';
import { WSLRuntime } from './wsl-runtime.js';

export function detectDefaultRuntimeKind(platform = process.platform) {
  if (platform === 'win32') return RUNTIME_KINDS.WSL;
  if (platform === 'android') return RUNTIME_KINDS.COMPANION;
  return RUNTIME_KINDS.NATIVE;
}

export function createAgentRuntime({ kind = 'auto', platform = process.platform, workspace, aiRunner, distro } = {}) {
  const chosen = kind === 'auto' ? detectDefaultRuntimeKind(platform) : kind;
  if (chosen === RUNTIME_KINDS.MOCK) return new MockAgentRuntime({ workspace });
  if (chosen === RUNTIME_KINDS.WSL) return new WSLRuntime({ distro, workspace });
  return new NativeRuntime({ workspace, aiRunner });
}

export { NativeRuntime, WSLRuntime, MockAgentRuntime };
