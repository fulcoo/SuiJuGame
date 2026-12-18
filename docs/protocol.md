# 随聚游戏局域网 WebSocket 通信协议规范 (v1)

## 1. 安全边界声明

- 本协议运行于房主设备创建的**独立临时 Wi-Fi 热点**或用户主动选择的**可信本地局域网**内，基于明文 HTTP (`:8080`) 与 WebSocket (`:8081`) 传输。
- 不宣称具备互联网级别的端到端传输加密；房间访问通过**随机访问令牌 (`inviteToken`)**、**房主审批机制**与**玩家独立会话凭据 (`sessionToken`)**控制接入权限。
- 房主设备作为权威服务端，**绝不向任何客户端发送其他玩家的隐藏手牌**；客户端发送的均为操作意图请求，最终状态由服务端校验后广播各自专属视图。

---

## 2. 消息信封格式 (`ProtocolMessage<T>`)

所有客户端与服务端之间传输的 JSON 文本均遵循统一信封结构：

```json
{
  "protocolVersion": 1,
  "type": "GAME_ACTION",
  "requestId": "req_9f8a1b2c",
  "playerId": "p_3a7d91",
  "sessionToken": "tok_secret_xxx",
  "roomId": "8426",
  "stateVersion": 14,
  "timestamp": 1765948800000,
  "payload": {},
  "error": null
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `protocolVersion` | `number` | 当前固定为 `1`，服务端校验不匹配则返回 `VERSION_MISMATCH` |
| `type` | `MessageType` | 消息类型枚举 |
| `requestId` | `string` | 请求唯一 ID，服务端用于幂等去重与请求-响应关联 |
| `playerId` | `string` | 客户端本地生成的玩家唯一标识 |
| `sessionToken` | `string?` | 加入房间后由服务端签发的会话凭据，用于操作鉴权与断线重连 |
| `roomId` | `string` | 4–6 位房间编号 |
| `stateVersion` | `number` | 服务端单调递增状态版本号；客户端可用于检测状态乱序与丢包 |
| `timestamp` | `number` | 发送方毫秒级时间戳 |
| `payload` | `unknown` | 具体消息载荷 |
| `error` | `{ code: string; message: string } \| null` | 错误响应载荷 |

---

## 3. 消息类型定义

### 3.1 连接与鉴权

- `HELLO` (C -> S)：客户端首次握手，携带 `protocolVersion`, `playerId`, `nickname`, `avatar`, `inviteToken`, `appVersion`。
- `JOIN_ROOM` (C -> S)：请求加入房间并选择期望座位（或自动分配）。
- `AUTH_OK` (S -> C)：鉴权/入房成功，签发 `sessionToken`，若开启房主审批则 `status = 'pending_approval'`，否则直接分配座位并下发 `STATE_SNAPSHOT`。
- `RECONNECT` (C -> S)：断线/刷新页面重连，携带原 `playerId` + `sessionToken` + `lastStateVersion`，服务端核验后立刻下发最新专属 `STATE_SNAPSHOT` 恢复原座位。
- `PING` / `PONG`：客户端每 5 秒发送心跳，服务端原样回传时间与最新 `stateVersion`；超时 15 秒判定离线。

### 3.2 房间管理

- `APPROVE_PLAYER` / `REJECT_PLAYER` / `KICK_PLAYER` (C[房主] -> S)：房主审批或踢出指定 `targetPlayerId`。
- `SEAT_ACTION` (C -> S)：换座或离开座位。
- `ADD_AI` / `REMOVE_AI` (C[房主] -> S)：在空座位添加或移除本地规则型 AI 补位。
- `UPDATE_RULES` (C[房主] -> S)：房间创建后规则即锁定不可修改，服务端统一拒绝并返回 `RULES_LOCKED`。
- `SET_READY` (C -> S)：切换准备状态。
- `START_GAME` (C[房主] -> S)：校验人数（不足时可由已添加的 AI 补齐）并启动游戏模块。
- `LEAVE_ROOM` (C -> S)：主动退出房间；若房主关闭房间则广播 `ROOM_CLOSED`。

### 3.3 游戏状态与操作

- `GAME_ACTION` (C -> S)：提交具体游戏模块的动作（如出牌、不出、进贡、还贡、托管切换）。
- `STATE_SNAPSHOT` (S -> C)：包含房间公开信息（玩家列表、座位、在线状态、规则配置）及**仅针对该接收者生成的 `gameView`（由 `GameModule.getPlayerView(state, seat)` 生成，不含他人手牌与他家暗杠牌型）**。客户端若收到 `stateVersion < 本地版本` 的乱序旧快照会自动丢弃。
- `GAME_EVENT` (S -> C)：轻量动画/提示事件（如炸弹特效通知、接风提示、杠牌提示等）。**隐私约定**：广播给全体的事件严禁携带秘密牌面（例如麻将暗杠 `an_gang` 的 `GANG_PERFORMED` 事件省略 `tileCode`）。
- `ERROR` (S -> C)：针对特定 `requestId` 的失败反馈（如 `INVALID_PLAY`, `NOT_YOUR_TURN`, `UNAUTHORIZED`, `RATE_LIMITED`, `DUPLICATE_REQUEST`, `CANNOT_KICK_HOST`, `INVALID_PHASE`, `NOT_AI_SEAT`, `GAME_ALREADY_STARTED`）。对于 `RECONNECT_DENIED` / `KICKED` / `REJECTED` / `ROOM_CLOSED` 等终端错误码，客户端会立即停止自动重连并退出房间状态。

---

## 4. 服务端安全与可靠性校验清单

1. **串行化调度与防越权**：`HostServer` 通过串行操作队列 `opQueue` 顺序处理消息、断线与 AI 行动，消除并发广播交错；所有非 `HELLO/JOIN_ROOM/RECONNECT/PING` 请求必须核验 `playerId` 与 `sessionToken` 一致且属于当前房间。
2. **房主权限与状态校验**：`APPROVE_PLAYER`, `REJECT_PLAYER`, `KICK_PLAYER`, `ADD_AI`, `REMOVE_AI`, `UPDATE_RULES`, `START_GAME` 仅允许 `playerId === hostPlayerId` 执行；非法操作（如开局后加减 AI、踢出房主、重复开局）均明确返回 `ERROR` 而不静默挂起；重开对局时自动清空上一局遗留的 `isTrustee` 托管标记。
3. **幂等去重**：服务端缓存最近 **250** 条 `(playerId, requestId)`，重复请求返回 `DUPLICATE_REQUEST` 而不重复推进状态。
4. **限流保护与清理**：单连接高频刷包超过阈值（**30 req/s**）触发 `RATE_LIMITED`，连接关闭时自动清理对应计数与连接映射。
5. **重连与恢复边界**：客户端重连次数受限于 `MAX_RECONNECT_ATTEMPTS = 8`（仅在 `JOIN_ROOM` / `RECONNECT` 握手真正成功后才重置计数）；房主本机始终使用内存桥接（`in-process`），不向本地会话记录写入 `ws://` 地址，确保退出房间或重启 APP 后不会触发无休止的后台 WebSocket 探测报错。
6. **严格手牌隔离**：任何服务端广播函数均按连接遍历，禁止将 `GameState` 原对象序列化发送。
