import fs from 'node:fs';

// 修复 weapons.ts 里被 PowerShell ANSI 往返破坏的中文注释（1-based 行号 -> 新文本）
const file = 'src/weapons.ts';
const fix = {
  35: '  /** 每帧推进的额外动画（外部模型自带动画片段时用） */',
  99: '/** 握在竖直握把上（手枪握把、刀柄竖起的分支）：本地 X 转成 +Y。 */',
  101: '/** 握在沿枪管方向的握把上（刀柄、枪托、拖把杆）：本地 X 转成 ±Z，拇指压向前。 */',
  103: '/** 双手握长物的护木/前托：镜像的沿轴握把。 */',
  105: '/** 左手包住同一根竖直握把（手枪双持）：本地 X 转成 +Y。 */',
  110: '    // 空手：第一人称摆出双拳护头，拳心相对。',
  279: '    // 折叠刀：柄壳 + 指槽 + 刀夹 + 刀身（有血槽、刀背齿、开刃斜面）。',
  280: '    // 真正的模型由 knife-model.ts 异步换成带骨胳的折叠刀，这段只当占位。',
  303: '    // 血槽：刀身中段一条深色凹线',
  305: '    // 刀背齿',
  380: ' * 录取通知书：一张 A4 横版卡纸，正面贴 canvas 纹理，双手托在下方两角。',
  381: ' * 第一人称的展示姿态交给 Equipment 处理（见 equipment.ts 的 presentBranch）。',
  387: '  // 卡纸本体：卡纸偏暖白，略带厚度',
  392: '  // 正面：覆膜印刷 —— 清漆层带高光，太阳一照就有一道反光',
  397: '  // 硬胶高光：加浅色叠加的一条柔光带，随拍摄角度固定在纸面上',
  406: '  // 右手单手持纸：拇指压在下缘偏右，四指在后面',
};
const suffix = {
  285: ' // 柄壳',
  286: ' // 指槽隔条',
  287: ' // 刀夹',
  288: ' // 护手',
};

const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
for (const [n, text] of Object.entries(fix)) lines[Number(n) - 1] = text;
for (const [n, tail] of Object.entries(suffix)) {
  const i = Number(n) - 1;
  lines[i] = lines[i].replace(/\s*\/\/.*$/, '') + tail;
}
fs.writeFileSync(file, lines.join('\n'), 'utf8');
const bad = lines.map((l, i) => [i + 1, l]).filter(([, l]) => /[\uFFFD]|[\u3400-\u4dbf]|[\u9000-\u9fff]{0}[\uE000-\uF8FF]/.test(l));
console.log('repaired', Object.keys(fix).length + Object.keys(suffix).length, 'lines; suspicious:', bad.length);
for (const [i, l] of bad.slice(0, 6)) console.log(i, l);
