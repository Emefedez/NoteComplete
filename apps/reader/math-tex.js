export function normalizeTex(source, display = false) {
  const sentence = source.trim();
  if (display && /^\p{Lu}\p{L}+(?:[ ,;:]+\p{L}+){2,}[.!?]$/u.test(sentence)) {
    return `\\text{${sentence}}`;
  }
  const doubledEnvironment = /(?<!\\)\\\\begin\{/.test(source);
  const inEnvironment = /(?<!\\)\\begin\{/.test(source);
  if (doubledEnvironment || !inEnvironment) {
    source = source.replace(/(?<!\\)\\\\(?=[A-Za-z]{2,}\b)/g, '\\');
    if (doubledEnvironment) source = source.replace(/(?<!\\)\\\\\\\\(?!\\)/g, '\\\\');
  }
  let textDepth = 0;
  return source.replace(/\\(?:text(?:normal|rm|sf|tt|bf|it|sl|sc|up)?|mbox|operatorname)\s*\{|\\[{}]|[{}]|<=|>=/g, token => {
    if (token.endsWith('{') && token !== '\\{' && (token !== '{' || textDepth)) textDepth++;
    else if (textDepth && token === '}') textDepth--;
    if (textDepth) return token;
    return token === '<=' ? '≤' : token === '>=' ? '≥' : token;
  });
}
