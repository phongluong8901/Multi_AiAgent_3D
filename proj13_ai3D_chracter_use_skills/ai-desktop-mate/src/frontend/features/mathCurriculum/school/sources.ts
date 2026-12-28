// Mỗi nguồn là nơi tra quy tắc nền. Tình huống, dữ kiện và các bước giải ngược do ứng dụng tạo.
const os='https://openstax.org/books/';
const book=(name:string,slug:string)=>({name:'OpenStax · '+name,url:os+slug});
const whole=book('Prealgebra 2e · Số tự nhiên','prealgebra-2e/pages/1-key-concepts');
const measure=book('Prealgebra 2e · Bài toán ứng dụng','prealgebra-2e/pages/9-key-concepts');
const percent=book('Prealgebra 2e · Phần trăm','prealgebra-2e/pages/6-key-concepts');
const chance=book('Introductory Statistics 2e · Xác suất','introductory-statistics-2e/pages/3-formula-review');
const algebra=book('Algebra and Trigonometry 2e · Phương trình và tọa độ','algebra-and-trigonometry-2e/pages/2-key-equations');
const circle=book('Algebra and Trigonometry 2e · Góc và chuyển động tròn','algebra-and-trigonometry-2e/pages/7-key-equations');
const growth=book('Algebra and Trigonometry 2e · Mũ và logarit','algebra-and-trigonometry-2e/pages/6-key-equations');
const derivatives=book('Calculus Volume 1 · Đạo hàm','calculus-volume-1/pages/3-key-equations');
const integrals=book('Calculus Volume 1 · Ứng dụng tích phân','calculus-volume-1/pages/6-key-equations');
const primary={name:'Tiểu học Nguyễn Tri Phương · Hình học',url:'https://c1nguyentriphuong.badinh.edu.vn/UploadFile/Files/2021/12/tong_hop_kien_thuc_toan_5__1__93de7e1459.pdf'};
const middle={name:'RDSIC · Hệ thống công thức THCS',url:'https://rdsic.edu.vn/blog/toan/cac-cong-thuc-toan-tu-lop-6-den-lop-9-phuong-phap-de-hieu-va-ap-dung-hieu-qua-vi-cb.html'};
const high={name:'Võ Công Trường · Ôn thi tốt nghiệp THPT theo GDPT 2018',url:'https://file.giaitoan.edu.vn/file-pdf/tai-lieu-on-thi-tot-nghiep-thpt-mon-toan-theo-chuong-trinh-gdpt-2018.pdf'};
export function relationSource(id:string){
  if(id==='contest-shortlist-2023')return {name:'IMO Shortlist 2023 · Đề và hướng dẫn',url:'https://www.imo-official.org/assets/documents/problems/2023/IMO2023SL.pdf'};
  if(id.startsWith('review-'))return {name:'Chương trình môn Toán · Đối chiếu theo lớp',url:'https://congvienchuc.com/van-ban-phap-luat/chuong-trinh-gdpt-2018-mon-toan/'};
  if(id.startsWith('contest-vmo26-'))return {name:'HSG quốc gia 2025–2026 · Đề và đáp án',url:'https://bcp.cdnchinhphu.vn/334894974524682240/2026/1/19/01-toan-1768812781454883908100.pdf'};
  if(id==='contest-imo-24-25')return {name:'IMO · Kho đề chính thức 2024 và 2025',url:'https://www.imo-official.org/problems.aspx'};
  if(id==='contest-imo-2023')return {name:'IMO 2023 · Đề thi chính thức',url:'https://www.imo-official.org/assets/documents/problems/2023/2023_eng.pdf'};
  if(id.startsWith('contest-vmo-'))return {name:'HSG quốc gia 2024–2025 · Đề và hướng dẫn chấm',url:'https://cdn.thuvienphapluat.vn/uploads/DanLuat-BanAn/2024/TVBA/HSG_Toan.pdf'};
  if(id.startsWith('study-')){
    const [,grade,slug]=id.split('-');
    const mw=(name:string,entry:string)=>({name:'MathWorld · '+name,url:'https://mathworld.wolfram.com/'+entry+'.html'});
    if(['waves','span','neighbors','roman','odd','tenths','negative','median','distribute','excluded','vertex','chasles','bary','bridge','digits5','nearest','squareTurn','radius','adjacent','orthogonal','equidistant','table','columns','compare','frequency','quartiles','possibility','outcomes','tallies','relative','paired','digitsMod','discriminant','conditional'].includes(slug))
      return {name:'Chương trình môn Toán 2018 · Lớp '+grade,url:'https://congvienchuc.com/van-ban-phap-luat/chuong-trinh-gdpt-2018-mon-toan/'};
    if(slug.startsWith('prism'))return mw('Lăng trụ','Prism');
    if(slug.startsWith('pyramid'))return mw('Chóp','Pyramid');
    if(slug.startsWith('frustum'))return mw('Khối cụt','Frustum');
    if(slug.startsWith('slope'))return derivatives;
    if(slug.startsWith('area'))return integrals;
    if(['sets','segments','pascal','teams','polygon','binary','pairsum'].includes(slug))return mw('Hệ số nhị thức','BinomialCoefficient');
    if(slug==='resize')return percent;
    if(['tiling','midpoints'].includes(slug))return primary;
    if(Number(grade)<=3)return whole;
    if(Number(grade)<=5)return measure;
    if(Number(grade)<=9)return middle;
    return high;
  }
  if(!id.startsWith('rel-'))return;
  const [,level,topic]=id.split('-'),grade=Number(level);
  if(grade===12)return ['bayes','test'].includes(topic)?chance:topic==='primitive'?high:integrals;
  if(grade===11){
    if(['angle','linear','rev'].includes(topic))return circle;
    if(['secant','tangent','speed'].includes(topic))return derivatives;
    if(['half','growth','log'].includes(topic))return growth;
    return topic==='independent'?chance:high;
  }
  if(['pairs','union','event','teams','choices'].includes(topic)&&grade>=6)return chance;
  if(['arc','sector'].includes(topic))return circle;
  if(['discount','parcel','rate','pie'].includes(topic))return percent;
  if(grade===10)return ['dist','perp'].includes(topic)?algebra:high;
  if(grade===8&&topic==='lines'||grade===9&&topic==='viete')return algebra;
  if(grade===9&&topic==='ticket')return book('Elementary Algebra 2e · Hệ phương trình','elementary-algebra-2e/pages/5-key-concepts');
  if(grade>=6)return middle;
  if(['stamp','window','trap','cut','walk','open','volume','wheels','railing'].includes(topic))return primary;
  return grade<=2?whole:measure;
}
