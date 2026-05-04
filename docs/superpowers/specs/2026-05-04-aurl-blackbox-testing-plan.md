# aurl 黑盒测试计划

## 目标

对 `aurl` 进行全面的黑盒测试，覆盖 CLI、Web API、History CLI 三个入口点。

## 测试范围

### 1. CLI 执行命令 (`aurl <url>`)

**测试文件**: `test/blackbox/cli-execute.test.js`

| 用例 | 输入 | 预期行为 |
|------|------|----------|
| GET 请求 | `aurl http://localhost:PORT/get` | stdout 输出响应体，exit 0 |
| POST 请求 | `aurl http://localhost:PORT/post -X=POST -d '{"a":1}'` | stdout 输出响应体，exit 0 |
| URL 占位符替换 | `aurl http://localhost:PORT/users/{id} --id=42` | 请求到达 `/users/42` |
| -H 添加 Header | `aurl URL -H 'Authorization: Bearer token'` | 请求带指定 header |
| HTTP 错误状态码 | server 返回 500 | exit 非零，stderr 输出错误 |
| 网络错误 | 连接不存在的 host | exit 非零，stderr 输出错误信息 |
| --chain 参数 | `aurl URL --chain=mychain` | 历史记录中包含 chain 字段 |
| --assert 标志 | 配置 after hook 返回 false | exit 非零，stderr 输出 assertion failed |

**夹具**: 使用 Node.js `http.createServer` 内嵌 mock server，随测试进程启动/关闭。

### 2. CLI 历史命令 (`aurl --history`)

**测试文件**: `test/blackbox/cli-history.test.js`

| 用例 | 输入 | 预期行为 |
|------|------|----------|
| 无历史记录 | `aurl --history` | 打印 "No requests found." |
| 按 name 过滤 | `aurl --history --name=mylogin` | 只显示 name=mylogin 的记录 |
| 按 url 过滤 | `aurl --history --url=/api/users` | 显示 URL 包含指定字符串的记录 |
| 按 chain 过滤 | `aurl --history --chain=chainA` | 只显示指定 chain 的记录 |
| 按 status 过滤 | `aurl --history --filter=status:error` | 只显示 success=false 的记录 |
| 多条件组合 | `aurl --history --name=x --chain=y` | 同时满足两个条件的记录 |
| 表格格式输出 | 正常有记录时 | 输出格式化表格（ID/NAME/CHAIN 等列） |

**夹具**: 预先在 `.aurl/history/` 写入 JSON 历史文件。

### 3. Web API (`aurl --serve`)

**测试文件**: `test/blackbox/web-api.test.js`

覆盖所有 `buildApp()` 路由:

| 端点 | 方法 | 测试场景 |
|------|------|----------|
| `/api/requests` | GET | 空历史返回 `{records:[], total:0}` |
| `/api/requests` | GET | 返回所有记录（不含 body） |
| `/api/requests` | GET | `?name=X` 精确过滤 |
| `/api/requests` | GET | `?url=X` 子串过滤 |
| `/api/requests` | GET | `?chain=X` 链过滤 |
| `/api/requests` | GET | `?status=error` 过滤 success=false |
| `/api/requests` | GET | `?status=ok` 过滤 success=true |
| `/api/requests` | GET | `?limit=N&offset=O` 分页 |
| `/api/requests/:id` | GET | 存在的 ID 返回完整记录（含 body） |
| `/api/requests/:id` | GET | 不存在的 ID 返回 404 |
| `/api/chains/:chainId` | GET | 返回链中所有请求 |
| `/api/export/curl/:id` | POST | 存在的 ID 返回 curl 命令字符串 |
| `/api/export/curl/:id` | POST | 不存在的 ID 返回 404 |

**夹具**: supertest + 临时历史目录（`test/.aurl/blackbox-web-test-*`）。

### 4. Web UI 静态服务

**测试文件**: `test/blackbox/web-ui.test.js`

| 用例 | 预期行为 |
|------|----------|
| GET / | 返回 `public/index.html`，Content-Type `text/html` |
| GET /nonexistent | 尝试 `public/nonexistent` 后降级到 `index.html`（SPA fallback） |

**夹具**: supertest 加载 `buildApp()`。

---

## 文件结构

```
test/
  blackbox/
    cli-execute.test.js    # CLI 执行测试（已有部分在 cli.test.js）
    cli-history.test.js     # CLI 历史命令测试
    web-api.test.js         # Web API 端点测试（已有部分在 web-server.test.js）
    web-ui.test.js          # 静态文件服务测试
  .aurl/                    # 测试用历史目录（.gitignore 忽略）
```

## 技术方案

- **框架**: Jest + supertest（现有）
- **Mock Server**: `http.createServer` 内嵌于各测试文件，按需启动
- **历史数据**: 每个测试套件使用独立临时目录，afterEach 清理
- **进程测试**: `child_process.spawn` 运行 CLI，捕获 stdout/stderr/exitCode

## 覆盖率目标

- CLI 执行路径: GET/POST/PUT/DELETE, headers, body, placeholders, error cases
- CLI 历史: 所有 filter 组合、格式化输出
- Web API: 所有端点 × 所有参数组合
- Web UI: 静态文件服务和 SPA fallback

## 执行

```bash
npm test -- --testPathPattern=blackbox
```

## 风险与假设

- Mock server 使用固定端口 0（由 OS 分配空闲端口），避免冲突
- 测试不依赖外部网络（所有 HTTP 请求发向 localhost mock server）
- `.aurl/history/` 在 CI 环境下可写
