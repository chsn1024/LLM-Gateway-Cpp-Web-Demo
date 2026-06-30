#include "Database.h"
#include <crow.h>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <functional>
#include <mutex>
#include <sstream>

// main.cpp 是后端入口和接口控制层，主要负责：
// 1. 把领域对象转换为 JSON；2. 注册 Crow HTTP/WebSocket 路由；
// 3. 协调数据库、计费逻辑和 DeepSeek 流式代理。

// Crow 使用多线程处理请求，而当前 Database 共享同一个 SQLite 连接。
// 所有数据库访问通过互斥锁串行化，避免并发读写同一连接产生竞争。
static std::mutex dbMutex;

// 读取进程环境变量。API Key 不写入源码，降低密钥泄露风险。
std::string getEnv(const std::string& name, const std::string& fallback = "") {
    const char* value = std::getenv(name.c_str());
    return value ? value : fallback;
}

// 为 HTTP 响应添加跨域头，允许前端开发服务器访问 C++ API。
void addCors(crow::response& res) {
    res.add_header("Access-Control-Allow-Origin", "*");
    res.add_header("Access-Control-Allow-Headers", "Content-Type");
    res.add_header("Access-Control-Allow-Methods", "GET,POST,PATCH,DELETE,OPTIONS");
}

// 以下三个函数把 C++ 领域对象转换为 Crow JSON，供 React 前端消费。
crow::json::wvalue modelJson(const Model& m) {
    crow::json::wvalue x;
    x["id"] = m.id; x["name"] = m.name; x["provider"] = m.provider; x["type"] = m.type;
    x["inputPrice"] = m.inputPrice; x["outputPrice"] = m.outputPrice; x["status"] = m.status;
    x["priority"] = m.priority; x["callCount"] = m.callCount;
    return x;
}

crow::json::wvalue userJson(const User& u) {
    crow::json::wvalue x;
    x["username"] = u.username; x["level"] = u.level;
    x["balance"] = u.balance; x["defaultModelId"] = u.defaultModelId;
    x["callCount"] = u.callCount; x["totalCost"] = u.totalCost;
    return x;
}

// 用户等级白名单校验，阻止空字符串和任意文本写入数据库。
bool validUserLevel(const std::string& level) {
    return level == "普通用户" || level == "VIP用户" || level == "企业用户";
}

crow::json::wvalue recordJson(const CallRecord& r) {
    crow::json::wvalue x;
    x["id"] = r.id; x["time"] = r.time; x["username"] = r.username;
    x["modelId"] = r.modelId; x["modelName"] = r.modelName;
    x["prompt"] = r.prompt; x["answer"] = r.answer;
    x["inputTokens"] = r.inputTokens; x["outputTokens"] = r.outputTokens;
    x["totalTokens"] = r.totalTokens; x["cost"] = r.cost;
    return x;
}

// 转义 JSON 字符串中的反斜线、引号和控制字符。
// 流式事件由字符串拼接生成，因此发送前必须进行 JSON 转义。
std::string jsonEscape(const std::string& s) {
    std::ostringstream oss;
    for (char c : s) {
        switch (c) {
            case '\\': oss << "\\\\"; break;
            case '"': oss << "\\\""; break;
            case '\n': oss << "\\n"; break;
            case '\r': break;
            case '\t': oss << "\\t"; break;
            default: oss << c;
        }
    }
    return oss.str();
}

// 组合时间戳和随机数生成演示用调用记录编号。
std::string makeRecordId() {
    return "rec-" + std::to_string(static_cast<long long>(std::time(nullptr))) + "-" + std::to_string(std::rand() % 100000);
}

// 根据用户、模型、问题和回答统一构造调用记录，并计算 token 与费用。
CallRecord buildRecord(const User& user, const Model& model, const std::string& prompt, const std::string& answer) {
    CallRecord r;
    r.id = makeRecordId();
    r.time = nowText();
    r.username = user.username;
    r.modelId = model.id;
    r.modelName = model.name;
    r.prompt = prompt;
    r.answer = answer;
    r.inputTokens = countTokens(prompt);
    r.outputTokens = countTokens(answer);
    r.totalTokens = r.inputTokens + r.outputTokens;
    r.cost = calculateCost(r.inputTokens, r.outputTokens, model.inputPrice, model.outputPrice);
    return r;
}

// 离线模拟调用：根据数据库中的模型名称创建对应派生类，
// 再通过虚函数 generateAnswer() 得到不同风格回答，体现运行时多态。
std::string simulateAnswer(const Model& model, const std::string& prompt) {
    if (model.name == "Qwen") {
        QwenModel m; m.name = model.name; return m.generateAnswer(prompt);
    }
    if (model.name == "DeepSeek") {
        DeepSeekModel m; m.name = model.name; return m.generateAnswer(prompt);
    }
    if (model.name == "Kimi") {
        KimiModel m; m.name = model.name; return m.generateAnswer(prompt);
    }
    return model.generateAnswer(prompt);
}

// 按 SSE 文本格式写入 event 和 data。
// Crow 1.2.1 的普通 response 会缓冲到 end()，该端点主要保留兼容性；
// 浏览器真正的逐段推送使用下方 WebSocket 路由。
void writeSse(crow::response& res, const std::string& event, const std::string& jsonData) {
    res.write("event: " + event + "\n");
    res.write("data: " + jsonData + "\n\n");
}

// 从 DeepSeek 返回的单行 JSON 中提取指定字符串字段。
// 此处只处理流式响应所需的 content/message，避免引入额外 JSON 库。
std::string extractJsonString(const std::string& line, const std::string& key) {
    auto pos = line.find("\"" + key + "\"");
    if (pos == std::string::npos) return "";
    pos = line.find(':', pos);
    if (pos == std::string::npos) return "";
    pos = line.find('"', pos);
    if (pos == std::string::npos) return "";
    std::string out;
    bool escape = false;
    for (size_t i = pos + 1; i < line.size(); ++i) {
        char c = line[i];
        if (escape) {
            if (c == 'n') out += '\n';
            else out += c;
            escape = false;
            continue;
        }
        if (c == '\\') { escape = true; continue; }
        if (c == '"') break;
        out += c;
    }
    return out;
}

// DeepSeek 的增量文本位于 delta.content 字段。
std::string extractDelta(const std::string& line) {
    return extractJsonString(line, "content");
}

// 压缩并截断上游诊断信息，既方便前端展示，也避免返回过长错误内容。
std::string compactDiagnostic(std::string text) {
    for (char& c : text) {
        if (c == '\r' || c == '\n' || c == '\t') c = ' ';
    }
    if (text.size() > 320) text.resize(320);
    return text;
}

// 事件发送器是一个回调函数：
// 相同 DeepSeek 业务可以把事件写成 SSE，也可以通过 WebSocket 立即发送。
using StreamEmitter = std::function<void(const std::string&, const std::string&)>;

// 真实 DeepSeek 调用的核心业务函数。
// 它不依赖具体前端协议，只通过 emit 回调发出 start/delta/error/done 事件。
void processDeepSeekStream(
    Database& database,
    const std::string& username,
    const std::string& prompt,
    const StreamEmitter& emit
) {
    // Lambda 捕获 emit，统一构造错误事件并提前结束流程。
    auto fail = [&](const std::string& message) {
        emit("error", "{\"error\":\"" + jsonEscape(message) + "\"}");
    };

    if (prompt.empty()) { fail("问题内容不能为空"); return; }
    std::string apiKey = getEnv("DEEPSEEK_API_KEY");
    if (apiKey.empty()) { fail("请先设置 DEEPSEEK_API_KEY 环境变量"); return; }

    // 调用前读取用户和默认模型，并进行状态、模型类型和最大费用预检。
    User user;
    Model model;
    {
        // lock_guard 利用 RAII 自动加锁和解锁，即使提前 return 也不会忘记释放锁。
        std::lock_guard<std::mutex> lock(dbMutex);
        if (!database.getUser(username, user)) { fail("用户不存在"); return; }
        if (!database.getModel(user.defaultModelId, model) || model.status != "enabled") {
            fail("默认模型不可用"); return;
        }
        if (model.name != "DeepSeek") { fail("当前默认模型不是 DeepSeek"); return; }
        // 使用 max_tokens=1200 估算费用上限，避免余额明显不足仍请求付费 API。
        double maximumCost = calculateCost(countTokens(prompt), 1200, model.inputPrice, model.outputPrice);
        if (user.balance + 1e-9 < maximumCost) {
            fail("余额不足以完成本次流式调用"); return;
        }
    }

    // curl 使用临时 JSON 文件作为请求体；文件名加入随机数以减少并发冲突。
    std::string payloadPath = "deepseek_payload_" + std::to_string(std::time(nullptr)) +
                              "_" + std::to_string(std::rand() % 100000) + ".json";
    {
        std::ofstream payload(payloadPath);
        payload << "{\"model\":\"" << getEnv("DEEPSEEK_MODEL", "deepseek-chat")
                << "\",\"messages\":[{\"role\":\"system\",\"content\":\"你是 DeepSeek 模型。只回答当前问题，不使用历史上下文。\"},{\"role\":\"user\",\"content\":\""
                << jsonEscape(prompt) << "\"}],\"temperature\":0.5,\"max_tokens\":1200,\"stream\":true}";
    }

    // -N 禁用 curl 输出缓冲；--ssl-revoke-best-effort 兼容 Windows Schannel
    // 无法访问证书吊销服务器的情况；2>&1 让网络错误也能被程序读取。
    std::string command = "curl.exe -N -sS --ssl-revoke-best-effort --connect-timeout 15 --max-time 120 "
                          "-H \"Content-Type: application/json\" -H \"Authorization: Bearer " + apiKey +
                          "\" --data-binary @\"" + payloadPath +
                          "\" https://api.deepseek.com/v1/chat/completions 2>&1";
    FILE* pipe = _popen(command.c_str(), "r");
    if (!pipe) {
        std::remove(payloadPath.c_str());
        fail("无法启动 curl.exe");
        return;
    }

    char buffer[4096];
    std::string answer;
    std::string providerError;
    std::string upstreamOutput;
    // 先通知前端进入生成状态，再逐行读取 DeepSeek SSE 数据。
    emit("start", "{\"model\":\"DeepSeek\"}");
    while (fgets(buffer, sizeof(buffer), pipe)) {
        std::string line(buffer);
        if (upstreamOutput.size() < 4096) upstreamOutput += line;
        if (line.find("data: [DONE]") != std::string::npos) break;
        if (line.find("\"error\"") != std::string::npos) {
            providerError = extractJsonString(line, "message");
        }
        // 标准 SSE 数据行以 data: 开头；每个 content 都立即通过 emit 转发。
        if (line.find("data:") == std::string::npos) continue;
        std::string delta = extractDelta(line);
        if (!delta.empty()) {
            answer += delta;
            emit("delta", "{\"content\":\"" + jsonEscape(delta) + "\"}");
        }
    }
    // 等待 curl 退出并删除临时请求文件。
    int curlExitCode = _pclose(pipe);
    std::remove(payloadPath.c_str());

    // 没有正文时依次返回：DeepSeek 标准错误、curl 输出或退出码。
    if (answer.empty()) {
        if (!providerError.empty()) {
            fail("DeepSeek 请求失败：" + providerError);
        } else if (!upstreamOutput.empty()) {
            fail("DeepSeek/curl 返回异常：" + compactDiagnostic(upstreamOutput));
        } else {
            fail("curl 未返回任何内容，退出码：" + std::to_string(curlExitCode));
        }
        std::cerr << "DeepSeek upstream failure, curl exit code " << curlExitCode << "\n";
        return;
    }

    // 完整回答生成后再计算真实费用。
    CallRecord record = buildRecord(user, model, prompt, answer);
    {
        std::lock_guard<std::mutex> lock(dbMutex);
        // 流式生成期间余额可能被其他请求改变，因此提交前重新读取最新用户。
        User latestUser;
        if (!database.getUser(username, latestUser) || latestUser.balance + 1e-9 < record.cost) {
            fail("余额不足");
            return;
        }
        // 数据库事务同时写记录、扣余额、更新用户和模型统计。
        database.addRecordAndCharge(record);
    }
    // done 表示本次调用和数据库提交均成功。
    emit("done", "{\"answer\":\"" + jsonEscape(answer) + "\",\"cost\":" +
                 std::to_string(record.cost) + "}");
}

// 创建数据库和 Crow 应用，注册全部 API 后启动服务器。
int runServer() {
    std::cerr << "Opening SQLite database...\n";
    Database database("gateway.db");
    std::cerr << "SQLite ready. Creating Crow app...\n";
    crow::SimpleApp app;

    // 处理浏览器 CORS 预检请求。
    CROW_ROUTE(app, "/api/<path>").methods(crow::HTTPMethod::Options)([](const crow::request&, crow::response& res, std::string) {
        addCors(res); res.code = 204; res.end();
    });

    // 健康检查：用于确认后端已启动以及进程是否读取到 DeepSeek Key。
    // configured 只代表环境变量存在，不代表 Key 一定有效。
    CROW_ROUTE(app, "/api/health")([&]() {
        crow::json::wvalue x;
        x["ok"] = true;
        x["backend"] = "C++17 + Crow + SQLite";
        x["deepseekConfigured"] = !getEnv("DEEPSEEK_API_KEY").empty();
        crow::response res{x};
        addCors(res);
        return res;
    });

    // 登录接口：管理员使用固定演示账号，普通用户到 SQLite 验证。
    CROW_ROUTE(app, "/api/auth/login").methods(crow::HTTPMethod::Post)([&](const crow::request& req) {
        auto body = crow::json::load(req.body);
        crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        std::string username = body["username"].s();
        std::string password = body["password"].s();
        std::string role = body["role"].s();
        bool ok = false;
        if (role == "admin") ok = username == "admin" && password == "123456";
        else if (role == "user") {
            // 普通用户认证会访问共享数据库，因此需要加锁。
            std::lock_guard<std::mutex> lock(dbMutex);
            ok = database.authenticateUser(username, password);
        }
        if (!ok) { x["error"] = "账号、密码或角色不匹配"; crow::response res{401, x}; addCors(res); return res; }
        x["username"] = username; x["role"] = role;
        crow::response res{x}; addCors(res); return res;
    });

    // 前端初始化接口：一次返回模型、用户和调用记录三类数据。
    // React 管理员端与用户端都以此为同一数据源，保证界面统计一致。
    CROW_ROUTE(app, "/api/bootstrap")([&]() {
        std::lock_guard<std::mutex> lock(dbMutex);
        crow::json::wvalue x;
        int i = 0; for (auto& m : database.models()) x["models"][i++] = modelJson(m);
        i = 0; for (auto& u : database.users()) x["users"][i++] = userJson(u);
        i = 0; for (auto& r : database.records()) x["records"][i++] = recordJson(r);
        crow::response res{x}; addCors(res); return res;
    });

    // Qwen/Kimi 等离线模拟调用接口。
    // 在一个临界区内完成查询、余额检查和事务提交。
    CROW_ROUTE(app, "/api/ask/simulate").methods(crow::HTTPMethod::Post)([&](const crow::request& req) {
        auto body = crow::json::load(req.body);
        crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        std::string username = body["username"].s();
        std::string prompt = body["prompt"].s();
        if (prompt.empty()) { x["error"] = "问题内容不能为空"; crow::response res{400, x}; addCors(res); return res; }
        std::lock_guard<std::mutex> lock(dbMutex);
        User user; if (!database.getUser(username, user)) { x["error"] = "用户不存在"; crow::response res{404, x}; addCors(res); return res; }
        Model model; if (!database.getModel(user.defaultModelId, model) || model.status != "enabled") { x["error"] = "默认模型不可用"; crow::response res{400, x}; addCors(res); return res; }
        // 虚函数生成模拟回答，随后按统一规则计费。
        std::string answer = simulateAnswer(model, prompt);
        CallRecord r = buildRecord(user, model, prompt, answer);
        if (user.balance + 1e-9 < r.cost) { x["error"] = "余额不足"; crow::response res{400, x}; addCors(res); return res; }
        database.addRecordAndCharge(r);
        x["record"] = recordJson(r);
        x["remainingBalance"] = user.balance - r.cost;
        crow::response res{x}; addCors(res); return res;
    });

    // 新增模型接口：校验必填字段、非负价格和 0-100 优先级。
    CROW_ROUTE(app, "/api/models").methods(crow::HTTPMethod::Post)([&](const crow::request& req) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        Model m; m.name = body["name"].s(); m.provider = body["provider"].s(); m.type = body["type"].s();
        m.id = m.name + "-" + std::to_string(std::time(nullptr)); m.inputPrice = body["inputPrice"].d();
        m.outputPrice = body["outputPrice"].d(); m.priority = body["priority"].i();
        if (m.name.empty() || m.provider.empty() || m.type.empty() || m.inputPrice < 0 || m.outputPrice < 0 ||
            m.priority < 0 || m.priority > 100) {
            x["error"] = "模型信息不合法";
            crow::response res{400, x}; addCors(res); return res;
        }
        { std::lock_guard<std::mutex> lock(dbMutex); database.addModel(m); }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 修改指定模型的输入/输出 token 单价。
    CROW_ROUTE(app, "/api/models/<string>/price").methods(crow::HTTPMethod::Post)([&](const crow::request& req, std::string id) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        double inputPrice = body["inputPrice"].d();
        double outputPrice = body["outputPrice"].d();
        if (inputPrice < 0 || outputPrice < 0) { x["error"] = "模型价格不能为负数"; crow::response res{400, x}; addCors(res); return res; }
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            Model model;
            if (!database.getModel(id, model)) { x["error"] = "模型不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.updateModelPrice(id, inputPrice, outputPrice);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 切换模型启用/停用状态。
    CROW_ROUTE(app, "/api/models/<string>/toggle").methods(crow::HTTPMethod::Post)([&](std::string id) {
        crow::json::wvalue x;
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            Model model;
            if (!database.getModel(id, model)) { x["error"] = "模型不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.toggleModelStatus(id);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 删除模型；Database 会同时清空受影响用户的默认模型。
    CROW_ROUTE(app, "/api/models/<string>").methods(crow::HTTPMethod::Delete)([&](std::string id) {
        crow::json::wvalue x;
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            Model model;
            if (!database.getModel(id, model)) { x["error"] = "模型不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.deleteModel(id);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 新增普通用户：检查账号、密码、等级、余额和默认模型。
    CROW_ROUTE(app, "/api/users").methods(crow::HTTPMethod::Post)([&](const crow::request& req) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        User u; u.username = body["username"].s(); u.password = body["password"].s(); u.level = body["level"].s();
        u.balance = body["balance"].d(); u.defaultModelId = body["defaultModelId"].s();
        if (u.username.empty() || u.password.empty() || !validUserLevel(u.level) || u.balance < 0) {
            x["error"] = "用户信息不合法";
            crow::response res{400, x}; addCors(res); return res;
        }
        bool ok;
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            Model model;
            if (!database.getModel(u.defaultModelId, model) || model.status != "enabled") {
                x["error"] = "默认模型不存在或已停用";
                crow::response res{400, x}; addCors(res); return res;
            }
            ok = database.addUser(u);
        }
        if (!ok) { x["error"] = "用户名已存在"; crow::response res{409, x}; addCors(res); return res; }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 删除指定普通用户。
    CROW_ROUTE(app, "/api/users/<string>").methods(crow::HTTPMethod::Delete)([&](std::string username) {
        crow::json::wvalue x;
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            User user;
            if (!database.getUser(username, user)) { x["error"] = "用户不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.deleteUser(username);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 修改用户等级，只接受白名单中的三种等级。
    CROW_ROUTE(app, "/api/users/<string>/level").methods(crow::HTTPMethod::Post)([&](const crow::request& req, std::string username) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        std::string level = body["level"].s();
        if (!validUserLevel(level)) { x["error"] = "用户等级不合法"; crow::response res{400, x}; addCors(res); return res; }
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            User user;
            if (!database.getUser(username, user)) { x["error"] = "用户不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.updateUserLevel(username, level);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 模拟充值接口，充值金额必须大于 0。
    CROW_ROUTE(app, "/api/users/<string>/recharge").methods(crow::HTTPMethod::Post)([&](const crow::request& req, std::string username) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        double amount = body["amount"].d();
        if (amount <= 0) { x["error"] = "充值金额必须大于 0"; crow::response res{400, x}; addCors(res); return res; }
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            User user;
            if (!database.getUser(username, user)) { x["error"] = "用户不存在"; crow::response res{404, x}; addCors(res); return res; }
            database.rechargeUser(username, amount);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 设置默认模型，用户只能选择存在且处于 enabled 状态的模型。
    CROW_ROUTE(app, "/api/users/<string>/default-model").methods(crow::HTTPMethod::Post)([&](const crow::request& req, std::string username) {
        auto body = crow::json::load(req.body); crow::json::wvalue x;
        if (!body) { x["error"] = "invalid json"; crow::response res{400, x}; addCors(res); return res; }
        std::string modelId = body["modelId"].s();
        {
            std::lock_guard<std::mutex> lock(dbMutex);
            User user; Model model;
            if (!database.getUser(username, user)) { x["error"] = "用户不存在"; crow::response res{404, x}; addCors(res); return res; }
            if (!database.getModel(modelId, model) || model.status != "enabled") {
                x["error"] = "只能选择已启用的模型";
                crow::response res{400, x}; addCors(res); return res;
            }
            database.setDefaultModel(username, modelId);
        }
        x["ok"] = true; crow::response res{x}; addCors(res); return res;
    });

    // 兼容性 SSE HTTP 端点。
    // Crow 1.2.1 会缓冲普通 response，因此浏览器实时展示实际使用下方 WebSocket。
    CROW_ROUTE(app, "/api/deepseek/chat-stream").methods(crow::HTTPMethod::Post)([&](const crow::request& req, crow::response& res) {
        addCors(res);
        res.add_header("Content-Type", "text/event-stream; charset=utf-8");
        auto body = crow::json::load(req.body);
        if (!body) { writeSse(res, "error", "{\"error\":\"invalid json\"}"); res.end(); return; }
        processDeepSeekStream(database, body["username"].s(), body["prompt"].s(),
            [&](const std::string& event, const std::string& data) {
                writeSse(res, event, data);
            });
        res.end();
    });

    // 真正的浏览器流式通道：每收到一个 DeepSeek delta 就调用 send_text()。
    // 前端因此可以逐段更新回答，而不必等待完整响应。
    CROW_WEBSOCKET_ROUTE(app, "/ws/deepseek")
      .onmessage([&](crow::websocket::connection& connection, const std::string& message, bool isBinary) {
          if (isBinary) {
              connection.send_text("{\"event\":\"error\",\"data\":{\"error\":\"不支持二进制消息\"}}");
              return;
          }
          auto body = crow::json::load(message);
          if (!body) {
              connection.send_text("{\"event\":\"error\",\"data\":{\"error\":\"invalid json\"}}");
              return;
          }
          // StreamEmitter 在这里被实现为 WebSocket 文本消息发送器。
          processDeepSeekStream(database, body["username"].s(), body["prompt"].s(),
              [&](const std::string& event, const std::string& data) {
                  connection.send_text("{\"event\":\"" + event + "\",\"data\":" + data + "}");
              });
      });

    // multithreaded() 允许一个线程阻塞读取 curl 流时，其他 API 仍可响应。
    std::cerr << "C++ Gateway backend: http://127.0.0.1:18080\n";
    app.bindaddr("127.0.0.1").port(18080).multithreaded().run();
    return 0;
}

// 程序入口捕获启动阶段异常，避免数据库或端口错误导致无提示退出。
int main() {
    try {
        return runServer();
    } catch (const std::exception& ex) {
        std::cerr << "Backend startup failed: " << ex.what() << "\n";
        return 1;
    } catch (...) {
        std::cerr << "Backend startup failed: unknown error\n";
        return 1;
    }
}
