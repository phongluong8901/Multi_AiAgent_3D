import type {MathLessonItem,MathGrade,MathFormulaEntry,MathTopicId} from './types';
import type {ProofPath} from './theoremProofs';
import {register,fixed,focusSpec,rectangle,type Axis} from './sceneKit';
import {V,O,mix,blue,green,pink,amber,seq,valueText as fmt,type Diagram} from './diagram';
import {series,chart,foot} from './sceneTools';
import {prime} from './theoremScenes';

type Paint=(g:Diagram,x:number,y:number,progress:number)=>[string,string];
type Demo=[Axis,Axis,Paint];
type Example=[number,number,string,string,string];
export const contestLessons:MathLessonItem[]=[];
// Đề được diễn đạt lại bằng tiếng Việt. Tách phần phát triển khỏi câu thi gốc.
function unit(id:string,grade:MathGrade,title:string,topics:MathTopicId[],formulaTeX:string,
  derivation:ProofPath,demo:Demo,examples:Example[],reference:string){
  register(id,...demo);
  const spec=focusSpec(id)!;
  const formulaSheet:MathFormulaEntry[]=[];
  contestLessons.push({id,grade,title,branch:'algebra',branchSubLabel:'Chuyên đề thi chọn đội tuyển',difficulty:'olympiad',
    topics:['olympiad_imo',...topics],formulaTeX,formulaSheet,
    symbols:[{symbolTeX:'x',meaning:demo[0][0]},...(demo[1][0]?[{symbolTeX:'y',meaning:demo[1][0]}]:[])],
    proof:{methodName:derivation.method,steps:derivation.steps.map((explanation,i)=>({stepTitle:['Đặt vấn đề','Biến đổi','Kết luận'][i]??'Đối chiếu',explanation})),qedTeX:formulaTeX},
    examples:examples.map(([x,y,problem,substitutionTeX,resultText],i)=>({title:i?'Thay đổi dữ kiện':'Kiểm tra trường hợp đầu',problem,substitutionTeX,resultText,presetParams:{x,y}})),
    sandboxKind:spec.sandboxKind,sandboxVariant:spec.sandboxVariant,params:spec.params,defaultCamera:'front',sandboxHint:title
  });
  return (name:string,tex:string,note:string,first:ProofPath,second:ProofPath,demo:Demo,progress?:Axis)=>{
    formulaSheet.push({name,tex,note,level:'olympiad',solution:{...first,reference,alternatives:[{...second,reference}]}});
    register(id+'|'+name,...demo,false,progress);
  };
}
const path=(method:string,...steps:string[]):ProofPath=>({method,steps});
const P=(x:number)=>x**4-x**3+x;
export function inverseP(y:number){
 let a=0,b=Math.max(1,y);
 for(let i=0;i<58;i++){const m=(a+b)/2;if(P(m)>y)b=m;else a=m;}
 return (a+b)/2;
}
export function lucasTerm(n:number,m:number){
 let a=2%m,b=4%m;
 for(let j=0;j<n;j++)[a,b]=[b,(a+4*b)%m];
 return a;
}
const national=unit('vmo-2025-day1',11,'HSG quốc gia 2024–2025 · Đa thức và dãy số',['equations','number_theory'],
 'u_{n+2}=4u_{n+1}+u_n,\\quad u_0=2,\\ u_1=4',
 path('Khử căn bằng truy hồi',
  'Đặt α=2+√5, β=2−√5 và uₙ=αⁿ+βⁿ. Hai số có tổng 4 và tích −1.',
  'Với t bằng α hoặc β, nhân t²=4t+1 với tⁿ rồi cộng hai đẳng thức.',
  'Thu được truy hồi trên. Từ hai giá trị đầu nguyên dương, quy nạp cho mọi số hạng nguyên dương.'),
 [['Chỉ số n',0,8,3],fixed,(g,n)=>{
   const terms=series(n+1,i=>lucasTerm(i,1e9));
   const ps=terms.map((v,i)=>new V(i,Math.log(v)/2));g.path(ps);ps.forEach((v,i)=>g.point(v,String(terms[i])));
   return ['u'+n+' = '+terms[n],'Trục đứng dùng log tự nhiên để đọc được cả các số hạng nhỏ. Mỗi nhãn ghi giá trị gốc.'];
 }],
 [[2,1,'Tìm số hạng thứ hai khi bắt đầu từ chỉ số 0.','4\\cdot4+2=18','u₂ bằng 18.'],[3,1,'Dùng hai số hạng trước để tính u₃.','4\\cdot18+4=76','u₃ bằng 76.']],
 'HSG quốc gia THPT môn Toán 2024–2025, ngày 25/12/2024, câu 1–2. Đề và đáp án của Bộ GDĐT.');
national('HSG quốc gia 2025 · 1a · Nghiệm dương duy nhất','P(t)=t^4-t^3+t,\\quad P(t)=a>0',
 'Với mỗi a dương, vì sao phương trình P(t)=a có đúng một nghiệm dương?',
 path('Đạo hàm và điểm cực tiểu',
  'P′(t)=4t³−3t²+1 có đạo hàm 6t(2t−1). Trên nửa trục dương, P′ giảm đến 1/2 rồi tăng.',
  'Do P′(1/2)=3/4, P tăng nghiêm ngặt. Từ P(0)=0 và P(t) tiến tới vô hạn, tính liên tục cho cả tồn tại và duy nhất.'),
 path('Chứng minh tăng bằng hằng đẳng thức',
  'Đặt h=t−1/2. Khai triển P(t)=7/16+3h/4+h³+h⁴.',
  'Với u>v>−1/2, đặt s=u+v, d=u−v. Thương sai phân của h⁴+h³ là [s²(2s+3)+d²(2s+1)]/4. Nếu s≥−1/2 thì không âm.',
  'Nếu −1<s<−1/2 thì d<s+1<1/2, nên phần âm lớn hơn −1/16. Cộng 3/4 vẫn dương. Do đó P tăng. P(0)=0 và P(t) không bị chặn trên, nên có duy nhất một nghiệm dương theo tính liên tục.'),
 [['Mức a',.1,2,.5,.1],fixed,(g,a)=>{
   const z=inverseP(a);chart(g,[P,()=>a],0,1.5,z,['P','a']);
   return ['Nghiệm ≈ '+fmt(z),'Giao của đường ngang với đồ thị P. Sai số thay ngược '+fmt(Math.abs(P(z)-a))+'.'];
 }]);
national('HSG quốc gia 2025 · 1b · Lặp hàm ngược','a_1=1/3,\\quad P(a_{n+1})=a_n,\\quad a_n\\to1',
 'Dùng P(t)=t⁴−t³+t và nghiệm dương duy nhất ở câu 1a. Tìm giới hạn dãy.',
 path('Đơn điệu và bị chặn',
  'P tăng, P(0)=0, P(1)=1. Nếu 0<aₙ<1 thì nghiệm t=aₙ₊₁ thuộc (0,1).',
  'Với t trong khoảng này, t−P(t)=t³(1−t)>0 nên aₙ₊₁>aₙ. Quy nạp từ 1/3, dãy tăng và bị chặn trên bởi 1.',
  'Giới hạn L thỏa P(L)=L nên L³(L−1)=0. Vì L≥1/3 nên L=1.'),
 path('Đánh giá trực tiếp sai số',
  'P bảo toàn hai đầu khoảng [0,1] và tăng. Từ P(1/3)<1/3, mọi số hạng thuộc [1/3,1].',
  'Với t=aₙ₊₁, ta có 1−aₙ=(1−t)(1+t³)≥(28/27)(1−t).',
  'Lặp bất đẳng thức cho 0≤1−aₙ≤(2/3)(27/28)^(n−1). Áp dụng kẹp.'),
 [['Số hạng n',1,12,5],fixed,(g,n)=>{
   const pts=[new V(1,4/3)];let x=1/3;
   for(let i=2;i<=n;i++){x=inverseP(x);pts.push(new V(i,4*x));}
   g.edge(new V(1,4),new V(12,4),green);g.point(new V(12,4),'L = 1');g.path(pts);pts.forEach(v=>g.point(v));
   return ['a'+n+' ≈ '+fmt(x),'Khoảng cách đến 1 là '+fmt(1-x)+'. Mỗi bước giải ngược P bằng chia đôi.'];
 }]);
national('HSG quốc gia 2025 · 2a · Chu kỳ modulo 24','u_{n+8}\\equiv u_n\\pmod{24}',
 'Với uₙ=(2+√5)ⁿ+(2−√5)ⁿ, chứng minh uₙ nguyên dương và tìm số dư lớn nhất modulo 24.',
 path('Truy hồi theo cặp',
  'Hai cơ số thỏa t²=4t+1 nên uₙ₊₂=4uₙ₊₁+uₙ. Từ 2,4 suy ra tính nguyên dương.',
  'Lấy dư modulo 24 thu được 2, 4, 18, 4, 10, 20, 18, 20, 2, 4. Cặp cuối trùng cặp đầu, truy hồi xác định mọi cặp kế tiếp.',
  'Duyệt một khối tám số cho số dư lớn nhất 20, đạt tại n=5 và 7 modulo 8.'),
 path('Khai triển và ma trận',
  'Nhị thức Newton triệt mọi lũy thừa lẻ của √5, các hạng còn lại nguyên dương. Ma trận A có hai hàng (4,1) và (1,0) đưa (uₙ₊₁,uₙ) sang cặp tiếp theo.',
  'Modulo 24, A² có hai hàng (17,4),(4,1), A⁴ có hai hàng (17,0),(0,17). Vậy uₙ₊₄≡17uₙ. Vì 17²≡1 nên xét bốn dư đầu 2,4,18,4 và bốn ảnh 10,20,18,20. Lớn nhất là 20.'),
 [['Chỉ số n',0,63,5],fixed,(g,n)=>{
   const pts=seq(8,i=>new V(i,lucasTerm(i,24)/5));g.path(pts);
   pts.forEach((v,i)=>g.point(v,String(lucasTerm(i,24)),n%8===i?amber:blue));
   return ['u'+n+' mod 24 = '+lucasTerm(n,24),'Mỗi đỉnh là một vị trí trong chu kỳ 8. Màu vàng chỉ vị trí n mod 8.'];
 }]);
national('HSG quốc gia 2025 · 2b · Ghép nghiệm đồng dư','u_n\\equiv a^n-b^n\\pmod{1111}\\quad(n\\text{ lẻ})',
 'Tìm 0<a,b<500 nguyên để đồng dư đúng với mọi n lẻ dương, với uₙ như ở câu 2a.',
 path('Hai chỉ số đầu và định lý phần dư Trung Hoa',
  'n=1 cho a−b≡4, nên a−b=4 vì |a−b|<500. Tại n=3, 76≡64+12ab. Vì 12 khả nghịch modulo 1111 nên ab≡1.',
  'Đặt t=a−2=b+2. Cần t²≡5 modulo 11·101. Nghiệm modulo 11 là ±4, modulo 101 là ±45. Ghép được t≡348,359,752,763 modulo 1111.',
  'Chỉ 348 và 359 cho (a,b)=(350,346),(361,357). Ngược lại, a và −b có tổng 4, tích −1 modulo 1111. Tổng lũy thừa của chúng có cùng hai số đầu và truy hồi với uₙ. Khi n lẻ đó chính là aⁿ−bⁿ.'),
 path('Chỉ xét dãy chỉ số lẻ',
  'Đặt wₖ=u₂ₖ₊₁. Hai cơ số sau khi bình phương có tổng 18, tích 1 nên wₖ₊₂=18wₖ₊₁−wₖ. Khởi đầu 4,76.',
  'Đặt b=a−4 theo n=1. Từ n=3 có (b+2)²≡5. Trong khoảng 3≤b+2≤497, viết b+2=101j±45 do 45²≡5 modulo 101. Giữ các giá trị ≡±4 modulo 11, được 348 và 359.',
  'Kiểm tra đủ bằng truy hồi chỉ số lẻ. Vì ab≡1 và a−b=4, ta có a²+b²≡18, a²b²≡1. Dãy a^(2k+1)−b^(2k+1) có cùng truy hồi và hai số đầu như wₖ nên cả hai cặp đều đạt.'),
 [['Ứng viên a',5,499,350],['Số mũ lẻ n',1,21,3,2],(g,a,n)=>{
   const b=a-4;let u=1,v=1,hit=true;
   for(let k=1;k<=n;k++){
     u=u*a%1111;v=v*b%1111;if(k%2===0)continue;
     const left=lucasTerm(k,1111),right=(u-v+1111)%1111,i=(k-1)/2;
     if(left!==right)hit=false;
     g.edge(new V(i,0),new V(i,2),left===right?green:pink);g.point(new V(i,0),String(right));g.point(new V(i,2),String(left));
   }
   return ['('+a+', '+b+') · '+(hit?'khớp các số đã thử':'có phản ví dụ'),'Hàng trên là uₙ, hàng dưới là aⁿ−bⁿ theo modulo 1111. Thử các số mũ lẻ đến '+n+'.'];
 }]);


// IMO 2023. Các hình chỉ mô tả cấu hình hữu hạn, lời giải dùng chỉ số tổng quát.
export function divisorCheck(n:number){
 const ds=series(n,i=>i+1).filter(i=>n%i===0);
 const bad=ds.findIndex((v,i)=>i+2<ds.length&&(ds[i+1]+ds[i+2])%v!==0);
 return {ds,bad};
}
const international=unit('imo-2023-problems',12,'IMO 2023 · Ước số, bất đẳng thức và đường đi',['number_theory','inequalities'],
 'd_i d_{k+1-i}=n',
 path('Đảo thứ tự trên tập ước',
 'Liệt kê các ước dương của n theo thứ tự tăng dần. Mỗi ước d có một ước ghép là n/d.',
 'Phép ghép đảo thứ tự và áp dụng hai lần trả lại d. Vì vậy ước thứ i ghép với ước thứ i tính từ cuối.',
 'Nhân hai số trong mỗi cặp được n, kể cả khi n là số chính phương và có một ước ghép với chính nó.'),
 [['Số n',4,90,36],fixed,(g,n)=>{
  const {ds}=divisorCheck(n);
  ds.forEach((d,i)=>{g.point(new V(i,2),String(d));g.point(new V(i),String(n/d),green);g.edge(new V(i),new V(i,2));});
  return [ds.length+' ước của '+n,'Đọc theo cột để ghép từng ước với ước bù.'];
 }],[[12,1,'Ước nào ghép với 3 trong các ước của 12?','12/3=4','Ước ghép là 4.'],[36,1,'Tìm ước ghép với chính nó.','6^2=36','Ước giữa là 6.']],
 'IMO 2023, các bài 1, 4 và 5 · imo-official.org/problems/2023/');
international('IMO 2023 · P1 · Tổng của hai ước kế tiếp','d_i\\mid d_{i+1}+d_{i+2}\\quad(1\\le i\\le k-2)',
 'Tìm mọi hợp số n có các ước dương d₁<…<dₖ thỏa điều kiện trên ở mọi vị trí có đủ hai ước sau.',
 path('Nhìn từ cuối dãy ước',
  'Các lũy thừa pᵐ với p nguyên tố, m≥2 đều thỏa vì mọi ước lớn hơn đều chia hết cho ước đang xét.',
  'Nếu có hai nguyên tố khác nhau, gọi p<q là hai ước nguyên tố nhỏ nhất. Mọi ước nhỏ hơn q đều là lũy thừa của p. Gọi pʳ là ước lớn nhất dưới q, r≥1.',
  'Hai ước ngay sau n/q là n/pʳ và n/p^(r−1). Điều kiện buộc q(p+1)/pʳ nguyên. Nhưng p không chia q(p+1), mâu thuẫn.'),
 path('Cấm bước chuyển sang ước nguyên tố thứ hai',
  'Gọi p là ước nguyên tố nhỏ nhất và q là nguyên tố tiếp theo nếu có. Nếu p² là ước nhỏ hơn q, hai ước ngay trước q có dạng p^(r−1),pʳ với r≥2. Khi ấy p^(r−1) không chia pʳ+q.',
  'Nếu không, ba ước đầu là 1,p,q. Ba ước cuối là n/q,n/p,n. Điều kiện tại n/q cho n/q chia n/p vì đã chia n, suy ra p chia q, vô lý.',
  'Vậy chỉ có một ước nguyên tố p. Ngược lại với n=pᵐ, m≥2, tổng hai ước kế bằng ước đang xét nhân p+p².'),
 [['Hợp số hoặc số thử',4,96,18],fixed,(g,n)=>{
   const {ds,bad}=divisorCheck(n);
   ds.forEach((d,i)=>{g.point(new V(i,0),String(d),i===bad?pink:bad>=0&&i>bad&&i<=bad+2?amber:green);
     if(i)g.edge(new V(i-1),new V(i));});
   return [prime(n)?'Số nguyên tố, ngoài đề':bad<0?'Thỏa ở mọi vị trí':'Vi phạm tại d'+(bad+1),bad<0?'Thử 16 và 18 để so sánh chuỗi ước.':ds[bad]+' không chia '+(ds[bad+1]+ds[bad+2])+'. Hai ước sau được đánh dấu vàng.'];
 }]);

international('IMO 2023 · P4 · Bước tăng nguyên','a_n=\\sqrt{(\\sum_{i=1}^n x_i)(\\sum_{i=1}^n 1/x_i)},\\quad a_{2023}\\ge3034',
 'Các xᵢ dương đôi một khác nhau và mọi aₙ đều nguyên. Chứng minh cận cuối. Hình khảo sát một bước với tổng S và tổng nghịch đảo T.',
 path('AM–GM và điều kiện xảy ra dấu bằng',
  'Đặt S=Σxᵢ, T=Σ1/xᵢ tới n và u=xₙ₊₁. Khi đó aₙ₊₁²−(aₙ+1)²=S/u+Tu−2√(ST)≥0. Bước tăng ít nhất 1, bằng 1 chỉ khi u=√(S/T).',
  'Nếu xảy ra dấu bằng thì (S+u)/(T+1/u)=u². Để tăng đúng 1 ở bước kế tiếp cần dùng lại u, trái giả thiết.',
  'Chia 2022 bước thành 1011 cặp liên tiếp. Mỗi cặp tăng ít nhất 3 vì các giá trị nguyên. Từ a₁=1 được 1+3·1011=3034.'),
 path('Gộp hai bước bằng bất đẳng thức tích tổng',
  'Thêm cùng lúc hai số u,v. Cauchy cho (S+u+v)(T+1/u+1/v)≥(√(ST)+1+1)² bằng cách ghép ba cặp thừa số dương.',
  'Đẳng thức buộc S/T=u²=v², không thể vì u,v dương khác nhau. Suy ra aₙ₊₂>aₙ+2. Do tính nguyên, aₙ₊₂≥aₙ+3.',
  'Quy nạp trên chỉ số lẻ cho a₂ₖ₊₁≥3k+1. Thế k=1011.'),
 [['S, cố định T = 1',1,9,4],['Số thêm u',.5,5,2,.25],(g,s,u)=>{
  const h=(v:number)=>Math.sqrt((s+v)*(1+1/v))-Math.sqrt(s);
  chart(g,[h,()=>1],.5,5,u,['Tăng','Cận']);
  return ['Bước tăng ≈ '+fmt(h(u)),'Với T = 1, dấu bằng khi u = √S = '+fmt(Math.sqrt(s))+'. Hình chưa áp điều kiện nguyên.'];
 }]);

// Mỗi hàng i có i vị trí. Màu đỏ ở cột đi lùi trong từng khối có độ dài 1, 2, 4, ...
export function ninja(n:number,mode:number){
 const red=series(n,i=>mode===0?2**(Math.floor(Math.log2(i+1))+1)-2-i:mode===1?i:Math.floor(i/2));
 const dp:number[][]=[];
 for(let i=0;i<n;i++)dp.push(series(i+1,j=>(red[i]===j?1:0)+Math.max(dp[i-1]?.[j]??0,dp[i-1]?.[j-1]??0)));
 const score=Math.max(...dp[n-1]);
 let j=dp[n-1].indexOf(score);
 const best=series(n,()=>0);
 for(let i=n-1;i>=0;i--){
   best[i]=j;
   if(i>0&&j>0&&(j===i||dp[i-1][j-1]>dp[i-1][j]))j--;
 }
 return {red,best,score};
}
international('IMO 2023 · P5 · Đường đi trong tam giác Nhật Bản','k=1+\\lfloor\\log_2 n\\rfloor',
 'Hàng i có i nút, đúng một nút đỏ. Từ đỉnh, mỗi bước xuống một hàng và giữ hoặc tăng cột thêm một. Tìm số nút đỏ lớn nhất luôn có thể bảo đảm đi qua.',
 path('Chia theo độ dài chuỗi',
  'Ghi nút cột j hàng i bằng (j,i+1−j), dùng chỉ số từ 1. Nút sau tới được khi và chỉ khi cả hai tọa độ không giảm. Một chuỗi như vậy luôn nối được thành đường đầy đủ.',
  'Gán mỗi nút đỏ nhãn bằng số nút đỏ lớn nhất trên đường kết thúc ở nó. Các nút cùng nhãn không thể đi tới nhau. Nếu nút sớm nhất của một nhóm là (u,v), hàng r=u+v−1, thì nhóm có tối đa r nút. Thật vậy, các nút khác có hoặc tọa độ đầu nhỏ hơn u, hoặc tọa độ sau nhỏ hơn v. Mỗi giá trị nhỏ hơn chỉ dùng một lần vì trùng tọa độ sẽ so sánh được.',
  'Sắp các nhóm theo hàng xuất hiện đầu. Nếu các nhóm trước chứa tất cả T nút, nhóm tiếp bắt đầu không muộn hơn hàng T+1. Vậy tổng mới ≤2T+1. Có k nhóm thì n≤2ᵏ−1, tức k≥1+⌊log₂n⌋.',
  'Để đạt cận, trong mỗi khối từ hàng m=2ʳ đến 2m−1, tô cột 2m−i ở hàng i. Cột giảm nghiêm ngặt trong khối nên đường chỉ gặp tối đa một nút đỏ mỗi khối. Dừng tại n nếu khối cuối chưa hết.'),
 path('Quy nạp với các hàng thưa',
  'Xét bài toán mạnh hơn. Trên các hàng r₁<…<rₘ, mỗi hàng có một nút đỏ và rᵢ≤i+b với b≥0. Nếu đường tốt nhất chỉ gặp h nút đỏ, ta chứng minh m≤(b+1)(2ʰ−1). Với h=0 kết quả hiển nhiên.',
  'Lấy các nút đỏ tối tiểu, tức không nút đỏ nào khác đi tới được chúng. Nút ở hàng r₁ là một trong số đó. Nếu cột của nó là j, mọi nút tối tiểu khác phải có cột trái <j hoặc cột đếm từ phải <r₁+1−j. Mỗi giá trị cột trái hay phải dùng được tối đa một lần trong lớp này. Do đó số nút bị bỏ s≤r₁≤b+1.',
  'Sau khi bỏ s nút tối tiểu, mỗi chuỗi còn lại nối thêm được ít nhất một tiền nhiệm ở đầu, nên có độ dài ≤h−1. Hàng thứ i còn lại có chỉ số ≤i+b+s. Quy nạp cho m≤s+(b+s+1)(2^(h−1)−1)≤(b+1)(2ʰ−1).',
  'Lấy b=0 và m=n. Cận đạt được bằng cách chọn các cột 1 rồi 2,1 rồi 4,3,2,1 rồi tiếp tục với độ dài gấp đôi. Cắt ở hàng n. Một đường không thể gặp hai cột đỏ trong cùng đoạn giảm.'),
 [['Số hàng n',1,16,7],['0 cực hạn · 1 biên · 2 giữa',0,2,0],(g,n,mode)=>{
   const {red,best,score}=ninja(n,mode);
   const pt=(i:number,j:number)=>new V(j-i/2,-i*.86);
   g.path(seq(n,i=>pt(i,best[i])),green);
   for(let i=0;i<n;i++)for(let j=0;j<=i;j++)g.point(pt(i,j),'',j===red[i]?pink:j===best[i]?green:blue,j===red[i]?1.5:.8);
   return ['Tốt nhất '+score+' · bảo đảm '+(1+Math.floor(Math.log2(n))),'Đường xanh được tìm bằng quy hoạch động. Mẫu 0 xếp các cột đỏ giảm trong mỗi khối.'];
 }]);


// Shortlist 2023. Mỗi nút, màu và độ dài đều được dựng từ dữ liệu của bài.
export function rounding(xs:number[]){
 const ns=xs.map(Math.floor),r=Math.round(xs.reduce((u,x,i)=>u+x-ns[i],0));
 const order=series(xs.length,i=>i).sort((i,j)=>(xs[j]-ns[j])-(xs[i]-ns[i]));
 for(const i of order.slice(0,r))ns[i]++;
 return {ns,r,cost:ns.reduce((s,v,i)=>s+Math.abs(xs[i]-v),0)};
}
const shortlist=unit('imo-shortlist-2023',12,'IMO Shortlist 2023 · Làm tròn, bất biến và hình học',['inequalities','circle'],
 'r=\\sum_i(x_i-\\lfloor x_i\\rfloor)\\in\\mathbb Z',
 path('Bảo toàn tổng khi làm tròn',
  'Với các số dương có tổng nguyên, lấy phần nguyên từng số. Phần thiếu r là hiệu giữa hai số nguyên.',
  'Mỗi phần lẻ thuộc [0,1), nên 0≤r<n. Nếu r>0 thì phải có nhiều hơn r phần lẻ dương.',
  'Cộng 1 vào đúng r phần nguyên thuộc các vị trí có phần lẻ dương khôi phục tổng. Thẻ A1 xét cách chọn để sai số nhỏ.'),
 [['Số cặp',1,6,3],['Phần lẻ (%)',5,95,35,5],(g,m,p)=>{
    const xs=series(2*m,i=>i%2?2-p/100:p/100);
    const {ns,r}=rounding(xs);
    xs.forEach((x,i)=>{rectangle(g,i,0,.85,x,blue);g.edge(new V(i,ns[i]),new V(i+.85,ns[i]),amber,2);});
    return ['Cần làm tròn lên '+r+' vị trí','Khung xanh là lượng ban đầu, vạch vàng là lượng nguyên được phân. Mỗi cặp tổng bằng 2.'];
 }],[[1,1,'Làm tròn 0,3 và 1,7 sao cho tổng vẫn là 2.','0+2=2','Làm tròn lên số có phần lẻ 0,7.'],[2,1,'Hai cặp 0,5 và 1,5 cần bao nhiêu lần làm tròn lên?','4-2=2','Chọn hai trong bốn vị trí.']],
 'IMO Shortlist 2023, A1, C1, G1 · imo-official.org/assets/documents/problems/2023/IMO2023SL.pdf');
shortlist('Shortlist 2023 · A1 · Chia nguyên tối ưu','\\min_{\\sum n_i=100}\\sum_i|n_i-x_i|\\le 50',
 'Có 100 nhu cầu dương tổng 100. Phân 100 đơn vị nguyên không âm để tổng sai lệch tuyệt đối nhỏ nhất. Tìm cận bảo đảm tốt nhất cho mọi bộ nhu cầu.',
 path('Ưu tiên phần lẻ lớn',
  'Gọi fᵢ là phần lẻ và r là tổng phần lẻ. Sắp giảm dần, cộng 1 vào r phần nguyên đầu. Tổng được bảo toàn.',
  'Sai số bằng 2(r−Σᵢ≤ᵣ fᵢ) do tổng phần thiếu bằng tổng phần thừa. Trung bình r phần đầu không nhỏ hơn r/100 nếu r>0. Do đó sai số ≤2r(1−r/100)≤50. Khi r=0 sai số bằng 0.',
  'Chọn 50 nhu cầu 0,5 và 50 nhu cầu 1,5. Mọi cách phân nguyên sai ít nhất 0,5 mỗi vị trí. Cận nhỏ nhất là 50.'),
 path('Làm tròn ngẫu nhiên theo tổng tích lũy',
  'Đặt Sᵢ là tổng i nhu cầu đầu, S₀=0. Lấy U đều trên [0,1), đặt nᵢ=⌊Sᵢ+U⌋−⌊Sᵢ₋₁+U⌋. Chúng không âm và tổng rút gọn thành 100.',
  'Phần lẻ của Sᵢ₋₁+U phân phối đều. Vì thế nᵢ là phần nguyên của xᵢ cộng thêm 1 với xác suất fᵢ. Kỳ vọng sai số tại đây là 2fᵢ(1−fᵢ)≤1/2.',
  'Tổng kỳ vọng ≤50 nên có một lựa chọn U đạt cận. Với 50 cặp (0,5 và 1,5), mỗi vị trí cách mọi số nguyên ít nhất 1/2 nên không giảm được cận.'),
 [['Độ lệch (%)',0,95,50,5],fixed,(g,p)=>{
   const xs=series(100,i=>i%2?1+p/100:1-p/100);
   const {ns,cost}=rounding(xs);
   ns.forEach((v,i)=>g.point(new V(i%10,-Math.floor(i/10)),'',[blue,green,amber][v],1.5));
   return ['Tổng sai số = '+fmt(cost),'Mỗi cặp có nhu cầu 1 ± '+fmt(p/100)+'. Màu xanh dương, lục, vàng lần lượt nhận 0, 1, 2 đơn vị.'];
 }]);

// Vị trí ô trong mỗi khối 3 cột được đánh số từ 0 theo thứ tự hàng.
export function flips(m:number,n:number){
 const swap=n%3!==0;
 if(swap&&m%3!==0)return [];
 const H=swap?n:m,W=swap?m:n,steps:number[][]=[];
 for(let i=0;i<H;){
   const h=(H-i)%2?3:2;
   const tile=h===2?[[0,4,3],[1,5,2]]:[[0,4,1],[1,5,2],[1,5,4],[3,7,6],[4,8,5]];
   for(let j=0;j<W;j+=3)for(const move of tile)steps.push(move.map(k=>{
     const a=i+Math.floor(k/3),b=j+k%3;return swap?b*n+a:a*n+b;
   }));
   i+=h;
 }
 return steps;
}
shortlist('Shortlist 2023 · C1 · Lật ba ô','\\text{Lật được toàn bảng}\\iff 3\\mid mn',
 'Bảng m × n với m,n>1. Mỗi lượt chọn ô vuông 2 × 2, đảo hai ô trên đường chéo chính và một trong hai ô còn lại. Từ toàn sấp, khi nào đạt toàn ngửa?',
 path('Tô ba màu và lát khối',
  'Tô ô (i,j) theo i+j modulo 3. Mỗi lượt chạm đúng một ô mỗi màu, nên số ô thuộc từng màu phải cùng tính chẵn lẻ khi có thể lật hết.',
  'Bỏ các dải ba hàng hoặc ba cột, vì chúng góp đều vào ba màu. Nếu cả m,n không chia hết cho 3 thì phần dư là 1×1, 1×2, 2×1 hoặc 2×2, với số ô ba màu là hoán vị của (1,0,0), (1,1,0) hoặc (1,2,1). Không trường hợp nào hợp lệ.',
  'Ngược lại, chuyển vị nếu cần để n chia hết cho 3. Viết m thành tổng các số 2 và 3. Trong từng khối đánh số từ 1 theo hàng. Khối 2×3 dùng bộ (1,5,4),(2,6,3). Khối 3×3 dùng (1,5,2),(2,6,3),(2,6,5),(4,8,7),(5,9,6). Mỗi ô được lật số lần lẻ.'),
 path('Không gian vectơ trên trường hai phần tử',
  'Xét không gian các bảng nhị phân lấy thương theo không gian sinh bởi các lượt đi. Lật hết được khi lớp của bảng toàn 1 bằng 0. Hiệu hai cách chọn cùng khối cho hai ô ngoài đường chéo chính có lớp bằng nhau.',
  'Vì vậy lớp đơn vị của ô chỉ phụ thuộc i+j, gọi là eₛ. Mỗi lượt cho eₛ+eₛ₊₁+eₛ₊₂=0, nên eₛ₊₃=eₛ. Các đẳng thức có đủ cho mọi đường chéo liên tiếp vì m,n>1.',
  'Mọi dải bề rộng 3 có lớp 0. Nếu cả hai chiều dư 1 hoặc 2, gán tuần hoàn ba vectơ (1,0),(0,1),(1,1) theo i+j. Mọi lượt có tổng 0, còn hình chữ nhật dư có tổng khác 0. Vậy lớp bảng toàn 1 bằng 0 đúng khi có một chiều chia hết cho 3.'),
 [['Hàng m',2,9,3],['Cột n',2,9,5],(g,m,n,progress)=>{
   const steps=flips(m,n),bits=series(m*n,()=>0);
   const count=Math.round(steps.length*progress/100);
   for(const move of steps.slice(0,count))for(const i of move)bits[i]^=1;
   const current=steps[count-1]??[];
   for(let i=0;i<m;i++)for(let j=0;j<n;j++){
    const pos=i*n+j,at=new V(j,-i);
    const color=steps.length?(bits[pos]?green:blue):[blue,amber,pink][(i+j)%3];
    g.circle(at,.39,color);g.point(at,'',color,bits[pos]?1.65:.6);
    if(current.includes(pos))g.circle(at,.47,amber);
   }
   if(!steps.length)return ['Không thể lật hết','Ba màu có số lượng khác nhau về tính chẵn lẻ. Mỗi lượt đổi đúng một ô mỗi màu.'];
   const done=count===steps.length;
   return [done?'Lật hết sau '+count+' lượt':'Lượt '+count+' / '+steps.length+' · '+bits.reduce((a,b)=>a+b,0)+' ô ngửa',
      'Tua từ 0 đến 100%. Viền vàng đánh dấu ba ô vừa lật. Xanh lục là ngửa, xanh dương là sấp.'];
 }],['Tua lời giải (%)',0,100,100]);

export function pentagon(r:number,t:number){
 const A=new V(1),C=new V(r*Math.cos(t),r*Math.sin(t)),D=C.clone().negate();
 const reflect=(p:V3)=>foot(A,O,A.clone().add(p)).multiplyScalar(2).sub(A);
 const B=reflect(C),E=reflect(D),M=mix(B,E),h=(1-r*r)/2;
 const center=new V(h,-h*C.x/C.y);
 return {A,B,C,D,E,M,center};
}
type V3=InstanceType<typeof V>;
shortlist('Shortlist 2023 · G1 · Hai tâm và trung điểm','M=(B+E)/2\\implies A,O,M\\text{ thẳng hàng}',
 'Ngũ giác lồi ABCDE có góc ABC và AED vuông. Trung điểm I của CD là tâm ngoại tiếp ABE. Gọi O là tâm ngoại tiếp ACD. Chứng minh AO qua trung điểm M của BE.',
 path('Phản xạ trong mặt phẳng phức',
  'Chọn I=0 và A=1. Đặt C=c, D=−c. B nằm trên đường tròn đơn vị và đường tròn đường kính AC. Dây chung AB vuông góc đường nối tâm nên B là ảnh của 1 qua đường có hướng 1+c. Tương tự với E theo 1−c.',
  'Đặt z là liên hợp của c. Công thức đối xứng cho b=(1+c)/(1+z), e=(1−c)/(1−z). Vậy m=(1−cz)/(1−z²).',
  'Do OC=OD, OI vuông góc CD. Do OA=OC, phần thực của o là (1−cz)/2. Giải được o=(1−cz)c/(c−z). Mẫu khác 0 vì A,C,D không thẳng hàng.',
  'Rút gọn (m−1)/(o−1)=−(c−z)²/[(1−c²)(1−z²)] là số thực. Suy ra A,O,M thẳng hàng.'),
 path('Tọa độ thực và tích vô hướng',
  'Chọn I=(0,0), A=(1,0), C=(u,v), D=(−u,−v). Đặt s=u²+v² và K=1+s+2u, L=1+s−2u. Ta có v≠0 và KL>0.',
  'Từ AB vuông góc BC và |B|=1 suy ra B·(A+C)=1+u. Đường này qua A. Hình chiếu của I lên dây AB là (1+u)(A+C)/K nên B=2(1+u)(A+C)/K−A. Tương tự E=2(1−u)(A−C)/L−A.',
  'Lấy trung bình hai điểm rồi trừ A cho M−A=(−2v²(1+s),−2uv(1−s))/(KL).',
  'Từ O·C=0 và 2O·A=1−s được O−A= (−(1+s)/2,−u(1−s)/(2v)). Vậy M−A bằng 4v²/(KL) lần O−A.'),
 [['Nửa CD / IA',.35,.8,.6,.05],['Góc AIC (°)',75,105,85,1],(g,r,t)=>{
  const {A,B,C,D,E,M,center}=pentagon(r,t*Math.PI/180);
  g.circle(O,1);g.circle(center,A.distanceTo(center),green);g.polygon([A,B,C,D,E],'ABCDE');
  g.edge(C,D,blue);g.edge(B,E,pink);g.edge(A,mix(A,center,1.35),amber);
  g.point(O,'I');g.point(M,'M');g.point(center,'O',green);
  return ['d(M, AO) = '+fmt(M.distanceTo(foot(M,A,center))),'I là trung điểm CD. M là trung điểm BE. Đổi độ dài và hướng CD để kiểm tra sự thẳng hàng.'];
 }]);
