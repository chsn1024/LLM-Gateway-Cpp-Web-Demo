#pragma once

#include "Domain.h"
#include <sqlite3.h>
#include <stdexcept>
#include <string>
#include <vector>

// Database 封装 SQLite C API，是后端的数据访问层。
// Crow 路由不直接拼写 SQL，而是调用该类的查询和修改函数，
// 从而把 HTTP 控制逻辑与数据库细节分离。
class Database {
private:
    // sqlite3* 是数据库连接句柄，由 Database 对象独占管理。
    sqlite3* db{};

    // 执行不需要绑定参数的简单 SQL。
    // SQLite 返回错误时转成 C++ 异常，由上层统一处理。
    void exec(const std::string& sql) {
        char* error = nullptr;
        if (sqlite3_exec(db, sql.c_str(), nullptr, nullptr, &error) != SQLITE_OK) {
            std::string message = error ? error : "sqlite error";
            sqlite3_free(error);
            throw std::runtime_error(message);
        }
    }

public:
    // explicit 防止字符串被隐式转换成 Database 对象。
    // 构造时打开数据库并自动完成建表、初始化。
    explicit Database(const std::string& path) {
        if (sqlite3_open(path.c_str(), &db) != SQLITE_OK) {
            throw std::runtime_error("cannot open sqlite database");
        }
        init();
    }

    // RAII：对象析构时自动关闭 SQLite 连接，避免资源泄漏。
    ~Database() {
        if (db) sqlite3_close(db);
    }

    // 禁止复制，避免两个对象持有并重复关闭同一个 sqlite3* 句柄。
    Database(const Database&) = delete;
    Database& operator=(const Database&) = delete;

    // 创建模型、用户和调用记录三张表；IF NOT EXISTS 支持重复启动。
    void init() {
        exec("CREATE TABLE IF NOT EXISTS models(id TEXT PRIMARY KEY,name TEXT,provider TEXT,type TEXT,input_price REAL,output_price REAL,status TEXT,priority INTEGER,call_count INTEGER);");
        exec("CREATE TABLE IF NOT EXISTS users(username TEXT PRIMARY KEY,password TEXT,level TEXT,balance REAL,default_model_id TEXT,call_count INTEGER,total_cost REAL);");
        exec("CREATE TABLE IF NOT EXISTS records(id TEXT PRIMARY KEY,time TEXT,username TEXT,model_id TEXT,model_name TEXT,prompt TEXT,answer TEXT,input_tokens INTEGER,output_tokens INTEGER,total_tokens INTEGER,cost REAL);");
        seedIfEmpty();
    }

    // 数据库第一次运行且模型表为空时写入默认模型和默认用户。
    void seedIfEmpty() {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "SELECT COUNT(*) FROM models;", -1, &stmt, nullptr);
        int count = 0;
        if (sqlite3_step(stmt) == SQLITE_ROW) count = sqlite3_column_int(stmt, 0);
        sqlite3_finalize(stmt);
        // 已存在模型说明数据库已经初始化，不覆盖用户的现有数据。
        if (count > 0) return;

        exec("INSERT INTO models VALUES"
             "('qwen','Qwen','Alibaba','文本模型',0.000001,0.000002,'enabled',90,0),"
             "('deepseek','DeepSeek','DeepSeek','代码模型',0.000001,0.000003,'enabled',95,0),"
             "('kimi','Kimi','Moonshot','文本模型',0.000001,0.000002,'enabled',85,0);");
        exec("INSERT INTO users VALUES"
             "('zhangsan','123456','普通用户',100.0,'qwen',0,0.0),"
             "('lisi','123456','VIP用户',100.0,'deepseek',0,0.0),"
             "('wangwu','123456','企业用户',300.0,'kimi',0,0.0);");
    }

    // 查询全部模型，并把每一行转换为 Model 对象。
    // 返回 vector 值对象，离开函数后不依赖 sqlite3_stmt 生命周期。
    std::vector<Model> models() {
        std::vector<Model> rows;
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "SELECT id,name,provider,type,input_price,output_price,status,priority,call_count FROM models ORDER BY priority DESC;", -1, &stmt, nullptr);
        // sqlite3_step 每次移动到下一行，column_* 按列读取字段。
        while (sqlite3_step(stmt) == SQLITE_ROW) {
            Model m;
            m.id = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 0));
            m.name = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 1));
            m.provider = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 2));
            m.type = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 3));
            m.inputPrice = sqlite3_column_double(stmt, 4);
            m.outputPrice = sqlite3_column_double(stmt, 5);
            m.status = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 6));
            m.priority = sqlite3_column_int(stmt, 7);
            m.callCount = sqlite3_column_int(stmt, 8);
            rows.push_back(m);
        }
        // prepared statement 使用完必须 finalize，释放 SQLite 资源。
        sqlite3_finalize(stmt);
        return rows;
    }

    // 查询所有普通用户，并按用户名排序返回。
    std::vector<User> users() {
        std::vector<User> rows;
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "SELECT username,password,level,balance,default_model_id,call_count,total_cost FROM users ORDER BY username;", -1, &stmt, nullptr);
        while (sqlite3_step(stmt) == SQLITE_ROW) {
            User u;
            u.username = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 0));
            u.password = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 1));
            u.level = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 2));
            u.balance = sqlite3_column_double(stmt, 3);
            u.defaultModelId = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 4));
            u.callCount = sqlite3_column_int(stmt, 5);
            u.totalCost = sqlite3_column_double(stmt, 6);
            rows.push_back(u);
        }
        sqlite3_finalize(stmt);
        return rows;
    }

    // 查询全部调用记录，按时间倒序，前端因此优先展示最近记录。
    std::vector<CallRecord> records() {
        std::vector<CallRecord> rows;
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "SELECT id,time,username,model_id,model_name,prompt,answer,input_tokens,output_tokens,total_tokens,cost FROM records ORDER BY time DESC;", -1, &stmt, nullptr);
        while (sqlite3_step(stmt) == SQLITE_ROW) {
            CallRecord r;
            r.id = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 0));
            r.time = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 1));
            r.username = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 2));
            r.modelId = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 3));
            r.modelName = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 4));
            r.prompt = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 5));
            r.answer = reinterpret_cast<const char*>(sqlite3_column_text(stmt, 6));
            r.inputTokens = sqlite3_column_int(stmt, 7);
            r.outputTokens = sqlite3_column_int(stmt, 8);
            r.totalTokens = sqlite3_column_int(stmt, 9);
            r.cost = sqlite3_column_double(stmt, 10);
            rows.push_back(r);
        }
        sqlite3_finalize(stmt);
        return rows;
    }

    // 使用预处理语句验证用户名和密码。
    // ? 占位符配合 bind 可避免手工拼接引起的 SQL 注入和转义问题。
    bool authenticateUser(const std::string& username, const std::string& password) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "SELECT COUNT(*) FROM users WHERE username=? AND password=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, password.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(stmt) == SQLITE_ROW && sqlite3_column_int(stmt, 0) > 0;
        sqlite3_finalize(stmt);
        return ok;
    }

    // 按用户名查询单个用户，通过 out 引用返回结果。
    // 当前实现复用 users()，数据量较小，代码更直观。
    bool getUser(const std::string& username, User& out) {
        for (auto& u : users()) if (u.username == username) { out = u; return true; }
        return false;
    }

    // 按模型编号查询单个模型。
    bool getModel(const std::string& id, Model& out) {
        for (auto& m : models()) if (m.id == id) { out = m; return true; }
        return false;
    }

    // 一次成功调用会同时影响三处数据：
    // 1. 新增调用记录；2. 扣用户余额并更新统计；3. 增加模型调用次数。
    // 使用事务保证这些修改作为一个整体提交，避免出现只更新一半的数据。
    void addRecordAndCharge(const CallRecord& r) {
        exec("BEGIN TRANSACTION;");
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "INSERT INTO records VALUES(?,?,?,?,?,?,?,?,?,?,?);", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, r.id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, r.time.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 3, r.username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 4, r.modelId.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 5, r.modelName.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 6, r.prompt.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 7, r.answer.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_int(stmt, 8, r.inputTokens);
        sqlite3_bind_int(stmt, 9, r.outputTokens);
        sqlite3_bind_int(stmt, 10, r.totalTokens);
        sqlite3_bind_double(stmt, 11, r.cost);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);

        // 同一 SQL 原子更新余额、用户调用次数和累计消费。
        sqlite3_prepare_v2(db, "UPDATE users SET balance=balance-?, call_count=call_count+1, total_cost=total_cost+? WHERE username=?;", -1, &stmt, nullptr);
        sqlite3_bind_double(stmt, 1, r.cost);
        sqlite3_bind_double(stmt, 2, r.cost);
        sqlite3_bind_text(stmt, 3, r.username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);

        sqlite3_prepare_v2(db, "UPDATE models SET call_count=call_count+1 WHERE id=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, r.modelId.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
        // 三组操作都执行完后统一提交事务。
        exec("COMMIT;");
    }

    // 新增模型；新模型默认启用且调用次数从 0 开始。
    void addModel(const Model& m) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "INSERT INTO models VALUES(?,?,?,?,?,?,?,?,0);", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, m.id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, m.name.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 3, m.provider.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 4, m.type.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_double(stmt, 5, m.inputPrice);
        sqlite3_bind_double(stmt, 6, m.outputPrice);
        sqlite3_bind_text(stmt, 7, "enabled", -1, SQLITE_TRANSIENT);
        sqlite3_bind_int(stmt, 8, m.priority);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 修改指定模型的输入和输出 token 单价。
    void updateModelPrice(const std::string& id, double inputPrice, double outputPrice) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "UPDATE models SET input_price=?, output_price=? WHERE id=?;", -1, &stmt, nullptr);
        sqlite3_bind_double(stmt, 1, inputPrice);
        sqlite3_bind_double(stmt, 2, outputPrice);
        sqlite3_bind_text(stmt, 3, id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 使用 SQL CASE 在 enabled/disabled 两个状态之间切换。
    void toggleModelStatus(const std::string& id) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "UPDATE models SET status=CASE WHEN status='enabled' THEN 'disabled' ELSE 'enabled' END WHERE id=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 删除模型后清空引用它的用户默认模型，避免留下无效外键式引用。
    void deleteModel(const std::string& id) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "DELETE FROM models WHERE id=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
        sqlite3_prepare_v2(db, "UPDATE users SET default_model_id='' WHERE default_model_id=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, id.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 新增用户；用户名是主键，重复时 sqlite3_step 不会返回 SQLITE_DONE。
    bool addUser(const User& u) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "INSERT INTO users VALUES(?,?,?,?,?,0,0);", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, u.username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, u.password.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 3, u.level.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_double(stmt, 4, u.balance);
        sqlite3_bind_text(stmt, 5, u.defaultModelId.c_str(), -1, SQLITE_TRANSIENT);
        bool ok = sqlite3_step(stmt) == SQLITE_DONE;
        sqlite3_finalize(stmt);
        return ok;
    }

    // 按用户名删除普通用户。
    void deleteUser(const std::string& username) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "DELETE FROM users WHERE username=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 修改用户等级，合法性由 main.cpp 的 API 参数校验负责。
    void updateUserLevel(const std::string& username, const std::string& level) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "UPDATE users SET level=? WHERE username=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, level.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 数据库直接执行 balance = balance + amount，确保充值基于最新余额。
    void rechargeUser(const std::string& username, double amount) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "UPDATE users SET balance=balance+? WHERE username=?;", -1, &stmt, nullptr);
        sqlite3_bind_double(stmt, 1, amount);
        sqlite3_bind_text(stmt, 2, username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }

    // 更新用户默认模型编号；上层已检查模型存在且处于启用状态。
    void setDefaultModel(const std::string& username, const std::string& modelId) {
        sqlite3_stmt* stmt{};
        sqlite3_prepare_v2(db, "UPDATE users SET default_model_id=? WHERE username=?;", -1, &stmt, nullptr);
        sqlite3_bind_text(stmt, 1, modelId.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_bind_text(stmt, 2, username.c_str(), -1, SQLITE_TRANSIENT);
        sqlite3_step(stmt);
        sqlite3_finalize(stmt);
    }
};
