import {V,blue,green,pink,amber} from '../diagram';

import {contestUnit,type Claim} from './contestUnit';

const floor:Claim={
 name:'IMO 2024 · P1 · Tổng phần nguyên',reference:'IMO 2024 · P1',
 question:'Tìm mọi α thực để tổng các phần nguyên của jα từ j=1 tới n chia hết cho n với mọi n nguyên dương.',
 tex:'\\alpha\\in 2\\mathbb Z',method:'Quy nạp theo phần nguyên đầu tiên',
 steps:['Viết α=2m+t với m nguyên, 0≤t<2. Phần đóng góp của 2m là mn(n+1), luôn chia hết cho n.',
 'Nếu 0≤t<1, chứng minh ⌊nt⌋=0 với mọi n. Cơ sở rõ. Nếu mọi số hạng trước bằng 0 thì (n−1)t<1 nên nt<2, phần nguyên chỉ là 0 hoặc 1. Để chia hết cho n≥2 phải là 0. Suy ra t=0.',
 'Nếu 1≤t<2, đặt u=2−t thuộc (0,1]. Tổng các ⌈ju⌉ cũng chia hết cho n vì ⌊jt⌋=2j−⌈ju⌉.',
 'Quy nạp ⌈nu⌉=1. Đúng ở n=1. Từ (n−1)u≤1 suy ra nu≤2, nên tổng chỉ là n hoặc n+1. Chia hết cho n≥2 buộc tổng bằng n. Điều này cho u≤1/n với mọi n, trái u>0.',
 'Ngược lại mọi α=2m đều thỏa do phép tính đầu.'],
 demo:[['10α',-30,30,15],['n',2,18,8],(g,a,n)=>{
  let s=0;
  for(let j=1;j<=n;j++){s+=Math.floor(j*a/10);const r=(s%j+j)%j;g.point(new V(j,r),String(j),r?pink:green);}
  return ['Sₙ = '+s+' · dư '+((s%n+n)%n),'Mỗi điểm biểu diễn phần dư của tổng tiền tố theo độ dài. Nghiệm thật phải luôn ở mức 0.'];
 }]
};
export const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
const common:Claim={
 name:'IMO 2024 · P2 · Ước chung ổn định',reference:'IMO 2024 · P2',
 question:'Tìm a,b nguyên dương để ƯCLN(aⁿ+b,bⁿ+a) bằng một hằng số g cho mọi n nguyên đủ lớn.',
 tex:'(a,b)=(1,1),\\quad g=2',method:'Xét hai số mũ liên tiếp theo môđun ab+1',
 steps:['Đặt M=ab+1. Cả a và b đều nguyên tố cùng nhau với M. Theo định lý Euler có thể chọn tùy ý lớn số k là bội của φ(M), khi đó aᵏ và bᵏ đều đồng dư 1 theo M.',
 'Vì ab ≡ −1, aᵏ⁻¹ ≡ −b và bᵏ⁻¹ ≡ −a. Lấy k−1 đủ lớn cho M chia g.',
 'Ở số mũ k, g vẫn là ước chung nên M chia 1+b và 1+a. Suy ra ab≤a và ab≤b, buộc cả hai bằng 1. Thế lại cho g=2.'],
 demo:[['a',1,6,2],['b',1,6,3],(g,a,b)=>{
  const ds=Array.from({length:12},(_,j)=>gcd(a**(j+1)+b,b**(j+1)+a));
  ds.forEach((v,j)=>g.point(new V(j,Math.log2(v)),String(v),v%(a*b+1)===0?amber:blue));
  return ['M = '+(a*b+1),'ƯCLN cho các số mũ từ 1 đến 12, độ cao theo log₂. Vàng là bội của M.'];
 }]
};
const sunny:Claim={
 name:'IMO 2025 · P1 · Phủ lưới tam giác',reference:'IMO 2025 · P1',
 question:'Với n≥3, dùng n đường thẳng phân biệt phủ các điểm nguyên dương (a,b) có a+b≤n+1. Có thể có bao nhiêu đường không song song với cả ba hướng ngang, dọc và x+y=0?',
 tex:'k\\in\\{0,1,3\\}',method:'Bóc các cạnh biên',
 steps:['Trên ba cạnh ngoài có 3n−3 điểm lưới phân biệt. Một đường không chứa cạnh chỉ chạm biên ở nhiều nhất hai điểm. Khi n>3 thì 3n−3>2n nên phải có một đường chứa cạnh.',
 'Bỏ cạnh và các điểm trên nó, tịnh tiến nếu cần. Lưới còn lại có kích thước n−1 và được phủ bởi n−1 đường. Số đường khác ba hướng không đổi.',
 'Ở n=3, nếu có cạnh thì còn ba đỉnh của lưới cỡ 2. Trong hai đường phủ ba điểm phải có một đường qua hai đỉnh nên theo hướng cạnh. Do đó k≤1.',
 'Nếu không có cạnh, mỗi đường phải phủ đúng hai trong sáu điểm biên. Hai đỉnh cùng thuộc một cạnh, hai trung điểm nối nhau cũng song song cạnh. Mỗi đỉnh cần ghép với trung điểm đối diện vì hai trung điểm kề đều tạo cạnh. Ba đường trung tuyến cho k=3.',
 'Có k=0 bằng các hàng ngang. Có k=1 bằng n−1 hàng dưới và một đường dốc 1 qua điểm trên cùng. Có k=3 bằng giữ lưới cỡ 3 với ba trung tuyến và thêm các đường chứa cạnh để mở rộng.'],
 demo:[['Cỡ n',3,9,6],['Phương án 0, 1 hoặc 2',0,2,2],(g,n,m)=>{
  for(let y=1;y<=n;y++)for(let x=1;x<=n+1-y;x++)g.point(new V(x,y),'',blue);
  for(let j=1;j<=n-[0,1,3][m];j++)g.edge(new V(.5,j),new V(n+1.5-j,j),green);
  if(m===1)g.edge(new V(.5,n-.5),new V(1.5,n+.5),pink);
  if(m===2){
   const pts=[new V(1,n-2),new V(3,n-2),new V(1,n)];
   pts.forEach((p,j)=>g.edge(p,pts[(j+1)%3].clone().lerp(pts[(j+2)%3],.5),pink,2));
  }
  return ['k = '+[0,1,3][m],'Đường xanh lục theo cạnh, đường hồng khác cả ba hướng.'];
 }]
};
export const imoNext=contestUnit('contest-imo-24-25',12,'IMO 2024 · P1, P2 và IMO 2025 · P1',false,floor,common,sunny);
