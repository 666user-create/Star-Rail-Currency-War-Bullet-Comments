"""脚本路径引导：未安装包时把仓库 ``src`` 加入 ``sys.path``。

运行 ``python scripts/xxx.py`` 时，``scripts/`` 目录已在 ``sys.path``，
导入本模块即完成引导，无需 ``pip install``。
"""

import sys
from pathlib import Path

SRC = Path(__file__).resolve().parents[1] / "src"
if str(SRC) not in sys.path:
    sys.path.insert(0, str(SRC))
