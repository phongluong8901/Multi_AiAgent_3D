import {V,blue,pink,green,amber,O,valueText as fmt} from '../diagram';
import {range} from '../sceneKit';
import {contestUnit,type Claim} from './contestUnit';

const ref='IMO Shortlist 2023 · ';
const sign:Claim={
 name:'Shortlist 2023 · A2 · Dấu của hàm số',reference:ref+'A2',
 question:'Cho f từ ℝ vào ℝ thỏa f(x+y)f(x−y) ≥ f(x)²−f(y)² với mọi x,y. Có ít nhất một cặp cho dấu lớn nghiêm ngặt. Chứng minh f không đổi dấu.',
 tex:'(\\forall s,\\ f(s)\\ge 0)\\ \\lor\\ (\\forall s,\\ f(s)\\le 0)',
 method:'Đổi biến khả nghịch và khử hiệu hai bình phương',
 steps:[
  'Đặt s=x+y và t=x−y. Với s,t bất kỳ, lấy x=(s+t)/2 và y=(s−t)/2 nên phép đổi biến bao quát mọi cặp.',
  'Đổi chỗ x,y giữ nguyên s và thay t bằng −t. Hai vế phải đối nhau. Cộng lại cho f(s)[f(t)+f(−t)] ≥ 0.',
  'Tại cặp nghiêm ngặt, tổng cũng nghiêm ngặt. Cố định t₀ bằng hiệu x₀−y₀ của cặp này thì B=f(t₀)+f(−t₀) khác 0.',
  'Với mọi s, Bf(s) ≥ 0. Nếu B dương, mọi giá trị f không âm. Nếu B âm, mọi giá trị không dương.'
 ],
 demo:[['s',-4,4,2],['Hệ số c',-3,3,1,2],(g,s,c)=>{
  // f(u)=c(1+u²) không nhất thiết thỏa đề. Dùng hàm hằng để kiểm tra đúng giả thiết.
  g.edge(new V(-5,0),new V(5,0));g.edge(new V(0,-4),new V(0,4));
  range(g,-5,5,()=>c,c>0?green:pink);g.point(new V(s,c),'f(s)',amber);
  g.point(new V(-2,c),'f(−t)',blue);g.point(new V(2,c),'f(t)',blue);
  return ['B·f(s) = '+2*c*c,'Ví dụ f(u) = '+c+' với t = 2. Tích B·f(s) dương dù hàm có thể âm.'];
 }]
};
const reciprocal:Claim={
 name:'Shortlist 2023 · A4 · Hàm hợp và diện tích không đổi',reference:ref+'A4',
 question:'Tìm f:(0,∞)→(0,∞) sao cho x(f(x)+f(y)) ≥ (f(f(x))+y)f(y) với mọi x,y dương.',
 tex:'f(x)=c/x,\\qquad c>0',
 method:'Chặn tổng các độ giảm của dãy lặp',
 steps:[
  'Viết f² cho phép hợp f với chính nó. Đặt y=x và chia cho f(x)>0, được d(x)=x−f²(x) ≥ 0.',
  'Đặt x=f(y) và chia cho f(y). Ta có f²(y)+f(y) ≥ f³(y)+y, hay d(f(y)) ≥ d(y).',
  'Vậy u₀=y, uₖ₊₁=f(uₖ) có u₂ᵢ−u₂ᵢ₊₂ ≥ d(y) cho mọi i. Cộng m hiệu này cho y−u₂ₘ ≥ m d(y).',
  'Vì u₂ₘ dương với mọi m nên d(y)=0. Thế f²(x)=x vào đề được xf(x) ≥ yf(y). Đổi x,y cho chiều ngược lại.',
  'Suy ra xf(x)=c dương không đổi. Ngược lại f(x)=c/x thỏa f²(x)=x và hai vế của bất đẳng thức bằng nhau.'
 ],
 demo:[['x',1,6,4],['Tích c',1,8,6],(g,x,c)=>{
  range(g,1,7,t=>c/t);g.edge(O,new V(7,0));g.edge(O,new V(0,c));
  for(const [u,col] of [[x,amber],[2,green]]){
   const v=c/u;g.polygon([O,new V(u,0),new V(u,v),new V(0,v)],'',col);g.point(new V(u,v),'('+u+', '+fmt(v)+')',col);
  }
  return ['x·f(x) = 2·f(2) = '+c,'Hai hình chữ nhật có đỉnh trên cùng một hypebol. Chọn x khác 2 để tách hai hình.'];
 }]
};
export function ruler(k:number){
 return Array.from({length:2**(k+1)-1},(_,i)=>{const j=i+1;return 2**k/(j&-j);});
}
const sequence:Claim={
 name:'Shortlist 2023 · C2 · Đoạn liên tiếp có dấu',reference:ref+'C2',
 question:'Mỗi số hạng nguyên từ 1 tới 2²⁰²³. Không đoạn liên tiếp khác rỗng nào có thể gán dấu cộng trừ để được tổng 0. Độ dài tối đa là bao nhiêu?',
 tex:'L_{\\max}=2^{k+1}-1,\\quad L_{\\max}(2023)=2^{2024}-1',
 method:'Tổng tiền tố bị chặn và bậc của 2',
 steps:[
  'Đặt n=2ᵏ. Bắt đầu với S₀=0, nếu tổng hiện tại không dương thì cộng số kế tiếp, nếu dương thì trừ. Quy nạp cho mọi tổng thuộc [1−n,n] vì mỗi bước có độ lớn từ 1 đến n.',
  'Hai tổng bằng nhau tạo đoạn có tổng mang dấu bằng 0. Chỉ có 2n giá trị nguyên nên L+1 ≤ 2n.',
  'Với i từ 1 đến 2n−1 chọn aᵢ=n/2ᵛ, v là số lần 2 chia hết i liên tiếp. Các số này nguyên và thuộc [1,n].',
  'Trong mỗi đoạn chỉ có một chỉ số có v lớn nhất. Nếu có hai, giữa hai bội lẻ đó của 2ᵛ phải có một bội của 2ᵛ⁺¹.',
  'Chia tổng mang dấu cho số hạng nhỏ nhất đoạn. Duy nhất một số lẻ, còn lại đều chẵn nên tổng không bằng 0. Cận trên đạt được.'
 ],
 demo:[['Số mũ k',1,4,3],['Độ dài đoạn đầu',1,3,3],(g,k,d)=>{
  const list=ruler(k),n=2**k;let s=0,p=O;g.point(p,'0');
  list.forEach((a,j)=>{
   s+=s<=0?a:-a;const q=new V(j+1,s);
   g.edge(p,q,j<d?amber:blue,1.4);g.point(q,list.length<=15?String(s):'',green,.55);p=q;
  });
  for(const h of [1-n,n])g.edge(new V(0,h),new V(list.length,h),pink);
  return ['n = '+n+' · L = '+list.length,'Đường gấp khúc biểu diễn tổng tiền tố. '+d+' bước đầu màu vàng. Hai đường hồng giới hạn 2n mức nguyên.'];
 }]
};
export function countFactor(n:number,p:number){
 let r=0;for(let q=Math.floor(n/p);q>0;q=Math.floor(q/p))r+=q;
 return r;
}
const factorial:Claim={
 name:'Shortlist 2023 · N3 · So sánh số mũ của 9 và 10 trong n!',reference:ref+'N3',
 question:'Eₖ(n) là số mũ nguyên lớn nhất r sao cho n! chia hết cho kʳ. Chứng minh mỗi chiều so sánh nghiêm ngặt giữa E₉ và E₁₀ xảy ra vô hạn lần.',
 tex:'E_{10}=\\frac{n-s_5(n)}4,\\qquad E_9=\\left\\lfloor\\frac{n-s_3(n)}4\\right\\rfloor',
 method:'Tổng chữ số trong hai cơ số',
 steps:[
  'Với p nguyên tố, đếm bội của p, rồi bội của p² và tiếp tục cho vₚ(n!)=Σ⌊n/pʲ⌋ với j≥1. Mỗi chữ số d ở vị trí pⁱ đóng góp d(1+p+⋯+pⁱ⁻¹), nên tổng bằng (n−sₚ(n))/(p−1), sₚ là tổng chữ số cơ số p.',
  'Số thừa số 2 không ít hơn số thừa số 5 do so sánh từng số hạng của tổng. Do đó E₁₀=v₅, còn E₉=⌊v₃/2⌋.',
  'Chọn n=5²ʰ⁺¹ với h nguyên không âm. Ta có s₅=1 và n dư 2 khi chia 3, nên chữ số cuối cơ số 3 là 2. Do đó E₉ ≤ (n−2)/4 < E₁₀.',
  'Chọn m=3⁴ʰ⁺². Khi đó m dư 1 khi chia 4 và dư 4 khi chia 5. Vậy E₉=(m−1)/4 vì s₃=1, còn E₁₀ ≤ (m−4)/4 do s₅≥4. Hai họ đều tăng vô hạn.'
 ],
 demo:[['Mốc n',5,80,25],['Bán kính quan sát',3,12,7],(g,n,r)=>{
  const a=Math.max(1,n-r),b=n+r;g.edge(new V(a,0),new V(b,0));
  const diff=(j:number)=>countFactor(j,5)-Math.floor(countFactor(j,3)/2);
  for(let j=a;j<=b;j++){const v=diff(j);g.point(new V(j,v),j===n?'n='+j:'',j===n?amber:v>0?green:v<0?pink:blue);}
  return ['E₁₀ − E₉ = '+diff(n),'Xanh lục khi 10 thắng, hồng khi 9 thắng. Thử hai mốc n = 5 và 9.'];
 }]
};
const divisors:Claim={
 name:'Shortlist 2023 · N5 · Dãy tăng và ngưỡng chia hết',reference:ref+'N5',
 question:'Dãy số nguyên dương tăng nghiêm ngặt có aₖ₊₁ là ước của 2(a₁+⋯+aₖ). Vô hạn số nguyên tố khác nhau xuất hiện trong phân tích các số hạng. Chứng minh mọi số nguyên dương đều là ước của một số hạng.',
 tex:'b_k=2\\sum_{i<k}a_i/a_k,\\qquad b_{k+1}a_{k+1}=(b_k+2)a_k',
 method:'Lần đầu vượt ngưỡng nguyên',
 steps:[
  'Với k≥2, bₖ là số nguyên dương. Tách số hạng cuối trong tổng cho bₖ₊₁aₖ₊₁=(bₖ+2)aₖ. Dãy a tăng nên bₖ₊₁ < bₖ+2, tức bₖ₊₁ ≤ bₖ+1.',
  'Nếu mọi bₖ ≤ M, mỗi thừa số nguyên tố mới của aₖ₊₁ buộc phải chia bₖ+2 nên không quá M+2. Cùng các thừa số của hai số đầu ta chỉ có hữu hạn số nguyên tố, trái giả thiết.',
  'Chọn một bội N của n lớn hơn b₂. Ở lần đầu bₖ₊₁ đạt hoặc vượt N, tính nguyên và giới hạn bước tăng cho bₖ=N−1 và bₖ₊₁=N.',
  'Khi đó Naₖ₊₁=(N+1)aₖ. Do N và N+1 nguyên tố cùng nhau nên N chia aₖ, kéo theo n chia aₖ.'
 ],
 demo:[['Ngưỡng N',2,12,5],['Hệ số dãy c',1,4,2],(g,n,c)=>{
  for(let j=1;j<=n+2;j++){
   const p=new V(j,c*j),q=new V(j,j-1);
   if(j>1){g.edge(new V(j-1,c*(j-1)),p);g.edge(new V(j-1,j-2),q,green);}
   g.point(q,j===n+1?'b=N':'',green);g.point(p,j===n?'a='+n*c:'',j===n?amber:blue);
  }
  return ['aₙ = '+n*c+' · bₙ₊₁ = '+n,'Ví dụ aₖ=ck và bₖ=k−1. Bước xanh lục chạm ngưỡng ngay sau số hạng vàng.'];
 }]
};
export const shortlistMore=contestUnit('contest-shortlist-2023',12,'Shortlist 2023 · A2, A4, C2, N3 và N5',false,sign,reciprocal,sequence,factorial,divisors);
