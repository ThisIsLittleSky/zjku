/** 题库：学长（硬知识 + 态度陷阱）与勤勉楼商店（校园常识）。 */

export interface Question{
 q:string;
 options:string[];
 answer:number;
 note?:string;
}

/** 至真楼 C 座的计算机学长：五道题，答对任意一道就给狙击枪。 */
export const TEACHER_QUESTIONS:Question[]=[
 {q:'Java 之父是谁？',options:['James Gosling','Guido van Rossum','Bjarne Stroustrup','当然是学长你啊'],answer:3,
  note:'学长把杯子放下来看了你一眼。'},
 {q:'git reset --hard 会做什么？',options:['只移动 HEAD','丢弃工作区与暂存区的改动','生成一个新提交','把远程分支覆盖'],answer:1,
  note:'这题是硬知识，答错要挨白眼。'},
 {q:'斐波那契数列第 100 项是多少？',options:['354224848179261915075','218922995834555169026','573147844013817084101','4.35×10²⁰'],answer:0,
  note:'别真的去递归。'},
 {q:'面向对象的三大特征是？',options:['封装、继承、多态','抽象、接口、实现','类、对象、方法','编译、链接、运行'],answer:0},
 {q:'1 + 1 等于几？',options:['2','11','一个更大的 1','王'],answer:3,
  note:'学长说：这题答 2 的人，我不太敢把枪给你。'},
];

/** 勤勉楼柱廊下的小摊：答对一题 25 金币，可以一直答。 */
export const SHOP_QUESTIONS:Question[]=[
 {q:'张家口学院的校训是？',options:['自强、拼搏、求实、创新','厚德、博学、笃行、至善','明德、砺志、博学、精技','求真、务实、开拓、进取'],answer:0,
  note:'（校训以学校官方表述为准，这一条留了核对余量。）'},
 {q:'学校有几个校区？',options:['1 个','2 个','3 个','4 个'],answer:1},
 {q:'学校是哪一年升格为本科院校的？',options:['2008 年','2013 年','2016 年','2019 年'],answer:1},
 {q:'学校与哪一届冬奥会关系密切？',options:['2018 平昌','2022 北京','2014 索契','2010 温哥华'],answer:1},
 {q:'学校的办学类型是？',options:['研究型','地方性应用型','行业特色型','中外合作型'],answer:1},
 {q:'学校的主办单位性质是？',options:['公办市属','民办','部属','企业办学'],answer:0},
 {q:'学校重点建设的学科集群不包含下面哪一个？',options:['冰雪','大数据','教师教育','船舶与海洋'],answer:3},
 {q:'“明湖”在校园里的作用是？',options:['景观与调蓄','饮用水源','游泳池','养鱼场'],answer:0},
 {q:'学校的校徽主体元素是？',options:['长城与书','齿轮与麦穗','盾牌与剑','火焰与翅膀'],answer:0},
 {q:'下面哪个是学校里真实存在的地名？',options:['至真楼','霍格沃茨楼','三体楼','光荣与梦想楼'],answer:0},
];

export function pickQuestions(pool:Question[],count:number):Question[]{
 const copy=pool.slice();
 for(let i=copy.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}
 return copy.slice(0,Math.min(count,copy.length));
}

/** 选项顺序也打乱，答案下标跟着走。 */
export function shuffleOptions(question:Question):Question{
 const order=question.options.map((_,i)=>i);
 for(let i=order.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
 return {...question,options:order.map(i=>question.options[i]),answer:order.indexOf(question.answer)};
}
