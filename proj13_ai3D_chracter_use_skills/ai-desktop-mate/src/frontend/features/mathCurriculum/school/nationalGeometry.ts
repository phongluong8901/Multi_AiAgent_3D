import {V,blue,green,amber,pink,mix,valueText as fmt,type Diagram,type Point} from '../diagram';
import type {Axis} from '../sceneKit';
import {foot} from '../sceneTools';
import {centre,intersection as cross} from './internationalFinish';
import {contestUnit,type Claim} from './contestUnit';

const ref='Đề HSG quốc gia THPT môn Toán 2024–2025, ';
const day1=ref+'ngày 1, câu 3.',day2=ref+'ngày 2, câu 4.';
function next(o:Point,a:Point,b:Point){return mix(a,foot(o,a,b),2);}
export function triangle3(b:number,c:number){
 const A=new V(0,1),B=new V(-b,0),C=new V(c,0),H=new V(0,b*c),D=new V(0,-b*c);
 const O=centre(A,B,C),F=mix(A,C),E=mix(A,B);
 const K=new V(b*(1-2*b*c),0),L=new V(-c*(1-2*b*c),0);
 const Y=next(O,D,K),Z=next(O,D,L);
 const m=mix(B,K),J=cross(B,Y,m,m.clone().add(new V(0,1)));
 const M=cross(B,Z,O,E),N=cross(C,Y,O,F);
 const P=cross(B,Y,C,Z),T=cross(Y,Z,M,N);
 return {A,B,C,D,E,F,H,K,L,M,N,O,P,T,Y,Z,J};
}
function draw3(g:Diagram,b:number,c:number,second:boolean):[string,string]{
 const {A,B,C,D,F,H,K,M,N,O,P,T,Y,Z,J}=triangle3(b,c);
 g.circle(O,O.distanceTo(A));g.path([A,B,C,A]);g.edge(A,D);g.edge(D,Y,green);g.edge(B,Y,green);
 const U=mix(A,P),W=centre(O,F,Y);
 if(second){
  g.edge(D,Z);g.edge(C,Z,green);g.edge(M,N);g.edge(P,A,amber);g.edge(T,U,pink,2);
  g.path([Y,T,Z],green);g.edge(M,O);g.edge(N,O);g.edge(B,Z);g.edge(C,Y);
 }else{
  g.circle(W,W.distanceTo(O),green);g.edge(J,K,amber);g.edge(J,B,amber);g.edge(H,K,pink);g.edge(H,F);
 }
 const points:Record<string,Point>=second?{A,B,C,D,M,N,O,P,T,U,Y,Z}:{A,B,C,D,F,H,K,O,Y,J};
 for(const [name,pt] of Object.entries(points))g.point(pt,name,amber,.72);
 if(second){
  const dot=T.clone().sub(U).dot(A.clone().sub(O));
  return ['TU · OA = '+fmt(dot),'U là trung điểm AP. Đường qua T vuông góc OA đi qua U.'];
 }
 return ['Sai lệch bán kính = '+fmt(Math.abs(W.distanceTo(O)-W.distanceTo(J))),'J nằm trên trung trực BK. Đường tròn xanh lục đi qua O, F, Y và J.'];
}
const premise='ABC nhọn không cân, O là tâm ngoại tiếp, H là trực tâm. AH gặp lại đường tròn tại D. E, F là trung điểm AB, AC. Qua H kẻ vuông góc HF, HE lần lượt cắt BC ở K, L. DK, DL gặp lại đường tròn tại Y, Z. Xét các giao điểm xác định và phân biệt như đề bài.';
const setup='Chọn A(0,1), B(−b,0), C(c,0), b,c > 0. Đặt h = bc, w = 1 − h > 0, t = 2h − 1, u = b − c. Từ đường cao và đường trung trực có H(0,h), D(0,−h), O(−u/2,w/2). Đường tròn là X² + uX + (V−1)(V+h) = 0.';
const line='Vì HF có hướng (c,−t), từ HK ⟂ HF suy ra K(−bt,0). Đặt r = −bt/h. Trên DK viết X = r(V+h). Thế vào đường tròn, bỏ nghiệm D được W = (1+h−ur)/(1+r²), Y = (rW,W−h).';
const first:Claim={
 name:'HSG quốc gia 2025 · 3a · Điểm đồng viên',reference:day1,
 question:premise+' Gọi J là giao BY với trung trực BK. Chứng minh J thuộc đường tròn OFY.',
 tex:'J\\in (OFY)',method:'Chuẩn hóa đường cao và dùng định thức đồng viên',
 steps:[setup,line,
  'Đặt p = bt + c. Từ công thức Y, nhân với 1 + r² rồi dùng bc = h thu được w(V_Y) = p(X_Y + b). Vậy BY có phương trình wV = p(X+b). Trung trực BK là X = −bh, nên J = (−bh,bp).',
  'Bốn điểm đồng viên khi định thức các hàng (X,V,X²+V²,1) bằng 0, với O,F,Y không thẳng hàng. Đổi cột thứ ba thành X²+V²+uX−wV−h bằng phép cộng cột. Giá trị tại Y bằng 0.',
  'Cách khai triển gọn là tịnh tiến về O. Đặt f = F−O, j = J−O, z = Y−O, ký hiệu [p,q] = p₁q₂ − p₂q₁. Điều kiện cần kiểm tra là |f|²[j,z] − |j|²[f,z] + |z|²[f,j] = 0.',
  'Thay 2f = (b,h), 2j = (u−2bh,2bp−w), 2z = (2rW+u,2W−1−h), 4|z|² = u²+(1+h)². Sau khi thay h = bc và r = −t/c, nhóm các hạng chứa W rồi dùng (1+r²)W = 1+h−ur, hai vế triệt tiêu. Vậy J, O, F, Y đồng viên.'
 ],
 demo:[['Độ dài b',.28,.42,.36,.02],['Độ dài c',.94,1.08,1,.02],(g,b,c)=>draw3(g,b,c,false)]
};
const second:Claim={
 name:'HSG quốc gia 2025 · 3b · Trung điểm AP',reference:day1,
 question:premise+' Đặt M = BZ ∩ OE, N = CY ∩ OF, P = BY ∩ CZ, T = YZ ∩ MN. Chứng minh đường qua T vuông góc OA đi qua trung điểm U của AP.',
 tex:'\\overrightarrow{TU}\\cdot\\overrightarrow{OA}=0',method:'Tính các giao điểm bằng tham số của chùm đường qua D',
 steps:[setup,line,
  'Đổi vai B,C và đổi dấu hoành độ X cho công thức Z với r thay bằng s = ct/h. Đặt p = bt + c, q = ct + b. Thế vào phương trình qua hai điểm được BY: wV = p(X+b), CZ: wV = q(c−X), CY: (c²+t)V = 2cw(c−X).',
  'OF có hệ số góc c. Thế V = w vào CY và OF đều cho X = (c²−t)/(2c). Vậy N có tung độ w. Đổi vai B,C cho M cùng tung độ, suy ra MN là V = w.',
  'Giải hai phương trình BY, CZ với p+q = 2h(b+c) cho P = (−ut/(2h), pq/(2hw)). Khai triển pq = 4h³ + tu².',
  'Tại Y và Z, tọa độ có dạng (rW,W−h) và (sW′,W′−h) với W′ = (1+h−us)/(1+s²). Trên MN thì V+h = 1. Nội suy trên YZ cho X_T = [rW(W′−1) + sW′(1−W)]/(W′−W).',
  'Thay W,W′, dùng r+s = −ut/h và rs = −t²/h, rút gọn X_T = [tu² + (3h−1)(h+1)]/(2uw). Mẫu khác 0 vì b ≠ c và tam giác nhọn.',
  'Vì 2OA có tọa độ (u,1+h), ta cần u(2X_T−X_P) + (1+h)(2w−1−V_P) = 0. Nhân với 2hw và thế pq, hệ số u² là t(2h+w−1−h) = 0. Phần còn lại là 2h(1+h)[3h−1−wt−2h²] = 0. Suy ra U nằm trên đường cần tìm.'
 ],
 demo:[['Độ dài b',.26,.38,.32,.02],['Độ dài c',1,1.16,1.1,.02],(g,b,c)=>draw3(g,b,c,true)]
};

export function triangle4(b:number,c:number){
 const pts=[new V(0,1),new V(-b,0),new V(c,0)],H=new V(0,b*c),O=centre(pts[0],pts[1],pts[2]);
 const I=new V(),feet:Point[]=[],inside:Point[]=[],outside:Point[]=[],centres:Point[]=[];
 let perimeter=0;
 pts.forEach((v,i)=>{
  const B=pts[(i+1)%3],C=pts[(i+2)%3],a=B.distanceTo(C),p=v.distanceTo(C),q=v.distanceTo(B);
  I.addScaledVector(v,a);perimeter+=a;
  const D=foot(v,B,C),X=mix(v,mix(B,C,q/(p+q))),U=mix(v,mix(B,C,q/(q-p)));
  feet.push(D);inside.push(X);outside.push(U);centres.push(mix(X,U));
 });
 I.divideScalar(perimeter);
 return {pts,feet,inside,outside,centres,O,H,I,J:mix(I,O,2)};
}
const common='ABC nhọn không cân. D,E,F là chân đường cao, H là trực tâm, O và I là tâm ngoại tiếp và nội tiếp. M,N,P là trung điểm BC,CA,AB. Đặt X = AI ∩ NP, Y = BI ∩ PM, Z = CI ∩ MN.';
const construction='Gọi a,b,c là các cạnh đối diện A,B,C. Phân giác trong và ngoài tại A cắt BC lần lượt ở T, T′. Theo tỉ số phân giác, T = (bB + cC)/(b+c), T′ = (bB − cC)/(b−c). Vì NP song song BC nên X và X′ trên NP lần lượt là trung điểm AT và AT′.';
const diameter='Hai phân giác vuông góc nên góc XAX′ vuông. Đường NP là trung trực AD nên phép đối xứng qua NP biến A thành D và cố định X, X′. Do đó cả A và D thuộc đường tròn đường kính XX′.';
const axes:[Axis,Axis]=[['Độ dài b',.3,.42,.4,.02],['Độ dài c',1.22,1.34,1.3,.02]];
const third:Claim={
 name:'HSG quốc gia 2025 · 4a · Hai điểm chung trên OH',reference:day2,
 question:common+' Chứng minh (AXD), (BYE), (CZF) có hai điểm chung trên OH.',
 tex:'OH\\text{ là trục đẳng phương chung}',method:'So sánh phương tích tại O và H',
 steps:[construction,diameter,
  'Lấy O làm gốc, R là bán kính ngoại tiếp. Vì A·B = R² − c²/2 và A·C = R² − b²/2 nên A·T = R² − bc/2 và A·T′ = R² + bc/2.',
  'Với W là trung điểm XX′, ta có W = (2A+T+T′)/4, nên A·W = R². Suy ra OA vuông góc WA. Do đó O có phương tích R² với cả ba đường tròn khi lặp theo vòng.',
  'Ảnh Hₐ của H qua BC thuộc (ABC) vì góc BHₐC = BHC = 180° − A. D là trung điểm HHₐ. Dùng đoạn có hướng, phương tích của H đối với (AXD) là HA·HD = HA·HHₐ/2 = (OH² − R²)/2. Hai đường tròn kia cũng vậy.',
  'Hiệu hai phương tích là hàm bậc nhất theo tọa độ và bằng 0 tại hai điểm khác nhau O,H nên triệt tiêu dọc OH. H nằm trong cả ba đường tròn vì tam giác nhọn. Đường OH cắt một đường tròn ở hai điểm phân biệt, cả hai cũng thuộc hai đường còn lại.'
 ],
 demo:[...axes,(g,b,c)=>{
  const {pts,feet,inside,centres,O,H}=triangle4(b,c);
  g.polygon(pts,'ABC');g.point(O,'O');g.point(H,'H');
  centres.forEach((w,j)=>{
   g.circle(w,w.distanceTo(pts[j]),[blue,green,pink][j]);g.edge(pts[j],feet[j]);g.point(inside[j],'XYZ'[j]);
  });
  const w=centres[0],f=foot(w,O,H),dir=H.clone().sub(O).normalize();
  const r=Math.sqrt(Math.max(0,w.distanceToSquared(pts[0])-w.distanceToSquared(f)));
  const u=f.clone().addScaledVector(dir,r),v=f.clone().addScaledVector(dir,-r);
  g.edge(u,v,amber,2);g.point(u,'U');g.point(v,'V');
  return ['UV = '+fmt(2*r),'U và V nằm trên OH. Mỗi vòng tròn có một màu riêng.'];
 }]
};
const fourth:Claim={
 name:'HSG quốc gia 2025 · 4b · Ba giao điểm thẳng hàng',reference:day2,
 question:common+' Gọi X′, Y′, Z′ là giao thứ hai của XP, YM, ZN với (AXD), (BYE), (CZF) tương ứng. J đối xứng I qua O. Chứng minh ba điểm mới thẳng hàng trên đường vuông góc HJ.',
 tex:'X^{\\prime}Y^{\\prime}\\perp HJ,\\quad Z^{\\prime}\\in X^{\\prime}Y^{\\prime}',method:'Chiếu ba trung điểm lên cùng một hướng',
 steps:[construction,diameter,
  'Vậy X′ đúng là giao thứ hai trong đề. Lấy O làm gốc, đặt p = a+b+c. Khi đó H = A+B+C vì (H−A)·(B−C) = 0 và tương tự. I = (aA+bB+cC)/p theo tỉ số diện tích ba tam giác chung chiều cao là bán kính nội tiếp. J = −I.',
  'Dùng A·B = R² − c²/2 và hai hệ thức tuần hoàn. Từ X′ = (A+T′)/2 suy ra 2H·X′ = 6R² − (a²+b²+c²−bc)/2. Thật vậy, A·T′ = R²+bc/2 và (B+C)·T′ = 2R²−a²/2.',
  'Tương tự, (bB+cC)·T′ = (b+c)R² vì các tích chéo triệt tiêu. Suy ra 2I·X′ = 2R² − bc(b+c−a)/(2p).',
  'Cộng lại, 2(H−J)·X′ = 8R² − (a²+b²+c²)/2 + abc/p. Vế phải đối xứng hoàn toàn nên thay X′ bởi Y′ hoặc Z′ đều được cùng giá trị.',
  'H khác J vì nếu H+I = 0 thì O có tọa độ barycentric tỉ lệ (p+a,p+b,p+c). Với a>b, tọa độ tương ứng của O phải thỏa sin 2A > sin 2B, nhưng sin 2A − sin 2B = −2 cos C sin(A−B) < 0 do tam giác nhọn. Vì tam giác không cân có thể chọn a>b. Vậy phương trình tích vô hướng trên xác định một đường thẳng vuông góc HJ.'
 ],
 demo:[...axes,(g,b,c)=>{
  const {pts,inside,outside,H,J}=triangle4(b,c);
  g.polygon(pts,'ABC');g.edge(H,J,green,2);g.point(H,'H');g.point(J,'J');
  outside.forEach((p,j)=>{g.edge(inside[j],p,blue);g.point(p,'XYZ'[j]+'′');});
  g.path(outside,amber);const [u,v,w]=outside;
  return ['Khoảng cách từ Z′ đến X′Y′ = '+fmt(w.distanceTo(foot(w,u,v))),'Đường màu vàng vuông góc với hướng HJ.'];
 }]
};
export const nationalGeometry=contestUnit('contest-vmo-geometry',11,'HSG quốc gia 2025 · Câu 3 và 4',true,first,second,third,fourth);
