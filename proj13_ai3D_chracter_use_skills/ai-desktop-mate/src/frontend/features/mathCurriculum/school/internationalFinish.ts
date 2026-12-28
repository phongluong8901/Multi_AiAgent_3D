import {V,O,blue,green,amber,pink,mix,polar,rad,seq,valueText as fmt,type Point} from '../diagram';
import {foot} from '../sceneTools';
import {contestUnit,type Claim} from './contestUnit';

export function intersection(a:Point,b:Point,c:Point,d:Point){
 const u=b.clone().sub(a),v=d.clone().sub(c),r=c.clone().sub(a);
 return a.clone().addScaledVector(u,(r.x*v.y-r.y*v.x)/(u.x*v.y-u.y*v.x));
}
export function centre(a:Point,b:Point,c:Point){
 const ab=mix(a,b),ac=mix(a,c);
 return intersection(ab,ab.clone().add(new V(a.y-b.y,b.x-a.x)),ac,ac.clone().add(new V(a.y-c.y,c.x-a.x)));
}
const source='IMO 2023, Chiba · Shortlist 2023, ';
const progression:Claim={
 name:'IMO 2023 · P3 · Phân loại dãy số',reference:source+'A6',
 question:'Với k ≥ 2, tìm các dãy số nguyên dương thỏa P(aₙ) = aₙ₊₁⋯aₙ₊ₖ với mọi n, trong đó P bậc k, hệ số đầu 1 và các hệ số còn lại nguyên không âm.',
 tex:'a_n=a_1+(n-1)d,\\quad d\\in\\mathbb Z,\\ d\\ge0',
 method:'Chặn các độ tăng rồi dùng tính hữu hạn',
 steps:[
  'P tăng nghiêm ngặt trên các số dương. Chia hai đẳng thức liên tiếp cho phần tích chung dương, dấu của aₙ₊₁ − aₙ bằng dấu của aₙ₊ₖ₊₁ − aₙ₊₁.',
  'Nếu có bước giảm đến aⱼ thì aⱼ₊ₖ < aⱼ. Lấy chỉ số đầu tiên sau j có giá trị nhỏ hơn aⱼ. Bước tới đó cũng giảm. Lặp lại sẽ có vô hạn số nguyên dương giảm nghiêm ngặt, vô lý.',
  'Vậy dãy không giảm. Hai số liên tiếp bằng nhau buộc cả khối tiếp theo bằng nhau theo so sánh trên. Khi đó P(t) = tᵏ tại một t dương nên mọi hệ số thấp hơn đều bằng 0. Tính tăng của P cho phép suy ngược về đầu, được dãy hằng.',
  'Nếu không, dãy tăng nghiêm ngặt và tiến ra vô cực. Đặt t = aₙ và hᵢ = aₙ₊ᵢ − t với i từ 1 đến k. Khai triển tích, ta có tᵏ + (Σhᵢ)tᵏ⁻¹ ≤ P(t). Vì t ≥ 1, tổng các hᵢ bị chặn bởi tổng các hệ số thấp hơn của P.',
  'Chỉ có hữu hạn bộ số nguyên (h₁,…,hₖ). Một bộ xuất hiện vô hạn lần, do đó P(X) và tích các (X + hᵢ) ứng với bộ ấy trùng nhau tại vô hạn điểm nên đồng nhất.',
  'Mọi bộ khác xuất hiện hữu hạn lần, vì nếu không sẽ cho cùng đa thức và cùng các nghiệm −hᵢ. Thứ tự h₁ < ⋯ < hₖ xác định duy nhất bộ đó. Từ một lúc nào đó h₁ = d cố định, suy ra hᵢ = id và P(X) = ∏(X + id).',
  'Lùi một bước từ đuôi cấp số cộng. Nếu aₙ₊₁ ≤ d thì tích k số kế tiếp không vượt P(0), trái P(aₙ) > P(0). Vậy P(aₙ) = P(aₙ₊₁ − d) với hai đối số dương, suy ra aₙ = aₙ₊₁ − d. Lặp về đầu.',
  'Ngược lại, mọi d nguyên không âm và a₁ nguyên dương đều cho nghiệm với P(X) = (X + d)⋯(X + kd), có các hệ số đúng yêu cầu.'
 ],
 demo:[['Bậc k',2,6,4],['Công sai d',0,4,2],(g,k,d)=>{
  const ps=seq(k+1,j=>new V(j*1.6,j*d*.28));
  g.path(ps,green);let product=1;
  ps.forEach((p,j)=>{g.point(p,String(2+j*d),j?amber:blue);if(j)product*=2+j*d;});
  return ['P(2) = '+product,'Chọn a₁ = 2. Các điểm vàng là k thừa số kế tiếp, mỗi bước tăng '+d+'.'];
 }]
};

// Dựng từ giao điểm thật, không đặt trước điểm đồng quy cần chứng minh.
export function tangentConfig(b:number,a:number){
 const A=polar(1,a*rad),B=polar(1,(180+b)*rad),C=polar(1,-b*rad),S=new V(0,1),U=new V(0,-1);
 const E=new V(A.x,-A.y),D=intersection(A,E,B,S);
 const L=intersection(D,D.clone().add(new V(1,0)),B,E);
 const W=centre(B,D,L),P=mix(B,foot(B,O,W),2);
 const tangent=P.clone().add(new V(P.y-W.y,W.x-P.x));
 const T=intersection(P,tangent,B,S);
 return {A,B,C,D,E,L,S,U,P,W,T};
}
const tangent:Claim={
 name:'IMO 2023 · P2 · Tiếp tuyến và phân giác',reference:source+'G4',
 question:'ABC nhọn, AB < AC, nội tiếp Ω. S là trung điểm cung BC chứa A. Đường cao từ A gặp BS tại D và gặp lại Ω tại E. Qua D kẻ đường song song BC cắt BE ở L. Đường tròn ω qua B,D,L cắt lại Ω ở P. Chứng minh tiếp tuyến ω tại P gặp BS trên phân giác trong góc A.',
 tex:'T=BS\\cap t_P,\\quad \\angle BAT=\\angle TAC',
 method:'Phép vị tự giữa hai tam giác vuông',
 steps:[
  'Gọi U đối diện S qua tâm Ω. U là trung điểm cung BC không chứa A nên AU là phân giác trong. Dùng góc giữa hai đường thẳng theo môđun 180°.',
  'Do A, B, P, E cùng thuộc Ω nên góc (AP,AD) bằng (BP,BE). Do B,D,L,P đồng viên và BE trùng BL, góc sau bằng (DP,DL). Vì AD vuông góc DL, suy ra AP vuông góc DP.',
  'Gọi T₀ là giao BS với AU. Hai đoạn AD và US song song, ngược hướng vì A ở trên D còn U ở dưới S khi đặt BC nằm ngang, A ở trên BC. Phép vị tự tâm T₀ biến A thành U và D thành S, tỉ số âm.',
  'Gọi Q là ảnh của P. Ta có UQ song song AP và SQ song song DP nên góc UQS vuông. Vì US là đường kính, Q thuộc Ω. Q khác P vì P không thuộc BS, còn T₀ thuộc BS.',
  'Trong Ω, góc (SQ,QP) bằng (SB,BP). Thay SQ bằng DP, SB bằng DB, được góc (DP,PQ) bằng (DB,BP). Theo định lý đảo góc tiếp tuyến và dây, PQ tiếp xúc ω tại P.',
  'Tâm vị tự T₀ nằm trên PQ, BS và AU. Hơn nữa T₀ nằm giữa A và U do tỉ số âm, nên đúng trên tia phân giác trong.'
 ],
 demo:[['Góc hạ của B (°)',12,32,20],['Góc cực của A (°)',108,134,120],(g,b,a)=>{
  const {A,B,C,D,E,L,S,U,P,W,T}=tangentConfig(b,a);
  g.circle(O,1);g.circle(W,W.distanceTo(B),green);g.path([A,B,C,A],blue);
  g.edge(B,S);g.edge(A,E);g.edge(D,L,green);g.edge(B,L,green);g.edge(A,U,amber);g.edge(P,T,pink,2);
  for(const [label,p] of Object.entries({A,B,C,D,E,L,S,U,P,T}))g.point(p,label,label==='T'?pink:amber,.78);
  return ['Khoảng cách từ T đến AU = '+fmt(T.distanceTo(foot(T,A,U))),'Đường hồng tiếp xúc đường tròn xanh lục tại P. U đối diện S.'];
 }]
};

export function coaxialConfig(alpha:number,beta:number){
 const degrees=[alpha,beta,30-alpha-beta];
 const vertices=seq(3,i=>polar(1,2*Math.PI*i/3));
 const inner=vertices.map((p,j)=>p.clone().multiplyScalar((Math.sqrt(3)*Math.tan(degrees[j]*rad)-1)/2));
 const outer=vertices.map((_,i)=>{
  const j=(i+1)%3,k=(i+2)%3;
  return intersection(vertices[j],inner[k],vertices[k],inner[j]);
 });
 const centres=vertices.map((v,i)=>centre(v,inner[i],outer[i]));
 const [u,v]=centres,delta=v.clone().sub(u),length=delta.length();
 const r=u.distanceTo(vertices[0]),s=v.distanceTo(vertices[1]);
 const t=(r*r-s*s+length*length)/(2*length);
 const base=u.clone().addScaledVector(delta,t/length);
 const off=new V(-delta.y,delta.x).multiplyScalar(Math.sqrt(Math.max(0,r*r-t*t))/length);
 return {vertices,inner,outer,centres,common:[base.clone().add(off),base.clone().sub(off)]};
}
const coaxial:Claim={
 name:'IMO 2023 · P6 · Hai điểm chung của ba đường tròn',reference:source+'G8',
 question:'Ba điểm A₁, B₁, C₁ nằm trong tam giác đều ABC và lần lượt cách đều hai đầu cạnh đối diện. Tổng ba góc BA₁C, CB₁A, AC₁B là 480°. Đặt A₂ = BC₁ ∩ CB₁ và định nghĩa tuần hoàn B₂, C₂. Nếu A₁B₁C₁ có ba cạnh khác nhau, chứng minh (AA₁A₂), (BB₁B₂), (CC₁C₂) có hai điểm chung.',
 tex:'\\delta_A\\cap\\delta_B\\cap\\delta_C=\\{U,V\\},\\quad U\\ne V',
 method:'Phương tích trong hệ trục quay 120°',
 steps:[
  'Đặt tâm tam giác đều tại gốc, bán kính ngoại tiếp bằng 1. Gọi α, β, γ là góc ở đáy của ba tam giác cân BA₁C, CB₁A, AC₁B. Tổng bằng 30°, mỗi góc thuộc (0°,30°). Viết A₁ = −aA với a = (1 − √3 tan α)/2 và tương tự cho b,c. Cả ba thuộc (0,1/2).',
  'Thế tan α = (1 − 2a)/√3 và hai biểu thức tương tự vào tan(α + β + γ) = 1/√3, khai triển được abc − a − b − c + 1 = 0. Các số a,b,c đôi một khác nhau vì nếu hai số bằng nhau thì cấu hình đối xứng qua một trung tuyến. Đổi tên sao cho b > a > c.',
  'Chọn A = (1,0), B = (−1/2,√3/2), C = (−1/2,−√3/2). Đặt p = (1 − 2b)/(1 + b), q = (1 − 2c)/(1 + c). Do A + B + C = 0, A₂ = (A + pB + qC)/(1 + p + q) thuộc cả CB₁ và BC₁. Tọa độ của nó là u = (2 − p − q)/(2(1 + p + q)), v = √3(p − q)/(2(1 + p + q)) khác 0 ở thành phần v.',
  'Phương tích tại (X,Y) đối với δA là Fₐ = X² + Y² + (a − 1)X + mₐY/√3 − a vì hai nghiệm trên trục ngang là 1 và −a. Thế u,v vào u² + v² + 2au − 1 + a cho −(1+b)(1+c)(abc−a−b−c+1)/(bc−1)² = 0.',
  'Vậy mₐ = √3[(1 + a)u + 2a − 1]/v. Thu gọn được (b − c)mₐ = 2abc − ab − ac − 4a − 4bc − b − c + 2. Lấy hai hoán vị vòng để có mᵦ và m𝚌.',
  'Trong Fᵦ thay (X,Y) bằng ((−X + √3Y)/2,(−√3X − Y)/2). Trong F𝚌 dùng ((−X − √3Y)/2,(√3X − Y)/2). Khi cộng (b−c)Fₐ + (c−a)Fᵦ + (a−b)F𝚌, phần bậc hai và hằng số triệt tiêu. Thế ba tích chứa m ở bước trước, hệ số của X và Y cũng bằng 0. Do đó trên đường Fₐ = Fᵦ ta có F𝚌 = Fₐ.',
  'Tại gốc, Fₐ − Fᵦ = b − a > 0. Tại A₁, thay (−a,0) vào Fᵦ và dùng abc = a+b+c−1 được bc(1+a)/(a−c) > 0, còn Fₐ = 0. Hiệu đổi dấu nên đường đẳng phương cắt đoạn mở từ gốc đến A₁.',
  'Đoạn mở ấy nằm trong δA vì trục ngang cắt δA tại −a và 1. Đường đẳng phương đi qua một điểm trong hình tròn nên cắt đường tròn tại hai điểm phân biệt. Hai điểm này đồng thời làm cả ba phương tích bằng 0.'
 ],
 demo:[['Góc đáy α (°)',8,10,9],['Góc đáy β (°)',3,6,5],(g,x,y)=>{
  const {vertices,inner,outer,centres,common}=coaxialConfig(x,y);
  // Ưu tiên hai đầu dây chung khi vị trí nhãn quanh tâm bị giới hạn.
  g.point(common[0],'U');g.point(common[1],'V');
  g.path([...vertices,vertices[0]]);
  vertices.forEach((p,i)=>{
   const color=[blue,green,pink][i],label='ABC'[i];
   g.circle(centres[i],centres[i].distanceTo(p),color);
   g.point(p,label,color);g.point(inner[i],label+'₁',color,.7);g.point(outer[i],label+'₂',color,.7);
   g.path([vertices[(i+1)%3],outer[i],vertices[(i+2)%3]],color,.55);
  });
  g.edge(common[0],common[1],amber,2);
  return ['UV = '+fmt(common[0].distanceTo(common[1])),'Góc đáy γ = '+(30-x-y)+'°. Cả ba đường tròn đi qua hai đầu dây màu vàng.'];
 }]
};
export const internationalFinish=contestUnit('contest-imo-2023',12,'IMO 2023 · P2, P3 và P6',true,tangent,progression,coaxial);
