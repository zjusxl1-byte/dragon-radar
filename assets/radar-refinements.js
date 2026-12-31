/* Integrate reading flows while preserving the original cards and government briefings. */
(function () {
  'use strict';
  const A=window.RadarHistory;
  const esc=x=>String(x==null?'':x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const params=()=>Router.getQueryParams();
  // Public editorial profiles. Keys are existing public reading IDs, never
  // registry IDs. A name or an external URL supplied by a reader is not proof.
  const profiles=new Map([
    {"name":"月之暗面","id":"dr-u-481243d2f2a235c100b3","legal":"北京月之暗面科技有限公司","site":"https://www.moonshot.cn/","sources":["https://www.moonshot.cn/about"]},
    {"name":"强脑科技","id":"dr-u-eaf87eb8fe1f87016746","legal":"浙江强脑科技有限公司","site":"https://www.brainco.cn/","sources":["https://www.brainco.cn/"]},
    {"name":"智元机器人","id":"dr-u-ed71c3420dbf50a96a81","site":"https://www.agibot.com/","sources":["https://www.agibot.com/filepage/317.html"]},
    {"name":"轻舟智航","id":"dr-u-45d4e09fc97bcfd7b905","site":"https://www.qcraft.ai/cn","sources":["https://www.qcraft.ai/cn"]},
    {"name":"英伟达","id":"dr-u-60094bcf5292c4909fad","site":"https://www.nvidia.cn/","sources":["https://www.nvidia.cn/newsroom/"],"foreign":true},
    {"name":"Waymo","id":"dr-u-7931b6d10b3c8a5fd045","site":"https://waymo.com/","sources":["https://waymo.com/contact/"],"foreign":true},
    {"name":"行云科技","id":"dr-u-619cc85d2ee7323b3783","site":"https://www.xingyuntech.com.cn/","sources":["https://www.xingyuntech.com.cn/about"]},
    {"name":"百度","id":"dr-u-455ece81de5605d85e54","site":"https://home.baidu.com/","sources":["https://home.baidu.com/"]},
    {"name":"三星电机","id":"dr-u-a05bd25dcce3fbbc9cdd","site":"https://www.samsungsem.com/cn/index.do","sources":["https://www.samsungsem.com/cn/index.do"],"foreign":true},
    {"name":"Lumentum","id":"dr-u-b9eeb4894a166459c6ee","site":"https://www.lumentum.com/","sources":["https://www.lumentum.com/en"],"foreign":true},
    {"name":"乐聚机器人","id":"dr-u-e2b85836124786cc5849","site":"https://www.lejurobot.com/zh","sources":["https://www.lejurobot.com/zh"]},
    {"name":"深圳乐动机器人股份有限公司","id":"dr-u-10b7a6080c408f8381d0","legal":"深圳乐动机器人股份有限公司","site":"https://www.ldrobot.com/","sources":["https://www.ldrobot.com/"]},
    {"name":"北京面壁智能科技股份有限公司","id":"dr-u-b29a91afa2b8e30e3241","legal":"北京面壁智能科技股份有限公司","site":"https://modelbest.cn/","sources":["https://modelbest.cn/en"]},
    {"name":"IBM","id":"dr-u-916a98f0fa2a39af1a73","site":"https://www.ibm.com/","sources":["https://www.ibm.com/about"],"foreign":true},
    {"name":"杭州微纳核芯电子科技有限公司","id":"dr-u-6535648b340d6536dfda","legal":"杭州微纳核芯电子科技有限公司","site":"https://www.nanocorechip.com/","sources":["https://www.nanocorechip.com/index/news/detail?id=58#content"]},
    {"name":"长鑫科技集团股份有限公司","id":"dr-u-a14084a74b0e624fa16c","legal":"长鑫科技集团股份有限公司","site":"https://www.cxmt.com/","sources":["https://www.cxmt.com"]},
    {"name":"烯牛数据","id":"dr-u-ff1411a0ba8324ec1cb3","site":"https://www.xiniudata.com/","sources":["https://www.xiniudata.com/"]},
    {"name":"小马智行","id":"dr-u-d1ec3d76d07862d99763","site":"https://www.pony.ai/?lang=zh","sources":["https://www.pony.ai/?lang=zh"]},
    {"name":"黑漫科技","id":"dr-u-14bdd8f149e659d7a98a","legal":"杭州黑漫科技有限公司","site":"https://www.heymanbot.com/","sources":["https://www.heymanbot.com/solutions/sg100"]},
    {"name":"瑞芯微","id":"dr-u-828638fdaf3958ae3903","legal":"瑞芯微电子股份有限公司","site":"https://www.rock-chips.com/","sources":["https://www.rock-chips.com"]},
    {"name":"后摩智能","id":"dr-u-a4de3a0231cca63a88e7","site":"https://www.houmoai.com/","sources":["https://www.houmoai.com/AboutUs.html"]},
    {"name":"杭州地铁建设管理有限公司","id":"dr-u-e24318f0638b02d3f35c","about":"负责城市轨道交通工程建设管理，承建杭州地铁10号线二期、三期。","legal":"杭州地铁建设管理有限公司","city":"杭州","sources":["https://ori.hangzhou.com.cn/ornews/content/2026-12/26/content_9443529.htm","https://hznews.hangzhou.com.cn/chengshi/content/2026-09/05/content_9299065.htm"]},
    {"name":"鸿石智能","id":"dr-u-4c9b1d9ad2bcba2b1795","about":"在湖州德清建设微显示芯片生产基地，项目涵盖芯片制造与封装。","legal":"浙江鸿石光电科技有限公司","city":"湖州德清","sources":["https://hongshizn.com/n/3529.html","https://news.hangzhou.com.cn/zjnews/content/2024-01/04/content_8669794.htm"],"role":"德清项目公司","site":"https://hongshizn.com/n/3529.html","siteLabel":"品牌项目介绍","reports":["https://mp.weixin.qq.com/s/hkt1A_J4zSkYP28qXjCXbQ"]},
    {"name":"边界智控","id":"dr-u-35b90a74fcf00da7ae86","about":"为民用飞机和电动垂直起降飞行器研发飞行控制、导航与感知系统。","legal":"深圳市边界智控科技有限公司","city":"深圳","founded":"2020年","site":"https://www.boundaryai.com/","sources":["https://www.boundaryai.com/news/146.html","https://www.boundaryai.com/news/116.html","https://www.boundaryai.com/products"],"funding":"2026年12月宣布完成超亿元 B+ 轮融资"},
    {"name":"灵巧智能","id":"dr-u-b2712966b661e6181b5d","about":"研发机器人灵巧手，用触觉和视觉信息帮助机器人抓取、操作物体。","legal":"浙江灵巧智能科技有限公司","city":"绍兴","founded":"2024年","site":"https://www.dex-robot.com/","sources":["https://www.dex-robot.com/clause","https://hznews.hangzhou.com.cn/chengshi/content/2026-08/12/content_9278082.htm","https://static.cninfo.com.cn/finalpage/2026-12-08/1225712168.PDF#page=4","https://app.xinhuanet.com/news/article.html?articleId=20260723d9a5559888834f72a8c4515f3cc30eae","https://www.worldrobotconference.com/expo/company/511.html"],"funding":"2026年7月宣布完成数亿元 A 轮融资"},
    {"name":"青瞳视觉","id":"dr-u-c4892f1f5db080e8c593","about":"用动作捕捉设备采集人的操作过程，为机器人训练和动作验证提供数据。","legal":"青瞳（杭州）机器人科技有限公司","city":"杭州","site":"https://www.chingmu.com/","sources":["https://www.chingmu.com/contact.shtml","https://hznews.hangzhou.com.cn/chengshi/content/2026-08/12/content_9278082.htm","https://www.cac.gov.cn/2026-03/23/c_1776001865094155.htm","https://hznews.hangzhou.com.cn/jingji/content/2026-07/30/content_9267708.htm"],"role":"滨江项目公司","siteLabel":"品牌官网","reports":["https://mp.weixin.qq.com/s/rh0kPcvsGpIZ4WvYMFxFow"]},
    {"name":"万事利","id":"dr-u-d6f237d1e3e2b4ac8682","about":"设计、生产和销售丝绸产品，开发 TC68 纺织智能体，辅助花型设计和生产下单。","legal":"杭州万事利丝绸文化股份有限公司","city":"杭州","founded":"2007年","site":"https://www.wensli.cn/","sources":["https://static.cninfo.com.cn/finalpage/2026-08-26/1225502046.PDF#page=13","https://static.cninfo.com.cn/finalpage/2025-07-30/1224328744.PDF#page=7","https://static.cninfo.com.cn/finalpage/2026-08-26/1225502046.PDF#page=73"],"role":"TC68 所属企业","reports":["https://mp.weixin.qq.com/s/b8PCqUAtYgnmKMkn-DEpxQ"]},
    {"name":"Video Rebirth","id":"dr-u-1959c4221a7a85ae0ae2","about":"研发视频生成模型 BACH，帮助影视和品牌团队用自有素材制作视频。","legal":"Video Rebirth Private Limited","city":"新加坡","founded":"2024年","site":"https://www.videorebirth.com/cn","sources":["https://www.videorebirth.com/trust","https://www.videorebirth.com/about","https://www.videorebirth.com/press/video_rebirth_secures_80"],"funding":"2026年3月宣布完成总额 8000 万美元的融资","foreign":true},
    {"name":"纬钛","id":"dr-u-f3dc1c3be588bfa8fb9d","about":"研发视触觉传感器和数据采集设备，让机器人感知指尖接触、受力和滑移。","legal":"上海纬钛科技有限公司","city":"上海","founded":"2024年1月","site":"https://www.vit.ai/","sources":["https://www.vit.ai/contact","https://www.vit.ai/about","https://hczb2019.com/hcdt/article-2134.html"],"funding":"2026年完成 A 轮融资"},
    {"name":"模思智能MOSS","id":"dr-u-317d7a1f4a29afafc30e","about":"研发多模态大模型，旗下 MOSS-Live 能同步处理语音、画面和用户指令。","legal":"上海模思智能科技有限公司","city":"上海","founded":"2024年11月","site":"https://www.moss.cn/","sources":["https://www.moss.cn/about","https://www.moss.cn/models/moss-live","https://www.moss.cn/news/moss-ai-1b-pre-a-funding-all-modal-realtime-interaction-base","https://www.junhe.com/deals/1051"],"funding":"2026年10月宣布完成超10亿元 Pre-A 轮融资"},
    {"name":"浙江算力科技有限公司","id":"dr-u-a682fda9a384e0e6d2e1","about":"建设浙江新型算力中心，运营杭州市算力资源调度服务平台，为企业和科研机构提供算力。","legal":"浙江算力科技有限公司","city":"杭州","founded":"2023年5月","site":"https://www.zj-computility.com/","sources":["https://www.zj-computility.com/company-profile","https://www.zj-computility.com/contact-us"],"track":["2026-12-31","浙江算力科技对接西部算力已服务超150家企业","watch"]},
    {"name":"纬钛机器人","id":"dr-u-389f9667b0077c2463f5","about":"研发视触觉传感器和数据采集设备，让机器人感知指尖接触、受力和滑移。","legal":"上海纬钛科技有限公司","city":"上海","founded":"2024年1月","site":"https://www.vit.ai/","sources":["https://www.vit.ai/contact","https://www.vit.ai/about","https://hczb2019.com/hcdt/article-2134.html"],"funding":"2026年完成 A 轮融资"},
    {"name":"MOSS","id":"dr-u-9e135ab954828446379a","about":"研发多模态大模型，旗下 MOSS-Live 能同步处理语音、画面和用户指令。","legal":"上海模思智能科技有限公司","city":"上海","founded":"2024年11月","site":"https://www.moss.cn/","sources":["https://www.moss.cn/about","https://www.moss.cn/models/moss-live","https://www.moss.cn/news/moss-ai-1b-pre-a-funding-all-modal-realtime-interaction-base","https://www.junhe.com/deals/1051"],"funding":"2026年10月宣布完成超10亿元 Pre-A 轮融资","reports":["https://mp.weixin.qq.com/s/SJ0Jy-XGEFe-LMZGwAX1GA"],"track":["2026-12-31","回顾 MOSS-Live 1.1版本升级主动视觉和多人交互","watch"]},
    {"name":"无忧传媒","id":"dr-u-01b1b9a23fa94fa5504d","about":"为内容创作者提供经纪和运营服务，业务涵盖网络直播、短视频制作与直播电商。","legal":"杭州无忧传媒有限公司","site":"https://www.wuyou.com/","sources":["https://www.wuyou.com/about/","https://www.wuyou.com/"],"role":"杭州运营主体","siteLabel":"品牌官网","reports":["https://mp.weixin.qq.com/s/b8PCqUAtYgnmKMkn-DEpxQ"]},
    {"name":"引力国际","id":"dr-u-a2d4804fd3b5b8abc735","about":"引力传媒旗下的出海营销品牌，为中国企业提供海外社交媒体推广、创作者合作和跨境广告投放服务。","sources":["https://www.yinlimedia.com/index.php/business.html","https://www.yinlimedia.com/index.php/newsinfo/49.html"],"role":"出海品牌","site":"https://www.yinlimedia.com/index.php/business.html","siteLabel":"官方品牌介绍","reports":["https://mp.weixin.qq.com/s/XvHnqCL4d05ru8l25mVXww"]},
    {"name":"烟雨半导体","id":"dr-u-9c4d526c27d19da254b2","about":"在浙江德清建设 MicroLED 新型显示器件项目，参与当地微显示芯片产业配套。","legal":"烟雨半导体（湖州）有限公司","sources":["https://dqnews.zjol.com.cn/dqnews/system/2026/03/11/035170755.shtml","https://m.bidcenter.com.cn/news-17-419293003.html","https://yanshantech.com/news-detail-1.html"],"role":"德清项目公司","reports":["https://mp.weixin.qq.com/s/hkt1A_J4zSkYP28qXjCXbQ"]},
    {"name":"诺视科技","id":"dr-u-6e8b6b603dbf3edd4a0a","about":"在浙江德清建设微显示芯片产线，为增强现实眼镜等设备的光学显示系统提供 MicroLED 芯片。","legal":"诺视科技（浙江）有限公司","sources":["https://www.innvist.com/about/1.html","https://www.innvist.com/contact.html"],"role":"德清项目公司","site":"https://www.innvist.com/about/1.html","siteLabel":"总部项目介绍","reports":["https://mp.weixin.qq.com/s/hkt1A_J4zSkYP28qXjCXbQ"]},
    {"name":"原粒半导体","id":"dr-u-9dd4463d8e47a72d1b07","about":"开发可组合的人工智能芯粒和配套软件工具，帮助设备厂商在终端上运行多模态模型。","legal":"原粒（北京）半导体技术有限公司","site":"https://www.calculet.com.cn/","sources":["https://www.sae-china.org/omember/info.php?id=115332","https://www.calculet.com.cn/"]},
    {"name":"杭州具身智能中试基地科技有限公司","id":"dr-u-713ad460b3b1beca44ef","about":"向机器人研发企业提供训练数据、算力和测试场景，帮助企业在进入实际应用前验证机器人的作业能力。","legal":"杭州市具身智能应用中试基地有限公司","site":"https://www.jszn.cn/","sources":["https://www.jszn.cn/article/102402648693545986","https://www.jszn.cn/article/87492350452968962","https://www.jszn.cn/article/90761454885541890"],"role":"现用全称"},
    {"name":"蚂蚁灵波科技","id":"dr-u-23558deb69a5f70c02b6","about":"研发可适配多类机器人的 LingBot 具身智能模型和 R2 机器人，面向物流分拣、药房取药和工业上下料等场景。","legal":"上海蚂蚁灵波科技有限公司","site":"https://www.robbyant.com/","sources":["https://www.shanghai.gov.cn/nw15343/20250312/f35f40cbda804fa988a53c3e21260e23.html","https://www.worldrobotconference.com/expo/company/765.html","https://www.robbyant.com/"],"role":"运营主体"},
    {"name":"未名拾光","id":"dr-u-f32c7e97a7e46ea8a511","about":"结合人工智能与生物技术研发、生产生物基功能原料，面向个人护理和医疗领域。","legal":"浙江未名拾光生物技术有限公司","sources":["https://www.hzsrcjt.com/content/content_1310.html","https://news.pedaily.cn/202612/573514.shtml"]},
    {"name":"英特尔","id":"dr-u-a517b1e8d2bf70a63530","about":"设计和制造处理器等芯片，为个人电脑和数据中心提供计算硬件。","legal":"Intel Corporation","city":"美国圣克拉拉","founded":"1968年","site":"https://www.intel.cn/content/www/cn/zh/homepage.html","sources":["https://www.intel.cn/content/www/cn/zh/company-overview/company-overview.html","https://www.intel.cn/content/www/cn/zh/products/details/processors.html","https://www.intc.com/stock-info/faq","https://www.intc.com/filings-reports/annual-reports/content/0000050863-26-000011/0000050863-26-000011.pdf#page=1"],"foreign":true},
    {"name":"宁德时代","id":"dr-u-6f1a9695e1b7b7cd534d","about":"为电动汽车和储能系统研发、生产电池，并开展电池回收业务。","legal":"宁德时代新能源科技股份有限公司","city":"宁德","founded":"2011年","site":"https://www.catl.com/","sources":["https://www.catl.com/about/profile/","https://www.catl.com/uploads/1/file/public/202503/20250317094543_6ig9e0mwng.pdf#page=136"]},
    {"name":"摩尔线程","id":"dr-u-412b57e71203903216a4","about":"研发图形处理器（GPU）和配套软件，搭建用于大模型训练和推理的计算集群。","legal":"摩尔线程智能科技（北京）股份有限公司","city":"北京","founded":"2020年","site":"https://www.mthreads.com/","sources":["https://www.mthreads.com/about","https://www.mthreads.com/news/303","https://mt-website-prod.mthreads.com/uploaded/investor/2026-04-27-688795.SH-%E6%91%A9%E5%B0%94%E7%BA%BF%E7%A8%8B-688795%E6%91%A9%E5%B0%94%E7%BA%BF%E7%A8%8B2025%E5%B9%B4%E5%BA%A6%E5%AE%A1%E8%AE%A1%E6%8A%A5%E5%91%8A%E5%8F%8A%E8%B4%A2%E5%8A%A1%E6%8A%A5%E8%A1%A8.pdf#page=25"]},
    {"name":"京东","id":"dr-u-81baf57e05f112764536","about":"京东集团经营零售和物流业务，也为商家提供仓储、配送和供应链技术服务。","site":"https://ir.jd.com/zh-hans/about-JD","sources":["https://ir.jd.com/zh-hans/about-JD","https://ir.jd.com/zh-hans/management/caopeng","https://corporate.jd.com/about/"],"role":"集团","siteLabel":"集团官网"},
    {"name":"信达生物","id":"dr-u-3abe080e36f4f56f8288","about":"研发和生产创新药，覆盖肿瘤、肥胖和糖尿病等领域。","site":"https://www.innoventbio.com/","sources":["https://www.innoventbio.com/about","https://www.hkexnews.hk/listedco/listconews/sehk/2026/0529/2026052900801_c.pdf#page=6","https://img.innoventbio.com/product/W10030842001.pdf#page=4"],"role":"集团"},
    {"name":"吉利","id":"dr-u-87d7bfad176bce736a12","about":"吉利控股集团的业务涵盖乘用车、商用车和共享出行。","site":"https://zgh.com/","sources":["https://zgh.com/wp-content/uploads/%E5%90%89%E5%88%A9%E6%8E%A7%E8%82%A1%E9%9B%86%E5%9B%A2%E5%91%98%E5%B7%A5%E6%9D%83%E7%9B%8A%E5%A3%B0%E6%98%8EEmployee-Rights-Sta-tement.pdf#page=1","https://static.sse.com.cn/disclosure/bond/announcement/company/c/new/2026-04-30/243188_20260430_0N17.pdf#page=6","https://www.geely.com/brand"],"role":"吉利控股集团"},
    {"name":"吉利汽车","id":"dr-u-0d6a48b2ccbee2cf3ce5","about":"吉利汽车研发、生产和销售乘用车，产品包括燃油车、混合动力车和纯电动车。","site":"https://www.geely.com/","sources":["https://www.geely.com/brand","https://geelyauto.com.hk/zh-cn/%E5%85%AC%E5%8F%B8%E7%AE%80%E4%BB%8B-2/"],"role":"汽车品牌","siteLabel":"品牌官网"},
    {"name":"曹操出行","id":"dr-u-9feed89a9a43625d68c6","about":"提供网约车和企业用车服务，并在多个城市开展自动驾驶出租车运营。","site":"https://www.caocao.com.cn/","sources":["https://www.caocao.com.cn/about","https://www.caocao.com.cn/legal/privacy","https://www.hkexnews.hk/listedco/listconews/sehk/2026/0424/2026042402099_c.pdf#page=88","https://www.hkexnews.hk/listedco/listconews/sehk/2026/0513/2026051300331_c.pdf#page=20"],"role":"出行品牌","siteLabel":"品牌官网"},
    {"name":"珀莱雅","id":"dr-u-508729683aab82f4962f","about":"研发、生产和销售护肤品与彩妆，旗下品牌包括珀莱雅、彩棠。","legal":"珀莱雅化妆品股份有限公司","city":"杭州","founded":"2006年","site":"https://www.proya-group.com/","sources":["https://proya-group.com/about","https://www.proya-group.com/local_upload/20260423/2047151919877193728.pdf#page=135","https://finance.sina.com.cn/cj/2026-04-15/doc-inhupvfe0994750.shtml"],"track":["2026-12-31","回顾｜珀莱雅与浙江大学-未名拾光AI生物学联合研究中心签署战略合作备忘录","watch"]},
    {"name":"润达医疗科技股份有限公司","id":"dr-u-c00c33abbc12740ef08b","about":"为医学实验室供应体外诊断产品和技术服务，并开发医疗数据管理平台。","legal":"上海润达医疗科技股份有限公司","city":"上海","founded":"1999年","site":"https://www.rundamedical.com/","sources":["https://www.rundamedical.com/site/aboutUs","https://static.cninfo.com.cn/finalpage/2026-04-29/1225234280.PDF#page=21","https://static.cninfo.com.cn/finalpage/2020-07-09/1208016368.PDF#page=5"],"track":["2026-12-31","润达医疗参与肝癌智能体项目并以CDx平台质控","watch"]},
    {"name":"宇树科技股份有限公司","id":"dr-u-35826112ed957325dfd4","about":"研发和生产四足机器人、人形机器人及相关零部件。","legal":"宇树科技股份有限公司","city":"杭州","founded":"2016年","site":"https://www.unitree.com/cn/","sources":["https://www.unitree.com/operate/company/","https://star.sse.com.cn/assortment/stock/list/info/company/index.shtml?COMPANY_CODE=688836","https://static.sse.com.cn/stock/disclosure/announcement/c/202605/002178_20260525_7RVL.pdf#page=40"]},
    {"name":"零跑汽车","id":"dr-u-9bf1b447e92eead1fb7f","about":"研发、生产和销售新能源汽车，产品包括纯电和增程车型。","legal":"浙江零跑科技股份有限公司","city":"杭州","founded":"2015年","site":"https://cn.leapmotor.com/","sources":["https://cn.leapmotor.com/privacy-agreement.html","https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0429/2026042905423_c.pdf#page=94"]},
    {"name":"杭州深度求索人工智能基础技术研究有限公司","id":"dr-u-1407b719acc8f55195ab","about":"研发 DeepSeek 大语言模型，提供对话应用和供开发者使用的模型接口。","legal":"杭州深度求索人工智能基础技术研究有限公司","city":"杭州","founded":"2023年","site":"https://www.deepseek.com/","sources":["https://cdn.deepseek.com/policies/zh-CN/deepseek-terms-of-use.html","https://www.cnipa.gov.cn/art/2025/2/25/art_53_197649.html","https://www.szlh.gov.cn/zmhd/wdzsk/content/post_12009943.html"]},
    {"name":"可帮基因","id":"dr-u-e30f0efff9dcf01cb413","about":"研发肿瘤 RNA 分子诊断产品，包括用于判断肿瘤组织来源的检测试剂。","legal":"杭州可帮基因科技有限公司","city":"杭州","site":"https://www.canhelpdx.com/","sources":["https://www.canhelpdx.com/about/introduction","https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3095/site/attach/0/2e6d4bca5cc64cd68833aff40acc34d0.pdf#page=61"]},
    {"name":"杭州昆泰磁悬浮技术有限公司","id":"dr-u-7a6b182999af486658a6","about":"研发高速磁悬浮电机和分子泵，用于半导体制造、显示和科研设备。","legal":"杭州昆泰磁悬浮技术有限公司","city":"杭州","founded":"2022年","sources":["https://stbrain.kjt.zj.gov.cn/WebContent/AdvSearch/carrierinfo.aspx?pid=75085f75-c944-4705-b533-b7576a9820fd","https://ee.seu.edu.cn/2024/1112/c25267a510520/page.htm","https://www.cnstock.com/commonDetail/848406"]},
    {"name":"八维艺典","id":"dr-u-e31fa5058398557b4d09","about":"用影像和三维重建记录非遗技艺，整理工艺资料并开发文创产品。","legal":"浙江八维艺典科技有限公司","city":"杭州","sources":["https://whyj.whsu.edu.cn/info/1015/2538.htm","https://tm.aliyun.com/detail/f8cf_93324375_28","https://hainan.ifeng.com/c/8x4wGsmbZr3"]},
    {"name":"杭州可帮基因科技有限公司","id":"dr-u-0ea3e5f5a718d34e6a62","about":"研发肿瘤 RNA 分子诊断产品，包括用于判断肿瘤组织来源的检测试剂。","legal":"杭州可帮基因科技有限公司","city":"杭州","site":"https://www.canhelpdx.com/","sources":["https://www.canhelpdx.com/about/introduction","https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3095/site/attach/0/2e6d4bca5cc64cd68833aff40acc34d0.pdf#page=61"]},
    {"name":"浙江八维艺典科技有限公司","id":"dr-u-df205597e236011b5be3","about":"用影像和三维重建记录非遗技艺，整理工艺资料并开发文创产品。","legal":"浙江八维艺典科技有限公司","city":"杭州","sources":["https://whyj.whsu.edu.cn/info/1015/2538.htm","https://tm.aliyun.com/detail/f8cf_93324375_28","https://hainan.ifeng.com/c/8x4wGsmbZr3"]},
    {"name":"浙江零跑科技股份有限公司","id":"dr-u-60007143b6eb8ed70647","about":"研发、生产和销售新能源汽车，产品包括纯电和增程车型。","legal":"浙江零跑科技股份有限公司","city":"杭州","founded":"2015年","site":"https://cn.leapmotor.com/","sources":["https://cn.leapmotor.com/privacy-agreement.html","https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0429/2026042905423_c.pdf#page=94"]},
    {"name":"京东集团","id":"dr-u-a236d6f921ddf3002e8e","about":"京东集团经营零售和物流业务，也为商家提供仓储、配送和供应链技术服务。","site":"https://ir.jd.com/zh-hans/about-JD","sources":["https://ir.jd.com/zh-hans/about-JD","https://ir.jd.com/zh-hans/management/caopeng","https://corporate.jd.com/about/"],"siteLabel":"集团官网"},
    {"name":"浙江吉利控股集团有限公司","id":"dr-u-3637570527c39f024e42","about":"吉利控股集团的业务涵盖乘用车、商用车和共享出行。","legal":"浙江吉利控股集团有限公司","city":"杭州","site":"https://zgh.com/","sources":["https://zgh.com/wp-content/uploads/%E5%90%89%E5%88%A9%E6%8E%A7%E8%82%A1%E9%9B%86%E5%9B%A2%E5%91%98%E5%B7%A5%E6%9D%83%E7%9B%8A%E5%A3%B0%E6%98%8EEmployee-Rights-Sta-tement.pdf#page=1","https://static.sse.com.cn/disclosure/bond/announcement/company/c/new/2026-04-30/243188_20260430_0N17.pdf#page=6"]},
    {"name":"吉利汽车集团","id":"dr-u-ba10bbf19ee3e97a4f50","about":"吉利汽车集团从事乘用车研发、制造和销售。","site":"https://www.geely.com/","sources":["https://www.geely.com/brand","https://geelyauto.com.hk/zh-cn/%E5%85%AC%E5%8F%B8%E7%AE%80%E4%BB%8B-2/"]},
    {"name":"浙江具身智能数据运营公司","id":"dr-u-c79050e624f0f67b9286","about":"采集和处理机器人训练数据，涵盖第一视角、手部动作和遥操作等场景。","legal":"浙江具身智能数据运营有限公司","city":"杭州","founded":"2026年8月","sources":["https://www.dskb.cn/articles/2026-09-29/iRXEMNx2gfo","https://www.jinglianwen.com/about/","https://www.nbd.com.cn/articles/2026-08-24/4552450.html","https://vc.pedaily.cn/company/905066.html"],"reports":["https://mp.weixin.qq.com/s/rh0kPcvsGpIZ4WvYMFxFow"],"track":["2026-12-31","回顾｜浙江具身智能数据运营公司参与采集的1万小时真实数据已发布","watch"]},
    {"name":"蚂蚁集团","id":"dr-u-d30e5ffc0ba9150b4367","about":"以支付宝为起点，业务涵盖数字支付、金融科技和人工智能。","legal":"蚂蚁科技集团股份有限公司","city":"杭州","site":"https://www.antgroup.com/","sources":["https://www.antgroup.com/tech","https://www.bjnews.com.cn/detail/1798513550129409.html","https://www.cnstock.com/commonDetail/848936"]},
    {"name":"灵心巧手","id":"dr-u-11d1fb9f575b222fe9e3","about":"开发 Linker Hand 系列机器人灵巧手、遥操作设备和训练数据采集系统。","legal":"灵心巧手（北京）科技股份有限公司","city":"北京","site":"https://www.linkerhand.com/","sources":["https://www.linkerhand.com/about/","https://www.stcn.com/article/detail/3722636.html"]},
    {"name":"杭实集团","about":"杭州的国有产业投资集团，投资方向包括工业制造和低空经济。","legal":"杭州市实业投资集团有限公司","city":"杭州","founded":"2001年","site":"https://www.hziam.com/","sources":["https://www.hziam.com/jbxx.jhtml","https://www.boundaryai.com/news/146.html"],"track":["2026-12-31","边界智控完成超亿元B+轮融资，杭实集团及杭州低空公司领投","picks"]},
    {"name":"杭州低空公司","about":"杭实集团旗下企业，建设低空起降设施，运营杭州市低空综合管理服务平台。","legal":"杭州低空产业发展有限公司","city":"杭州","sources":["https://www.hziam.com/jtxw1/39745.jhtml","https://www.hziam.com/jtxw1/38770.jhtml","https://ori.hangzhou.com.cn/ornews/content/2026-12/29/content_9444783.htm"],"track":["2026-12-31","边界智控完成超亿元B+轮融资，杭实集团及杭州低空公司领投","picks"]},
    {"name":"雷诺","about":"法国汽车集团，与吉利在巴西合作生产和销售汽车。","site":"https://www.renaultgroup.com/en/","sources":["https://media.renaultgroup.com/renault-group-and-geely-holding-group-sign-a-framework-agreement-for-a-new-strategic-cooperation-in-brazil/?lang=eng","https://www.renaultgroup.com/en/group/locations/curitiba-plant/"],"track":["2026-12-31","回顾吉利与雷诺合作迎来巴西首车下线","watch"],"siteLabel":"集团官网","foreign":true},
    {"name":"引力传媒","about":"提供品牌营销、社交媒体营销和电商运营服务，海外业务包括跨境社交营销。","legal":"引力传媒股份有限公司","city":"北京","site":"https://www.yinlimedia.com/","sources":["https://static.cninfo.com.cn/finalpage/2026-08-29/1225528522.PDF#page=6","https://www.china-caa.org/cnaa/newsdetail/1005","https://m.10jqka.com.cn/20261229/c683399504.shtml"],"track":["2026-12-31","引力国际（中国）总部正式落户杭州滨江","picks"]}
  ].map(d=>[d.id||'peer:'+d.name,d]));
  const keyName=v=>String(v||'').normalize('NFKC').replace(/\s+/g,' ').trim().toLowerCase();
  const rowName=r=>r.company_name||r.company||r.name||'';
  const blockedSubject=r=>!!r.identity_conflict||r.identity_status==='ambiguous'||
    ['product','research_team','institution','university','person','project'].includes(r.subject_type)||
    ['千问','蚂蚁灵光','应奇'].includes(rowName(r))||
    /(?:保护中心|大学|高校|学院|实验室|团队|课题组|研究小组|研究中心|项目部|产业园|委员会|研究院|联合体|协会|工作组|产业联盟|政府|人民医院)$|\b(?:university|college|school|institute)\b/i.test(rowName(r));
  let directoryVersion,owners;
  function owner(name){
    const entries=window.RadarData?.manifest?.reading_entities||[];
    if(directoryVersion!==entries){
      directoryVersion=entries;owners=new Map();
      for(const e of entries)for(const a of [e.name,...(e.aliases||[])]){
        const k=keyName(a),old=owners.get(k);
        owners.set(k,old===undefined||old?.id===e.id?e:null);
      }
    }
    return owners.get(keyName(name));
  }
  function canOpen(row){
    const name=rowName(row),item=owner(name);
    return !!name&&name!=='相关企业'&&!blockedSubject(row)&&item!==null&&
      (!item||(!blockedSubject(item)&&(!row.company_entity_id||item.id===row.company_entity_id)));
  }
  function profileURL(row,base){
    if(!canOpen(row))return '';
    const name=rowName(row),id=row.company_entity_id||owner(name)?.id;
    const q=new URLSearchParams(base.split('?')[1]);
    // Preserve the named participant even when several brands share a story.
    q.set('name',name);
    if(id)q.set('entity',id);
    return '#/company?'+q;
  }
  window.RadarProfile={canOpen,href:profileURL};
  function selectProfile(name,records){
    const m=window.RadarData?.manifest,day=m?.summary?.today?.fullEdition;
    const requested=params().entity,entry=owner(name);
    if(!name||entry===null||blockedSubject({company:name})||entry&&blockedSubject(entry))return null;
    const current=[...(day?.targets||[]),...(day?.radar_watch||[]),...(day?.negatives||[])];
    const exact=[...current,...records].filter(r=>keyName(rowName(r))===keyName(name));
    const ids=new Set(exact.map(r=>r.company_entity_id).filter(Boolean));
    if(entry?.id)ids.add(entry.id);
    // Watch-only reports and co-participants can have no archive shard and
    // no stable identity. Permit a search for the indexed text only. A URL
    // parameter never introduces a business identity or an external link.
    if(exact.some(blockedSubject)||ids.size>1)return null;
    if(!ids.size){
      const tracks=m?.reader_tracks;
      if(!tracks||!Object.hasOwn(tracks,name)||!Array.isArray(tracks[name])||!tracks[name].length)return null;
      const clean=readerCopy(name).trim();
      const participant=profiles.get(requested||'peer:'+name);
      const ref=participant?.track;
      const bound=ref&&participant.name===name&&tracks[name].length===1&&
        ref.length===tracks[name][0].length&&ref.every((v,i)=>v===tracks[name][0][i]);
      return clean&&clean.length<=110?{card:bound?participant:{},clean,rows:[]}:null;
    }
    const [id]=ids;
    if(requested&&id!==requested)return null;
    const item=profiles.get(id);
    const same=item&&item.id===id&&(entry?entry.name===item.name&&entry.id===item.id:name===item.name)&&
      (name===item.name||entry?.identity_status!=='unresolved');
    const rows=[...current,...records].filter(r=>r.company_entity_id===id&&!blockedSubject(r));
    // Some profiles describe a project company or the operator in one
    // particular report. Never carry that attribution to a different story.
    const first=rows.find(r=>rowName(r)===name)||rows[0];
    const fromReport=screenStates.get(activeKey)?.origin;
    const selected=fromReport&&rows.find(r=>A.anchor(r)===fromReport);
    const usable=same&&(!item.reports||item.reports.includes((selected||first)?.link));
    const card=usable?item:{};
    const clean=readerCopy(entry?.name||name).trim();
    if(!clean||clean.length>110)return null;
    return {card,clean,rows,first:selected||first,id};
  }
  const glyph={
    book:'<path d="M3 21h18M5 21V4l10-2v19m0-13h5v13M8.5 7h3m-3 4h3m-3 4h3"/>',
    globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/>',
    search:'<circle cx="10" cy="10" r="7"/><path d="m15.5 15.5 5.5 5.5"/>',
    arrow:'<path d="M6 18 18 6M6 6h12v12"/>'
  };
  const picture=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+glyph[k]+'</svg>';
  const ext=(u,label,style='',icon='')=>'<a class="'+style+'" target="_blank" rel="noopener noreferrer" href="'+esc(u)+'">'+(icon?picture(icon):'')+esc(label)+picture('arrow')+'</a>';
  const profileTop=label=>'<div class="radar-page-heading"><h2>'+label+'</h2><a class="radar-text-link radar-back-button" href="#'+esc(safeBack(params().back||'/'))+'">← 返回</a></div>';
  function profileHead(name,records){
    const info=selectProfile(name,records);
    const label=readerCopy(window.RadarObservations?.displayName(name)||name);
    const title='<h2 title="'+esc(readerCopy(name))+'">'+esc(label)+'</h2>';
    if(!info)return profileTop('历次进展')+'<div class="radar-company-heading">'+title;
    const {card:c,clean,first}=info;
    const term=c.legal||clean,domestic=!c.foreign;
    const topic=first?.sector;
    const sector=publicField(topic)&&!/未知|待|未分类|未披露|暂无|正文提及|其他/.test(topic)?topic:'';
    const meta=[c.city,c.founded&&c.founded+'成立',sector].filter(Boolean);
    const registry='https://www.tianyancha.com/search?key='+encodeURIComponent(term);
    const search=q=>'https://www.bing.com/search?q='+encodeURIComponent(q);
    const action=domestic?ext(registry,c.legal?'查工商':'按名称查工商','rp-primary','book'):
      ext(search('"'+term+'" company'),'查询公司资料','rp-primary','search');
    const official=c.site?ext(c.site,c.siteLabel||'访问官网','rp-site','globe'):
      ext(search('"'+term+'" 官网'),'搜索官网','rp-site','search');
    const siteName=u=>new URL(u).hostname.replace(/^www\./,'');
    const links=(c.sources||[]).map((u,i)=>ext(u,(i+1)+' · '+siteName(u))).join('');
    const fact=c.legal&&c.legal!==label?'<div class="rp-legal"><span>'+esc(c.role||'全称')+'</span>'+esc(c.legal)+'</div>':'';
    const fallback=!c.about&&first?.event_headline&&readerCopy(first.event_headline);
    const intro=c.about||fallback||'';
    const explainer=domestic&&!c.legal?'<div class="rp-note">按报道名称检索，请核对同名企业。</div>':'';
    return profileTop('企业档案')+'<div class="radar-company-heading rp-card">'+title+
      '<div class="rp-overview">'+fact+
      (meta.length?'<div class="rp-meta">'+meta.map(x=>'<span>'+esc(x)+'</span>').join('')+'</div>':'')+
      (intro?'<div class="rp-intro">'+(!c.about?'<b>报道提到</b>':'')+esc(intro)+'</div>':'')+
      (c.funding?'<div class="rp-funding"><b>融资</b>'+esc(c.funding)+'</div>':'')+
      '<div class="rp-actions">'+action+official+'</div>'+explainer+
      '<div class="rp-tools"><button type="button" data-copy-name="'+esc(term)+'" aria-live="polite">'+(c.legal?'复制全称':'复制名称')+'</button>'+
      '<details><summary>资料来源与查询</summary><div class="rp-sources">'+links+
      (domestic?ext('https://m.qcc.com/search?key='+encodeURIComponent(term),'企查查 · '+term):'')+
      ext(search('"'+term+'"'),'搜索公开资料')+'</div></details></div></div>';
  }
  // Keep an attributed measurement or a concrete service from the published
  // sentence when the compact teaser just repeats the title. No new claims.
  function publicDetail(row,teaser){
    const text=row.event_desc||row.title||'';
    const quote=text.match(/(?:^|。)([^。]{2,16}称，其智能剪辑系统将视频生产效率提升了[0-9.]+倍。)/);
    if(quote&&/剪辑提速/.test(teaser))return quote[1];
    const service=text.match(/(入驻企业可直接使用场景、免费租借机器人本体，部分数据已开源。)/);
    if(service&&/搭建.{1,6}个应用场景/.test(teaser))return service[1];
    return teaser;
  }
  function companyShell(name,error=false){
    return '<div class="radar-company-view radar-single-month">'+profileHead(name,[])+
      '<div class="rp-pending" role="status">'+(error?'历次报道暂时无法读取。<button class="radar-text-link" type="button" data-retry-page>重新读取</button>':
      '正在读取历次进展…<div class="radar-ai-skeleton" aria-hidden="true"><span></span><span></span><span></span></div>')+'</div></div></div>';
  }

  function routeTitle(route,p,m){
    const suffix='｜寻龙雷达';
    if(route==='/briefing'){
      const type=p.type||'weekly',aliases=m.briefing_aliases||{};
      const id=p.id||(m.briefings?.[type]||[]).find(id=>!aliases[id]);
      return (type==='monthly'?'月简报':'周简报')+(id?' '+(aliases[id]||id):'')+suffix;
    }
    if(route==='/company'){
      const name=window.RadarObservations?.displayName(A.canonical(p.name||''))||A.canonical(p.name||'');
      return (name?readerCopy(name)+'｜':'')+(p.entity?'企业档案':'企业进展')+suffix;
    }
    if(route==='/topic')return (p.company?'企业观察':'产业专题')+suffix;
    if(route==='/observations')return (p.view==='topics'?'产业专题':p.view==='leads'?'进展线索':'企业观察')+suffix;
    return ({'/':'寻龙雷达 - 杭州未来"六小龙"发现系统','/today':'企业动态'+suffix,'/calendar':'收录日历'+suffix,'/weekly':'收录分布'+suffix})[route]||'寻龙雷达';
  }
  const shanghaiDay=()=>A.shanghaiClock().toISOString().slice(0,10);
  function editionNotice(data){
    const notes=[];
    if(data.today<shanghaiDay())notes.push('最新一期为 '+data.today+'，今日新一期尚未刊出。');
    if(data.dailyLoadError)notes.push((data.dailyLoadError==='timeout'?'完整日报读取超时':'暂时无法读取完整日报')+'，首页仅显示目录摘要。');
    const retry=data.dailyLoadError?' <button type="button" class="radar-retry" onclick="location.reload()">重新加载</button>':'';
    return notes.length?'<p class="radar-edition-note" role="status">'+esc(notes.join(' '))+retry+'</p>':'';
  }
  function briefingNotice(type,available,id,now=Date.now()){
    if(!A.expectedBriefing)return '';
    const label=type==='monthly'?'月报':'周报',due=A.expectedBriefing(type,now);
    if(id===due||available.some(value=>value.replace(/^(\d{4})-(\d{2})$/,'$1-M$2')===due))return '';
    return '<p class="radar-edition-note" role="status">'+esc(due)+' '+label+'尚未刊出。'+(id?'当前显示 '+esc(id)+'。':'')+'</p>';
  }
  function timingLine(row,digest=false){
    const timing=A.eventTiming(row,row.date||window.RadarData.manifest?.today);
    const parts=[timing.event?(timing.kind==='plan'?'计划 ':'事件 ')+timing.event:'',timing.published?'报道 '+timing.published:''].filter(Boolean);
    // Quote an explicit announcement in the opening clause. Never turn the
    // date of the article (or a future plan) into a verified event date.
    if(!row._radarSnapshot&&timing.kind==='unknown'){
      const text=String(row.event_desc||row.title||'').trim(),name=row.company||row.company_name||'';
      const clause=(name&&text.startsWith(name)?text.slice(name.length):text).split(/[。；！？]/)[0];
      const match=clause.match(/^((?:\d{4}年)?(?:1[0-2]|0?[1-9])月(?:3[01]|[12]\d|0?[1-9])日)(?:[，,][^。，,；！？]{1,22})?(宣布|发布|披露)/);
      if(match&&!/计划|预计|拟|将|有望|或于/.test(match[0]))
        return '<div class="radar-edition-dates"><span>据报道，'+esc(match[1]+match[2])+'</span>'+parts.map(text=>'<span>'+esc(text)+'</span>').join('')+'</div>';
    }
    // A press date is not necessarily the milestone date. Show only
    // what was verified on the digest and keep full timing in the archive.
    if(timing.kind==='unknown')return timing.published
      ?'<div class="radar-edition-dates"><span>报道 '+esc(timing.published)+'</span></div>':'';
    return '<div class="radar-edition-dates"><span class="is-'+timing.kind+'">'+esc(timing.label)+'</span>'+
      parts.map(text=>'<span>'+esc(text)+'</span>').join('')+'</div>';
  }
  const routeLink=(route,q={})=>'#'+route+(Object.keys(q).length?'?'+new URLSearchParams(q):'');
  let historyPromise,historyRows,renderSequence=0,filterSequence=0,currentRows=[],visibleCount=20,activeKey='',filterTimer,pendingReadingRestore=null;
  const screenStates=new Map(),reportOrigins=new Map();
  let profileReturn=null;
  // An explicit reading link overrides a previously closed reader. Back/forward
  // still restores the saved screen because it does not produce a link click.
  document.addEventListener('click',event=>{
    if(event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const anchor=event.target.closest('a[href]');
    if(!anchor||window.RadarComponents?.handles(anchor))return;
    const [path,query]=anchor.hash.slice(1).split('?');
    // Keep the origin private to this tab. Shared reports must not carry
    // the reader's filters, search terms or a chain of nested return URLs.
    if(path==='/'&&anchor.closest?.('[data-reader-track]')&&Router.getRoute()==='/company'){
      reportOrigins.set(anchor.hash,activeKey);
      if(reportOrigins.size>32)reportOrigins.delete(reportOrigins.keys().next().value);
    }
    if(path==='/company'){
      const entry=anchor.closest?.('[data-story-event],[data-focus-event],[data-digest-event],[data-digest-row],[data-row]');
      if(anchor.hasAttribute('data-profile-event')){
        // Group headers, risk notices and portfolio members have their own
        // identity. Do not inherit the lead event of the whole article.
        profileReturn={source:activeKey,destination:anchor.hash,event:anchor.dataset.profileEvent,
          index:[...document.querySelectorAll('a[data-profile-event]')].indexOf(anchor),
          scroll:window.scrollY||0,top:anchor.getBoundingClientRect().top};
      }
      if(entry||anchor.hasAttribute('data-profile-event')){
        const d=entry?.dataset||{};
        const origin=anchor.dataset.profileEvent||d.storyEvent||d.focusEvent||d.digestEvent||d.digestRow||d.row?.match(/event-\d+$/)?.[0];
        if(origin)screenStates.set(anchor.hash,{...screenStates.get(anchor.hash),origin,scroll:0});
      }
    }
    // An explicit tab tap is different from going back to a saved reading position.
    const tab=anchor.matches?.('.nav-item[data-route]');
    if(tab&&path===Router.getRoute()&&(path!=='/'||!location.hash.includes('?'))){
      event.preventDefault();
      window.scrollTo({top:0,behavior:'instant'});
      saveScreen();
      return;
    }
    if((tab&&path==='/')||anchor.closest?.('.radar-calendar-view')){
      const saved=screenStates.get(anchor.hash);if(saved)saved.scroll=0;
    }
    if(path==='/company'&&new URLSearchParams(query).get('reading')==='1'){
      const saved=screenStates.get(anchor.hash);if(saved)saved.aiOpen=true;
    }
  },true);

  const dataRequests=new Map(),companyRequests=new Map();
  function reuseRequest(cache,key,load){
    if(cache.has(key))return cache.get(key);
    const pending=Promise.resolve().then(load).catch(error=>{cache.delete(key);throw error;});
    cache.set(key,pending);
    if(cache.size>32)cache.delete(cache.keys().next().value);
    return pending;
  }
  const readIndexJSON=readRadarJSON;
  const field=id=>document.getElementById(id);
  const safeBack=value=>/^\/(?:today|company|calendar|weekly|briefing|observations|topic)?(?:\?|$)/.test(value||'')?value:'/today';
  function companyLink(name){return routeLink('/company',{name:A.canonical(name),back:safeBack(location.hash.slice(1)||'/')});}
  // The route is based on the published identity. A shortened headline or a
  // fund's lead company must never supply another participant's destination.
  function profileHref(row){
    const name=row.company_name||row.company;
    if(!name||row.identity_conflict||row.identity_status==='ambiguous'||!window.RadarProfile?.canOpen(row))return '';
    return window.RadarProfile.href(row,companyLink(name));
  }
  function profileLink(row,label,styled=false,href=profileHref(row)){
    const name=readerCopy(label);
    if(!name||!href)return styled?'<span class="rd-name">'+esc(name)+'</span>':esc(name);
    return '<a class="rd-profile-link'+(styled?' rd-name':'')+'" data-profile-event="'+esc(A.anchor(row))+
      '" href="'+esc(href)+'" aria-label="查看'+esc(name)+'的企业档案">'+esc(name)+'</a>';
  }
  // History is large, so let a progressing download finish. Only immutable,
  // content-addressed versions may reuse HTTP cache across reader sessions.
  let historyKey='';
  function readHistory(){
    const manifest=window.RadarData.manifest;
    const light=manifest.history_search_version,version=light||manifest.history_version||'';
    const url='./data/'+(light?'history-search':'company-history')+'.json?v='+encodeURIComponent(version);
    if(historyPromise&&historyKey===url)return historyPromise;
    historyKey=url;
    historyRows=null;
    const verified=light&&/^[a-f0-9]{64}$/.test(light)&&window.crypto?.subtle?.digest&&typeof TextDecoder==='function';
    const request=async mode=>{
      const digestCheck=verified?async res=>{
        const bytes=await res.arrayBuffer();
        if(await radarDigest(bytes)!==version)return null;
        return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      }:undefined;
      return readIndexJSON(url,'历史记录暂时无法读取',40000,verified?{cache:mode}:undefined,digestCheck);
    };
    const pending=request('force-cache').then(async doc=>{
      // The CDN may have updated the shared file before the local HTTP cache.
      if(verified&&doc===null)doc=await request('reload');
      if(!doc||window.RadarData.manifest!==manifest)throw Error('历史记录已经更新，请重新读取。');
      const rows=A.rows(doc).map(r=>light?{...r,previewOnly:true}:r);
      if(historyPromise===pending)historyRows=rows;
      return rows;
    }).catch(error=>{if(historyPromise===pending)historyPromise=null;throw error;});
    historyPromise=pending;
    return pending;
  }
  function readCompany(name){
    const versions=window.RadarData.manifest.company_history_buckets||{};
    const readArchive=async n=>{
      const canonical=A.canonical(n),matches=r=>A.canonical(r.company)===canonical;
      const keys=[...new Set(A.archiveNames(n).map(A.bucket))];
      if(historyRows&&!window.RadarData.manifest.history_search_version)return historyRows.filter(matches);
      if(keys.some(k=>!versions[k]))return (await readHistory()).filter(matches);
      const groups=await Promise.all(keys.map(key=>reuseRequest(companyRequests,key+':'+versions[key],()=>
        readIndexJSON('./data/companies/'+key+'.json?v='+encodeURIComponent(versions[key]),'企业记录暂时无法读取，请重试',20000).then(A.rows))));
      return A.orderHistory(groups.flat().filter(matches));
    };
    return readArchive(name).then(async own=>{
      // Never equate names. A replay, a changed ID, ambiguity, or an unavailable
      // peer shard leaves the selected company's original archive intact.
      const peer=own.length===1&&A.relatedReport(own[0]);
      if(!peer)return own;
      const other=await readArchive(peer.name).catch(()=>[]);
      if(other.length!==1||A.relatedReport(other[0])?.entity!==own[0].company_entity_id)return own;
      return A.orderHistory([...own,{...other[0],reader_related_to:own[0].company_entity_id}]);
    });
  }
  // The home manifest is deliberately partial. Share one in-flight upgrade
  // between tab taps; only the still-active route may install its result.
  let pendingDirectory;
  function completeDirectory(home){
    if(!pendingDirectory)pendingDirectory=readRadarManifest(async response=>{
      const bytes=await response.arrayBuffer();
      const manifest=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      if(!radarManifestOK(manifest))throw Error('暂时无法读取雷达目录');
      const day=manifest.today,source=manifest.daily_versions?.[day],snapshot=radarSnapshot(manifest,day,source);
      const error='暂时无法读取最新一期，请重试。';
      if(typeof source!=='string'||!/^[a-f0-9]{64}$/.test(source)||
         typeof snapshot!=='string'||!/^[a-f0-9]{64}$/.test(snapshot))throw Error(error);
      const same=await radarDigest(bytes)===home.manifest_sha256&&day===home.day&&
        source===home.source_version&&snapshot===home.snapshot_sha256;
      return {manifest,day,snapshot,same};
    }).then(async({manifest,day,snapshot,same})=>{
      // Even index-only updates invalidate the home projection. Fetch the
      // matching public release before switching, leaving the old pair intact.
      const error='暂时无法读取最新一期，请重试。';
      const daily=same?JSON.parse(home.daily_json):await readRadarJSON(
        './data/releases/'+day+'/'+snapshot+'.json',error,20000,{cache:'no-store'},async response=>{
          const bytes=await response.arrayBuffer();
          if(await radarDigest(bytes)!==snapshot)throw Error(error);
          return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
        });
      if(daily.date!==day||!Array.isArray(daily.targets))throw Error(error);
      return {manifest,daily,same,cacheKey:'day:'+day+':'+snapshot};
    }).catch(error=>{
      if(error.name==='TimeoutError')throw error;
      throw Error('暂时无法读取最新一期，请检查网络后重试。');
    }).finally(()=>{pendingDirectory=null;});
    return pendingDirectory;
  }
  function installDirectory(full){
    installRadarEdition(full.manifest,full.daily);
    dataRequests.set(full.cacheKey,Promise.resolve(full.daily));
    window.RadarData.home=null;
  }
  // The ordinary feed can show this page's verified, immutable day immediately.
  // Never cache that projection as a full directory. A change to either side
  // of the pair requires a new projection before any other route can use it.
  async function refreshToday(home,current,form){
    try{
      const full=await completeDirectory(home);
      if(!current()||window.RadarData.home!==home)return;
      installDirectory(full);
      if(!full.same){
        saveScreen();
        if(full.manifest.today!==home.day||Router.getQueryParams().v)renderPage();
        else filter(false);
      }
    }catch{
      if(!current()||window.RadarData.home!==home)return;
      if(!document.querySelector('[data-edition-retry]')){
        form.insertAdjacentHTML('afterend','<div class="radar-edition-note" role="status" data-edition-retry>正在显示已读取的 '+esc(home.day)+' 动态，更新暂不可用。 <button type="button" class="radar-text-link" data-retry-page>重试</button></div>');
      }
    }
  }
  const originalLoad=loadDailyData;
  loadDailyData=function(day,options={}){
    if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return Promise.reject(Error('日期格式不正确'));
    const p=params(),explicit=options.snapshot===false?'':(Router.getRoute()==='/today'&&p.date===day&&p.v),
      version=explicit||window.RadarData.manifest?.daily_versions?.[day];
    const project=data=>A.currentDaily(data,{snapshot:!!explicit,day,sourceVersion:options.sourceVersion??version});
    if(!version){
      if(window.RadarData.manifest?.daily_versions)return Promise.reject(Error(day+' 暂无已发布版本'));
      return reuseRequest(dataRequests,'day:'+day,()=>originalLoad(day)).then(project);
    }
    if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version))return Promise.reject(Error('版本链接不正确'));
    // Old shares retain their source version; public snapshots may omit metadata.
    const snapshot=window.RadarData.manifest?.snapshot_versions?.[day]?.[version]??version;
    if(typeof snapshot!=='string'||!/^[a-f0-9]{64}$/.test(snapshot))return Promise.reject(Error('版本链接不正确'));
    // Cache raw snapshots; current views and fixed shares derive separate copies.
    return reuseRequest(dataRequests,'day:'+day+':'+snapshot,()=>readRadarJSON('./data/releases/'+day+'/'+snapshot+'.json','该期内容暂时无法读取，请稍后重试',20000)).then(project);
  };
  const originalWeeklyLoad=loadWeeklyData,originalBriefingLoad=loadBriefingData;
  loadWeeklyData=week=>reuseRequest(dataRequests,'week:'+week,()=>originalWeeklyLoad(week));
  loadBriefingData=(type,id)=>reuseRequest(dataRequests,'brief:'+type+':'+id+':'+(params().original==='1'?'original':'latest:'+Math.floor(Date.now()/60000)),()=>originalBriefingLoad(type,id));
  function trackButton(name,profile){
    const label=profile===''?'历次报道':profile?'企业档案':'历次进展';
    return '<a class="radar-track" href="'+esc(profile||companyLink(name))+'" aria-label="查看'+esc(name)+label+'">'+label+'</a>';
  }
  function readingBadge(name){return window.RadarInterpretation?.badge(name,safeBack(location.hash.slice(1)||'/'))||'';}
  function originTitle(title){return title&&!A.roundup(title)?'<details class="radar-original-source"><summary>原文标题</summary><p>'+esc(title)+'</p></details>':'';}
  function extendCard(html,item,compact){
    const name=item._radarRawName||item.company_name||item.company||'';
    if(A.region(item)==='海外')html=html.replace(/全国标杆/g,'海外参考').replace(/🌐标杆/g,'🌐海外');
    if(compact){return html.replace(/onclick="Router.navigate\([^\n]*?\)"/,'role="link" tabindex="0" data-company-card="'+esc(name)+'"');}
    html=html.replace('class="scroll-margin ','class="scroll-margin radar-overview-card ');
    html=html.replace('<div class="flex flex-col items-end shrink-0">','<div class="radar-overview-score flex flex-col items-end shrink-0"><span class="radar-score-label">当期评分</span>');
    const facts=item.event_desc||item.reason||'',caption=timelineEventText({...item,title:facts}).headline;
    html=html.replace(/(<div class="mb-(?:2|3) text-\[14px\][^"]*border-l-\[3px\][^"]*">)[\s\S]*?<\/div>/,(_,start)=>start+(item._radarEscaped?caption:esc(caption))+'</div>');
    if(!item._radarDetails){
      if(facts.length>110)html=html.replace(/<div class="mb-3\.5 text-\[13px\] text-gray-600 leading-relaxed text-justify">([\s\S]*?)<\/div>/,
        '<details class="radar-overview-facts"><summary aria-label="展开'+esc(name)+'的完整事实"><span class="radar-overview-facts-text">$1</span><span class="radar-facts-expand">展开事实 ↓</span><span class="radar-facts-collapse">收起事实 ↑</span></summary></details>');
      const origin=originTitle(item.event_description||item.article_title||item.title||'');
      html=html.replace('<div class="flex items-center gap-2 mt-4',origin+'<div class="flex items-center gap-2 mt-4');
    }
    html=html.replace('<div class="flex flex-wrap gap-1.5 mb-3.5">','<div class="radar-event-tags flex flex-wrap gap-1.5 mb-3.5">');
    html=html.replace('rounded bg-[#F4F6FB] text-[#4A6495]','rounded radar-tag-sector bg-[#F4F6FB] text-[#4A6495]');
    html=html.replace(/(<span class="[^"]*">📰 [\s\S]*?<\/span>)/,'<div class="radar-source-row">$1'+trackButton(name)+readingBadge(name)+'</div>');
    html=html.replace('<div class="mb-3 ml-2 flex justify-between items-start"><div>','<div class="mb-3 ml-2 flex justify-between items-start"><div class="min-w-0 flex-1 pr-2">');
    if(!item._radarDetails)html=html.replace('<div class="radar-event-tags ',timingLine(item)+'<div class="radar-event-tags ');
    else if(Router.getRoute()==='/company')html=html.replace('<div class="flex items-center gap-2 mt-4',timingLine(item)+'<div class="flex items-center gap-2 mt-4');
    return html.replace(/(<div id="[^"]+"[^>]*>)/,'$1<span class="radar-event-anchor" id="'+A.anchor(item)+'" aria-hidden="true"></span>');
  }
  const card=renderCompanyCard,negative=renderNegativeCard;
  renderCompanyCard=function(item,index,compact){return extendCard(card.apply(this,arguments),item,compact);};
  renderNegativeCard=function(item,compact){return extendCard(negative.apply(this,arguments),item,compact);};
  // This live reader aid is outside the signed report. Count entries by
  // their first day in the public archive, never by incorporation or event date.
  function briefingDirectory(data,html){
    const {start_date:from,end_date:to,report_id:id,report_type:type}=data.summary||{};
    if(![from,to].every(t=>/^\d{4}-\d\d-\d\d$/.test(t))||from>to||data._briefingOriginal)return html;
    const m=window.RadarData.manifest, first=m.company_first_seen||{},keys=new Map();
    for(const [track,list] of [['杭州观察',data.hangzhou_top],['全国标杆',data.national_top]]){
      for(const r of list||[]){
        const raw=r.company_name||r.company, name=A.canonical(raw), seen=first[name]||first[r.company_canonical_name]||first[raw];
        const known=r.identity_status!=='ambiguous'&&!r.identity_conflict&&/^\d{4}-\d\d-\d\d$/.test(seen)&&seen<=to;
        const group=!known?'首见待核':seen<from?'持续跟踪':'本期首见';
        const href=known?companyLink(raw):routeLink('/today',{search:'all',q:raw,from,to});
        if(!keys.has(group))keys.set(group,[]);
        keys.get(group).push('<li><a href="'+esc(href)+'"><b>'+esc(raw)+'</b><small>'+track+(known?' · 首次收录 '+esc(seen):' · 查阅记录')+' ↗</small></a></li>');
      }
    }
    if(!keys.size)return html;
    const groups=['本期首见','持续跟踪',...(keys.has('首见待核')?['首见待核']:[])];
    const list=groups.map(k=>'<span>'+k+' <b>'+(keys.get(k)?.length||0)+'</b></span>').join('');
    const content=groups.map(k=>keys.has(k)?'<h4>'+k+'</h4><ul>'+keys.get(k).join('')+'</ul>':'').join('');
    const directory='<details class="rd-brief"><summary><b>入选企业</b>'+list+'</summary><p>按当前档案的首次收录日期分组。点击企业名查看历次进展。</p>'+content+
      '<a href="'+esc(routeLink('/today',{search:'all',from,to}))+'">浏览同期全部动态 →</a></details>';
    const start=html.indexOf('<div class="h-[2px] w-full bg-red-600');
    return start<0?directory+html:html.slice(0,start)+directory+html.slice(start);
  }
  function trackLinks(rows,heading,preview=false){
    if(!rows?.length)return '';
    return '<section class="rd-more" data-reader-track><h3>'+esc(readerCopy(heading))+'</h3><ul>'+rows.map(([day,title,view])=>{
      const {row,caption,href}=trackedReport(day,title,view);
      const fact=preview&&publicField(row?.event_desc)&&row.event_desc!==title?'<p>'+esc(readerCopy(row.event_desc))+'</p>':'';
      return '<li class="rd-entry"><a class="rd-fact" href="'+href+'">'+esc(readerCopy(caption))+'</a>'+fact+
        '<small>'+esc(day)+' 收录'+(row?.source?' · '+esc(readerCopy(row.source)):'')+(view==='watch'?'':' · 共同参与')+'</small></li>';
    }).join('')+'</ul></section>';
  }
  // The edition index stores titles rather than positions. Resolve an exact
  // title in its own edition and lens, even when the list has been re-sorted.
  const trackRows=(edition,view)=>(view==='watch'?edition?.radar_watch:edition?.targets)||[];
  const trackKey=title=>'event-track-'+generateSafeId(title).slice(5);
  // Some headlines shorten a retrospective list to "获…投资". Require
  // positive evidence of a list for this exact fund in the same source.
  function portfolioHeadline(row,edition=window.RadarData.manifest?.summary?.today?.fullEdition){
    const name=row?.company_name||row?.company,headline=row?.event_headline||'';
    if(!name||row._radarSnapshot||row.identity_conflict||row.identity_status==='ambiguous'||
        !headline.startsWith(name+'获')||!headline.endsWith('基金投资'))return '';
    const fund=headline.slice(name.length+1,-2),fact=row.event_desc||row.title||'';
    if(!fund||!fact.includes(name)||!fact.includes(fund))return '';
    const listed=text=>text.includes('列入'+fund+'已投的')||text.includes('列入'+fund+'的已投名单');
    if(!listed(fact)){
      const source=A.safeURL(row.link),day=row.day||row.date;
      if(!fact.includes('已获'+fund+'投资')||!source||!day)return '';
      const corroborated=[...(edition?.targets||[]),...(edition?.radar_watch||[])].some(r=>
        (r.day||r.date||edition?.date)===day&&A.safeURL(r.link)===source&&listed(r.event_desc||''));
      if(!corroborated)return '';
    }
    return name+'列入'+fund+'已投企业名单';
  }
  function trackedReport(day,title,view){
    const m=window.RadarData.manifest,edition=m.today===day&&m.summary?.today?.fullEdition;
    const matches=trackRows(edition,view).filter(r=>r.event_headline===title);
    const row=matches.length===1?matches[0]:null;
    const target=row?A.anchor(row):trackKey(title);
    return {row,caption:portfolioHeadline(row)||title,href:esc(routeLink('/',{date:day,view,target}))};
  }
  function watchDirectory(m,excluded=new Set()){
    const days=Object.entries(m.reader_tracks||{}).flatMap(([name,rows])=>rows.filter(x=>x[2]==='watch').map(([day,title])=>[day,title,name]));
    if(!days.length)return '';
    days.sort((a,b)=>b[0].localeCompare(a[0]));
    const seen=new Set();
    const recent=days.filter(([, ,name])=>{const k=A.canonical(name);if(seen.has(k)||excluded.has(k))return false;seen.add(k);return true;});
    if(!recent.length)return '';
    return '<section class="rd-more" data-reader-track><h3>其他企业近况</h3><ul>'+recent.map(([day,title,name])=>{
      const {href,caption}=trackedReport(day,title,'watch');
      return '<li class="rd-entry"><div><a class="rd-name" href="'+esc(companyLink(name))+'">'+esc(readerCopy(name))+'</a><span>'+esc(day)+'</span></div>'+
      '<a class="rd-fact" href="'+href+'">'+esc(readerCopy(caption))+'</a></li>';
    }).join('')+'</ul></section>';
  }
  // One reading guide per original event. Group aliases only where the daily
  // issue or history already links them. This does not alter the source rows.
  // Make the exact same fact available to the calendar, stream and home.
  // Its identity, dates and underlying source are still those of the parent.
  function marketFeature(row,name){
    if(!name||row.identity_conflict||row.identity_status==='ambiguous'||!A.safeURL(row.link))return null;
    for(const part of Array.isArray(row.additional)?row.additional:[]){
      if(!publicField(part?.fact)||!part.fact.includes(name)||!/合作|进入.+市场/.test(part.title||''))continue;
      const abroad=part.fact.match(/已与一家([^，。]+)达成合作，产品进入([^。]{3,38})等市场。/);
      if(!abroad)continue;
      const places=abroad[2].split('、');
      if(places.length<2||places.some(x=>!x||x.length>8))continue;
      const where=places.length<=4&&abroad[2].length<=15?places.slice(0,-1).join('、')+'和'+places.at(-1):places.slice(0,2).join('、')+'等市场';
      const diagnostics=/肿瘤诊断/.test(abroad[1])&&/日常检测|日常诊疗/.test(part.insight||'');
      return {title:name+'产品进入'+where,why:diagnostics?'与'+abroad[1]+'合作，下一步看医院能否常规使用。':'与'+abroad[1]+'达成合作。',part};
    }
    return null;
  }
  function readerIndex(records,day,edition){
    const index=new Map(),groups=new Map();
    const nameOf=r=>String(r.company_name||r.company||'');
    for(const r of records){
      const name=nameOf(r),conflict=r.identity_conflict||r.identity_status==='ambiguous';
      const key=conflict||!name?r:r.reading_group||r.company_entity_id||(r._radarSnapshot?name:A.canonical(name));
      if(!groups.has(key))groups.set(key,[]);
      groups.get(key).push(r);
    }
    for(const group of groups.values()){
      const status=r=>r._radarSnapshot?'':A.discovery(r,day);
      const follow=group.some(r=>r.follow===true||r.prior?.some(h=>h.day<day)||status(r)==='follow');
      const first=!follow&&group.some(r=>r.follow===false||status(r)==='first');
      const aliases=group.map(nameOf).filter(n=>n.length>=2).sort((a,b)=>a.length-b.length);
      for(const r of group){
        const raw=nameOf(r),desc=String(r.event_desc||r.reason||'');
        let headline=r.event_headline||desc||r.title||r.article_title||raw;
        const explicit=headline.match(/^(.{2,16}?)(?=完成|发布|推出|获批|宣布|入选|连续完成|披露|签署|获得)/)?.[1];
        let name=aliases.find(n=>raw.includes(n))||raw;
        if(explicit&&raw.startsWith(explicit)&&explicit.length<name.length)name=explicit;
        name=name.replace(/^(.{4,}?)(?:科技)?(?:股份)?有限公司$/,'$1');
        const abbreviated=name.match(/^(.{4,})磁悬浮技术$/)?.[1];
        if(abbreviated&&desc.includes('磁悬浮分子泵')&&(headline.startsWith(abbreviated+'完成')||r.insight?.includes(abbreviated.slice(-2)+'拟')))name=abbreviated;
        if(raw&&headline.startsWith(raw))headline=name+headline.slice(raw.length);
        const reference=['product','research_team','institution','university','person','project'].includes(r.subject_type)||
          ['标杆','回顾'].includes(r.event_type)||r.event_signal==='context'||
          !!raw&&headline.includes('产品'+raw.replace(/[“”「」]/g,''));
        const blocked=!raw||r.identity_conflict||r.identity_status==='ambiguous'||r.kind==='risk'||r.lens==='watch';
        const selected=!r._radarSnapshot&&['first','follow','reference','background'].includes(r.lane)&&r.lane;
        const lane=blocked?'':selected==='background'?'':reference?'reference':selected==='first'&&follow?'follow':selected||(follow?'follow':first?'first':'');
        const prev=lane==='follow'&&group.flatMap(x=>x.prior||[]).filter(h=>h.title&&/^\d{4}-\d{2}-\d{2}$/.test(h.day)&&h.day<day)
          .sort((a,b)=>b.day.localeCompare(a.day))[0];
        const differentBusiness=prev&&/速卖通|直采供应商|电商/.test(prev.title)&&/音乐创作|音乐生成/.test(desc);
        // Only compare milestones on the same product line.
        const related=prev&&[...new Set((headline+' '+desc).match(/[A-Za-z][A-Za-z0-9.-]{3,}|[\u4e00-\u9fff]{2,}/g)||[])]
          .some(word=>word!==name&&word!==raw&&Array.from(word).some((_,i)=>{
            const term=word.slice(i,i+3);
            return term.length===3&&!name.includes(term)&&!/有限公司|有限公|限公司|股份有|人民币|科技有|近日宣/.test(term)&&prev.title.includes(term);
          }));
        const before=related&&!differentBusiness?(day.slice(0,4)!==prev.day.slice(0,4)?prev.day.slice(0,4)+'年':'')+
          Number(prev.day.slice(5,7))+'月'+Number(prev.day.slice(8))+'日 · '+prev.title:'';
        // Use only the selected event for its reading note and deep link.
        const text=headline+'。'+desc;
        const insight=readableInsight(r.insight)?r.insight:'';
        let why='',evidence='',lead=false,reason='';
        const angle=text+'。'+insight;
        let sector=angle.match(/(?:磁悬浮分子泵|角色机器人|灵巧手|机器人技能|基因检测|四维重建|推理芯片|智能体数据库|微短剧|非遗数字化|机器人训练|AI教育|新能源汽车|固态电池|视频生成|脑机接口)/)?.[0]||A.sectors(r)[0]||'';
        if(/待分类|未分类|其他|未知|未明确/.test(sector))sector='';
        if(/非遗|越窑青瓷/.test(text))sector='非遗数字化';
        if(/汽车/.test(name)&&/车型|万辆/.test(angle))sector='汽车制造';
        if(/音乐创作智能体/.test(desc))sector='音乐生成';
        if(/DRAM/.test(headline))sector='存储芯片';
        if(/AI译配/.test(headline))sector='视频译配';
        if(/强化训练/.test(insight)&&/集群/.test(desc))sector='训练芯片';
        if(r.event_type==='融资'){
          const amount=desc.match(/完成([^。，]{2,22})融资/)?.[1];
          if(amount&&headline.startsWith(name+'完成')&&headline.endsWith('融资'))headline=name+'完成'+amount.replace(/人民币/,'')+'融资';
          headline=headline.replace(/融资拟/,'融资，拟').replace(/([亿万]元)([A-F]\+?轮)/,'$1 $2');
          if(/分子泵/.test(desc)&&/新厂/.test(desc)&&/批量交付/.test(desc)&&/售后/.test(desc)){
            headline=headline.split('，拟')[0];
            const led=desc.match(/由([^，。]{2,14})领投/);
            if(led&&amount)headline=name+led[1]+'领投'+amount.replace(/人民币/,'').replace(/元([A-F])/,'元 $1').replace(/([A-F]\+?)轮/,'$1 轮')+'融资';
            why='拟扩充分子泵产能，配套售后服务，支持批量交付。';
            reason='批量交付';
          }
          else if(/研发/.test(desc)&&/全球市场/.test(desc)&&/角色机器人/.test(desc)){
            const brand=desc.match(/品牌([A-Za-z0-9.-]+)所属公司/)?.[1];
            const investor=desc.match(/，由([^。]{2,10})独家投资。/)?.[1];
            if(investor&&amount)headline=name+investor+'独投'+amount.replace(/人民币/,'')+'融资';
            else if(investor)headline+='，'+investor+'独家投资';
            why='资金拟用于'+(brand?' '+brand+' ':'角色机器人')+'研发和海外市场拓展。';
          }else if(/产品交付/.test(desc)&&/生产工厂建设/.test(desc)&&/微型人形机器人/.test(desc)){
            sector='微型人形机器人';
            headline=headline.replace('Pre-A轮',' Pre-A 轮');
            const backers=desc.match(/投资方为([^，。]{2,24})，/);
            why=(backers?backers[1]+'参投。':'')+'资金拟用于建厂和产品交付，产线投用时间仍是关键。';
            reason='建厂和产品交付';
          }else if(/芯片量产/.test(desc)&&/存储供应商/.test(desc)){
            sector='推理芯片';
            const chip=desc.match(/计划推进(“[^”]+”)[^。]{0,18}芯片量产/);
            why=chip?'存储供应商参与领投，拟推进'+chip[1]+'系列推理芯片量产。':'存储供应商参与领投，计划推进推理芯片量产。';
            if(chip&&/核心团队此前已有三代近存计算芯片量产经历/.test(desc)){
              why='存储供应商参与领投。团队已有三代近存芯片量产经验，拟量产'+chip[1]+'系列。';
              reason='三代近存芯片量产经验';
            }
          }else evidence=desc.match(/资金(?:将|拟|主要)[^。]{4,60}。/)?.[0]||'';
        }
        if(/入选/.test(headline)){
          const only=desc.match(/是([\u4e00-\u9fa5]{2,6}[区县市])本次唯一获评企业。/)?.[1];
          if(only)headline=headline.replace(/名单$/,'')+'，'+only+'仅此一家';
        }
        const assay=insight.match(/公司用于([^。]{2,20}检测)的试剂盒和分析软件已于(\d{4})年获批，可用([^。]{1,5})样本开展检测/);
        if(assay&&/医疗服务价格项目/.test(desc)&&/医院开单/.test(insight)&&/各地项目对应的产品尚未披露/.test(insight)){
          lead=true;
          sector=assay[1].endsWith('基因检测')?'基因检测':assay[1];
          headline=name+'相关检测收费项目在多地落地';
          evidence=assay[1]+'产品已于'+assay[2]+'年获批，多地陆续推出相关医疗服务价格项目。';
          why='各地尚未披露收费项目是否覆盖这款'+assay[1]+'产品。';
        }else if(/合作开发|共同开发/.test(headline+' '+desc)&&/数字化采集/.test(desc)&&/纹样/.test(desc)){
          const partner=group.find(x=>x.link&&x.link===r.link&&/部分项目实现第三方品牌授权应用/.test(x.event_desc));
          const pattern=desc.match(/与(.{2,9})共同开发[^。]*雨伞。[^。]*从([^。]*?)作品[^。]*提取釉色、纹样/);
          if(pattern&&pattern[2].includes('越窑青瓷')){
            headline=name+'与'+pattern[1]+'合作开发越窑青瓷主题伞';
            reason='伞面设计';
          }
          const count=partner?.event_desc.match(/非遗项目([一二三四五六七八九十百千万零两0-9]+余?项)/);
          why=count&&pattern?'数字采集的青瓷纹样用在了伞面上。已采集'+count[1]+'非遗，部分项目已授权给品牌。':
            partner?'数字化采集的非遗纹样用在了伞面上，部分项目已授权给其他品牌。':'品牌可将数字化采集的纹样直接用于产品设计。';
        }else if(/披露/.test(headline)&&/带宽设计值/.test(desc)&&/实测/.test(insight)){
          const bandwidth=desc.match(/带宽设计值分别为([0-9]+TB\/s)和([0-9]+TB\/s)/);
          if(bandwidth)why=bandwidth[1]+' 和 '+bandwidth[2]+' 均为设计值，推理提速幅度仍要看实测。';
        }else if(/灵巧手/.test(text)&&/同款硬件/.test(insight)&&/控制程序/.test(insight)){
          why='若能在同款硬件上复现，开发者就能少写一套控制程序。';
        }else if(/机器人技能/.test(text)&&/复用已有的操作模型/.test(insight)&&/技能编排/.test(insight)){
          why='开发者可复用操作模型，把任务拆解和技能编排交给平台。';
        }else if(/青瓷拉坯/.test(desc)&&/切换视角/.test(desc)&&/固定机位/.test(insight)){
          if(/多台相机/.test(desc))headline=name+'用多台相机记录青瓷拉坯';
          why='学拉坯时可以暂停、换角度，看清师傅的手势。';
        }else if(/非遗知识图谱/.test(desc)&&/衍生设计/.test(desc)){
          if(/人工与AI协同标注/.test(desc))headline=name+'人机协作构建非遗知识图谱';
          why='把纹样与材料、工序关联起来，方便设计师开发衍生品。';
        }else if(/推进浙江非遗数字平台建设/.test(headline)&&/正联合/.test(desc)){
          headline=name+'参与浙江非遗数字平台建设';
          if(/浙江省文化广电和旅游厅/.test(desc))why='与省文化广电和旅游厅等单位共同推进。';
        }else if(/海外微短剧热榜/.test(text)&&/审校内容/.test(insight)){
          why='进入更多市场，还要看内容能否适应当地的文化习惯。';
        }else if(/音乐创作智能体/.test(desc)&&/联合首发/.test(desc)&&/音乐可视化/.test(desc)){
          const product=desc.match(/音乐创作智能体([^，。]{2,18})近期联合首发([^。]+)。/);
          if(product&&product[2].startsWith(name))headline=name+' '+product[2].slice(name.length)+' 由 '+product[1]+' 联合首发';
          if(/省去把音频导到另一款工具/.test(insight))why=product?product[1]+' 还上线了音乐可视化功能，创作者可直接为音乐配上短视频。':'音乐可视化功能让创作者能直接为音乐配上短视频。';
        }else if(/仿真成功率/.test(headline)&&/自动评分的仿真任务/.test(insight)){
          why='开发者可把演示视频转为自动评分的仿真任务，减少手工搭建场景的工作。';
        }else if(/业务量达饱和/.test(headline)&&/强化训练占集群负载的近三分之二/.test(insight)){
          why='强化训练约占集群负载的三分之二，这批芯片已经在生产环境中承担训练任务。';
        }else if(/部分病例/.test(insight)&&/效果能维持多久/.test(insight)){
          why='这是公司披露的部分病例。效果能维持多久、对日常用眼帮助多大，仍需观察。';
        }else if(/固态电池/.test(text)&&/未将这两笔投资对应到同一融资轮次|无法据此确定两只基金是否参与同一轮融资/.test(desc)){
          why='省市两级基金均已投资，是否属于同一轮融资尚不清楚。';
        }else if(/设计值/.test(text)&&/实测/.test(insight)){
          why='先看实测带宽能否接近设计值，再判断对推理速度的影响。';
        }else if(/开发阶段/.test(insight)&&/大规模上线/.test(insight)&&/提升约10倍/.test(desc)){
          why='开发阶段生成速度提升约 10 倍，大规模上线后的表现仍待观察。';
        }
        if(!why&&/智能体数据库/.test(desc)&&/生产场景中运行/.test(desc)){
          why='据公司介绍，这套架构已用于个人 AI 助手等线上产品。';
        }
        if(!why&&/内部测试/.test(headline)&&/以10月版为基准/.test(desc)){
          const range=desc.match(/解决率从[^。%]*?([0-9.]+%)升至[^。%]*?([0-9.]+%)/);
          if(range)why='同一套算子测试中，上一版为 '+range[1]+'。这一结果仅适用于该项内部测试。';
        }
        const cost=insight.match(/(前[一二三四]季度)研发开支[^。]*?按同期交付量分摊的单车研发开支却从(约?[\d.]+元)降至([\d.]+元)/);
        if(cost&&/交付/.test(headline))why=cost[1]+'按交付量分摊，单车研发开支从'+cost[2]+'降至'+cost[3]+'。';
        const training=desc.match(/由([^，。]{1,10}张国产卡)组成的集群上完成了预训练和后训练。([^，。]{2,6})称，这轮训练的有效训练时长占比([^。]+)。/);
        if(training&&/运维和客服/.test(headline))why='模型用'+training[1]+'训练。'+training[2]+'称，有效训练时长占比'+training[3]+'。';
        const scope=desc.match(/累计运营([^，。]+个YouTube频道)，频道累计收益([^。]+)。/);
        if(scope)why='据报道，累计运营'+scope[1]+'，频道累计收益'+scope[2]+'。';
        if(/单器件测试/.test(desc)&&/大规模阵列的可靠性尚未得到验证/.test(desc))why=desc.slice(desc.indexOf('单器件测试'));
        if(!why&&evidence)why=evidence;
        if(!why&&insight&&insight!==desc&&insight!==headline&&!/入选.+仅此一家/.test(headline)){
          const sentence=insight.match(/^([^。！？]{8,50}。)(?!但|不过|仍|尚|然而|实际|该结果|这一数据)/)?.[1];
          if(sentence&&!desc.includes(sentence)&&!headline.includes(sentence.slice(0,-1)))why=sentence;
        }
        const feature=blocked?null:marketFeature(r,name);
        if(feature){headline=feature.title;why=feature.why;lead=true;reason='';sector=/肿瘤诊断/.test(why)&&/基因检测|尿液检测/.test(angle)?'基因检测':sector;}
        // Keep emphasis inside the claim it qualifies. Never show it on its own.
        if(!reason||!why.includes(reason))reason='';
        // Keep the edition intact. A compact label navigates to the specific
        // event only when the complete claim is in its own source paragraph.
        let short='';
        if(/青瓷拉坯/.test(desc)&&/多台相机/.test(desc))short='拉坯采集';
        if(/非遗知识图谱/.test(headline)&&/协同标注/.test(desc))short='知识图谱';
        if(/浙江非遗数字平台建设/.test(headline+desc))short='省级平台';
        if(/带宽设计值/.test(headline))short='芯片带宽设计值';
        index.set(A.anchor(r),{lane,feature,name:readerCopy(name),sector:publicField(sector)?sector:'',
          headline:readerCopy(headline),short,why:readerCopy(why||evidence),lead,reason,before:readerCopy(before)});
      }
    }
    return index;
  }
  function coverTarget(data){
    const edition=data.summary?.today?.fullEdition;
    return edition&&!data.dailyLoadError?editionDigest(data,edition,data.today,'target'):'';
  }
  function coverLead(data){
    const edition=data.summary?.today?.fullEdition;
    return edition&&!data.dailyLoadError?editionDigest(data,edition,data.today,true):'';
  }
  function editionDigest(data,edition,day,leadOnly=false,target=params().target){
    const guide=readerIndex(edition.targets||[],day,edition);
    const note=p=>guide.get(A.anchor(p.row))||{};
    const d=A.digest(edition.targets||[],edition.negatives||[],day);
    const tracked=A.digest(edition.radar_watch||[],[],day).all;
    const company=r=>r.company_name||r.company||'相关企业';
    // Keep the evidence row, including its own link, partners and anchor. The
    // unit readers browse is a company in this edition, even after an addition.
    const all=[...d.all,...tracked].map((p,i)=>({...p,
      local:p.conflict||p.row.geography?.geography_status==='conflict'?p.local:
        p.local==='subject'||p.local==='link'?p.local:p.row.hz_focus?.area||p.local,
      subject:p.conflict?'conflict:'+i:'subject:'+(p.row.reading_group||p.entity)}));
    function bySubject(items){
      const groups=new Map();
      for(const item of items){
        if(!groups.has(item.subject))groups.set(item.subject,[]);
        groups.get(item.subject).push(item);
      }
      return [...groups.values()];
    }
    for(const group of bySubject(all)){
      const stage=group.some(p=>p.row.follow===true||p.stage==='follow'||p.row.prior?.some(h=>h.day<day))?'follow':
        group.some(p=>p.row.follow===false||p.stage==='first')?'first':'unknown';
      group.forEach(p=>{p.stage=p.conflict?'unknown':stage;});
    }
    const news=all.slice(0,d.all.length);
    const capital=p=>[p.row,...(p.row.additional||[])].some(r=>/融资|IPO|上市/i.test(r.capital||r.event_type||''));
    const entries={picks:news,subjects:all,watch:all.slice(news.length),local:all.filter(p=>p.local),
      first:news.filter(p=>note(p).lane==='first'),follow:news.filter(p=>note(p).lane==='follow'),reference:news.filter(p=>note(p).lane==='reference'),unknown:all.filter(p=>p.stage==='unknown'),
      recent:news.filter(p=>p.timing.kind==='recent'),capital:news.filter(capital)};
    // Give distinct local discoveries space before repeating one source list.
    // No quotas: every company and every event remains directly readable.
    const place=p=>({subject:0,link:1,hint:2})[p.local]??3;
    const tier=p=>p.row.lens==='watch'?3:p.timing.kind==='history'?2:p.local?0:1;
    const order=(a,b)=>tier(a)-tier(b)||place(a)-place(b)||
      Number(b.stage==='first')-Number(a.stage==='first')||
      Number(b.timing.kind==='recent')-Number(a.timing.kind==='recent')||
      Number(b.row.event_signal==='major')-Number(a.row.event_signal==='major')||Number(!!a.row.reading_group)-Number(!!b.row.reading_group);
    function layout(items){
      const seen=new Map();
      return bySubject([...items].sort(order)).map(group=>{
        const lead=group[0],article=lead.article,n=seen.get(article)||0;
        seen.set(article,n+1);
        return {group,lead,n};
      }).sort((a,b)=>tier(a.lead)-tier(b.lead)||a.n-b.n||order(a.lead,b.lead));
    }
    const past=day!==data.today;
    const url=view=>routeLink('/',{...(past?{date:day}:{}),...(view==='picks'?{}:{view})});
    const view=params().view||'picks';
    const titles={edition:'完整日报',local:'杭州相关报道',subjects:'按主体浏览',first:'新发现',follow:'持续关注',
      recent:'近期进展',capital:'融资与上市',watch:'企业近况',risk:'风险提示',unknown:'其他动态'};
    const active=target?(entries.watch.some(p=>A.anchor(p.row)===target)?'watch':'edition'):
      Object.hasOwn(titles,view)?view:'picks';
    const label=r=>portfolioHeadline(r,edition)||r.event_headline||r.event_desc||r.reason||r.title||r.article_title||company(r);
    const companyAnchor=n=>profileLink({company:n},n,true);
    const go=r=>esc(r.lens==='watch'?companyLink(company(r)):eventLink({...r,date:day}));
    const monthDay=t=>/^\d{4}-\d\d-\d\d$/.test(t)?(t.slice(0,4)!==shanghaiDay().slice(0,4)?t.slice(0,4)+'年':'')+Number(t.slice(5,7))+'月'+Number(t.slice(8))+'日':'';
    const mast=title=>'<div class="rd-byline"><h2>'+esc(readerCopy(title))+'</h2><a href="'+esc(routeLink('/calendar',{month:day.slice(0,7)}))+'" aria-label="按日期浏览，当前为'+esc(day)+'"><time datetime="'+esc(day)+'">'+esc(monthDay(day))+'</time>  ›</a></div>';
    const sourceLink=r=>{
      const link=A.safeURL(r.link),date=A.eventTiming(r,day).published,published=date&&monthDay(date);
      const origin=link?'<a href="'+esc(link)+'"'+(r.article_title?' title="'+esc(r.article_title)+'"':'')+' target="_blank" rel="noopener noreferrer" aria-label="阅读'+esc(r.source||'报道')+'原文">'+esc(r.source||'原文')+' ↗</a>':esc(r.source);
      return origin+(published?(origin?' · ':'')+'<time datetime="'+esc(date)+'">'+esc(published)+'</time>'+(active==='picks'?'报道':''):'');
    };
    const risks=d.risks.length?'<aside class="rd-risk"><h3>风险提示</h3><ul>'+d.risks.map(r=>{
      const name=company(r),headline=readerCopy(label(r)),profile=profileHref(r);
      if(!profile)return '<li><a href="'+go(r)+'">'+esc(headline.includes(name)?headline:name+'｜'+headline)+'</a></li>';
      return '<li>'+profileLink(r,name,false,profile)+'<a href="'+go(r)+'">'+esc(headline)+'</a></li>';
    }).join('')+'</ul></aside>':'';
    const intro=past?'':editionNotice(data);
    const empty='<p class="rd-empty">这一期没有相应的企业动态。</p>';
    // Only use an editorial choice tied to a specific part of this exact issue.
    // The edition stays readable when optional context is absent.
    function chosen(){
      const today=data.summary?.today;
      const context=edition.reader_context||(!past&&today?.fullEdition===edition&&today?.reviewed_focus?
        {schema:'radar-reading.v1',focus:today.reviewed_focus,focus_status:today.focus_status}:null),choices=new Map();
      if(context?.schema!=='radar-reading.v1'||!['reviewed','partial'].includes(context.focus_status))return choices;
      for(const f of Array.isArray(context.focus)?context.focus:[]){
        const p=news.find(x=>x.row.id&&x.row.id===f?.card_id);
        if(!p||!Number.isInteger(f.part)||f.part<0||choices.has(p.subject))continue;
        const part=f.part?p.row.additional?.[f.part-1]:p.row;
        if(!part||!f.change||f.change!==(part.event_headline||part.title)||f.basis!==part.insight||!readableInsight(f.basis))continue;
        const known=new Set([p.row.link,...(part.analysis_sources||[]).map(s=>s.link)].map(link=>A.safeURL(link)).filter(Boolean));
        if(!Array.isArray(f.sources)||!f.sources.length||!f.sources.every(s=>known.has(A.safeURL(s?.link))))continue;
        choices.set(p.subject,{...f,p,rank:choices.size});
      }
      return choices;
    }
    function highlights(){
      const choices=chosen();
      // Rank distinct reports, never infer a registered location from a company name.
      const priority=p=>{
        const r=p.row,title=label(r);
        if(choices.get(p.subject)?.p===p)return choices.get(p.subject).rank-1000;
        if(note(p).lead)return -2;
        // Lead with concrete operating milestones. A disclosed plan is
        // distinct from deliveries or production already achieved.
        const fact=r.event_desc||'';
        if(/融资/.test(r.event_type)&&/新厂|产线/.test(fact)&&/批量交付/.test(fact))return -.9;
        if(/融资/.test(r.event_type)&&/参与领投|联合领投/.test(fact)&&/量产经历/.test(fact))return -.8;
        if(/融资/.test(r.event_type)&&/工厂建设/.test(fact)&&/交付/.test(fact))return -.6;
        if(/合作开发|共同开发/.test(title)&&/数字化采集/.test(fact))return .5;

        if(p.local&&/入选|获批|中标|投产/.test(title))return 0;
        if(/融资/.test(r.event_type)&&/完成|获得|获投/.test(title)&&(/^杭州/.test(company(r))||p.local))return 1;
        if(r.event_type==='技术'&&p.row.prior?.length&&/开源|发布|推出|开放/.test(title))return /开源/.test(title)?1.5:2;
        if(p.local&&/交付|量产|合作|销售/.test(title))return 3;
        if(p.local)return 4;
        return capital(p)?5:6;
      };
      const main=[],follow=[],references=[],other=[],watch=[];
      const enabled=news.some(p=>note(p).lane||p.row.lane);
      const ranked=[...news].sort((a,b)=>priority(a)-priority(b)||order(a,b));
      const articles=new Set();
      for(const group of bySubject(ranked)){
        const p=group.find(q=>note(q).lane==='first'||note(q).lane==='follow')||group[0];
        const lane=note(p).lane;
        const item={p,group,choice:choices.get(p.subject)?.p===p?choices.get(p.subject):null};
        if(lane==='first')main.push(item);
        else if(lane==='follow')follow.push(item);
        else if(lane==='reference')references.push(item);
        else if(enabled)other.push(item);
        else if(!p.conflict&&(d.retrospective||!['plan','history'].includes(p.timing.kind))&&!articles.has(p.article)){
          main.push(item);articles.add(p.article);
        }else other.push(item);
      }
      // A watch entry stays a separate event with its own source and time.
      // Attach it only to a matching, unambiguous reading identity.
      const stories=[...main,...follow,...references,...other];
      const lookup=new Map(stories.map(item=>[item.p.subject,item]));
      for(const group of bySubject(entries.watch)){
        const owner=lookup.get(group[0].subject);
        if(owner&&!group[0].conflict)owner.group.push(...group);
        else watch.push({p:group[0],group});
      }
      // A portfolio retrospective is one report with several distinct subjects.
      // Do not deduplicate companies by title or present the list as new deals.
      function attachPortfolio(item,fund,matching){
        item.portfolio={fund,others:matching.map(x=>x.p)};
        for(const x of matching){item.group.push(x.p);watch.splice(watch.indexOf(x),1);}
      }
      // A list can be background context. Validate the full membership against
      // the original cards before moving anything out of the watch section.
      const lists=edition.reader_context?.portfolios??data.reader_portfolios?.[day]??
        (!past&&data.summary?.today?.fullEdition===edition?data.summary.today.portfolios:null);
      for(const list of Array.isArray(lists)?lists:[]){
        if(list?.kind!=='portfolio'||!list.id||!publicField(list.fund)||list.collected_date!==day||
            !Array.isArray(list.members)||list.members.length<2)continue;
        const url=A.safeURL(list.link),members=list.members;
        if(!url||new Set(members.map(m=>m?.card_id)).size!==members.length)continue;
        const find=(m,items)=>items.find(({p,portfolio})=>{
          const r=p.row;
          return !portfolio&&!p.conflict&&m?.card_id&&m.card_id===r.id&&m.lens===r.lens&&
            m.company===company(r)&&r.portfolio?.id===list.id&&r.portfolio.fund===list.fund&&
            A.safeURL(r.link)===url&&(!list.published_date||r.published_date===list.published_date);
        });
        const leads=members.filter(m=>m?.lens==='news');
        if(leads.length!==1)continue;
        const item=find(leads[0],stories);
        const matching=members.filter(m=>m?.lens==='watch').map(m=>find(m,watch));
        if(!item||matching.length!==members.length-1||!matching.every(x=>x?.group.length===1))continue;
        attachPortfolio(item,list.fund,matching);
      }
      // Older editions lack explicit membership and require same-source evidence.
      for(const item of follow){
        const row=item.p.row,href=A.safeURL(row.link);
        if(row.portfolio||item.portfolio)continue;
        const fund=row.event_desc?.match(/也列入([^。，]+基金)的已投名单/)?.[1];
        if(!fund||!href||item.p.conflict)continue;
        const matching=watch.filter(x=>!x.p.row.portfolio&&!x.p.conflict&&x.group.length===1&&A.safeURL(x.p.row.link)===href&&
          x.p.row.event_headline?.endsWith('获'+fund+'投资')&&x.p.row.event_desc?.includes(fund));
        if(matching.length<2)continue;
        attachPortfolio(item,fund,matching);
      }
      return {main,follow,references,other,watch};
    }
    function introduction({p,group,choice}){
      const feature=note(p).feature;
      if(!feature||p.conflict||(choice&&(!choice.part||p.row.additional?.[choice.part-1]!==feature.part)))return null;
      return feature;
    }
    if(leadOnly){
      const {main,follow,references,other}=highlights(),list=[...main,...follow,...references,...other],first=list[0];
      if(leadOnly==='order')return list.map(({p})=>A.anchor(p.row));
      if(leadOnly==='target')return first?A.anchor(first.p.row):'';
      return first?(first.choice?.change||introduction(first)?.title||note(first.p).headline||label(first.p.row)):'';
    }
    function cover({main,follow,references,other,watch}){
      const chosenBySubject=chosen();
      // These glyphs distinguish sections. They are not controls or quality marks.
      const icons={
        first:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="M12 12 20 4"/>',
        follow:'<path d="M3 12h5l3-8 4 16 2-8h4"/>',
        reference:'<path d="M3 7l9-4 9 4-9 4zM3 12l9 4 9-4M3 17l9 4 9-4"/>',
        watch:'<path d="M4 6h16M4 12h16M4 18h10"/>'
      };
      function heading(key,title,date='',size=''){
        return '<header class="rd-section-head"><h2><svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true">'+icons[key]+'</svg>'+esc(readerCopy(title))+(size?'<span class="rd-size">'+esc(size)+'</span>':'')+'</h2>'+date+'</header>';
      }
      function subjectIcon(sector){
        const shape=[
          [/基因|生命|医|脑机/,'M5 3c0 12 14 6 14 18M19 3c0 12-14 6-14 18M6 6h12M6 18h12M9 9h6M9 15h6'],
          [/非遗|文创|艺术/,'M4 18l2 2h14v-5H7M6 20 19 7l-4-4L4 18M4 18V4h5v7'],
          [/机器人|灵巧手/,'M12 3v4M9 3h6M3 12H1m22 0h-2M7 7h10a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-7a3 3 0 0 1 3-3ZM9 12v2m6-2v2'],
          [/芯片|算力|半导体|集成电路/,'M5 5h14v14H5zM9 9h6v6H9zM9 2v3m6-3v3M9 19v3m6-3v3M2 9h3m-3 6h3m14-6h3m-3 6h3'],
          [/制造|分子泵|设备/,'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10M7 5l9 5'],
          [/电池|能源/,'M14 2 4 14h7l-1 8 10-13h-8z'],
          [/视频|短剧/,'M3 5h18v14H3zM10 9l5 3-5 3z'],
          [/音乐/,'M9 17V5l12-2v12M9 17a3 3 0 1 1-3-3h3m12 1a3 3 0 1 1-3-3h3']
        ].find(([re])=>re.test(sector));
        return shape?'<svg class="rd-sign" width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="'+shape[1]+'"/></svg>':'';
      }
      function story({p,group,choice,portfolio},mode=''){
        const r=p.row,raw=company(r),g=note(p),name=g.name||readerCopy(raw);
        const profile=p.conflict?'':profileHref(r);
        const lead=introduction({p,group,choice});
        const concise=choice&&!choice.part&&g.why&&(g.reason||r.event_type==='融资');
        const title=readerCopy(lead?.title||(concise?g.headline:choice?.change)||g.headline||label(r));
        const strip=t=>{
          const prefix=t.startsWith(raw)?raw:t.startsWith(name)?name:'';
          const rest=t.slice(prefix.length).trim();
          return rest&&!/^[（(]|^(?:科技|股份|有限)公司|^科技(?!类|成果)/.test(rest)?rest:t;
        };
        let action=title.startsWith('回顾｜'+name)?'回顾｜'+strip(title.slice(3)):strip(title);
        if(mode==='watch'&&!title.includes(name))action=title;
        if(p.timing.kind==='plan'&&!/计划|拟|预计/.test(title))action='计划｜'+action;
        if(p.timing.kind==='history'&&!/^回顾/.test(title))action='回顾｜'+action;
        const sector=g.sector&&g.sector!==name?'<span class="rd-specialty">'+esc(g.sector)+'</span>':'';
        const submitted=edition.reader_context?.focus||(!past&&data.summary?.today?.reviewed_focus);
        const stale=!choice&&Array.isArray(submitted)&&submitted.length&&
          (!chosenBySubject.size||submitted.some(f=>group.some(item=>item.row.id&&item.row.id===f?.card_id)));
        const why=stale?'':lead?.why||(concise?g.why:choice?.basis)||g.why;
        const fact=r.event_desc||r.reason||'';
        const firstFact=fact.match(/^([^。！？]{6,66}[。！？])(?!但|不过|尚|仍|实际|其中|然而|未|该结果)/)?.[1];
        const summary=why&&why!==action&&why!==title?why:fact&&fact!==title&&fact!==action&&mode!=='watch'?(firstFact&&!title.includes(firstFact.slice(0,-1))?firstFact:fact):'';
        const also=group.filter(q=>q!==p&&q.row.lens==='watch'&&!portfolio?.others.includes(q));
        // Background stories remain available with the article, but never
        // let an unrelated historical product displace a discovery in the lead.
        const relatedFacts=(mode?also.slice(0,2):[]).map(q=>{
          const headline=readerCopy(label(q.row));
          return '<span class="rd-watch-extra">'+esc(headline)+'</span>';
        }).join('');
        const portfolioList=portfolio?'<span class="rd-fund">'+esc(portfolio.fund)+'已投企业'+
          '<span>'+[p,...portfolio.others].map(x=>profileLink(x.row,note(x).name||company(x.row))).join('')+'</span></span>':'';
        const published=A.eventTiming(r,day).published;
        const imprint=published?'<time class="rd-pub" datetime="'+esc(published)+'">'+esc(published.slice(0,4)===day.slice(0,4)?published.slice(5).replace('-','/'):published)+' 报道</time>':'';
        const stamp=!r.event_headline&&p.timing.event?'<small>事件 '+esc(p.timing.event)+'</small>':'';
        const related=window.RadarObservations?.articleHref?.(r,safeBack(location.hash.slice(1)||'/'));
        const sources=new Map(),add=x=>{
          const link=A.safeURL(x.link);
          if((link||x.source)&&!sources.has(link||x.source))sources.set(link||x.source,x);
        };
        const seen=new Set([title,action,summary]);
        const line=(text,tag='p')=>{
          if(!text||seen.has(text)||!publicField(text))return '';
          seen.add(text);
          return '<'+tag+'>'+esc(readerCopy(text))+'</'+tag+'>';
        };
        const parts=[p,...group.filter(x=>x!==p)].map(q=>{
          const row=q.row;
          add(row);
          for(const src of row.analysis_sources||[])add(src);
          const focusPart=lead&&q===p?lead.part:null;
          if(focusPart)for(const src of focusPart.analysis_sources||[])add(src);
          // The lead already presents the markets and their significance.
          const featureBody=focusPart?(line(focusPart.fact)+(!stale&&readableInsight(focusPart.insight)&&/未披露|没有给出|尚不|尚无/.test(focusPart.insight)?line(focusPart.insight):'')+line(label(row),'h4')):'';
          const body=featureBody+
            line(row.event_desc||row.reason)+(!stale&&readableInsight(row.insight)?line(evidenceInsight(row,focusPart)):'')+
            (row.additional||[]).filter(a=>a!==focusPart).map(a=>line(a.title,'h4')+line(a.fact)+(!stale&&readableInsight(a.insight)?line(a.insight):'')).join('');
          const paired=portfolio?.others.includes(q)?'<div class="rd-member">'+profileLink(row,company(row),true)+'</div>':'';
          const peers=(row.hz_peers||[]).length?'<p>共同参与　'+row.hz_peers.map(companyAnchor).join(' · ')+'</p>':'';
          return '<section data-story-event="'+esc(A.anchor(row))+'">'+(paired||(q!==p||choice?.part?line(label(row),'h4'):''))+body+peers+'</section>';
        }).join('');
        for(const src of choice?.sources||[])add(src);
        const meta=[...sources.values()].map(sourceLink).join(' · ');
        const share=r.lens!=='watch'&&window.RadarShare?.registerEvent?.({...r,date:day},lead?.part.fact);
        const links=(related?'<a class="rd-reading" href="'+esc(related)+'">企业研究</a>':'')+
          (!p.conflict&&raw!=='相关企业'?trackButton(raw,profile):'')+
          (share?'<button type="button" data-radar-share="'+esc(share)+'">分享</button>':'');
        const accent=action.match(/进入[^，。]{2,18}(?:市场|$)|(?:超|近|数)?(?:\d+(?:\.\d+)?|数千)?(?:亿|万)元|\d+(?:\.\d+)?(?:%|万台|万辆)|与[^。]{2,8}?(?=合作)/)?.[0];
        const emphasis=accent?'<em>'+esc(accent)+'</em>':'';
        const headingText=accent?esc(action).replace(esc(accent),()=>emphasis):esc(action);
        const relatedPast=g.lane==='follow'&&A.relatedReport?.(r);
        const prior=g.before||(relatedPast&&relatedPast.day<day?monthDay(relatedPast.day)+' · '+relatedPast.title:'');
        const context=prior&&g.lane==='follow'&&!portfolio?'<span class="rd-before">'+esc(prior)+'</span>':'';
        const industry=sector?'<span class="rd-industry">'+subjectIcon(g.sector)+sector+'</span>':'';
        const copy=esc(readerCopy(publicDetail(r,summary)));
        const angle=copy;
        const cue=earlierCoverage(r)+sourceCue(r,name);
        const otherNews=group.filter(x=>x!==p&&x.row.lens!=='watch'&&!portfolio?.others.includes(x));
        const contextLine=otherNews.map(x=>note(x).headline||label(x.row)).filter(h=>h&&/仅此一家|唯一获评/.test(h)).slice(0,1)
          .map(h=>'<span class="rd-related-fact">'+esc(readerCopy(h.replace(/^.*?入选/,'入选')))+'</span>').join('');
        return '<article class="rd-story" data-focus-event="'+esc(A.anchor(r))+'">'+
          '<div class="rd-identity"><strong>'+profileLink(r,name,false,profile)+'</strong>'+industry+imprint+'</div>'+
          '<details><summary><h3 title="'+esc(readerCopy(raw))+'" aria-label="'+esc(readerCopy(title))+'">'+
          (action?'<span class="rd-action">'+headingText+'</span>':'')+'</h3>'+
          (summary?'<span class="rd-angle">'+angle+'</span>':'')+contextLine+stamp+context+relatedFacts+
          '</summary><div class="rd-evidence">'+parts+cue+'<div class="rd-source">'+(meta?'<span>'+meta+'</span>':'')+
          '<span class="rd-read-links">'+links+'</span></div></div></details>'+portfolioList+'</article>';
      }
      const date='<a class="rd-issue-date" href="'+esc(routeLink('/calendar',{month:day.slice(0,7)}))+'" aria-label="按日期浏览，当前为'+esc(day)+'"><time datetime="'+esc(day)+'">'+esc(monthDay(day))+'</time>收录 ›</a>';
      const first=main.length&&note(main[0].p).lane==='first';
      const title=d.retrospective?'本期回顾':first?'新发现':main.length?'本期重点':'本期动态';
      const section=(list,key,title,mode=key)=>list.length?'<section class="rd-'+mode+'">'+heading(key,title,'',list.length+(key==='follow'?' 家':' 组'))+list.map(s=>story(s,mode)).join('')+'</section>':'';
      const leads=main.length?'<div class="rd-leads"><div class="rd-hero">'+story(main[0])+'</div>'+
        (main.length>1?'<div class="rd-side">'+main.slice(1,3).map(s=>story(s)).join('')+'</div>':'')+'</div>'+
        (main.length>3?'<div class="rd-rest">'+main.slice(3).map(s=>story(s)).join('')+'</div>':''):'';
      return '<section class="rd-digest rd-cover rd-dispatch">'+intro+heading('first',title,date,first&&!d.retrospective?main.length+' 家':'')+risks+leads+
        (!all.length&&!risks?empty:'')+'<div class="rd-further">'+section(follow,'follow','持续关注')+
        section(references,'reference','行业参照')+section([...other,...watch],'watch','相关报道','background')+'</div></section>';
    }
    if(active==='picks')return cover(highlights());
    function card({group,lead}){
      const name=lead.conflict?company(lead.row):lead.row.reading_name||lead.row.company_canonical_name||A.canonical(company(lead.row));
      const sources=new Map(),notes=new Set();
      const parts=group.map(p=>{
        const r=p.row,caption=label(r),fact=r.event_desc||r.reason||'',link=A.safeURL(r.link);
        if(link&&!sources.has(link))sources.set(link,r);
        const detail=(text,title,body)=>{
          if(!readableInsight(text,active==='edition'&&!target)||notes.has(text)||text===title||text===body)return '';
          notes.add(text);
          return '<p class="rd-analysis"><b>解读　</b>'+esc(readerCopy(text))+'</p>';
        };
        const additional=(r.additional||[]).map(item=>'<h4>'+esc(readerCopy(item.title))+'</h4><p>'+esc(readerCopy(item.fact))+'</p>'+detail(item.insight,item.title,item.fact)).join('');
        const peers=(r.hz_peers||[]).length?'<p>共同参与　'+r.hz_peers.map(companyAnchor).join(' · ')+'</p>':'';
        for(const source of r.analysis_sources||[])if(A.safeURL(source.link)&&!sources.has(source.link))sources.set(source.link,source);
        const heading=caption.startsWith(name)&&/^(入选|发布|获|完成|宣布|推出|展示|与|联合|签署|启动)/.test(caption.slice(name.length))?caption.slice(name.length):caption;
        const title=r.lens==='watch'?esc(readerCopy(heading)):'<a href="'+go(r)+'">'+esc(readerCopy(heading))+'</a>';
        return '<section data-digest-event="'+esc(A.anchor(r))+'" data-lens="'+(r.lens==='watch'?'watch':'news')+'"><h3>'+title+'</h3>'+
          (!link&&r.source?'<p class="rd-attribution">'+esc(r.source)+'</p>':'')+
          (p.timing.event||!link?timingLine({...r,date:day},true):'')+'<div class="rd-detail">'+
          (fact&&caption!==fact?'<p>'+esc(readerCopy(fact))+'</p>':'')+detail(r.insight,caption,fact)+additional+peers+'</div></section>';
      }).join('');
      const links=[...sources.values()].map(sourceLink).join(' · ');
      const share=lead.row.lens!=='watch'&&window.RadarShare?.registerEvent?.({...lead.row,date:day});
      const profile=lead.conflict?'':profileHref(lead.row);
      return '<article class="rd-card" data-kind="'+(lead.row.lens==='watch'?'watch':'news')+'" data-digest-row="'+esc(A.anchor(lead.row))+'" tabindex="-1"><header>'+profileLink(lead.row,name,true,profile)+'</header>'+parts+
        (links?'<div class="rd-citations">'+links+'</div>':'')+'<footer>'+(lead.conflict?'':trackButton(name,profile))+readingBadge(name)+
        (share&&group.length===1?'<button type="button" data-radar-share="'+esc(share)+'">分享</button>':'')+'</footer></article>';
    }
    const rows=active==='risk'?[]:layout(entries[active]||news);
    if(['edition','first','follow'].includes(active)){
      const {main,follow,references}=highlights();
      const byLead=new Map([...main,...follow,...references].map(({p})=>[p.subject,p]));
      for(const row of rows){
        const first=byLead.get(row.lead.subject);
        if(first&&row.group.includes(first)){
          row.group=[first,...row.group.filter(p=>p!==first)];
          row.lead=first;
        }
      }
      const order=new Map([...main,...follow,...references].map(({p},i)=>[p.subject,i]));
      rows.sort((a,b)=>(order.get(a.lead.subject)??order.size)-(order.get(b.lead.subject)??order.size));
    }
    const navigation=Object.entries(titles).filter(([key])=>key!=='unknown'&&(key==='edition'||(key==='risk'?d.risks:entries[key]).length)).map(([key,title])=>
      '<a href="'+esc(url(key))+'" data-view="'+key+'"'+(active===key?' aria-current="page"':'')+'>'+title+'</a>').join('');
    return '<section class="rd-digest rd-issue">'+intro+'<a class="rd-return" href="'+esc(url('picks'))+'">← 返回本期关注</a>'+mast(titles[active])+
      '<nav class="rd-continue" aria-label="浏览本期其他内容">'+navigation+'</nav>'+
      (active==='edition'||active==='risk'?risks:'')+(rows.length?rows.map(card).join(''):active==='risk'&&risks?'':empty)+'</section>';
  }
  function readableInsight(text,unabridged=false){
    // The archived full edition retains its verbatim analysis. Reader summaries
    // omit circular award definitions and unrelated stock explanations.
    if(!unabridged&&/体现的是本批次|说明的是这一批名单|^大规模训练需要把分散在/.test(text))return false;
    return !!text&&!/[？?]|下次看什么|跟踪问题|属地[已待]核|主体关系待核|分析待完善|待审核/.test(text)&&
      !window.RadarInsightQuality?.needsReview(text,window.RadarData.manifest);
  }
  Views.home=function(data){
    const today=data.summary.today;
    const edition=today.fullEdition&&!data.dailyLoadError?today.fullEdition:{targets:today.top3||[],negatives:today.today_negatives||today.negatives||[]};
    return editionDigest(data,edition,data.today);
  };
  // Older calendar headlines contain only the original ordinal and issue
  // revision. Resolve them against that exact daily edition, before sorting.
  function calendarTarget(m,p,edition){
    const patch=m.daily_reading_metadata?.[p.date],version=m.daily_versions?.[p.date];
    if(!edition||edition.date!==p.date||p.v||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||
      !/^[a-f0-9]{64}$/.test(p.version)||p.version!==version||patch?.source_version!==version||
      !/^(0|[1-9]\d*)$/.test(p.slot))return '';
    const row=edition.targets?.[p.slot],headline=patch.targets?.[p.slot]?.event_headline;
    return row&&typeof headline==='string'&&headline.trim()&&row.event_headline===headline?A.anchor(row):'';
  }
  Views.calendar=function(data,month){
    const today=shanghaiDay(),current=today.slice(0,7);
    const selected=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(month||'')?month:data.today.slice(0,7);
    const [year,m]=selected.split('-').map(Number),title=year+'年'+m+'月';
    const {editions:dates,total,days,risks}=A.calendarStats(data.available_dates,selected);
    const dayKeys=(data.available_dates||[]).map(d=>d.date).sort(),firstDate=dayKeys[0];
    const monthKey=offset=>new Date(Date.UTC(year,m-1+offset,1)).toISOString().slice(0,7);
    const monthButton=(offset,enabled,arrow)=>{
      const key=monthKey(offset);
      const attrs=' class="radar-calendar-month" aria-label="查看 '+key+' 月"';
      return enabled?'<a'+attrs+' href="#/calendar?month='+key+'">'+arrow+'</a>':
        '<button type="button"'+attrs+' disabled>'+arrow+'</button>';
    };
    const dayLink=date=>esc(routeLink('/today',{date,calendar:date.slice(0,7)}));
    const first=(new Date(Date.UTC(year,m-1,1)).getUTCDay()+6)%7,last=new Date(Date.UTC(year,m,0)).getUTCDate();
    let cells='<span class="radar-calendar-empty" aria-hidden="true"></span>'.repeat(first),hasMissing=false;
    for(let day=1;day<=last;day++){
      const date=selected+'-'+String(day).padStart(2,'0'),info=dates.get(date),risk=info?.negative_count>0;
      const missing=!info&&date<=today&&(!firstDate||date>=firstDate),blank=info&&info.count===0;
      if(missing)hasMissing=true;
      const classes='radar-calendar-day'+(missing?' no-edition':blank?' empty-edition':info?' has-records':'')+(date===today?' is-today':'');
      const badge=missing?'未刊':info?info.count+'条':'';
      const content=(risk?'<span class="radar-calendar-risk" aria-hidden="true"></span>':'')+
        '<time datetime="'+date+'">'+day+'</time>'+(badge?'<small>'+badge+'</small>':'');
      const label=title+day+'日，'+(info?'已发布，'+info.count+'条动态'+(risk?'，含风险预警':''):
        missing?'未刊':date>today?'未到日期':'暂无收录');
      const attrs=' class="'+classes+'" aria-label="'+label+'"'+(date===today?' aria-current="date"':'');
      cells+=info?'<a'+attrs+' href="'+dayLink(date)+'">'+content+'</a>':'<div'+attrs+'>'+content+'</div>';
    }
    const todayAction=selected!==current?'<a class="radar-calendar-current" href="#/calendar?month='+current+'">回到今天</a>':
      dates.has(today)?'<a class="radar-calendar-current" href="'+dayLink(today)+'">查看今天 →</a>':'<span>今天尚未刊出</span>';
    const legend=[
      risks?'<span><i class="radar-calendar-risk-key" aria-hidden="true"></i>含风险预警（共 '+risks+' 条）</span>':'',
      dates.size>days?'<span><b>0条</b>当天无收录</span>':'',
      hasMissing?'<span><b>未刊</b>尚未发布</span>':''
    ].join('');
    const description='已刊 '+dates.size+' 天'+(dates.size>days?'，其中 '+(dates.size-days)+' 天为零条':'')+'。'+(risks?'动态含 '+risks+' 条风险预警。':'');
    // Use only titles already bound to this day's published version. Historical
    // patches cover a subset of stories, never a ranking for that edition.
    const usable=text=>typeof text==='string'&&text.trim()&&
      !/属地[已待]核|首见待核|待审核|跟踪依据|主体待确认|主体关系待核|分析待完善|候选池|待补充|待分类/.test(text);
    function dayPreview({date,count,negative_count}){
      const targetCount=count-negative_count;
      if(!targetCount)return {headline:'风险提示 · '+negative_count+' 条',href:dayLink(date)};
      if(date===data.today){
        const lead=coverLead(data),target=coverTarget(data);
        if(usable(lead)&&target)return {headline:lead,href:esc(routeLink('/today',{date,target,calendar:selected}))};
        return;
      }
      const patch=data.daily_reading_metadata?.[date],version=data.daily_versions?.[date];
      if(typeof version!=='string'||!/^[a-f0-9]{64}$/.test(version)||patch?.source_version!==version)return;
      const entries=Object.entries(patch.targets||{}).filter(([i,r])=>/^(0|[1-9]\d*)$/.test(i)&&Number(i)<targetCount&&
        r&&r.event_signal!=='context'&&r.identity_status!=='ambiguous'&&usable(r.event_headline));
      const pick=entries.find(([,r])=>r.event_signal==='major')||entries[0];
      if(pick)return {headline:pick[1].event_headline,href:esc(routeLink('/today',{date,calendar:selected,slot:pick[0],version}))};
    }
    // A complete month fits in the manifest. No extra day requests, pager or empty shortcuts.
    const stories=[...dates.values()].filter(d=>d.date<=today&&d.count>0&&/^\d{4}-\d\d-\d\d$/.test(d.date)&&d.date>=selected+'-01'&&d.date<=selected+'-'+last)
      .sort((a,b)=>b.date.localeCompare(a.date)).map(entry=>{
        const story=dayPreview(entry);
        if(!story)return '';
        const stamp=entry.date===today?'今天':entry.date.slice(5).replace('-','/');
        const caption=esc(story.headline).replace(/“[^”]{2,8}”/g,term=>'<span class="rc-term">'+term+'</span>');
        return '<li><a href="'+story.href+'"><span class="rc-stamp" aria-label="'+entry.date+'">'+stamp+'</span>'+
          '<span>'+caption+'</span><span aria-hidden="true">›</span></a></li>';
      }).join('');
    const archive=stories?'<section class="rc-archive" aria-label="本月回看"><h3>本月回看<span>'+title+'</span></h3><ul>'+stories+'</ul></section>':'';
    return '<section class="radar-calendar-view animate-fade-in" aria-label="收录日历">'+
      '<div class="rc-title"><h2>收录日历</h2>'+todayAction+'</div>'+
      '<div class="radar-calendar-card"><div class="radar-calendar-heading">'+
      monthButton(-1,!!firstDate&&firstDate.slice(0,7)<selected,'‹')+'<div><p>'+title+'</p></div>'+
      monthButton(1,selected<current||dayKeys.some(key=>key.slice(0,7)>selected),'›')+'</div>'+
      '<div class="radar-calendar-weekdays" aria-hidden="true">'+['一','二','三','四','五','六','日'].map(d=>'<span>'+d+'</span>').join('')+'</div>'+
      '<div class="radar-calendar-grid" role="group" aria-label="'+title+'，选择日期查看动态" aria-description="'+description+'">'+cells+'</div>'+
      (legend?'<div class="radar-calendar-legend">'+legend+'</div>':'')+
      '<p class="radar-calendar-summary"><span>有收录 <strong>'+days+'</strong> 天</span><span>本月收录动态 <strong>'+total+'</strong> 条</span></p></div>'+archive+'</section>';
  };
  // The distribution and its links must count the exact same searchable rows.
  // A missing history index cannot be replaced by the publisher's topic totals.
  Views.weekly=function(data,weeks,records,back='/observations'){
    const manifest=window.RadarData.manifest;
    const independent=data.year!==undefined;
    const week=independent?data.year+'-W'+String(data.week).padStart(2,'0'):data.current_week;
    const range=A.weekRange(week),counts=manifest.weekly_counts?.[week]||{};
    const summary=independent?data.summary:data.summary?.week;
    const names=new Set(),topics=new Map(),byDate=new Map();
    const rows=records||[...(independent?data.top10||[]:data.weekly_top10||[]),...(data.negatives||data.weekly_negatives||[])];
    for(const row of rows){
      const name=row.company||row.company_name;
      if(!name)continue;
      if(!['product','research_team','institution'].includes(row.subject_type))names.add(row.company_entity_id||A.canonical(row.canonical_name||name));
      if(records)for(const field of new Set(A.sectors(row)))topics.set(field,(topics.get(field)||0)+1);
      const day=/^\d{4}-\d{2}-\d{2}$/.test(row.date)?row.date:'';
      if(!byDate.has(day))byDate.set(day,[]);
      byDate.get(day).push(row);
    }
    const events=records?.length??counts.events??summary?.record_count;
    const companies=records?names.size:counts.companies??summary?.company_count;
    const sectors=records?[...topics].map(([sector,count])=>({sector,count})).sort((a,b)=>b.count-a.count):
      normalizeSectors(data.sector_distribution||summary?.sector_distribution||summary?.top_sectors||{});
    const max=Math.max(1,...sectors.map(s=>s.count));
    const label=day=>day?.slice(5).replace('-','/')||'';
    const options=weeks.map(id=>{
      const d=A.weekRange(id);
      const period=d.from.slice(0,4)===d.to.slice(0,4)?d.from.slice(0,4)+' 年 '+label(d.from)+' – '+label(d.to):
        d.from.replace(/-/g,'/')+' – '+d.to.replace(/-/g,'/');
      return '<option value="'+esc(routeLink('/weekly',{week:id,back}).slice(1))+'"'+(id===week?' selected':'')+'>'+esc(period)+'</option>';
    }).join('');
    if(records===null){
      // Old publication totals may omit approved history supplements. Only
      // label the current week's checked total, never a partial sector split.
      const archived=(manifest.available_dates||[]).filter(d=>d.date>=range.from&&d.date<=range.to);
      const total=archived.reduce((sum,d)=>sum+Number(d.count||0)+Number(d.negative_count||0),0);
      const verified=week===manifest.current_week&&archived.length&&total===counts.events&&
        counts.events===manifest.summary?.week?.record_count&&counts.companies===manifest.summary?.week?.company_count;
      const summaryLine=verified?'<p class="journal-week-total">周摘要　<b>'+esc(counts.companies)+'</b> 家企业 · <b>'+esc(total)+'</b> 条动态</p>':'';
      return '<section class="journal-week"><header><a class="radar-back" href="#'+esc(back)+'">← 返回观察</a>'+
        '<select id="journal-week-picker" aria-label="选择收录周">'+options+'</select></header>'+
        '<h1>收录分布</h1>'+summaryLine+'<p role="alert">暂时无法读取明细和领域分布，请稍后重试。</p>'+
        '<button type="button" class="radar-text-link" data-retry-page>重新读取</button></section>';
    }
    const sectorList=sectors.map(({sector,count})=>{
      const url=routeLink('/today',{search:'all',scope:'custom',...range,sector});
      return '<a class="radar-sector-link" href="'+esc(url)+'"><span>'+esc(sector)+'</span><i aria-hidden="true" style="--part:'+Math.round(100*count/max)+'%"></i><b>'+esc(count)+'</b></a>';
    }).join('');
    function story(row){
      const name=row.company||row.company_name,display=readerCopy(name),source=A.safeURL(row.link);
      const headline=[row.event_headline,row.event_desc,row.title,row.reason,row.article_title].map(readerCopy).find(t=>t&&
        !/待核|已核实属地|待复核|审核中|跟踪依据|归属待确认|判重|属地已核|证据不足待|事件要点待补充/.test(t));
      const company=row.identity_conflict||row.identity_status==='ambiguous'?'<strong>'+esc(display)+'</strong>':
        '<a href="'+esc(companyLink(name))+'" data-company-card="'+esc(name)+'">'+esc(display)+'</a>';
      const credit=source?'<a class="journal-credit" href="'+esc(source)+'" target="_blank" rel="noopener noreferrer">'+esc(readerCopy(row.source||'原文'))+' ↗</a>':'<span>'+esc(readerCopy(row.source))+'</span>';
      const destination=records&&manifest.daily_versions?.[row.date]&&/^\d{4}-\d{2}-\d{2}$/.test(row.date)
        ?routeLink('/today',{date:row.date,target:A.anchor(row),back:location.hash.slice(1)}):'';
      const text=destination?'<a class="journal-week-event" href="'+esc(destination)+'">'+esc(headline)+'<span aria-hidden="true">›</span></a>':esc(headline);
      return '<li><div>'+company+credit+'</div>'+(headline?'<p>'+text+'</p>':'')+'</li>';
    }
    const days=[...byDate.keys()].sort().reverse().map(day=>
      '<section class="journal-week-day">'+(day?'<h3><time datetime="'+day+'">'+label(day)+'</time>收录 <span>'+byDate.get(day).length+' 条</span></h3>':'')+
      '<ul>'+byDate.get(day).map(story).join('')+'</ul></section>').join('');
    return '<section class="journal-week"><header><a class="radar-back" href="#'+esc(back)+'">← 返回观察</a>'+
      '<select id="journal-week-picker" aria-label="选择收录周">'+options+'</select></header>'+
      '<h1>收录分布</h1><p class="journal-week-total">'+[companies!=null?'<b>'+esc(companies)+'</b> 家企业':'',events!=null?'<b>'+esc(events)+'</b> 条动态':''].filter(Boolean).join(' · ')+
      (week===manifest.current_week&&manifest.today?' <span>截至 '+esc(label(manifest.today))+'</span>':'')+'</p>'+
      (sectorList?'<section class="journal-week-topics"><h2>涉及领域</h2>'+sectorList+'<p>按动态条数统计，一条动态可涉及多个领域。</p></section>':'')+
      (days?'<h2>'+(records?'企业动态':'部分企业动态')+'</h2>'+days:'<p>这周暂无企业动态。</p>')+'</section>';
  };
  function dailyRows(data,day){
    return A.editionOrder([['targets','event'],['negatives','risk']].flatMap(([key,kind])=>(Array.isArray(data[key])?data[key]:[]).map(t=>({...t,company:t.company_name||t.company,date:day,kind,title:t.event_desc||t.reason||t.title||'',article_title:t.event_description||t.article_title||t.title||'',insight:t.insight||t.summary||'',event_date:t.event_date||t.event_time_evidence?.event_date||'',canonical_name:A.canonical(t.company_name||t.company),discovery_status:({first:'first_seen',follow:'update'})[A.discovery(t,day)]||'',region:A.region(t)}))),day);
  }
  function eventLink(r){const q={date:r.date,target:A.anchor(r)};const p=params();if(p.date===r.date&&p.v)q.v=p.v;return routeLink('/today',q);}
  // Render only reader-facing facts. The archive row stays intact for deep
  // links, sharing and research. Retain uncertainty in older fact summaries.
  function readerCopy(text){
    // The legal-name note is metadata. Keep product, site and brand qualifiers
    // in the same parentheses, including older ASCII-normalized archive keys.
    return String(text??'')
      .replace(/[（(](?:([^（）()；;，,]+)[；;，,])?(?:运营|项目|制造)?法人(?:全称|主体)?待核实[）)]/g,
        (_,qualifier)=>qualifier?'（'+qualifier+'）':'')
      .replace(/企业相关报道已收录，事件要点待补充/g,'早期报道')
      .replace(/待核实/g,'尚未确认').replace(/正文提及/g,'报道提到')
      .replace(/，这些事实已有历史收录，不作为本次新增成果/g,'，均为此前进展')
      .replace(/属于此前已收录的背景，不计作本次新增招聘节点/g,'属于此前的招聘动态')
      .replace(/该后续期间规模信息作为本轮增量保留；/g,'')
      .replace(/已收录，不重复计为新项目/g,'此前已有报道')
      .replace(/已有历史收录|已被历史收录/g,'此前已有报道')
      .replace(/为此前已收录背景/g,'为此前进展')
      .replace(/是已收录的背景/g,'此前已有报道').replace(/正文未披露/g,'报道未披露')
      .replace(/此前已收录的/g,'此前的')
      .replace(/此前已收录/g,'此前已有报道')
      .replace(/(此前已有报道|为此前进展)，(?:不重复计为新进展|不作为本次新增(?:成果|规模节点|资本事件|发布)|不作为新融资重复报道)(?=。|$)/g,'$1');
  }
  const publicField=value=>typeof value==='string'&&value.trim()&&
    !/^(?:待核实|待分类|未分类|未知(?:赛道|地区|信源)?|暂无|无相关信息|未披露|未提及|[-—]|null)$|属地[已待]核|主体关系待核|分析待完善|[已待]审核|[已待]复核/.test(value.trim());
  // Keep qualifying language with the evidence. For a promoted secondary
  // story, don't repeat the headline and the first sentence a third time.
  function evidenceInsight(row,feature){
    const text=row.insight;
    if(!feature||!text)return text;
    const parts=text.split('。').filter(Boolean);
    if(parts.length===4&&/医疗服务价格项目/.test(parts[0])&&/医疗服务价格项目/.test(row.event_desc||row.title||'')&&
        /年获批/.test(parts[1])&&/医院开单/.test(parts[2])&&/产品尚未披露/.test(parts[3]))
      return parts.slice(1).join('。')+'。';
    return text;
  }
  // The 20 August report names the previous and current forms explicitly.
  // This is a link to earlier reporting, never a merge of identities, counts or locations.
  function earlierCoverage(row){
    const past=A.relatedReport(row);
    if(!past||past.day>=(row.date||row.day)||Router.getRoute()==='/company')return '';
    return '<p class="rd-find-source"><a class="rd-reading" style="display:block" href="'+esc(companyLink(past.name)+'&target='+past.target)+'">往期报道 · '+Number(past.day.slice(5,7))+' 月 '+Number(past.day.slice(-2))+' 日　'+esc(past.title)+'</a></p>';
  }
  function sourceCue(r,name){
    if(!name||!A.safeURL(r.link)||!A.roundup(r.article_title))return '';
    return '<p class="rd-find-source">这篇是综合报道，可在原文中搜索「'+esc(name)+'」。</p>';
  }
  function fullCard(r){
    const risk=r.kind==='risk'||/风险|负面/.test(r.event_type||'');
    const facts=r.title||r.event_desc||r.reason||'';
    const info=[['资本动作',r.financing_info||r.financing],['核心技术',r.core_tech],
      ['官方认定',r.official_evaluation],['创始人',r.founder_info]]
      .filter(([,value])=>publicField(value)&&!facts.includes(value.trim()));
    const feature=Router.getRoute()==='/today'&&streamNotes.get(rowKey(r))?.feature;
    const insight=publicField(r.insight)&&readableInsight(r.insight)&&r.insight!==facts?readerCopy(evidenceInsight(r,feature)):'';
    const link=A.safeURL(r.link),shareKey=window.RadarShare?.registerEvent({...r,event_desc:facts},feature?.part?.fact);
    const name=readerCopy(r.company_name||r.company||'');
    return '<div id="detail-'+esc(rowKey(r))+'" class="rd-event-text">'+
      (feature?streamSupplements(r,feature.part)+'<div class="rd-flash-extra"><h4>'+esc(readerCopy(r.event_headline))+'</h4></div>':'')+
      (facts?'<p class="rd-event-facts">'+esc(readerCopy(facts))+'</p>':'')+
      (info.length?'<dl>'+info.map(([k,v])=>'<dt>'+k+'</dt><dd>'+esc(readerCopy(v))+'</dd>').join('')+'</dl>':'')+
      (Router.getRoute()==='/today'&&!feature?streamSupplements(r):'')+
      (insight?'<aside><strong>'+(risk?'风险解读':'解读')+'</strong><p>'+esc(insight)+'</p></aside>':'')+
      (Router.getRoute()==='/company'?timingLine(r):'')+
      (r.article_title&&r.article_title!==facts&&!A.roundup(r.article_title)?'<p class="rd-event-origin">原文标题 · '+esc(readerCopy(r.article_title))+'</p>':'')+
      earlierCoverage(r)+sourceCue(r,name)+'<div class="rd-source-actions">'+
        (link?'<a href="'+esc(link)+'" target="_blank" rel="noopener noreferrer">阅读原文</a>':'')+
        (lookupCompany(r,name)?'<button type="button" data-copy-name="'+esc(name)+'" aria-live="polite">复制名称</button>':'')+
        (shareKey?'<button type="button" data-radar-share="'+esc(shareKey)+'">分享</button>':'')+
      '</div></div>';
  }
  function rowKey(r){return r.date+'-'+A.anchor(r);}
  function readingBody(r){return {body:fullCard(r)};}
  function observations(r){
    return (r.observations||[]).length>1?'<details class="radar-observations"><summary>'+r.observations.length+' 篇相关报道</summary>'+r.observations.map(o=>'<p>'+esc(o.date)+' · '+esc(readerCopy(o.company))+' · '+esc(o.source||'来源见原文')+' <a href="'+esc(eventLink(o))+'">查看记录</a>'+(A.safeURL(o.link)?' · <a target="_blank" rel="noopener noreferrer" href="'+esc(A.safeURL(o.link))+'">原文</a>':'')+'</p>').join('')+'</details>':'';
  }
  function timelineEventText(r){
    // History title stores the reviewed event facts, not the publisher's headline.
    // Keep an intact sentence: dates, amounts and tentative stages must survive.
    const facts=readerCopy(r.title||r.event_desc||r.reason||'').trim();
    if(!facts)return {headline:/事件要点待补充/.test(r.event_headline)?'早期报道':'查看相关报道',excerpt:''};
    const caption=readerCopy(portfolioHeadline(r)||r.event_headline||'').trim();
    if(caption)return {headline:caption,excerpt:facts};
    const first=facts.match(/^[\s\S]*?[。！？][”’」』】）)]*/)?.[0]||facts;
    return {headline:first.trim(),excerpt:facts.slice(first.length).trim()};
  }
  // Archive rows omit the extra facts in a daily edition. Display them
  // only for the exact event, without changing its identity or share URL.
  function archiveExtras(r){
    const m=window.RadarData?.manifest,edition=m?.summary?.today?.fullEdition;
    if(!edition||m.dailyLoadError||m.today!==r.date||r.kind==='risk'||
        r._radarSnapshot||!r.id||!r.company_entity_id||r.identity_conflict||r.identity_status==='ambiguous'||
        !A.safeURL(r.link))return '';
    const rows=(edition.targets||[]).filter(row=>row.day===r.date&&row.id===r.id&&row.link===r.link&&
      row.company_entity_id===r.company_entity_id&&row.event_desc===r.title&&
      !row.identity_conflict&&row.identity_status!=='ambiguous');
    if(rows.length!==1||!Array.isArray(rows[0].additional))return '';
    const seen=new Set([r.title,r.event_headline]);
    return rows[0].additional.map(part=>{
      if(!publicField(part?.title)||!publicField(part.fact)||seen.has(part.fact))return '';
      seen.add(part.fact);
      return '<section class="radar-archive-extra"><h3>'+esc(readerCopy(part.title))+'</h3>'+
        '<p>'+esc(readerCopy(part.fact))+'</p></section>';
    }).join('');
  }
  function timelineRow(r,open=false,latest=false){
    const key=rowKey(r),risk=r.kind==='risk'||/风险|负面/.test(r.event_type||''),{body}=readingBody(r);
    const {headline,excerpt}=timelineEventText(r);
    const origin=r.reader_related_to?' · 关联报道':A.archiveNames(r.company).length>1&&r.company!==A.canonical(r.company)?' · '+esc(readerCopy(r.company)):'';
    const pending=!publicField(r.insight)||!readableInsight(r.insight);
    const insight=latest&&r.insight&&!pending?'<aside class="radar-timeline-insight-preview"><strong>'+ (risk?'风险解读':'解读')+'</strong><p>'+esc(readerCopy(r.insight))+'</p></aside>':'';
    const shareKey=latest&&body.match(/data-radar-share="([^"]+)"/)?.[1];
    const label=pending?'展开详情':'展开解读';
    const actions=latest?'<div class="radar-timeline-preview-actions">'+(A.safeURL(r.link)?'<a href="'+esc(A.safeURL(r.link))+'" target="_blank" rel="noopener noreferrer">阅读原文</a>':'')+(shareKey?'<button type="button" data-radar-share="'+esc(shareKey)+'">分享</button>':'')+'<button type="button" data-expand-record aria-label="展开'+esc(readerCopy(r.company))+'在'+esc(r.date)+'的动态详情">'+label+'</button></div>':'';
    return '<article class="radar-stream-item radar-timeline-item '+(risk?'radar-risk-item':'')+(latest?' radar-timeline-latest':'')+'" data-row="'+esc(key)+'">'+
      '<div class="radar-timeline-stamp"><span><time tabindex="-1" datetime="'+esc(r.date)+'">'+esc(r.date)+'</time></span><span class="radar-timeline-source" title="'+esc(r.source||'来源见原文')+'">'+esc(r.source||'来源见原文')+origin+'</span>'+(risk?'<span class="radar-timeline-risk">风险预警</span>':'')+'</div>'+archiveExtras(r)+'<h3 class="radar-timeline-title" title="'+esc(headline)+'">'+esc(headline)+'</h3>'+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'><summary aria-label="展开'+esc(readerCopy(r.company))+'在'+esc(r.date)+'的动态详情">'+(excerpt?'<p class="radar-event-excerpt">'+esc(excerpt)+'</p>':'')+insight+(latest?'':'<span class="radar-reading-card-footer"><span class="radar-expand-label">'+label+' ↓</span></span>')+'</summary><div class="radar-event-body" tabindex="-1">'+body+'</div><div class="radar-reading-card-footer radar-collapse-footer"><button type="button" class="radar-expand-label" data-collapse-record aria-label="收起'+esc(readerCopy(r.company))+'在'+esc(r.date)+'的动态详情">收起 ↑</button></div></details>'+actions+observations(r)+'</article>';
  }
  // Reader notes belong to this edition. Never add them to the archive row
  // used for event identity, sources, rendering the original text or sharing.
  let streamNotes=new Map();
  function streamParts(r){
    return (Array.isArray(r.additional)?r.additional:[]).filter(a=>publicField(a?.fact)&&
      a.fact!==r.title&&a.fact!==r.event_desc);
  }
  function streamSupplements(r,featured){
    return streamParts(r).map(a=>'<section class="rd-flash-extra">'+
      (a!==featured&&publicField(a.title)&&a.title!==a.fact?'<h4>'+esc(readerCopy(a.title))+'</h4>':'')+
      '<p>'+esc(readerCopy(a.fact))+'</p></section>').join('');
  }
  function lookupCompany(r,name){
    if(window.RadarProfile)return !!name&&window.RadarProfile.canOpen(r);
    if(!name||r.identity_conflict||r.identity_status==='ambiguous')return false;
    if(['product','research_team','institution','university','person','project'].includes(r.subject_type))return false;
    if(/(?:大学|学院|实验室|研究团队|研究小组|课题组|研究中心|高校)$|\b(?:universit(?:y|ies)|college|school|institute|UC\s+[A-Za-z]+)\b/i.test(name))return false;
    const plain=name.replace(/[“”「」]/g,''),text=[r.event_headline,r.title,r.event_desc].join(' ').replace(/[“”「」]/g,'');
    return !!plain&&!text.includes('产品'+plain);
  }
  function streamCategory(r,timing){
    if(r.kind==='risk'||/风险|负面/.test(r.event_type||''))return '风险';
    if(timing.kind==='history')return /^回顾/.test(r.event_headline||'')?'':'回顾';
    if(timing.kind==='plan')return '计划';
    return '';
  }
  // Put the day of publication beside the publisher. The filter and day
  // breaks refer to inclusion, which is often a day or two later.
  function streamSource(r,timing){
    const stamp=timing.published||r.date;
    const date=stamp.slice(0,4)===r.date.slice(0,4)?stamp.slice(5).replace('-','/'):stamp;
    const source=publicField(r.source)?'<span>'+esc(r.source)+'</span>':'';
    return '<span class="rd-event-source">'+source+'<time datetime="'+esc(stamp)+'">'+esc(date)+(timing.published?' 报道':' 收录')+'</time></span>';
  }
  function storyMeta(row,timing,lane){
    const category=!field('radar-lanes')?.hidden&&!entryLane(params())&&streamSections[lane]&&lane!=='risk'?
      '<span class="rd-news-kind rd-kind-'+esc(lane)+'">'+esc(streamSections[lane])+'</span>':'';
    return category+streamSource(row,timing);
  }
  function streamAction(text){
    // Only mark a reported figure. Keep the qualifier and currency with it.
    const amount=/(?:(?:近|约|超|逾|超过|合计|累计)?(?:\d+(?:[,.]\d+)*|数[十百千]?|[一二三四五六七八九十百千]+)[余多]?|近|超|逾|超过|突破)(?:亿|万|千)(?:美元|元|人民币|台|辆|家|套|只)|\d+(?:\.\d+)?[%％]/;
    const found=text.match(amount);
    return !found?esc(text):esc(text.slice(0,found.index))+'<em>'+esc(found[0])+'</em>'+esc(text.slice(found.index+found[0].length));
  }
  // A search preview has the approved facts but often no editorial note.
  // Use a complete sentence, retaining material caveats; don't create an
  // interpretation, infer a new company, or fetch a detail file per row.
  function streamPreview(r){
    const {headline,excerpt}=timelineEventText(r);
    const raw=readerCopy(r.company_name||r.company||'').trim();
    const short=headline.match(/^(.{2,16}?)(?=完成|发布|推出|获批|宣布|入选|披露|签署|获得)/)?.[1];
    const name=short&&raw.includes(short)?short:raw.replace(/^(.{4,}?)(?:科技)?(?:股份)?有限公司$/,'$1');
    const title=raw&&headline.startsWith(raw)?name+headline.slice(raw.length):headline;
    const lines=excerpt.match(/[^。！？]+[。！？][”’」』】）)]*/g)||[];
    const simple=text=>text.replace(/[\s，。、！？：“”‘’（）()]/g,'');
    const key=simple(title).replace(name,'');
    const candidates=lines.filter(t=>{
      const fact=simple(t).replace(raw,'').replace(name,'');
      return fact.length>=9&&t.length<=68&&!key.includes(fact)&&(!key||!fact.includes(key))&&
        publicField(t)&&!/已收录|本次新增|本轮增量|存量背景|待复核|待补充/.test(t)&&
        !/^(?:因此|这意味着|其[中次]|此外|对此|上述|同时|该项目|不过|这项|[他她其]称)/.test(t);
    });
    const why=candidates.find(t=>/未披露|尚未|未证明|未给出|仍需/.test(t))||
      candidates.find(t=>/用于|投向|量产|计划|目标|交付|获批/.test(t))||candidates[0]||'';
    return {name,headline:title,sector:!r.reader_sector_basis&&A.sectors(r)[0],why};
  }
  function streamHeading(r,note,meta='',grouped=false,wrap=(byline,headline)=>byline+headline,profile=profileHref(r)){
    // Mirror the exact calendar headline on arrival. Moving the leading name
    // to a different line would break the title the reader just selected.
    if(note?.calendarTitle){
      const title=note.calendarTitle,name=note.name||r.company_name||r.company;
      const subject='<strong class="rd-event-name">'+profileLink(r,name,false,profile)+'</strong>';
      const tag=publicField(note.sector)?'<span class="rd-event-sector">'+esc(note.sector)+'</span>':'';
      return wrap(grouped?'':'<span class="rd-flash-byline">'+subject+tag+meta+'</span>',
        '<h3 class="rd-event-headline" aria-label="'+esc(title)+'">'+streamAction(title)+'</h3>');
    }
    const name=readerCopy(note?.name||r.company_name||r.company||'').trim();
    const sourceTitle=readerCopy(note?.headline||timelineEventText(r).headline).trim();
    const headline=grouped?sourceTitle.replace(/入选浙江省(“[^”]+”)，(.{2,6}区)仅此一家$/,'$2唯一入选省$1'):sourceTitle;
    // Move a complete leading name into the byline. Preserve a headline
    // beginning with a date, quotation or another participant in its entirety.
    const prefix=headline.match(/^回顾[｜|]/)?.[0]||'';
    const rest=name&&headline.startsWith(prefix+name)?headline.slice(prefix.length+name.length).trim():'';
    const action=rest&&!/^[（(，。！？、；：:.,!?）)》”"’]|^(?:股份|有限|科技有限)公司/.test(rest)?rest:headline;
    const sector=note?note.sector:!r.reader_sector_basis&&A.sectors(r)[0];
    const why=publicField(note?.why)?readerCopy(publicDetail(r,note.why)).trim():'',plain=text=>text.replace(/[\s。！？!?]+$/g,'');
    const repeated=[headline,action,r.title].some(t=>t&&plain(t)===plain(why));
    const marked=esc(why);
    const lead=prefix&&action!==headline?'<span class="rd-event-leadin">'+esc(prefix)+'</span>':'';
    if(grouped&&note?.compact&&note.short)return wrap('','<h3 class="rd-event-headline" aria-label="'+esc(headline)+'">'+esc(note.short)+'</h3>');
    const identity=grouped?'':'<span class="rd-event-identity">'+lead+'<strong class="rd-event-name">'+profileLink(r,name,false,profile)+'</strong>'+
      (publicField(sector)&&sector!==name?'<span class="rd-event-sector">'+esc(sector)+'</span>':'')+'</span>';
    const before=note?.lane==='follow'&&publicField(note.before)?readerCopy(note.before):'';
    const category=grouped?streamCategory(r,A.eventTiming(r,r.date)):'';
    const tag=grouped&&prefix&&action!==headline?prefix:category&&!action.startsWith(category)?category+'｜':'';
    return wrap(grouped?'':'<span class="rd-flash-byline">'+identity+meta+'</span>',
      '<h3 class="rd-event-headline" aria-label="'+esc(headline)+'">'+esc(tag)+streamAction(action)+'</h3>'+
      (why&&!repeated?'<span class="rd-event-why">'+marked+'</span>':'')+
      (before?'<span class="rd-event-before"><b>此前</b>'+esc(before)+'</span>':''));

  }
  function streamRow(r,open=false,inCompany=false,latest=false,reading,grouped=false){
    if(inCompany)return timelineRow(r,open,latest);
    const key=rowKey(r),timing=A.eventTiming(r,r.date),category=streamCategory(r,timing);
    const note=reading||streamNotes.get(key)||streamPreview(r);
    const company=note.name||(r._radarSnapshot?r.company:A.canonical(r.canonical_name||r.company));
    const meta=(category?'<span class="rd-event-category">'+esc(category)+'</span>':'')+
      (grouped?'':storyMeta(r,timing,note.lane));
    const eventDate=timing.event?(timing.kind==='plan'?'计划 ':'事件 ')+timing.event:'';
    const dates=[eventDate,timing.published&&r.date!==timing.published?'收录 '+r.date:''].filter(Boolean).join(' · ');
    const body=r.previewOnly?'<p class="radar-detail-loading" role="status">正在读取详情…</p>':readingBody(r).body;
    const profile=profileHref(r);
    const heading=streamHeading(r,note,meta,grouped,(byline,headline)=>byline+
      '<details class="radar-event-details" data-event-details="'+esc(key)+'" '+(open?'open':'')+'>'+
      '<summary>'+headline+'</summary>',profile);
    return '<article class="radar-stream-item radar-dynamic-item'+(note.compact&&note.short?' rd-inline-news':'')+(category==='风险'?' radar-risk-item':'')+'" data-row="'+esc(key)+'" data-lane="'+esc(note?.lane)+'">'+heading+
      (dates?'<p class="rd-event-dates">'+esc(dates)+'</p>':'')+
      '<div class="radar-event-body" tabindex="-1">'+body+'</div>'+
      '<div class="rd-event-actions">'+(params().target===A.anchor(r)?streamBack(params().back,'rd-stream-back'):'')+'<a class="rd-event-company" href="'+esc(profile||companyLink(r.company))+'" aria-label="查看'+esc(readerCopy(company))+'历次报道">'+(profile?'企业进展':'历次报道')+' →</a>'+
      '<button type="button" data-collapse-record aria-label="收起'+esc(readerCopy(company))+'的动态详情">收起 ↑</button></div></details>'+observations(r)+'</article>';
  }
  async function hydrateRecord(article){
    const record=currentRows.find(r=>rowKey(r)===article.dataset.row),body=article.querySelector('.radar-event-body');
    if(!record?.previewOnly||article.dataset.loading==='true')return;
    article.dataset.loading='true';body.innerHTML='<p class="radar-detail-loading" role="status">正在读取详情…</p>';
    try{
      const rows=await readCompany(record.company),full=rows.find(r=>rowKey(r)===rowKey(record));
      if(!full)throw Error('record_missing');
      Object.assign(record,full,{previewOnly:false});
      if(article.isConnected)body.innerHTML=readingBody(record).body;
    }catch{if(article.isConnected)body.innerHTML='<p class="radar-detail-loading">全文暂时无法读取，<button type="button" class="radar-text-link" data-retry-record>点此重试</button></p>';}
    finally{delete article.dataset.loading;}
  }
  const validLane=value=>['first','follow','reference'].includes(value)?value:'';
  function laneBar(day,lane,single){
    const labels={'':'全部',first:day===shanghaiDay()?'新发现':'当日新发现',follow:'持续关注',reference:'行业参照'};
    return '<div id="radar-lanes" role="group" aria-label="动态分类"'+(single?'':' hidden')+'>'+
      Object.entries(labels).map(([key,label])=>'<button type="button" data-stream-lane="'+key+
        '" aria-pressed="'+(lane===key)+'" aria-controls="radar-stream">'+label+'</button>').join('')+'</div>';
  }
  // A fresh visit opens the full feed. Filtered bookmarks keep their lane.
  function entryLane(p){return validLane(p.lane);}
  function streamBack(back,style='radar-calendar-return'){
    const path=String(back||'').split('?')[0];
    const label=path==='/weekly'?'收录分布':path==='/topic'?'研究文章':path==='/observations'?'观察':'';
    return label?'<a class="'+style+'" href="#'+esc(safeBack(back))+'">← 返回'+label+'</a>':'';
  }
  function toolbar(p,day){
    const scope=['today','week','all','custom'].includes(p.scope)?p.scope:
      (p.from||p.to)?(p.date===p.from&&p.date===p.to?'today':'custom'):p.search==='all'?'all':'today';
    const custom=scope==='custom';
    const calendar=/^\d{4}-(?:0[1-9]|1[0-2])$/.test(p.calendar||'')?'<a class="radar-calendar-return" href="'+esc(routeLink('/calendar',{month:p.calendar}))+'">← 返回'+p.calendar.slice(0,4)+'年'+Number(p.calendar.slice(5))+'月日历</a>':'';
    const back=streamBack(p.back)||calendar;
    const edition=window.RadarData.manifest.available_dates?.find(d=>d.date===day);
    const noNews=edition&&edition.count===0&&!edition.negative_count;
    const digestLink=!noNews&&p.date&&(calendar||p.target||day!==window.RadarData.manifest.today)&&!p.v&&/^\d{4}-\d{2}-\d{2}$/.test(day)?'<a class="rd-return" href="'+esc(routeLink('/',{date:day,...(calendar&&day!==window.RadarData.manifest.today?{calendar:p.calendar}:{})}))+'">看当天重点 →</a>':'';
    const scopes={today:day===shanghaiDay()?'今天 '+day.slice(5).replace('-','/') :day,week:'近7天',all:'全部日期',custom:'自定义日期'};
    return (back||digestLink?'<div class="rd-event-return"'+(back&&back===calendar&&(p.target||Object.hasOwn(p,'slot'))?' data-calendar-preview':'')+'>'+back+digestLink+'</div>':'')+
      laneBar(day,entryLane(p),scope==='today')+
      '<form id="radar-history-filter" class="radar-filter" role="search" aria-label="筛选企业动态">'+
      '<div class="rd-event-search"><h2 class="radar-sr-only">企业动态</h2><div class="radar-period-picker"><label class="radar-sr-only" for="radar-scope">收录日期范围</label><select id="radar-scope">'+
      Object.entries(scopes).map(([k,v])=>'<option value="'+k+'"'+(k===scope?' selected':'')+'>'+esc(v)+'</option>').join('')+'</select><span aria-hidden="true">▼</span></div>'+
      '<div class="radar-search-bar"><label class="radar-sr-only" for="radar-filter-input">搜索企业、赛道或事件</label><input id="radar-filter-input" type="search" placeholder="搜企业或事件" enterkeyhint="search" value="'+esc(p.q||'')+'" autocomplete="off"></div>'+
      '<button type="button" data-toggle-filter aria-controls="radar-filter-more" aria-expanded="false">筛选</button></div>'+
      '<div id="radar-filter-more" hidden>'+
      '<fieldset id="radar-date-range" '+(custom?'':'hidden')+'><legend>收录日期</legend><div class="radar-filter-grid"><label for="radar-from">开始日期<input id="radar-from" type="date" value="'+esc(custom?p.from:'')+'"></label><label for="radar-to">结束日期<input id="radar-to" type="date" value="'+esc(custom?p.to:'')+'"></label></div></fieldset>'+
      '<div id="radar-quick-filters"><button type="button" id="radar-local" aria-pressed="'+(p.region==='杭州')+'">杭州相关</button>'+
      '<button type="button" id="radar-funding" aria-pressed="'+(p.type==='融资')+'">融资</button></div>'+
      '<label for="radar-company">企业名称</label><input id="radar-company" list="radar-companies" placeholder="输入并选择企业" value="'+esc(readerCopy(p.company))+'" autocomplete="off"><datalist id="radar-companies"></datalist>'+
      '<div class="radar-filter-grid"><label for="radar-region">地区<select id="radar-region">'+options(['','杭州','国内其他','海外',p.region==='待核实'?p.region:''],p.region,'全部地域')+'</select></label><label for="radar-type">事件类型<select id="radar-type">'+options(['','融资',p.type||''],p.type,'全部类型')+'</select></label></div>'+
      '<label id="radar-custom-type" hidden>搜索细分类型<input id="radar-type-name" list="radar-event-types" placeholder="输入并选择类型，如临床进展" autocomplete="off"><datalist id="radar-event-types"></datalist></label>'+
      '<label for="radar-sector">赛道<select id="radar-sector">'+options(['',p.sector||''],p.sector,'全部赛道')+'</select></label>'+
      '<button type="submit" class="rd-apply-filter">查看结果</button></div>'+
      '<div class="rd-selection"><span class="rd-stream-clock"></span><p id="radar-filter-context" class="radar-filter-context"></p>'+
      '<button type="button" id="radar-clear" data-clear-filter hidden>清空</button>'+
      '<p id="radar-result-status" class="radar-filter-result" role="status" aria-live="polite"></p></div></form>'+
      '<div id="radar-stream" class="rd-event-list"></div><div data-stream-end aria-hidden="true" hidden></div>';
  }
  function filterLabel(value){return value==='杭州'?'杭州相关':value==='待核实'?'未标注地区':value==='待分类'?'未标注赛道':value;}
  function options(values,current,empty){return [...new Set(values)].map(v=>'<option value="'+esc(v)+'"'+(v===(current||'')?' selected':'')+'>'+esc(filterLabel(v)||empty)+'</option>').join('');}
  // Facets use the selected period, before other filters. Keep unusual labels
  // searchable without asking the reader to scroll through hundreds of types.
  const highScore=r=>r.kind!=='risk'&&Number.isFinite(r.score)&&r.score>=80;
  function populateFilters(records){
    const names=new Set(),types=new Map(),sectors=new Set();
    for(const r of records){
      names.add(readerCopy(A.canonical(r.canonical_name||r.company)));
      const type=r.kind==='risk'||/风险|负面/.test(r.event_type)?'风险预警':r.event_type;
      if(type)types.set(type,(types.get(type)||0)+1);
      const sectorName=streamNotes.size&&streamNotes.get(rowKey(r))?.sector;
      const rowSectors=sectorName?[sectorName]:A.sectors(r);
      rowSectors.forEach(x=>sectors.add(x));
    }
    const list=items=>Array.from(items).sort((a,b)=>a.localeCompare(b,'zh-CN')).map(n=>'<option value="'+esc(n)+'"></option>').join('');
    field('radar-companies').innerHTML=list(names);
    const type=field('radar-type'),sector=field('radar-sector'),value=type.value;
    const common=[...types.keys()].sort((a,b)=>types.get(b)-types.get(a)||a.localeCompare(b,'zh-CN')).slice(0,10);
    if(!common.includes('融资'))common.unshift('融资');
    if(types.has('风险预警')&&!common.includes('风险预警'))common.push('风险预警');
    const detail=value==='__detail__';
    type.innerHTML=options(['',...common,...(value&&!detail?[value]:[])],value,'全部类型')+
      ([...types.keys()].some(k=>!common.includes(k))||detail?'<option value="__detail__"'+(detail?' selected':'')+'>搜索细分类型…</option>':'');
    field('radar-event-types').innerHTML=list(types.keys());
    field('radar-custom-type').hidden=!detail;
    sector.innerHTML=options(['',...Array.from(sectors).sort(),sector.value],sector.value,'全部赛道');
  }
  function values(){
    const type=field('radar-type').value;
    return {q:field('radar-filter-input').value.trim(),company:field('radar-company').value.trim(),region:field('radar-region').value,
      type:type==='__detail__'?field('radar-type-name').value.trim():type,sector:field('radar-sector').value,
      from:field('radar-from').value,to:field('radar-to').value};
  }
  // Keep the query editable as entered. A combined search and the two quick
  // filters should find the same events, without weakening any other filter.
  function streamCriteria(f){
    if(!/^(?:杭州[\s+＋]*融资|融资[\s+＋]*杭州)$/.test(f.q))return f;
    if(f.region&&f.region!=='杭州'||f.type&&f.type!=='融资')return f;
    return {...f,q:'',region:'杭州',type:'融资'};
  }
  function streamSubject(row){
    const name=row.company_name||row.company||row.canonical_name;
    return row.reading_group||row.company_entity_id||A.archiveNames(name)[0];
  }
  function articleGroup(row){
    // Roundups can cover unrelated companies. Only the same subject and
    // exact source article qualify, never a source name or similar title.
    if(row.identity_conflict||row.identity_status==='ambiguous'||row.kind==='risk'||/风险|负面/.test(row.event_type||''))return '';
    const url=A.safeURL(row.link).split('#')[0];
    const subject=streamSubject(row);
    return url&&subject?JSON.stringify([row.date,row.published_date||'',url,subject,streamSection(row)]):'';
  }
  function streamSection(row){
    if(row.kind==='risk'||/风险|负面/.test(row.event_type||''))return 'risk';
    const note=streamNotes.size&&streamNotes.get(rowKey(row));
    return note?.lane||(row.lane==='background'?'background':'other');
  }
  const streamSections={first:'新发现',follow:'持续关注',reference:'行业参照',background:'背景资料',other:'其他动态',risk:'风险提示'};
  function streamOrder(records){
    const priority={first:0,follow:1,reference:2,background:3,other:4,risk:5};
    const groups=new Map();
    for(const r of records){
      const key=articleGroup(r)||r;
      if(!groups.has(key))groups.set(key,{day:r.date,section:streamSection(r),published:A.eventTiming(r,r.date).published,rank:r.reader_rank||Infinity,rows:[]});
      groups.get(key).rows.push(r);
    }
    const ordered=[...groups.values()].sort((a,b)=>b.day.localeCompare(a.day)||b.published.localeCompare(a.published)||
      priority[a.section]-priority[b.section]||a.rank-b.rank);
    // Within a reporting day, give every subject its first story before a
    // second one. Keep this rotation within a single day and section.
    const result=[],seen=new Set(),sources=new Set(),later=[];
    let previous;
    const headlineRank=r=>{
      const note=streamNotes.get(rowKey(r));
      return note?.feature||note?.lead?0:/融资|验证/.test(r.event_type||'')?1:note?.why?2:3;
    };
    for(const {day,published,rows,section} of ordered){
      if(day+published+section!==previous){
        result.push(...later);later.length=0;seen.clear();sources.clear();previous=day+published+section;
      }
      // In a single report, show the business update before its award.
      if(rows.length>1)rows.sort((a,b)=>headlineRank(a)-headlineRank(b));
      const first=rows[0],subject=streamSubject(first),source=A.safeURL(first.link).split('#')[0];
      if((seen.has(subject)||source&&sources.has(source))&&first.kind!=='risk'&&!/风险|负面/.test(first.event_type||''))later.push(...rows);
      else{result.push(...rows);seen.add(subject);sources.add(source);}
    }
    return result.concat(later);
  }
  function streamResults(records,filters,featured){
    const f=streamCriteria(filters),local=f.region==='杭州',funding=f.type==='融资';
    const archive={...f,region:local?'':f.region,type:funding?'':f.type};
    let matches=records;
    if(archive.company){
      const name=readerCopy(A.canonical(archive.company));
      matches=matches.filter(row=>readerCopy(A.canonical(row.canonical_name||row.company))===name||readerCopy(A.relatedReport(row)?.name||'')===name||streamNotes.get(rowKey(row))?.name===archive.company);
      archive.company='';
    }
    if(streamNotes.size&&archive.sector){
      matches=matches.filter(r=>streamNotes.get(rowKey(r))?.sector===archive.sector||
        (archive.sector==='待分类'?!A.sectors(r).length:A.sectors(r).includes(archive.sector)||r.sector===archive.sector));
      archive.sector='';
    }
    if(streamNotes.size&&archive.q){
      // Include the short name and industry visible in this edition, while
      // passing the untouched records on to detail and share renderers.
      const searchable=matches.map(r=>{
        const note=streamNotes.get(rowKey(r));
        return {...r,reader_search:[note?.name,note?.sector,note?.headline,...streamParts(r).flatMap(a=>[a.title,a.fact])].filter(Boolean).join(' '),original:r};
      });
      matches=A.search(searchable,archive).map(r=>r.original);
    }else if(archive.q||archive.company||archive.sector||archive.region||archive.type)matches=A.search(matches,archive);
    if(funding)matches=matches.filter(r=>/融资/.test(r.event_type||''));
    if(featured)matches=matches.filter(highScore);
    if(!local)return {primary:streamOrder(matches),names:[]};
    const primary=[],linked=[],names=[];
    for(const r of matches){
      if(A.localEvidence(r)==='subject'){primary.push(r);continue;}
      // Separate registered locality from a reporting link or a name match.
      // Conference and project locations never establish company domicile.
      const geo=r.geography||{},subject=geo.subject_locality;
      if(r.identity_conflict||r.identity_status==='ambiguous'||geo.geography_status==='conflict'||subject?.status==='conflict')continue;
      const past=A.relatedReport(r);
      if(A.localEvidence(r)==='link'||r.hz_focus?.area==='link'||(past&&past.day<(r.date||r.day))){linked.push(r);continue;}
      if(subject?.status==='confirmed'||['海外','国内其他'].includes(r.region))continue;
      const raw=r.company_name||r.company||'';
      if(/杭州/.test(raw)||(!r._radarSnapshot&&A.archiveNames(raw).some(n=>/杭州/.test(n))))names.push(r);
    }
    return {primary:streamOrder(primary),linked:streamOrder(linked),names:streamOrder(names)};
  }
  function saveScreen(){
    if(!activeKey)return;
    const departure=window.RadarInteractions?.takeDeparture(activeKey);
    const state={scroll:departure??(window.scrollY||0),count:visibleCount,aiOpen:document.querySelector('[data-ai-reading]')?.getAttribute('aria-expanded')==='true',aiDetails:!!document.querySelector('[data-ai-details]')?.open&&document.querySelector('[data-ai-details]')?.dataset.targetOpen!=='false',open:[...document.querySelectorAll('[data-event-details][open]')].filter(x=>x.dataset.targetOpen!=='false').map(x=>x.dataset.eventDetails),contexts:[...document.querySelectorAll('[data-company-context][open]')].map(x=>x.dataset.companyContext),advanced:field('radar-filter-more')?!field('radar-filter-more').hidden:false};
    state.origin=screenStates.get(activeKey)?.origin;
    if(document.querySelector('.rd-cover')){
      state.issue=document.querySelector('.rd-issue-date time')?.dateTime;
      state.stories=[...document.querySelectorAll('.rd-story[data-focus-event] > details[open]')].map(el=>el.parentElement.dataset.focusEvent);
    }
    screenStates.set(activeKey,state);
    // The calendar tab omits the month. Its return links include it so they
    // keep pointing to the same edition even when the default month rolls over.
    if(activeKey==='#/calendar'){
      const month=document.querySelector('.radar-calendar-grid time')?.dateTime?.slice(0,7);
      if(month)screenStates.set(routeLink('/calendar',{month}),{...state});
    }
    try{sessionStorage.setItem('radar-reading-state',JSON.stringify([...screenStates].slice(-15)));}catch{}
  }
  function replaceRoute(route){
    saveScreen();history.replaceState(history.state,'',route);activeKey=location.hash;
  }
  function restoreScreen(key,target){
    const state=screenStates.get(key);
    if(Router.getRoute()==='/'){
      const back=document.querySelector('.rd-issue .rd-return'),origin=reportOrigins.get(key);
      if(back&&origin){back.href=origin;back.textContent='← 返回历次进展';back.closest('.rd-issue').classList.add('rd-from-archive');}
      if(state?.stories&&document.querySelector('.rd-cover')){
        if(state.issue!==document.querySelector('.rd-issue-date time')?.dateTime)return;
        const opened=new Set(state.stories);
        for(const details of document.querySelectorAll('.rd-story[data-focus-event] > details')){
          if(opened.has(details.parentElement.dataset.focusEvent))details.open=true;
        }
      }
    }
    // On return, restore the tapped name even for a filtered or calendar
    // URL whose original target sits much further up the list.
    if(profileReturn?.source===key&&returnRoute.startsWith('/company?')){
      const prev=profileReturn;profileReturn=null;
      const links=[...document.querySelectorAll('a[data-profile-event]')];
      const same=a=>a?.dataset.profileEvent===prev.event&&a.hash===prev.destination&&!a.closest('details:not([open])');
      const anchor=same(links[prev.index])?links[prev.index]:links.find(same);
      if(anchor){
        window.scrollTo({top:prev.scroll,behavior:'instant'});
        anchor.focus({preventScroll:true});
        // The route-specific layout class lands in the current paint. Measure
        // after that frame, and never counteract a reader who already scrolled.
        if(prev.scroll&&!anchor.closest('.rd-flash-owner'))requestAnimationFrame(()=>{
          if(!anchor.isConnected||activeKey!==key||Math.abs(window.scrollY-prev.scroll)>1)return;
          const offset=anchor.getBoundingClientRect().top-prev.top;
          if(Math.abs(offset)>1)window.scrollBy({top:offset,behavior:'instant'});
        });
        return;
      }
    }
    if(target){
      if(Router.getRoute()==='/'&&/^event-\d+$/.test(target)){
        const el=document.querySelector('[data-digest-event="'+target+'"]'),card=el?.closest('.rd-card');
        if(card){
          const point=el===card.querySelector('[data-digest-event]')?card:el;
          if(point!==card)point.tabIndex=-1;
          point.focus({preventScroll:true});card.classList.add('rd-highlight');el.classList.add('rd-selected-report');
          point.scrollIntoView({block:'start',behavior:'instant'});
        }
        return;
      }
      const match=currentRows.find(r=>A.anchor(r)===target||generateSafeId(r.company)===target);
      if(match){const el=document.querySelector('[data-row="'+rowKey(match)+'"]');if(el){el.querySelector('details').open=true;el.scrollIntoView({block:'start'});el.classList.add('target-highlight');}}
    }else if(state){window.scrollTo({top:state.scroll||0,behavior:'instant'});}
    syncTimelineMonth();
  }
  function timelineMonths(records){
    const months=new Map();
    records.forEach((r,index)=>{const key=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date.slice(0,7):'undated';if(!months.has(key))months.set(key,{key,index,count:0});months.get(key).count++;});
    return [...months.values()];
  }
  function timelineMarkup(records,opened,target,offset=0){
    let html='',month='',year=offset?(currentRows[offset-1].date||'').slice(0,4):'';
    records.forEach((r,i)=>{
      const date=/^\d{4}-\d{2}-\d{2}$/.test(r.date)?r.date:'',key=date?date.slice(0,7):'undated',y=date.slice(0,4);
      if(key!==month){
        if(month)html+='</section>';
        html+='<section class="radar-month-group" id="radar-month-'+esc(key)+'" data-timeline-group="'+esc(key)+'">';
        if(y!==year||!date){html+='<h3 class="radar-timeline-year" tabindex="-1">'+esc(date?y+'年':'未标注日期')+'</h3>';year=y;}
        month=key;
      }
      html+=streamRow(r,opened.has(rowKey(r))||A.anchor(r)===target||generateSafeId(r.company)===target,true,!offset&&i===0);
    });
    return html+(month?'</section>':'');
  }
  function syncTimelineMonth(){
    const nav=field('radar-month-index');if(!nav)return;
    const groups=[...document.querySelectorAll('[data-timeline-group]')];
    if(!groups.length)return;
    const line=nav.getBoundingClientRect().bottom+24;
    const atEnd=window.innerHeight+window.scrollY>=document.documentElement.scrollHeight-3;
    const active=atEnd?groups[groups.length-1]:groups.find(group=>group.getBoundingClientRect().bottom>line)||groups[groups.length-1];
    if(nav.dataset.activeMonth===active.dataset.timelineGroup)return;
    nav.dataset.activeMonth=active.dataset.timelineGroup;
    nav.querySelectorAll('[data-timeline-month]').forEach(button=>{const selected=button.dataset.timelineMonth===nav.dataset.activeMonth;button.setAttribute('aria-current',String(selected));if(selected)nav.scrollTo({left:Math.max(0,button.offsetLeft-(nav.clientWidth-button.offsetWidth)/2),behavior:'auto'});});
  }
  function jumpTimelineMonth(month){
    const index=timelineMonths(currentRows).find(item=>item.key===month)?.index;
    if(index===undefined)return;
    saveScreen();visibleCount=Math.max(visibleCount,index+20);showRows(true);
    const group=field('radar-month-'+month);if(!group)return;
    group.scrollIntoView({block:'start',behavior:'auto'});
    group.querySelector('.radar-timeline-stamp time')?.focus({preventScroll:true});
    syncTimelineMonth();saveScreen();
  }
  function emptyEdition(day){
    const message='当天已发布，收录 0 条动态。';
    if(!/^\d{4}-\d\d-\d\d$/.test(day||''))return message;
    const dates=(window.RadarData.manifest.available_dates||[])
      .filter(d=>d.count>0||d.negative_count>0).map(d=>d.date).sort();
    const before=dates.filter(d=>d<day).at(-1),after=dates.find(d=>d>day);
    const link=date=>{
      const [year,month,num]=date.split('-').map(Number);
      const label=(date.slice(0,4)===day.slice(0,4)?'':year+'年')+month+'月'+num+'日';
      return '<a class="radar-text-link" href="'+esc(routeLink('/today',{date,calendar:date.slice(0,7)}))+'">'+
        (date<day?'← '+label:label+' →')+'</a>';
    };
    const links=[before,after].filter(Boolean).map(link).join('　');
    return message+'<br>'+(links||'<a class="radar-text-link" href="#/calendar?month='+day.slice(0,7)+'">查看日历</a>');
  }
  let streamPrimaryCount=0,streamLinkedCount=0;
  function newsList(rows,opened,target,multipleDays,lastDay){
    let html='';
    for(let i=0;i<rows.length;i++){
      const r=rows[i],key=articleGroup(r),group=[r];
      if(multipleDays&&r.date!==lastDay)html+='<h3 class="rd-event-day">'+esc(r.date)+' 收录</h3>';
      lastDay=r.date;
      if(key)while(rows[i+1]&&articleGroup(rows[i+1])===key)group.push(rows[++i]);
      const notes=group.map(row=>{
        const note=streamNotes.get(rowKey(row));
        if(!note)return streamPreview(row);
        if(note.why||row.date===window.RadarData.manifest.today&&!row._radarSnapshot)return note;
        return {...note,why:streamPreview(row).why};
      });
      if(group.length>1){
        const note=notes[0],name=readerCopy(note.name||r.company||r.company_name||'');
        const sector=publicField(note.sector)?'<span class="rd-event-sector">'+esc(note.sector)+'</span>':'';
        html+='<div class="rd-event-story" role="group" aria-label="'+esc(name)+'">'+
          '<div class="rd-flash-owner"><strong class="rd-event-name">'+profileLink(r,name)+'</strong>'+sector+
          storyMeta(r,A.eventTiming(r,r.date),note.lane)+'</div>';
      }
      for(const [j,row] of group.entries()){
        const note=notes[j];
        // A shared source gets one prominent reason and compact sibling
        // headlines. Every sibling keeps its own anchor and original facts.
        const reading={...note,compact:j>0,why:j?'':note.why,before:!j&&params().lane==='follow'?note.before:''};
        const open=opened.has(rowKey(row))||A.anchor(row)===target||generateSafeId(row.company)===target;
        html+=streamRow(row,open,false,false,reading,group.length>1);
      }
      if(group.length>1)html+='</div>';
    }
    return html;
  }
  // Append whole articles or calendar months. No replacement of earlier
  // nodes, so scrolling preserves disclosures, selection and keyboard focus.
  let streamObserver;
  function stopPaging(){
    streamObserver?.disconnect();streamObserver=null;
  }
  function showRows(inCompany=false,empty='',target=params().target){
    stopPaging();
    const stream=field('radar-stream');if(!stream)return;
    const sentinel=document.querySelector('[data-stream-end]');
    const saved=screenStates.get(activeKey),opened=new Set(saved?.open||[]);
    const count=inCompany?currentRows.length:streamPrimaryCount,linksEnd=count+(inCompany?0:streamLinkedCount),namesCount=currentRows.length-linksEnd;
    const scope=!inCompany&&field('radar-scope').value;
    const multiple=!inCompany&&scope!=='today'&&
      (scope!=='custom'||!field('radar-from').value||field('radar-from').value!==field('radar-to').value);
    if(target){
      const match=currentRows.findIndex(r=>A.anchor(r)===target||generateSafeId(r.company)===target);
      if(match>=visibleCount)visibleCount=20*Math.ceil((match+1)/20);
    }
    const rows=currentRows;
    const sections=scope==='today'&&rows.length&&rows.length===count&&!entryLane(params());
    stream.classList?.toggle?.('rd-by-report',!!sections);
    let start=0;
    const append=()=>{
      let end=Math.min(visibleCount,rows.length);
      if(!inCompany&&!multiple)end=rows.length;
      if(end&&end<rows.length){
        const group=inCompany?r=>(r.date||'undated').slice(0,7):articleGroup;
        const key=group(rows[end-1]);
        while(key&&end<rows.length&&end!==count&&end!==linksEnd&&group(rows[end])===key)end++;
      }
      let html='';
      if(!rows.length)html='<div class="radar-empty">'+(inCompany?'暂未收录企业动态。':empty||'没有匹配的动态，请调整日期或筛选条件。')+'</div>';
      else if(inCompany)html=timelineMarkup(rows.slice(start,end),opened,target,start);
      else{
        const parts=[
          [0,count,'杭州企业','local'],
          [count,linksEnd,'杭州相关报道','links'],
          [linksEnd,rows.length,'仅名称含“杭州”','names']
        ];
        const segmented=linksEnd>count||namesCount>0;
        for(const [from,to,label,id] of parts){
          const first=Math.max(start,from),last=Math.min(end,to);
          if(first>=last)continue;
          if(segmented&&first===from){
            if(id!=='names'||linksEnd)html+='<h3 class="rd-stream-group">'+label+' · '+(to-from)+' 条</h3>';
            if(id==='names')html+='<p class="rd-match-note">'+(linksEnd?'仅凭名称无法确认企业所在地。':'名称含“杭州”，无法确认企业所在地。')+'</p>';
            if(id==='links')html+='<p class="rd-match-note">报道与杭州有关，企业所在地可能在其他城市。</p>';
          }
          const previous=first>from?rows[first-1]:null;
          const section=newsList(rows.slice(first,last),opened,target,multiple,previous?.date);
          html+=segmented?'<div class="rd-event-'+id+'">'+section+'</div>':section;
        }
      }
      if(!start)stream.innerHTML=html;
      else if(html)stream.insertAdjacentHTML('beforeend',html);
      start=end;
      if(sentinel)sentinel.hidden=end>=rows.length;
    };
    append();
    if(start<rows.length&&sentinel){
      const next=()=>{
        if(!stream.isConnected||rows!==currentRows||start>=rows.length)return;
        visibleCount=start+20;
        append();
        if(start===rows.length)stopPaging();
      };
      if(window.IntersectionObserver){
        streamObserver=new window.IntersectionObserver(entries=>{
          if(entries.some(entry=>entry.isIntersecting))next();
        },{rootMargin:'800px 0px'});
        streamObserver.observe(sentinel);
      }else{
        const onScroll=()=>{if(sentinel.getBoundingClientRect().top<window.innerHeight+800)next();};
        window.addEventListener('scroll',onScroll,{passive:true});
        streamObserver={disconnect:()=>window.removeEventListener('scroll',onScroll)};
      }
    }
    const status=!inCompany&&field('radar-result-status');
    if(status){
      const lane=field('radar-lanes').querySelector('[aria-pressed="true"]')?.dataset.streamLane??entryLane(params());
      const companies=count===rows.length&&count&&(lane==='first'||lane==='follow')
        ?new Set(rows.slice(0,count).map(r=>r.reading_group||r.company_entity_id||streamSubject(r))).size:0;
      const prefix=companies?companies+' 家 · ':'';
      status.textContent=namesCount===rows.length&&namesCount?'名称匹配 '+namesCount+' 条':prefix+rows.length+' 条';
      const clock=field('radar-history-filter')?.querySelector('.rd-stream-clock');
      if(clock){
        clock.className='rd-stream-clock'+(sections?' rd-stream-section rd-news-date':'');
        clock.textContent=sections?'按报道日排序':
          multiple?'按收录日排列':rows.length&&count===rows.length?'当日收录':'';
        if(sections&&field('radar-clear').hidden){
          const urls=new Set(rows.map(r=>A.safeURL(r.link).split('#')[0]));
          if(!urls.has('')&&urls.size<rows.length)status.textContent=urls.size+' 篇报道 · '+rows.length+' 条动态';
        }
      }
    }
    stream.querySelectorAll('[data-event-details][open]').forEach(details=>hydrateRecord(details.closest('[data-row]')));
    if(inCompany)syncTimelineMonth();
  }
  function syncHeader(){
    const share=document.querySelector('.radar-share-header');if(!share)return;
    const r=Router.getRoute();share.hidden=!['/','/today','/company','/briefing','/observations','/topic'].includes(r)||(r==='/today'&&params().search==='all');
  }
  async function filter(changeURL=true,selection,clear=false){
    const form=field('radar-history-filter');if(!form)return;
    clearTimeout(filterTimer);stopPaging();
    const origin=params(),sequence=++filterSequence,scope=field('radar-scope').value,f=values();
    // Preserve older bookmarked searches without exposing internal scores.
    const featured=!clear&&origin.featured==='1';
    const day=origin.date||window.RadarData.manifest.today;
    const single=scope==='today';
    let lane=single?validLane(selection??(changeURL?origin.lane:entryLane(origin))):'';
    if(single&&selection!==undefined){
      window.scrollTo({top:0,behavior:'instant'});
      screenStates.delete('#/today');
    }
    const lanes=field('radar-lanes');
    lanes.hidden=!single;
    lanes.querySelectorAll('[data-stream-lane]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.streamLane===lane)));
    if(scope==='today'){f.from=day;f.to=day;}
    if(scope==='all'){f.from='';f.to='';}
    if(scope==='week'){const d=new Date(window.RadarData.manifest.today+'T00:00:00Z');f.to=d.toISOString().slice(0,10);d.setUTCDate(d.getUTCDate()-6);f.from=d.toISOString().slice(0,10);}
    const filters=!!(f.q||f.company||f.region||f.type||f.sector||featured);
    if(changeURL){
      renderSequence++;
      const p={};
      if(origin.date||lane)p.date=day;
      if(streamBack(origin.back))p.back=origin.back;
      if(single&&(lane||selection!==undefined||origin.lane))p.lane=lane||'all';
      if(origin.v&&origin.date&&scope==='today')p.v=origin.v;
      if(/^\d{4}-(?:0[1-9]|1[0-2])$/.test(origin.calendar||''))p.calendar=origin.calendar;
      if(scope!=='today'||filters){
        p.search='all';p.scope=scope;
        if(scope==='today')p.date=day;
        if(featured)p.featured='1';
        for(const [k,v] of Object.entries(f))if(v)p[k]=v;
      }
      const fromTab=activeKey==='#/today';
      replaceRoute(routeLink('/today',p));visibleCount=20;syncHeader();
      if(fromTab&&selection!==undefined)screenStates.delete('#/today');
    }
    const digest=field('app-content').querySelector('.rd-event-return .rd-return');
    if(digest)digest.hidden=true;
    const dates=scope==='custom'&&(f.from||f.to)?f.from===f.to?f.from:[f.from||'最早',f.to||'最新'].join(' 至 '):'';
    const query=streamCriteria(f);
    field('radar-filter-context').textContent=[dates,f.company,query.region,query.type,f.sector,featured&&'精选'].filter(Boolean).map(filterLabel).join(' · ');
    form.querySelector('[data-toggle-filter]')?.classList.toggle('is-filtered',!!(f.company||f.region||f.type||f.sector||dates));
    field('radar-local').setAttribute('aria-pressed',String(f.region==='杭州'));
    field('radar-funding').setAttribute('aria-pressed',String(f.type==='融资'));
    field('radar-clear').hidden=!filters;
    const status=field('radar-result-status'),stream=field('radar-stream');
    const clock=form.querySelector?.('.rd-stream-clock');
    if(clock){clock.textContent='';clock.className='rd-stream-clock';}
    status.textContent='正在读取动态…';
    form.setAttribute('aria-busy','true');
    const current=()=>sequence===filterSequence&&Router.getRoute()==='/today'&&form===field('radar-history-filter');
    try{
      if(f.from&&f.to&&f.from>f.to){
        streamPrimaryCount=streamLinkedCount=0;currentRows=[];showRows(false,'开始日期不能晚于结束日期。');status.textContent='请调整日期';return;
      }
      // Use the exact edition for a single day, including immutable shared links.
      // Merely opening search must never switch the date or load all history.
      const compact=window.RadarData.home;
      const preview=compact&&single&&!origin.v&&day===compact.day&&day===radarLocalDay();
      document.querySelector('[data-edition-retry]')?.remove();
      if(compact&&!preview){
        const full=await completeDirectory(compact);
        if(!current())return;
        if(window.RadarData.home===compact)installDirectory(full);
      }
      const edition=preview?A.currentDaily(JSON.parse(compact.daily_json),{
        snapshot:false,day,sourceVersion:compact.source_version
      }):single?await loadDailyData(day):null;
      let records=single?dailyRows(edition,day):(await readHistory()).filter(r=>(!f.from||r.date>=f.from)&&(!f.to||r.date<=f.to));
      if(!current())return;
      if(digest)digest.hidden=!single||!records.length;
      streamNotes=new Map();
      if(single&&records.length){
        const notes=readerIndex(records,day,edition);
        for(const [anchor,note] of notes)streamNotes.set(day+'-'+anchor,note);
      }else if(!single){
        // The search index omits supporting detail. Reuse today's edition
        // already in memory only for exact matches; never mix issue versions.
        const m=window.RadarData.manifest,today=m.today,full=m.summary?.today?.fullEdition;
        if(full&&!m.dailyLoadError&&records.some(r=>r.date===today)){
          const daily=dailyRows(full,today),index=readerIndex(daily,today,full);
          const exact=new Map(daily.map(r=>[rowKey(r),r]));
          records=records.map(r=>{
            if(r.date!==today||!r.id||!r.company_entity_id)return r;
            const key=rowKey(r),match=exact.get(key);
            if(!match||r.id!==match.id||![match.company_entity_id,match.reading_group].includes(r.company_entity_id)||r.company!==match.company||
              r.link!==match.link||r.title!==match.title||r.published_date!==match.published_date)return r;
            streamNotes.set(key,index.get(A.anchor(match)));
            return match;
          });
        }
      }
      lanes.hidden=!single||!records.length;
      if(lane&&!origin.lane&&selection===undefined&&![...streamNotes.values()].some(note=>note.lane===lane)){
        lane='';
        lanes.querySelectorAll('[data-stream-lane]').forEach(button=>button.setAttribute('aria-pressed',String(!button.dataset.streamLane)));
      }
      const pool=lane?records.filter(r=>streamNotes.get(rowKey(r))?.lane===lane):records;
      populateFilters(pool);
      const {primary,linked=[],names}=streamResults(pool,f,featured);
      streamPrimaryCount=primary.length;
      streamLinkedCount=linked.length;
      currentRows=primary.concat(linked,names);
      const empty=single&&!records.length?emptyEdition(day):!records.length?'所选日期没有收录动态，请调整日期范围。':
        lane&&!pool.length?'当天这个栏目没有动态。<br><button type="button" class="radar-text-link" data-stream-lane="">查看全部动态</button>':'';
      const slot=!changeURL&&Object.hasOwn(origin,'slot');
      let target=slot?calendarTarget(window.RadarData.manifest,origin,edition):params().target;
      if(slot&&target){
        const matches=currentRows.filter(row=>A.anchor(row)===target);
        if(matches.length!==1)target='';
        else{
          const row=matches[0],key=rowKey(row);
          streamNotes.set(key,{...streamNotes.get(key),calendarTitle:readerCopy(row.event_headline)});
        }
      }
      showRows(false,empty,target);
      if(preview)refreshToday(compact,current,form);
      if(!changeURL)requestAnimationFrame(()=>{
        if(!current())return;
        restoreScreen(activeKey,target);
        if(slot&&target)stream.querySelector('.target-highlight')?.classList.add('rd-highlight');
      });
    }catch{
      if(!current())return;
      currentRows=[];
      const end=document.querySelector('[data-stream-end]');if(end)end.hidden=true;
      stream.innerHTML='<button class="radar-text-link" data-retry-history type="button">重新读取</button>';
      status.textContent=scope==='today'?'本期暂时无法读取，请重试。':'历史记录暂时无法读取，请重试。';
    }finally{if(current())form.removeAttribute('aria-busy');}
  }
  function companyPage(name,records){
    const canonical=A.canonical(name),own=records.filter(r=>A.canonical(r.company)===canonical);
    const peer=own.length===1&&A.relatedReport(own[0]);
    const all=peer?records.filter(r=>own.includes(r)||(r.reader_related_to===own[0].company_entity_id&&
      A.relatedReport(r)?.entity===own[0].company_entity_id)):own,grouped=A.grouped(all);
    const earliest=all.length>own.length?all.map(r=>r.date).sort()[0]:A.firstDay(name);
    // Within the latest day, show the item just read ahead of unrelated
    // updates. Never promote an older report into the latest date.
    const origin=screenStates.get(activeKey)?.origin;
    const i=origin?grouped.findIndex(row=>row.date===grouped[0].date&&row.observations.some(o=>A.anchor(o)===origin)):-1;
    if(i>0)grouped.unshift(grouped.splice(i,1)[0]);
    currentRows=grouped;
    const latest=all[0],names=[...new Set(all.map(r=>readerCopy(r.company)))],entity=(window.RadarData.manifest.reading_entities||[]).find(e=>e.name===canonical);
    const connected=all.length>own.length?[...new Set(all.flatMap(r=>A.archiveNames(r.company)))]:A.archiveNames(name);
    const refs=[...new Map(connected.flatMap(n=>window.RadarData.manifest.company_briefings?.[n]||[]).map(b=>[b.type+'/'+b.id,b])).values()];
    const originalCount=new Set(all.map(r=>A.safeURL(r.link)||r.article_title).filter(Boolean)).size;
    const readerTracks=Object.entries(window.RadarData.manifest.reader_tracks||{}).filter(([n])=>A.canonical(n)===canonical).flatMap(([,rows])=>rows).sort((a,b)=>b[0].localeCompare(a[0]));
    const related=trackLinks(readerTracks,grouped.length?'其他相关报道':'相关报道',!grouped.length);
    const timeline=grouped.length?'<div id="radar-stream" class="radar-timeline" aria-label="历次报道与解读"></div><div data-stream-end aria-hidden="true" hidden></div>':'';
    const months=timelineMonths(grouped),multiYear=new Set(months.map(item=>item.key.slice(0,4))).size>1,contexts=new Set(screenStates.get(activeKey)?.contexts||[]);
    const monthIndex=months.length>1?'<nav id="radar-month-index" class="radar-month-index" aria-label="按月份定位">'+months.map(item=>'<button type="button" data-timeline-month="'+esc(item.key)+'" aria-label="定位'+esc(item.key==='undated'?'未标注日期':item.key.slice(0,4)+'年'+Number(item.key.slice(5))+'月')+'" aria-current="false">'+esc(item.key==='undated'?'未标注日期':(multiYear?item.key.slice(0,4)+'年 ':'')+Number(item.key.slice(5))+'月')+'</button>').join('')+'</nav>':'';
    return '<div class="radar-company-view'+(months.length<2?' radar-single-month':'')+ '">'+profileHead(name,own)+
      '<div class="radar-company-reading-row">'+(grouped.length?'<p><strong>历次进展</strong>'+grouped.length+' 项动态'+(all.length!==grouped.length?' · '+all.length+' 条报道':'')+(originalCount?' · '+originalCount+' 篇来源':'')+(earliest&&grouped.length>1?' · 最早记录 <time>'+esc(earliest)+'</time>':'')+'</p>':'')+(window.RadarInterpretation?.control(canonical)||'')+'</div><div class="radar-company-utilities">'+
      (all.some(row=>row.identity_status==='ambiguous')?'<span>同名企业的报道分开列出</span>':'')+
      (names.length>1?'<details class="radar-company-context" data-company-context="names" '+(contexts.has('names')?'open':'')+'><summary>报道中的名称 '+names.length+'</summary><p>'+names.map(esc).join('、')+'</p>'+(entity&&A.safeURL(entity.source)?'<a href="'+esc(entity.source)+'" target="_blank" rel="noopener noreferrer">名称沿革</a>':'')+'</details>':'')+
      (refs.length?'<details class="radar-company-context" data-company-context="briefings" '+(contexts.has('briefings')?'open':'')+'><summary>简报收录 '+refs.length+'</summary><div class="radar-brief-links">'+refs.slice().reverse().map(b=>'<a href="'+esc(routeLink('/briefing',{type:b.type,id:b.id,back:location.hash.slice(1)}))+'">'+esc((b.type==='weekly'?'周简报 ':'月简报 ')+b.id)+'</a>').join('')+'</div></details>':'')+'</div>'+(window.RadarInterpretation?.panel(canonical)||'')+(window.RadarObservations?.related(canonical)||'')+'</div>'+
      (grouped.length>3?related:'')+monthIndex+timeline+(grouped.length<=3?related:'')+'</div>';
  }
  // A failed jump should return to the actual origin, including its position.
  let returnRoute='';
  function returnAfterFailure(p,route){
    const candidate=p.back||returnRoute||'/';
    const back=safeBack(candidate),section=back.split('?')[0];
    const label=({'/':'主页','/today':'动态','/observations':'观察','/weekly':'收录分布',
      '/calendar':'日历','/briefing':'简报','/topic':'文章','/company':'企业进展'})[section];
    return section===route||!label?'<a href="#/">返回主页</a>':'<a href="#'+esc(back)+'">返回'+label+'</a>';
  }
  // One route owner prevents late responses from replacing a newer screen.
  renderPage=async function(){
    saveScreen();stopPaging();clearTimeout(filterTimer);filterSequence++;
    pendingReadingRestore=null;
    if(activeKey&&activeKey!==(location.hash||'#/'))returnRoute=activeKey.slice(1);
    const seq=++renderSequence,key=location.hash||'#/',r=Router.getRoute(),p=params(),app=field('app-content');activeKey=key;
    document.title=routeTitle(r,p,window.RadarData.manifest||{});
    const saved=screenStates.get(key);let autoReading=null;visibleCount=saved?.count||20;
    Router.updateNavActive();syncHeader();
    if(window.RadarData.error){app.innerHTML=Views.error(window.RadarData.error.message);return;}
    if(!window.RadarData.loaded){app.innerHTML=Views.loading();return;}
    const current=()=>seq===renderSequence&&key===(location.hash||'#/');
    const mount=html=>{if(!current())return false;app.innerHTML=html;return true;};
    window.scrollTo({top:0,behavior:'instant'});
    try{
      const state=window.RadarData;
      const plainFeed=location.hash==='#/today'&&!location.search;
      if(state.home&&((!ordinaryRadarHome()&&!plainFeed)||state.home.day!==radarLocalDay())){
        mount(r==='/company'?companyShell(p.name||''):Views.loading());
        const full=await completeDirectory(state.home);
        if(!current())return;
        installDirectory(full);
        document.title=routeTitle(r,p,state.manifest);
      }
      const m=state.manifest;
      if(r==='/'&&p.date&&p.date!==m.today){
        mount(Views.loading());
        const historical=await loadDailyData(p.date,{snapshot:false});
        if(seq!==renderSequence)return;
        if(/^event-track-\d+$/.test(p.target)){
          const matches=trackRows(historical,p.view).filter(row=>row.event_headline&&trackKey(row.event_headline)===p.target);
          p.target=matches.length===1?A.anchor(matches[0]):'';
        }
        if(Object.hasOwn(p,'slot'))p.target=calendarTarget(m,p,historical);
        const issue=editionDigest(m,historical,p.date,false,p.target);
        const month=p.date.slice(0,7);
        if((Object.hasOwn(p,'slot')||p.calendar===month)&&/^\d{4}-(?:0[1-9]|1[0-2])-\d{2}$/.test(p.date)){
          const back=routeLink('/calendar',{month});
          const label='← 返回'+month.slice(0,4)+'年'+Number(month.slice(5))+'月日历';
          mount(issue);
          const link=app.querySelector('.rd-issue > .rd-return');
          if(link){
            link.href=back;link.textContent=label;link.classList.add('rc-history-return');
            link.parentElement.classList.add('rd-from-archive');
          }else{
            app.insertAdjacentHTML('afterbegin','<a class="rc-history-return" href="'+esc(back)+'">'+label+'</a>');
          }
          const stamp=document.createElement('time');
          stamp.dateTime=p.date;stamp.textContent=Number(month.slice(5))+'月'+Number(p.date.slice(8))+'日收录';
          app.querySelector('.rc-history-return').append(stamp);
        }else mount(issue);
      }else if(r==='/')mount(Views.home(m));
      else if(r==='/calendar')mount(Views.calendar(m,p.month));
      else if(r==='/today'){
        const day=p.date||m.today;mount((!p.date&&!p.search?editionNotice({...m,dailyLoadError:false}):'')+toolbar(p,day));
        if(saved){field('radar-filter-more').hidden=!saved.advanced;document.querySelector('[data-toggle-filter]').setAttribute('aria-expanded',String(saved.advanced));}
        await filter(false);return;
      }else if(r==='/company'){
        mount(companyShell(p.name||''));
        const records=await readCompany(p.name||'');if(!current())return;
        if(p.name)document.title=readerCopy(window.RadarObservations?.displayName(p.name)||p.name)+'｜企业档案｜寻龙雷达';
        mount(companyPage(p.name||'',records));if(currentRows.length)showRows(true);
        const subject=A.canonical(p.name||'');
        const articleRequest=p.reading==='1'&&m.company_interpretations?.[subject]?.has_article;
        if(articleRequest||(saved?saved.aiOpen:p.reading==='1'))autoReading=subject;
      }else if(r==='/observations'||r==='/topic'){
        mount(window.RadarObservations.loading());const observations=await window.RadarObservations.read();if(seq!==renderSequence)return;
        mount(r==='/topic'?window.RadarObservations.topic(observations,p):window.RadarObservations.hub(observations,p,!p.view&&!p.q?excluded=>watchDirectory(m,excluded):''));
      }else if(r==='/weekly'){
        const weeks=m.available_weeks||[],week=weeks.includes(p.week)?p.week:m.current_week;
        const back=/^\/observations(?:\?|$)/.test(p.back||'')?p.back:'/observations';
        const range=A.weekRange(week);
        mount('<section class="journal-loading" aria-busy="true"><h1>收录分布</h1><p role="status">正在读取本周动态…</p><ul aria-hidden="true"><li></li><li></li></ul></section>');
        const index=await readHistory().catch(()=>null);
        if(seq!==renderSequence)return;
        const rows=index?.filter(r=>r.date>=range.from&&r.date<=range.to);
        // History may contain approved extra reports from older weeks, but a
        // subset smaller than the known published total is not a full week.
        const expected=m.weekly_counts?.[week]?.events;
        const complete=rows&&(Number.isInteger(expected)?rows.length>=expected:rows.length>0);
        mount(Views.weekly({current_week:week},weeks,complete?rows:null,back));
      }else if(r==='/briefing'){
        const type=p.type==='monthly'?'monthly':'weekly',aliases=m.briefing_aliases||{};
        if(!m.briefings||Date.now()-m.briefingsReadAt>60000){
          mount(Views.loading());
          try{
            m.briefings=await loadBriefingsIndex();
            m.briefingsReadAt=Date.now();
          }catch{
            if(!p.id)throw Error('暂时无法读取简报目录，请重试。');
            m.briefings=null;
          }
          if(seq!==renderSequence)return;
          document.title=routeTitle(r,p,m);
        }
        const available=(m.briefings?.[type]||[]).filter(id=>!aliases[id]),id=p.id||available[0];
        const notice=m.briefings?briefingNotice(type,available,id):'<p class="radar-edition-note">简报目录暂不可用，仅显示指定期次。</p>';
        if(!id){
          const other=type==='weekly'?'monthly':'weekly';
          mount(notice+'<a class="radar-text-link" href="#/briefing?type='+other+'">查看'+(other==='weekly'?'周报':'月报')+' →</a>');
          return;
        }
        mount(Views.loading());
        const data=await loadBriefingData(type,aliases[id]||id);if(seq!==renderSequence)return;
        mount((p.back?'<a class="radar-text-link radar-back" href="#'+esc(safeBack(p.back))+'">← 返回企业记录</a>':'')+notice+briefingDirectory(data,Views.briefing(data,available,type)));
      }else throw Error('页面未找到');
      if(seq===renderSequence)requestAnimationFrame(()=>{
        if(seq!==renderSequence)return;restoreScreen(key,p.target);
        if(autoReading&&!window.RadarComponents?.openReading(autoReading)){pendingReadingRestore={key,saved};window.RadarInterpretation?.open(autoReading);}
      });
    }catch(error){if(seq===renderSequence){
      if(r==='/company'&&p.name&&selectProfile(p.name,[])){mount(companyShell(p.name,true));return;}
      mount('<div class="radar-empty" role="alert">'+esc(error.message||'内容暂时无法读取')+'<p><button class="radar-text-link" type="button" data-retry-page>重新读取</button> · '+returnAfterFailure(p,r)+'</p></div>');}}
  };
  // A restored mobile tab must not hold yesterday's compact issue indefinitely.
  function checkHomeDate(){
    const home=window.RadarData?.home;
    if(home&&(ordinaryRadarHome()||Router.getRoute()==='/today')&&home.day!==radarLocalDay()&&document.visibilityState==='visible')renderPage();
  }
  window.addEventListener('pageshow',checkHomeDate);
  document.addEventListener('visibilitychange',checkHomeDate);
  // URLSearchParams also correctly decodes spaces and names containing '&'.
  Router.getQueryParams=function(){
    const p=Object.fromEntries(new URLSearchParams((location.hash.split('?')[1]||'')));
    if(!p.search&&['q','company','region','type','sector','from','to'].some(key=>p[key])){
      p.search='all';
      if(p.date&&!p.from&&!p.to){p.from=p.date;p.to=p.date;}
    }
    return p;
  };
  const nav=Router.updateNavActive;
  Router.updateNavActive=function(){nav.call(this);const route=this.getRoute();if(route==='/company'){document.querySelector('[data-route="'+(/^\/(observations|topic)/.test(params().back||'')?'/observations':'/today')+'"]')?.classList.add('active');}if(route==='/topic'||route==='/weekly')document.querySelector('[data-route="/observations"]')?.classList.add('active');document.querySelectorAll?.('.nav-item').forEach(item=>{if(item.classList.contains('active'))item.setAttribute('aria-current','page');else item.removeAttribute('aria-current');});};
  document.addEventListener('click',e=>{
    // Keep metadata and whitespace tappable without putting a link inside a
    // disclosure control. Enter and Space still use the native summary.
    const byline=e.target.closest('.rd-story>.rd-identity,.rd-story>.rd-fund,.radar-dynamic-item>.rd-flash-byline,.rd-event-story>.rd-flash-owner');
    if(byline&&!e.target.closest('a')){
      byline.parentElement.querySelector('details>summary')?.click();
      return;
    }
    const copy=e.target.closest('[data-copy-name]');
    if(copy){
      const name=copy.dataset.copyName;
      const fallback=()=>{
        const text=document.createElement('input');
        text.type='text';text.readOnly=true;text.value=name;text.className='rd-select-name';
        text.setAttribute('aria-label','长按复制名称');
        copy.replaceWith(text);text.focus({preventScroll:true});text.select();text.setSelectionRange(0,name.length);
      };
      if(navigator.clipboard?.writeText)navigator.clipboard.writeText(name).then(()=>{
        copy.dataset.label||=copy.textContent;copy.textContent='已复制';setTimeout(()=>{copy.textContent=copy.dataset.label;},1800);
      },fallback);
      else fallback();
      return;
    }
    if(e.target.closest('[data-edition-retry] button')){saveScreen();filter(false);return;}
    if(e.target.closest('[data-retry-page]'))renderPage();
    const compact=e.target.closest('[data-company-card]');if(compact)Router.navigate(companyLink(compact.dataset.companyCard).slice(1));
    const lane=e.target.closest('[data-stream-lane]');
    if(lane)filter(true,lane.dataset.streamLane);
    const toggle=e.target.closest('[data-toggle-filter]');
    if(toggle){const box=field('radar-filter-more');box.hidden=!box.hidden;toggle.setAttribute('aria-expanded',String(!box.hidden));saveScreen();}
    if(e.target.closest('[data-clear-filter]')){
      ['radar-filter-input','radar-company','radar-region','radar-type','radar-type-name','radar-sector'].forEach(id=>field(id).value='');
      field('radar-custom-type').hidden=true;filter(true,undefined,true);
    }
    if(e.target.closest('#radar-local')){
      const region=field('radar-region');region.value=region.value==='杭州'?'':'杭州';filter();
    }
    if(e.target.closest('#radar-funding')){
      const type=field('radar-type');
      type.value=type.value==='融资'?'':'融资';
      field('radar-type-name').value='';filter();
    }
    if(e.target.closest('[data-retry-history]'))filter(false);
    if(e.target.closest('[data-retry-record]'))hydrateRecord(e.target.closest('[data-row]'));
    const month=e.target.closest('[data-timeline-month]');if(month)jumpTimelineMonth(month.dataset.timelineMonth);
    const expand=e.target.closest('[data-event-details]>summary')||e.target.closest('[data-expand-record]');
    if(expand){
      e.preventDefault();
      const details=expand.matches?.('[data-expand-record]')?expand.closest('[data-row]').querySelector('[data-event-details]'):expand.parentElement;
      details.open=true;
      details.querySelector('.radar-event-body').focus({preventScroll:true});
    }
    const collapse=e.target.closest('[data-collapse-record]');
    if(collapse){
      const details=collapse.closest('[data-event-details]'),article=details.closest('[data-row]');
      details.open=false;
      details.querySelector('summary').focus({preventScroll:true});
      if(article.getBoundingClientRect().top<64)article.scrollIntoView({block:'start',behavior:'auto'});
      saveScreen();
    }
  });
  document.addEventListener('toggle',e=>{if(e.target.matches?.('[data-event-details]')&&e.target.open)hydrateRecord(e.target.closest('[data-row]'));if(e.target.matches?.('[data-company-context]')&&e.target.isConnected)saveScreen();},true);
  document.addEventListener('keydown',e=>{const compact=e.target.closest('[data-company-card]');if(compact&&(e.key==='Enter'||e.key===' ')){e.preventDefault();Router.navigate(companyLink(compact.dataset.companyCard).slice(1));}});
  document.addEventListener('submit',e=>{
    if(e.target.id!=='radar-history-filter')return;
    e.preventDefault();
    const {from,to}=values();
    if(field('radar-scope').value!=='custom'||!from||!to||from<=to){
      const panel=field('radar-filter-more');
      if(!panel.hidden){
        panel.hidden=true;
        const toggle=e.target.querySelector('[data-toggle-filter]');
        toggle.setAttribute('aria-expanded','false');
        toggle.focus({preventScroll:true});
      }else field('radar-filter-input').blur();
      window.scrollTo({top:0,behavior:'instant'});
    }
    filter();
  });
  document.addEventListener('input',e=>{
    if(['radar-filter-input','radar-company','radar-type-name'].includes(e.target.id)){clearTimeout(filterTimer);filterTimer=setTimeout(()=>filter(),180);}
    if(['radar-from','radar-to'].includes(e.target.id))filter();
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='radar-scope'){
      const custom=e.target.value==='custom';field('radar-date-range').hidden=!custom;
      if(custom){
        field('radar-filter-more').hidden=false;
        document.querySelector('[data-toggle-filter]').setAttribute('aria-expanded','true');
        field('radar-from').focus();
      }
      filter();
    }else if(e.target.id==='radar-type'){
      const custom=e.target.value==='__detail__';field('radar-custom-type').hidden=!custom;
      field('radar-type-name').value='';if(custom)field('radar-type-name').focus();
      filter();
    }else if(['radar-company','radar-region','radar-type-name','radar-sector','radar-from','radar-to'].includes(e.target.id))filter();
  });
  document.addEventListener('DOMContentLoaded',()=>{history.scrollRestoration='manual';try{for(const [k,v] of JSON.parse(sessionStorage.getItem('radar-reading-state')||'[]'))screenStates.set(k,v);}catch{}});
  window.addEventListener('pagehide',saveScreen);
  let timelineScrollPending=false;
  window.addEventListener('scroll',()=>{if(!field('radar-month-index')||timelineScrollPending)return;timelineScrollPending=true;requestAnimationFrame(()=>{timelineScrollPending=false;syncTimelineMonth();});},{passive:true});
  function onReadingPaint(){
    if(!pendingReadingRestore||pendingReadingRestore.key!==activeKey)return;
    const {key,saved}=pendingReadingRestore;pendingReadingRestore=null;
    if(saved?.aiDetails){const details=document.querySelector('[data-ai-details]');if(details)details.open=true;}
    requestAnimationFrame(()=>{if(activeKey===key)restoreScreen(key,params().target);});
  }
  window.RadarReading={readerCopy,onReadingPaint,briefingNotice,editionNotice,eventLink,companyLink,streamRow,dailyRows,readCompany,companyPage,timelineMonths,jumpTimelineMonth,replaceRoute};
})();
