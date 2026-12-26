import type * as T from 'three';
import { diagramIndex } from './diagramIndex';
import { Diagram, valueText } from './diagram';
import { planeGeometry } from './planeModels';
import { isSolid, solidModel } from './solidModels';
import { analysisModel } from './analysisModels';
import { counting, primitive } from './countingModels';
import { concept } from './conceptModels';
import { relation, sampleSpace, trace } from './relationModels';
import * as middle from './grade789Cases';
import * as year10 from './grade10Cases';
import * as year11 from './grade11Cases';
import * as year12 from './grade12Cases';
const packs=[middle,year10,year11,year12];
import type { ResolvedFormulaSim } from './formulaSimResolver';
import type { SandboxRenderResult } from '../masterMathSandbox';

type Sample=(x:number,y:number)=>number;
type Axis=[string,number,number];
export type Row=[string,Axis,Axis,string,Sample,string?];
const a:Axis=['a',1,9],b:Axis=['b',1,9],m:Axis=['m',1,5],n:Axis=['n',1,5];
const u:Axis=['x',-5,5],v:Axis=['y',-5,5],p:Axis=['Số mũ của 2',0,4],q:Axis=['Số mũ của 3',0,3];
function gcd(x:number,y:number):number {while(y)[x,y]=[y,x%y];return x;}
function factors(x:number):number[]{return Array.from({length:x},(_,i)=>i+1).filter(i=>x%i===0);}
function choose(x:number,k:number){let r=1;for(let i=1;i<=k;i++)r=r*(x-i+1)/i;return r;}
function bezout(x:number,y:number):number {
  let s=1,t=0;
  while(y){const f=Math.floor(x/y);[x,y]=[y,x%y];[s,t]=[t,s-f*t];}
  return s;
}
const count:Axis=['Số phần tử chỉ ở A',0,8],overlap:Axis=['Số phần tử chung',0,6];
const even:Axis=['Nửa số cạnh',2,6],prime:Axis=['Chỉ số p trong 2, 3, 5, 7',1,4];
const primes=[0,2,3,5,7];
// Dữ kiện của mỗi ví dụ được dùng chung cho mô hình, phép tính và bài tập.
const rows:Row[]=[
 ['Nhân & Chia cùng cơ số',m,n,'2ᵐ × 2ⁿ',(x,y)=>2**(x+y),'Viết mỗi lũy thừa thành tích các thừa số a. Khi nhân có m+n thừa số. Khi chia với a khác 0, khử từng cặp ở tử và mẫu. Nếu m nhỏ hơn n, phần còn lại ở mẫu.'],
 ['Lũy thừa của lũy thừa',m,n,'(2ᵐ)ⁿ',(x,y)=>2**(x*y),'Với m, n nguyên dương, ta có n nhóm, mỗi nhóm m thừa số bằng a. Bỏ ngoặc được mn thừa số a.'],
 ['Lũy thừa của tích',a,b,'(ab)²',(x,y)=>(x*y)**2,'Viết n thừa số ab rồi đổi thứ tự, gom các a thành một nhóm và b thành một nhóm. Với b khác 0, thay b bằng nghịch đảo của nó để có công thức thương.'],
 ['Quy ước mũ',a,['Số mũ',-4,0],'Lũy thừa của a',(x,y)=>x**y,'Với a khác 0, chia a mũ n cho chính nó được 1, nên để giữ quy tắc trừ số mũ ta đặt a mũ 0 bằng 1. Chia tiếp cho a mũ n cho ta quy ước mũ âm.'],
 ['Phân tích tiêu chuẩn',p,q,'2ᵐ × 3ⁿ',(x,y)=>2**x*3**y,'Nếu n lớn hơn 1 không nguyên tố, tách thành hai thừa số nhỏ hơn rồi lặp đến khi chỉ còn số nguyên tố. Nếu có hai phân tích, mỗi số nguyên tố bên trái phải chia một thừa số bên phải theo bổ đề Euclid. Khử từng cặp để thấy tính duy nhất, không kể thứ tự. Với 1 dùng tích rỗng.'],
 ['Hàm đếm số ước',p,q,'Số ước của 2ᵐ × 3ⁿ',(x,y)=>(x+1)*(y+1),'Trong một ước, số mũ của mỗi nguyên tố có thể nhận các giá trị từ 0 tới số mũ e trong n. Có e+1 lựa chọn độc lập. Phân tích duy nhất bảo đảm không đếm trùng, nên nhân các số lựa chọn.'],
 ['Tổng các ước',p,q,'Tổng ước của 2ᵐ × 3ⁿ',(x,y)=>(2**(x+1)-1)*(3**(y+1)-1)/2,'Với mỗi nguyên tố p, lập tổng 1+p+…+pᵉ. Khai triển tích các tổng cho mỗi ước đúng một lần. Nhân từng tổng với p−1 và khử các hạng giữa để được p mũ (e+1) trừ 1.'],
 ['Điều kiện số chính phương',p,q,'Số ước lẻ thì 2ᵐ × 3ⁿ là chính phương. Số ước',(x,y)=>(x+1)*(y+1),'Bình phương nhân đôi từng số mũ nguyên tố. Đảo lại, nếu mọi số mũ chẵn, chia đôi chúng để dựng căn nguyên. Tích các số e+1 lẻ khi và chỉ khi từng e chẵn.'],
 ['Tích tất cả các ước',['n',1,12],['Hệ số k',1,3],'Tích ước dương của kn',(x,y)=>factors(x*y).reduce((r,d)=>r*d,1),'Phép ghép d với n/d hoán vị tập các ước. Nhân cả hai danh sách theo cặp được n lũy thừa số ước, cũng bằng bình phương tích cần tìm. Lấy căn dương.'],
 ['Kiểm tra số nguyên tố',['Chục',0,9],['Đơn vị',2,9],'Số ước từ 2 đến căn bậc hai của số đã ghép',(x,y)=>factors(10*x+y).filter(d=>d>1&&d*d<=10*x+y).length,'Gọi n=ab với 1<a≤b. Khi đó a²≤n và a có ít nhất một ước nguyên tố p≤a. Vì thế nếu không có ước nguyên tố nào đến căn bậc hai của n thì n>1 là số nguyên tố.'],
 ['Thuật toán Euclid',a,b,'ƯCLN(a,b)',gcd,'Viết a=bq+r. Mọi ước chung của a,b đều chia r=a−bq. Đảo lại, ước chung của b,r chia a. Số dư giảm cho tới 0, khi đó ước chung lớn nhất bằng trị tuyệt đối của số còn lại.'],
 ['Tích ƯCLN',a,b,'ƯCLN × BCNN',(x,y)=>gcd(x,y)*(x*y/gcd(x,y)),'Với mỗi nguyên tố, tổng số mũ nhỏ nhất và lớn nhất bằng tổng hai số mũ ban đầu. Nhân các lũy thừa cho tích trị tuyệt đối của hai số. Nếu một số bằng 0 thì cả hai vế bằng 0 theo quy ước BCNN.'],
 ['Đẳng thức Bézout',a,b,'Một hệ số x sao cho ax + by = ƯCLN',bezout,'Trong thuật toán Euclid, a và b ban đầu có hệ số (1,0) và (0,1). Mỗi số dư là hiệu của số trước với một bội nguyên của số sau nên vẫn là tổ hợp nguyên. Số dư khác 0 cuối cùng là ƯCLN.'],
 ['Hai số nguyên tố cùng nhau',a,b,'BCNN(a,b) bằng ab khi ƯCLN là 1. BCNN',(x,y)=>x*y/gcd(x,y),'Thay ƯCLN bằng 1 trong hệ thức tích ƯCLN và BCNN bằng trị tuyệt đối tích hai số. Chia cho 1 cho kết quả cần tìm.'],
 ['ƯCLN theo phân tích',p,['Số mũ của 2 ở số sau',0,5],'ƯCLN của hai lũy thừa cơ số 2',(x,y)=>2**Math.min(x,y),'Số mũ của một nguyên tố trong ước chung phải không lớn hơn cả hai số mũ ban đầu. Chọn giá trị nhỏ hơn để được ước chung lớn nhất. Với bội chung chọn giá trị lớn hơn để được bội dương nhỏ nhất.'],
 ['Bổ đề Euclid',a,b,'Số dư của ab khi chia cho 5',(x,y)=>x*y%5,'Nếu a và b nguyên tố cùng nhau, viết ax+by=1 theo Bézout. Nhân với c, cả acx và bcy chia hết cho a khi a chia bc, nên a chia c. Áp dụng cho số nguyên tố p và thừa số không chia hết cho p để được mệnh đề đầu.'],
 ['Bù trừ 2',count,overlap,'Số phần tử hợp, chỉ ở B có 3',(x,y)=>x+3+y,'Cộng hai lực lượng đếm mỗi phần tử chung hai lần. Trừ lực lượng giao một lần thì mỗi phần tử của hợp được đếm đúng một lần.'],
 ['Bù trừ 3',['Mỗi vùng chỉ một tập',0,6],['Mỗi vùng đúng hai tập',0,5],'Số phần tử hợp, giao cả ba có 2',(x,y)=>3*x+3*y+2,'Một phần tử nằm trong một, hai hoặc ba tập được tính lần lượt 1, 2−1 hoặc 3−3+1 lần sau khi cộng các tập, trừ các giao đôi rồi cộng giao ba. Các số này đều bằng 1.'],
 ['Luật De Morgan',count,overlap,'Ngoài cả A và B, vũ trụ 20 và chỉ ở B có 3',(x,y)=>20-x-y-3,'Không thuộc hợp nghĩa là đồng thời không thuộc A và không thuộc B. Không thuộc giao nghĩa là ít nhất một trong hai điều kiện thuộc tập bị sai. Đây chính là hai đẳng thức phần bù.'],
 ['Nguyên lý Bù-Trừ',['Số tập chứa phần tử',1,7],['Số bậc lấy đến',1,7],'Hệ số đếm sau khi bù trừ tới bậc đã chọn',(x,y)=>Array.from({length:Math.min(x,y)},(_,i)=>choose(x,i+1)*(-1)**i).reduce((s,t)=>s+t,0),'Một phần tử thuộc r tập có mặt trong C(r,k) giao bậc k. Khai triển (1−1) mũ r cho thấy tổng luân phiên từ k=1 đến r bắt đầu bằng dấu cộng bằng 1 với r≥1. Phần tử ngoài hợp không được tính.'],
 ['Số phần tử chỉ thuộc',count,['Chỉ ở B',0,8],'Số phần tử thuộc đúng một tập, giao có 4',(x,y)=>(x+4)+(y+4)-8,'Cộng số phần tử hai tập đếm phần chung hai lần. Bỏ cả hai lượt đếm ấy để chỉ còn các phần tử thuộc đúng một tập.'],
 ['Ứng dụng: Công thức hoán',['n',1,8],['Bậc bù trừ',1,8],'Tổng bù trừ, đủ bậc n cho Dₙ',(x,y)=>{let s=0,f=1;for(let i=1;i<=x;i++)f*=i;for(let k=0;k<=Math.min(x,y);k++){if(k)f/=k;s+=(-1)**k*f;}return s;},'Chọn k vị trí cố định có C(n,k) cách, còn lại hoán vị được (n−k)! cách. Dùng nguyên lý bù trừ để loại mọi vị trí cố định. Tích hai số cách bằng n!/k!, rút n! ra ngoài. Tổng trong ngoặc hội tụ về 1/e theo khai triển hàm mũ.'],
 ['Phép toán đồng dư',a,b,'Số dư khi chia (a+5)(b+5) cho 5',(x,y)=>(x+5)*(y+5)%5,'Hai cặp đồng dư có hiệu là bội của m. Cộng hoặc trừ các hiệu vẫn được bội của m. Với tích, viết ac−bd=(a−b)c+b(c−d), cả hai hạng đều chia hết cho m.'],
 ['Tính chất cộng, trừ, nhân đồng dư',a,b,'Số dư của a + b + 10 khi chia cho 5',(x,y)=>(x+y+10)%5,'Tổng và hiệu của a−b với c−d đều chia hết cho m. Hiệu hai tích ac−bd bằng c(a−b)+b(c−d) nên cũng chia hết cho m.'],
 ['Lũy thừa đồng dư',a,n,'Số dư của (a+5)ⁿ khi chia cho 5',(x,y)=>(x+5)**y%5,'Nhân từng vế của quan hệ đồng dư với chính nó k lần bằng quy tắc nhân đồng dư. Với k=0, hai vế đều là 1 khi lũy thừa xác định.'],
 ['Định lý nhỏ Fermat',a,prime,'Số dư của a mũ (p−1) chia p khi p không chia a',(x,y)=>x**(primes[y]-1)%primes[y]],
 ['Dạng không cần điều kiện',a,prime,'Số dư của aᵖ − a chia p',(x,y)=>(x**primes[y]-x)%primes[y]],
 ['Nghịch đảo modulo',['a',1,6],['Bội cộng thêm của 7',0,4],'Nghịch đảo của a + 7k theo môđun 7',(x,y)=>(x+7*y)**5%7],
 ['Đường trung bình hình thang',a,b,'Độ dài đường trung bình',(x,y)=>(x+y)/2],
 ['Diện tích hình thang qua',a,b,'Diện tích với chiều cao bằng 3',(x,y)=>3*(x+y)/2],
 ['Chu vi hình thang cân',a,['Chiều cao',1,8],'Chu vi khi đáy lớn dài hơn đáy nhỏ a đúng 4',(x,y)=>2*x+4+2*Math.hypot(2,y)],
 ['Đoạn nối trung điểm hai đường',a,b,'Khoảng cách hai trung điểm đường chéo',(x,y)=>Math.abs(x-y)/2],
 ['Đường chéo lớn',a,['1 ngắn, 2 dài',1,2],'Đường chéo lục giác đều',(x,y)=>x*(y===1?Math.sqrt(3):2),'Nối tâm với các đỉnh, được sáu tam giác đều cạnh a. Đường chéo lớn là đường kính nên dài 2a. Đường chéo ngắn bằng hai đường cao tam giác đều, mỗi đường cao bằng căn của a²−(a/2)².'],
 ['Quy tắc cộng hai số',a,b,'(−a) + b',(x,y)=>y-x,'Đổi chỗ hai số hạng, cộng số đối của a chính là trừ a. Tổng hai số đối cộng với a+b được 0 nên bằng số đối của a+b.'],
 ['Quy tắc dấu ngoặc',a,b,'−(a + b − 3)',(x,y)=>-(x+y-3),'Nhân từng hạng tử trong ngoặc với −1 theo tính phân phối. Trong a+b=c, trừ b ở cả hai vế cho a=c−b. Cộng lại b cho chiều ngược.'],
 ['Quy tắc nhân chia dấu',u,v,'Tích xy',(x,y)=>x*y,'Vì ab+(−a)b=0 nên (−a)b đối với ab. Áp dụng hai lần được (−a)(−b)=ab. Quy tắc chia suy ra từ phép nhân ngược với số chia khác 0.'],
 ['Tính chất cơ bản của |x|',u,v,'|xy|',(x,y)=>Math.abs(x*y),'Khoảng cách đến 0 không âm và không đổi khi lấy số đối. Bình phương khoảng cách bằng x². Hai số không âm |xy| và |x||y| có cùng bình phương x²y² nên bằng nhau.'],
 ['Giải PT & BPT',u,['a',0,5],'|x| − a, giá trị không dương tương ứng |x| ≤ a',(x,y)=>Math.abs(x)-y,'Với a≥0, khoảng cách đến 0 không quá a nghĩa là x nằm trong đoạn từ −a đến a. Khoảng cách ít nhất a nghĩa là x nằm ngoài khoảng mở đó. Hai đầu mút cho dấu bằng.'],
 ['Bất đẳng thức tam giác trị',u,v,'|x| + |y| − |x + y|',(x,y)=>Math.abs(x)+Math.abs(y)-Math.abs(x+y)],
 ['Cực trị tổng khoảng cách',u,['b',0,5],'Khoảng cách đến −2 và đến b cộng lại',(x,y)=>Math.abs(x+2)+Math.abs(x-y),'Giả sử a≤b. Nếu x nằm giữa hai đầu mút, tổng bằng x−a+b−x=b−a. Nếu x ở ngoài, tổng tăng thêm hai lần khoảng cách từ x tới đầu mút gần nhất.'],
 ['Rút gọn phân số',a,b,'Tử số sau khi rút gọn a/b',(x,y)=>x/gcd(x,y),'Với b khác 0, chia cả tử và mẫu cho cùng ƯCLN d không đổi giá trị. Nếu hai số mới còn ước chung lớn hơn 1 thì nhân nó với d sẽ cho ước chung lớn hơn d, vô lý.'],
 ['Đổi hỗn số âm',['Phần nguyên',1,6],['Tử số',1,3],'Đối của hỗn số mẫu 4',(x,y)=>-(x+y/4),'Dấu âm đứng trước hỗn số áp dụng cho cả phần nguyên lẫn phần phân số. Đổi 2 thành 8/4, cộng 3/4 rồi lấy số đối được −11/4.'],
 ['Bài toán 1 & 2',m,n,'m/n của 60',(x,y)=>60*x/y,'Chia đại lượng A thành n phần bằng nhau, lấy m phần được mA/n. Khi m và n khác 0, nhân hai vế với n/m để tìm lại A.'],
 ['Tách phân số khử',a,b,'1/(a(a+b))',(x,y)=>1/(x*(x+y))],
 ['Hình vuông & Đa giác đều',even,['Số lần quay nửa vòng',1,4],'Số bước qua đỉnh khi quay quanh tâm',(x,y)=>x*y,'Đa giác đều chẵn có một đường đối xứng qua mỗi cặp đỉnh đối diện, một đường qua trung điểm mỗi cặp cạnh đối diện. Hai loại cho n/2+n/2=n trục. Quay nửa vòng đưa mỗi đỉnh tới đỉnh đối diện, nên tâm ngoại tiếp là tâm đối xứng.'],
 ['Góc giữa 2 tia phân giác',['Góc đầu theo bậc 15°',1,11],['1 nửa góc đầu, 2 cả hai nửa',1,2],'Tổng góc đã lấy theo độ',(x,y)=>15*x/2+(y===2?(180-15*x)/2:0),'Hai góc kề bù có tổng 180°. Góc giữa hai phân giác gồm một nửa góc thứ nhất và một nửa góc thứ hai, nên bằng nửa tổng là 90°.'],
];

const primary=rows.slice();
const index=new Map<string,Row>();
for(const pack of packs)for(const row of pack.models){
  if(index.has(row[0]))throw Error('Trùng mô hình '+row[0]);
  index.set(row[0],row);
  rows.push(row);
}
const extensions:Row[]=[
  ['imo-nt-lte-orders|Định lý Zsigmondy (Ước nguyên tố mới)',['Cơ số a',2,4],['Số mũ n',2,8],'Số ước nguyên tố mới của aⁿ − 1',(x,y)=>primitive(x,y).length],
  ['imo-comb-graph-ramsey-turan|Các số Ramsey kinh điển',['Cách tô 1–4',1,4],['Màu 0–3 · 0 hiện tất cả',0,3],'Số đỉnh của ví dụ Ramsey theo thứ tự bốn công thức',(x)=>[5,8,17,16][x-1]],
];
for(const row of extensions){index.set(row[0],row);rows.push(row);}
function caseKey(id:string,name:string,tex:string){
  return id+'|'+name+(id==='g7-alg-direct-prop'&&name==='Tính chất dãy tỉ số bằng nhau'&&tex.includes('y_1')?'|dãy':'');
}

export function proofFor(id:string,name:string,tex:string){
  const key=caseKey(id,name,tex);
  for(const pack of packs)if(pack.reasoning[key])return pack.reasoning[key];
  return undefined;
}
export function discreteRow(grade:number,name:string,id='',tex='') {
  return grade===6?primary.find(row=>name.startsWith(row[0])):index.get(caseKey(id,name,tex));
}
export function discreteSpec(grade:number,name:string,id='',tex=''):ResolvedFormulaSim|null {
  const row=discreteRow(grade,name,id,tex);
  if(!row)return null;
  const params=[row[1],row[2]].map(([label,min,max],i)=>({
    key:i?'y':'x',label,min,max,step:1,defaultValue:Math.round((min+max)/2),
  }));
  const idCode=diagramIndex.get(row[0]);
  if(idCode===undefined)throw Error('Thiếu mô hình cho '+row[0]);
  const labels:Record<number,[string,string]>={
    108:['Diện tích đáy','Chiều cao'],110:['Cạnh đáy','Chiều cao'],111:['Cạnh đáy x','Chiều cao SH'],
    130:['Cạnh đáy','Chiều cao'],161:['Bán kính','Chiều cao'],162:['Bán kính trong','Bề rộng'],
    165:['Bán kính','Khoảng cách từ M tới đường tròn'],496:['Khoảng cách OH','Phần còn lại R − OH'],
    638:['Phần còn lại R − OH','Khoảng cách OH'],597:['Cận đếm theo chục',''],
    511:['Nửa độ rộng x','Bậc chẵn 2y'],512:['Nửa độ rộng x','Tham số y của bậc 2y+1'],
  };
  if(labels[idCode])params.forEach((p,j)=>p.label=labels[idCode][j]||p.label);
  if(idCode===676)params[0].defaultValue=2;
  if(params[0].defaultValue===params[1].defaultValue&&params[1].defaultValue<params[1].max)params[1].defaultValue++;
  const space=isSolid(idCode);
  return {sandboxKind:'function_3d',sandboxVariant:'diagram:'+idCode,params,preset:{},defaultCamera:space?'3d':'front',
    sandboxHint:row[3]};
}

const diagrams=new Map(rows.map(r=>[diagramIndex.get(r[0]),r]));
export function drawDiagram(group:T.Group,variant:string,p:Record<string,number>):SandboxRenderResult {
  const code=Number(variant.slice(8)),row=diagrams.get(code);
  if(!row)throw Error('Mã hình không hợp lệ.');
  const [,a,b,title,calc]=row;
  const clamp=(n:number,axis:Axis)=>Math.max(axis[1],Math.min(axis[2],Math.round(n??axis[1])));
  const x=clamp(p.x,a),y=clamp(p.y,b);
  const value=calc(x,y);
  const g=new Diagram(group);
  const space=isSolid(code)||!!p.compare;
  let detail:string|undefined;
  if(!p.compare){
    detail=space?solidModel(g,code,x,y,value):planeGeometry(g,code,x,y,value)
      ??analysisModel(g,code,x,y,value)??counting(g,code,x,y,value)??relation(g,code,row,x,y,value)??concept(g,code,row,x,y,value);
  }
  if(p.compare)detail=sampleSpace(g,row,x,y);
  group.userData.sampled=!detail;
  if(!detail)detail=trace(g,row,x,y);
  g.fit(space);
  const headline=code===677?'Đồ thị '+value+' đỉnh · '+['Tất cả các màu','Xanh lam','Hồng','Xanh ngọc'][y===3&&x!==4?0:y]:
    code===676?'Ước mới của '+x+'^'+y+' − 1 · '+(primitive(x,y).join(', ')||'Không có'):
    code===496||code===638?'HP = √(OP² − OH²) = '+valueText(value):
    code===111?'SM = √(SH² + HM²) = '+valueText(value):
    title+'   →   '+valueText(value);
  return {headline,detail};
}
