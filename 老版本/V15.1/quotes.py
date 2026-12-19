"""Public-domain quotations, with original text, Chinese readings and source links."""

from itertools import zip_longest
from typing import NamedTuple


class Quote(NamedTuple):
    language: str
    text: str
    work: str
    translation: str
    explanation: str
    source: str


ANALECTS = "https://zh.wikisource.org/wiki/論語/"
DAO = "https://zh.wikisource.org/wiki/道德經_(王弼本)"
XUNZI = "https://zh.wikisource.org/wiki/荀子/勸學篇"
FOLGER = "https://www.folger.edu/explore/shakespeares-works/"
GUTENBERG = "https://www.gutenberg.org/files/"
FR = "https://fr.wikisource.org/wiki/"
DE = "https://de.wikisource.org/wiki/"
FAUST = DE + "Faust_-_Der_Tragödie_erster_Teil"
TELL = DE + "Wilhelm_Tell"


def folger(play, act, scene):
    return f"{FOLGER}{play}/read/{act}/{scene}/"


def gutenberg(book):
    return f"{GUTENBERG}{book}/{book}-h/{book}-h.htm"


CHINESE = (
    ("温故而知新，可以为师矣。", "《论语·为政》", "温习旧知识，又能从中发现新东西，就可以做老师了。", "重读一页时，试试找出上次没想到的联系。", ANALECTS + "爲政第二"),
    ("人不知而不愠，不亦君子乎？", "《论语·学而》", "别人不了解自己，也不因此恼怒。", "没被看见的时候，也可以把自己在意的事好好做完。", ANALECTS + "學而第一"),
    ("知人者智，自知者明。", "《道德经》第三十三章", "能了解别人是聪明，能了解自己是明达。", "认识自己的脾气和局限，也需要观察。", DAO + "#三十三章"),
    ("学而不思则罔，思而不学则殆。", "《论语·为政》", "只学不想会迷惘，只想不学容易陷入困惑。", "拿一个例子验证自己的想法，再回头检验书上的说法。", ANALECTS + "爲政第二"),
    ("见贤思齐焉，见不贤而内自省也。", "《论语·里仁》", "见人有长处就想学习，见人有不足就反省自己。", "观察别人，最后把目光收回到自己身上。", ANALECTS + "里仁第四"),
    ("不积跬步，无以至千里。", "荀子《劝学》", "不积累一个个小步，就走不到千里之外。", "长远的本领，可以从今天练熟的一个动作开始。", XUNZI),
    ("学而时习之，不亦说乎？", "《论语·学而》", "学到东西后适时练习，难道不愉快吗？", "这里的「说」读 yuè。做得熟了，自有练习带来的乐趣。", ANALECTS + "學而第一"),
    ("三人行，必有我师焉。", "《论语·述而》", "几个人同行，其中一定有人能给我启发。", "同伴的长处和短处，都可以让人看清自己。", ANALECTS + "述而第七"),
    ("君子和而不同，小人同而不和。", "《论语·子路》", "君子能和睦相处，也容得下不同意见。", "意见有分歧时，依然可以认真听对方讲完。", ANALECTS + "子路第十三"),
    ("千里之行，始于足下。", "《道德经》第六十四章", "千里远行，是从脚下的第一步开始的。", "目标太远时，可以先决定今天迈哪一步。", DAO + "#六十四章"),
    ("知之为知之，不知为不知，是知也。", "《论语·为政》", "知道就说知道，不知道就承认不知道，这才是明智。", "说清楚自己还卡在哪儿，才容易找到下一条线索。", ANALECTS + "爲政第二"),
    ("知之者不如好之者，好之者不如乐之者。", "《论语·雍也》", "懂得的人赶不上喜爱的人，喜爱的人又赶不上乐在其中的人。", "尝试找到一个自己真想弄懂的问题，学习会更有劲。", ANALECTS + "雍也第六"),
    ("锲而不舍，金石可镂。", "荀子《劝学》", "坚持刻下去，金属和石头也能刻出纹样。", "荀子用雕刻比学习，强调一段时间里持续用力。", XUNZI),
    ("三军可夺帅也，匹夫不可夺志也。", "《论语·子罕》", "军队的主帅可以被夺走，普通人的志向却难被强夺。", "再平凡的人，也能守住自己认定的目标。", ANALECTS + "子罕第九"),
    ("不患人之不己知，患其不能也。", "《论语·宪问》", "不担心别人不了解自己，担心的是自己本事还没练到家。", "把等评价的时间用来补上一个薄弱环节。", ANALECTS + "憲問第十四"),
)

ENGLISH = (
    ("Brevity is the soul of wit.", "莎士比亚《哈姆雷特》第二幕第二场", "简洁是机智的灵魂。", "波洛涅斯一边劝人简洁，一边滔滔不绝，这句便有了喜剧味。", folger("hamlet", 2, 2)),
    ("Curiouser and curiouser!", "刘易斯·卡罗尔《爱丽丝漫游奇境》第二章", "越来越奇怪了！", "爱丽丝惊到用错了比较级，连英语语法也跟着进了奇境。", gutenberg(11)),
    ("All the world’s a stage", "莎士比亚《皆大欢喜》第二幕第七场", "整个世界都是一座舞台。", "杰奎斯把人生比作舞台上的数个角色，从婴儿一直演到暮年。", folger("as-you-like-it", 2, 7)),
    ("The truth is rarely pure and never simple.", "奥斯卡·王尔德《不可儿戏》第一幕", "真相少有纯粹的时候，从来不简单。", "这句俏皮话出现在双重身份被发现之后，给复杂的人际关系添了一笔。", gutenberg(844)),
    ("Our life is frittered away by detail.", "梭罗《瓦尔登湖》〈我生活的地方及为何生活〉", "我们的生活在琐碎细节里消耗掉了。", "梭罗搬到湖畔尝试简单生活，想弄清注意力被什么带走了。", gutenberg(205)),
    ("I could easily forgive his pride, if he had not mortified mine.", "简·奥斯汀《傲慢与偏见》第五章", "要不是他伤了我的自尊，我倒很容易原谅他的傲慢。", "伊丽莎白嘲讽达西时，也坦白了自己的判断里有一份赌气。", gutenberg(1342)),
    ("We are such stuff as dreams are made on", "莎士比亚《暴风雨》第四幕第一场", "我们是和梦一样的材料做成的。", "普洛斯彼罗散去幻景后想到，人及其创造的壮丽景象同样短暂。", folger("the-tempest", 4, 1)),
    ("It was the best of times, it was the worst of times", "狄更斯《双城记》第一卷第一章", "那是最好的时代，也是最坏的时代。", "这对矛盾开场，让繁盛与不安同时出现在同一个时代。", gutenberg(98)),
    ("Trust thyself: every heart vibrates to that iron string.", "爱默生《自立》", "相信自己，每颗心都会与那根铁弦共鸣。", "这里的铁弦比喻内在的信念。爱默生鼓励人认真听自己的判断。", gutenberg(16643)),
    ("There is nothing either good or bad but thinking makes it so.", "莎士比亚《哈姆雷特》第二幕第二场", "事物的好坏，常因人怎样想而定。", "哈姆雷特视丹麦为牢笼，朋友的感受却不同。这句讲的是看待处境的角度。", folger("hamlet", 2, 2)),
    ("Simplify, simplify.", "梭罗《瓦尔登湖》〈我生活的地方及为何生活〉", "简化，再简化。", "这句跟在减少琐事的建议后面，邀请人清理不重要的事。", gutenberg(205)),
    ("The course of true love never did run smooth.", "莎士比亚《仲夏夜之梦》第一幕第一场", "真爱的道路从来不平坦。", "莱桑德在恋情受阻时安慰赫米娅，他们接着商量怎么应对。", folger("a-midsummer-nights-dream", 1, 1)),
    ("A foolish consistency is the hobgoblin of little minds.", "爱默生《自立》", "愚蠢地求一致，会把人的思想困住。", "有了新认识之后，也可以修正曾经公开说过的话。", gutenberg(16643)),
    ("Well done is better than well said.", "本杰明·富兰克林《穷理查年鉴》选录", "做得好胜过说得好。", "与其把计划说得很漂亮，可以先交付一个能用的小结果。", gutenberg(36151)),
    ("Some are born great, some achieve greatness, and some have greatness thrust upon ’em.", "莎士比亚《第十二夜》第二幕第五场", "有人生来显赫，有人做出成就，也有人被推到显赫的位置。", "马伏里奥把恶作剧信里的夸奖当真，观众知道有个陷阱在等他。", folger("twelfth-night", 2, 5)),
)

FRENCH = (
    ("Je pense, donc je suis.", "笛卡尔《谈谈方法》第四部分", "我思，故我在。", "笛卡尔把能怀疑的都先搁置，但此刻正在思考这件事本身仍然确定。", FR + "Discours_de_la_méthode_(éd._Cousin)/Quatrième_partie"),
    ("Rien ne sert de courir ; il faut partir à point.", "拉封丹《龟兔赛跑》", "光跑得快没有用，得在合适的时候出发。", "乌龟早早动身，兔子却把时间用去休息。", FR + "Le_Lièvre_et_la_Tortue"),
    ("Le cœur a ses raisons, que la raison ne connaît point.", "帕斯卡《思想录》", "心有自己的理由，理性却未必知道。", "帕斯卡在这里谈信仰，借同一个词的两种意思，区分内心体会和理性推论。", FR + "Pensées_(Pascal)/2e_éd._Desprez/Texte_entier"),
    ("On a souvent besoin d’un plus petit que soi.", "拉封丹《狮子与老鼠》", "我们也常常需要比自己弱小的人帮忙。", "狮子挣不开网，小老鼠却能咬断网绳。", "https://www.fable-de-la-fontaine.fr/pdf/le-lion-et-le-rat-texte-original-jean-de-la-fontaine.pdf"),
    ("Tout flatteur vit aux dépens de celui qui l’écoute.", "拉封丹《乌鸦和狐狸》", "奉承者靠听他奉承的人获利。", "狐狸夸乌鸦会唱歌，乌鸦一开口就掉了奶酪。", FR + "Le_Corbeau_et_le_Renard"),
    ("Ah ! insensé, qui crois que je ne suis pas toi !", "维克多·雨果《沉思集》序", "啊，你这糊涂人，竟以为我和你毫无相通之处！", "雨果回应对诗人老说自己的抱怨，认为自己的经历也能照见读者。", FR + "Page:Hugo_-_Les_Contemplations,_Nelson,_1856.djvu/12"),
    ("Patience et longueur de temps font plus que force ni que rage.", "拉封丹《狮子与老鼠》", "耐心加上时间，比蛮力和急躁更能成事。", "老鼠一点点咬绳，解开了狮子用力挣扎也脱不开的网。", "https://www.fable-de-la-fontaine.fr/pdf/le-lion-et-le-rat-texte-original-jean-de-la-fontaine.pdf"),
    ("La raison du plus fort est toujours la meilleure.", "拉封丹《狼和小羊》", "强者的道理总能占上风。", "狼不断编造借口。寓言用反讽揭示强权怎么把歪理说成道理。", FR + "Le_Loup_et_l’Agneau"),
    ("L’homme n’est qu’un roseau, le plus faible de la nature, mais c’est un roseau pensant.", "帕斯卡《思想录》", "人不过是一根脆弱的芦苇，但他是一根会思考的芦苇。", "帕斯卡用身体的渺小衬托意识与思考的尊严。", FR + "Page:Pascal_-_Pensées,_éd._Didiot,_1896.djvu/104"),
    ("Tel est pris qui croyait prendre.", "拉封丹《老鼠与牡蛎》", "自以为要捉住别人的，自己反被捉住了。", "老鼠兴冲冲要吃牡蛎，反倒被合上的壳夹住。", "https://www.texteslibres.fr/pdf/oeuvre/39#page=14"),
)

GERMAN = (
    ("Hier bin ich Mensch, hier darf ich’s seyn.", "歌德《浮士德》第一部〈城门前〉", "在这里，我是人，也可以自在地做人。", "浮士德走出书房，看到普通人出城过节，短暂地感到了归属。", FAUST),
    ("Früh übt sich, was ein Meister werden will.", "席勒《威廉·退尔》第三幕第一场", "想成为行家，就得早些练习。", "退尔看见儿子练射箭，引出了这句关于练习的家常话。", TELL + "/Dritter_Aufzug"),
    ("Ueber allen Gipfeln ist Ruh’.", "歌德《漫游者的夜歌》其二", "所有山峰之上，一片静谧。", "山尖、树梢和鸟渐渐安静，诗把这份静也留给了赶路人。", "https://goethecloud.com/de/goethe/gedichte/ein-gleiches/"),
    ("Ein Fichtenbaum steht einsam", "海涅《歌集·抒情插曲》", "一棵云杉孤独地站着。", "在北方的云杉梦见远方的棕榈，两棵树写出了相隔遥远的思念。", DE + "Ein_Fichtenbaum_steht_einsam"),
    ("Zwey Seelen wohnen, ach! in meiner Brust", "歌德《浮士德》第一部〈城门前〉", "唉，我胸中住着两个灵魂。", "一个留恋眼前世界，一个渴望越过它。浮士德直说自己受着两股力量的牵引。", FAUST),
    ("Die Axt im Haus erspart den Zimmermann.", "席勒《威廉·退尔》第三幕第一场", "家里有斧子，就省得请木匠。", "退尔在家修东西时说出这句，意思是有工具也会动手，就能自己解决一些麻烦。", TELL + "/Dritter_Aufzug"),
    ("Wer jetzt kein Haus hat baut sich keines mehr.", "里尔克《秋日》", "此刻还没有房屋的人，已来不及造一所了。", "诗从夏末写到秋意，借房屋和独处写季节转换里失去的机会。", DE + "Herbsttag"),
    ("Grau, theurer Freund, ist alle Theorie", "歌德《浮士德》第一部〈书斋〉", "亲爱的朋友，所有理论都是灰色的。", "梅菲斯特对学生说，生活之树常青。台词把抽象道理和活生生的经验摆在一起。", FAUST),
    ("Ich weiß nicht, was soll es bedeuten", "海涅《歌集·还乡》〈罗蕾莱〉", "我不知道，这究竟意味着什么。", "诗从说不清的忧愁开场，再引出莱茵河上流传的故事。", "https://www.heinrich-heine.net/lorelei.html"),
    ("Der Starke ist am mächtigsten allein.", "席勒《威廉·退尔》第一幕第三场", "强者独处时最有力量。", "这是退尔对独立行事的看法，同伴随后用团结的力量反问他。", TELL + "/Erster_Aufzug"),
)

QUOTES = tuple(
    quote for row in zip_longest(
        (Quote("中文", *entry) for entry in CHINESE),
        (Quote("英语", *entry) for entry in ENGLISH),
        (Quote("法语", *entry) for entry in FRENCH),
        (Quote("德语", *entry) for entry in GERMAN),
    )
    for quote in row if quote is not None
)
