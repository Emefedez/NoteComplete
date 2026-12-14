import { templates, matches } from './handwrite.js';

const response = await fetch(new URL('../vendor/chinese/strokes/handwriting.json', import.meta.url));
if (!response.ok) throw Error('Stroke shapes unavailable');
const index = templates(await response.json());
self.onmessage = ({ data: { version, paths } }) => {
  self.postMessage({ version, chars: matches(paths, index) });
};
