# 货币战争 AI 弹幕陪玩（cw-danmaku）

《崩坏：星穹铁道》「货币战争」的旁观式桌面弹幕工具。

**只读，不操作**：捕获游戏画面 → 识别界面与文本 → 按规则（可选 LLM）生成弹幕 → 以透明、点击穿透的覆盖层显示。
不读内存、不注入 DLL、不模拟键鼠、不爬取第三方弹幕。

## 当前状态：骨架（Skeleton）

本仓库当前是**项目框架**，不依赖游戏、不依赖截图样本即可运行与测试：

- 模块边界与数据模型（`Frame` / `GameEvent` / `Option` / `Danmaku`）
- 线程安全有界 `EventBus`
- 纯函数 `RuleEngine` + 规则 schema 与加载器（内置 YAML 子集解析器，零依赖）
- `DanmakuScheduler`（优先级 / 去重 / 冷却 / 过期 / 车道上限）
- 界面状态机（连续帧确认、未知静默）
- 配置 / 标定 Profile schema、JSONL 遥测日志
- 捕获 / 感知 / 覆盖层 / LLM / UI 的接口骨架（未接真实实现）
- 探针与回放脚本骨架、测试骨架

完整产品目标与验收门槛见 [`docs/plans/2026-11-21-currency-war-danmaku-plan.md`](docs/plans/2026-11-21-currency-war-danmaku-plan.md)。

## 零第三方依赖

骨架核心**只用 Python 3.11 标准库**，无网络也能直接运行与测试。
`pydantic` / `PyYAML` 等已移入可选依赖：规则文件用 YAML 时，若安装了 PyYAML 则优先使用，否则回退到内置的 YAML 子集解析器。

## 目录结构

```
src/cw_danmaku/
  models/        共享数据对象与枚举
  events/        EventBus（线程安全有界队列）
  rules/         规则 schema、加载器、引擎、内置 YAML 子集解析器
  overlay/       弹幕调度（车道/去重/冷却/过期）
  perception/    界面状态机（识别实现待接）
  capture/       帧源接口（WGC/dxcam 待接）
  llm/           LLM Provider 接口（待接）
  telemetry/     JSONL 日志
  config/        设置与标定 Profile
  ui/            覆盖层渲染接口（Qt 待接）
  app.py         应用装配
  cli.py         命令行入口
config/profiles/ 标定 Profile 示例（归一化 ROI）
data/rules/      默认规则
scripts/         探针 / 回放 / 延迟基准脚本
tests/           离线测试（标准库 unittest）
```

## 本地运行（无需安装）

```powershell
# 测试
python -m unittest discover -s tests -t .

# CLI（免安装启动器，自动把 src 加入路径）
python cw-danmaku.py rules check --file data/rules/default.yaml
python cw-danmaku.py config show
python cw-danmaku.py run

# 或显式设置路径
$env:PYTHONPATH = "src"
python -m cw_danmaku rules check --file data/rules/default.yaml

# 脚本（脚本内已做路径引导）
python scripts/capture_probe.py --seconds 30 --out samples/raw
python scripts/overlay_probe.py
python scripts/replay.py --frames samples/event_choice --labels samples/event_choice/labels.json
python scripts/benchmark_latency.py --triggers 20
```

## 安装（可选，进入 M0/M1 时）

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[dev]"          # 仅开发/测试
.\.venv\Scripts\python.exe -m pip install -e ".[capture,vision,overlay,llm,yaml]"  # 接真实能力
```

真实捕获 / 识别 / 覆盖层依赖 `[vision,overlay,capture,llm]`，在 M0 可行性验证时安装，不在本骨架阶段强制。

## 免责声明

本项目为个人旁观/陪伴工具，不向游戏注入、不模拟输入、不自动操作，不承诺官方许可。使用风险由使用者自行判断。
