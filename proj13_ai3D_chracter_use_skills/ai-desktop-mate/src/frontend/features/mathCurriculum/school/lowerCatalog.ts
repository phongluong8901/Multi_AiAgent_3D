// Mã | tên | hình | phép tính | khoảng biến | kí hiệu và tên | lập luận | điều kiện.
export const lowerCatalog=`1-line|Xếp hàng theo vị trí từ hai đầu|order|x+y-1|1:9 1:9|a thứ tự trái,b thứ tự phải,N số bạn|Hai lượt đếm cùng tính bạn ở chỗ gặp nhau.|Cộng hai số thứ tự rồi bớt một lần đếm trùng.
1-between|Đếm bạn đứng giữa hai vị trí|order|y-x-1|1:5 6:10|a vị trí trước,b vị trí sau,G số bạn giữa|Từ a đến b có b trừ a bước.|Bỏ vị trí kết thúc. Hai bạn liền nhau thì ở giữa có 0 bạn.
1-empty|Ghế trống sau hai lượt ngồi|seats|18-x-y|1:9 1:9|a lượt đầu,b lượt sau,C ghế trống|Có 18 ghế. Sau lượt đầu còn 18 bớt a ghế.|Lượt sau chỉ ngồi vào ghế trống nên bớt tiếp b.
1-go|Tiến từ một vạch trên thước|move|x+y|1:9 1:9|p vạch đầu,d số bước,q vạch cuối|Mỗi bước sang phải tới vạch kế tiếp.|Đếm số khoảng đã đi, không đếm lại vạch đầu.
1-return|Tiến ba vạch rồi lùi|move|x+3-y|6:16 1:9|q vạch đầu,d số bước lùi,p vạch về|Tiến ba vạch từ vị trí ban đầu, sau đó đi sang trái d bước.|Mỗi bước lùi bớt một đơn vị ở vạch vừa đạt.
1-bundle|Bó chục và hai nhóm que rời|seats|10+x+y|0:4 1:5|a que đỏ,b que xanh,N tổng que|Có sẵn một bó mười que. Thêm hai nhóm que rời khác màu.|Gộp các que rời rồi cộng với mười.
1-dozen|Điền đủ hai hàng mười|seats|20-x-y|2:9 1:10|a ô tô hàng trên,b ô tô hàng dưới,C ô cần tô thêm|Hai hàng mỗi hàng 10 ô có 20 ô.|Bớt số ô đã tô trên cả hai hàng.
1-shift|Chuyển bút giữa hai hộp|seats|x+y-2|3:8 2:7|a bút sẵn có,b bút thêm,S bút còn lại|Hộp nhận thêm b bút rồi chuyển đúng 2 bút sang hộp khác.|Chỉ đếm bút trong hộp đầu sau hai việc.
1-more|Tổng hai nhóm biết phần hơn|seats|x+x+y|1:6 1:5|a nhóm ít,d phần hơn,T tổng|Nhóm nhiều có một phần bằng nhóm ít và d vật thêm.|Ghép hai phần bằng nhau rồi cộng phần hơn.
1-chains|Hạt trên hai đoạn dây nối tiếp|order|x+y+1|1:8 1:8|a khoảng đỏ,b khoảng xanh,H số hạt|Mỗi khoảng thêm một hạt ở đầu tiếp theo.|Có một hạt ban đầu và thêm một hạt mỗi khoảng.
1-days|Ngày trong tháng khi biết hôm qua|move|x+1+y|1:18 1:8|d ngày hôm qua,k ngày sau hôm nay,D ngày cần tìm|Hôm nay là ngày kế sau d.|Đi thêm k ngày từ hôm nay trong cùng tháng.
1-left|Cho hai lần bằng nhau|seats|x-y-y|12:20 1:6|N số kẹo đầu,a mỗi lần cho,R số còn|Sau lần thứ nhất còn N bớt a chiếc.|Bớt tiếp đúng a chiếc, không bớt quá số đang có.
2-square|Ô ở mép trên và hai bên|border|x+2*y|3:8 1:5|a ô hàng trên,b ô mỗi bên dưới,T số ô viền|Hàng trên gồm cả hai góc. Mỗi bên dưới thêm b ô.|Hai cột bên không chồng nhau.
2-pack|Hộp đủ và bút lẻ|array|5*x+y|1:8 0:4|h hộp đủ,r bút lẻ,N tổng số bút|Mỗi hộp có 5 bút nên h hộp có 5 lần h bút.|Phần lẻ ít hơn 5 bút.
2-legs|Đếm chân gà và thỏ|packs|2*x+4*y|1:6 1:6|g số gà,t số thỏ,C số chân|Mỗi gà hai chân, mỗi thỏ bốn chân.|Cộng số chân từng loại, không cộng số con với số chân.
2-road|Đường gấp khúc có hai đoạn bằng nhau|bend|2*x+y|1:8 2:8|a đoạn bên,b đoạn giữa,L độ dài|Hai đoạn bên có tổng bằng hai lần a.|Cộng các đoạn, không đo thẳng từ đầu đến cuối.
2-tapes|Cắt hai đoạn dây bằng nhau|split|x-2*y|20:40 1:9|L dây ban đầu,d mỗi đoạn,R dây còn|Hai đoạn bị cắt dài hai lần d.|Lấy chiều dài đầu bớt phần cắt, bỏ qua hao hụt.
2-time|Thời lượng qua mốc giờ tròn|hour|60-x+y|30:55:5 5:25:5|m phút sau 7 giờ,n phút sau 8 giờ,T số phút|Từ 7 giờ m phút đến 8 giờ còn 60 bớt m phút.|Từ 8 giờ đến đích còn thêm n phút.
2-cartons|Đổi số chục và số trăm ra đơn vị|packs|100*x+10*y|1:9 0:9|a số trăm,b số chục,N số đơn vị|Mỗi trăm bằng mười chục và mỗi chục có mười đơn vị.|Hàng đơn vị bằng 0 vì chỉ có trăm và chục.
2-cups|Đong bằng hai loại chai|packs|2*x+5*y|1:6 1:6|a chai hai lít,b chai năm lít,V số lít|Tính lượng nước của từng cỡ chai bằng phép nhân.|Các chai đều đầy. Cộng lượng của hai cỡ chai.
2-half|Chia đều hai túi bi|split|(x+y)/2|2:18:2 2:18:2|a bi túi một,b bi túi hai,M bi mỗi bạn|Gộp hai túi thành một nhóm rồi chia đều cho hai bạn.|Tổng số bi phải chẵn để mỗi bạn nhận nguyên số viên.
2-chairs|Bổ sung ghế cho các bàn|array|x*y+2|2:5 2:5|b số bàn,g ghế mỗi bàn,T tổng ghế|Mỗi bàn có g ghế riêng.|Ngoài các bàn còn hai ghế dự phòng, chỉ cộng một lần.
2-two|Mua theo đôi và trả lẻ|seats|2*x-y|5:9 1:5|d số đôi tất,r số chiếc trả,N số chiếc giữ|Đổi số đôi sang số chiếc trước khi trừ.|Mỗi đôi hai chiếc, số trả tính theo chiếc.
2-scale|Cân hai túi và quả cân|packs|2*x+y|1:7 1:5|m mỗi túi (kg),q quả cân (kg),M đĩa đối diện (kg)|Hai túi cùng khối lượng đặt cạnh một quả cân.|Khi cân thăng bằng, bên kia bằng tổng ba vật.
3-roman|Đếm năm tính cả hai đầu|order|y-x+1|1:9 10:20|a năm đầu,b năm cuối,N số năm|Hiệu hai năm cho số lần chuyển năm.|Tính cả năm đầu nên thêm một.
3-wheel|Bánh xe đạp và xe ba bánh|packs|2*x+3*y|1:9 1:9|d xe đạp,t xe ba bánh,B số bánh|Mỗi xe đạp hai bánh, mỗi xe ba bánh có ba bánh.|Cộng hai tích vì hai loại xe không trùng nhau.
3-shelf|Xếp sách chừa chỗ mỗi ngăn|array|x*(y-1)|2:6 3:9|n số ngăn,s chỗ mỗi ngăn,Q số sách|Mỗi ngăn để trống một chỗ nên chỉ xếp s trừ một quyển.|Trừ chỗ trống trước khi nhân số ngăn.
3-meter|Mét và xăng-ti-mét|packs|100*x+y|1:9 1:99|m số mét,c cm lẻ,L tổng cm|Mỗi mét thành 100 xăng-ti-mét.|Cộng phần lẻ sau khi hai số đo cùng đơn vị.
3-mass|Khối lượng cả bao và vật|packs|1000*x+y|1:9 50:950:50|m hàng (kg),b vỏ bao (g),M cả bao (g)|Một ki-lô-gam có 1 000 gam.|Đổi hàng sang gam rồi cộng vỏ bao.
3-liter|Đổ bớt nước từ bình đầy|tank|1000*x-y|1:6 100:900:100|V dung tích (lít),d lấy ra (ml),R còn (ml)|Một lít nước gồm 1 000 ml.|Đổi lượng ban đầu sang ml trước khi bớt.
3-stamp|Dán viền hình vuông|rect|4*x-y|3:9 1:9|a cạnh,d đã dán,L còn lại|Bốn cạnh bằng nhau nên viền dài bốn lần một cạnh.|Phần chưa dán bằng chu vi bớt độ dài đã dán.
3-fair|Lấy một phần ba rồi thêm|split|x-x/3+y|3:24:3 1:7|a số đầu,b số thêm,R kết quả|Lấy ra một trong ba phần bằng nhau của nhóm ban đầu.|Chỉ thêm b sau khi lấy một phần ba.
3-pieces|Cắt ba đoạn dây|split|x-3*y|30:60 2:9|L chiều dài,d mỗi đoạn,R phần dư|Ba đoạn bằng nhau dài 3 lần d.|Tổng độ dài bảo toàn khi không hao hụt.
3-railing|Rào ba cạnh sát tường|bend|x+2*y|3:9 1:6|a cạnh đối diện,b cạnh bên,L hàng rào|Cạnh sát tường không cần rào. Cạnh đối diện dài a.|Có hai cạnh vuông góc với tường, mỗi cạnh dài b.
3-bricks|Lát nền trừ một hàng cửa|array|(x-1)*y|2:8 2:8|m số hàng,n ô mỗi hàng,S ô cần lát|Một hàng trọn đã lát trước nên còn m trừ một hàng.|Nhân số hàng còn thiếu với số ô trong một hàng.
3-window|Khung cửa hai hình vuông kề nhau|rect|6*x+y|1:9 1:8|a cạnh ô,d dài tay nắm,L tổng chiều dài|Hai hình vuông chung cạnh có đường bao gồm sáu đoạn dài a.|Tính đường bao và tay nắm, bỏ vách chung.
4-four|Tìm số bị chia từ thương và dư|array|7*x+y|2:9 0:6|q thương khi chia 7,r số dư,N số bị chia|Mỗi đơn vị của thương cho một nhóm đủ bảy vật.|Số dư từ 0 đến 6. Đủ bảy phải tăng thương.
4-clock|Đổi thế kỉ và năm|packs|100*x+y|1:9 1:99|a thế kỉ,b năm lẻ,T tổng năm|Một thế kỉ có 100 năm.|Đây là thời lượng, không phải số thứ tự thế kỉ.
4-ton|Khối lượng theo tạ và yến|packs|100*x+10*y|1:8 1:9|t số tạ,y số yến,M tổng kg|Mỗi tạ bằng 100 kg, mỗi yến bằng 10 kg.|Cộng sau khi quy về ki-lô-gam.
4-land|Đổi mét vuông và đề-xi-mét vuông|packs|100*x+y|1:6 1:99|a số m²,b số dm² lẻ,S tổng dm²|Ô vuông cạnh một mét có 10 hàng, mỗi hàng 10 ô cạnh một dm.|Mỗi mét vuông ứng với 100 dm² rồi mới cộng phần lẻ.
4-frac|Cộng phần tư với phần tám|fraction|x/4+y/8|1:3 1:7|a tử phần tư,b tử phần tám,S tổng|Mỗi phần tư bằng hai phần tám. Đổi tử a thành 2a khi chuyển sang mẫu 8.|Cộng hai tử trên cùng mẫu rồi rút gọn.
4-remain|Phần sách chưa đọc|fraction|1-x/10-y/20|1:5 1:9|a số phần mười,b số phần hai mươi,R phần chưa đọc|Hai phần đã đọc không trùng nhau. Một phần mười bằng hai phần hai mươi.|Lấy cả quyển bằng 1 trừ hai phần đã đọc.
4-weight|Tìm số thứ ba khi hai số bằng nhau|split|3*x-2*y|8:15 1:8|m trung bình,a mỗi số đã biết,b số thiếu|Tổng ba số bằng ba lần trung bình.|Hai số bằng a chiếm 2a, lấy tổng trừ phần đó.
4-price|Chi phí sau khi trả lại hai quyển|array|(x-2)*y|3:10 1:9|n số vở mua,p giá một quyển,C tiền trả|Trả hai quyển nguyên giá nên còn n trừ hai quyển.|Nhân giá với số vở thực giữ.
4-gap|Khoảng cách hai mốc trên đường thẳng|move|10*y-x|1:9 1:9|a mốc đầu (m),b chục mét mốc cuối,d khoảng cách (m)|Mốc cuối tính theo chục mét nên nhân 10.|Mốc cuối ở phải, lấy cuối trừ đầu.
4-week|Số giờ của nhiều tuần và ngày|packs|24*(7*x+y)|1:5 1:6|w số tuần,d ngày lẻ,H tổng giờ|Đổi tuần thành 7 ngày rồi cộng ngày lẻ.|Mỗi ngày quy ước 24 giờ.
4-angle|Phần còn lại trong góc bẹt|angle|180-x-y|10:80:5 10:80:5|a góc đầu (độ),b góc thứ hai (độ),c góc còn (độ)|Ba góc kề không chồng lấn lấp đầy góc bẹt 180 độ.|Bớt lần lượt hai góc đã biết.
4-border|Viền bảng chữ nhật|border|2*x+2*y-4|3:10 3:9|m số hàng,n số cột,B ô biên|Hai hàng ngoài có 2n ô. Mỗi cột ngoài còn m trừ hai ô chưa đếm.|Trừ bốn góc bị đếm hai lần khi cộng cả bốn cạnh.`.split('\n');
