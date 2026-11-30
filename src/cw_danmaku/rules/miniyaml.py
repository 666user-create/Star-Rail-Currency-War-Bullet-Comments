"""极简 YAML 子集解析器（零第三方依赖）。

只支持本仓库规则文件用到的语法子集：

- 缩进映射 / 序列；
- ``- `` 列表项，含行内映射（``- id: x``）；
- 行内流式映射 ``{a: 1, b: 2}`` 与流式序列 ``[a, b]``；
- 标量：整数、浮点、布尔、null、单/双引号字符串、普通字符串；
- ``#`` 注释。

刻意不做完整 YAML：不支持锚点/别名、多行块标量、复杂键、制表符缩进。
当环境中安装了 PyYAML 时，``loader`` 会优先使用它；本模块是离线兜底。
"""

from __future__ import annotations

from typing import Any


def _strip_comment(line: str) -> str:
    """去掉行尾 ``#`` 注释（尊重引号）。"""
    out: list[str] = []
    quote: str | None = None
    for ch in line:
        if quote:
            out.append(ch)
            if ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
            out.append(ch)
            continue
        if ch == "#":
            break
        out.append(ch)
    return "".join(out).rstrip()


def _split_top(text: str, sep: str) -> list[str]:
    """在顶层（不在引号/括号内）按 ``sep`` 切分。"""
    parts: list[str] = []
    buf: list[str] = []
    depth = 0
    quote: str | None = None
    for ch in text:
        if quote:
            buf.append(ch)
            if ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
            buf.append(ch)
            continue
        if ch in "[{":
            depth += 1
        elif ch in "]}":
            depth -= 1
        if ch == sep and depth == 0:
            parts.append("".join(buf))
            buf = []
            continue
        buf.append(ch)
    if buf:
        parts.append("".join(buf))
    return [p.strip() for p in parts if p.strip() != ""]


def _split_key(content: str) -> tuple[str | None, str]:
    """把 ``key: value`` 拆成 ``(key, value)``；不合法返回 ``(None, content)``。"""
    depth = 0
    quote: str | None = None
    for idx, ch in enumerate(content):
        if quote:
            if ch == quote:
                quote = None
            continue
        if ch in "\"'":
            quote = ch
            continue
        if ch in "[{":
            depth += 1
            continue
        if ch in "]}":
            depth -= 1
            continue
        if ch == ":" and depth == 0:
            if idx + 1 == len(content) or content[idx + 1] == " ":
                return content[:idx].strip(), content[idx + 1:].strip()
    return None, content


def _unquote(text: str) -> str:
    if len(text) >= 2 and text[0] == text[-1] and text[0] in "\"'":
        inner = text[1:-1]
        if text[0] == "'":
            return inner.replace("''", "'")
        return inner.replace('\\"', '"').replace("\\n", "\n")
    return text


def _parse_scalar(text: str) -> Any:
    text = text.strip()
    if text == "":
        return None
    if text[0] == "{":
        return _parse_flow_map(text)
    if text[0] == "[":
        return _parse_flow_list(text)
    if text[0] in "\"'":
        return _unquote(text)
    low = text.lower()
    if low in ("null", "~"):
        return None
    if low == "true":
        return True
    if low == "false":
        return False
    try:
        return int(text)
    except ValueError:
        pass
    try:
        return float(text)
    except ValueError:
        pass
    return text


def _parse_flow_map(text: str) -> dict[str, Any]:
    inner = text[1:-1]
    result: dict[str, Any] = {}
    for part in _split_top(inner, ","):
        key, value = _split_key(part)
        if key is None:
            continue
        result[key] = _parse_scalar(value) if value != "" else None
    return result


def _parse_flow_list(text: str) -> list[Any]:
    inner = text[1:-1]
    return [_parse_scalar(part) for part in _split_top(inner, ",")]


def _clean(text: str) -> list[tuple[int, str]]:
    lines: list[tuple[int, str]] = []
    for raw in text.splitlines():
        stripped = _strip_comment(raw)
        if stripped.strip() == "":
            continue
        indent = len(stripped) - len(stripped.lstrip(" "))
        lines.append((indent, stripped.strip()))
    return lines


def _parse_block(lines: list[tuple[int, str]], i: int, indent: int) -> tuple[Any, int]:
    if i >= len(lines):
        return None, i
    content = lines[i][1]
    if content.startswith("- "):
        return _parse_list(lines, i, indent)
    return _parse_map(lines, i, indent)


def _parse_map(lines: list[tuple[int, str]], i: int, indent: int) -> tuple[dict[str, Any], int]:
    result: dict[str, Any] = {}
    while i < len(lines):
        line_indent, content = lines[i]
        if line_indent < indent:
            break
        if line_indent > indent:
            raise ValueError(f"缩进异常：{content}")
        if content.startswith("- "):
            break
        key, value = _split_key(content)
        if key is None:
            raise ValueError(f"无法解析的行：{content}")
        if value != "":
            result[key] = _parse_scalar(value)
            i += 1
        else:
            i += 1
            if i < len(lines) and lines[i][0] > indent:
                result[key], i = _parse_block(lines, i, lines[i][0])
            else:
                result[key] = None
    return result, i


def _parse_list(lines: list[tuple[int, str]], i: int, indent: int) -> tuple[list[Any], int]:
    result: list[Any] = []
    while i < len(lines):
        line_indent, content = lines[i]
        if line_indent != indent or not content.startswith("- "):
            break
        rest = content[2:].strip()
        if rest == "":
            i += 1
            if i < len(lines) and lines[i][0] > indent:
                item, i = _parse_block(lines, i, lines[i][0])
            else:
                item = None
            result.append(item)
            continue
        key, _ = _split_key(rest)
        if key is not None:
            # 行内映射项：把该行改写成普通映射行，缩进为其内容的列。
            lines[i] = (indent + 2, rest)
            item, i = _parse_map(lines, i, indent + 2)
            result.append(item)
            continue
        result.append(_parse_scalar(rest))
        i += 1
    return result, i


def load(text: str) -> Any:
    """解析 YAML 子集文本，返回 Python 对象。"""
    lines = _clean(text)
    if not lines:
        return {}
    value, _ = _parse_block(lines, 0, lines[0][0])
    return value


__all__ = ["load"]
