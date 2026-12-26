import {register,rectangle,range,samples,type Axis} from './sceneKit';
import {V,O,tau,blue,green,purple,amber,valueText as fmt} from './diagram';
import {family,chart,pi,sqrt,choose,fact,series,mark} from './sceneTools';
const p:Axis=['Xác suất p (%)',10,90,60,5],n:Axis=['Số lần n',3,12,6];
family(["g10-alg-classical-prob|Xác suất có điều kiện",
  "g11-alg-prob-rules-adv|Quy tắc nhân tổng quát (Xác suất có điều kiện)",
  "g12-alg-bayes|Xác suất có điều kiện",
  "g12-alg-bayes|Công thức Xác suất toàn phần",
  "g12-alg-bayes|Công thức Bayes chuẩn"],p,['P(B | A) (%)',5,95,75,5],(g,x,y,k)=>{
 const a=x/100,b=y/100,total=a*b+(1-a)*.25;
 rectangle(g,0,0,a,1);rectangle(g,a,0,1-a,1);
 rectangle(g,0,0,a,b,green);rectangle(g,a,0,1-a,.25,k===4?purple:green);
 if(k===0)mark(g,O,new V(0,b),'b');if(k===1)g.face([O,new V(a),new V(a,b),new V(0,b)],green,.5);
 if(k===2)mark(g,O,new V(a),'A');if(k===3)g.point(new V(a,.25),'B');
 return [['P(B | A) = '+fmt(b),'P(A ∩ B) = '+fmt(a*b),'P(A | B) = '+fmt(a*b/total),'P(B) = '+fmt(total),'Hậu nghiệm P(A | B) = '+fmt(a*b/total)][k],'Bên trái là A. Phần dưới là B. Biết P(B | không A) = 0,25.'];
});
family(["g10-alg-statistics-descriptive","g12-alg-grouped-stats|Phương sai & Độ lệch chuẩn mẫu ghép nhóm"],n,['Giá trị cuối',4,9,7],(g,x,y,k)=>{
 const vals=[1,2,3,...series(x,()=>y)],m=vals.reduce((s,a)=>s+a)/vals.length,v=vals.reduce((s,a)=>s+(a-m)**2,0)/vals.length;
 if(k){[1,2,3,y].forEach((_,i)=>rectangle(g,i,0,1,i===3?x:1,i===3?green:blue));}
 else vals.forEach((t,i)=>{g.edge(new V(i,m),new V(i,t));g.point(new V(i,t),String(t));});
 if(!k)g.path([new V(0,m),new V(vals.length,m)],green);
 return ['Trung bình '+fmt(m)+' · Phương sai '+fmt(v),k?'Các giá trị đại diện 1, 2, 3 và '+y+' có tần số 1, 1, 1 và '+x+'.':'Bình phương độ lệch từng điểm rồi chia tổng cho cỡ mẫu.'];
});
family([["g12-alg-normal-dist|Quy tắc 1σ (68.27%)",'y'],"g12-alg-normal-dist|Hàm mật độ phân phối Chuẩn",
  "g12-alg-normal-dist|Chuẩn hóa Z-score về N(0, 1)",
  ["g12-alg-normal-dist|Quy tắc 2σ (95.45%)",'y'],"g12-alg-normal-dist|Tích phân chuẩn hóa Gauss",
  ["trans-calculus-integral-tricks|Tích phân Gauss kinh điển",'x'],"stem-prob-info-theory|Chuẩn hóa Z-score (Phân phối Chuẩn)"],['Độ lệch chuẩn σ',.5,2,1,.25],['Giá trị x',-3,3,1,.25],(g,s,x,k)=>{
 const f=(t:number)=>Math.exp(-.5*(t/s)**2)/(s*sqrt(tau)),a=k===3?2*s:s;
 if(k===4||k===5){if(k===5)s=1;
 chart(g,[t=>Math.exp(-s*t*t)],-4,4,x,['f'],true);return ['Tích phân toàn trục = '+fmt(sqrt(pi/s)),'Hình chỉ tô đoạn [−4,4] của hàm exp(−σt²).'];}
 if(!k||k===3){
  range(g,-4*s,4*s,f);for(let j=0;j<60;j++){const t=a*(j/30-1),u=t+a/30;g.face([new V(t),new V(t,f(t)),new V(u,f(u)),new V(u)],green);}
  return [k?'95,45%':'68,27%','Xác suất trong khoảng đối xứng từ −'+a+' đến '+a+'.'];
 }
 if(k===6)mark(g,new V(0,-.6),new V(x,-.6),'Z = '+fmt(x/s));
 chart(g,k===1?[f]:[f,t=>Math.exp(-t*t/2)/sqrt(tau)],-4,4,x,['Mật độ','Chuẩn tắc']);
 return [k===1?'f(x) = '+fmt(f(x)):'Z = '+fmt(x/s),'Mô hình có trung bình 0 và độ lệch chuẩn '+fmt(s)+'.'];
});
family(["g11-alg-bernoulli-prob|Công thức xác suất nhị thức Bernoulli",
  "g11-alg-prob-rules-adv|Công thức Bernoulli (n phép thử độc lập)",["stem-prob-info-theory|Định lý Giới hạn Trung tâm (CLT)",'y']],n,p,(g,x,y,k)=>{
 const t=k===2?.5:y/100,ps=series(x+1,j=>choose(x,j)*t**j*(1-t)**(x-j)),m=Math.round(x*t);
 if(!k)ps.forEach((v,i)=>{g.edge(new V(i),new V(i,v*x),blue);g.point(new V(i,v*x),i===m?fmt(v):'');});
 else samples(g,ps,m);
 if(k===2){const sd=sqrt(x/4);range(g,0,x,t=>Math.exp(-.5*((t-x/2)/sd)**2)*(x+1)*.55,amber);}
 return ['P(X = '+m+') = '+fmt(ps[m]),k===2?'So sánh hình dạng nhị thức cân đối với đường chuông chuẩn hóa theo đỉnh.':'X đếm số lần thành công sau n phép thử độc lập, p = '+t+'.'];
});
family([["stem-prob-info-theory|Entropy Shannon rời rạc",'y'],
  "stem-prob-info-theory|Cross-Entropy (Hàm mất mát AI/LLM)",
  "stem-prob-info-theory|Phân kỳ KL & Bất đẳng thức Gibbs",
  ["stem-prob-info-theory|Thông tin tương hỗ (Mutual Information)",'x']],p,['Xác suất q (%)',5,95,40,5],(g,x,y,k)=>{
 const a=x/100,b=y/100,h=(p:number,q:number)=>-p*Math.log2(q)-(1-p)*Math.log2(1-q);
 const f=(q:number)=>[h(q,q),h(a,q),h(a,q)-h(a,a),1-h(q,q)][k];
 chart(g,[f],.03,.97,k===0?a:b,['bit']);
 return [['H(p)','H(p,q)','D(p‖q)','I(X,Y)'][k]+' = '+fmt(f(k?b:a)),['Độ bất định lớn nhất tại p = 1/2.','Hàm mất mát khi phân phối đúng là p.','Độ chênh nhỏ nhất tại q = p.','Kênh nhị phân đối xứng, đầu vào đều, xác suất đảo bit q.'][k]];
});
family(["stem-prob-info-theory|Phân phối Poisson (sự kiện hiếm)",
  "stem-prob-info-theory|Phân phối Mũ (Thời gian chờ)"],['Tốc độ λ',1,5,2],n,(g,l,x,k)=>{
 if(k){chart(g,[t=>l*Math.exp(-l*t)],0,4,x/4,['f'],true);return ['P(T > n/4) = '+fmt(Math.exp(-l*x/4)),'Mật độ giảm theo hàm mũ.'];}
 const a=series(13,t=>Math.exp(-l)*l**t/fact(t));samples(g,a,x);return ['P(X = n) = '+fmt(a[x]),'Số lần xảy ra trong một khoảng thời gian, trung bình λ.'];
});
register("stem-prob-info-theory|Khoảng tin cậy trung bình (mức 1 - α)",n,['Trung bình mẫu',1,6,3],(g,x,y)=>{
 const w=1.96/sqrt(x);
 g.edge(new V(y-w),new V(y+w),green);g.point(new V(y),'M');g.point(new V(y-w),fmt(y-w));g.point(new V(y+w),fmt(y+w));
 return ['Sai số biên '+fmt(w),'Khoảng tin cậy 95% cho trung bình tổng thể chuẩn khi biết σ = 1.'];
});
