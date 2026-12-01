// Prefer original TeX when embedded. Writer also produces plain presentation MathML.
const local = node => node?.name?.split(':').at(-1);
const children = node => node.children.filter(child => typeof child !== 'string');
const text = node => typeof node === 'string' ? node : node.children.map(text).join('');
const operators = new Map([
  ['−', '-'], ['×', '\\times '], ['·', '\\cdot '], ['÷', '\\div '],
  ['≤', '\\le '], ['≥', '\\ge '], ['≠', '\\ne '], ['→', '\\to '],
  ['⇒', '\\Rightarrow '], ['∞', '\\infty '], ['∑', '\\sum '], ['∏', '\\prod '],
  ['∫', '\\int '], ['∈', '\\in '], ['∧', '\\land '], ['∨', '\\lor '],
  ['⟨', '\\langle '], ['⟩', '\\rangle '], ['|', '\\vert '], ['{', '\\{'], ['}', '\\}'],
  ['%', '\\%'], ['&', '\\&'], ['#', '\\#'], ['$', '\\$'], ['_', '\\_'],
]);
const prose = value => value.replace(/\\/g, '\\textbackslash ').replace(/[{}$%&#_]/g, '\\$&');

function latex(node) {
  const name = local(node), elements = children(node);
  const parts = () => elements.map(latex).join('');
  const at = i => elements[i] ? latex(elements[i]) : '';
  switch (name) {
    case 'semantics': return at(0);
    case 'annotation':
    case 'annotation-xml': return '';
    case 'mi': {
      const value = prose(text(node));
      return node.attrs.mathvariant === 'normal' && value.length > 1 ? `\\mathrm{${value}}` : value;
    }
    case 'mn': return prose(text(node));
    case 'mo': return operators.get(text(node)) ?? prose(text(node));
    case 'ms':
    case 'mtext': return `\\text{${prose(text(node))}}`;
    case 'mfrac': return `\\frac{${at(0)}}{${at(1)}}`;
    case 'msqrt': return `\\sqrt{${parts()}}`;
    case 'mroot': return `\\sqrt[${at(1)}]{${at(0)}}`;
    case 'msub': return `{${at(0)}}_{${at(1)}}`;
    case 'msup': return `{${at(0)}}^{${at(1)}}`;
    case 'msubsup': return `{${at(0)}}_{${at(1)}}^{${at(2)}}`;
    case 'mover': return `\\overset{${at(1)}}{${at(0)}}`;
    case 'munder': return `\\underset{${at(1)}}{${at(0)}}`;
    case 'munderover': return `\\overset{${at(2)}}{\\underset{${at(1)}}{${at(0)}}}`;
    case 'mfenced': {
      const { open = '(', close = ')', separators = ',' } = node.attrs;
      return (operators.get(open) ?? open) + elements.map(latex).join(separators[0] || '') + (operators.get(close) ?? close);
    }
    case 'mtable': return `\\begin{matrix}${elements.map(row => children(row).map(latex).join('&')).join('\\\\')}\\end{matrix}`;
    case 'mspace': return node.attrs.linebreak === 'newline' ? '' : '\\,';
    default: return parts();
  }
}

export function odfEquation(math) {
  if (!math) return null;
  const semantics = children(math).find(node => local(node) === 'semantics');
  const source = semantics && children(semantics).find(node => local(node) === 'annotation' && /(?:tex|latex)$/i.test(node.attrs.encoding || ''));
  const tex = (source ? text(source) : latex(math)).trim().replace(/\s*\r?\n\s*/g, ' ');
  if (!tex) return null;
  return { tex, display: math.attrs.display === 'block' };
}
