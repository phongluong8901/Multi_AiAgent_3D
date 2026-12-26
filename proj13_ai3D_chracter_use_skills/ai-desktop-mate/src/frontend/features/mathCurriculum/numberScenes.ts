import {register,fixed,samples,type Axis} from './sceneKit';
import {V,O,tau,polar,seq,blue,green,pink,purple,amber} from './diagram';
import {family,dots,ring,choose,fib,series} from './sceneTools';
const n:Axis=['Chỉ số n',2,10,5],prime:Axis=['Chỉ số số nguyên tố',1,5,2],ps=[3,5,7,11,13];
family(["imo-nt-fibonacci-fermat|Công thức cộng chỉ số Fibonacci","imo-nt-fibonacci-fermat|Dãy Lucas & Công thức nhân đôi chỉ số","imo-nt-fibonacci-fermat|Đẳng thức Cassini (từ định thức ma trận Q^n)"],n,fixed,(g,x,_y,k)=>{
 const ys=series(k===1?2*x:x+1,j=>fib(j+1));samples(g,ys,x-1,1);
 if(k===2)g.edge(O,new V(1,1),purple);
 if(k===0)return ['F(n+1) = '+fib(x+1),'Ghép hai số hạng trước. Trường hợp cộng chỉ số với m = 1.'];
 if(k===1)return ['F(2n) = '+fib(2*x),'F(n) = '+fib(x)+' và L(n) = '+(fib(x-1)+fib(x+1))+'.'];
 return ['F(n−1)F(n+1) − F(n)² = '+(-1)**x,'Định thức ma trận Fibonacci luân phiên dấu sau mỗi bước.'];
});
family(["g10-alg-crt|Định lý Trung Hoa cho 2 modulo nguyên tố cùng nhau",
  "imo-nt-crt-euler-wilson|Định lý Số dư Trung Hoa (CRT)","imo-nt-crt-euler-wilson"],['Dư theo 3',0,2,2],['Dư theo 5',0,4,3],(g,x,y,k)=>{
 let z=0;
 for(let j=0;j<15;j++){const a=j%3===x,b=j%5===y;if(a&&b)z=j;
 const p=k===0?new V(j%5,-Math.floor(j/5)):k===1?new V(j%5,j%3):polar(2,j*tau/15);
 g.point(p,String(j),a&&b?amber:a?blue:b?green:purple,a&&b?1.6:.72);}
 return ['Nghiệm '+z+' modulo 15','Ô cam đồng thời có dư '+x+' theo 3 và '+y+' theo 5.'];
});
family(["g11-alg-wilson-lte|Định lý Wilson","imo-nt-crt-euler-wilson|Định lý Wilson"],prime,fixed,(g,x,_y,k)=>{
 const p=ps[x-1];let u=1;const ys=series(p-1,i=>u=u*(i+1)%p);
 if(k)samples(g,ys,p-2,1);else{const a=ring(p-1);a.forEach((v,j)=>{g.point(v,String(j+1));a.forEach((w,h)=>{if(j<h&&(j+1)*(h+1)%p===1)g.edge(v,w,green)})});}
 return ['('+p+'−1)! ≡ '+u+' mod '+p,k?'Phần dư của các tích liên tiếp.':'Ghép các cặp có tích dư 1. Còn lại 1 và −1.'];
});
function valuation(m:bigint,p:number){let z=0;while(m&&m%BigInt(p)===0n){m/=BigInt(p);z++;}return z}
family(["imo-nt-lte-orders|Bổ đề LTE cho p lẻ (Hiệu)","g11-alg-wilson-lte|Bổ đề LTE (p lẻ)",
  "imo-nt-lte-orders|Bổ đề LTE cho p lẻ (Tổng, n lẻ)","g11-alg-wilson-lte|Bổ đề LTE tổng lũy thừa lẻ",
  ["imo-nt-lte-orders|Bổ đề LTE cho p = 2 (n chẵn)",'y'],
  "trans-nt-lifting-reduction|Chuyển chia hết lũy thừa → Cộng số mũ LTE",["imo-nt-lte-orders|Bổ đề LTE cho p = 2 (4 | x - y)",'y'],"imo-nt-lte-orders",
  "trans-nt-lifting-reduction","imo-nt-hensel-lifting|Hệ quả: Liên hệ Hensel và LTE"],n,prime,(g,x,y,k)=>{
 const even=k===4||k===6,p=even?2:ps[y-1],plus=k===2||k===3,a=even?k===4?3:5:plus?p-1:p+1;
 const exp=(j:number)=>plus?2*j-1:k===4?2*j:j;
 const v=(j:number)=>valuation(BigInt(a)**BigInt(exp(j))+(plus?1n:-1n),p);
 const ys=series(10,i=>v(i+1));
 if(k===1||k===5||k===7||k===8||k===9){
   const target=k===1?x-1:k===5?0:k===7?2:k===8?4:6;
   g.point(new V(target,-1),['','n','','','','p','', 'LTE','Dư','Bậc'][k],purple);
 }
 if(k%2)samples(g,ys,x-1,1);
 else ys.forEach((h,i)=>{dots(g,h,1,i===x-1?amber:blue,i);g.point(new V(i,-1),String(exp(i)));});
 return ['v'+p+'('+a+'^'+exp(x)+(plus?' + 1':' − 1')+') = '+v(x),k===9?'Kiểm tra trực tiếp số bậc chia hết. Việc nâng nghiệm đơn cần kiểm tra thêm đạo hàm modulo p.':'Mỗi bậc biểu thị một thừa số '+p+'. Số mũ đang xét là '+exp(x)+'.'];
});
family(["g11-alg-wilson-lte|Công thức Legendre","imo-nt-lte-orders|Công thức Legendre cho v_p(n!)"],['n',8,48,22],prime,(g,x,y,k)=>{
 const p=ps[y-1],v=series(x,j=>valuation(BigInt(j+1),p));
 if(k){let s=0;samples(g,v.map(w=>s+=w),x-1,1);}
 else v.forEach((w,j)=>g.point(new V(j%8,-Math.floor(j/8)),String(j+1),w>1?amber:w?green:blue));
 return ['v'+p+'('+x+'!) = '+v.reduce((s,b)=>s+b,0),k?'Cộng dồn số lần xuất hiện của thừa số p.':'Các bội của p tô xanh ngọc, bội của p² tô cam.'];
});
family(["imo-nt-quadratic-reciprocity|Tính nhân tính của Legendre",["imo-nt-quadratic-reciprocity|Luật bổ sung 1 (Legendre của -1)",'y'],["imo-nt-quadratic-reciprocity|Luật bổ sung 2 (Legendre của 2)",'y'],["imo-nt-quadratic-reciprocity|Luật Thuận Nghịch Bậc Hai Gauss",'y'],["imo-nt-quadratic-reciprocity|Legendre của -3",'y']],prime,['Số a',1,8,3],(g,x,y,k)=>{
 const p=ps[x-1],q=ps[x%5],a=[2*y,-1,2,q,-3][k],s=new Set(series(p,j=>j*j%p)),v=(a%p+p)%p;
 ring(p).forEach((P,i)=>{g.point(P,String(i),i===v?amber:s.has(i)?green:blue);if(i*i%p===v)g.edge(P,O,green);});
 return ['('+a+' / '+p+') = '+(!v?0:s.has(v)?1:-1),'Xanh ngọc là các bình phương modulo '+p+'. '+(k===3?'Đổi vai trò hai số nguyên tố để đối chiếu dấu.':'Tia nối tới các căn của ô cam.')];
});
register("imo-nt-crt-euler-wilson|Định lý Lucas (Tổ hợp mod p)",['n',6,15,9],['k',1,5,3],(g,x,y)=>{
 const p=3;for(let i=0;i<=x;i++)for(let j=0;j<=i;j++)g.point(new V(j-i/2,-i),i===x&&j===y?String(choose(x,y)%p):'',[blue,green,purple][choose(i,j)%p],.7);
 return ['C(n,k) mod 3 = '+choose(x,y)%3,'Đọc chữ số hệ ba của n và k. Màu tương ứng phần dư 0, 1, 2.'];
});
register("imo-nt-crt-euler-wilson|Tổng hàm Möbius",['n',1,36,12],fixed,(g,x)=>{
 let sum=0;for(let j=1;j<=x;j++)if(!(x%j)){
 let v=1,m=j;for(let p=2;p<=m;p++)if(!(m%p)){v=-v;m/=p;if(!(m%p)){v=0;break;}}
 sum+=v;g.point(new V(Math.log(j),v),String(j),v>0?green:v<0?pink:blue);}
 return ['Tổng μ(d) = '+sum,'Mỗi nhãn là một ước d của n. Tung độ lần lượt là −1, 0 hoặc 1.'];
});
family(["imo-nt-pell-vieta-jumping|Phương trình Pell chuẩn",
  "imo-nt-pell-vieta-jumping|Xuống thang vô hạn Fermat","imo-nt-pell-vieta-jumping|Phương trình Pell âm"],['Bước',1,5,2],fixed,(g,x,_y,k)=>{
 let a=k===2?1:3,b=k===2?1:2;
 const p=seq(5,()=>{const v=new V(Math.log(a),Math.log(b));[a,b]=[3*a+4*b,2*a+3*b];return v});
 if(k===1)p.reverse();g.path(p);p.forEach((v,i)=>g.point(v,String(Math.round(Math.exp(v.x)))+', '+Math.round(Math.exp(v.y)),i===x-1?amber:blue));
 return ['X² − 2Y² = '+(k===2?-1:1),k===1?'Ví dụ giảm kích thước nghiệm Pell bằng phép biến đổi ngược. Hai trục dùng logarit.':'Mỗi bước nhân với 3 + 2√2. Hai trục dùng logarit.'];
});
register("imo-nt-fibonacci-fermat|Hằng đẳng thức Brahmagupta – Fibonacci",n,prime,(g,x,y)=>{
 const P=new V(x,y),Q=new V(x-y,x+y);g.polygon([O,P,Q],'OPQ');
 return ['OQ² = '+2*(x*x+y*y),'Nhân x + iy với 1 + i. Bình phương môđun được nhân 2.'];
});
