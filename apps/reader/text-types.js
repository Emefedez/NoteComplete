export const DIAGRAM_EXTENSIONS = ['puml', 'plantuml', 'pu', 'iuml', 'wsd'];
export const isDiagramName = (name) => new RegExp(`\\.(${DIAGRAM_EXTENSIONS.join('|')})$`, 'i').test(name || '');

export const TEXT_EXTENSIONS = ['txt', 'md', 'markdown', 'typ', 'rst', 'adoc', 'asciidoc', 'org', 'rmd', 'qmd',
  'csv', 'tsv', 'log', 'json', 'yaml', 'yml', 'toml', 'xml', 'ini', 'conf', 'cfg', 'env', 'properties',
  'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'py', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'java', 'kt', 'swift', 'dart',
  'js', 'mjs', 'cjs', 'jsx', 'ts', 'tsx', 'css', 'scss', 'rs', 'go', 'rb', 'php', 'sql', 'tex', 'bib',
  'r', 'm', 'jl', 'hs', 'asm', 's', 'lua', 'vhd', 'vhdl', 'v', 'sv', 'mk', 'cmake', 'nix', 'proto',
  'awk', 'sed', 'diff', 'patch', ...DIAGRAM_EXTENSIONS];
const EXT = new RegExp(`\\.(${TEXT_EXTENSIONS.join('|')})$`, 'i');

export const OFFICE_EXTENSIONS = [
  'docx', 'docm', 'dotx', 'doc', 'rtf', 'odt', 'fodt',
  'xlsx', 'xlsm', 'xlsb', 'xls', 'ods', 'fods',
  'pptx', 'pptm', 'ppt', 'odp',
  'epub', 'ipynb',
];
export const OFFICE_NAME = new RegExp(`\\.(${OFFICE_EXTENSIONS.join('|')})$`, 'i');
export const isOfficeName = (name) => OFFICE_NAME.test(name || '');
export const isTableName = (name) => /\.(csv|tsv)$/i.test(name || '');

export const IMAGE_EXTENSIONS = ['png', 'jpg', 'jpeg', 'jfif', 'apng', 'webp', 'gif', 'bmp', 'avif', 'heic', 'heif', 'ico'];
export const IMAGE_NAME = new RegExp(`\\.(${IMAGE_EXTENSIONS.join('|')})$`, 'i');
export const isImageName = (name) => IMAGE_NAME.test(name || '');

export const AUDIO_EXTENSIONS = ['mp3', 'm4a', 'wav', 'ogg', 'oga', 'opus', 'flac', 'aac', 'weba'];
export const AUDIO_NAME = new RegExp(`\\.(${AUDIO_EXTENSIONS.join('|')})$`, 'i');
export const isAudioName = (name, type = '') => AUDIO_NAME.test(String(name || '')) || /^audio\//i.test(String(type || ''));

export const VIDEO_EXTENSIONS = ['mp4', 'm4v', 'webm', 'mkv', 'mov', 'avi', 'ogv'];
export const VIDEO_NAME = new RegExp(`\\.(${VIDEO_EXTENSIONS.join('|')})$`, 'i');
export const isVideoName = (name, type = '') => VIDEO_NAME.test(String(name || '')) || /^video\//i.test(String(type || ''));
export const isMediaName = (name, type = '') => isAudioName(name, type) || isVideoName(name, type);

export const RDATA_EXTENSIONS = ['rdata', 'rda', 'rds'];
export const RDATA_NAME = new RegExp(`\\.(${RDATA_EXTENSIONS.join('|')})$`, 'i');
export const isRDataName = (name) => RDATA_NAME.test(String(name || ''));
export const isRScriptName = (name) => /\.(r|rmd|qmd)$/i.test(String(name || ''));

export const hasExtension = (name) => /[^/\\]\.[^./\\]+$/.test(String(name || ''));
export const isMarkdownName = (name) => /\.(md|markdown)$/i.test(name || '');
export const isTextName = (name) => EXT.test(name || '') || (Boolean(name) && !String(name).startsWith('.') && !hasExtension(name));
export const TEXT_NAME = new RegExp(`(\\.(${TEXT_EXTENSIONS.join('|')})$)|^[^./\\\\]+$`, 'i');

export function looksLikeText(bytes) {
  const head = bytes.subarray(0, 8192);
  return !head.includes(0);
}
export function decodeText(bytes) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch { return new TextDecoder('windows-1252').decode(bytes); }
}
