#pragma once

#include <iomanip>
#include <sstream>
#include <string>

// Domain.h 定义后端的领域对象和纯业务计算函数。
// 这些类型不依赖 Crow、HTTP 或 SQLite，因此可以在其他界面/存储方案中复用。

// Model 是模型领域基类，集中保存所有模型共有的数据。
// virtual generateAnswer() 允许派生类实现不同回答策略，体现继承和运行时多态。
struct Model {
    // Web 版使用字符串编号，便于前端传递并兼容自定义模型。
    std::string id;
    std::string name;
    std::string provider;
    std::string type;
    double inputPrice{};
    double outputPrice{};
    std::string status;
    int priority{};
    int callCount{};

    // 虚析构函数保证通过 Model 基类指针释放派生对象时析构正确。
    virtual ~Model() = default;

    // 基类提供通用模拟回答；派生类可通过 override 改写行为。
    // const 表示生成回答不会修改模型对象本身。
    virtual std::string generateAnswer(const std::string& prompt) const {
        return name + " 回答：已收到“" + prompt + "”，这是 C++ 网关生成的模拟回答。";
    }
};

// QwenModel、DeepSeekModel、KimiModel 继承 Model，
// 对相同 generateAnswer() 接口提供不同实现。
struct QwenModel : public Model {
    std::string generateAnswer(const std::string& prompt) const override {
        return "Qwen 回答：这是一个关于“" + prompt + "”的模拟回答，我会用中文给出稳定、完整的说明。";
    }
};

struct DeepSeekModel : public Model {
    // 此函数用于离线模拟；真实 DeepSeek 调用由 main.cpp 中的流式代理完成。
    std::string generateAnswer(const std::string& prompt) const override {
        return "DeepSeek 回答：我将从代码和逻辑角度解释“" + prompt + "”，并给出可落地的实现思路。";
    }
};

struct KimiModel : public Model {
    std::string generateAnswer(const std::string& prompt) const override {
        return "Kimi 回答：我可以帮你总结“" + prompt + "”的关键内容，并整理成清晰的要点。";
    }
};

// User 封装普通用户的身份、余额、默认模型和累计统计。
// Web API 从 SQLite 读取数据后使用该结构在业务层传递。
struct User {
    std::string username;
    std::string password;
    std::string level;
    double balance{};
    std::string defaultModelId;
    int callCount{};
    double totalCost{};

    // 虚析构和虚函数使 User 可以作为角色基类使用。
    virtual ~User() = default;
    virtual std::string role() const { return "user"; }
};

// AdminUser 继承 User，并重写 role() 返回管理员角色。
// 当前管理员账号固定验证，不存入普通用户表。
struct AdminUser : public User {
    std::string role() const override { return "admin"; }
};

// CallRecord 表示一次成功模型调用的完整审计记录。
// 它同时保存模型名称快照，模型以后被删除时历史记录仍可正常展示。
struct CallRecord {
    std::string id;
    std::string time;
    std::string username;
    std::string modelId;
    std::string modelName;
    std::string prompt;
    std::string answer;
    int inputTokens{};
    int outputTokens{};
    int totalTokens{};
    double cost{};
};

// 按课程作业公式模拟 token 数量，并非真实大模型分词器。
// inline 允许函数定义放在头文件中而不会产生重复定义链接错误。
inline int countTokens(const std::string& text) {
    return static_cast<int>(text.size()) / 2 + 1;
}

// 计费公式：输入 token 费用 + 输出 token 费用。
// 该函数无外部状态，是便于测试和复用的纯业务函数。
inline double calculateCost(int inputTokens, int outputTokens, double inputPrice, double outputPrice) {
    return inputTokens * inputPrice + outputTokens * outputPrice;
}

// 生成 SQLite 调用记录使用的本地时间，格式固定为 YYYY-MM-DD HH:MM:SS。
// Windows 与其他系统分别使用线程安全的 localtime_s/localtime_r。
inline std::string nowText() {
    std::time_t now = std::time(nullptr);
    std::tm local{};
#ifdef _WIN32
    localtime_s(&local, &now);
#else
    localtime_r(&now, &local);
#endif
    std::ostringstream oss;
    oss << std::put_time(&local, "%Y-%m-%d %H:%M:%S");
    return oss.str();
}
