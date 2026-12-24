import "server-only";
import { validateLesson, type Lesson } from "./engine";
import manifest from "@/content/studio-manifest.json";
import lesson0 from "@/content/studio-lessons/k-number.json";
import lesson1 from "@/content/studio-lessons/k-five.json";
import lesson2 from "@/content/studio-lessons/k-patterns.json";
import lesson3 from "@/content/studio-lessons/k-equality.json";
import lesson4 from "@/content/studio-lessons/k-measure.json";
import lesson5 from "@/content/studio-lessons/k-shapes.json";
import lesson6 from "@/content/studio-lessons/k-data.json";
import lesson7 from "@/content/studio-lessons/k-chance.json";
import lesson8 from "@/content/studio-lessons/k-money.json";
import lesson9 from "@/content/studio-lessons/3-fractions.json";
import lesson10 from "@/content/studio-lessons/3-time.json";
import lesson11 from "@/content/studio-lessons/5-transform.json";
import lesson12 from "@/content/studio-lessons/c11-data.json";
import lesson13 from "@/content/studio-lessons/c11-program.json";
import lesson14 from "@/content/studio-lessons/c11-logic.json";
import lesson15 from "@/content/studio-lessons/f11-reason.json";
import lesson16 from "@/content/studio-lessons/h11-number.json";
import lesson17 from "@/content/studio-lessons/h11-written.json";
import lesson18 from "@/content/studio-lessons/h11-zero.json";
import lesson19 from "@/content/studio-lessons/h11-real.json";
import lesson20 from "@/content/studio-lessons/h11-pi.json";
import lesson21 from "@/content/studio-lessons/h11-primes.json";
import lesson22 from "@/content/studio-lessons/h11-algebra.json";
import lesson23 from "@/content/studio-lessons/h11-thinking.json";
import lesson24 from "@/content/studio-lessons/h11-variables.json";
import lesson25 from "@/content/studio-lessons/h11-uses.json";
import lesson26 from "@/content/studio-lessons/h11-plane.json";
import lesson27 from "@/content/studio-lessons/h11-notation.json";
import lesson28 from "@/content/studio-lessons/h11-fibonacci.json";
import lesson29 from "@/content/studio-lessons/h11-geometry.json";
import lesson30 from "@/content/studio-lessons/h11-lines.json";
import lesson31 from "@/content/studio-lessons/h11-postulates.json";
import lesson32 from "@/content/studio-lessons/h11-construct.json";
import lesson33 from "@/content/studio-lessons/h11-develop.json";
import lesson34 from "@/content/studio-lessons/h11-chance.json";
import lesson35 from "@/content/studio-lessons/h11-pascal.json";
import lesson36 from "@/content/studio-lessons/h11-games.json";
import lesson37 from "@/content/studio-lessons/h11-beginnings.json";
import lesson38 from "@/content/studio-lessons/h11-tools.json";
import lesson39 from "@/content/studio-lessons/h11-crypto.json";
import lesson40 from "@/content/studio-lessons/h11-ciphers.json";
import lesson41 from "@/content/studio-lessons/h11-modern.json";
import lesson42 from "@/content/studio-lessons/a12-work.json";
import lesson43 from "@/content/studio-lessons/g12-noneuclidean.json";
import lesson44 from "@/content/studio-lessons/s12-software.json";
import lesson45 from "@/content/studio-lessons/k-parts.json";
import lesson46 from "@/content/studio-lessons/k-change.json";
import lesson47 from "@/content/studio-lessons/1-number.json";
import lesson48 from "@/content/studio-lessons/1-patterns.json";
import lesson49 from "@/content/studio-lessons/1-equality.json";
import lesson50 from "@/content/studio-lessons/1-measure.json";
import lesson51 from "@/content/studio-lessons/1-shapes.json";
import lesson52 from "@/content/studio-lessons/1-data.json";
import lesson53 from "@/content/studio-lessons/1-chance.json";
import lesson54 from "@/content/studio-lessons/1-money.json";
import lesson55 from "@/content/studio-lessons/4-decimals.json";
import lesson56 from "@/content/studio-lessons/4-fractions.json";
import lesson57 from "@/content/studio-lessons/4-time.json";
import lesson58 from "@/content/studio-lessons/6-transform.json";
import lesson59 from "@/content/studio-lessons/c11-scope.json";
import lesson60 from "@/content/studio-lessons/c11-control.json";
import lesson61 from "@/content/studio-lessons/c12-persistent.json";
import lesson62 from "@/content/studio-lessons/1-ten.json";
import lesson63 from "@/content/studio-lessons/1-add.json";
import lesson64 from "@/content/studio-lessons/1-change.json";
import lesson65 from "@/content/studio-lessons/2-patterns.json";
import lesson66 from "@/content/studio-lessons/2-equality.json";
import lesson67 from "@/content/studio-lessons/2-measure.json";
import lesson68 from "@/content/studio-lessons/2-shapes.json";
import lesson69 from "@/content/studio-lessons/2-data.json";
import lesson70 from "@/content/studio-lessons/2-chance.json";
import lesson71 from "@/content/studio-lessons/2-money.json";
import lesson72 from "@/content/studio-lessons/5-decimals.json";
import lesson73 from "@/content/studio-lessons/5-fractions.json";
import lesson74 from "@/content/studio-lessons/5-time.json";
import lesson75 from "@/content/studio-lessons/7-transform.json";
import lesson76 from "@/content/studio-lessons/c11-algorithms.json";
import lesson77 from "@/content/studio-lessons/c11-arrays.json";
import lesson78 from "@/content/studio-lessons/c11-modular.json";
import lesson79 from "@/content/studio-lessons/c12-memory.json";
import lesson80 from "@/content/studio-lessons/2-number.json";
import lesson81 from "@/content/studio-lessons/2-facts.json";
import lesson82 from "@/content/studio-lessons/2-change.json";
import lesson83 from "@/content/studio-lessons/3-patterns.json";
import lesson84 from "@/content/studio-lessons/3-measure.json";
import lesson85 from "@/content/studio-lessons/3-shapes.json";
import lesson86 from "@/content/studio-lessons/3-data.json";
import lesson87 from "@/content/studio-lessons/3-chance.json";
import lesson88 from "@/content/studio-lessons/3-money.json";
import lesson89 from "@/content/studio-lessons/4-polygons.json";
import lesson90 from "@/content/studio-lessons/4-symmetry.json";
import lesson91 from "@/content/studio-lessons/5-benchmarks.json";
import lesson92 from "@/content/studio-lessons/6-fractions.json";
import lesson93 from "@/content/studio-lessons/6-percent.json";
import lesson94 from "@/content/studio-lessons/c12-structures.json";
import lesson95 from "@/content/studio-lessons/c12-arrays.json";
import lesson96 from "@/content/studio-lessons/c12-algorithms.json";
import lesson97 from "@/content/studio-lessons/c12-recursion.json";
import lesson98 from "@/content/studio-lessons/g12-isometries.json";
import lesson99 from "@/content/studio-lessons/2-benchmarks.json";
import lesson100 from "@/content/studio-lessons/2-add.json";
import lesson101 from "@/content/studio-lessons/3-number.json";
import lesson102 from "@/content/studio-lessons/3-facts.json";
import lesson103 from "@/content/studio-lessons/3-rules.json";
import lesson104 from "@/content/studio-lessons/4-patterns.json";
import lesson105 from "@/content/studio-lessons/4-data.json";
import lesson106 from "@/content/studio-lessons/4-chance.json";
import lesson107 from "@/content/studio-lessons/4-money.json";
import lesson108 from "@/content/studio-lessons/5-shapes.json";
import lesson109 from "@/content/studio-lessons/6-angles.json";
import lesson110 from "@/content/studio-lessons/c12-bigo.json";
import lesson111 from "@/content/studio-lessons/c12-encapsulation.json";
import lesson112 from "@/content/studio-lessons/3-add.json";
import lesson113 from "@/content/studio-lessons/3-multiply.json";
import lesson114 from "@/content/studio-lessons/3-equations.json";
import lesson115 from "@/content/studio-lessons/4-number.json";
import lesson116 from "@/content/studio-lessons/4-facts.json";
import lesson117 from "@/content/studio-lessons/5-patterns.json";
import lesson118 from "@/content/studio-lessons/5-data.json";
import lesson119 from "@/content/studio-lessons/5-chance.json";
import lesson120 from "@/content/studio-lessons/5-money.json";
import lesson121 from "@/content/studio-lessons/6-triangles.json";
import lesson122 from "@/content/studio-lessons/7-data.json";
import lesson123 from "@/content/studio-lessons/8-nets.json";
import lesson124 from "@/content/studio-lessons/g12-lines.json";
import lesson125 from "@/content/studio-lessons/4-add.json";
import lesson126 from "@/content/studio-lessons/4-multiply.json";
import lesson127 from "@/content/studio-lessons/4-decimaladd.json";
import lesson128 from "@/content/studio-lessons/4-multfacts.json";
import lesson129 from "@/content/studio-lessons/4-relationships.json";
import lesson130 from "@/content/studio-lessons/4-equations.json";
import lesson131 from "@/content/studio-lessons/4-perimeter.json";
import lesson132 from "@/content/studio-lessons/5-number.json";
import lesson133 from "@/content/studio-lessons/5-facts.json";
import lesson134 from "@/content/studio-lessons/5-area.json";
import lesson135 from "@/content/studio-lessons/6-ratio.json";
import lesson136 from "@/content/studio-lessons/6-patterns.json";
import lesson137 from "@/content/studio-lessons/6-data.json";
import lesson138 from "@/content/studio-lessons/6-chance.json";
import lesson139 from "@/content/studio-lessons/6-money.json";
import lesson140 from "@/content/studio-lessons/f11-angles.json";
import lesson141 from "@/content/studio-lessons/g12-constructions.json";
import lesson142 from "@/content/studio-lessons/5-add.json";
import lesson143 from "@/content/studio-lessons/5-multiply.json";
import lesson144 from "@/content/studio-lessons/5-decimaladd.json";
import lesson145 from "@/content/studio-lessons/5-multfacts.json";
import lesson146 from "@/content/studio-lessons/5-equations.json";
import lesson147 from "@/content/studio-lessons/5-perimeter.json";
import lesson148 from "@/content/studio-lessons/6-number.json";
import lesson149 from "@/content/studio-lessons/6-factors.json";
import lesson150 from "@/content/studio-lessons/6-perimeter.json";
import lesson151 from "@/content/studio-lessons/6-area.json";
import lesson152 from "@/content/studio-lessons/6-volume.json";
import lesson153 from "@/content/studio-lessons/7-fractions.json";
import lesson154 from "@/content/studio-lessons/7-circles.json";
import lesson155 from "@/content/studio-lessons/7-chance.json";
import lesson156 from "@/content/studio-lessons/7-money.json";
import lesson157 from "@/content/studio-lessons/f12-constructions.json";
import lesson158 from "@/content/studio-lessons/6-multfacts.json";
import lesson159 from "@/content/studio-lessons/6-order.json";
import lesson160 from "@/content/studio-lessons/6-decimalmult.json";
import lesson161 from "@/content/studio-lessons/6-equations.json";
import lesson162 from "@/content/studio-lessons/7-volume.json";
import lesson163 from "@/content/studio-lessons/8-squares.json";
import lesson164 from "@/content/studio-lessons/8-percent.json";
import lesson165 from "@/content/studio-lessons/8-ratio.json";
import lesson166 from "@/content/studio-lessons/8-average.json";
import lesson167 from "@/content/studio-lessons/g12-circles.json";
import lesson168 from "@/content/studio-lessons/g12-circle.json";
import lesson169 from "@/content/studio-lessons/7-multfacts.json";
import lesson170 from "@/content/studio-lessons/7-integers.json";
import lesson171 from "@/content/studio-lessons/7-decimals.json";
import lesson172 from "@/content/studio-lessons/7-equations.json";
import lesson173 from "@/content/studio-lessons/8-roots.json";
import lesson174 from "@/content/studio-lessons/8-fractions.json";
import lesson175 from "@/content/studio-lessons/8-volume.json";
import lesson176 from "@/content/studio-lessons/8-money.json";
import lesson177 from "@/content/studio-lessons/9-powers.json";
import lesson178 from "@/content/studio-lessons/9-scale.json";
import lesson179 from "@/content/studio-lessons/9-statistics.json";
import lesson180 from "@/content/studio-lessons/w10-average.json";
import lesson181 from "@/content/studio-lessons/g12-bisector.json";
import lesson182 from "@/content/studio-lessons/g12-tangents.json";
import lesson183 from "@/content/studio-lessons/7-coordinates.json";
import lesson184 from "@/content/studio-lessons/8-expressions.json";
import lesson185 from "@/content/studio-lessons/8-equations.json";
import lesson186 from "@/content/studio-lessons/8-pythagoras.json";
import lesson187 from "@/content/studio-lessons/8-chance.json";
import lesson188 from "@/content/studio-lessons/9-rational.json";
import lesson189 from "@/content/studio-lessons/9-money.json";
import lesson190 from "@/content/studio-lessons/fmp10-powers.json";
import lesson191 from "@/content/studio-lessons/fmp10-factors.json";
import lesson192 from "@/content/studio-lessons/w10-data.json";
import lesson193 from "@/content/studio-lessons/w10-measure.json";
import lesson194 from "@/content/studio-lessons/w10-volume.json";
import lesson195 from "@/content/studio-lessons/f11-statistics.json";
import lesson196 from "@/content/studio-lessons/f11-scale.json";
import lesson197 from "@/content/studio-lessons/w11-objects.json";
import lesson198 from "@/content/studio-lessons/f12-geometry.json";
import lesson199 from "@/content/studio-lessons/f12-fractals.json";
import lesson200 from "@/content/studio-lessons/g12-transform.json";
import lesson201 from "@/content/studio-lessons/g12-nonisometric.json";
import lesson202 from "@/content/studio-lessons/s12-research.json";
import lesson203 from "@/content/studio-lessons/s12-graphs.json";
import lesson204 from "@/content/studio-lessons/7-linear.json";
import lesson205 from "@/content/studio-lessons/9-polynomials.json";
import lesson206 from "@/content/studio-lessons/fmp10-trig.json";
import lesson207 from "@/content/studio-lessons/fmp10-money.json";
import lesson208 from "@/content/studio-lessons/w10-trig.json";
import lesson209 from "@/content/studio-lessons/w10-chance.json";
import lesson210 from "@/content/studio-lessons/w10-money.json";
import lesson211 from "@/content/studio-lessons/c11-finance.json";
import lesson212 from "@/content/studio-lessons/c11-models.json";
import lesson213 from "@/content/studio-lessons/f11-money.json";
import lesson214 from "@/content/studio-lessons/p11-real.json";
import lesson215 from "@/content/studio-lessons/p11-powers.json";
import lesson216 from "@/content/studio-lessons/p11-money.json";
import lesson217 from "@/content/studio-lessons/w11-data.json";
import lesson218 from "@/content/studio-lessons/a12-measure.json";
import lesson219 from "@/content/studio-lessons/a12-shapes.json";
import lesson220 from "@/content/studio-lessons/a12-views.json";
import lesson221 from "@/content/studio-lessons/f12-combinatorics.json";
import lesson222 from "@/content/studio-lessons/s12-studies.json";
import lesson223 from "@/content/studio-lessons/s12-summary.json";
import lesson224 from "@/content/studio-lessons/8-linear.json";
import lesson225 from "@/content/studio-lessons/9-equations.json";
import lesson226 from "@/content/studio-lessons/fmp10-multiply.json";
import lesson227 from "@/content/studio-lessons/p11-trig.json";
import lesson228 from "@/content/studio-lessons/w11-money.json";
import lesson229 from "@/content/studio-lessons/w11-chance.json";
import lesson230 from "@/content/studio-lessons/a12-trig.json";
import lesson231 from "@/content/studio-lessons/c12-models.json";
import lesson232 from "@/content/studio-lessons/f12-chance.json";
import lesson233 from "@/content/studio-lessons/f12-money.json";
import lesson234 from "@/content/studio-lessons/s12-probability.json";
import lesson235 from "@/content/studio-lessons/s12-communication.json";
import lesson236 from "@/content/studio-lessons/9-linear.json";
import lesson237 from "@/content/studio-lessons/fmp10-factor.json";
import lesson238 from "@/content/studio-lessons/p11-radicals.json";
import lesson239 from "@/content/studio-lessons/a12-money.json";
import lesson240 from "@/content/studio-lessons/s12-inference.json";
import lesson241 from "@/content/studio-lessons/fmp10-functions.json";
import lesson242 from "@/content/studio-lessons/fmp10-linear.json";
import lesson243 from "@/content/studio-lessons/p11-factor.json";
import lesson244 from "@/content/studio-lessons/w11-rate.json";
import lesson245 from "@/content/studio-lessons/s12-association.json";
import lesson246 from "@/content/studio-lessons/fmp10-sequences.json";
import lesson247 from "@/content/studio-lessons/fmp10-systems.json";
import lesson248 from "@/content/studio-lessons/f11-graphical.json";
import lesson249 from "@/content/studio-lessons/f11-inequalities.json";
import lesson250 from "@/content/studio-lessons/f11-quadratic.json";
import lesson251 from "@/content/studio-lessons/p11-rational.json";
import lesson252 from "@/content/studio-lessons/p11-quadratic.json";
import lesson253 from "@/content/studio-lessons/p12-exponential.json";
import lesson254 from "@/content/studio-lessons/f11-systems.json";
import lesson255 from "@/content/studio-lessons/p11-inequalities.json";
import lesson256 from "@/content/studio-lessons/f12-conics.json";
import lesson257 from "@/content/studio-lessons/f12-functions.json";
import lesson258 from "@/content/studio-lessons/p12-transform.json";
import lesson259 from "@/content/studio-lessons/p12-sequences.json";
import lesson260 from "@/content/studio-lessons/p12-log.json";
import lesson261 from "@/content/studio-lessons/p12-polynomial.json";
import lesson262 from "@/content/studio-lessons/p12-rational.json";
import lesson263 from "@/content/studio-lessons/f11-optimize.json";
import lesson264 from "@/content/studio-lessons/cal12-functions.json";
import lesson265 from "@/content/studio-lessons/f12-regression.json";
import lesson266 from "@/content/studio-lessons/p12-trig.json";
import lesson267 from "@/content/studio-lessons/cal12-limits.json";
import lesson268 from "@/content/studio-lessons/cal12-onesided.json";
import lesson269 from "@/content/studio-lessons/cal12-infinity.json";
import lesson270 from "@/content/studio-lessons/cal12-approximation.json";
import lesson271 from "@/content/studio-lessons/cal12-continuity.json";
import lesson272 from "@/content/studio-lessons/cal12-derivatives.json";
import lesson273 from "@/content/studio-lessons/cal12-rate.json";
import lesson274 from "@/content/studio-lessons/cal12-integration.json";
import lesson275 from "@/content/studio-lessons/cal12-rules.json";
import lesson276 from "@/content/studio-lessons/cal12-ftc.json";
import lesson277 from "@/content/studio-lessons/cal12-higher.json";
import lesson278 from "@/content/studio-lessons/cal12-methods.json";
import lesson279 from "@/content/studio-lessons/cal12-applications.json";
import lesson280 from "@/content/studio-lessons/cal12-applicationsi.json";
import lesson281 from "@/content/studio-lessons/example-balance-two-step-equation.json";
import lesson282 from "@/content/studio-lessons/example-fractions-of-a-shape.json";
import lesson283 from "@/content/studio-lessons/example-same-rope-different-area.json";
import lesson284 from "@/content/studio-lessons/example-slope-rise-over-run.json";

const sources: Record<string, unknown> = {
  "k-number": lesson0,
  "k-five": lesson1,
  "k-patterns": lesson2,
  "k-equality": lesson3,
  "k-measure": lesson4,
  "k-shapes": lesson5,
  "k-data": lesson6,
  "k-chance": lesson7,
  "k-money": lesson8,
  "3-fractions": lesson9,
  "3-time": lesson10,
  "5-transform": lesson11,
  "c11-data": lesson12,
  "c11-program": lesson13,
  "c11-logic": lesson14,
  "f11-reason": lesson15,
  "h11-number": lesson16,
  "h11-written": lesson17,
  "h11-zero": lesson18,
  "h11-real": lesson19,
  "h11-pi": lesson20,
  "h11-primes": lesson21,
  "h11-algebra": lesson22,
  "h11-thinking": lesson23,
  "h11-variables": lesson24,
  "h11-uses": lesson25,
  "h11-plane": lesson26,
  "h11-notation": lesson27,
  "h11-fibonacci": lesson28,
  "h11-geometry": lesson29,
  "h11-lines": lesson30,
  "h11-postulates": lesson31,
  "h11-construct": lesson32,
  "h11-develop": lesson33,
  "h11-chance": lesson34,
  "h11-pascal": lesson35,
  "h11-games": lesson36,
  "h11-beginnings": lesson37,
  "h11-tools": lesson38,
  "h11-crypto": lesson39,
  "h11-ciphers": lesson40,
  "h11-modern": lesson41,
  "a12-work": lesson42,
  "g12-noneuclidean": lesson43,
  "s12-software": lesson44,
  "k-parts": lesson45,
  "k-change": lesson46,
  "1-number": lesson47,
  "1-patterns": lesson48,
  "1-equality": lesson49,
  "1-measure": lesson50,
  "1-shapes": lesson51,
  "1-data": lesson52,
  "1-chance": lesson53,
  "1-money": lesson54,
  "4-decimals": lesson55,
  "4-fractions": lesson56,
  "4-time": lesson57,
  "6-transform": lesson58,
  "c11-scope": lesson59,
  "c11-control": lesson60,
  "c12-persistent": lesson61,
  "1-ten": lesson62,
  "1-add": lesson63,
  "1-change": lesson64,
  "2-patterns": lesson65,
  "2-equality": lesson66,
  "2-measure": lesson67,
  "2-shapes": lesson68,
  "2-data": lesson69,
  "2-chance": lesson70,
  "2-money": lesson71,
  "5-decimals": lesson72,
  "5-fractions": lesson73,
  "5-time": lesson74,
  "7-transform": lesson75,
  "c11-algorithms": lesson76,
  "c11-arrays": lesson77,
  "c11-modular": lesson78,
  "c12-memory": lesson79,
  "2-number": lesson80,
  "2-facts": lesson81,
  "2-change": lesson82,
  "3-patterns": lesson83,
  "3-measure": lesson84,
  "3-shapes": lesson85,
  "3-data": lesson86,
  "3-chance": lesson87,
  "3-money": lesson88,
  "4-polygons": lesson89,
  "4-symmetry": lesson90,
  "5-benchmarks": lesson91,
  "6-fractions": lesson92,
  "6-percent": lesson93,
  "c12-structures": lesson94,
  "c12-arrays": lesson95,
  "c12-algorithms": lesson96,
  "c12-recursion": lesson97,
  "g12-isometries": lesson98,
  "2-benchmarks": lesson99,
  "2-add": lesson100,
  "3-number": lesson101,
  "3-facts": lesson102,
  "3-rules": lesson103,
  "4-patterns": lesson104,
  "4-data": lesson105,
  "4-chance": lesson106,
  "4-money": lesson107,
  "5-shapes": lesson108,
  "6-angles": lesson109,
  "c12-bigo": lesson110,
  "c12-encapsulation": lesson111,
  "3-add": lesson112,
  "3-multiply": lesson113,
  "3-equations": lesson114,
  "4-number": lesson115,
  "4-facts": lesson116,
  "5-patterns": lesson117,
  "5-data": lesson118,
  "5-chance": lesson119,
  "5-money": lesson120,
  "6-triangles": lesson121,
  "7-data": lesson122,
  "8-nets": lesson123,
  "g12-lines": lesson124,
  "4-add": lesson125,
  "4-multiply": lesson126,
  "4-decimaladd": lesson127,
  "4-multfacts": lesson128,
  "4-relationships": lesson129,
  "4-equations": lesson130,
  "4-perimeter": lesson131,
  "5-number": lesson132,
  "5-facts": lesson133,
  "5-area": lesson134,
  "6-ratio": lesson135,
  "6-patterns": lesson136,
  "6-data": lesson137,
  "6-chance": lesson138,
  "6-money": lesson139,
  "f11-angles": lesson140,
  "g12-constructions": lesson141,
  "5-add": lesson142,
  "5-multiply": lesson143,
  "5-decimaladd": lesson144,
  "5-multfacts": lesson145,
  "5-equations": lesson146,
  "5-perimeter": lesson147,
  "6-number": lesson148,
  "6-factors": lesson149,
  "6-perimeter": lesson150,
  "6-area": lesson151,
  "6-volume": lesson152,
  "7-fractions": lesson153,
  "7-circles": lesson154,
  "7-chance": lesson155,
  "7-money": lesson156,
  "f12-constructions": lesson157,
  "6-multfacts": lesson158,
  "6-order": lesson159,
  "6-decimalmult": lesson160,
  "6-equations": lesson161,
  "7-volume": lesson162,
  "8-squares": lesson163,
  "8-percent": lesson164,
  "8-ratio": lesson165,
  "8-average": lesson166,
  "g12-circles": lesson167,
  "g12-circle": lesson168,
  "7-multfacts": lesson169,
  "7-integers": lesson170,
  "7-decimals": lesson171,
  "7-equations": lesson172,
  "8-roots": lesson173,
  "8-fractions": lesson174,
  "8-volume": lesson175,
  "8-money": lesson176,
  "9-powers": lesson177,
  "9-scale": lesson178,
  "9-statistics": lesson179,
  "w10-average": lesson180,
  "g12-bisector": lesson181,
  "g12-tangents": lesson182,
  "7-coordinates": lesson183,
  "8-expressions": lesson184,
  "8-equations": lesson185,
  "8-pythagoras": lesson186,
  "8-chance": lesson187,
  "9-rational": lesson188,
  "9-money": lesson189,
  "fmp10-powers": lesson190,
  "fmp10-factors": lesson191,
  "w10-data": lesson192,
  "w10-measure": lesson193,
  "w10-volume": lesson194,
  "f11-statistics": lesson195,
  "f11-scale": lesson196,
  "w11-objects": lesson197,
  "f12-geometry": lesson198,
  "f12-fractals": lesson199,
  "g12-transform": lesson200,
  "g12-nonisometric": lesson201,
  "s12-research": lesson202,
  "s12-graphs": lesson203,
  "7-linear": lesson204,
  "9-polynomials": lesson205,
  "fmp10-trig": lesson206,
  "fmp10-money": lesson207,
  "w10-trig": lesson208,
  "w10-chance": lesson209,
  "w10-money": lesson210,
  "c11-finance": lesson211,
  "c11-models": lesson212,
  "f11-money": lesson213,
  "p11-real": lesson214,
  "p11-powers": lesson215,
  "p11-money": lesson216,
  "w11-data": lesson217,
  "a12-measure": lesson218,
  "a12-shapes": lesson219,
  "a12-views": lesson220,
  "f12-combinatorics": lesson221,
  "s12-studies": lesson222,
  "s12-summary": lesson223,
  "8-linear": lesson224,
  "9-equations": lesson225,
  "fmp10-multiply": lesson226,
  "p11-trig": lesson227,
  "w11-money": lesson228,
  "w11-chance": lesson229,
  "a12-trig": lesson230,
  "c12-models": lesson231,
  "f12-chance": lesson232,
  "f12-money": lesson233,
  "s12-probability": lesson234,
  "s12-communication": lesson235,
  "9-linear": lesson236,
  "fmp10-factor": lesson237,
  "p11-radicals": lesson238,
  "a12-money": lesson239,
  "s12-inference": lesson240,
  "fmp10-functions": lesson241,
  "fmp10-linear": lesson242,
  "p11-factor": lesson243,
  "w11-rate": lesson244,
  "s12-association": lesson245,
  "fmp10-sequences": lesson246,
  "fmp10-systems": lesson247,
  "f11-graphical": lesson248,
  "f11-inequalities": lesson249,
  "f11-quadratic": lesson250,
  "p11-rational": lesson251,
  "p11-quadratic": lesson252,
  "p12-exponential": lesson253,
  "f11-systems": lesson254,
  "p11-inequalities": lesson255,
  "f12-conics": lesson256,
  "f12-functions": lesson257,
  "p12-transform": lesson258,
  "p12-sequences": lesson259,
  "p12-log": lesson260,
  "p12-polynomial": lesson261,
  "p12-rational": lesson262,
  "f11-optimize": lesson263,
  "cal12-functions": lesson264,
  "f12-regression": lesson265,
  "p12-trig": lesson266,
  "cal12-limits": lesson267,
  "cal12-onesided": lesson268,
  "cal12-infinity": lesson269,
  "cal12-approximation": lesson270,
  "cal12-continuity": lesson271,
  "cal12-derivatives": lesson272,
  "cal12-rate": lesson273,
  "cal12-integration": lesson274,
  "cal12-rules": lesson275,
  "cal12-ftc": lesson276,
  "cal12-higher": lesson277,
  "cal12-methods": lesson278,
  "cal12-applications": lesson279,
  "cal12-applicationsi": lesson280,
  "example-balance-two-step-equation": lesson281,
  "example-fractions-of-a-shape": lesson282,
  "example-same-rope-different-area": lesson283,
  "example-slope-rise-over-run": lesson284,
};
export const studioManifest = manifest;
export function findStudioLesson(id: string): Lesson | undefined {
  if (!Object.hasOwn(sources, id)) return undefined;
  const result = validateLesson(sources[id]);
  if (!result.ok) throw new Error("Invalid bundled lesson: " + id);
  return result.lesson;
}
