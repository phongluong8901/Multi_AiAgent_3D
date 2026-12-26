import { Diagram,V,O,seq,polar,tau,blue,green,amber,pink,purple,valueText as fmt } from './diagram';

export function prime(n:number){
  if(n<2)return false;
  for(let k=2;k*k<=n;k++)if(n%k===0)return false;
  return true;
}
export function primitive(b:number,n:number){
  let z=b**n-1;
  const ps:number[]=[];
  for(let k=2;k<=z;k++){
    if(z%k)continue;
    let fresh=true;
    for(let j=1;j<n;j++)if((b**j-1)%k===0)fresh=false;
    if(fresh)ps.push(k);
    while(z%k===0)z/=k;
  }
  return ps;
}
// Hiệu hai nhãn đỉnh quyết định màu. Cách dựng 16 đỉnh dùng năm vectơ có tổng 0.
export function ramseyColor(n:number,a:number,b:number){
  const d=Math.abs(a-b);
  if(n===5)return Number(d===1||d===4);
  if(n===8)return Number(d===1||d===4||d===7);
  if(n===17)return Number([1,2,4,8,9,13,15,16].includes(d));
  const e=[1,2,4,8,15],s=a^b;
  return e.includes(s)?0:e.some((v,j)=>(v^e[(j+1)%5])===s)?1:2;
}

export function counting(g:Diagram,i:number,x:number,y:number,v:number):string|undefined{
  const has=(...ids:number[])=>ids.includes(i);
  if(i===677){
    const n=[5,8,17,16][x-1],pts=seq(n,k=>polar(3,k*tau/n));
    pts.forEach((p,a)=>{
      g.point(p,a===0?'0':'',a===0?amber:blue,.86);
      for(let b=0;b<a;b++){
        const c=ramseyColor(n,a,b);
        if(!y||c+1===y||(y===3&&n!==16))g.path([p,pts[b]],[blue,pink,green][c],.82);
      }
    });
    if(y===3&&n!==16)return 'Cách tô này chỉ có hai màu. Đang hiện cả hai. Chọn cách tô 4 để xem màu thứ ba.';
    return ['Không có tam giác đơn sắc.','Không có tam giác hồng hay bộ bốn xanh lam.','Không có bộ bốn đơn sắc.','Không có tam giác đơn sắc trong ba màu.'][x-1];
  }
  if(i===676){
    for(let n=2;n<=8;n++){
      const p=new V(n,0);g.point(p,String(n),n===y?amber:blue);
      const ps=primitive(x,n);
      if(!ps.length)g.point(new V(n,1),'∅',pink);
      ps.forEach((q,j)=>{const M=new V(n,1+j);g.edge(p,M,green,.48);g.point(M,String(q),n===y?amber:green);});
    }
    return 'Hàng dưới là số mũ. Phía trên là các ước nguyên tố xuất hiện lần đầu trong aⁿ − 1. ∅ là ngoại lệ.';
  }
  if(has(595,596,597)){
    if(i===597){
      const n=10*x;
      let count=0;
      const pts=[O];
      for(let j=1;j<=120;j++){
        pts.push(new V(j/10,count/4));
        if(prime(j))count++;
        pts.push(new V(j/10,count/4));
        if(j===n){g.point(pts[pts.length-1],'π('+n+')',green);g.point(new V(j/10,j/Math.log(j)/4),'Ước lượng');}
      }
      g.path(pts,green);g.path(seq(118,j=>new V((j+3)/10,(j+3)/Math.log(j+3)/4)),amber);
      g.edge(O,new V(12,0));return 'Đường bậc thang đếm số nguyên tố. Đường cam là t/ln t. Tỉ số tiến về 1 khi t tăng vô hạn.';
    }
    const n=i===595?x-1:y;
    for(let j=1;j<=n;j++){
      const z=i===595?x+j:1+j*x;
      g.point(new V(j,0),String(z),prime(z)?green:purple);
    }
    return 'Các điểm xanh ngọc là số nguyên tố trong dãy.';
  }
  if(has(4,5,6,7,401)){
    for(let a=0;a<=x;a++)for(let b=0;b<=y;b++){
      const p=new V(a,b);
      if(a)g.edge(new V(a-1,b),p,blue,.64);
      if(b)g.edge(new V(a,b-1),p,green,.64);
      g.point(p,String(2**a*3**b),a===x&&b===y?amber:blue);
    }
    return 'Mỗi nút là một ước. Sang phải nhân 2, đi lên nhân 3.';
  }
  if(has(10,11,12,13,14,40,80)){
    const a=i===14?2**x:x,b=i===14?2**y:y;
    let u=a,w=b;while(w)[u,w]=[w,u%w];
    for(const [n,j] of [[a,1],[b,0]]){
      g.edge(new V(0,j),new V(n,j),j?blue:green,1.8);
      for(let k=0;k<=n;k+=u)g.point(new V(k,j),k===n?String(n):'',amber,.85);
    }
    return 'Mỗi đoạn nhỏ dài ƯCLN = '+u+'. Hai hàng có '+a/u+' và '+b/u+' đoạn.'+(i===12?' '+a+' × '+v+' + '+b+' × '+((u-a*v)/b)+' = '+u+'.':'');
  }
  if(has(15,22,23,24,25,26,27,228,229,393,395,398,547,552,569,570,571,572,580,584,621)){
    const n=has(25,26)?[0,2,3,5,7][y]:has(27,395,547,552)?7:has(228,229)?15:i===393?2*y+1:i===398?8:has(569,571,572)?25:i===621?9:has(580,584)?y+1:5;
    g.circle(O,3);g.point(O,'O');
    for(let j=0;j<n;j++){
      const P=polar(3,Math.PI/2-tau*j/n);
      if(j===v)g.edge(O,P,amber,1.45);
      g.point(P,String(j),j===v?amber:blue);
    }
    return 'Vòng số dư modulo '+n+'. Mỗi vòng đủ '+n+' bước đưa ta về 0.';
  }
  if(has(16,17,18,20,216,289,291,292,475,476)){
    const triple=has(17,292,476),b=has(16,18)?3:triple?x:y;
    const common=i===17||i===475?2:i===20?4:has(16,18)?y:i===291?0:1;
    g.circle(new V(-1,0),2,blue);g.circle(new V(1,0),2,green);
    g.point(new V(-2,-.3),'A · '+x,blue);g.point(new V(2,-.3),'B · '+b,green);
    if(triple){
      g.circle(new V(0,1.6),2,purple);g.point(new V(0,2.65),'C · '+x,purple);
      for(const [j,p] of [new V(0,-.9),new V(-1.12,1.27),new V(1.12,1.27)].entries())g.point(p,['AB','AC','BC'][j]+' · '+y);
    }
    if(i!==291)g.point(new V(0,triple?.55:0),'Chung · '+common);
    if(has(18,216,475,476))g.point(new V(2.8,2.35),'Ngoài · '+(i===18?v:2),pink);
    return 'Mỗi nhãn đếm riêng một miền. Giao chung chỉ được tính một lần trong hợp.';
  }
  if(has(95,96,214,215,575,576,577,578,606,669,670,671,672)){
    const p=i===96?v/360:i===672?y/(x+y):v;
    for(let j=0;j<2;j++){
      const a=j?p:0,b=j?1:p;
      if(a===b)continue;
      const pts=seq(81,k=>polar(3,Math.PI/2-tau*(a+(b-a)*k/80)));
      g.face([O,...pts],j?blue:green,.68);g.path(pts,j?blue:green);
      g.point(polar(2,Math.PI/2-Math.PI*(a+b)),fmt(100*(b-a))+'%',j?blue:green);
    }
    return i===672?'Hai phần là phân phối dừng. Dòng cân bằng bằng xác suất trạng thái 1 nhân x/10.':'Phần xanh ngọc đại diện cho tỉ lệ đang xét, cả vòng là 100%.';
  }
  if(has(217,477,583,612,628)){
    const n=has(217,477)?10:x,m=has(217,477)?10:y;
    for(let a=0;a<n;a++)for(let b=0;b<m;b++){
      const col=i===628?(a+b)%2?purple:green:i===583?(!a&&!b?amber:blue):a<x&&b<y?green:blue;
      g.face([new V(a,b),new V(a+.88,b),new V(a+.88,b+.88),new V(a,b+.88)],col,.78);
    }
    return has(217,477)?'Phần giao gồm '+(x*y)+' ô trong 100 kết quả đồng khả năng.':'Đếm theo hàng và cột của bàn '+n+' × '+m+'.';
  }
  if(has(555,556,557)){
    if(i===556){g.polygon(seq(x+y,k=>polar(2,tau*k/(x+y))));return 'Chu trình chia mặt phẳng thành miền trong và miền ngoài.';}
    const m=i===555?x:2,n=i===555?y:x+y-2;
    const A=seq(m,k=>new V(-2,k-(m-1)/2)),B=seq(n,k=>new V(2,k-(n-1)/2));
    for(const p of A){g.point(p,'',green);for(const q of B)g.path([p,q],purple);}
    B.forEach(q=>g.point(q,'',amber));
    return m+' × '+n+' cạnh giữa hai nhóm, mỗi cạnh đóng góp 2 vào tổng bậc.';
  }
  if(has(579,581,582,629)){
    for(const [n,r] of [[x,0],[y,1]]){
      for(let j=0;j<n;j++)g.point(new V(j,2*r),'',r?green:blue,1.65);
      g.point(new V(-1,2*r),i===582?String(n):n.toString(2),r?green:blue);
    }
    return i===582?'Hàng dưới là số ban đầu, hàng trên là số lấy đi.':'Đọc hai số nhị phân rồi lấy XOR'+(i===581?' sau khi lấy dư mỗi số theo 3.':'.');
  }
  if(has(293,294,295,296,297,298,316,485,574,651,652,653,654,655)){
    const [a,b]=i===293?[2,6]:i===316?[0,10]:i===651?[1,3]:has(294,295,296)?[10,15]:i===652?[10,14]:i===653?[5,7]:i===655?[x,x+y]:[x,y];
    const m=has(297,298,485,654)?(a+b)/2:i===296?10+v:v;
    g.edge(new V(a,0),new V(b,0),blue,1.6);
    g.point(new V(a,0),'A · '+a,blue);g.point(new V(b,0),'B · '+b,green);
    g.point(new V(m,0),'M · '+fmt(m));g.edge(new V(m,0),new V(m,-.6),amber);
    return 'A và B là hai mốc. Vị trí M là giá trị nội suy hoặc điểm cân bằng.';
  }
  if(has(338,339,340)){
    let last=O,p=i===340?Math.exp(-x):(1-y/10)**x;
    for(let k=0;k<=(i===340?14:x);k++){
      const pt=new V(k,p*9);if(k)g.edge(last,pt,blue,.64);
      g.point(pt,(i===340?k===y:k===Math.floor((x+1)*y/10))?'k = '+k:'',blue);
      last=pt;p*=i===340?x/(k+1):(x-k)/(k+1)*y/(10-y);
    }
    return 'Mỗi điểm là xác suất nhận giá trị k. Các đoạn nối chỉ để theo dõi xu hướng.';
  }
  return undefined;
}
