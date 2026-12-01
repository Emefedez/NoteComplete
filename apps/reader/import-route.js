import { PACK_FORMAT } from './study-pack.js';
import { quizzesFromMarkdown } from './quiz-import.js';

export async function classifyImport(file) {
  const name = String(file?.name || '');
  if (/\.ncstudy$/i.test(name)) return 'study-pack';
  const mayPeek = file?.size < 24 * 1024 * 1024 && !/\.(nfedit|noteful|notecomp(lete)?|notepart|pdf|png|jpe?g|webp|gif|bmp|svg|avif|heic|heif|jfif|apng|ico|mp3|m4a|wav|ogg|oga|opus|flac|aac|weba|mp4|m4v|webm|mkv|mov|avi|ogv|docx|docm|dotx|doc|rtf|odt|fodt|xlsx|xlsm|xlsb|xls|ods|fods|pptx|pptm|ppt|odp|epub|ipynb|html?|tar|zip|gz)$/i.test(name);
  if (/\.json$/i.test(name) || mayPeek) {
    if (file.size > 24 * 1024 * 1024) return 'document';
    const text = await file.text();
    const trimmed = text.trimStart();
    if (/\.json$/i.test(name) || trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const value = JSON.parse(trimmed);
        if (value?.format === PACK_FORMAT) return 'study-pack';
        if ((Array.isArray(value) ? value : [value]).some((d) => Array.isArray(d?.cards))) return 'deck';
      } catch {   }
      if (/\.json$/i.test(name)) return 'document';
    }
    if ((/\.(md|markdown)$/i.test(name) || !/\.[a-z0-9]{1,8}$/i.test(name)) && quizzesFromMarkdown(text).quizzes.length) return 'quiz-markdown';
    return 'document';
  }
  return 'document';
}
