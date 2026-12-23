# 《一平方米》F5 升降平台 / F6 天桥 专用 CG 生图单

只写单子，不含生成结果。两张都是第一关关键节点的 E 风格叙事 CG，替换当前占位的 `cgAsset`；不改触发、时长、跳过与计数器逻辑。

- 依据：[style-guide.md](style-guide.md)（v2，D + E 风格）、[frictions.ts](../../src/walkable/frictions.ts)（F5/F6 文案、CG 字段与状态口径）、[walkable-level1-full-design-v1.md](../design/walkable-level1-full-design-v1.md)（F5/F6 规格）、[f5-f6-regen-brief.md](f5-f6-regen-brief.md)（尺寸、命名与 manifest 写法）、[handoff.md](../handoff.md)（资产映射与下一步）。
- 工具：豆包 / seedream 文生图，没有参考图输入，也没有独立的负面提示词字段。负面串直接接在提示词末尾，输出 2560×1440 JPEG。
- 通用要求：2560×1440（16:9），JPEG；E 卡通 CG（关键节点叙事插画，比游戏内 D 风格更细、更电影感，但仍是粗轮廓、简化形体、暖灰底加少量高识别色）；左上主光、投影朝右下；无文字、无真实品牌；现实复杂度；主障碍一眼可读；不怜悯、不励志、不做第一人称代言。
- 播放器叠字位置：F2–F6 的 CG 独白由 DOM 叠加在**底部**（左右各留 64px，底部 48px，两行，最大宽度约画面 80%），顶部有「计数器暂停」与跳过按钮。因此两张图**底部约 1/4 留成平整、细节少的地面**（左下不放重要细节），**顶部约 8% 只放天花板 / 天空**，重要信息不贴边。
- 主角统一设定（与现有 CG 一致）：二十多岁年轻人，黑色短发，雾霾蓝外套 `#759EBB`、深灰长裤 `#636063`、白色运动鞋 `#FFFDF9`，卡其色帆布包 `#E4B891` 斜挎（右肩到左腰、包在左腰），轻量手动轮椅（黑色坐垫靠背、灰色金属车架、大后轮带推圈、小前万向轮）。表情平静或略显无奈，不悲伤、不哭泣、不愤怒、不做戏剧化求助动作。
- 文件命名（不沿用旧编号，避免与现有 CG 错位）：F5 = `cg-f5-lift-platform.jpg`，F6 = `cg-f6-overpass-stairs.jpg`。**不要覆盖**现有 `cg-f6-subway-stairs.jpg`（它是 F4 的 CG）。
- 出图后前端只改 `src/walkable/frictions.ts` 的 `cgAsset`、`cgPlaceholder`、`cgAriaLabel`（F5/F6 改为新文件名，`cgPlaceholder: false`），不改流程与文案。

---

## 1. F5 专用 CG：站厅→站台升降平台停运

### 用途 / 尺寸

第一关 F5 的叙事 CG：地铁站厅通往站台的升降平台停运，旁边只剩通往下层站台的台阶。2560×1440，JPEG（16:9），原图留档。

- 对应摩擦点：`F5 站厅→站台升降平台停运`；`platformLiftState` 始终 `out_of_service`，画面不把平台画成已修好。
- 播放时独白（已定，不烘进图）：
  1. “站厅到站台的升降平台停着。”
  2. “等工作人员启动备用平台，或走到站台另一端。”
- 文件命名：`cg-f5-lift-platform.jpg`
- 插入位置：`public/art/cg-f5-lift-platform.jpg`

### 构图

- 16:9 横构图，略俯视的斜侧视角，像站在站厅一侧看向升降平台。
- 中景偏左：主角坐在轮椅上，侧后方对镜头、面向升降平台，轮椅底部落在画面高度约 72% 处；人与轮椅占画面高度约 40%。
- 中景偏右：停运的封闭式无障碍升降平台（主体障碍），金属门关闭，门前横着黄黑斜纹维护围栏和松垂维护带，门框上方一排圆形琥珀灯亮着，门右侧墙上是蓝底白色轮椅图标牌与扳手图形小牌，入口旁立一块只画红叉的小立牌。
- 右侧中远景：一段向下通往站台的宽台阶，不锈钢扶手；台阶下方可见站台层地面与远处一列停靠的地铁列车（米白 + 青蓝车身，无文字无品牌）。
- 背景：站厅立柱、墙面青蓝色带 `#57AEB3`，浅暖灰地砖，顶部灯带；远处有一名背双肩包的通勤者正走下台阶（很小的背影，不抢主体）。
- 底部约 1/4：相对平整、颜色偏深暖灰的站厅地面，左下不放重要细节，留给两行独白。
- 顶部约 8%：只放天花板与灯带，不放关键信息；左右边缘 5% 内不放关键信息。

### 画面要素

- 主障碍：关闭的升降平台门 + 黄黑斜纹围栏/维护带 + 亮着的琥珀灯 + 旁边只能走台阶的落差。
- 标识：蓝底白色轮椅图标牌、扳手图形小牌、只画红叉的小立牌（互相矛盾：轮椅图标指向停运平台，红叉表示不可用）；全部只用图形符号。
- 现实复杂度：地砖磨损污渍、墙角水渍裂纹、金属门划痕手印、围栏一角贴胶带、地面一小摊雨水脚印与一片带进来的落叶、立柱上撕掉告示后的胶痕（不可读色块）、折叠的维修围挡与旧纸箱。
- 色板：暖灰为底；高识别色只用在站厅青蓝 `#57AEB3`、琥珀灯 `#FFC532`、黄黑斜纹 `#FFC42F` + `#3D4158`、无障碍图标蓝 `#1685C8`、轮椅图标牌；其余保持暖灰。

### 情绪

停住、安静、被设施卡在原地；是「又要等 20 分钟，或者绕到站台另一端」的漫长感，不是绝望，也不需要被同情。画面空旷但不阴森，灯光是日常站厅的普通亮度。

### 中文 seedream 提示词

```text
【用途】浏览器游戏《一平方米》第一关 F5 的叙事 CG：地铁站厅里，从站厅下到站台的升降平台停运，旁边只剩通往下层站台的台阶；风格锁定 E 卡通 CG（关键节点叙事插画）。

一张 16:9 横构图叙事插画，略俯视的斜侧视角，像站在站厅一侧看向升降平台。中景偏右是一座地铁站厅通往站台的封闭式无障碍升降平台：银灰色金属门关闭，门前横着一条黄黑相间的斜纹维护围栏和一条松垂的维护带；门框上方一排圆形指示灯亮着琥珀色（#FFC532）；门右侧墙上有一块蓝底白色轮椅图标牌，下面一块只画着扳手图形的小牌；平台入口旁立着一块只画着一个红叉的小立牌。平台右侧是一段向下通往站台的宽台阶，带不锈钢扶手；台阶下方能看到站台层地面和远处一列停靠的地铁列车（米白与青蓝车身，无文字无品牌）。站厅立柱和墙面有青蓝色（#57AEB3）色带，地面是浅暖灰地砖，顶部是普通站厅灯带。

主角：一位二十多岁的年轻人坐在轻量手动轮椅上，位于画面中景偏左，侧后方对着镜头、面向停运的升降平台；黑色短发，雾霾蓝外套（#759EBB）、深灰长裤（#636063）、白色运动鞋（#FFFDF9），卡其色帆布包（#E4B891）斜挎在左腰；双手放在轮椅扶手上，安静地看着停运的平台，表情平静、略显无奈，不悲伤、不哭泣、不愤怒。画面右侧远处有一名背双肩包的通勤者正走下台阶，只是很小的背影，不抢主体。

现实复杂度：站厅是被人流用了很多年的样子——地砖有磨损和污渍，墙角和踢脚线有水渍与裂纹，金属门有划痕和手印，围栏一角贴着胶带，地面有一小摊雨水脚印和一片被带进来的落叶，立柱上贴着一张只剩胶痕的旧告示（只有不可读的色块和胶带痕），平台入口旁放着一个折叠的维修围挡和一只旧纸箱。底线：停运的升降平台、琥珀灯、黄黑斜纹围栏、旁边的下行台阶和轮椅使用者一眼能读出来。

风格：E 卡通 CG——清晰的深蓝灰轮廓线（#1C2B3D，线宽比游戏内场景略细）、简化但有细节的形体、赛璐璐式明暗分块加少量柔和渐变、暖灰色基调、电影感构图；不要低幼、不要像素风、不要写实照片。

光影：主光来自画面左上方（站厅顶部灯带），柔和偏暖；所有物体投影朝右下，硬边为主；青蓝与琥珀作为高识别色，其余保持暖灰；不出现强烈霓虹、不出现彩色射灯。

无文字：画面中不出现任何文字、字母、数字、招牌字样、线路名、站名或屏幕字符；所有标识只用图形符号（轮椅图标、扳手图标、红叉、箭头、指示灯、斜纹带）；不出现真实地铁品牌、logo 或可辨认的真实线路标志。

构图：主体（轮椅使用者和停运的升降平台）位于画面中上部，占画面高度的上三分之二；画面底部约四分之一保留为相对平整、细节较少的站厅地面，左侧底部不放重要细节；顶部约 8% 只放天花板和灯带，重要信息不贴住上边缘和左右边缘 5% 以内。

画面中不要出现：文字、字母、数字、屏幕字符、线路名、站名、招牌字、涂鸦、乱码；真实品牌 logo、真实地铁标志、可辨认的真实车站；人物正脸大特写、悲伤表情、哭泣、愤怒、伸手求助的戏剧化动作；自动扶梯、直升电梯轿厢内部、打开的平台门、绿色指示灯、被移开的围栏；明亮的绿色；像素风、写实照片质感、3D 渲染质感、低幼 Q 版；渐变模糊阴影、柔和光晕、镜头光斑、强霓虹；方向不一致的投影；画面底部叠字或水印。
```

### 英文关键词

```text
E-style cartoon narrative CG, 16:9 cinematic illustration, slightly top-down three-quarter view inside a subway station concourse, out-of-service accessible platform lift with closed stainless steel gate, yellow-black hazard barrier tape across the entrance, row of amber indicator lights lit, blue wheelchair pictogram plate and small wrench icon plate on the wall, standing sign with a single red cross, wide stairway descending to the platform beside the lift, stainless handrail, platform below and a distant metro train in cream and teal, teal station column band #57AEB3, warm gray floor tiles, young adult wheelchair user in dusty blue jacket #759EBB dark gray pants white sneakers khaki canvas bag, manual wheelchair, seen from behind three-quarter view facing the lift, calm slightly resigned expression, one distant commuter with backpack walking down the stairs, worn tiles, stains, cracks, scratches, tape, small puddle, fallen leaf, old torn notice with no readable text, folded maintenance barrier and cardboard box, clean uncluttered floor in the bottom quarter, thick dark navy outline #1C2B3D, simplified detailed shapes, cel shading with subtle soft gradients, warm gray palette, amber #FFC532 and teal accents, single key light from upper left, hard-edged shadows to lower right, no text, no brand logos
```

### 负面串

```text
文字、字母、数字、屏幕字符、线路名、站名、招牌字、涂鸦、乱码；真实品牌 logo、真实地铁标志、可辨认的真实车站；人物正脸大特写、悲伤表情、哭泣、愤怒、伸手求助的戏剧化动作；自动扶梯、直升电梯轿厢内部、打开的平台门、绿色指示灯、被移开的围栏；明亮的绿色；像素风、写实照片质感、3D 渲染质感、低幼 Q 版；渐变模糊阴影、柔和光晕、镜头光斑、强霓虹；方向不一致的投影；画面底部叠字或水印
```

### 验收点

1. 尺寸 2560×1440，JPEG，原图留档。
2. 主障碍可读：升降平台门关闭、琥珀灯亮、黄黑斜纹围栏/维护带在入口、旁边是下行台阶；不出现自动扶梯或已开启的平台。
3. 主角与现有 CG 一致：发型、雾霾蓝外套、深灰长裤、白鞋、卡其帆布包在左腰、手动轮椅；表情平静，不做戏剧化求助动作。
4. 标识只用图形：轮椅图标、扳手、红叉、指示灯、斜纹带；全图无可读文字、字母、数字或真实品牌。
5. 现实复杂度：磨损污渍、裂纹、划痕、胶带、落叶、水渍、旧告示胶痕、纸箱/维修围挡至少各一处。
6. 光影：主光左上、投影朝右下、方向一致；暖灰底，青蓝与琥珀只作点缀。
7. 叠字安全区：底部约 1/4 平整少细节、左下无关键信息；顶部约 8% 无关键信息；关键主体不贴边。
8. 缩到 1280×720 并叠上两行独白后，升降平台、琥珀灯、围栏、台阶仍能一眼分辨，文字不压住轮椅与平台门。
9. 兜底：最多重试 3 次；出现自动扶梯、平台门打开、绿灯、可读文字或品牌时，不入库。

### manifest 行（出图入库后追加到 `docs/art/manifest.csv` 与 `public/art/manifest.csv`）

```csv
cg-f5-lift-platform.jpg,2560×1440,F5 全屏「站厅→站台：升降平台停运，只剩旁边的下行台阶」（室内站厅·E 风格）,无（全屏 CG，16:9；底部约 1/4 留空叠独白）,AI 生成 seedream 5.0 Flash；提示词 f5-f6-cg-brief.md 第 1 节「中文 seedream 提示词」原文；原始输出 2730×1536 留档 raw/cg-f5-lift-attempt-1.jpg，缩放到 2560×1440,豆包 AI（提示词：f5-f6-cg-brief.md）,AI 生成（seedream），商用前确认平台条款
```

> 原始输出留档路径按实际文件名填写；若未留档，来源栏写明「原始输出未留档，直接输出 2560×1440」。

---

## 2. F6 专用 CG：侧门天桥只有台阶、没有坡道

### 用途 / 尺寸

第一关 F6 的叙事 CG：小区侧门外的人行天桥只有台阶、没有坡道；右侧远处是地面斑马线（选项 A 的绕行方向），台阶旁有路人（选项 B 的求助对象暗示）。2560×1440，JPEG（16:9），原图留档。

- 对应摩擦点：`F6 侧门天桥 / 地下通道无坡道`；`bridgeState` 始终 `stairs_only`，画面不把天桥画成有坡道或已修好。
- 播放时独白（已定，不烘进图）：
  1. “侧门外的天桥只有台阶，没有坡道。”
  2. “绕地面斑马线，或者请路人抬一把。”
- 文件命名：`cg-f6-overpass-stairs.jpg`（**不要覆盖** `cg-f6-subway-stairs.jpg`，后者是 F4 的 CG）
- 插入位置：`public/art/cg-f6-overpass-stairs.jpg`
- 口径说明：F6 场景道具曾因「约 12 级 vs 设计 8 级」被拒；本 CG **不绑定台阶级数**，只要求「向上的台阶、完全没有坡道/升降平台、顶棚完整」一眼可读，不要画成自动扶梯。

### 构图

- 16:9 横构图，略俯视的斜侧视角，站在小区侧门外的人行道上看向天桥入口。
- 中景偏右：人行天桥入口，一段宽混凝土台阶从人行道向上延伸（台阶数不硬性要求，约十几级），两侧米灰混凝土侧墙 + 深灰金属扶手，上方米白色轻型顶棚和细立柱；台阶边缘是磨旧的黄黑斜纹防滑条；台阶口完全敞开，**没有任何坡道、斜坡或升降平台**。
- 左侧：小区侧门——旧围墙、半开的铁艺侧门、门卫室一角，墙面有褪色宣传栏（只有不可读色块）。
- 中景偏左：主角坐在轮椅上，位于台阶下方，侧后方对镜头、抬头看向台阶；轮椅底部落在画面高度约 72% 处；人与轮椅占画面高度约 38%。
- 右侧中远景：地面道路与一条斑马线（选项 A 的绕行方向），不抢主体；天桥另一侧落地方向的远处露出地铁口的一角青蓝色顶棚 `#57AEB3`，暗示过了桥就是 B 口。
- 人物：右侧人行道上一位拎着菜袋的路人正走过，中景小人物，尚未伸手帮忙（这是选择前画面，不提前演出求助结果）。
- 标识：台阶旁立一块蓝底白色轮椅图标牌、箭头指向台阶；旁边一块只画着红叉的小立牌，两块牌子互相矛盾。
- 底部约 1/4：相对平整、细节较少的人行道 / 路面，左下不放重要细节，留给两行独白。
- 顶部约 8%：只放天空与顶棚上沿，不放关键信息；左右边缘 5% 内不放关键信息。

### 画面要素

- 主障碍：向上延伸的台阶 + 完全缺失的坡道/升降平台 + 天桥顶棚；台阶口敞开（不是被围挡封死）。
- 标识：蓝底白色轮椅图标牌 + 箭头、只画红叉的小立牌；全部只用图形符号。
- 现实复杂度：台阶磨损裂纹、扶手掉漆生锈、顶棚褪色锈迹、墙皮脱落与小广告撕除胶痕、墙根杂草、落叶、一小摊积水、砖头与木板临时垫平的修补、侧门旁一辆旧自行车（不挡主台阶）、地上烟头与踩扁纸杯。
- 色板：暖灰为底；高识别色只用远处地铁口青蓝 `#57AEB3`、无障碍图标蓝 `#1685C8`、黄黑斜纹 `#FFC42F` + `#3D4158`、红叉（全图唯一红色点）；其余保持暖灰。

### 情绪

下午偏暖的斜阳里，又一次被「只有台阶」挡住的无奈与疲惫；平静、克制，不悲情、不说教。画面保留一点日常烟火气（路人、菜袋、侧门、旧墙），让「绕还是求人」的两难自然成立。

### 中文 seedream 提示词

```text
【用途】浏览器游戏《一平方米》第一关 F6 的叙事 CG：小区侧门外的人行天桥只有台阶、没有坡道；风格锁定 E 卡通 CG（关键节点叙事插画）。

一张 16:9 横构图叙事插画，略俯视的斜侧视角，站在小区侧门外的人行道上看向天桥入口。中景偏右是一座人行天桥入口：一段宽混凝土台阶从人行道向上延伸，两侧是米灰色混凝土侧墙和深灰色金属扶手，台阶上方是米白色轻型顶棚和四根细立柱；台阶边缘贴着磨旧的黄黑斜纹防滑条；台阶口完全敞开，没有任何坡道、斜坡或升降平台。左侧是小区侧门：旧围墙、一扇半开的铁艺侧门和门卫室一角，墙面有一块褪色的宣传栏（只有不可读的色块）。右侧中远景是地面道路和一条斑马线，不抢主体；天桥另一侧落地方向的远处露出地铁口的一角青蓝色顶棚（#57AEB3）。台阶旁立着一块蓝底白色轮椅图标牌，牌上的箭头指向台阶；旁边一块只画着红叉的小立牌，两块牌子互相矛盾。

主角：一位二十多岁的年轻人坐在轻量手动轮椅上，位于画面中景偏左、台阶下方，侧后方对着镜头、抬头看向台阶；黑色短发，雾霾蓝外套（#759EBB）、深灰长裤（#636063）、白色运动鞋（#FFFDF9），卡其色帆布包（#E4B891）斜挎在左腰；双手放在轮椅扶手上，表情平静、略显无奈，不悲伤、不哭泣、不愤怒。画面右侧人行道上有一位拎着菜袋的路人正走过，只是中景小人物，尚未伸手帮忙。

现实复杂度：天桥和侧门是被人用了很多年的样子——台阶有磨损、裂纹和污渍，扶手掉漆生锈，顶棚褪色并有锈迹，墙皮脱落、贴着小广告撕掉后的胶痕，台阶角落和墙根有杂草、落叶和一小摊积水，台阶边有一处用砖头和木板临时垫平的修补，侧门旁停着一辆旧自行车（不挡主台阶），地上有一两个烟头和一只被踩扁的纸杯。底线：向上的台阶、完全没有坡道、轮椅使用者和天桥顶棚一眼能读出来。

风格：E 卡通 CG——清晰的深蓝灰轮廓线（#1C2B3D，线宽比游戏内场景略细）、简化但有细节的形体、赛璐璐式明暗分块加少量柔和渐变、暖灰色基调、电影感构图；不要低幼、不要像素风、不要写实照片。

光影：主光来自画面左上方的下午斜阳，光线偏暖；所有物体投影朝右下，硬边为主；天空是浅暖灰到淡米色的柔和渐变，没有强烈晚霞；整体暖灰，青蓝只用在远处地铁口顶棚和轮椅图标牌上，红叉是画面里唯一的红色点。

无文字：画面中不出现任何文字、字母、数字、招牌字样、站名或屏幕字符；所有标识只用图形符号（轮椅图标、箭头、红叉、斜纹条）；不出现真实品牌 logo 或真实地铁标志。

构图：主体（轮椅使用者、天桥台阶与顶棚）位于画面中上部，占画面高度的上三分之二；画面底部约四分之一保留为相对平整、细节较少的人行道与路面，左侧底部不放重要细节；顶部约 8% 只放天空和顶棚上沿，重要信息不贴住上边缘和左右边缘 5% 以内。

画面中不要出现：文字、字母、数字、招牌字、站名、涂鸦、乱码；真实品牌 logo、真实地铁标志、可辨认的真实车站；无障碍坡道、斜坡、升降平台、电梯轿厢、自动扶梯；被围挡封死的台阶口；人物正脸大特写、悲伤表情、哭泣、愤怒、伸手求助或抬轮椅的动作；车辆挡住主台阶；明亮的绿色；像素风、写实照片质感、3D 渲染质感、低幼 Q 版；渐变模糊阴影、柔和光晕、镜头光斑、强烈晚霞；方向不一致的投影；画面底部叠字或水印。
```

### 英文关键词

```text
E-style cartoon narrative CG, 16:9 cinematic illustration, slightly top-down three-quarter view outside a residential side gate, pedestrian overpass entrance with a wide concrete stairway going up, concrete side walls, dark metal handrails, light cream canopy on four thin posts, worn yellow-black anti-slip strips on step edges, stairs completely open with no ramp and no lift, old compound wall and half-open iron side gate on the left, faded notice board with unreadable color blocks, ground-level zebra crossing in the right middle distance, distant teal subway entrance canopy #57AEB3 across the overpass, blue wheelchair pictogram plate with arrow pointing at the stairs, small standing sign with a single red cross, young adult wheelchair user in dusty blue jacket #759EBB dark gray pants white sneakers khaki canvas bag, manual wheelchair, seen from behind three-quarter view looking up at the stairs, calm slightly resigned expression, passerby with grocery bag walking on the right sidewalk, worn steps, cracks, peeling paint, rust, faded canopy, weeds, fallen leaves, small puddle, makeshift brick and plank repair, old bicycle, cigarette butts and crushed paper cup, clean uncluttered sidewalk in the bottom quarter, thick dark navy outline #1C2B3D, simplified detailed shapes, cel shading with subtle soft gradients, warm gray palette, warm afternoon sunlight from upper left, hard-edged shadows to lower right, no text, no brand logos, no ramp, no escalator
```

### 负面串

```text
文字、字母、数字、招牌字、站名、涂鸦、乱码；真实品牌 logo、真实地铁标志、可辨认的真实车站；无障碍坡道、斜坡、升降平台、电梯轿厢、自动扶梯；被围挡封死的台阶口；人物正脸大特写、悲伤表情、哭泣、愤怒、伸手求助或抬轮椅的动作；车辆挡住主台阶；明亮的绿色；像素风、写实照片质感、3D 渲染质感、低幼 Q 版；渐变模糊阴影、柔和光晕、镜头光斑、强烈晚霞；方向不一致的投影；画面底部叠字或水印
```

### 验收点

1. 尺寸 2560×1440，JPEG，原图留档。
2. 主障碍可读：向上的天桥台阶、顶棚完整、台阶口敞开、完全没有坡道/斜坡/升降平台/自动扶梯。
3. 标识：蓝底白色轮椅图标牌（箭头指向台阶）与只画红叉的小立牌同时存在且互相矛盾；全图无可读文字、字母、数字或真实品牌。
4. 主角与现有 CG 一致：发型、雾霾蓝外套、深灰长裤、白鞋、卡其帆布包在左腰、手动轮椅；表情平静略显无奈，没有求助动作。
5. 选项暗示：右侧中远景可见地面斑马线；右侧人行道有路人在走但尚未帮忙；远处可见青蓝色地铁口一角。
6. 现实复杂度：磨损裂纹、锈迹、墙皮脱落/胶痕、杂草、落叶、积水、砖头木板修补、旧自行车、烟头/纸杯至少各一处；杂物不挡主台阶。
7. 光影：主光左上、投影朝右下、方向一致；暖灰底，红叉是唯一红色点。
8. 叠字安全区：底部约 1/4 平整少细节、左下无关键信息；顶部约 8% 无关键信息；关键主体不贴边。
9. 缩到 1280×720 并叠上两行独白后，台阶、顶棚、轮椅图标牌与红叉仍能分辨，文字不压住轮椅与台阶口。
10. 兜底：最多重试 3 次；出现坡道/升降平台/自动扶梯、台阶口被围挡封死、可读文字或品牌时，不入库。

### manifest 行（出图入库后追加到 `docs/art/manifest.csv` 与 `public/art/manifest.csv`）

```csv
cg-f6-overpass-stairs.jpg,2560×1440,F6 全屏「侧门→B 口：天桥只有台阶、没有坡道」（下午·E 风格）,无（全屏 CG，16:9；底部约 1/4 留空叠独白）,AI 生成 seedream 5.0 Flash；提示词 f5-f6-cg-brief.md 第 2 节「中文 seedream 提示词」原文；原始输出 2730×1536 留档 raw/cg-f6-overpass-attempt-1.jpg，缩放到 2560×1440,豆包 AI（提示词：f5-f6-cg-brief.md）,AI 生成（seedream），商用前确认平台条款
```

> 原始输出留档路径按实际文件名填写；若未留档，来源栏写明「原始输出未留档，直接输出 2560×1440」。

---

## 出图后的处理与接入

1. 原图留档（建议 `raw/cg-f5-lift-attempt-1.jpg`、`raw/cg-f6-overpass-attempt-1.jpg`），等比缩放到 2560×1440，存为 JPEG 放入 `public/art/`，文件名严格用 `cg-f5-lift-platform.jpg`、`cg-f6-overpass-stairs.jpg`。
2. 把上面两条 manifest 行追加到 `docs/art/manifest.csv` 与 `public/art/manifest.csv`（两处保持一致）。
3. 前端仅改 `src/walkable/frictions.ts`：
   - F5：`cgAsset: 'cg-f5-lift-platform.jpg'`、`cgPlaceholder: false`、`cgAriaLabel: '站厅升降平台停运近景'`；
   - F6：`cgAsset: 'cg-f6-overpass-stairs.jpg'`、`cgPlaceholder: false`、`cgAriaLabel: '侧门天桥无坡道近景'`。
4. 触发时机、4–6s 时长、跳过、计数器暂停、`cgLines` 与状态字段（`platformLiftState: out_of_service`、`bridgeState: stairs_only`）一律不变。
5. 回归：F5/F6 首次开面板前触发新 CG、可跳过、关闭重开不重播；`npm run typecheck`、`npm run build` 通过。
