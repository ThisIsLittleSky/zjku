export interface CreditLine { text: string; kind?: 'title' | 'sub' | 'quote' | 'gap'; }

export const CREDITS: CreditLine[] = [
 { text: '明湖 · 光影之间', kind: 'title' },
 { text: '张家口学院 · 战役模式', kind: 'sub' },
 { text: '', kind: 'gap' },
 { text: '你在南门醒来，录取通知书上的字还是新的。', kind: 'quote' },
 { text: '异次元把整座校园折了起来，只留一条路——', kind: 'quote' },
 { text: '从南门到操场，从空手到加特林。', kind: 'quote' },
 { text: '', kind: 'gap' },
 { text: '感谢游玩。', kind: 'title' },
 { text: '愿你也有一次，从南门走到操场的勇气。', kind: 'sub' },
];

const CLASS: Record<string, string> = { title: 'credit-title', sub: 'credit-sub', quote: 'credit-quote', gap: 'credit-gap' };

/** 把字幕塞进容器并按行高自动算滚动时长：一行 1.5 秒，最少 22 秒。 */
export function playCredits(host: HTMLElement, lines: CreditLine[] = CREDITS) {
 host.innerHTML = `<div class="credits-track">${lines.map(line => `<p class="${CLASS[line.kind ?? 'sub']}">${line.text || '&nbsp;'}</p>`).join('')}</div>`;
 const track = host.querySelector<HTMLElement>('.credits-track');
 if (!track) return;
 const seconds = Math.max(22, lines.length * 1.5);
 track.style.animationDuration = `${seconds}s`;
 host.classList.remove('hidden');
 host.dataset.playing = '1';
}
