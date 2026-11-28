import test from 'node:test';
import assert from 'node:assert/strict';
import { renderScene } from '../../lib/scenes/render';
import { axes, displayNumber, exactFraction, isRounded } from '../../lib/scenes/shared';
import { evaluateExpression, approximatelyEqual } from '../../lib/mathematics/evaluate';

test('balance solutions and displayed substitution remain exact for nonterminating fractions',()=>{
  const reference=renderScene('balance',{coefficient:3,constant:3,target:11});
  assert.match(reference.svg,/x = 8\/3/);
  assert.match(reference.svg,/Check: 3 × \(8\/3\) \+ 3 = 11/);
  assert.doesNotMatch(reference.svg,/2\.667/);
  for(let coefficient=1;coefficient<=8;coefficient++) for(const constant of [-10,0,3,10]) for(const target of [-20,0,11,30]){
    const result=renderScene('balance',{coefficient,constant,target});
    const check=result.svg.match(/Check: (\d+) × \(([-\d/]+)\) ([+−]) (\d+) = (-?\d+)/);
    assert.ok(check,`missing readable exact substitution for ${coefficient},${constant},${target}`);
    const expression=`${check[1]}*(${check[2]})${check[3]==='−'?'-':'+'}${check[4]}`;
    assert.ok(approximatelyEqual(evaluateExpression(expression),Number(check[5]),1e-12),expression);
  }
  assert.equal(exactFraction(0,3),'0');
  assert.equal(exactFraction(12,-8),'-3/2');
  assert.equal(exactFraction(-12,-3),'4');
});

test('quarter-unit side lengths preserve exact displayed square-area addition',()=>{
  for(const a of [1,1.25,2.25,4.75,7.75]) for(const b of [1,1.25,2.25,4.75,7.75]){
    const result=renderScene('right-triangle',{a,b});
    const sum=result.svg.match(/>([\d.]+) \+ ([\d.]+) = ([\d.]+) = c²<\/text>/);
    assert.ok(sum,`missing square-area equation for ${a},${b}`);
    assert.equal(Number(sum[1])+Number(sum[2]),Number(sum[3]));
    assert.equal(Number(sum[1]),a*a);
    assert.equal(Number(sum[2]),b*b);
  }
  assert.match(renderScene('right-triangle',{a:1.25,b:1.25}).svg,/1\.5625 \+ 1\.5625 = 3\.125/);
  assert.match(renderScene('right-triangle',{a:1,b:1}).svg,/c ≈ 1\.414/);
  assert.match(renderScene('right-triangle',{a:3,b:4}).svg,/c = 5/);
});

test('quarter-step axes keep their actual tick values',()=>{
  const svg=axes({left:0,top:0,width:100,height:100,xMin:0,xMax:1,yMin:0,yMax:1},{xStep:0.25,yStep:0.25});
  assert.equal((svg.match(/>0\.25<\/text>/g)||[]).length,2);
  assert.equal((svg.match(/>0\.75<\/text>/g)||[]).length,2);
  assert.doesNotMatch(svg,/>0\.3<\/text>|>0\.8<\/text>/);
});

test('rounded trigonometric coordinates are approximate while cardinal coordinates remain exact',()=>{
  const diagonal=renderScene('unit-circle',{angle:45});
  assert.match(diagonal.svg,/cos θ ≈ 0\.707/);
  assert.match(diagonal.svg,/sin θ ≈ 0\.707/);
  const cardinal=renderScene('unit-circle',{angle:90});
  assert.match(cardinal.svg,/cos θ = 0/);
  assert.match(cardinal.svg,/sin θ = 1/);
  assert.doesNotMatch(cardinal.svg,/cos θ ≈ 0|sin θ ≈ 1/);
});

test('rounded probabilities never masquerade as exact zero',()=>{
  assert.equal(displayNumber(1e-12,5),'≈ 0');
  assert.equal(displayNumber(0,5),'0');
  assert.equal(isRounded(0.30000000000000004,3),false);
  const rare=renderScene('distribution',{trials:12,probability:0.05});
  assert.equal(rare.table!.rows.at(-1)![1],'≈ 0');
  const impossible=renderScene('distribution',{trials:12,probability:0});
  assert.equal(impossible.table!.rows.at(-1)![1],'0');
});

test('integral and money outputs distinguish rounded displays from exact finite answers',()=>{
  assert.match(renderScene('riemann',{n:1,b:1}).svg,/I ≈ 0\.333/);
  assert.match(renderScene('riemann',{n:6,b:3}).svg,/I = 9/);
  const exactMoney=renderScene('compound-interest',{principal:1000,rate:5,years:2});
  assert.match(exactMoney.svg,/becomes \$1,102\.50/);
  assert.doesNotMatch(exactMoney.svg,/becomes ≈/);
  const roundedMoney=renderScene('compound-interest',{principal:1000,rate:5,years:3});
  assert.match(roundedMoney.svg,/becomes ≈ \$1,157\.63/);
  assert.match(roundedMoney.summary,/nearest cent/);
});
