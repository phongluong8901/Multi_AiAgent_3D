/** Một ngữ pháp dùng cho chấm điểm, đồ thị và cây gửi cho bộ đại số. Không thực thi mã nhập. */
export type Expr = string | [string, Expr] | [string, Expr, Expr];
export type Bindings = Record<string, number>;
const unary: Record<string,(v:number)=>number> = {
  neg:v=>-v, sqrt:Math.sqrt, abs:Math.abs, sin:Math.sin, cos:Math.cos,
  tan:v=>Math.abs(Math.cos(v)) < 1e-14 ? NaN : Math.tan(v),
  exp:Math.exp, ln:Math.log, log:Math.log10, asin:Math.asin, acos:Math.acos, atan:Math.atan,
};
const ops: Record<string,(a:number,b:number)=>number> = {
  '+':(a,b)=>a+b, '-':(a,b)=>a-b, '*':(a,b)=>a*b, '/':(a,b)=>a/b,
  '^':(a,b)=>a===0 && b===0 ? NaN : a**b,
};

export function parseExpression(text: string, variables = ''): Expr {
  if (!text.trim() || text.length > 512) throw Error('Nhập biểu thức từ 1 đến 512 ký tự.');
  const src = text.toLowerCase().replace(/\\(?:left|right)|\\[,!; ]/g,'')
    .replace(/\\(?:d?frac)/g,'frac').replace(/\\(?:cdot|times)|[·×]/g,'*').replace(/÷/g,'/')
    .replace(/\\(?:pi|sqrt|sin|cos|tan|ln|log)/g,x=>x.slice(1))
    .replace(/[−–]/g,'-').replace(/²/g,'^2').replace(/³/g,'^3').replace(/\*\*/g,'^')
    .replace(/π/g,'pi').replace(/√/g,'sqrt').replace(/,/g,'.');
  const parts = src.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|sqrt|frac|pi|a?sin|a?cos|a?tan|abs|exp|ln|log|[^\s]/g) || [];
  const num = (t:string)=>/^[.\d]/.test(t);
  if (parts.length>180) throw Error('Biểu thức quá dài.');
  let pos = 0;
  const peek = () => parts[pos] || '';
  const match = (op:string) => peek()===op && !!parts[pos++];
  function atom():Expr {
    const t = parts[pos++];
    if (!t) throw Error('Thiếu số hoặc biến.');
    if (num(t) || t==='pi' || t==='e' || (t.length===1 && variables.includes(t))) return t;
    if (t==='(' || t==='{') {
      const sub = sum();
      if (!match(t==='(' ? ')' : '}')) throw Error('Thiếu dấu đóng ngoặc.');
      return sub;
    }
    if (t==='frac') {
      if (peek()!=='{') throw Error('Dùng \\frac{a}{b}.');
      const a=atom();
      if (peek()!=='{') throw Error('Thiếu mẫu số.');
      return ['/',a,atom()];
    }
    if (Object.prototype.hasOwnProperty.call(unary,t) && t!=='neg') {
      if (t!=='sqrt' && peek()!=='(' && peek()!=='{') throw Error('Hãy đặt đối số hàm trong ngoặc.');
      return [t,atom()];
    }
    throw Error('Không nhận diện ký hiệu “'+t+'”.');
  }
  function signed():Expr {
    if (match('-')) return ['neg',signed()];
    if (match('+')) return signed();
    let x=atom();
    if (match('%')) x=['/',x,'100'];
    if (match('^')) x=['^',x,signed()];
    return x;
  }
  function product():Expr {
    let x=signed();
    while (peek() && !['+', '-', ')', '}'].includes(peek())) {
      if (match('/')) x=['/',x,signed()];
      else if (match('*')) x=['*',x,signed()];
      else {
        if (num(peek()) || peek()==='%') throw Error('Thiếu phép tính giữa hai số.');
        x=['*',x,signed()];
      }
    }
    return x;
  }
  function sum():Expr {
    let x=product();
    while (peek()==='+' || peek()==='-') x=[parts[pos++],x,product()];
    return x;
  }
  const result=sum();
  if (peek()) throw Error('Dư dấu ngoặc.');
  return result;
}

export function evaluate(expr:Expr, env:Bindings={}):number {
  if (typeof expr==='string') return expr==='pi' ? Math.PI : expr==='e' ? Math.E : env[expr] ?? Number(expr);
  const a=evaluate(expr[1],env);
  if (!Number.isFinite(a)) return NaN;
  if (expr.length===2) return unary[expr[0]](a);
  const b=evaluate(expr[2],env);
  return Number.isFinite(b) ? ops[expr[0]](a,b) : NaN;
}

export function numericAnswer(raw:string):number|null {
  try {
    const value=evaluate(parseExpression(raw));
    return Number.isFinite(value) ? value : null;
  } catch {return null;}
}

export function answerAdvice(raw:string, target:number):string {
  if (!raw.trim()) return 'Nhập kết quả trước khi kiểm tra.';
  const n=numericAnswer(raw);
  if (n===null) return 'Kiểm tra dấu ngoặc, mẫu số và miền xác định. Có thể nhập 3/4, √2, 2π hoặc (1+2)^3.';
  if (n===-target) return 'Độ lớn đúng, hãy kiểm tra dấu khi chuyển vế hoặc nhân số âm.';
  if (Math.abs(n*target-1)<1e-7) return 'Có thể bạn đã đảo tử và mẫu số.';
  if (target && [100,.01].some(k=>Math.abs(n/target-k)<1e-7)) return 'Kiểm tra bước đổi phần trăm sang số thập phân.';
  if (Math.abs(n-target)<.01) return 'Kết quả rất gần. Giữ phân số hoặc thêm chữ số thập phân.';
  return 'Kiểm tra lại phép tính ở bước này. Mở gợi ý đầu tiên để xem công thức.';
}
