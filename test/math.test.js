import test from 'node:test';
import assert from 'node:assert/strict';
import {compile, solveDrag, valueAt} from '../engine.js';
import {splitFormulaDomain} from '../formula-domain.js';
import {namedMath} from '../function-lab.js';
import {compileRows, restoredFields, parameterName} from '../function-references.js';
import {explorationModes} from '../exploration-modes.js';
import {intersections, extrema, quadraticRoots} from '../analysis.js';
import {derivativeAt, oneSidedDerivativeAt} from '../derivative.js';
import {pointTangent} from '../point-tangent.js';
import {numericalIntegral} from '../calculus.js';
import {areaBetween} from '../curve-area.js';
import {compileWindow, evaluateWindow} from '../window-maximum.js';
import {polygonArea, convexHull} from '../polygon-area.js';
import {linkedDistance, solveDistanceParameter} from '../exploration-modules.js';
import {translateText} from '../translate.js';
import {magneticParameter} from '../plot.js';

const row = (text, min=-Infinity, max=Infinity) => ({text,min,max,compiled:compile(text)});
function near(actual, expected, epsilon=1e-7) {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) <= epsilon,
    actual + ' should be within ' + epsilon + ' of ' + expected);
}
const defaults = {a:1,b:0,c:0,k:1,t:0};
for (const mode of explorationModes) {
  test('Example: ' + mode.label, () => {
    const rows = compileRows(mode.rows.map((text,id) => ({text, id, independent: mode.independent || 'x'})));
    for (const r of rows) {
      assert.equal(r.error, '');
      assert.ok(Number.isFinite(r.compiled.evaluate(1, defaults)));
    }
  });
}

test('Implicit multiplication, parameter shift, power precedence', () => {
  const q = compile('y=a(x-b)^2+c');
  near(q.evaluate(5,{a:2,b:3,c:-1}), 7);
  near(compile('-x^2').evaluate(3), -9);
  near(compile('2x+3').evaluate(-2), -1);
});
test('Trigonometry uses radians; log bases; undefined real values', () => {
  near(compile('sin(π/2)+cos(π)').evaluate(0), 0);
  near(compile('ln(e)+log(100)+log_2(8)').evaluate(0), 6);
  for (const s of ['sqrt(-1)', '1/0', 'ln(0)']) assert.ok(Number.isNaN(compile(s).evaluate(0)));
});
test('Invalid input cannot become a curve', () => {
  for (const text of ['x+','sin(','x'.repeat(501)]) assert.throws(() => compile(text));
});
test('Closed domain includes endpoints; open and reversed intervals rejected', () => {
  const d = splitFormulaDomain('x² {−2 ≤ x ≤ 3}');
  const r = row(d.expression, d.min, d.max);
  near(valueAt(r,-2,{}),4);
  near(valueAt(r,3,{}),9);
  assert.ok(Number.isNaN(valueAt(r,3.01,{})));
  assert.throws(() => splitFormulaDomain('x {0<x<1}'));
  assert.throws(() => splitFormulaDomain('x {2≤x≤1}'));
});
test('Function composition and circular references', () => {
  const rows = (...list) => compileRows(list.map((text,id) => ({text,id})));
  const [f,g] = rows('f(x)=x^2', 'g(x)=f(x+1)');
  near(f.compiled.evaluate(2),4);
  near(g.compiled.evaluate(2),9);
  assert.ok(rows('f(x)=g(x)','g(x)=f(x)').every(r=>r.error && !r.compiled));
});
test('Two intersections, tangency, coincident graphs and disjoint domains', () => {
  const f = row('x^2');
  const hit = g => intersections(f,g,{},-4,4);
  assert.deepEqual(hit(row('x+2')).points.map(p=>p.x), [-1,2]);
  assert.equal(hit(row('2x-1')).points.length, 1);
  near(hit(row('2x-1')).points[0].x,1);
  assert.equal(hit(row('x^2')).coincident,true);
  assert.equal(hit(row('x+2',3,4)).points.length,0);
});
test('Near-zero quadratic root survives cancellation', () => {
  const roots = quadraticRoots([1,1e6,1]).roots;
  near(roots[0],-999999.999999,1e-8);
  near(roots[1],-1e-6,1e-15);
});
test('No false crossing through a pole', () => {
  assert.equal(intersections(row('1/x'),row('0'),{},-1,1).points.length,0);
});
test('Interval extrema compare vertex and endpoints', () => {
  const v = extrema(row('(x-1)^2-3'),{},-1,4);
  near(v.minimum.x,1); near(v.minimum.y,-3); near(v.maximum.y,6);
});
test('Derivative and tangent of x² at x=2; no two-sided derivative at a domain edge', () => {
  const f = row('x^2',0,4);
  const line = pointTangent(f,2,{});
  assert.ok(line.defined);
  near(line.slope,4); near(line.intercept,-4);
  assert.ok(Number.isNaN(derivativeAt(f,0,{})));
});
test('A cusp has distinct left and right slopes and no tangent', () => {
  const f = row('abs(x)');
  near(oneSidedDerivativeAt(f,0,{},-1).value,-1);
  near(oneSidedDerivativeAt(f,0,{},1).value,1);
  assert.equal(pointTangent(f,0,{}).defined,false);
});
test('Integral orientation, area across crossings and continuity guard', () => {
  near(numericalIntegral(x=>x*x,0,1),1/3);
  near(numericalIntegral(Math.sin,Math.PI,0),-2);
  const area = (s,l,r) => areaBetween(row(s),row('0'),compileWindow(l,r),0,{});
  near(area('x','-1','1').area,1);
  near(area('x','1','-1').value,-1);
  near(area('x','1','-1').area,1);
  assert.equal(area('1/x','-1','1').defined,false);
});
test('Moving interval maximum and minimum', () => {
  const f = row('x^2'), w = compileWindow('t','t+2');
  near(evaluateWindow(f,w,-1,{}).value,1);
  near(evaluateWindow(f,w,-1,{},'minimum').value,0);
  near(evaluateWindow(f,w,2,{}).value,16);
});
test('Convex hull excludes interior points, triangle area is invariant under reversal', () => {
  const hull = convexHull([{x:0,y:0},{x:4,y:0},{x:0,y:3},{x:1,y:1}]);
  assert.equal(hull.length,3);
  near(polygonArea(hull),6); near(polygonArea(hull.reverse()),6);
});
test('Translation preserves shape', () => {
  const shifted = compile(translateText('y=x^2+1',2,-3));
  for (const x of [-2,0,3]) near(shifted.evaluate(x),(x-2)**2-2);
});
test('Two-point distance and fitting a parameter', () => {
  const f = row('a*x'), m = {fixedX:0,fixedY:0,pointX2:3};
  const at = (_,p) => linkedDistance(null,f,m,p);
  near(at(0,{a:4/3}).distance,5);
  near(solveDistanceParameter({compiled:{at}},{a:1},'a',5,{min:0,max:2}),4/3);
});
test('Slider snapping respects bounds; inverse drag adjusts the right coefficient', () => {
  near(magneticParameter(1.95),2);
  near(magneticParameter(1.95,0,1.98),1.95);
  near(solveDrag(compile('a*x').evaluate,{a:1},'a',2,8,-10,10),4);
});

test('Saved row settings preserve Greek variables and indexed slider names', () => {
  const fields = restoredFields({name:'g', independent:'θ', dragParam:'a_2', probe:-2,
    visible:false, min:-3,max:3,domainInput:'-3 ≤ θ ≤ 3'});
  assert.equal(fields.independent,'θ'); assert.equal(fields.dragParam,'a_2');
  assert.equal(fields.visible,false); assert.equal(fields.probe,-2);
  assert.equal(fields.name,'g'); assert.equal(fields.domainInput,'-3 ≤ θ ≤ 3');
  const [r] = compileRows([{...fields,id:'f1',text:'g(θ)=a_2*θ'}]);
  near(r.compiled.evaluate(2,{a_2:4}),8);
});
test('Incomplete saved state defaults to safe variable names and ignores stale fields', () => {
  const fields = restoredFields({name:'', independent:'wrong', dragParam:null, compiled:{}, probe:'NaN'});
  assert.equal(fields.name,undefined); assert.equal(fields.independent,'x');
  assert.equal(fields.dragParam,''); assert.equal(fields.probe,1);
  assert.equal('compiled' in fields,false);
  assert.equal(parameterName(''), 't'); assert.equal(parameterName('φ'), 'φ');
});
test('MathML labels encode text separately from expressions', () => {
  const display=namedMath(compile('x^2').ast,'f & g','a < b');
  assert.ok(display.includes('f &amp; g'));
  assert.ok(display.includes('a &lt; b'));
});
