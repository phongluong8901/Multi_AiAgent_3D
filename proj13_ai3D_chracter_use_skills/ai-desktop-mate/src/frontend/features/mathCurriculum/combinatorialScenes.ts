import {register,fixed,samples,type Axis} from './sceneKit';
import {V,O,seq,blue,green,pink,purple,amber,valueText as fmt} from './diagram';
import {family,dots,ring,choose,series} from './sceneTools';
const n:Axis=['Số phần tử',3,8,5],m:Axis=['Nhóm',2,4,3];
family(["imo-comb-extremal-double-counting","imo-comb-graph-ramsey-turan|Định lý Mantel (Không chứa K₃)",
  "trans-comb-bijection-algebra|Song ánh Bảng 0-1 ↔ Đồ thị hai phía (Hall & König)","imo-comb-graph-ramsey-turan|Định lý König (Đồ thị hai phía)",["imo-comb-graph-ramsey-turan|Bổ đề Kővári–Sós–Turán (Không chứa K_{2,2})",'y']],n,m,(g,x,y,k)=>{
 let count=0;const N=k===4?x:y;
 const A=seq(x,i=>new V(i,2)),B=seq(N,i=>new V(i,0));
 A.forEach((a,i)=>{g.point(a,'A'+i);B.forEach((b,j)=>{
 if(k===1||k===4&&(i===j||j===(i+1)%x)||k<4&&((i+j)%3!==0||i===j)){
 g.path([a,b],k===3&&i===j?amber:green,.8);count++;
 if(k===2)g.point(new V(i,-j-1),'1',green,.65);
 }else if(k===2)g.point(new V(i,-j-1),'0',purple,.65);
 });});B.forEach((p,j)=>g.point(p,'B'+j,blue));
 return ['Số cạnh = '+count,[ 'Tổng bậc mỗi phía bằng số cạnh.', 'Hai phía tạo đồ thị hai phần đầy đủ. Thử chia cân bằng để đạt chặn Mantel.', 'Mỗi ô 1 ứng với một cạnh.', 'Ghép các đỉnh cùng chỉ số. Phía ít đỉnh hơn phủ mọi cạnh.', 'Hai đỉnh cùng phía có nhiều nhất một láng giềng chung.'][k]];
});
family([["imo-comb-graph-ramsey-turan",'y'],["imo-comb-graph-ramsey-turan|Định lý Cayley (Đếm cây khung)",'y'],"imo-comb-graph-ramsey-turan|Định lý Turán (Không chứa K_{r+1})",
  "imo-comb-probabilistic-method|Chặn dưới Ramsey của Erdős",["imo-comb-graph-ramsey-turan|Định lý Ramsey cơ sở",'y']],n,m,(g,x,y,k)=>{
 const p=ring(x);let count=0;
 if(k===3)g.polygon(p.slice(0,y),'',purple);
 if(k===4)g.edge(p[0],p[1],amber,1.6);
 p.forEach((v,i)=>{g.point(v,String(i+1));for(let j=0;j<i;j++){
 if(k===1&&j!==i-1||k===2&&i%y===j%y)continue;
 g.edge(v,p[j],k===1||k===2?green:(i-j===1||i-j===x-1)?blue:pink,.7);count++;
 }});
 return [[ 'R(3,3) = 6','Số cây có nhãn = '+x**(x-2),'T('+x+', '+y+') có '+count+' cạnh','Kỳ vọng = '+fmt(choose(x,y)*2**(1-choose(y,2))),'Cạnh đơn sắc · '+count+' cạnh đã tô'][k],['Trên năm đỉnh hai màu đều tạo ngũ giác.','Hiển thị một cây đường đi trong tập cây có nhãn.','Chia theo dư chỉ số để kích thước các nhóm chênh tối đa 1.','Kỳ vọng số bộ đơn sắc khi tô độc lập hai màu. Hình là một cách tô.','Thử sáu đỉnh, tìm tam giác cùng màu.'][k]];
});
register("imo-comb-game-theory-nim",n,m,(g,x,y)=>{
 const a=[x,y,3];a.forEach((v,j)=>dots(g,v,v,[blue,green,amber][j],0,j*1.4));
 return ['Tổng Nim = '+(x^y^3),'Ba đống có '+x+', '+y+' và 3 vật. Phép XOR bằng 0 là thế thua khi cả hai chơi tối ưu, ai đi cuối thắng.'];
});
family(["imo-comb-geometry-helly-pick|Định lý Pick (Đa giác lưới nguyên)",
  "trans-comb-bijection-algebra|Chuyển bài toán hình học lưới → Định lý Pick","imo-comb-polynomial-nullstellensatz"],n,m,(g,x,y,k)=>{
 const p=k===1?[O,new V(x),new V(0,y)]:[O,new V(x),new V(x,y),new V(0,y)];
 g.polygon(p);let b=0,a=0;
 for(let i=0;i<=x;i++)for(let j=0;j<=y;j++){
 if(k===1&&i*y+j*x>x*y)continue;
 const edge=!i||!j||(k===1?i*y+j*x===x*y:i===x||j===y);
 if(edge)b++;else a++;
 g.point(new V(i,j),k===2?String(i*j):'',edge?amber:green);
 }
 return [k===2?'P(X,Y)=XY':'S = '+(a+b/2-1),k===2?'Tại (1,1), đa thức nhận giá trị 1. Bậc mỗi biến nhỏ hơn kích thước tập tương ứng.':a+' điểm trong và '+b+' điểm biên.'];
});
const cat=(i:number)=>choose(2*i,i)/(i+1);
family(["g11-alg-catalan","g11-alg-catalan|Số Catalan thứ n",
  "imo-comb-generating-invariants|Số Catalan & Phản xạ André","g11-alg-catalan|Hệ thức truy hồi Catalan",
  "imo-comb-generating-invariants|Hàm sinh thường của số Catalan",["g11-alg-catalan|Dãy 7 số Catalan đầu tiên",'x']],n,fixed,(g,x,_y,k)=>{
 if(k===3){samples(g,series(x,j=>cat(j)*cat(x-1-j)),0);return ['Tổng tích = '+cat(x),'Mỗi điểm là Cᵢ Cₙ₋₁₋ᵢ, phân chia tại lần đầu trở về 0.'];}
 if(k===4||k===5){samples(g,series(k===5?7:x+1,cat),k===5?6:x);return ['Cₙ = '+cat(k===5?6:x),k===5?'Bảy số từ C₀ tới C₆.':'Các hệ số hàm sinh C(z) = 1 + zC(z)².'];}
 const p=seq(2*x+1,i=>new V(i,k===0?Math.min(i,2*x-i):i%2));g.path(p,green);g.path([O,new V(2*x)]);
 if(k===2)g.path(seq(2*x+1,i=>new V(i,i===0?0:i%2-2)),pink);
 return ['Số đường Dyck = '+cat(x),'Đường hợp lệ không xuống dưới trục. Số đường bị loại là '+choose(2*x,x-1)+'.'];
});
register("imo-comb-generating-invariants|Hàm sinh số phân hoạch p(n)",n,fixed,(g,x)=>{
 const p=[1,...series(x,()=>0)];for(let j=1;j<=x;j++)for(let i=j;i<=x;i++)p[i]+=p[i-j];samples(g,p,x);
 return ['p('+x+') = '+p[x],'Thêm lần lượt các phần từ 1 tới n. Cho phép lặp, bỏ qua thứ tự.'];
});
family(["imo-comb-generating-invariants|Số Stirling loại 2 (Phân hoạch tập)",
  "imo-comb-generating-invariants|Định lý Sperner (Phản xích cực đại)","imo-comb-generating-invariants|Bổ đề Burnside (Đếm theo nhóm đối xứng)",
  "imo-comb-generating-invariants|Định lý Dilworth (Tập sắp thứ tự bộ phận)","trans-comb-bijection-algebra"],n,fixed,(g,x,_y,k)=>{
 const p=ring(x);p.forEach((v,i)=>{g.point(v,String(i+1),i%2?blue:amber);if(k===2)g.edge(v,p[(i+1)%x]);});
 if(k===4)g.path(p,amber);
 if(k===3)g.edge(p[0],p[1],green);
 if(k===1||k===3)samples(g,series(x+1,j=>choose(x,j)),Math.floor(x/2));
 const gcd=(a:number,b:number):number=>b?gcd(b,a%b):a;
 return [['S(n,2) = '+(2**(x-1)-1),'Độ rộng = '+choose(x,Math.floor(x/2)),'Số vòng hai màu = '+series(x,i=>2**gcd(x,i)).reduce((s,t)=>s+t)/x,'Số chuỗi tối thiểu = '+choose(x,Math.floor(x/2)),'Số tập con = '+2**x][k],['Hai màu biểu diễn hai nhóm khác rỗng, không phân biệt tên nhóm.','Tầng giữa của lưới tập con có nhiều phần tử nhất.','Lấy trung bình số cách tô cố định qua các phép quay.','Áp dụng Dilworth cho lưới tập con. Độ rộng bằng kích thước tầng giữa.','Chọn màu cam tương đương ghi bit 1 tại vị trí tương ứng.'][k]];
});
family(["g10-alg-sets-logic","g11-alg-prob-rules-adv"],n,m,(g,x,y,k)=>{
 if(!k){for(let j=1;j<=x;j++)g.point(new V(j),String(j),j>y?pink:green);return [x<=y?'Mọi phần tử ≤ '+y:'Tồn tại phần tử > '+y,'Phủ định mệnh đề với mọi bằng một phản ví dụ màu hồng.'];}
 const set=series(x+y,i=>i+1);set.forEach(i=>g.point(new V(i),String(i),i%2===0&&i>y?amber:i%2===0?blue:i>y?green:purple));
 return ['P(A ∪ B) = '+fmt(set.filter(i=>i%2===0||i>y).length/set.length),'A gồm các số chẵn, B gồm các số lớn hơn '+y+'. Phần giao màu cam chỉ tính một lần.'];
});
