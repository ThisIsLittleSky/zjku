import type {ChapterDef, ItemId} from './types.ts';

/**
 * 明湖战役 · 全章节剧本。
 * 坐标来自 campaign-redesign.md §4，与 world.ts 的 LANDMARKS 对齐。
 * 这里只有数据：改剧情不用碰引擎。
 */
export const CHAPTERS:ChapterDef[]=[
 {index:0,id:'gate',title:'南门 · 报到',place:'南门内侧',kicker:'CHAPTER 00 / ARRIVAL',
  intro:'你按录取通知书上的地址报到。校门在身后合上时，对讲机传来求救：行政楼和知行楼都有人被困。',
  note:'先找到活人，再找离开校园的路。',
  steps:[
   {id:'arrive',title:'在门口核对姓名',hint:'南门内侧 · 独自进入校园',kind:'reach',x:22,z:150,radius:6,
    speech:[{who:'教官',text:'最后一个。名字对上了，自己进来。',tone:'npc'},
     {who:'教官',text:'WASD 走，Shift 跑，鼠标看。F 交互，R 换弹。',tone:'npc'},
     {who:'教官',text:'C 拾取，G 丢弃，你身上只有十个格子。Z 蹲下，Ctrl 匍匐，Alt 静步。',tone:'npc'},
     {who:'教官',text:'还有——按下 X 看看你的录取通知书。它会跟着你走完这一趟。',tone:'npc'},
     {who:'你',text:'……这里不是学校吗？怎么天是紫色的。',tone:'self'},
     {who:'教官',text:'是学校。只是现在归它们管。走，先到行政楼。',tone:'npc'}]},
   {id:'follow',title:'前往行政楼',hint:'行政楼 · 南侧台阶',kind:'reach',x:55,z:142,radius:10,
    speech:[{who:'教官',text:'前面有人被围住了。听着——你手里什么都没有，先捡起地上的东西。',tone:'npc'}]},
  ]},
 {index:1,id:'admin',title:'行政楼 · 刀战',place:'行政办公楼',kicker:'CHAPTER 01 / STEEL',
  intro:'行政楼一层门厅里，一名老师被不拿枪的守卫围住。地上躺着一把教学用的开刃刀。',
  note:'它们不会开枪。它们只会慢慢靠近。',
  steps:[
   {id:'knife',title:'捡起门厅里的小刀',hint:'行政楼一层 · 门厅地面',kind:'pickup',x:55,z:114,radius:4,item:'knife',
    drops:[{item:'knife',x:55,z:114}],
    speech:[{who:'老师',text:'别过来！它们……它们不听人话！',tone:'npc'}]},
   {id:'cut',title:'清掉围攻老师的守卫',hint:'行政楼一层中庭 · 六个',kind:'clear',x:55,z:100,radius:14,
    enemies:[{kind:'melee',x:55,z:100,count:6,spread:6}]},
   {id:'teacher',title:'和老师说话',hint:'行政楼一层中庭',kind:'talk',x:53,z:100,radius:5,npc:'teacher',
    speech:[{who:'老师',text:'你是新生？……行吧，先别管为什么。跟我进来。',tone:'npc'},
     {who:'老师',text:'一楼这间屋子是我的秘密。别问一个教体育的为什么有这些。',tone:'npc'}]},
   {id:'armory',title:'进入一楼武器库',hint:'行政楼一层 · 中庭小房间',kind:'reach',x:74,z:93,y:1.2,radius:4,
    speech:[{who:'老师',text:'两把沙鹰，两把刀，两份五十发。血包也带上——它们占格子，你自己算。',tone:'npc'},
     {who:'老师',text:'知行楼那边还困着一个。拿上装备去楼顶救她，圆形礼堂的顶。',tone:'npc'}],
    reward:{ammo:[{id:'deagle',n:100}]}},
  ]},
 {index:2,id:'zhixing',title:'知行楼 · 圆顶',place:'知行楼',kicker:'CHAPTER 02 / ROUND HALL',
  intro:'知行楼的圆形礼堂像一口倒扣的钟。环绕它的钢梯是新焊上去的，焊口还亮着。',
  note:'她一直站在最高处。她说那里风小。',
  steps:[
   // 一走到圆形楼前面就交火：不再先跑一段空路再刷敌人
  {id:'approach',title:'清掉礼堂周围持枪守卫',hint:'圆形礼堂四周 · 走到跟前就开打',kind:'clear',x:-50,z:104,radius:34,
    // 生成点只放在圆楼四面近处的空地上，别贴着环形钢梯——以前刷在楼梯口，敌人卡在台阶上不下来
    enemies:[{kind:'rifle',x:-64,z:118,count:4,spread:4},{kind:'rifle',x:-36,z:118,count:3,spread:4},{kind:'pistol',x:-64,z:90,count:3,spread:4},{kind:'pistol',x:-36,z:90,count:3,spread:4}]},
   {id:'climb',title:'沿环形钢梯上到圆顶',hint:'圆顶东侧 · 楼顶前沿',kind:'reach',x:-41.4,z:104,y:8.28,radius:5,
    speech:[{who:'老师',text:'上来。别往下看。',tone:'npc'}]},
   {id:'rescue',title:'和圆顶上的老师说话',hint:'圆顶东侧 · 楼顶前沿',kind:'talk',x:-41.4,z:104,y:8.28,radius:5,npc:'teacher2',
    speech:[{who:'老师',text:'谢谢。我在这上面数了一天，它们一直在往东走。',tone:'npc'},
     {who:'老师',text:'我车停在公园，西南角。钥匙给你——只有拿着它的人才打得着火。',tone:'npc'},
     {who:'老师',text:'还有这个，路上吃。别省，命比汉堡贵。',tone:'npc'},
     {who:'老师',text:'钥匙和药我都放在地上了——你自己捡该拿的，我不往你兜里塞。',tone:'npc'}],
    drops:[{item:'key-car',x:-42.4,z:105.2},{item:'food-burger',x:-40.6,z:103.4},{item:'food-burger',x:-40.2,z:105.8},{item:'medkit',x:-42.8,z:103.0}]},
   {id:'key',title:'拾取皮卡钥匙',hint:'圆顶东侧 · 走到钥匙旁按 C',kind:'pickup',x:-42.4,z:105.2,radius:4,item:'key-car'},
  ]},
 {index:3,id:'park',title:'公园 · 心跳',place:'西区花园',kicker:'CHAPTER 03 / RESCUE',
  intro:'西南角的公园里没有车。有一个人躺在地上，旁边是一只没拆封的 AED。',
  note:'先让他醒过来。路上的事，他醒了再说。',
  steps:[
   {id:'find',title:'前往公园找车',hint:'西区花园 · 西南角',kind:'reach',x:-158,z:112,radius:7,
    speech:[{who:'你',text:'车呢？',tone:'self'},{who:'教官',text:'车先别管——那边有人晕倒了，快去看看！',tone:'radio'}]},
   {id:'cpr',title:'心肺复苏',hint:'走到伤员身边 · 准星对准胸口按 F 开始按压',kind:'qte',x:-158,z:105,radius:4,qte:'cpr',npc:'wounded',
    speech:[{who:'教官',text:'双手交叠，压胸骨下半段。跟着节拍，别停。',tone:'radio'}]},
   {id:'aed',title:'AED 除颤',hint:'准星对准电极片按 F 贴片 · 插头 · 绿键',kind:'aed',x:-158,z:105,radius:4},
   {id:'wake',title:'听他说话',hint:'公园 · 地面',kind:'talk',x:-158,z:105,radius:4,npc:'wounded',
    speech:[{who:'受伤的人',text:'咳……我被偷袭了。车被开进东区停车场了。',tone:'npc'},
     {who:'受伤的人',text:'它们不止会走。它们还学着开车，学着喊人。小心点。',tone:'npc'}]},
  ]},
 {index:4,id:'field',title:'东区停车场 · 夺车',place:'东区停车场',kicker:'CHAPTER 04 / PARKING',
  intro:'皮卡被困在东区停车场，守卫正检查车门和钥匙。门岗与车辆之间散着急救包和弹药。',
  note:'它们在学怎么用我们的东西。学得很快。',
  steps:[
   {id:'go',title:'前往东区停车场',hint:'校园东侧 · 沿主路前进',kind:'reach',x:124,z:153,radius:9},
   {id:'clear',title:'清理停车场守卫',hint:'东区停车场 · 利用车辆和门岗作掩护',kind:'clear',x:161,z:153,radius:34,
    enemies:[{kind:'rifle',x:150,z:152,count:5,spread:12},{kind:'melee',x:174,z:152,count:4,spread:10}]},
   {id:'take',title:'取回皮卡',hint:'停车场西侧 · 靠近皮卡',kind:'reach',x:128,z:153,radius:6,
    speech:[{who:'教官',text:'钥匙在你手上，上车。下一页是女生公寓。',tone:'radio'}],
    drops:[{item:'medkit',x:135,z:152},{item:'medkit',x:138,z:155}],
    reward:{ammo:[{id:'deagle',n:21},{id:'thompson',n:60}],coins:120}},
  ]},
 {index:5,id:'dorm1',title:'一号公寓 · 石虎',place:'一号公寓 A',kicker:'CHAPTER 05 / STONE',
  intro:'一号公寓三栋楼围出的中庭里，原本蹲在门口的石虎不见了原位。它站在铺砖的广场中央，像刚刚学会呼吸。',
  note:'它蹲在门口看了二十年。现在它会动了。',
  steps:[
   {id:'drive',title:'沿路开往一号公寓',hint:'停车场西侧路肩 · 靠近皮卡按 F 上车',kind:'reach',x:128,z:153,radius:9,
    speech:[{who:'教官',text:'皮卡已经停在路边。上车沿主路去一号公寓，车钥匙在你身上。',tone:'radio'}]},
   // 走到中庭的石虎雕像前按 F 才把它「叫醒」：之前一上车就弹虎先锋任务，太离谱。
   {id:'statue',title:'石虎雕像',hint:'一号公寓中庭 · 走到石虎前按 F',kind:'interact',x:155,z:5,radius:4.6,
    speech:[{who:'你',text:'这石虎蹲在广场正中间，眼睛上还抹了红油漆。',tone:'self'},
     {who:'教官',text:'别碰它！那不是石头——看它的爪子。',tone:'radio'}]},
   {id:'boss',title:'击败虎先锋',hint:'一号公寓中庭 · 跳跃扑击 · 落空会硬直 2.5 秒',kind:'clear',x:155,z:2,radius:24,boss:{name:'虎先锋 · 持斧虎将',hp:1600},enemies:[{kind:'melee',x:155,z:2,count:1,spread:0},{kind:'melee',x:150,z:9,count:2,spread:4}]},
   {id:'girls',title:'与宿舍里出来的女生说话',hint:'一号公寓 · 三栋楼中间的中庭',kind:'talk',x:155,z:6,radius:6,npc:'girl1',
    speech:[{who:'女生',text:'你们把那东西打碎了？它在这儿蹲了二十年，谁也没想到会动。',tone:'npc'},
     {who:'女生',text:'我们这儿没补给。要吃的去一食堂，食苑，那边还有汉堡炸鸡。',tone:'npc'},
     {who:'女生',text:'领完补给去三号公寓找宿管，刚才那边冒烟了。',tone:'npc'}],
    reward:{coins:200}},
  ]},
 {index:6,id:'supply',title:'补给与救火',place:'食苑 · 三号公寓 · 致真楼 C',kicker:'CHAPTER 06 / SUPPLY LINE',
  intro:'先去食苑领取补给，再到三号公寓找宿管。',
  note:'先补充体力，再救人。火灭后去致真楼找学长。',
  steps:[
   {id:'food',title:'到食苑领取补给',hint:'第一食堂西侧台阶 · 按 C 拾取任意一份补给',kind:'pickup',x:147,z:-93,radius:10,pickupAtSite:true,
    drops:[{item:'food-burger',x:145,z:-90,count:2},{item:'food-chicken',x:148,z:-95,count:2},{item:'medkit',x:144,z:-97,count:2}]},
   {id:'keeper',title:'三号公寓 · 找宿管',hint:'三号公寓 C 字中庭 · 宿管大爷',kind:'talk',x:186,z:-190,radius:10,npc:'dormkeeper',
    speech:[{who:'宿管大爷',text:'火从一楼烧到三楼，我这条腿搬不动了。灭火器放在楼门口，拿上它就能救里面的人。',tone:'npc'},
     {who:'宿管大爷',text:'切到灭火器，按住左键对准每一团火的根部喷。',tone:'npc'}],
    drops:[{item:'extinguisher',x:184,z:-188}]},
   {id:'fire',title:'扑灭三号公寓火场',hint:'C 字中庭 · 九处窗火，从一楼到三楼；对准火根持续喷射',kind:'qte',x:186,z:-190,radius:14,qte:'fire',
    speech:[{who:'宿管大爷',text:'火根贴着三面楼的窗沿。看火点标记，最后一处熄灭就可以撤了。',tone:'radio'}],
    reward:{weapons:[{id:'m72',ammo:1,reserve:10}],items:['strength-pill','medkit'],coins:150},flag:'fire-done'},
   {id:'quiz',title:'去致真楼 C 座找计算机学长',hint:'数学与信息科学学院楼牌前 · 面向学长按 F',kind:'qte',x:47,z:-43,radius:6,qte:'quiz-teacher',npc:'senior',
    speech:[{who:'学长',text:'四道题，答对任意一道就把枪给你。错了可以继续答。',tone:'npc'}],
    drops:[{item:'awp',x:45,z:-45},{item:'ammo-sniper',x:49,z:-45},{item:'ammo-sniper',x:47,z:-41}],
    reward:{coins:80}},
   // 至真楼 A/B 楼缝的折返楼梯还留在场景里（想爬随便爬），但「上楼梯 / 下楼」不再是一个任务。

  ]},
 {index:7,id:'roof',title:'致真楼顶 · 信号棒',place:'致真楼 A / B 座楼缝',kicker:'CHAPTER 07 / SIGNAL',
  intro:'两座楼之间的缝只有几米宽，一段折返楼梯从地面一直盘到楼顶。',
  note:'从这里能看见整个校园。也能看见它们在看什么。',
  steps:[
   // 楼梯留着，但不再有「上楼顶」这个任务步骤：楼顶那一步改成到了就成立，玩家想走楼梯也可以。
   {id:'roof',title:'上到致真楼顶',hint:'楼顶 · 24 米（楼缝楼梯随便走）',kind:'reach',x:57,z:30,y:24.55,radius:8,
    //
    reward:{coins:60}},
   {id:'snipe',title:'打掉逼近的侦察无人机',hint:'致真楼顶 · AWP 打 117 米外文萃楼顶的无人机',kind:'clear',x:57,z:30,y:24.55,radius:8,
    enemies:[{kind:'sniper',x:-70,z:-6,count:4,spread:12,drone:true,name:'侦察无人机'}],
    speech:[{who:'教官',text:'文萃楼顶上有四架侦察无人机，正往操场那边靠——它们在找撤离点。',tone:'radio'},
     {who:'教官',text:'用 AWP 一架一架敲掉，别让它们把坐标发回去。打干净了，楼顶那根信号棒归你。',tone:'radio'}],
    drops:[{item:'flare',x:57,z:28}],
    reward:{coins:120},flag:'snipe-done'},
   {id:'flare',title:'拾取信号棒',hint:'致真楼楼顶 · 走到信号棒旁按 C',kind:'pickup',x:57,z:28,radius:4,item:'flare'},
   // 楼顶下来直接接拔河：不再有单独的「下楼」步骤。
  ]},
 {index:8,id:'tug',title:'明德楼 A · 拔河',place:'明德楼 A 前',kicker:'CHAPTER 08 / PULL',
  intro:'地上摊着一条拔河绳。绳这头只有你，绳子那头站着五个学生，绳中央系着一条红线。',
  note:'绳子那头也是学生。挑战是他们提的，走不走上去由你决定。',
  steps:[
   {id:'lighter',title:'拾取打火机',hint:'明德楼 A 前 · 绳边装备箱按 C；拔河挑战可跳过',kind:'pickup',x:-22,z:-120,radius:5,item:'lighter',
    drops:[{item:'lighter',x:-22,z:-120}],
    speech:[{who:'教官',text:'学生把打火机放在绳边装备箱上。拿上它；拔河只是挑战，可以跳过。',tone:'radio'}]},
   {id:'tug',title:'可选：拔河挑战',hint:'绿灯亮时按空格；按住可慢速发力；M 地图可跳过',kind:'qte',x:-22,z:-120,radius:6,qte:'tug',optional:true,
    speech:[{who:'教官',text:'腰沉下去！看绿灯发力。也可以不参加，直接去找教官。',tone:'radio'}],
    reward:{coins:100}},
   {id:'list',title:'查看下一步',hint:'明德楼 A 前',kind:'talk',x:-22,z:-120,radius:6,npc:'coach',
    speech:[{who:'教官',text:'打火机到手了。信号棒要火才能点，记住这句。',tone:'npc'},
     {who:'教官',text:'两个活：下沉广场那边有人玩滑板，赢了给东西；二号公寓还有女生没撤出来。',tone:'npc'}]},
  ]},
 {index:9,id:'skate',title:'下沉广场 · 滑板',place:'下沉广场',kicker:'CHAPTER 09 / OLLIE',
  intro:'台阶下的广场被摆成了障碍道。一块板靠在栏杆上，轮子还在转。',
  note:'三个障碍。看清落点，调整路线，抓准起跳时机。',
  steps:[
   {id:'go',title:'前往下沉广场',hint:'下沉广场中央 · 看到障碍道起点',kind:'reach',x:-91,z:-140,radius:9},
   {id:'skate',title:'滑板过障碍（支线）',hint:'F 上板 · W 加速 / S 刹车 / A D 调整 / 空格跳障碍；M 可跳过',kind:'qte',x:-99,z:-140,radius:3,qte:'skate',optional:true,
    reward:{weapons:[{id:'ak',ammo:30,reserve:200}],coins:150},flag:'skate-done'},
   {id:'dorm2',title:'前往二号公寓',hint:'二号公寓 A · 门前',kind:'reach',x:-150,z:47,radius:9,
    enemies:[{kind:'rifle',x:-120,z:40,count:3,spread:8},{kind:'melee',x:-135,z:50,count:2,spread:6}]},
  ]},
 {index:10,id:'dorm2',title:'二号公寓 · 恶龙',place:'二号公寓 A',kicker:'CHAPTER 10 / WINGS',
  intro:'天上有个影子在绕圈，绕得很慢，像在数人。',
  note:'它飞得比子弹慢一点。就一点。',
  steps:[
   {id:'boss',title:'击败飞天恶龙',hint:'俯冲 · 尾扫 · 打头更痛',kind:'clear',x:-150,z:47,radius:30,boss:{name:'飞天恶龙',hp:2600},enemies:[{kind:'rifle',x:-150,z:47,count:1,spread:0}]},
   {id:'talk',title:'与二号公寓的女生说话',hint:'二号公寓门前',kind:'talk',x:-150,z:47,radius:6,npc:'girl2',
    speech:[{who:'女生',text:'它掉下来了……真的掉下来了。',tone:'npc'},
     {who:'女生',text:'源头在明德楼北楼北侧面。这个给你——C4，装在那儿。',tone:'npc'},
     {who:'女生',text:'石坊那边还能补点吃的。装完就跑，别回头看爆炸。',tone:'npc'}],
    reward:{items:['c4'],coins:250}},
   {id:'c4',title:'拾取 C4',hint:'二号公寓门前 · 走到 C4 旁按 C',kind:'pickup',x:-150,z:47,radius:5,item:'c4'},
  ]},
 {index:11,id:'shop',title:'勤勉楼 · 补齐',place:'勤勉楼',kicker:'CHAPTER 11 / SUPPLY LINE',
  intro:'勤勉楼的柱廊被改成了铺子。枪挂在墙上，弹药摆在桌上，标价是手写的。',
  note:'死人不需要钱。活人需要。',
  steps:[
   {id:'go',title:'前往勤勉楼',hint:'勤勉楼 · 西侧柱廊',kind:'reach',x:-168,z:-82,radius:8},
   {id:'buy',title:'采购（有钱就买，没钱答题）',hint:'商店 · F 交互',kind:'talk',x:-168,z:-82,radius:5,npc:'clerk',
    speech:[{who:'老板',text:'钱是打出来的，不是捡的。答对校园的题，我也给钱。',tone:'npc'}]},
  ]},
 {index:12,id:'c4',title:'明德楼 B · 安装 C4',place:'明德楼北楼北侧',kicker:'CHAPTER 12 / SIX MINUTES',
  intro:'恶龙被击退后，明德楼 B 座的异常信号仍在向操场发射。C4 能切断它，但安装后六分钟起爆。',
  note:'六分钟倒计时。装好后直奔操场。',
  steps:[
   {id:'go',title:'清理北楼北侧守卫',hint:'清理守卫后到安装圆环按 F 确认',kind:'clear',x:-30,z:-211,radius:8,
    enemies:[{kind:'rifle',x:-45,z:-217,count:4,spread:6},{kind:'melee',x:-15,z:-217,count:3,spread:5}]},
   {id:'plant',title:'安装并启动 C4',hint:'背包必须有 C4；按住 F 三秒，松手会中断',kind:'install',x:-30,z:-211,radius:2.5,y:1,seconds:3,
    speech:[{who:'女生',text:'坐标已确认。装好后六分钟起爆，往操场撤离！',tone:'radio'}]},
   {id:'run',title:'赶往操场',hint:'体育场中心',kind:'reach',x:-169,z:-206,radius:12,
    enemies:[{kind:'rifle',x:-100,z:-190,count:5,spread:12},{kind:'melee',x:-140,z:-200,count:4,spread:10}]},
  ]},
 {index:13,id:'hold',title:'操场 · 五分钟',place:'体育场',kicker:'CHAPTER 13 / HOLD',
  intro:'跑道中央架着一挺加特林，弹链一直拖到看台下。',
  note:'五分钟。它说五分钟就是五分钟。',
  steps:[
   // 信号棒不是到楼顶就给的：打完无人机才落地，然后必须拿到操场起降点点燃，直升机才会来。
   {id:'signal',title:'放置信号棒并点燃',hint:'机座西侧：选信号棒按 F 放置，再选打火机按 F 点燃',kind:'interact',x:-173,z:-206,radius:2.5,
    speech:[{who:'我',text:'油布、火机、信号棒——三样齐了。',tone:'self'},
     {who:'我',text:'（点亮之后，直升机就会循着烟过来。）',tone:'self'}]},
   {id:'defend',title:'守住跑道中央 5 分钟',hint:'加特林 · 200 发弹夹 · 过热 30 秒',kind:'defend',x:-169,z:-206,radius:20,seconds:300,
    speech:[{who:'教官',text:'信号收到了，直升机正在进场。守住五分钟，随后立刻登机。',tone:'radio'},
     {who:'教官',text:'上炮！弹夹只有两百发，过热就等三十秒——节奏，懂吗？',tone:'radio'}]},
   {id:'board',title:'登机撤离',hint:'C4 起爆摧毁信号源后，靠近直升机按 F 登机',kind:'extract',x:-169,z:-200,radius:12,
    speech:[{who:'教官',text:'明德楼 B 座信号源已摧毁。舱门打开，立即登机撤离！',tone:'radio'}]},
  ]},
 {index:14,id:'ending',title:'终末 · 光影之间',place:'直升机',kicker:'EPILOGUE',
  intro:'旋翼把草压出一个圈。你回头看了一眼这个学校。',
  note:'谢谢你玩到这里。',
  steps:[
   {id:'done',title:'离开明湖校区',hint:'直升机已起飞',kind:'reach',x:-169,z:-200,radius:14},
  ]},
];

export const CHAPTER_COUNT=CHAPTERS.length;
export function chapterById(id:string){return CHAPTERS.find(c=>c.id===id);}
export function stepTotal(){return CHAPTERS.reduce((n,c)=>n+c.steps.length,0);}

/**
 * 五处储物点：章节切换时把缺的补回来，玩家可以回来补弹补血。
 * 弹药类（ammo-*）不占格，捡起来直接进备弹。
 */
/** from：第几章走完之后这批物资才出现（关卡奖励不该提前躺在广场上）。 */
export interface Stash {label:string; x:number; z:number; items:ItemId[]; from?:number;}
export const STASHES:Stash[]=[
 {label:'行政楼一层 · 武器库（东北角）',x:74,z:93,from:1,
  items:['deagle','deagle','katana','katana','medkit','medkit','ammo-pistol','ammo-pistol']},
 {label:'西区花园 · 长椅',x:-158,z:118,from:3,items:['medkit','food-burger','ammo-pistol']},
 {label:'东区停车场 · 门岗',x:196,z:149,from:4,items:['medkit','ammo-rifle','food-fries']},
 {label:'勤勉楼 · 柱廊商店',x:-168,z:-82,from:11,items:['ammo-rifle','ammo-sniper','medkit','food-chicken']},
 {label:'二号公寓 · 门厅',x:-150,z:47,from:10,items:['ammo-rocket','medkit','food-burger']},
];
