import {parseExpression} from '../expression';

// Đại lượng xuất hiện nhiều lần cần gom hạng tử hoặc chọn nghiệm theo miền.
// Khai báo riêng để bộ đảo không tự bỏ một nhánh nghiệm.
const entries:Record<string,[string,string,string]>={
 'rel-1-more:x':['(z-y)/2','Bỏ phần hơn khỏi tổng, còn hai nhóm bằng nhau.','Chia đều phần còn lại thành hai nhóm. Tổng sau khi bớt phải chẵn.'],
 'rel-1-left:y':['(x-z)/2','Lấy số ban đầu bớt số còn để biết cả hai lần đã cho.','Hai lần bằng nhau nên chia đôi số đã cho.'],
 'rel-3-fair:x':['(z-y)*3/2','Bớt số thêm sau để thu lại hai phần ba ban đầu.','Chia hai để tìm một phần rồi nhân ba.'],
 'rel-5-walk:y':['(sqrt(x^2+z)-x)/2','Diện tích sân cộng diện tích lối đi bằng diện tích hình vuông ngoài. Lấy căn dương để tìm cạnh ngoài.','Hiệu hai cạnh là hai bề rộng lối đi. Chia đôi hiệu. Đây là cách mở rộng dùng căn bậc hai.'],
 'rel-5-open:x':['sqrt(z+4*y^2)-2*y','Thêm bốn hình vuông cạnh h vào hình khai triển hộp để ghép thành hình vuông cạnh a+2h.','Lấy căn dương của diện tích vừa ghép rồi bớt 2h. Đây là cách mở rộng dùng căn bậc hai.'],
 'rel-5-late:y':['(z-x)/(x-20)','Trong giờ đi trước, xe đầu đã đi quãng đường có số đo bằng tốc độ v. Mỗi giờ tiếp theo khoảng cách tăng v−20 km.','Bớt khoảng cách ban đầu rồi chia tốc độ tách xa dương.'],
 'rel-6-picture:y':['2*z/(2*x+1)','Mỗi hình trọn là hai nửa hình, tổng cộng 2n+1 nửa hình.','Chia số vật cho số nửa hình rồi nhân hai để tìm giá trị hình trọn.'],
 'rel-12-bayes:x':['z*y/(1-z)','Nhân p=k/(k+m) với k+m rồi gom các hạng chứa k, được (1−p)k=pm.','Vì m dương nên p nhỏ hơn 1, chia cho 1−p.']
};
export function specialInverse(id:string,target:string){
 const row=entries[id+':'+target];
 if(row)return {expr:parseExpression(row[0],'xyz'),steps:row.slice(1)};
}
