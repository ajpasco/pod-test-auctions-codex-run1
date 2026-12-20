import ast
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMMUTABLE = re.compile(r"\b(?:UPDATE|DELETE\s+FROM)\s+(?:\w+\.)?(?:log_entries|admin_actions)\b", re.I)
MONEY = re.compile(r"\b(\w+_cents)\b")
WEB = (
    (re.compile(r"\bfetch\s*\("), {"lib/api.ts"}, "REST requests belong in lib/api.ts"),
    (re.compile(r"\bnew\s+WebSocket\s*\("), {"lib/live.ts"}, "WebSocket belongs in lib/live.ts"),
    (
        re.compile(r"\bIntl\.(?:DateTimeFormat|NumberFormat)|\.(?:toFixed|toLocaleString)\s*\("),
        {"lib/format.ts"},
        "display formatting belongs in lib/format.ts",
    ),
    (
        re.compile(r"\bprocess\s*(?:\.\s*env|\[\s*['\"]env['\"]\s*\])"),
        {"lib/env.ts", "next.config.ts"},
        "environment reads belong in lib/env.ts or next.config.ts",
    ),
)
CSS = re.compile(
    r"(?:#[\da-fA-F]{3,8}\b|\b(?:rgb|hsl)a?\(|"
    r"(?:color|background(?:-color)?|border-radius|font-family|font-size|box-shadow|text-shadow)\s*:"
    r"\s*(?!var\(|inherit\b|transparent\b|none\b|currentColor\b|\s)[^;{}]+)"
)
JS_STYLE = re.compile(
    r"\b(?:color|backgroundColor|borderColor|fontFamily|fontSize|borderRadius|boxShadow|textShadow)"
    r"\s*:\s*(?:['\"](?!var\(|inherit|transparent|none|currentColor)[^'\"]+['\"]|\d+)"
)


def dotted(node: ast.AST) -> str:
    if isinstance(node, ast.Name):
        return node.id
    if isinstance(node, ast.Attribute):
        return f"{dotted(node.value)}.{node.attr}"
    return ""


def fastapi(path: str, source: str) -> list[tuple[int, str]]:
    if not path.endswith(".py") or not path.startswith(("api/app/", "api/alembic/versions/")):
        return []
    errors = []
    tree = ast.parse(source, filename=path)
    imports: dict[str, str] = {}
    for node in ast.walk(tree):
        if isinstance(node, ast.ImportFrom):
            for alias in node.names:
                imports[alias.asname or alias.name] = f"{node.module}.{alias.name}"
        elif isinstance(node, ast.Import):
            for alias in node.names:
                imports[alias.asname or alias.name] = alias.name
    for node in ast.walk(tree):
        if isinstance(node, ast.ExceptHandler) and path.startswith("api/app/"):
            types = node.type.elts if isinstance(node.type, ast.Tuple) else [node.type]
            if any(item is None or dotted(item).split(".")[-1] in {"Exception", "BaseException"} for item in types):
                errors.append((node.lineno, "catch named application exceptions"))
        if isinstance(node, (ast.Name, ast.Attribute)):
            name = dotted(node)
            first, _, tail = name.partition(".")
            normalized = ".".join(filter(None, (imports.get(first, first), tail)))
            if path != "api/app/settings.py" and normalized in {"os.environ", "os.getenv", "os.environb", "os.getenvb"}:
                errors.append((node.lineno, "environment reads belong in settings.py"))
            if path.startswith("api/app/auctions/") and normalized in {
                "datetime.datetime.now", "datetime.datetime.utcnow", "time.time", "datetime.date.today",
            }:
                errors.append((node.lineno, "auction time comes from PostgreSQL"))
        if isinstance(node, (ast.Import, ast.ImportFrom)) and ("routes" in path or "/routers/" in path):
            if any(re.match(r"^(postmark|postmarker|sendgrid|smtplib)(\.|$)", name) for name in imports.values()):
                errors.append((node.lineno, "mail providers belong in worker code"))
        if isinstance(node, ast.Constant) and isinstance(node.value, str) and IMMUTABLE.search(node.value):
            errors.append((node.lineno, "public logs and audit records are immutable"))
        if isinstance(node, ast.Call):
            name = dotted(node.func).split(".")[-1]
            args = " ".join(ast.unparse(arg) for arg in node.args)
            if name in {"update", "delete"} and re.search(r"\b(?:LogEntry|AdminAction|log_entries|admin_actions)\b", args):
                errors.append((node.lineno, "public logs and audit records are immutable"))
            if name == "Column" and MONEY.search(args) and not re.search(r"\bBigInteger\b", args):
                errors.append((node.lineno, "money requires BigInteger"))
        if isinstance(node, ast.AnnAssign) and MONEY.fullmatch(dotted(node.target)) and isinstance(node.value, ast.Call):
            if dotted(node.value.func).endswith("mapped_column") and not any(
                dotted(arg.func if isinstance(arg, ast.Call) else arg).endswith("BigInteger")
                for arg in node.value.args
            ):
                errors.append((node.lineno, "money requires BigInteger"))
    return errors


def nextjs(path: str, source: str) -> list[tuple[int, str]]:
    if not path.startswith("web/"):
        return []
    relative = path.removeprefix("web/")
    if relative == "app/layout.tsx" and 'href="/design/lotline.css"' not in source:
        return [(1, "root layout must serve the approved design stylesheet")]
    if path.endswith(".css"):
        return [(source.count("\n", 0, match.start()) + 1, "use the shared design stylesheet") for match in CSS.finditer(source)]
    if path.endswith((".js", ".jsx", ".ts", ".tsx", ".mjs")):
        checks = (*WEB, (JS_STYLE, set(), "use the shared design stylesheet"))
        return [
            (source.count("\n", 0, match.start()) + 1, message)
            for rule, allowed, message in checks
            if relative not in allowed
            for match in rule.finditer(source)
        ]
    return []


def main() -> int:
    checker = {"fastapi": fastapi, "nextjs": nextjs}[sys.argv[1]]
    files = subprocess.check_output(  # noqa: S603
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", "-z"], cwd=ROOT
    ).decode().strip("\0")
    failed = False
    for path in sorted(set(files.split("\0"))):
        if not path.endswith((".py", ".css", ".ts", ".tsx", ".js", ".jsx", ".mjs")):
            continue
        filename = ROOT / path
        if not filename.is_file():
            continue
        for line, message in sorted(set(checker(path, filename.read_text()))):
            print(f"{path}:{line}: {message}")
            failed = True
    if checker is nextjs and not (ROOT / "web/app/layout.tsx").is_file():
        print("web/app/layout.tsx: missing root layout")
        failed = True
    return int(failed)


if __name__ == "__main__":
    raise SystemExit(main())
