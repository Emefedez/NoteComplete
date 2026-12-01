import { marksToNumbers } from './pinyin.js';

export const SYLLABLE_BASE = 'https://cdn.jsdelivr.net/gh/davinfifield/mp3-chinese-pinyin-sound@master/mp3/';
export const TTS = [
  (text, lang) => `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${lang}&q=${encodeURIComponent(text)}`,
  (text) => `https://dict.youdao.com/dictvoice?le=zh&audio=${encodeURIComponent(text)}`,
];
const MAX_TTS = 180;
const TIMEOUT = 6000;

export function syllableFile(syllable) {
  const n = marksToNumbers(String(syllable || '').trim().toLowerCase());
  const m = /^([a-zü]+)([1-4])$/u.exec(n);
  return m ? `${m[1].replace(/ü/g, 'v')}${m[2]}` : '';
}

export function sourcesFor(text, { reading = '', script = 'simplified', online = true, voice = false } = {}) {
  const t = String(text || '').trim().slice(0, MAX_TTS);
  const lang = script === 'traditional' ? 'zh-TW' : 'zh-CN';
  const han = /\p{Script=Han}/u.test(t);
  const out = [];
  const syl = online && reading && !/\s/.test(reading.trim()) ? syllableFile(reading) : '';
  if (syl) out.push({ kind: 'audio', url: `${SYLLABLE_BASE}${syl}.mp3` });
  if (han && voice) out.push({ kind: 'voice', text: t, lang });
  if (han && online) for (const url of TTS) out.push({ kind: 'audio', url: url(t, lang) });
  if (han && !voice) out.push({ kind: 'voice', text: t, lang });
  return out;
}

export function zhVoice(script = 'simplified') {
  const synth = globalThis.speechSynthesis;
  if (!synth) return null;
  const zh = synth.getVoices().filter((v) => /^(zh|cmn)/i.test(v.lang));
  return zh.find((v) => (script === 'traditional' ? /TW|HK|Hant/i : /CN|Hans/i).test(v.lang)) || zh[0] || null;
}

let audio = null, playing = null, seq = 0, cancel = null;
const online = () => globalThis.navigator?.onLine !== false;

export function stopSpeech() {
  seq++;
  cancel?.();
  if (audio) { audio.pause(); audio.removeAttribute('src'); audio.load?.(); }
  globalThis.speechSynthesis?.cancel();
  playing?.(false);
  playing = null;
}

function playUrl(url, rate) {
  return new Promise((resolve) => {
    if (!audio) audio = new Audio();
    const a = audio;
    let done = false;
    const finish = (ok) => { if (done) return; done = true; cancel = null; clearTimeout(timer); a.onplaying = a.onerror = a.onended = null; resolve(ok); };
    cancel = () => finish(true);
    const timer = setTimeout(() => finish(false), TIMEOUT);
    a.onerror = () => finish(false);
    a.onplaying = () => { clearTimeout(timer); };
    a.onended = () => finish(true);
    a.preload = 'auto';
    a.playbackRate = rate;
    a.preservesPitch = true;
    a.src = url;
    a.play().catch(() => finish(false));
  });
}

function playVoice(text, lang, script, rate) {
  const v = zhVoice(script);
  if (!v) return Promise.resolve(false);
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v; u.lang = v.lang || lang; u.rate = 0.85 * rate;
    u.onend = () => resolve(true);
    u.onerror = () => resolve(false);
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  });
}

export async function speak(text, { reading = '', script = 'simplified', slow = false, onState = null } = {}) {
  stopSpeech();
  const mine = seq;
  playing = onState;
  onState?.(true);
  const rate = slow ? 0.7 : 1;
  let ok = false;
  for (const s of sourcesFor(text, { reading, script, online: online(), voice: !!zhVoice(script) })) {
    if (mine !== seq) return true;
    ok = s.kind === 'audio' ? await playUrl(s.url, rate) : await playVoice(s.text, s.lang, script, rate);
    if (ok) break;
  }
  if (mine === seq) { onState?.(false); playing = null; }
  return ok;
}

export function speakSyllable(syllable, { fallback = '', ...opts } = {}) {
  return speak(fallback || syllable, { ...opts, reading: syllable });
}

export const canSpeak = (script) => online() || !!zhVoice(script);
