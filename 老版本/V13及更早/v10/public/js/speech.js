const graphemes = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter('zh') : null;
const pause = /[。！？；，、.!?;\s]/u;

export class SpeechBubble {
  constructor(stage, bubble) {
    this.bubble = bubble;
    this.message = bubble.querySelector('[role=status]');
    this.source = bubble.querySelector('a');
    this.pager = bubble.querySelector('.speech-pages');
    this.count = this.pager.querySelector('span');
    this.previous = this.pager.querySelector('[data-page=previous]');
    this.next = this.pager.querySelector('[data-page=next]');
    this.probe = bubble.querySelector('.speech-probe');
    this.line = '';
    this.url = '';
    this.pages = [];
    this.page = 0;
    this.previous.onclick = () => this.turn(-1);
    this.next.onclick = () => this.turn(1);
    this.pager.addEventListener('dblclick', event => event.stopPropagation());
    this.resize = new ResizeObserver(() => this.layout());
    this.resize.observe(stage);
  }

  show(line, url = '') {
    if (this.line === line && this.url === url) return;
    this.line = line;
    this.url = url;
    this.pages = [];
    this.page = 0;
    this.bubble.hidden = !line;
    this.source.hidden = !url;
    if (url) this.source.href = url;
    else this.source.removeAttribute('href');
    this.layout();
  }

  layout() {
    if (!this.line) return;
    const anchor = this.pages[this.page]?.start ?? 0;
    this.bubble.removeAttribute('data-paged');
    this.pager.hidden = true;
    this.pages = [{ text: this.line, start: 0, end: this.line.length }];

    // A normal line uses its natural width. Only pin the width once we need pages.
    this.probe.textContent = this.line;
    this.message.textContent = this.line;
    if (this.probe.scrollHeight > this.textBudget()) {
      this.bubble.setAttribute('data-paged', '');
      this.pager.hidden = false;
      this.pages = this.paginate(this.textBudget());
    }
    this.probe.textContent = '';
    this.page = Math.max(0, this.pages.findIndex(({ end }) => anchor < end));
    this.paint();
  }

  textBudget() {
    const style = getComputedStyle(this.bubble);
    const footer = this.pager.parentElement;
    const footerSpace = footer.offsetHeight ? footer.offsetHeight + parseFloat(style.rowGap) : 0;
    return parseFloat(style.getPropertyValue('max-height')) - parseFloat(style.paddingTop)
      - parseFloat(style.paddingBottom) - footerSpace;
  }

  paginate(budget) {
    const boundaries = [0];
    for (const part of graphemes?.segment(this.line) ?? this.line) {
      boundaries.push(boundaries.at(-1) + (part.segment ?? part).length);
    }
    const pages = [];
    for (let start = 0; start < boundaries.length - 1;) {
      let low = start + 1;
      let high = boundaries.length - 1;
      let end = low;
      while (low <= high) {
        const middle = Math.floor((low + high) / 2);
        this.probe.textContent = this.line.slice(boundaries[start], boundaries[middle]);
        if (this.probe.scrollHeight <= budget) {
          end = middle;
          low = middle + 1;
        } else {
          high = middle - 1;
        }
      }
      // Prefer a nearby sentence or phrase boundary to splitting a word.
      const cut = end;
      while (end < boundaries.length - 1 && end > cut - 8 && end > start + 1) {
        if (pause.test(this.line[boundaries[end] - 1])) break;
        end -= 1;
      }
      if (!pause.test(this.line[boundaries[end] - 1])) end = cut;
      pages.push({
        start: boundaries[start], end: boundaries[end],
        text: this.line.slice(boundaries[start], boundaries[end]),
      });
      start = end;
    }
    return pages;
  }

  paint() {
    const { text } = this.pages[this.page];
    if (this.message.textContent !== text) this.message.textContent = text;
    this.count.textContent = `${this.page + 1} / ${this.pages.length}`;
    this.previous.disabled = this.page === 0;
    this.next.disabled = this.page === this.pages.length - 1;
  }

  turn(direction) {
    if (this.pages.length < 2) return false;
    this.page = Math.max(0, Math.min(this.page + direction, this.pages.length - 1));
    this.paint();
    return true;
  }
}
