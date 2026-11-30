"""命令行入口。

骨架阶段可用命令：

    python -m cw_danmaku rules check --file data/rules/default.yaml
    python -m cw_danmaku config show
    python -m cw_danmaku run

真实运行（``run``）在 M0/M1 接入捕获与识别后可用。
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from .app import DanmakuApp
from .config.settings import Settings
from .config.profile import Profile
from .rules.loader import load_ruleset


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="cw-danmaku", description="货币战争 AI 弹幕陪玩（旁观式）")
    sub = parser.add_subparsers(dest="command", required=True)

    rules = sub.add_parser("rules", help="规则相关")
    rules_sub = rules.add_subparsers(dest="rules_command", required=True)
    check = rules_sub.add_parser("check", help="校验规则文件")
    check.add_argument("--file", default="data/rules/default.yaml")

    config = sub.add_parser("config", help="配置相关")
    config_sub = config.add_subparsers(dest="config_command", required=True)
    show = config_sub.add_parser("show", help="打印当前设置")
    show.add_argument("--profile", default="config/profiles/1920x1080@100.json")

    sub.add_parser("run", help="启动工具（M1 后可用）")
    return parser


def _cmd_rules_check(args: argparse.Namespace) -> int:
    ruleset = load_ruleset(args.file)
    print(f"规则校验通过：{len(ruleset.rules)} 条，version={ruleset.version}")
    for rule in ruleset.rules:
        print(f"  - {rule.id} [{rule.event}] -> {rule.emit.priority.value} :: {rule.description}")
    return 0


def _cmd_config_show(args: argparse.Namespace) -> int:
    settings = Settings()
    data = settings.to_dict()
    data["profile_path"] = args.profile
    print(json.dumps(data, ensure_ascii=False, indent=2))
    profile_path = args.profile
    try:
        profile = Profile.from_json(Path(profile_path).read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        print(f"[warn] 无法读取 profile {profile_path}: {exc}", file=sys.stderr)
        return 1
    print(json.dumps(profile.to_dict(), ensure_ascii=False, indent=2))
    return 0


def _cmd_run(_: argparse.Namespace) -> int:
    app = DanmakuApp()
    print(
        "[骨架] 未接入捕获/识别/覆盖层。M0 完成后运行 scripts/capture_probe.py。",
        file=sys.stderr,
    )
    _ = app
    return 0


def main(argv: list[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    if args.command == "rules" and args.rules_command == "check":
        return _cmd_rules_check(args)
    if args.command == "config" and args.config_command == "show":
        return _cmd_config_show(args)
    if args.command == "run":
        return _cmd_run(args)
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
