/** 题库：学长（硬知识 + 态度陷阱）与勤勉楼商店（校园常识）。 */

export interface Question{
 q:string;
 options:string[];
 answer:number;
 note?:string;
}

/** 至真楼 C 座的计算机学长：五道题，答对任意一道就给狙击枪。 */
export const TEACHER_QUESTIONS:Question[]=[
 {q:'Java 之父是谁？',options:['James Gosling','Guido van Rossum','Bjarne Stroustrup','Dennis Ritchie'],answer:0,
  note:'学长点点头，示意你继续。'},
 {q:'git reset --hard 会做什么？',options:['只移动 HEAD','丢弃工作区与暂存区的改动','生成一个新提交','把远程分支覆盖'],answer:1,
  note:'这题是硬知识，答错要挨白眼。'},
 {q:'面向对象的三大特征是？',options:['封装、继承、多态','抽象、接口、实现','类、对象、方法','编译、链接、运行'],answer:0},
 {q:'1 + 1 等于几？',options:['2','11','一个更大的 1','王'],answer:0,
  note:'学长笑了一下，把枪推到你面前。'},
];

/** 勤勉楼柱廊下的小摊：答对一题行动题得 25 金币，可以继续作答。 */
export const SHOP_QUESTIONS:Question[]=[
 {q:'楼顶的侦察无人机全部击落后，会出现什么物资？',options:['信号棒','皮卡钥匙','灭火器','急救箱'],answer:0},
 {q:'点燃操场信号棒还需要哪件物品？',options:['打火机','车钥匙','灭火器','掩体'],answer:0},
 {q:'明德楼 B 座安装的炸弹叫什么？',options:['C4','M72','AED','AWP'],answer:0},
 {q:'操场主线守点需要坚持多久？',options:['100 秒','一分钟','十分钟','半小时'],answer:0},
 {q:'按哪个键拾取地面任务物资？',options:['C','G','M','T'],answer:0},
 {q:'在战役中，按哪个键打开地图查看当前目标？',options:['M','G','X','B'],answer:0},
 {q:'安装 C4 后的倒计时是多久？',options:['五分钟','三分钟','十分钟','十二分钟'],answer:0},
 {q:'滑板支线可以在哪里主动跳过？',options:['地图','背包','暂停设置','不能跳过'],answer:0},
 {q:'灭火器应该对准什么位置喷射？',options:['火根','烟顶','地面任意处','窗外'],answer:0},
 {q:'任务要求清除敌人时，应该怎样确认完成？',options:['清除全部敌人后回到任务点按 F','等倒计时结束','捡起任意物品','离开校园'],answer:0},
];

export function pickQuestions(pool:Question[],count:number,shuffle=false):Question[]{
 const copy=pool.slice();
 if(shuffle){
  for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
 }
 return copy.slice(0,Math.min(count,copy.length));
}

/** 选项顺序也打乱，答案下标跟着走。 */
export function shuffleOptions(question:Question):Question{
 const order=question.options.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 return {...question,options:order.map(i=>question.options[i]),answer:order.indexOf(question.answer)};
}
