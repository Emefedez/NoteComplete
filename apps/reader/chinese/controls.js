import { icon } from '../icons.js';

export function actionIcon(button, name, label = button.textContent) {
  button.type = 'button';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.classList.add('icon-button', 'zh-action');
  button.replaceChildren(icon(name));
  return button;
}
