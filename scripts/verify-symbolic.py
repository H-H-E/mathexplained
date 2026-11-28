#!/usr/bin/env python3
"""Independent, bounded SymPy audit. Parse an allowlisted AST; never sympify/eval model strings."""
import ast
import hashlib
import json
import math
from pathlib import Path
import sympy as sp

ROOT = Path(__file__).resolve().parents[1]


def expression(text, bindings=None):
    if not isinstance(text, str) or not 0 < len(text) <= 600:
        raise ValueError('Expression size outside bounds')
    text = text.replace('−', '-').replace('×', '*').replace('÷', '/').replace('π', 'pi').replace('^', '**')
    tree = ast.parse(text, mode='eval')
    if sum(1 for _ in ast.walk(tree)) > 1024:
        raise ValueError('AST exceeds bounds')
    constants = {'pi': sp.pi, 'e': sp.E}
    constants.update({k: sp.Rational(str(v)) for k, v in (bindings or {}).items()})

    def checked_gcd(a,b):
        if not a.is_Integer or not b.is_Integer or abs(a)>10**9 or abs(b)>10**9 or a==b==0:
            raise ValueError('Invalid GCD arguments')
        return sp.gcd(a,b)

    def checked_choose(n,k):
        if not n.is_Integer or not k.is_Integer or not 0 <= k <= n <= 30:
            raise ValueError('Invalid binomial arguments')
        return sp.binomial(n,k)

    def checked_divisors(n):
        if not n.is_Integer or not 1 <= n <= 10000000:
            raise ValueError('Invalid divisor count input')
        return sp.divisor_count(n)

    def log(n):
        if n <= 0: raise ValueError('Log outside real domain')
        return sp.log(n)

    def sqrt(n):
        if n < 0: raise ValueError('Root outside real domain')
        return sp.sqrt(n)

    def tangent(n):
        if abs(float(sp.N(sp.cos(n)))) < 1e-12: raise ValueError('Undefined tangent')
        return sp.tan(n)

    funcs = {
        'sqrt': (1,sqrt), 'abs': (1,sp.Abs), 'sin': (1,sp.sin), 'cos': (1,sp.cos),
        'tan': (1,tangent), 'ln': (1,log), 'log10': (1,lambda n: log(n)/sp.log(10)),
        'exp': (1,sp.exp), 'floor': (1,sp.floor), 'ceil': (1,sp.ceiling),
        'gcd': (2,checked_gcd), 'lcm': (2,lambda a,b: abs(a*b)/checked_gcd(a,b)),
        'choose': (2,checked_choose), 'factorcount': (1,checked_divisors),
        'min': (2,sp.Min), 'max': (2,sp.Max),
        'median5': (5,lambda *values: sorted(values, key=lambda x:float(sp.N(x)))[2]),
    }

    def visit(node):
        if isinstance(node,ast.Expression): return visit(node.body)
        if isinstance(node,ast.Constant) and type(node.value) in (int,float):
            if not math.isfinite(node.value): raise ValueError('Non-finite literal')
            return sp.Rational(str(node.value))
        if isinstance(node,ast.Name) and node.id in constants: return constants[node.id]
        if isinstance(node,ast.UnaryOp) and isinstance(node.op,(ast.UAdd,ast.USub)):
            n=visit(node.operand); return n if isinstance(node.op,ast.UAdd) else -n
        if isinstance(node,ast.BinOp):
            a,b=visit(node.left),visit(node.right)
            if isinstance(node.op,ast.Add): return a+b
            if isinstance(node.op,ast.Sub): return a-b
            if isinstance(node.op,ast.Mult): return a*b
            if isinstance(node.op,ast.Div):
                if b==0: raise ValueError('Division by zero')
                return a/b
            if isinstance(node.op,ast.Pow):
                if a==0 and b<=0: raise ValueError('Invalid zero power')
                if a<0 and not b.is_Integer: raise ValueError('Fractional negative power unsupported')
                if abs(float(sp.N(b)))>1000: raise ValueError('Exponent exceeds audit bounds')
                return a**b
        if isinstance(node,ast.Call) and isinstance(node.func,ast.Name) and node.func.id in funcs and not node.keywords:
            arity,fn=funcs[node.func.id]
            if len(node.args)!=arity: raise ValueError('Wrong argument count')
            return fn(*(visit(x) for x in node.args))
        raise ValueError(f'Unsupported AST node: {type(node).__name__}')
    value=visit(tree)
    if value.is_real is not True or not math.isfinite(float(sp.N(value))):
        raise ValueError('Not a finite real value')
    return value


def close(actual, expected, tolerance):
    expected=sp.Rational(str(expected))
    return bool(abs(float(sp.N(actual-expected,30))) <= min(tolerance,1e-6)*max(1,abs(float(expected))))


def audit_lesson(file):
    lesson=json.loads(file.read_text())
    results=[]
    for section in ['workedExamples','practice']:
        for i,item in enumerate(lesson[section]):
            for j,check in enumerate(item['checks']):
                name=f'{section}.{i}.checks.{j}'
                try:
                    if check['kind']=='numeric':
                        actual=expression(check['expression'])
                        results.append(dict(location=name,passed=close(actual,check['expected'],check.get('tolerance',1e-9)),exact=str(actual),expected=check['expected']))
                    elif check['kind']=='identity':
                        for k,sample in enumerate(check['samples']):
                            left=expression(check['left'],sample);right=expression(check['right'],sample)
                            results.append(dict(location=name+f'.sample.{k}',passed=close(left,float(sp.N(right)),check.get('tolerance',1e-9)),exactDifference=str(sp.simplify(left-right)),scope='numerical sample, not general proof'))
                    else: raise ValueError('Unsupported check kind')
                except Exception as exc:
                    results.append(dict(location=name,passed=False,error=str(exc)))
    return dict(id=lesson['id'],sha256=hashlib.sha256(file.read_bytes()).hexdigest(),checks=results)


def symbolic_results():
    x=sp.Symbol('x', real=True)
    h=sp.Symbol('h', real=True, nonzero=True)
    b=sp.Symbol('b', positive=True)
    n=sp.Symbol('n', integer=True, positive=True)
    i=sp.Symbol('i', integer=True, positive=True)
    p=sp.Symbol('p', real=True)
    quotient=((x+h)**2-x**2)/h
    riemann=sp.summation((i*b/n)**2*(b/n),(i,1,n))
    claims=[
        ('Difference quotient identity for h != 0',sp.simplify(quotient-(2*x+h))==0),
        ('Right derivative limit of x^2',sp.limit(quotient,h,0,dir='+')==2*x),
        ('Left derivative limit of x^2',sp.limit(quotient,h,0,dir='-')==2*x),
        ('Derivative of x^2',sp.diff(x**2,x)==2*x),
        ('Antiderivative derivative',sp.diff(x**3/3,x)==x**2),
        ('Definite integral on [0,b]',sp.integrate(x**2,(x,0,b))==b**3/3),
        ('Right Riemann closed form',sp.simplify(riemann-b**3*(n+1)*(2*n+1)/(6*n**2))==0),
        ('Riemann limit',sp.limit(riemann,n,sp.oo)==b**3/3),
        ('Right Riemann excess positive for b>0,n>0',sp.simplify(riemann-b**3/3)==b**3*(3*n+1)/(6*n**2)),
        ('Trigonometric circle identity',sp.trigsimp(sp.sin(x)**2+sp.cos(x)**2)==1),
        ('Absolute-value one-sided slopes differ',sp.limit(sp.Abs(h)/h,h,0,dir='+')==1 and sp.limit(sp.Abs(h)/h,h,0,dir='-')==-1),
    ]
    for count in range(1,13):
        total=sum(sp.binomial(count,k)*p**k*(1-p)**(count-k) for k in range(count+1))
        expectation=sum(k*sp.binomial(count,k)*p**k*(1-p)**(count-k) for k in range(count+1))
        claims.extend([(f'Binomial normalization n={count}',sp.expand(total)==1),(f'Binomial expectation n={count}',sp.expand(expectation)==count*p)])
    return [dict(claim=claim,passed=bool(passed)) for claim,passed in claims]


def main():
    reports=[audit_lesson(p) for p in sorted((ROOT/'content/lessons').glob('*.json'))]
    symbolic=symbolic_results()
    all_checks=[check for report in reports for check in report['checks']]+symbolic
    result=dict(schemaVersion=1,engine='SymPy '+sp.__version__,lessons=len(reports),numericChecks=sum(len(r['checks']) for r in reports),symbolicChecks=len(symbolic),passed=sum(c['passed'] for c in all_checks),failed=sum(not c['passed'] for c in all_checks),scope='Independent arithmetic and specified symbolic identities; not a formal certification of all lesson prose or pedagogy.',reports=reports,symbolic=symbolic)
    (ROOT/'content/reports').mkdir(parents=True,exist_ok=True)
    (ROOT/'content/reports/symbolic-validation.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in result.items() if k not in ['reports','symbolic']}))
    for r in reports:
        for c in r['checks']:
            if not c['passed']: print(r['id'],c)
    for c in symbolic:
        if not c['passed']: print(c)
    return 1 if result['failed'] else 0

if __name__=='__main__':
    raise SystemExit(main())
