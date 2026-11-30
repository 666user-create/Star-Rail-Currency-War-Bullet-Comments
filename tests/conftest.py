"""pytest 配置：保证 ``src`` 布局可被直接导入（未安装包时也能跑）。"""

from __future__ import annotations

import sys
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))
