/**
 * 结尾滚屏。写这段的初衷，跟游戏里那个「异次元」是同一件事：
 * 想看看现在的 AI 能把一个完整的校园战役做成什么样子，
 * 也想借这个由头，把张家口学院讲给不认识它的人听。
 */
export interface CreditLine { text: string; kind?: 'title' | 'sub' | 'name' | 'quote' | 'gap'; }

export const CREDITS: CreditLine[] = [
 { text: '明湖 · 光影之间', kind: 'title' },
 { text: '张家口学院 · 战役模式', kind: 'sub' },
 { text: '', kind: 'gap' },
 { text: '你在南门醒来，录取通知书上的字还是新的。', kind: 'quote' },
 { text: '异次元把整座校园折了起来，只留一条路——', kind: 'quote' },
 { text: '从南门到操场，从空手到加特林。', kind: 'quote' },
 { text: '', kind: 'gap' },
 { text: '— 设计 —', kind: 'name' },
 { text: '一个还没报到的大一新生', kind: 'sub' },
 { text: '— 关卡 —', kind: 'name' },
 { text: '行政楼 · 知行楼 · 一号公寓 · 东区停车场 · 食苑', kind: 'sub' },
 { text: '致真楼 · 明德楼 · 勤勉楼 · 二号公寓 · 操场', kind: 'sub' },
 { text: '— 演员 —', kind: 'name' },
 { text: '石虎（一号公寓门口那尊，蹲了二十年）', kind: 'sub' },
 { text: '飞天恶龙（二号公寓上空，翅膀声音很大）', kind: 'sub' },
 { text: '以及所有不肯让路的人', kind: 'sub' },
 { text: '', kind: 'gap' },
 { text: '— 关于这个项目 —', kind: 'name' },
 { text: '它是拿来试探 AI 能力边界的一次实验：', kind: 'quote' },
 { text: '一个人加一个助手，能不能把一所真实的校园', kind: 'quote' },
 { text: '做成一张能跑、能打、能讲完故事的地图。', kind: 'quote' },
 { text: '答案还在写。', kind: 'quote' },
 { text: '', kind: 'gap' },
 { text: '— 也关于这所学校 —', kind: 'name' },
 { text: '明湖的水会调蓄，冬天的风从长城那边过来，', kind: 'quote' },
 { text: '2013 年升本，2022 年冬奥的雪落在崇礼。', kind: 'quote' },
 { text: '这里没有名胜，只有一届一届的人。', kind: 'quote' },
 { text: '', kind: 'gap' },
 { text: '感谢游玩。', kind: 'title' },
 { text: '愿你也有一次，从南门走到操场的勇气。', kind: 'sub' },
];

const CLASS: Record<string, string> = { title: 'credit-title', sub: 'credit-sub', name: 'credit-name', quote: 'credit-quote', gap: 'credit-gap' };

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
