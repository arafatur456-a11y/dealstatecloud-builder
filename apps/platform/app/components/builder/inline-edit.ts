/** Typing straight on the page: turns one marked text into an editable one until it is left. */

export interface InlineOptions {
  /** The text as stored (paragraphs are separated by an empty line). */
  value: string;
  max: number;
  /** Several lines: Enter makes a new line instead of finishing. */
  lines: boolean;
  onInput: (value: string) => void;
  /** Called once, when typing ends; null when it was cancelled. */
  onEnd: (value: string | null) => void;
}

/** The text field's own mark at an element: the last one before the pointer's text, else the first inside. */
export function startInline(mark: Comment, { value, max, lines, onInput, onEnd }: InlineOptions): () => void {
  const doc = mark.ownerDocument;
  const win = doc.defaultView!;
  const shown: ChildNode[] = [];
  for (let node = mark.nextSibling; node; node = node.nextSibling) {
    if (node.nodeType === 8 && (node as Comment).data === '/dsb') break;
    shown.push(node);
  }
  const box: HTMLElement = doc.createElement(lines ? 'div' : 'span');
  box.setAttribute('data-dsb-inline', '');
  box.setAttribute('contenteditable', 'plaintext-only');
  box.setAttribute('role', 'textbox');
  if (lines) box.setAttribute('aria-multiline', 'true');
  box.spellcheck = false;
  box.style.cssText = `outline:2px solid #e2b34c;outline-offset:4px;border-radius:2px;cursor:text;min-width:1ch;white-space:pre-wrap;user-select:text;-webkit-user-select:text;${lines ? '' : 'display:inline-block;'}`;
  box.textContent = value;
  mark.after(box);
  shown.forEach((node) => node.remove());

  const read = () => {
    const text = (lines ? box.innerText : (box.textContent ?? '')).replace(/\u00a0/g, ' ').replace(/\n$/, '');
    return (lines ? text : text.replace(/\s*\n\s*/g, ' ')).slice(0, max);
  };
  let ended = false;
  const end = (cancelled: boolean) => {
    if (ended) return;
    ended = true;
    const text = read();
    win.removeEventListener('pointerdown', outside, true);
    box.replaceWith(...shown);
    if (!cancelled && !lines && shown.length === 1 && shown[0]!.nodeType === 3) shown[0]!.nodeValue = text;
    onEnd(cancelled || text === value ? null : text);
  };
  const outside = (e: Event) => {
    if (!box.contains(e.target as Node)) end(false);
  };
  box.addEventListener('input', () => onInput(read()));
  box.addEventListener('blur', () => end(false));
  box.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      e.preventDefault();
      end(true);
    } else if (e.key === 'Enter' && (!lines || e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      end(false);
    } else if (e.key === ' ' && box.closest('button')) {
      // A space inside a button would press it.
      e.preventDefault();
      doc.execCommand('insertText', false, ' ');
    }
  });
  box.addEventListener('beforeinput', (e) => {
    const adds = e.inputType.startsWith('insert') && (e.data?.length ?? 0) > 0;
    if (adds && win.getSelection()?.isCollapsed && read().length >= max) e.preventDefault();
  });
  box.addEventListener('paste', (e) => {
    e.preventDefault();
    const text = e.clipboardData?.getData('text/plain') ?? '';
    doc.execCommand('insertText', false, lines ? text : text.replace(/\s*\n\s*/g, ' '));
  });
  win.addEventListener('pointerdown', outside, true);
  box.focus();
  const range = doc.createRange();
  range.selectNodeContents(box);
  const selection = win.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
  return () => end(false);
}
