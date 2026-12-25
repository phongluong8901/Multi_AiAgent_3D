"""Đại số cục bộ. Tách phép tính tốn thời gian khỏi tiến trình MCP."""
import ast
import json
import math
import sys


def symbolic(expression: str, operation: str, variable: str) -> dict:
    import sympy as sp

    if len(expression) > 512 or len(variable) != 1 or variable not in "xyzabctuv":
        raise ValueError("Biểu thức tối đa 512 ký tự, biến là x, y, z, a, b, c, t, u hoặc v.")
    symbols = {k: sp.Symbol(k, real=True) for k in "xyzabctuv"}
    names = {**symbols, "pi": sp.pi, "e": sp.E}
    funcs = {"sqrt": sp.sqrt, "abs": sp.Abs, "ln": sp.log, "log": lambda v: sp.log(v, 10),
             "exp": sp.exp, "sin": sp.sin, "cos": sp.cos, "tan": sp.tan,
             "asin": sp.asin, "acos": sp.acos, "atan": sp.atan}
    budget = 110

    # Không gọi eval hay sympify trên chuỗi của người dùng.
    def build(node, depth=0):
        nonlocal budget
        budget -= 1
        if depth > 24 or budget < 0:
            raise ValueError("Hãy tách biểu thức thành các bước ngắn hơn.")
        if isinstance(node, ast.Constant) and type(node.value) in (int, float):
            if not math.isfinite(node.value) or abs(node.value) > 10**15:
                raise ValueError("Số vượt giới hạn tính toán.")
            return sp.Rational(str(node.value))
        if isinstance(node, ast.Name) and node.id in names:
            return names[node.id]
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.USub, ast.UAdd)):
            val = build(node.operand, depth+1)
            return -val if isinstance(node.op, ast.USub) else val
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name) and node.func.id in funcs:
            if len(node.args) == 1 and not node.keywords:
                return funcs[node.func.id](build(node.args[0], depth+1))
        if isinstance(node, ast.BinOp):
            a = build(node.left, depth+1)
            b = build(node.right, depth+1)
            if isinstance(node.op, ast.Add):
                return a+b
            if isinstance(node.op, ast.Sub):
                return a-b
            if isinstance(node.op, ast.Mult):
                return a*b
            if isinstance(node.op, ast.Div):
                if b == 0:
                    raise ValueError("Mẫu số phải khác 0.")
                return a/b
            if isinstance(node.op, ast.Pow):
                if b.is_number and (not b.is_real or abs(b) > 64):
                    raise ValueError("Số mũ vượt giới hạn.")
                if a.is_Rational and b.is_Integer and (a.p.bit_length()+a.q.bit_length())*abs(b)>4096:
                    raise ValueError("Lũy thừa quá lớn.")
                if a == 0 and b == 0:
                    raise ValueError("Không xác định 0 mũ 0.")
                return a**b
        raise ValueError("Chỉ nhận số, biến, phép tính và hàm toán học được hỗ trợ.")

    if operation == "verify" and expression.count("=") != 1:
        raise ValueError("Cần hai vế của đẳng thức để kiểm tra.")
    parts = expression.replace("^", "**").split("=")
    if len(parts) > 2 or (len(parts) == 2 and operation not in ("solve", "verify")):
        raise ValueError("Chọn giải phương trình hoặc kiểm tra đẳng thức khi nhập hai vế.")
    x = symbols[variable]
    nodes = [ast.parse(p.strip(), mode="eval").body for p in parts]
    values = [build(node) for node in nodes]
    if any(val.has(sp.zoo, sp.nan, sp.oo, -sp.oo) for val in values):
        raise ValueError("Biểu thức không xác định.")
    f = values[0] - (values[1] if len(values) > 1 else 0)
    # Lưu miền xác định trước khi SymPy rút gọn các nhân tử chung.
    domain = sp.S.Reals
    if operation == "solve":
        if any(isinstance(n, ast.Name) and n.id in symbols and n.id != variable
               for tree in nodes for n in ast.walk(tree)):
            raise ValueError("Cần phương trình một ẩn thực.")
        for tree in nodes:
            for node in ast.walk(tree):
                if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Div):
                    domain -= sp.solveset(build(node.right), x, domain=sp.S.Reals)
                if isinstance(node, ast.BinOp) and isinstance(node.op, ast.Pow) and build(node.right).is_negative:
                    domain -= sp.solveset(build(node.left), x, domain=sp.S.Reals)
                if isinstance(node, ast.Call) and node.func.id in ("sqrt", "ln", "log"):
                    g = build(node.args[0])
                    # Điều kiện vẫn cần thiết khi hai vế triệt tiêu.
                    domain &= sp.solveset(g >= 0 if node.func.id == "sqrt" else g > 0, x, domain=sp.S.Reals)
                if isinstance(node, ast.Call) and node.func.id in ("asin", "acos", "tan"):
                    domain &= sp.calculus.util.continuous_domain(build(node), x, sp.S.Reals)
        for val in values:
            domain &= sp.calculus.util.continuous_domain(val, x, sp.S.Reals)
        result = sp.solveset(f, x, domain=domain)
        detail = f"Chuyển về {f} = 0. Miền xét {domain}. Tập nghiệm thực"
    elif operation == "verify":
        result = sp.simplify(sp.trigsimp(f))
        detail = ("Hiệu hai vế bằng 0 trên miền chung" if result == 0
                  else "Chưa xác nhận đồng nhất. Hiệu hai vế sau rút gọn")
    elif operation == "differentiate":
        result = sp.diff(f, x)
        detail = f"Đạo hàm theo {x}. Các biến còn lại là hằng số"
    elif operation == "integrate":
        result = sp.integrate(f, x)
        detail = "Một nguyên hàm. Cộng hằng số C trên mỗi khoảng xác định"
    elif operation == "factor":
        result = sp.factor(f)
        detail = "Phân tích nhân tử trên miền xác định ban đầu"
    elif operation == "simplify":
        result = sp.simplify(f)
        detail = "Rút gọn trên miền xác định ban đầu"
    else:
        raise ValueError("Phép tính chưa hỗ trợ.")
    if result.has(sp.Integral, sp.ConditionSet):
        detail = "Chưa tìm được dạng tường minh"
    return {"detail": detail, "result": str(result)[:4096], "tex": sp.latex(result)[:4096]}


if __name__ == "__main__":
    if sys.platform.startswith("linux"):
        import resource
        resource.setrlimit(resource.RLIMIT_AS, (768 << 20, 768 << 20))
    try:
        args = json.load(sys.stdin)
        print(json.dumps(symbolic(**args)))
    except Exception as exc:
        print(json.dumps({"error": str(exc)[:280]}))

