
import { codeEditor } from './code-highlight.js';

export const isHtmlName = (name) => /\.html?$/i.test(name || '');
const STORE = 'notecomplete-html-state:';
const CSP = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline' data: blob:; img-src data: blob:; font-src data:; media-src data: blob:; connect-src 'none';";

function shim(seed, zoom = 1) {
  return `<script>(function(){var seed=${JSON.stringify(seed).replace(/</g, '\\u003c')},zoom=${Number(zoom) || 1};
function z(){document.documentElement.style.zoom=zoom}z();
addEventListener('message',function(e){if(e.source===parent&&e.data&&typeof e.data.noteCompleteZoom==='number'){zoom=e.data.noteCompleteZoom;z()}});
addEventListener('wheel',function(e){if(e.ctrlKey||e.metaKey){e.preventDefault();try{parent.postMessage({noteCompleteHtmlWheelZoom:e.deltaY},'*')}catch(err){}}},{passive:false});
addEventListener('mousedown',function(e){if(e.button===3||e.button===4){e.preventDefault()}},true);
addEventListener('mouseup',function(e){if(e.button===3||e.button===4){e.preventDefault();try{parent.postMessage({noteCompleteNavButton:e.button===3?'back':'forward'},'*')}catch(err){}}},true);
addEventListener('auxclick',function(e){if(e.button===3||e.button===4){e.preventDefault()}},true);
document.addEventListener('click',function(e){
  var a=e.target&&e.target.closest?e.target.closest('a[href]'):null;
  if(!a)return;
  var href=a.getAttribute('href')||'';
  if(!href)return;
  if(href.charAt(0)==='#'){
    e.preventDefault();
    var id=decodeURIComponent(href.slice(1));
    var target=id?(document.getElementById(id)||document.getElementsByName(id)[0]):document.documentElement;
    if(target&&target.scrollIntoView)target.scrollIntoView({behavior:'smooth',block:'start'});
    return;
  }
  e.preventDefault();
  try{parent.postMessage({noteCompleteHtmlLink:href},'*')}catch(err){}
},true);
function make(init,report){var d=Object.assign({},init);var s={getItem:function(k){return Object.prototype.hasOwnProperty.call(d,k)?d[k]:null},
setItem:function(k,v){d[String(k)]=String(v);report(d)},removeItem:function(k){delete d[k];report(d)},clear:function(){d={};report(d)},
key:function(i){return Object.keys(d)[i]||null}};Object.defineProperty(s,'length',{get:function(){return Object.keys(d).length}});return s}
var t=0;function send(d){clearTimeout(t);t=setTimeout(function(){try{parent.postMessage({noteCompleteHtmlState:d},'*')}catch(e){}},200)}
var ls=make(seed,send),ss=make({},function(){});
try{Object.defineProperty(window,'localStorage',{configurable:true,enumerable:true,get:function(){return ls}})}catch(e){try{Object.defineProperty(Window.prototype,'localStorage',{configurable:true,enumerable:true,get:function(){return ls}})}catch(e2){}}
try{Object.defineProperty(window,'sessionStorage',{configurable:true,enumerable:true,get:function(){return ss}})}catch(e){try{Object.defineProperty(Window.prototype,'sessionStorage',{configurable:true,enumerable:true,get:function(){return ss}})}catch(e2){}}
})()</script>`;
}

function darkener({ script, on, colors }) {
  return `<script>${script.replace(/<\/script/gi, '<\\/script')}</script><script>(function(){var want=${Boolean(on)},colors=${JSON.stringify(colors || {}).replace(/</g, '\\u003c')},own=null;
function bg(e){var m=e&&getComputedStyle(e).backgroundColor.match(/[\\d.]+/g);return m&&(m.length<4||+m[3]>0.5)?m:null}
function apply(){var D=window.DarkReader;if(!D||document.readyState==='loading')return;
if(own===null){var c=bg(document.body)||bg(document.documentElement);own=!!c&&(0.2126*c[0]+0.7152*c[1]+0.0722*c[2])/255<0.4;try{parent.postMessage({noteCompleteOwnDark:own},'*')}catch(e){}}
if(want&&!own)D.enable(colors);else if(D.isEnabled())D.disable()}
document.addEventListener('DOMContentLoaded',apply);
addEventListener('message',function(e){if(e.source===parent&&e.data&&typeof e.data.noteCompleteDark==='boolean'){want=e.data.noteCompleteDark;apply()}});
})()</script>`;
}

const TAILWIND_CDN = /<script\b[^>]*\bsrc=["'][^"']*cdn\.tailwindcss\.com[^"']*["'][^>]*>\s*<\/script>/i;

export function prepareHtml(source, seed = {}, dark = null, zoom = 1, tailwind = null) {
  let page = source;
  if (tailwind?.script && TAILWIND_CDN.test(page)) {
    const inline = `<script>${tailwind.script.replace(/<\/script/gi, '<\\/script')}</script>`;
    page = page.replace(TAILWIND_CDN, () => inline);
  }
  const tag = shim(seed, zoom) + (dark?.script ? darkener(dark) : '');
  const head = /<head[^>]*>/i.exec(page);
  if (head) return page.slice(0, head.index + head[0].length) + tag + page.slice(head.index + head[0].length);
  const html = /<html[^>]*>/i.exec(page);
  if (html) return page.slice(0, html.index + html[0].length) + tag + page.slice(html.index + html[0].length);
  return tag + page;
}

export function htmlViewer({ root, frame, title, reload, clear, status, darkScript = null, tailwindScript = null, darkColors = () => ({}), onOwnDark = () => {}, editorHost = null, edit = null, onChange = () => {}, onLink = null, onWheelZoom = null, onNavButton = null }) {
  let key = '', source = '', currentTitle = '', dark = false, darkInFrame = false, renders = 0, zoom = 1, editing = false, code = null;
  const read = () => {
    try {
      return (typeof localStorage !== 'undefined' && JSON.parse(localStorage.getItem(STORE + key))) || {};
    } catch {
      return {};
    }
  };
  const fresh = () => {
    if (!frame.replaceWith || !frame.ownerDocument) return frame;
    const next = frame.ownerDocument.createElement('iframe');
    for (const name of ['id', 'class', 'title', 'sandbox', 'csp']) {
      const value = frame.getAttribute(name);
      if (value !== null) next.setAttribute(name, value);
    }
    next.hidden = frame.hidden;
    frame.replaceWith(next);
    return next;
  };
  const paint = (script, tailwind) => {
    frame = fresh();
    darkInFrame = Boolean(script);
    frame.srcdoc = prepareHtml(source, read(), script ? { script, on: dark, colors: darkColors() } : null, zoom, tailwind ? { script: tailwind } : null);
  };
  const render = () => {
    const token = ++renders;
    onOwnDark(null);
    const darkJob = dark && darkScript ? darkScript().catch(() => '') : '';
    const twJob = tailwindScript && /cdn\.tailwindcss\.com/i.test(source) ? tailwindScript().catch(() => '') : '';
    if (!darkJob && !twJob) return paint('', '');
    Promise.all([darkJob, twJob]).then(([script, tailwind]) => { if (token === renders) paint(script, tailwind); });
  };
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('message', (event) => {
      if (root.hidden || event.source !== frame.contentWindow || !key) return;
      if (typeof event.data?.noteCompleteOwnDark === 'boolean') return onOwnDark(event.data.noteCompleteOwnDark);
      if (typeof event.data?.noteCompleteHtmlLink === 'string') return onLink?.(event.data.noteCompleteHtmlLink);
      if (typeof event.data?.noteCompleteHtmlWheelZoom === 'number') return onWheelZoom?.(event.data.noteCompleteHtmlWheelZoom);
      if (event.data?.noteCompleteNavButton === 'back' || event.data?.noteCompleteNavButton === 'forward') return onNavButton?.(event.data.noteCompleteNavButton);
      const state = event.data?.noteCompleteHtmlState;
      if (!state || typeof state !== 'object') return;
      try {
        if (typeof localStorage !== 'undefined') localStorage.setItem(STORE + key, JSON.stringify(state));
      } catch {   }
    });
  }
  function startEditing() {
    if (!editorHost || !source) return;
    editing = true;
    edit?.setAttribute('aria-pressed', 'true');
    frame.hidden = true;
    code?.destroy();
    editorHost.replaceChildren();
    code = codeEditor(editorHost, { value: source, lang: 'html', onChange: (value) => { source = value; onChange(source); }, className: 'doc-code', inputClass: 'doc-editor-plain', label: 'HTML source' });
    editorHost.hidden = false;
    import('./md-pictures.js').then(({ attachHtmlPictureInput }) => attachHtmlPictureInput(editorHost.querySelector('textarea'))).catch(() => {});
    code.focus();
  }
  function stopEditing() {
    if (!editing) return;
    editing = false;
    edit?.setAttribute('aria-pressed', 'false');
    code?.destroy();
    code = null;
    editorHost.replaceChildren();
    editorHost.hidden = true;
    frame.hidden = false;
    if (source) render();
  }
  if (edit) edit.onclick = () => (editing ? stopEditing() : startEditing());
  frame.setAttribute?.('sandbox', 'allow-scripts allow-modals allow-forms');
  frame.setAttribute?.('csp', CSP);
  if (reload) reload.onclick = () => (editing ? stopEditing() : render());
  if (clear) clear.onclick = () => {
    if (typeof confirm === 'function' && !confirm('Clear the answers and settings this page saved on this device?')) return;
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(STORE + key);
    } catch {   }
    render();
    status?.('Saved page state cleared.');
  };
  return {
    open({ text, fingerprint, name }) {
      stopEditing();
      key = fingerprint || name; source = text; currentTitle = name;
      if (title) title.textContent = name;
      root.hidden = false;
      render();
    },
    setDark(on) {
      if (dark === Boolean(on)) return;
      dark = Boolean(on);
      if (!source) return;
      if (darkInFrame) frame.contentWindow?.postMessage({ noteCompleteDark: dark }, '*');
      else if (dark) render();
    },
    setZoom(value) {
      zoom = value;
      if (source) frame.contentWindow?.postMessage({ noteCompleteZoom: zoom }, '*');
    },
    show() { root.hidden = false; },
    hide() { root.hidden = true; },
    close() { stopEditing(); renders++; root.hidden = true; frame = fresh(); frame.srcdoc = ''; darkInFrame = false; source = ''; key = ''; currentTitle = ''; },
    get visible() { return !root.hidden; },
    get hasDocument() { return Boolean(source); },
    get editing() { return editing; },
    get text() { return source; },
    get name() { return currentTitle || title?.textContent || ''; },
    setName(nextName, nextKey = null) {
      if (nextName) {
        currentTitle = nextName;
        if (title) title.textContent = nextName;
      }
      if (nextKey) key = nextKey;
    },
  };
}
