import {inkOpacity} from './timeline.js';
export function indexTimedInk(container, timings) {
 if (!timings?.length) return [];
 const byId = new Map(timings.map(timing => [timing.item_id, timing]));
 return [...container.querySelectorAll('[data-item]')].flatMap(el => {
  const timing = byId.get(el.dataset.item);
  return timing ? [{el, timing, opacity:null, active:false}] : [];
 });
}
export function updateTimedInk(items, recordingId, time, { karaoke = true } = {}) {
 for (const item of items) {
  const match = item.timing.recording_id === recordingId ? item.timing : null;
  const opacity = inkOpacity(match, time);
  if (item.opacity !== opacity) { item.el.setAttribute('opacity', opacity); item.opacity = opacity; }
  const isActive = Boolean(
   karaoke && match && Number.isFinite(time) && time >= match.start && time <= (match.end ?? match.start + 0.6)
  );
  if (item.active !== isActive) {
   item.active = isActive;
   if (isActive) item.el.setAttribute('data-karaoke', 'active');
   else item.el.removeAttribute('data-karaoke');
  }
 }
}
