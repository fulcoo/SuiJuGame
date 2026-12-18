# 新增游戏模块开发指南

「随聚游戏」通过统一的 `GameModule` 契约将**大厅、玩家身份、房间管理、通信协议、AI 调度及网络传输**与**具体游戏规则和牌桌界面**彻底解耦。

新增一款棋牌或聚会小游戏时，**不需要修改** `HostServer`、`GameClient`、通信协议或大厅页面。

---

## 1. 模块目录规范

在 `src/games/<your-game>/` 下建立独立模块目录：

```text
src/games/<your-game>/
├── engine/         # 纯函数规则引擎与状态机
├── rules/          # 游戏专属规则配置定义
├── ai/             # 本地公平 AI（仅接受 TPlayerView）
├── components/     # 游戏专属组件与规则表单
├── views/          # 游戏主界面
├── types/          # TypeScript 类型定义
└── index.ts        # 导出实现 GameModule 的模块对象
```

---

## 2. 实现 `GameModule` 接口

接口定义位于 [src/core/game/types.ts](../src/core/game/types.ts)，核心方法如下：

```ts
import type { GameModule } from '@/core/game/types';

export const myNewGameModule: GameModule<MyState, MyConfig, MyAction, MyPlayerView, MySettlement> = {
  id: 'my-new-game',
  name: '新游戏名称',
  subtitle: '一句话副标题',
  description: '大厅卡片展示的规则简介',
  minPlayers: 2,
  maxPlayers: 4,
  supportsAiFill: true,
  coverGradient: 'from-indigo-700 to-slate-900',
  badgeText: '四人扑克',
  defaultConfig: { /* 默认规则 */ },
  configSchema: [ /* 大厅建房页自动渲染的可配置项 */ ],

  initState(config, seed) { /* 初始化发牌与初始状态 */ },
  validateAction(state, seatIndex, action, config) { /* 权威校验动作是否合法 */ },
  applyAction(state, seatIndex, action, config) {
    /* 状态转移并返回轻量事件 */
    /* 重要：返回的 events 会通过 GAME_EVENT 广播给所有客户端，严禁携带暗牌/暗杠等秘密信息！ */
  },
  getPlayerView(state, seatIndex, config) {
    // 重要：此处只能返回 seatIndex 有权看到的数据，严禁包含其他玩家的隐藏手牌！
  },
  isGameOver(state) { /* 判断整场游戏是否结束 */ },
  getSettlement(state, config) { /* 生成排名与结算信息 */ },
  aiDelayMs(state) { /* 可选：为播报/摸牌动画预留的 AI 出手延迟（毫秒） */ },
  computeAiAction(playerView, seatIndex, config) {
    // 重要：AI 只接收 playerView，天然杜绝作弊读取他人手牌
  },
  tableComponent: () => import('./views/MyTableView.vue'),
  rulesComponent: () => import('./components/MyRulesForm.vue')
};
```

---

## 3. 注册到游戏大厅

在 [src/games/registry.ts](../src/games/registry.ts) 中引入并注册即可：

```ts
import { myNewGameModule } from './my-new-game';
gameRegistry.register(myNewGameModule);
```

注册完成后：
1. 游戏大厅首页自动出现该游戏的卡片、创建房间与单人练习入口。
2. `HostServer` 与 `GameClient` 自动支持该游戏的联机房间、审批、AI 补位、断线重连和手牌隔离下发。
3. 可直接参考内置 6 款游戏模块（`guandan`、`mahjong`、`uno`、`flight`、`gomoku`、`checkers`）及集成测试 [tests/integration/game-extensibility.test.ts](../tests/integration/game-extensibility.test.ts) 编写端到端联机测试。
