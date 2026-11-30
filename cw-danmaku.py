"""免安装 CLI 启动器。

把仓库 ``src`` 加入 ``sys.path`` 后调用包内 CLI，无需 ``pip install``：

    python cw-danmaku.py rules check --file data/rules/default.yaml
    python cw-danmaku.py config show
"""

from __future__ import annotations

import sys
from pathlib import Path

SRC = Path(__file__).resolve().parent / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))

from cw_danmaku.cli import main  # noqa: E402

if __name__ == "__main__":
    raise SystemExit(main())
