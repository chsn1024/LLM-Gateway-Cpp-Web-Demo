# LLM Gateway C++ Web Demo

这是一个独立的新版本，用于把“大模型调用网关系统”升级为：

```text
React + TypeScript 前端
C++17 + Crow 后端
SQLite 数据库存储
DeepSeek SSE 上游读取 + WebSocket 实时推送
```

它不会修改下面两个已有项目：

```text
D:\GatewaySystemHomework        C++ 控制台课程作业版
D:\LLM-Gateway-Web-Demo         React + Node 代理作品集版
```

## 项目结构

```text
LLM-Gateway-Cpp-Web-Demo/
├── backend/
│   ├── CMakeLists.txt
│   ├── include/
│   │   ├── Domain.h
│   │   └── Database.h
│   ├── src/
│   │   └── main.cpp
│   └── third_party/
│       └── sqlite/
└── frontend/
    ├── package.json
    ├── vite.config.ts
    └── src/
```

## 后端能力

- C++ 面向对象领域模型：`User`、`AdminUser`、`Model`、`QwenModel`、`DeepSeekModel`、`KimiModel`、`CallRecord`
- Crow HTTP API
- SQLite 持久化
- 管理员/用户登录
- 服务端随机会话令牌、12 小时过期和角色权限校验
- 登录态刷新保留（localStorage 仅保存服务端令牌和基本会话信息）
- 模型、用户、调用记录统一保存在 SQLite
- 模拟模型调用
- DeepSeek SSE 上游读取，WebSocket 向 React 实时推送每个 delta
- 调用成功后自动计算 token、费用、扣余额、写记录
- 用户等级、充值金额、模型价格、默认模型等后端合法性校验
- SQLite 可回滚事务，保证记录、扣费和统计同时成功或同时失败
- 路由懒加载、操作反馈和跨页面定时数据刷新

## 默认账号

```text
管理员：admin / 123456
用户：zhangsan / 123456
用户：lisi / 123456
用户：wangwu / 123456
```

## 环境变量

DeepSeek 真实流式调用需要配置：

```powershell
$env:DEEPSEEK_API_KEY="你的 DeepSeek API Key"
$env:DEEPSEEK_MODEL="deepseek-chat"
```

可以通过 `GATEWAY_DB_PATH` 指定数据库位置；未设置时，程序固定使用
`backend/gateway.db`，不再因启动目录不同产生多套数据：

```powershell
$env:GATEWAY_DB_PATH="D:\LLM-Gateway-Cpp-Web-Demo\backend\gateway.db"
```

如果不配置 Key，普通的 Qwen/Kimi 模拟调用仍然可用。

`/api/health` 中的 `deepseekConfigured: true` 只表示进程读取到了 Key，不代表
Key 一定有效。修改环境变量后需要重启 C++ 后端。如果 Key 无效，流式通道会把
DeepSeek 返回的认证错误展示给前端，但不会写调用记录或扣除余额。

## 构建后端

当前机器验证使用的是 Strawberry GCC 13，因为旧 MinGW GCC 8 无法编译新版 Crow 的 filesystem 依赖。

```powershell
cd /d D:\LLM-Gateway-Cpp-Web-Demo\backend
cmake -S . -B build -G Ninja -DCMAKE_BUILD_TYPE=Release -DCMAKE_CXX_COMPILER=D:/Strawberry/c/bin/g++.exe -DCMAKE_C_COMPILER=D:/Strawberry/c/bin/gcc.exe
cmake --build build -j 4
.\build\gateway_cpp_backend.exe
```

后端地址：

```text
http://127.0.0.1:18080
```

健康检查：

```text
http://127.0.0.1:18080/api/health
```

## 启动前端

```powershell
cd /d D:\LLM-Gateway-Cpp-Web-Demo\frontend
npm.cmd install
npm.cmd run dev
```

前端通过 Vite 代理访问 C++ 后端：

```text
/api -> http://localhost:18080
```

## 数据库

后端首次运行时会自动创建：

```text
backend/gateway.db
```

如果想恢复初始化数据，可以停止后端后删除 `gateway.db`，再重新启动后端。

## 当前验证状态

- C++ 后端已成功编译
- SQLite 已改为项目内置源码编译，避免跨 MinGW 工具链 ABI 问题
- `/api/health` 验证通过
- `/api/auth/login` 验证通过
- `/api/ask/simulate` 验证通过，能写入 SQLite 并通过 `/api/bootstrap` 读回
- 管理员与普通用户读取同一套 SQLite 数据，余额、调用次数、消费和记录同步更新
- 非法用户等级、负数充值等请求会被后端拒绝
- 未登录请求返回 401，普通用户访问管理员接口返回 403
- 普通用户初始化接口只返回本人资料与本人调用记录
- 调用记录、余额和模型统计由 SQLite 事务原子更新
- DeepSeek SSE 上游读取、WebSocket 实时推送及错误透传验证通过
- 刷新页面后登录态保持，主动退出后清除
- React 前端 `npm.cmd run build` 验证通过
- 前端页面采用路由懒加载，主包由约 643 KB 降至约 185 KB

## 自动化冒烟测试

测试使用独立临时 SQLite，不会修改正式数据：

```powershell
cd D:\LLM-Gateway-Cpp-Web-Demo
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\smoke-test.ps1
```

覆盖未授权访问、管理员/用户权限隔离、调用扣费、记录写入以及删除模型后
清空用户默认模型。

## Demo 安全说明

该项目已经加入服务端会话和 RBAC，但仍是本地作品集 Demo。普通用户密码仍以
明文保存在 SQLite，正式部署前应改为 Argon2/bcrypt 哈希，并在 HTTPS 反向代理
后运行。DeepSeek Key 通过短生命周期 curl 配置文件传递，不再出现在进程命令行。

当前机器环境中的 `DEEPSEEK_API_KEY` 被 DeepSeek 官方接口判定为无效，因此
真实回答成功链路需要先换成有效 Key；这属于运行配置问题，不需要修改代码。

## 简历描述

基于 C++17、Crow、SQLite、React 和 TypeScript 实现的大模型调用网关 Web 平台。后端采用面向对象设计抽象用户、模型、调用记录和计费服务，提供 HTTP/JSON API、DeepSeek SSE 上游读取与 WebSocket 实时推送；前端实现管理员控制台、用户工作台、模型管理、用户管理、调用记录、token 计费和数据统计仪表盘。
