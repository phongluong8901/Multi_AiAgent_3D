// Mã và cấp độ theo bản chỉ mục EGP 1–1239 tại github.com/ninja33/EGP/blob/master/asset/egpo.xlsx.
// Câu minh họa, bản dịch và nhận xét do English Studio biên soạn.
// Mỗi cụm đích giữ danh sách mã liên quan để không nhân bản cùng một bài tập.
import type {Stage} from './grammarExpansion';
type Side = [sentence:string, translation:string, targets:[string, number[]][]];
export type ProfilePair = [a:Side,b:Side,contrast:string,limit:string];
export const profileLevels:Record<Stage,number[]> = {
  A1: [1,31,44,45,57,80,81,82,83,84,111,112,113,114,126,127,128,129,130,131,141,169,170,179,180,181,182,203,240,257,258,259,260,261,262,276,283,284,285,286,287,288,298,299,300,318,331,332,382,383,436,437,438,439,440,441,442,603,604,616,617,618,647,648,649,650,677,678,679,684,698,699,700,701,702,784,785,836,837,851,852,865,866,867,868,922,923,924,925,926,927,928,982,983,1032,1048,1066,1067,1068,1069,1076,1077,1078,1095,1096,1102,1175,1176,1177],
  A2: [2,13,14,15,16,17,18,19,20,21,32,33,34,35,46,47,48,58,59,60,61,62,63,64,65,66,67,68,85,86,87,88,89,90,91,92,93,94,115,116,117,132,133,134,135,136,137,142,149,171,183,184,186,187,188,189,190,191,204,205,206,207,208,209,214,215,221,222,223,224,225,226,227,228,241,242,243,277,289,290,301,302,303,304,305,306,307,308,309,310,311,312,313,319,320,333,334,335,336,337,338,339,353,354,384,385,386,387,388,389,390,391,398,399,400,401,412,413,418,419,420,425,443,464,487,488,489,490,497,498,514,515,529,530,531,567,568,569,570,577,578,579,580,581,605,606,607,608,609,610,619,620,621,622,623,624,639,640,651,652,653,654,655,656,680,685,686,687,688,690,691,692,693,703,704,705,743,744,745,746,786,787,788,789,816,817,818,819,820,821,822,838,839,840,841,842,853,854,855,856,857,869,870,871,872,873,874,875,876,877,889,890,891,908,929,930,938,939,940,941,942,943,944,945,956,957,958,959,970,971,972,984,985,986,987,988,989,990,999,1008,1016,1023,1024,1025,1026,1027,1028,1033,1034,1035,1036,1037,1043,1052,1053,1054,1057,1058,1070,1071,1072,1073,1079,1080,1081,1082,1097,1098,1103,1105,1106,1107,1108,1132,1133,1143,1144,1160,1178,1179,1180,1181,1182,1183,1184,1206,1207,1208,1209,1210,1211,1212,1213,1214,1215,1216,1217],
  B1: [3,4,5,6,7,22,23,24,25,36,37,38,39,49,50,51,52,69,70,71,72,73,95,96,97,98,99,100,101,102,103,104,118,119,120,143,150,151,152,153,154,155,156,157,158,159,172,173,174,185,192,193,194,210,211,212,216,217,229,230,231,232,233,234,235,244,245,246,247,263,264,265,266,267,278,291,292,293,294,295,296,314,321,322,340,341,342,343,344,345,346,347,355,356,366,367,392,393,394,402,403,404,405,406,407,408,409,414,415,421,426,427,428,429,444,445,446,447,465,466,467,468,469,491,492,499,500,501,502,516,517,518,519,520,521,532,533,534,535,536,537,538,556,557,571,572,582,583,584,585,586,587,588,589,596,597,598,611,612,625,626,627,628,629,630,631,632,633,634,635,641,642,643,657,658,659,660,661,662,663,664,665,666,667,668,681,689,694,695,706,707,708,709,710,711,712,713,714,736,747,748,749,750,751,755,756,757,764,765,766,767,768,790,791,792,793,794,795,796,808,809,810,811,823,824,825,826,827,828,829,830,831,843,844,845,846,858,859,860,878,879,880,881,882,892,893,894,895,909,910,911,912,931,946,947,948,949,950,951,952,960,961,973,974,975,976,977,978,991,992,993,1000,1004,1009,1010,1011,1012,1017,1018,1019,1020,1029,1038,1039,1040,1041,1044,1049,1055,1056,1059,1060,1061,1074,1083,1084,1085,1086,1087,1088,1099,1100,1109,1110,1111,1112,1113,1114,1115,1116,1117,1118,1134,1135,1136,1137,1138,1145,1146,1147,1148,1149,1150,1151,1152,1161,1162,1185,1186,1187,1188,1189,1190,1191,1218,1219,1220,1221,1222,1223,1224,1225],
  B2: [8,9,26,27,28,40,41,53,54,74,75,76,105,106,121,122,123,138,144,160,161,162,163,164,165,175,176,195,196,213,218,236,237,238,239,248,249,251,268,269,279,280,297,323,324,325,326,348,357,358,360,361,362,363,364,365,368,369,371,372,373,375,376,377,416,417,430,431,432,433,448,449,450,451,457,458,459,470,471,472,473,474,475,476,477,478,479,480,481,482,493,503,504,505,506,507,508,539,540,541,542,543,544,545,546,551,552,558,559,590,591,592,593,599,613,636,669,670,671,672,682,696,715,716,717,718,719,720,721,722,723,724,725,726,727,728,729,737,738,739,752,753,758,759,760,761,762,769,770,771,772,773,774,775,776,777,778,779,797,798,799,800,801,802,812,813,814,832,833,847,848,849,861,883,884,885,896,897,898,899,900,901,913,914,915,916,917,918,919,920,932,933,934,935,953,954,962,963,979,994,995,996,1001,1002,1003,1005,1021,1030,1045,1050,1051,1062,1063,1064,1075,1089,1090,1091,1092,1101,1104,1119,1139,1140,1141,1153,1154,1155,1156,1157,1158,1159,1163,1164,1192,1193,1194,1195,1226,1227,1228,1229,1230,1231,1232,1233,1234,1235],
  C1: [10,42,55,77,78,107,108,109,124,125,145,146,147,166,177,197,198,199,200,250,252,253,254,270,271,272,273,281,327,349,350,351,359,378,379,380,395,410,422,423,434,435,452,453,454,455,460,461,462,483,484,509,510,522,523,524,525,526,553,560,561,562,563,573,574,594,595,600,614,637,644,645,673,674,675,683,697,730,731,732,740,741,780,803,804,805,806,807,834,850,862,886,887,888,902,936,955,964,965,966,967,980,997,998,1006,1013,1014,1022,1031,1046,1065,1093,1120,1121,1122,1123,1142,1165,1166,1167,1168,1169,1196,1197,1198,1199,1200,1201,1236,1237],
  C2: [11,12,29,30,43,56,79,110,139,140,148,167,168,178,201,202,219,220,255,256,274,275,282,315,316,317,328,329,330,352,370,374,381,396,397,411,424,456,463,485,486,494,495,496,511,512,513,527,528,547,548,549,550,554,555,564,565,566,575,576,601,602,615,638,646,676,733,734,735,742,754,763,781,782,783,815,835,863,864,903,904,905,906,907,921,937,968,969,981,1007,1015,1042,1047,1094,1124,1125,1126,1127,1128,1129,1130,1131,1170,1171,1172,1173,1174,1202,1203,1204,1205,1238,1239],
};
export const profilePairs:ProfilePair[] = [
  [
    ["The room was bright, airy, quiet and surprisingly warm.","Phòng sáng, thoáng, yên tĩnh và ấm bất ngờ.",[["bright, airy, quiet and surprisingly warm",[11]]]],
    ["It was quite warm inside but really cold outside.","Trong nhà khá ấm nhưng ngoài trời thật lạnh.",[["quite warm",[32]]]],
    "And khép chuỗi liệt kê, quite và really điều chỉnh mức độ.", "Không phải tính từ nào cũng có thể tăng giảm như warm."
  ],
  [
    ["Get well soon, Sam!","Sam mau khỏe nhé!",[["soon",[80]]]],
    ["I sometimes call and always write.","Tôi thỉnh thoảng gọi và luôn viết.",[["sometimes",[82]]]],
    "Soon hướng tới lúc sắp tới, sometimes chỉ tần suất.", "Trong lời chào không cần thêm will."
  ],
  [
    ["They have just arrived.","Họ vừa đến.",[["just",[85]]]],
    ["The guests are here.","Khách ở đây.",[["here",[114]]]],
    "Just đánh dấu thời gian gần, here bổ sung nơi chốn.", "Here không cần at trong câu này."
  ],
  [
    ["I love it so much.","Tôi rất thích nó.",[["so much",[88]]]],
    ["I miss home a little.","Tôi hơi nhớ nhà.",[["a little",[97]]]],
    "So much nhấn mạnh, a little giảm mức độ.", "Thông thường đặt cả cụm sau tân ngữ."
  ],
  [
    ["It was late, so we left.","Muộn rồi nên chúng tôi về.",[["so",[90]]]],
    ["We missed the train. Therefore, we walked.","Chúng tôi lỡ tàu. Do đó phải đi bộ.",[["Therefore",[100]]]],
    "So nối trực tiếp, therefore nối ý trong văn trang trọng.", "Tránh chỉ dùng dấu phẩy giữa hai câu hoàn chỉnh trước therefore."
  ],
  [
    ["Maybe Jo will win.","Có thể Jo sẽ thắng.",[["Maybe",[93]]]],
    ["Unfortunately, Jo lost.","Tiếc là Jo thua.",[["Unfortunately",[94]]]],
    "Maybe đánh giá khả năng, unfortunately bày tỏ thái độ.", "May be viết rời là tổ hợp động từ."
  ],
  [
    ["I love fruit, especially pears.","Tôi thích trái cây, nhất là lê.",[["especially",[101]]]],
    ["Honestly, these pears taste better.","Nói thật thì lê này ngon hơn.",[["Honestly",[104]]]],
    "Especially chọn phần nổi bật, honestly dẫn quan điểm.", "Honestly cuối câu cũng có thể chỉ cách hành xử."
  ],
  [
    ["We are often early but can sometimes be late.","Ta thường đến sớm nhưng đôi khi có thể muộn.",[["often",[134]]]],
    ["I have been working here since May.","Tôi đã làm việc tại đây từ tháng Năm tới giờ.",[["have been working",[811]]]],
    "Often có thể đứng sau be hoặc sau động từ tình thái. Since xác định điểm bắt đầu của hành động kéo dài.", "Sau động từ tình thái, trạng từ tần suất thường chen trước động từ chính."
  ],
  [
    ["This building on your left was a mill.","Tòa nhà bên trái bạn đây từng là nhà máy xay.",[["This building",[303]]]],
    ["Lots of visitors come here.","Rất nhiều khách đến đây.",[["Lots of visitors",[331]]]],
    "This xác định một tòa nhà, lots of nêu lượng khách đến nơi đó.", "This đi với building, these đi với buildings."
  ],
  [
    ["When will you be arriving? Will you be travelling alone?","Khi nào bạn tới? Bạn đi một mình à?",[["When will you be arriving",[357]]]],
    ["I shall not be travelling alone.","Tôi sẽ không đi một mình.",[["shall not",[395]]]],
    "Will đứng trước chủ ngữ trong câu hỏi. Shall not là phủ định trang trọng.", "Phủ định will thường rút thành won't."
  ],
  [
    ["This road can be dangerous in winter.","Con đường có thể nguy hiểm vào mùa đông.",[["can be",[446]]]],
    ["Can you believe we walked all that way?","Bạn có tin nổi ta đã đi bộ xa thế không?",[["Can you believe",[447]]]],
    "Can be nêu xu hướng, can you believe nhấn bất ngờ.", "Câu hỏi bày tỏ bất ngờ không đòi đánh giá khả năng."
  ],
  [
    ["We will be obliged to pay. We were due to leave yesterday.","Ta sẽ buộc phải trả. Lẽ ra hôm qua ta đi theo lịch.",[["will be obliged to",[470]]]],
    ["I must say, the service was excellent.","Phải nói rằng dịch vụ rất tuyệt.",[["I must say",[544]]]],
    "Be obliged to nêu nghĩa vụ, I must say nhấn lời nhận xét.", "Must trong cụm nhận xét không nhất thiết là mệnh lệnh."
  ],
  [
    ["We would like to invite you to dinner.","Chúng tôi xin mời bạn ăn tối.",[["would like to invite",[617]]]],
    ["I would like a quiet table, please.","Tôi muốn một bàn yên tĩnh.",[["would like",[618]]]],
    "Sau invite nêu người được mời, sau would like có thể nêu thẳng thứ muốn.", "Would like to cần động từ sau to khi không tỉnh lược."
  ],
  [
    ["We have enough evidence to act but need further advice.","Ta có đủ bằng chứng để hành động nhưng cần tư vấn thêm.",[["enough evidence",[695]]]],
    ["We met to collect evidence.","Chúng tôi gặp để thu thập bằng chứng.",[["to collect",[243]]]],
    "Enough + danh từ + to V nêu mức đủ để làm. To V sau met nêu mục đích.", "Evidence và advice thường không đếm được, không thêm s ở đây."
  ],
  [
    ["He was always losing his keys back then.","Hồi ấy anh cứ làm mất chìa.",[["was always losing",[751]]]],
    ["He had finally found them when I called.","Lúc tôi gọi cuối cùng anh đã tìm được chúng.",[["had finally found",[775]]]],
    "Always nhấn lặp, finally cho biết kết quả sau chờ đợi.", "Quá khứ hoàn thành cần mốc quá khứ làm chuẩn."
  ],
  [
    ["I understand your point and remember the figures.","Tôi hiểu ý bạn và nhớ các con số.",[["understand",[880]]]],
    ["The chart illustrates a decline and demonstrates the gap.","Biểu đồ minh họa xu hướng giảm và cho thấy khoảng cách.",[["illustrates",[888]]]],
    "Hiện tại đơn có thể nêu nhận thức hoặc dẫn nguồn.", "Khi kể một sự kiện nghiên cứu đã kết thúc, có thể dùng quá khứ."
  ],
  [
    ["I apologise for the delay and recommend a refund.","Tôi xin lỗi vì chậm trễ và đề nghị hoàn tiền.",[["apologise",[882]]]],
    ["The thing is, we have no cash.","Chuyện là chúng tôi hết tiền mặt.",[["The thing is",[1137]]]],
    "Apologise thực hiện hành động ngay khi nói, the thing is dẫn thông tin mới.", "The thing is thiên về hội thoại."
  ],
  [
    ["You can stay so long as you keep quiet.","Bạn có thể ở miễn giữ yên lặng.",[["so long as",[1127]]]],
    ["Where we stay is what matters.","Nơi chúng ta ở mới là điều quan trọng.",[["Where we stay",[1171]]]],
    "So long as đặt điều kiện, mệnh đề where làm chủ ngữ để nhấn trọng tâm.", "Where we stay không đảo như câu hỏi."
  ],
  [
    ["She still hasn't called. I haven't ever met her.","Cô vẫn chưa gọi. Tôi chưa từng gặp cô.",[["still hasn't",[1190]]]],
    ["I do not accept the claim.","Tôi không chấp nhận nhận định này.",[["do not",[1192]]]],
    "Still nhấn sự chờ đợi, not đầy đủ tăng lực phủ định.", "Không ghép haven't với never khi chỉ muốn nói chưa bao giờ."
  ],
  [
    ["Our room is bright and quiet.","Phòng sáng và yên tĩnh.",[["bright and quiet",[1]],["is bright and quiet",[45]]]],
    ["Our room is small but comfortable.","Phòng nhỏ nhưng tiện nghi.",[["small but comfortable",[2]],["is small but comfortable",[47]]]],
    "And thêm đặc điểm, but nêu tương phản.", "Hai tính từ trái kỳ vọng vẫn có thể nối bằng and nếu chỉ liệt kê."
  ],
  [
    ["She wore a beautiful, long coat.","Cô mặc áo khoác dài rất đẹp.",[["beautiful, long",[3,44,50]]]],
    ["He wore a beautiful little brown leather jacket.","Anh mặc áo khoác da nâu nhỏ rất đẹp.",[["beautiful little brown leather",[5,11]]]],
    "Ý kiến thường đứng trước kích thước, màu rồi chất liệu.", "Các tính từ tích lũy thường không cần dấu phẩy."
  ],
  [
    ["This trail is longer and steeper than ours.","Đường này dài và dốc hơn đường ta.",[["longer and steeper than",[4,21]],["longer",[13]],["is longer",[16]]]],
    ["It gets steeper and steeper.","Đường ngày càng dốc.",[["steeper and steeper",[6,24]]]],
    "Hai đặc tính khác nhau so với một đặc tính tăng dần.", "Không thêm more trước steeper."
  ],
  [
    ["A well-known chef runs a state-of-the-art kitchen.","Đầu bếp nổi tiếng điều hành bếp tối tân.",[["well-known",[7]],["state-of-the-art",[8]]]],
    ["Quick and resourceful, Jo was the ideal guide, open-minded and eager to learn.","Nhanh trí và tháo vát, Jo là hướng dẫn viên lý tưởng, cởi mở và ham học.",[["eager to learn",[9]],["open-minded",[10]],["Quick and resourceful",[12]]]],
    "Well-known là tính từ ghép. Quick and resourceful và open-minded and eager to learn lần lượt đặt trước và sau phần nêu Jo để nhấn đặc điểm.", "Cụm đầu phải mô tả đúng chủ ngữ Jo. Khi đã là vị ngữ, well known thường không cần dấu nối."
  ],
  [
    ["We need a bigger, quieter office in a busier area.","Cần văn phòng lớn và yên tĩnh hơn ở khu nhộn nhịp hơn.",[["busier",[14]],["bigger, quieter",[15]],["bigger",[17]]]],
    ["This site is safer and better.","Nơi này an toàn và tốt hơn.",[["safer",[18]],["better",[19]]]],
    "Big gấp đôi g, busy đổi y thành i, safe chỉ thêm r.", "Good có dạng bất quy tắc better."
  ],
  [
    ["We have much more reliable data and a much better map.","Dữ liệu đáng tin hơn nhiều và bản đồ tốt hơn hẳn.",[["more reliable",[20]],["much more reliable",[22]],["a much better map",[27]]]],
    ["This map is a bit clearer and slightly wider.","Bản đồ này rõ và rộng hơn một chút.",[["a bit clearer",[23]],["slightly wider",[28]]]],
    "Much tăng khoảng cách, a bit và slightly thu hẹp.", "Trước tính từ so sánh dùng much thay cho very."
  ],
  [
    ["The new route is even shorter and a lot cheaper.","Tuyến mới còn ngắn hơn và rẻ hơn nhiều.",[["even shorter",[25]],["a lot cheaper",[26]]]],
    ["It is no faster and not that much cheaper.","Nó chẳng nhanh hơn và cũng không rẻ hơn bao nhiêu.",[["no faster",[29]],["not that much cheaper",[30]]]],
    "Even nhấn thêm, no phủ nhận chênh lệch.", "Not that much vẫn cho phép một chênh lệch nhỏ."
  ],
  [
    ["A very tired child sat down.","Một em bé rất mệt ngồi xuống.",[["very tired",[31,32,36,83,111,126]]]],
    ["It was too cold for us outside.","Ngoài trời quá lạnh với chúng tôi.",[["too cold for us",[33,35,34]]]],
    "Very tăng mức độ, too vượt ngưỡng chấp nhận.", "Dùng for để nói ngưỡng của ai."
  ],
  [
    ["The box is light enough to lift.","Hộp đủ nhẹ để nhấc.",[["light enough to lift",[37,40]]]],
    ["It is too heavy to carry.","Nó quá nặng để mang.",[["too heavy to carry",[39]]]],
    "Enough theo sau tính từ, too đứng trước.", "Enough đứng trước danh từ như enough time."
  ],
  [
    ["It was quite a long walk.","Chuyến đi bộ khá dài.",[["quite a long",[38]]]],
    ["It was rather a shock.","Điều đó khá sốc.",[["rather a shock",[41]]]],
    "Quite và rather có thể đứng trước a.", "A rather long walk cũng tự nhiên."
  ],
  [
    ["The view was absolutely stunning.","Cảnh đẹp tuyệt vời.",[["absolutely stunning",[42,87,107,132]]]],
    ["The lake was as clear as glass, so clear that we saw fish.","Hồ trong như kính, trong đến mức thấy cá.",[["as clear as glass",[43]]]],
    "Absolutely hợp tính từ cực mạnh, as … as so sánh ngang bằng.", "So … that nêu kết quả chứ không đo ngang bằng."
  ],
  [
    ["Our only concern is the former owner.","Điều duy nhất chúng tôi lo là chủ cũ.",[["only",[46]],["former",[54]]]],
    ["The child seems asleep.","Đứa trẻ có vẻ đang ngủ.",[["seems asleep",[48]],["asleep",[49]]]],
    "Former đứng trước danh từ, asleep thường sau động từ nối.", "Trước child dùng sleeping thay cho asleep."
  ],
  [
    ["The news made everyone nervous.","Tin tức khiến mọi người lo.",[["everyone nervous",[51]]]],
    ["Tell me something interesting.","Kể tôi nghe chuyện thú vị đi.",[["something interesting",[52]]]],
    "Tính từ theo sau tân ngữ của make hoặc đại từ bất định.", "Với danh từ thường nói an interesting story."
  ],
  [
    ["The delay was an absolute disaster, a sheer waste of time.","Chậm trễ là thảm họa, phí thời gian khủng khiếp.",[["an absolute disaster",[53]],["sheer waste",[56]]]],
    ["We replaced the broken lock.","Chúng tôi thay khóa hỏng.",[["broken",[55]]]],
    "Absolute nhấn mức độ, broken là phân từ chỉ trạng thái.", "Không đặt very trước danh từ để thay absolute."
  ],
  [
    ["My best friend won your biggest prize.","Bạn thân nhất của tôi giành giải lớn nhất của bạn.",[["My best friend",[57]],["your biggest",[65]]]],
    ["This is the biggest park in town.","Đây là công viên lớn nhất thị trấn.",[["the biggest park in",[58,59,67]],["biggest",[62]]]],
    "Từ sở hữu thay the. In giới hạn phạm vi.", "Big gấp đôi g trước est."
  ],
  [
    ["The red rope is the longest of the three.","Dây đỏ dài nhất trong ba dây.",[["the longest of",[60,61,63,75]]]],
    ["This is the happiest day in the safest town.","Đây là ngày vui nhất tại thị trấn an toàn nhất.",[["happiest",[64]],["safest",[66]]]],
    "Of giới hạn tập hợp, có thể lược danh từ đã rõ.", "Happy đổi y thành i, safe chỉ thêm st."
  ],
  [
    ["It's one of the most useful tools in our kit.","Đó là một trong các dụng cụ hữu ích nhất bộ.",[["one of the most useful tools",[68,69,71]]]],
    ["It's the best tool I've ever used.","Đó là dụng cụ tốt nhất tôi từng dùng.",[["the best tool I've ever used",[70]]]],
    "One of chọn một từ nhóm, ever nối với trải nghiệm.", "Sau one of dùng danh từ số nhiều."
  ],
  [
    ["This is the best place to stay near the lake.","Đây là chỗ ở tốt nhất gần hồ.",[["the best place to stay",[72,76,77]]]],
    ["That was by far our worst trip ever.","Đó đến nay là chuyến đi tệ nhất của chúng tôi.",[["by far our worst trip ever",[73,78]],["by far",[74]]]],
    "To V giới hạn mục đích, by far nhấn chênh lệch.", "Ever nhấn toàn khoảng thời gian đã xét."
  ],
  [
    ["I haven't the faintest idea.","Tôi chẳng biết chút nào.",[["the faintest idea",[79]]]],
    ["She showed not the slightest concern.","Cô không hề lo lắng.",[["not the slightest concern",[79]]]],
    "Faintest và slightest nhấn mức nhỏ nhất.", "Đây là cụm nhấn phủ định, tránh ghép hai từ phủ định."
  ],
  [
    ["We often work outside. We met here yesterday.","Chúng tôi thường làm ngoài trời. Hôm qua gặp nhau ở đây.",[["yesterday",[80,130]],["here",[81]],["often",[82,127]],["outside",[131]]]],
    ["We usually arrive early and stay here.","Chúng tôi thường đến sớm và ở lại đây.",[["early",[85]],["usually",[86,134]]]],
    "Tần suất thường đứng trước động từ chính, nơi và thời gian thường ở cuối.", "Sau be nói we are often early."
  ],
  [
    ["I really enjoy swimming now.","Giờ tôi rất thích bơi.",[["really enjoy",[84,88,113,129]]]],
    ["I really, really like it a lot.","Tôi thực sự rất thích điều đó.",[["a lot",[97,136]],["really, really",[98]]]],
    "Really trước động từ, a lot đứng sau tân ngữ.", "Lặp really hợp hội thoại hơn văn học thuật."
  ],
  [
    ["We set off very early and walked slowly.","Chúng tôi đi rất sớm và bước chậm.",[["slowly",[89,116,135]],["very early",[112,141]]]],
    ["She drove extremely carefully.","Cô lái xe cực kỳ cẩn thận.",[["extremely carefully",[99,118,142]]]],
    "Trạng từ mức độ đứng trước trạng từ thời gian hoặc cách thức.", "Very không bổ nghĩa trực tiếp cho drove."
  ],
  [
    ["First, wash the rice. Then add water.","Trước tiên vo gạo, sau đó thêm nước.",[["Then",[90]],["First",[92,117,128]]]],
    ["Meanwhile, heat the oil. Finally, add garlic.","Trong lúc đó đun dầu. Cuối cùng thêm tỏi.",[["Meanwhile",[100,133]],["Finally",[102]]]],
    "Then nối bước kế, meanwhile chỉ đồng thời.", "Đừng suy ra hai việc nối tiếp từ meanwhile."
  ],
  [
    ["Only Jo knew the answer.","Chỉ Jo biết đáp án.",[["Only Jo",[91]]]],
    ["Jo knew only the first answer.","Jo chỉ biết đáp án đầu.",[["only the first answer",[101]]]],
    "Vị trí only xác định phần bị giới hạn.", "Trong lời nói trọng âm cũng có thể xác định phạm vi."
  ],
  [
    ["She will probably win.","Có lẽ cô sẽ thắng.",[["probably",[93,103]]]],
    ["She has allegedly won twice and will certainly return.","Nghe nói cô thắng hai lần và chắc chắn sẽ trở lại.",[["certainly",[108]],["allegedly",[110,140]]]],
    "Probably đánh giá khả năng, allegedly giữ khoảng cách với nguồn tin.", "Allegedly không xác nhận tin là sai."
  ],
  [
    ["Fortunately, we found the key.","May thay chúng tôi tìm ra chìa.",[["Fortunately",[94,104,120,137]]]],
    ["Admittedly, the lock is old.","Phải thừa nhận khóa đã cũ.",[["Admittedly",[109]]]],
    "Trạng từ đầu câu thể hiện thái độ với cả mệnh đề.", "Khác với carefully chỉ cách làm."
  ],
  [
    ["The guests are upstairs already.","Khách đã ở trên lầu.",[["already",[95]],["upstairs",[96,114]]]],
    ["Eventually, everyone left reluctantly.","Cuối cùng mọi người miễn cưỡng ra về.",[["Eventually",[105]],["reluctantly",[106,119]]]],
    "Upstairs bổ sung nơi chốn cho be. Reluctantly chỉ cách thực hiện.", "Không cần thêm at trước upstairs."
  ],
  [
    ["It was almost a miracle that nearly everyone came.","Gần như kỳ diệu khi hầu hết mọi người đến.",[["almost a miracle",[115,121]],["nearly everyone",[122]]]],
    ["Almost every room was much warmer.","Hầu như phòng nào cũng ấm hơn hẳn.",[["Almost every",[123]],["much warmer",[125]]]],
    "Almost giới hạn cụm danh từ, nearly có thể bổ nghĩa cho đại từ.", "Every vẫn đòi danh từ số ít."
  ],
  [
    ["She spoke much more slowly today.","Hôm nay cô nói chậm hơn hẳn.",[["much more slowly",[124,143,144]]]],
    ["He spoke quite clearly enough for us to follow.","Anh nói đủ rõ để chúng tôi theo kịp.",[["quite clearly enough",[145,146]]]],
    "Much đứng trước dạng so sánh, enough sau trạng từ.", "Không dùng slowlier."
  ],
  [
    ["Never have I seen such fog.","Tôi chưa từng thấy sương như thế.",[["Never have I seen",[138]]]],
    ["Hardly had we left when it snowed.","Vừa đi thì trời đổ tuyết.",[["Hardly had we left",[139]]]],
    "Trạng từ phủ định đầu câu kéo trợ động từ lên trước chủ ngữ.", "Hardly đi với when, no sooner đi với than."
  ],
  [
    ["She spoke slowly, at a pace suitable for beginners.","Cô nói chậm, ở tốc độ phù hợp với người mới học.",[["slowly, at a pace suitable for beginners",[147]]]],
    ["She arrived much earlier than expected.","Cô đến sớm hơn dự kiến nhiều.",[["much earlier than expected",[148]]]],
    "Cụm at a pace … làm rõ cách hiểu slowly. Much đặt trước earlier, than expected cho biết mốc so sánh.", "Earlier so sánh thời gian, không dùng more earlier."
  ],
  [
    ["This fabric feels like silk. It is like satin.","Vải này sờ như lụa, giống sa tanh.",[["is like satin",[149]],["feels like",[159]]]],
    ["It looks as though it might tear.","Trông như sắp rách.",[["looks as though",[158,165]]]],
    "Like dẫn danh từ, as though dẫn mệnh đề.", "Like cũng dẫn mệnh đề trong văn nói."
  ],
  [
    ["She runs faster than I do and as fast as Ben.","Cô chạy nhanh hơn tôi và bằng Ben.",[["faster than I do",[150]],["as fast as Ben",[152]]]],
    ["Walking is safer than cycling here.","Ở đây đi bộ an toàn hơn đạp xe.",[["safer than cycling",[151,160]]]],
    "Sau than có thể là mệnh đề hoặc V-ing.", "Do thay động từ đã nêu."
  ],
  [
    ["I chose tea rather than coffee.","Tôi chọn trà thay vì cà phê.",[["tea rather than coffee",[153]]]],
    ["We walked rather than waiting for a bus.","Chúng tôi đi bộ thay vì chờ xe.",[["rather than waiting",[164]]]],
    "Rather than đối chiếu vật hoặc hành động.", "Cũng có thể dùng rather than wait."
  ],
  [
    ["This is the best meal that I've cooked.","Đây là bữa ngon nhất tôi từng nấu.",[["the best meal that",[154,161]]]],
    ["I cooked the best I could.","Tôi nấu tốt hết mức mình có thể.",[["the best I could",[166]]]],
    "Best bổ nghĩa cho danh từ hoặc cách làm.", "Could ở đây lược động từ cook."
  ],
  [
    ["It's too high to reach but low enough to see.","Quá cao để với nhưng đủ thấp để thấy.",[["too high to reach",[155]],["low enough to see",[162]]]],
    ["It was so high as to block the sun, so high that birds nested there.","Cao đến mức che nắng và có chim làm tổ.",[["so high that",[157]],["so high as to",[167]]]],
    "So … as to diễn đạt kết quả trang trọng.", "Sau that cần mệnh đề chia thì."
  ],
  [
    ["We use the same ink as Jo.","Chúng tôi dùng cùng loại mực với Jo.",[["the same ink as",[156]]]],
    ["We use the same ink as Jo does.","Chúng tôi dùng cùng loại mực Jo dùng.",[["the same ink as Jo does",[163]]]],
    "As có thể nối danh từ hoặc mệnh đề.", "Sau same thường dùng as, không dùng than."
  ],
  [
    ["She paused as if to listen.","Cô dừng như để lắng nghe.",[["as if to listen",[168]]]],
    ["She paused as if she had heard a noise.","Cô dừng như vừa nghe tiếng động.",[["as if she had heard",[165]]]],
    "To V gợi mục đích, had heard nhìn lại trước đó.", "Đổi chủ thể cần nêu rõ chủ ngữ."
  ],
  [
    ["I waved and sat down. Jo smiled and the train left.","Tôi vẫy tay rồi ngồi xuống. Jo mỉm cười và tàu rời đi.",[["and sat down",[170]],["Jo smiled and the train left",[169,172,259]]]],
    ["Wash the pears, peel them and slice them.","Rửa lê, gọt rồi cắt lát.",[["peel them and slice them",[171,174]]]],
    "Câu kể thứ nhất dùng chung chủ ngữ cho waved và sat. Câu mệnh lệnh thứ hai hướng tới người nghe, chủ ngữ you thường ẩn.", "Khi đổi chủ thể trong câu kể phải nêu rõ người mới. Có thể lặp I khi muốn nhấn."
  ],
  [
    ["Either we leave now or we miss lunch.","Hoặc đi ngay hoặc lỡ bữa.",[["Either we leave",[173,271]]]],
    ["Neither Jo nor Kim eats meat.","Cả Jo lẫn Kim đều không ăn thịt.",[["Neither Jo nor Kim",[175,268]]]],
    "Either mở lựa chọn, neither phủ định cả hai.", "Không thêm not sau neither."
  ],
  [
    ["Jo not only sings but also dances.","Jo không chỉ hát mà còn nhảy.",[["not only sings but also dances",[176,272]]]],
    ["Not only does Jo sing, but she also dances.","Jo chẳng những hát mà còn nhảy.",[["Not only does Jo sing",[177,273]]]],
    "Đưa not only lên đầu mệnh đề thì đảo trợ động từ.", "Chỉ đảo vế đầu."
  ],
  [
    ["I didn't go, nor did Jo.","Tôi không đi, Jo cũng vậy.",[["nor did Jo",[178,274]]]],
    ["I wasn't there. Neither was Kim.","Tôi không ở đó, Kim cũng không.",[["Neither was Kim",[274]]]],
    "Dùng lại trợ động từ hay be theo vế trước.", "Không ghép neither với wasn't trong lời đồng tình."
  ],
  [
    ["I am ready but she isn't.","Tôi sẵn sàng còn cô ấy chưa.",[["am ready",[179]],["isn't",[180]]]],
    ["I do like tea, but I don't like milk.","Tôi thực sự thích trà nhưng không thích sữa.",[["don't like",[181]],["do like",[185]]]],
    "Be tự nhận not. Do hỗ trợ phủ định hoặc nhấn mạnh.", "Sau do giữ nguyên mẫu."
  ],
  [
    ["I can read but I cannot write.","Tôi đọc được nhưng chưa viết được.",[["can read",[182]],["cannot write",[184]]]],
    ["I haven't finished yet.","Tôi chưa xong.",[["haven't finished",[183]]]],
    "Đặt not sau trợ động từ thứ nhất.", "Have chỉ sở hữu thường dùng don't have."
  ],
  [
    ["Hold the rail. Don't let go.","Bám tay vịn. Đừng buông.",[["Hold the rail",[186,187]],["Don't let go",[189,191]]]],
    ["Do come again. Take care!","Nhớ ghé lại nhé. Giữ gìn sức khỏe!",[["Take care",[188]],["Do come",[192,193]]]],
    "Do tăng lực lời mời, don't ngăn hành động.", "Take care cũng là lời chào kết."
  ],
  [
    ["Let's not rush. Let's wait.","Đừng vội. Ta chờ nhé.",[["Let's wait",[190]],["Let's not rush",[195]]]],
    ["Let me explain first.","Để tôi giải thích trước.",[["Let me",[194]]]],
    "Let's gồm cả người nghe, let me nêu riêng người nói.", "Dùng let's not khi đề nghị tránh làm."
  ],
  [
    ["See Appendix B. Do not omit this step.","Xem phụ lục B. Không được bỏ bước này.",[["Do not omit",[196]],["See Appendix B",[199]]]],
    ["Skip this step and the test will fail.","Bỏ bước này thì kiểm thử sẽ thất bại.",[["Skip this step and",[200]]]],
    "Chỉ dẫn trực tiếp khác điều kiện ngầm.", "And cũng có thể chỉ trình tự."
  ],
  [
    ["Let them choose their own route.","Cứ để họ tự chọn đường.",[["Let them",[197,201]]]],
    ["Don't you let them drive!","Đừng có để họ lái xe!",[["Don't you let them",[198,202,1203]]]],
    "Let trao quyền, don't you nhấn cảnh cáo.", "Sau let dùng tân ngữ rồi động từ trần."
  ],
  [
    ["Are you ready? Have you packed?","Bạn sẵn sàng chưa? Đã gói đồ chưa?",[["Are you ready",[203]],["Have you packed",[204]]]],
    ["Do you usually walk? Can you drive?","Bạn thường đi bộ à? Bạn biết lái xe không?",[["Do you usually walk",[205,211]],["Can you drive",[206]]]],
    "Đảo be hoặc trợ động từ, chèn do nếu cần.", "Usually đứng giữa chủ ngữ và động từ chính."
  ],
  [
    ["Why didn't you call? Where were you?","Sao không gọi? Lúc đó bạn ở đâu?",[["Where were you",[207]],["Why didn't you call",[208]]]],
    ["Haven't you already called?","Chẳng phải bạn đã gọi rồi sao?",[["Haven't you already called",[209,213]]]],
    "Why yêu cầu lý do, câu hỏi phủ định kiểm tra kỳ vọng.", "Yes, I have xác nhận đã gọi."
  ],
  [
    ["Whose dog broke the vase?","Chó của ai làm vỡ bình?",[["Whose dog",[210,212]]]],
    ["Which vase did the dog break?","Chó làm vỡ bình nào?",[["Which vase",[212]]]],
    "Whose hỏi sở hữu, which chọn trong tập.", "Hỏi chủ ngữ không cần did."
  ],
  [
    ["What a pity that we missed it! What a day!","Tiếc quá ta bỏ lỡ! Thật là một ngày khó quên!",[["What a day",[214]],["What a pity",[215]]]],
    ["How lovely! Isn't it beautiful!","Đáng yêu quá! Đẹp quá phải không!",[["How lovely",[216]],["Isn't it beautiful",[218]]]],
    "What dẫn cụm danh từ, how nhấn tính chất.", "Câu hỏi phủ định có thể là cảm thán."
  ],
  [
    ["How fast she runs! How strong she is!","Cô chạy nhanh thật! Cô khỏe thật!",[["How strong she is",[217]],["How fast she runs",[220]]]],
    ["How I miss those days!","Tôi nhớ những ngày ấy biết bao!",[["How I miss",[219]]]],
    "How nhấn cách thức, tính chất hoặc cả sự tình.", "Cảm thán không đảo chủ ngữ."
  ],
  [
    ["Jo, who lives nearby, owns a van, which is blue.","Jo sống gần đây, có xe tải nhỏ màu xanh.",[["who lives nearby",[221]],["which is blue",[223]]]],
    ["The man who called owns the van which broke down.","Người gọi sở hữu chiếc xe bị hỏng.",[["who called",[222]],["which broke down",[224]]]],
    "Dấu phẩy tách thông tin bổ sung.", "Không dùng that trong mệnh đề quan hệ bổ sung."
  ],
  [
    ["The map that I bought matches the map I saw and the one which you sent.","Bản đồ tôi mua giống bản tôi thấy và bản bạn gửi.",[["that I bought",[225]],["which you sent",[227]],["the map I saw",[228]]]],
    ["The map, which I bought online, is torn.","Bản đồ tôi mua qua mạng bị rách.",[["which I bought online",[226]]]],
    "Đại từ tân ngữ có thể lược ở mệnh đề xác định.", "Sau dấu phẩy không lược."
  ],
  [
    ["Kim, who I spoke to, agreed.","Kim, người tôi đã nói chuyện cùng, đồng ý.",[["who I spoke to",[229,236]]]],
    ["The person that I spoke to agreed.","Người tôi nói chuyện cùng đồng ý.",[["that I spoke to",[230,235,236]]]],
    "Giới từ có thể nằm cuối mệnh đề.", "Trang trọng dùng to whom, tránh to that."
  ],
  [
    ["I met a girl whose name means peace.","Tôi gặp cô bé có tên nghĩa là bình an.",[["whose name",[231,238]]]],
    ["Jo, whose bike was stolen, walked.","Jo bị mất xe nên đi bộ.",[["whose bike was stolen",[237]]]],
    "Whose biểu thị sở hữu ở cả hai loại mệnh đề.", "Phân biệt với who's là who is hoặc who has."
  ],
  [
    ["This is the town where we met and May was the month when we left.","Đây là thị trấn chúng tôi gặp nhau, tháng Năm là tháng chúng tôi đi.",[["the town where we met",[232]],["the month when",[234]]]],
    ["The reason why he left was unclear, which upset us.","Lý do anh đi không rõ, điều đó làm chúng tôi buồn.",[["The reason why",[233]],["which upset us",[239]]]],
    "Where, when, why lần lượt chỉ nơi, thời gian, lý do.", "Which sau dấu phẩy có thể nhận xét cả ý trước."
  ],
  [
    ["We stopped because it rained when we left.","Chúng tôi dừng vì trời mưa lúc ra đi.",[["because it rained",[240,276,277]],["when we left",[242]]]],
    ["We'll go if it clears unless it's too late.","Nếu trời quang ta sẽ đi trừ khi quá muộn.",[["if it clears",[241,278]],["unless",[249]]]],
    "Because giải thích lý do, if đặt điều kiện.", "Unless đã mang nghĩa nếu không."
  ],
  [
    ["I whispered so that nobody would wake up.","Tôi thì thầm để không ai thức giấc.",[["so that",[243,245,280]]]],
    ["Although I was tired, I stayed since she needed me.","Dù mệt tôi ở lại vì cô cần tôi.",[["since",[244]],["Although",[246,279]]]],
    "So that chỉ mục đích, although nhượng bộ.", "Since cũng có thể chỉ thời gian."
  ],
  [
    ["After being briefed, read the notes before leaving.","Sau khi được phổ biến hãy đọc ghi chú trước khi đi.",[["before leaving",[247]],["After being briefed",[248]]]],
    ["Not knowing the route, I followed Jo.","Không biết đường nên tôi theo Jo.",[["Not knowing",[251,254]]]],
    "After being là bị động, not phủ định cụm V-ing.", "Chủ thể ngầm thường trùng chủ ngữ chính."
  ],
  [
    ["If asked, show your pass.","Nếu được hỏi hãy trình thẻ.",[["If asked",[250,253]]]],
    ["Though injured, he finished the race.","Dù bị thương anh vẫn về đích.",[["Though injured",[255]]]],
    "Lược chủ ngữ và be với phân từ bị động.", "Không lược nếu chủ thể đổi."
  ],
  [
    ["Were I to resign, Jo would take over.","Nếu tôi từ chức Jo sẽ tiếp quản.",[["Were I to resign",[252,256,1126]]]],
    ["Should you need help, call us.","Nếu cần giúp hãy gọi.",[["Should you need help",[1124]]]],
    "Were to giả định xa, should mở khả năng.", "Khi đảo thì bỏ if."
  ],
  [
    ["Tea and coffee, hot or cold, are available in the hall and on the patio.","Có trà và cà phê nóng hoặc lạnh trong sảnh và ngoài sân.",[["and coffee",[257]],["in the hall and on the patio",[258]],["Tea and coffee",[261]]]],
    ["We tried. But we failed.","Chúng tôi thử nhưng thất bại.",[["But",[260,262]]]],
    "And nối bổ sung, but dẫn trái kỳ vọng.", "Liên từ có thể mở câu mới."
  ],
  [
    ["We need pens as well as paper, plus glue.","Cần bút cùng giấy và thêm keo.",[["as well as paper",[263]],["plus glue",[264]]]],
    ["We have pens. Plus, we have glue.","Có bút rồi, thêm nữa có keo.",[["Plus, we have",[265]]]],
    "Plus có thể thêm vật hoặc cả ý.", "Plus đầu câu thiên về hội thoại."
  ],
  [
    ["Choose either tea or juice. Both tea and juice cost a dollar.","Chọn trà hoặc nước quả. Cả hai đều giá một đô.",[["either tea or juice",[266]],["Both tea and juice",[267]]]],
    ["We worked both at home and abroad.","Chúng tôi làm cả trong nước lẫn nước ngoài.",[["both at home and abroad",[269]]]],
    "Both lấy cả hai, either đưa lựa chọn.", "Đặt hai vế song song."
  ],
  [
    ["It was late, and yet we stayed.","Muộn vậy mà chúng tôi vẫn ở lại.",[["and yet",[270,275]]]],
    ["However late it gets, we'll stay.","Dù muộn thế nào ta cũng ở lại.",[["However late",[281]]]],
    "Yet nối hai sự thật, however nêu mọi mức độ.", "However đứng riêng có thể nghĩa là tuy nhiên."
  ],
  [
    ["It helps in that it saves time.","Nó hữu ích ở chỗ tiết kiệm thời gian.",[["in that",[282]]]],
    ["It helps because it's simple.","Nó hữu ích vì đơn giản.",[["because",[244]]]],
    "In that giới hạn khía cạnh, because nêu lý do.", "Không dùng in that chỉ thời gian."
  ],
  [
    ["I saw a very small bird and an owl.","Tôi thấy chim nhỏ xíu và một con cú.",[["a very small bird",[283,284,285]]]],
    ["The smallest bird sat on the red gate.","Con chim nhỏ nhất đậu trên cổng đỏ.",[["on the red gate",[286]],["the red gate",[289]],["The smallest bird",[290]]]],
    "A giới thiệu, the xác định đối tượng.", "Chọn an theo âm đầu của từ kế tiếp."
  ],
  [
    ["Children go to school by bus. Music helps them.","Trẻ đi học bằng xe buýt. Nhạc giúp các em.",[["to school",[287]],["Children",[288]],["by bus",[292]],["Music",[293]]]],
    ["We walked to the school to fix its roof.","Chúng tôi đến ngôi trường để sửa mái.",[["to the school",[286]]]],
    "School chỉ hoạt động đi học có thể bỏ mạo từ.", "Chỉ tòa nhà cụ thể thường có the."
  ],
  [
    ["May I have another cup?","Cho tôi thêm một tách nhé?",[["another cup",[291,294]]]],
    ["Try another key. The other one is bent.","Thử chìa khác đi. Chiếc còn lại cong rồi.",[["another key",[295]],["The other one",[296]]]],
    "Another có thể là thêm một hoặc khác, the other là cái còn lại đã xác định.", "Another thường đi với danh từ số ít."
  ],
  [
    ["The more I read, the faster I learn.","Càng đọc tôi càng học nhanh.",[["The more I read",[297]]]],
    ["I'm learning faster and faster.","Tôi học ngày càng nhanh.",[["faster and faster",[24]]]],
    "Hai thang biến đổi cùng nhau khác một thang tăng dần.", "The ở đây đánh dấu mức độ so sánh."
  ],
  [
    ["Try this tea in this cup this evening.","Tối nay thử trà này trong tách này nhé.",[["this cup",[298,299]],["this evening",[300]],["this tea",[301,302]]]],
    ["Pass me that cup over there.","Đưa tôi tách kia.",[["that cup",[303,305,306]]]],
    "This gần, that xa, đều đi với danh từ số ít.", "This cũng đi với danh từ không đếm được."
  ],
  [
    ["We moved this morning. That move was hard. This change matters.","Sáng nay ta chuyển nhà. Lần chuyển ấy thật vất vả. Thay đổi này quan trọng.",[["This change",[304]],["That move",[307]],["this morning",[314]]]],
    ["I met this friend of yours on the train.","Tôi gặp một anh bạn của bạn trên tàu ấy.",[["this friend of yours",[315,316]]]],
    "This dẫn lại, định thời hoặc giới thiệu nhân vật khi kể.", "This morning có thể đã qua."
  ],
  [
    ["Look at these boots. These boots are new, but those boots we tried yesterday are old.","Nhìn đôi này đi. Đôi này mới nhưng đôi kia ta thử hôm qua đã cũ.",[["these boots",[308,309]],["These boots",[310]],["those boots we tried yesterday",[312]]]],
    ["Take those boots away! I hate them.","Mang đôi ủng kia đi! Tôi ghét chúng.",[["those boots",[311,313]],["Take those boots away",[317]]]],
    "These và those chỉ số nhiều. Those có thể tạo khoảng cách cảm xúc.", "Khoảng cách không nhất thiết là vật lý."
  ],
  [
    ["Jo's parents brought their dog and my cat.","Bố mẹ Jo mang chó của họ và mèo của tôi.",[["my cat",[318]],["Jo's parents",[319]],["their dog",[321]]]],
    ["The children's dog wagged its tail.","Chó của bọn trẻ vẫy đuôi.",[["The children's dog",[322]],["its tail",[323]]]],
    "Danh từ số nhiều bất quy tắc vẫn có thể thêm 's.", "Its sở hữu không có dấu nháy."
  ],
  [
    ["Each of our guests brought their own towel.","Mỗi khách mang khăn riêng.",[["Each of our guests",[320]],["their own",[324]]]],
    ["One must keep one's promises.","Người ta phải giữ lời.",[["one's",[327]]]],
    "Their có thể quy chiếu số ít, one's hợp giọng trang trọng.", "Sau each of dùng cụm danh từ số nhiều."
  ],
  [
    ["The teachers' room is near James' office.","Phòng giáo viên gần văn phòng James.",[["teachers' room",[325]],["James' office",[328]]]],
    ["We met at Jo's sister's after lunch.","Chúng tôi gặp ở nhà chị Jo sau bữa trưa.",[["Jo's sister's",[329,330]]]],
    "Có thể lược danh từ nơi ở sau sở hữu cách.", "James's cũng đúng theo quy ước khác."
  ],
  [
    ["This is the King of Spain's portrait.","Đây là chân dung vua Tây Ban Nha.",[["the King of Spain's",[326]]]],
    ["This is the king's portrait.","Đây là chân dung nhà vua.",[["the king's",[319]]]],
    "Dấu sở hữu gắn cuối cả cụm danh từ.", "Cụm quá dài thường rõ hơn với of."
  ],
  [
    ["Every child got a book and a few pens.","Mỗi trẻ nhận một sách và vài bút.",[["a few pens",[331,333]],["Every child",[332]]]],
    ["Each student got some paper and some pencils.","Mỗi học sinh nhận ít giấy và bút chì.",[["some paper and some pencils",[334]],["Each student",[335]]]],
    "Every và each chọn số ít, some linh hoạt hơn.", "A few cần danh từ đếm được số nhiều."
  ],
  [
    ["How much rice and how many eggs do we need? We don't have much rice or many eggs.","Cần bao nhiêu gạo và mấy quả trứng? Ta không có nhiều gạo hay nhiều trứng.",[["don't have much",[336]],["or many eggs",[337]],["How much rice",[343]],["how many eggs",[345]]]],
    ["There are so many eggs and so much rice, but too much salt.","Có rất nhiều trứng và gạo nhưng quá nhiều muối.",[["so many eggs",[338]],["too much salt",[344]]]],
    "Many đếm vật, much đo lượng.", "Too much hàm ý vượt ngưỡng."
  ],
  [
    ["Almost all of the guests left. Several of them called.","Gần hết khách đã đi. Vài người gọi.",[["Almost all of the guests",[339,346,347]],["Several of them",[340]]]],
    ["We have plenty of cups and time but only a bit of tea.","Ta thừa cốc và thời gian nhưng chỉ ít trà.",[["a bit of tea",[341]],["plenty of",[342]]]],
    "Of nối lượng với nhóm xác định.", "Bỏ of trong most guests."
  ],
  [
    ["Few people came and little food was served despite tons of promises.","Ít người đến và ít đồ ăn dù đã hứa rất nhiều.",[["Few people",[348]],["tons of",[351]]]],
    ["Many a guest has complained.","Đã có biết bao khách phàn nàn.",[["Many a guest has",[352]]]],
    "Few đếm người, little đo lượng. Tons of có thể nói quá.", "Many a đi với danh từ và động từ số ít."
  ],
  [
    ["Neither key works. Try either lock.","Không chìa nào dùng được. Thử ổ nào cũng được.",[["Neither key",[349]]]],
    ["Neither of the keys fits either of the locks.","Không chìa nào vừa một trong hai ổ.",[["Neither of the keys",[350]]]],
    "Sau of cần nhóm số nhiều xác định.", "Văn nói đôi khi dùng động từ số nhiều sau neither of."
  ],
  [
    ["I shall be teaching at six. Jo will be helping. I won't be driving.","Sáu giờ tôi sẽ đang dạy. Jo phụ giúp. Tôi không lái xe.",[["will be helping",[353,354]],["shall be teaching",[355]],["won't be driving",[356]]]],
    ["Will you be using the car? I might be visiting Dad.","Bạn có dùng xe không? Có lẽ tôi đi thăm bố.",[["Will you be using",[357,358]],["might be visiting",[359]]]],
    "Tiếp diễn đặt người nghe vào kế hoạch, làm câu hỏi bớt thúc ép.", "Shall với I trang trọng hơn will."
  ],
  [
    ["The bus is about to leave.","Xe sắp chạy ngay.",[["is about to leave",[360,363]]]],
    ["The bus is due to leave at ten. You are to board now.","Xe dự kiến chạy lúc mười giờ. Bạn phải lên ngay.",[["is due to leave",[361,365,474]],["are to board",[362,364]]]],
    "About to sát thời điểm, due to theo lịch, be to có thể ra lệnh.", "Due to + danh từ cũng chỉ nguyên nhân."
  ],
  [
    ["I was going to quit, but I knew I would miss Jo.","Tôi định nghỉ nhưng biết sẽ nhớ Jo.",[["was going to quit",[366,403,405,407]],["would miss",[367,630]]]],
    ["I was about to leave, on the point of crying. My train was due to depart.","Tôi sắp đi, sắp khóc. Tàu đã đến giờ chạy.",[["was about to leave",[368]],["on the point of crying",[369]],["was due to depart",[370]]]],
    "Điểm nhìn quá khứ hướng về việc sau đó.", "Dự định chưa chắc thành hiện thực."
  ],
  [
    ["By May I will have been teaching for a year. Jo won't have been working here that long.","Đến tháng Năm tôi sẽ dạy tròn năm. Jo chưa làm lâu thế.",[["will have been teaching",[371,373]],["won't have been working",[372]]]],
    ["She will have been waiting for hours by now, I expect.","Tôi đoán đến giờ cô đã chờ hàng tiếng.",[["will have been waiting",[374]]]],
    "By May nhìn tới tương lai, by now suy đoán hiện tại.", "Trạng thái thường dùng hoàn thành đơn."
  ],
  [
    ["Will you have finished by noon? I'll already have left, but Jo won't have arrived.","Trưa bạn xong chưa? Tôi sẽ đi rồi nhưng Jo chưa đến.",[["already have left",[375,377,378]],["won't have arrived",[376]],["Will you have finished",[381]]]],
    ["You will have noticed the change, I trust.","Hẳn quý vị đã thấy thay đổi.",[["will have noticed",[379,380]]]],
    "Hoàn thành trước hạn khác giả định lịch sự về việc đã xảy ra.", "Không phải mọi will have đều nói tương lai."
  ],
  [
    ["I will apply tomorrow. I won't wait.","Mai tôi sẽ nộp. Tôi không chờ.",[["will apply",[382,383,388,603,604,608]],["won't wait",[385,606]]]],
    ["I shall call now. I shan't stay.","Tôi gọi ngay. Tôi sẽ không ở lại.",[["shall call",[384,394,567]],["shan't stay",[395,573]]]],
    "Will phổ biến, shall trang trọng hơn với I và we.", "Shan't là shall not, ít dùng ở Mỹ."
  ],
  [
    ["Shall I help? Shall we go? What shall I do?","Để tôi giúp nhé? Ta đi chứ? Tôi nên làm gì?",[["Shall I help",[386,387,568,569]],["Shall we go",[390,570]],["What shall I do",[572]]]],
    ["Will you help me, please? Of course I will.","Bạn giúp tôi nhé? Tất nhiên rồi.",[["Will you help",[389,607,609,610,613]],["Of course I will",[391]]]],
    "Shall I đề nghị giúp, will you nhờ người nghe.", "Will trong câu trả lời có thể thay cả hành động."
  ],
  [
    ["If it rains, we'll meet at six as agreed. The roads will flood.","Nếu mưa ta sẽ gặp lúc sáu như đã hẹn. Đường sẽ ngập.",[["we'll meet",[392,605,611,1109]],["will flood",[393,612]]]],
    ["If we persist, we shall succeed. We shall build a lasting school.","Nếu kiên trì ta sẽ thành công. Ta quyết xây trường bền vững.",[["shall build",[396,571]],["we shall succeed",[397,575,576]]]],
    "Cả hai diễn đạt kế hoạch hay dự báo, shall tạo giọng trang trọng.", "Mệnh đề if thông thường dùng hiện tại."
  ],
  [
    ["Are you going to move? I'm going to stay. I'm not going to sell.","Bạn định chuyển à? Tôi định ở lại, không bán.",[["going to stay",[398,400,406]],["Are you going to move",[399]],["not going to sell",[402]]]],
    ["Look! It is going to be a rough flight.","Nhìn kìa! Chuyến bay sẽ xóc đây.",[["is going to be",[401,408]]]],
    "Going to diễn đạt ý định hoặc dự báo theo dấu hiệu.", "Dự báo không đòi chủ thể có ý định."
  ],
  [
    ["We are definitely going to gradually reduce fees.","Chắc chắn chúng tôi sẽ giảm phí dần.",[["definitely going to gradually reduce",[404,410,411]]]],
    ["Jo said she was going to resign.","Jo nói cô định từ chức.",[["was going to resign",[409]]]],
    "Definitely đánh giá cả dự định, gradually miêu tả cách giảm.", "Có thể giữ is nếu dự định vẫn còn đúng."
  ],
  [
    ["Who are you meeting tomorrow? I'm seeing Jo. Are you coming too?","Mai bạn gặp ai? Tôi gặp Jo. Bạn cũng đến chứ?",[["seeing Jo",[412,414,416]],["Are you coming",[413]],["Who are you meeting",[415,417]]]],
    ["I hope she arrives when the train leaves. Call as soon as it departs. I'll be home by the time you arrive.","Mong cô tới khi tàu chạy. Gọi ngay khi tàu đi. Lúc bạn đến tôi sẽ ở nhà.",[["when the train leaves",[418]],["I hope she arrives",[419]],["the train leaves",[420]],["as soon as it departs",[421]],["by the time you arrive",[422]]]],
    "Tiếp diễn cho hẹn riêng, hiện tại đơn cho lịch và mệnh đề thời gian.", "Sau when hỏi trực tiếp vẫn dùng được will."
  ],
  [
    ["I suggest we leave early. I insist we take a map.","Tôi đề nghị đi sớm và nhất quyết mang bản đồ.",[["we leave",[423]]]],
    ["Only when it clears will we leave.","Chỉ khi quang trời ta mới đi.",[["Only when it clears will we leave",[424]]]],
    "Only when kéo will lên đầu mệnh đề chính.", "Không đảo trong mệnh đề when."
  ],
  [
    ["I'm sure that it's important that we listen.","Tôi chắc lắng nghe là điều quan trọng.",[["sure that",[425,471]],["important that",[426]]]],
    ["If possible, it would be wise for us to wait.","Nếu được, ta nên chờ.",[["If possible",[427]],["would be wise",[428]],["for us to wait",[429]]]],
    "That dẫn mệnh đề, for đánh dấu chủ thể của to V.", "If possible lược it is."
  ],
  [
    ["It seems fairly likely that we'll win, but I'm not certain that we will.","Có vẻ ta khá dễ thắng nhưng tôi chưa chắc.",[["seems fairly likely that",[430,431,434]],["not certain that",[484]]]],
    ["It's absolutely clear that she's eager to help.","Rõ ràng cô rất muốn giúp.",[["eager to help",[432]],["absolutely clear that",[433,435]]]],
    "Seems và fairly làm nhẹ, absolutely tăng mức cam kết.", "Not certain không có nghĩa chắc chắn sai."
  ],
  [
    ["I can swim but can't dive. This lake can sometimes freeze.","Tôi biết bơi nhưng không biết lặn. Hồ đôi khi đóng băng.",[["can swim",[436,439]],["can't dive",[437]],["can sometimes freeze",[441,445,446]]]],
    ["Can I help? Can you wait? You can sit here.","Tôi giúp nhé? Chờ được không? Bạn có thể ngồi đây.",[["Can I help",[438,440]],["Can you wait",[442]],["can sit",[443]]]],
    "Can diễn đạt khả năng, đề nghị, yêu cầu hay cho phép.", "Phân biệt vai người làm trong câu hỏi."
  ],
  [
    ["Can't you listen? Can that really be Jo?","Bạn không chịu nghe à? Lẽ nào đó là Jo?",[["Can't you listen",[444,451]],["Can that really be",[447,450]]]],
    ["Fog can easily be mistaken for smoke and can sometimes spread quickly.","Sương dễ bị nhầm với khói và có thể lan nhanh.",[["can easily be mistaken",[448,453,454]],["can sometimes spread",[449]]]],
    "Câu hỏi có thể tỏ trách móc hoặc bất ngờ. Bị động cần be.", "Can chỉ xu hướng chung khác may cho lần cụ thể."
  ],
  [
    ["As you can see, he can't have signed it.","Như bạn thấy anh không thể đã ký.",[["can't have signed",[452]],["As you can see",[455]]]],
    ["How can we ignore this evidence?","Làm sao ta bỏ qua chứng cứ này được?",[["How can we",[456]]]],
    "Can't have loại trừ quá khứ, how can gợi suy ngẫm.", "Can't have khác wasn't allowed to."
  ],
  [
    ["Dare he speak? He dare not, but I dare speak up.","Anh dám nói không? Anh không dám nhưng tôi dám lên tiếng.",[["I dare speak up",[457]],["dare not",[458]],["dare speak up",[459]],["Dare he speak",[461]]]],
    ["How dare you laugh! I dare say he didn't dare object.","Sao bạn dám cười! Tôi đoán anh không dám phản đối.",[["I dare say",[460]],["How dare you",[462]],["didn't dare object",[463]]]],
    "Dare tình thái tự đảo, dạng thường dùng did.", "I dare say còn có nghĩa tôi đoán."
  ],
  [
    ["I was able to escape. I may be allowed to return and will be able to work.","Tôi đã thoát. Có thể được phép về và sẽ làm việc được.",[["will be able to work",[464]],["may be allowed to",[465]],["was able to escape",[466,469]],["be allowed to",[467]]]],
    ["The room was supposed to be quiet. We're meant to rest. The owner is supposed to be rich.","Phòng lẽ ra yên tĩnh. Ta nên nghỉ. Nghe nói chủ giàu.",[["was supposed to be",[468,476]],["meant to rest",[475]],["is supposed to be rich",[477]]]],
    "Able chỉ năng lực, supposed chỉ kỳ vọng hoặc lời đồn.", "Không ghép will can."
  ],
  [
    ["Jo is more likely to win than I am. She's bound to qualify. She's certain to win a medal.","Jo dễ thắng hơn tôi. Cô chắc sẽ qua vòng. Cô chắc chắn sẽ giành huy chương.",[["more likely to win",[470,472,473]],["bound to qualify",[478]],["certain to win",[480]]]],
    ["Be sure to register. We're obliged to pay and may be forced to wait. Fees are set to rise.","Nhớ đăng ký. Ta buộc trả tiền và có thể phải chờ. Phí sắp tăng.",[["Be sure to register",[479]],["obliged to pay",[481]],["be forced to wait",[482]],["are set to rise",[483]]]],
    "Bound to dự đoán mạnh, obliged to nói nghĩa vụ.", "Be sure to trong mệnh lệnh là lời nhắc."
  ],
  [
    ["She's not likely to go.","Cô ấy ít khả năng đi.",[["not likely to go",[485]]]],
    ["She's likely not to go.","Có khả năng cô không đi.",[["likely not to go",[486]]]],
    "Vị trí not thay đổi phạm vi phủ định.", "Không suy ra xác suất chính xác."
  ],
  [
    ["Do I have to pay? I hate to have to ask. I don't have to stay.","Tôi phải trả tiền à? Tôi ghét phải hỏi. Tôi không cần ở lại.",[["Do I have to pay",[487,489,490]],["don't have to",[488]],["to have to",[492]]]],
    ["I have to admit you have to try this cake.","Phải công nhận bạn nhất định nên thử bánh này.",[["have to admit",[491]],["have to try",[493]]]],
    "Have to nêu bắt buộc hoặc gợi ý mạnh.", "Don't have to không phải cấm."
  ],
  [
    ["It has to have been a mistake. It had to be Jo.","Chắc hẳn đã nhầm. Hẳn là Jo.",[["has to have been",[494,495]]]],
    ["Applicants had to have finished school before June.","Ứng viên phải học xong trước tháng Sáu.",[["had to have finished",[496]]]],
    "Hoàn thành sau have to có thể là suy luận hoặc điều kiện phải đáp ứng.", "Xét căn cứ và quy định trong ngữ cảnh."
  ],
  [
    ["We may well win but may not qualify.","Ta rất có thể thắng nhưng có thể không qua vòng.",[["may well win",[497,498,500,504,509]],["may not qualify",[499]]]],
    ["May I ask you to wait? You may sit here. You may leave now.","Xin bạn chờ được không? Bạn được ngồi đây. Giờ hãy đi đi.",[["may sit",[501]],["May I ask",[502,508]],["may leave",[505]]]],
    "May vừa chỉ khả năng vừa trao quyền.", "May not có thể cấm hoặc nói điều có thể không xảy ra."
  ],
  [
    ["As you may have heard, he may not have returned.","Như bạn có thể đã nghe, có lẽ anh chưa về.",[["As you may have heard",[503,506]],["may not have returned",[510]]]],
    ["It may seem odd, but it may be safer.","Nghe có vẻ lạ nhưng có lẽ an toàn hơn.",[["may seem",[507,512]],["may be safer",[513]]]],
    "May have nhìn lại, may … but nhượng bộ.", "May be là hai từ khi be là động từ."
  ],
  [
    ["We may as well walk.","Thôi đi bộ cũng được.",[["may as well walk",[511]]]],
    ["We might as well stay.","Thôi ở lại cũng được.",[["might as well stay",[528]]]],
    "Hai dạng gợi lựa chọn thực tế.", "Bỏ as sẽ chuyển sang dự đoán."
  ],
  [
    ["She said she might come but might not stay.","Cô nói có thể đến nhưng chưa chắc ở lại.",[["might come",[514,515,517]],["might not stay",[516]]]],
    ["Might I suggest you call? You might be a little kinder.","Cho tôi đề nghị bạn gọi nhé? Bạn có thể tử tế hơn chút đấy.",[["Might I suggest",[518,522]],["might be a little kinder",[526]]]],
    "Might gợi khả năng hoặc làm nhẹ đề nghị.", "Lời gợi ý cũng có thể ngầm phê bình."
  ],
  [
    ["As you might have guessed, he might have left or might not have heard.","Như bạn có thể đoán, anh có thể đã đi hoặc không nghe thấy.",[["might have left",[519,520]],["As you might have guessed",[521]],["might not have heard",[523,524]]]],
    ["Try as I might, I lost. I might have lost, but I learned a lot.","Dù cố vẫn thua. Tôi có thể thua nhưng học được nhiều.",[["might have lost",[525]],["Try as I might",[527]]]],
    "Might have nêu khả năng cũ, might … but an ủi.", "Try as I might là mẫu nhượng bộ cố định."
  ],
  [
    ["You must always sign in. You mustn't share badges.","Luôn phải đăng ký vào. Cấm dùng chung thẻ.",[["must always sign",[529,531,534,537,545,546]],["mustn't share",[530]]]],
    ["Must I stay? You must visit us and try the soup!","Tôi phải ở à? Nhất định đến chơi và thử súp nhé!",[["must visit",[536,538]],["Must I stay",[540]]]],
    "Must có thể quy định hoặc nhiệt tình mời.", "Mustn't không có nghĩa không cần."
  ],
  [
    ["Must we leave? Yes, we must. Must go!","Phải đi à? Phải. Đi thôi!",[["we must",[532]],["Must go",[533]]]],
    ["Lost again? Must have missed the turn. We must have gone too far.","Lại lạc à? Hẳn đã lỡ chỗ rẽ. Ta đi quá xa rồi.",[["must have gone",[539,543]],["Must have missed",[547]]]],
    "Có thể lược động từ đã rõ hoặc chủ ngữ trong đối thoại.", "Văn viết đầy đủ nên giữ chủ ngữ."
  ],
  [
    ["I must admit it must surely be true. I must stress this.","Tôi phải thừa nhận chắc điều đó đúng. Tôi phải nhấn mạnh việc này.",[["must surely be",[535,541,550]],["I must admit",[542]],["must stress",[544]]]],
    ["Never must we forget that it must not have been easy.","Đừng bao giờ quên rằng hẳn lúc đó không dễ dàng.",[["Never must we forget",[548]],["must not have been",[549]]]],
    "Never đầu câu đảo must, must not have been suy luận về quá khứ.", "Can't have been cũng rất thường gặp."
  ],
  [
    ["You needn't hurry. You needn't have run.","Bạn không cần vội. Lúc nãy chạy là thừa.",[["needn't hurry",[551,552]],["needn't have run",[553]]]],
    ["Need I say more?","Tôi có cần nói thêm không?",[["Need I say",[554,555]]]],
    "Need tình thái dùng khi phủ định và hỏi tu từ.", "Needn't have run hàm ý đã chạy."
  ],
  [
    ["We really ought to call. Yes, we ought to.","Ta thực sự nên gọi. Đúng vậy.",[["really ought to call",[556,557,561]],["we ought to",[558]]]],
    ["There ought to be more seats. The bus ought to arrive soon.","Nên có thêm ghế. Xe chắc sắp tới.",[["There ought to be",[559,560]],["ought to arrive",[563]]]],
    "Ought to khuyên hoặc dự đoán.", "Khi lược động từ vẫn giữ to."
  ],
  [
    ["We ought not to have left. We ought to have waited.","Lẽ ra không nên đi. Đáng lẽ phải đợi.",[["ought to have waited",[562]],["ought not to have left",[565]]]],
    ["Oughtn't we to wait?","Chẳng phải ta nên chờ sao?",[["Oughtn't we to wait",[564,566]]]],
    "Hoàn thành nhìn lại, câu hỏi đảo ought.", "Trang trọng hơn shouldn't we wait."
  ],
  [
    ["Tenants shall pay in advance.","Người thuê phải trả trước.",[["shall pay",[574]]]],
    ["Should I pay? You should wait. You shouldn't rush.","Tôi nên trả à? Bạn nên đợi, đừng vội.",[["should wait",[577,580,581]],["shouldn't rush",[578]],["Should I pay",[579]]]],
    "Shall trong điều khoản có thể bắt buộc, should thường khuyên.", "Không tự động dịch shall thành sẽ."
  ],
  [
    ["We should help, shouldn't we? Yes, we should. It should work.","Ta nên giúp nhỉ? Đúng rồi. Có lẽ sẽ được.",[["shouldn't we",[582]],["should help",[585]],["should work",[586]],["we should",[590]]]],
    ["You should be studying now.","Giờ bạn đáng lẽ đang học.",[["should be studying",[591,592,593]]]],
    "Should chỉ kỳ vọng hoặc bổn phận, tiếp diễn nhấn việc đang diễn ra.", "Câu đuôi thường đổi cực."
  ],
  [
    ["You should have seen it! I shouldn't have left.","Giá bạn được thấy! Lẽ ra tôi không nên về.",[["You should have seen",[583,587]],["shouldn't have left",[584,588]]]],
    ["A gift for me? You shouldn't have!","Quà cho tôi à? Bạn bày vẽ quá!",[["You shouldn't have",[589]]]],
    "Cùng dạng hoàn thành có thể kể chuyện hay bày tỏ tiếc nuối.", "Nhận quà thường là cảm ơn lịch sự."
  ],
  [
    ["If you should hear anything, call.","Nếu tình cờ nghe được gì hãy gọi.",[["If you should hear",[594]]]],
    ["Should you hear anything, call.","Nếu có tin gì xin gọi.",[["Should you hear",[595]]]],
    "Đảo should cho giọng trang trọng.", "Bỏ if khi đảo."
  ],
  [
    ["Did you use to run? I used to, but I didn't use to race.","Trước bạn chạy à? Có nhưng tôi không thi.",[["I used to",[596,598,599]],["didn't use to",[597]],["Did you use to run",[600]]]],
    ["I walked home as I used to. I used not to take the bus.","Tôi đi bộ về như trước. Trước tôi không đi xe buýt.",[["as I used to",[601]],["used not to take",[602]]]],
    "Dùng use sau did, used khi không có did.", "Used not to trang trọng và ít gặp."
  ],
  [
    ["He will often hum while cooking.","Anh thường ngân nga khi nấu.",[["will often hum",[614]]]],
    ["He will keep interrupting me!","Anh ấy cứ nhất định ngắt lời tôi!",[["will keep interrupting",[615]]]],
    "Will có thể nêu thói quen hay sự bực bội.", "Nhấn giọng will dễ hàm ý cố chấp."
  ],
  [
    ["Would you like tea? I'd like coffee.","Bạn dùng trà nhé? Tôi muốn cà phê.",[["I'd like",[616,618]],["Would you like",[617,621]]]],
    ["If I could, I would stay. I wouldn't leave.","Nếu được tôi sẽ ở, không đi.",[["would stay",[619,622,624,625]],["wouldn't leave",[620]]]],
    "Would like diễn đạt mong muốn, would trong điều kiện diễn đạt giả định.", "I'd có thể là I had trước phân từ."
  ],
  [
    ["Would you mind waiting? It would be wise to check.","Bạn phiền đợi không? Ta nên kiểm tra.",[["would be wise",[623]],["Would you mind",[628,632,633]]]],
    ["I would have waited if I'd known. I wouldn't have left.","Nếu biết tôi đã đợi và không đi.",[["would have waited",[626,631]],["wouldn't have left",[627]]]],
    "Would hiện tại làm mềm, would have nhìn lại.", "Sau mind dùng V-ing."
  ],
  [
    ["He said he would probably return and would eventually settle here.","Anh nói có lẽ sẽ về rồi cuối cùng định cư ở đây.",[["would probably return",[629,634,637]],["would eventually",[638]]]],
    ["She would always help whenever we asked.","Mỗi khi được nhờ cô đều sẵn lòng giúp.",[["would always help",[635,636]]]],
    "Would lùi thì hoặc kể hành động thường lặp.", "Với trạng thái cũ thường chọn used to."
  ],
  [
    ["Perhaps we could possibly wait. It is certainly safer.","Có lẽ ta đợi được. Chắc chắn an toàn hơn.",[["certainly",[639,641]],["Perhaps",[640]],["could possibly",[642]]]],
    ["Could you possibly help? Certainly. Is it urgent? Not necessarily.","Bạn có thể giúp chứ? Chắc chắn rồi. Gấp à? Chưa chắc.",[["Could you possibly",[643]],["Not necessarily",[644]],["Certainly",[645,646]]]],
    "Trạng từ điều chỉnh độ chắc hoặc làm mềm yêu cầu.", "Not necessarily chỉ bác tính tất yếu."
  ],
  [
    ["A red school bag held clean shirts and a book.","Một cặp học sinh đỏ đựng áo sạch và sách.",[["a book",[647]],["A red school bag",[648,652,653]],["clean shirts",[649]],["school bag",[650]]]],
    ["Such a remarkably useful little bag holds some water too.","Túi nhỏ hữu ích thế này còn đựng cả nước.",[["some water",[651]],["Such a remarkably useful little bag",[657,658,659]]]],
    "Danh từ school bổ nghĩa cho bag, remarkably bổ nghĩa cho useful.", "Không dùng a với water chỉ chất."
  ],
  [
    ["The book that won the prize is the best novel on the shelf.","Sách đoạt giải là tiểu thuyết hay nhất trên kệ.",[["that won the prize",[654,655]],["on the shelf",[660]],["the best novel",[661]]]],
    ["Jo, a writer famous for her wit, signed it.","Jo, nhà văn nổi tiếng hóm hỉnh, ký lên sách.",[["a writer famous for her wit",[666,671]]]],
    "Mệnh đề hoặc cụm tính từ có thể đứng sau danh từ.", "Đồng vị bổ sung thường có dấu phẩy."
  ],
  [
    ["My older sister's bike is at my best friend's.","Xe chị tôi ở nhà bạn thân nhất.",[["My older sister's bike",[656,665]],["my best friend's",[662,673]]]],
    ["A friend of mine met a friend of my father's and a friend of my mother.","Bạn tôi gặp một người bạn của bố và một người bạn của mẹ.",[["A friend of mine",[663]],["a friend of my mother",[664]],["a friend of my father's",[669]]]],
    "Of mine và of my father's đều chọn một trong nhóm.", "Of my mother cũng dùng được, đừng thêm 's vào mine."
  ],
  [
    ["The thing I want is something simple but durable.","Thứ tôi muốn đơn giản nhưng bền.",[["something",[667]],["The thing I want",[668]],["simple but durable",[672]]]],
    ["What I want is peace.","Điều tôi muốn là sự yên bình.",[["What I want",[675,1171]]]],
    "The thing cần danh từ, what gói luôn nghĩa đó.", "Không thêm the thing trước what trong mẫu này."
  ],
  [
    ["The workers' refusal caused little or no disruption.","Việc công nhân từ chối hầu như không gây gián đoạn.",[["The workers' refusal",[670,674]],["little or no disruption",[676]]]],
    ["The workers refused without disrupting production.","Công nhân từ chối mà không gián đoạn sản xuất.",[["refused",[674]]]],
    "Danh hóa refusal đưa sự việc lên làm chủ đề.", "Viết trực tiếp bằng động từ thường dễ đọc hơn."
  ],
  [
    ["Lan runs a bookshop in York.","Lan quản lý hiệu sách ở York.",[["bookshop",[677,679,681]],["Lan",[678]]]],
    ["Reading improves memory. I enjoy reading.","Đọc giúp trí nhớ. Tôi thích đọc.",[["enjoy reading",[680]],["Reading",[682,683]]]],
    "Tên riêng viết hoa, V-ing có thể làm chủ ngữ hay tân ngữ.", "Một hoạt động làm chủ ngữ thường chia số ít."
  ],
  [
    ["Two families packed bags, boxes and toys for the children.","Hai gia đình đóng túi, hộp và đồ chơi cho bọn trẻ.",[["bags",[684]],["boxes",[685]],["families",[686]],["children",[687]]]],
    ["The team is ready. Their trousers are clean.","Đội đã sẵn sàng. Quần của họ sạch sẽ.",[["trousers are",[688]],["is ready",[689]]]],
    "Phụ âm trước y đổi thành ies, nguyên âm giữ y.", "Trousers đi với are. Team có thể đi với are trong Anh Anh khi xét từng người."
  ],
  [
    ["The milk filled two bottles. We kept some milk.","Sữa đầy hai chai. Chúng tôi giữ lại ít sữa.",[["The milk",[690,691]],["some milk",[692]],["two bottles",[693]]]],
    ["Knowledge takes time. A little advice helps.","Tri thức cần thời gian. Chút lời khuyên cũng giúp.",[["Knowledge",[694,696,697]],["A little advice",[695]]]],
    "Có thể đếm vật chứa, dùng the khi lượng đã xác định.", "Nói a piece of advice, không nói an advice."
  ],
  [
    ["My aunt gave a book to the twins.","Dì tặng sách cho cặp song sinh.",[["My aunt",[698]],["a book",[699]],["to the twins",[700]]]],
    ["She's a teacher and works every evening.","Dì là giáo viên và làm mỗi tối.",[["a teacher",[701]],["every evening",[702]]]],
    "Cụm danh từ có thể làm chủ ngữ, tân ngữ, bổ ngữ hoặc trạng ngữ.", "Every evening chỉ thời gian, không cần giới từ."
  ],
  [
    ["The mural which was painted by Mai won a prize.","Bích họa do Mai vẽ đã đoạt giải.",[["which was painted by Mai",[703,704,706,713]]]],
    ["The hall is cleaned daily. We were trained here but aren't paid.","Hội trường được dọn hằng ngày. Chúng tôi được đào tạo ở đây nhưng không hưởng lương.",[["is cleaned",[705,710]],["were trained",[708]],["aren't paid",[711]]]],
    "By nêu tác nhân khi đáng chú ý.", "Bỏ tác nhân nếu hiển nhiên hoặc chưa biết."
  ],
  [
    ["The lock needs to be changed. I asked not to be disturbed.","Khóa cần thay. Tôi yêu cầu đừng làm phiền mình.",[["needs to be changed",[707]],["not to be disturbed",[715]]]],
    ["It could have been stolen. It must be replaced.","Có thể nó đã bị lấy. Phải thay thôi.",[["could have been stolen",[716]],["must be replaced",[725]]]],
    "To be trước V3, modal hoàn thành dùng have been.", "Modal trực tiếp không có to."
  ],
  [
    ["The roof is being repaired tomorrow. The walls aren't being painted.","Mai mái được sửa. Tường không được sơn.",[["is being repaired",[709,714,721]],["aren't being painted",[722,731]]]],
    ["The door was being fixed at six. The lock wasn't replaced.","Sáu giờ cửa đang được sửa. Khóa không được thay.",[["was being fixed",[717]],["wasn't replaced",[720]]]],
    "Being đánh dấu diễn tiến, tiếp diễn hiện tại có thể chỉ lịch hẹn.", "Không thêm being cho sự kiện đơn đã khép."
  ],
  [
    ["I was given a pass.","Tôi được cấp thẻ.",[["was given",[712,727]]]],
    ["A pass will be given to each visitor.","Mỗi khách sẽ được cấp thẻ.",[["will be given to",[726,729]]]],
    "Có thể chọn người nhận hay vật làm chủ ngữ.", "Khi đặt vật lên trước, giữ to trước người nhận."
  ],
  [
    ["The map had been printed but hadn't been checked when we left.","Lúc ta đi bản đồ đã in nhưng chưa kiểm tra.",[["had been printed",[718]],["hadn't been checked",[719]]]],
    ["It has been checked now but hasn't been sent.","Giờ nó đã kiểm tra xong nhưng chưa gửi.",[["has been checked",[723]],["hasn't been sent",[724]]]],
    "Had been nhìn từ quá khứ, has been từ hiện tại.", "Không ghép hiện tại hoàn thành với yesterday để chốt lần xảy ra."
  ],
  [
    ["It can be concluded that demand fell.","Có thể kết luận nhu cầu giảm.",[["It can be concluded",[728,732]]]],
    ["Demand can be measured directly.","Có thể đo nhu cầu trực tiếp.",[["can be measured",[725]]]],
    "It giả đưa nhận định ra trước, demand là đối tượng được đo.", "Nêu tác nhân nếu cần quy trách nhiệm."
  ],
  [
    ["Having been warned, she left to avoid being caught.","Đã được cảnh báo, cô đi để tránh bị bắt.",[["being caught",[730]],["Having been warned",[733]]]],
    ["He complained about having been ignored.","Anh phàn nàn vì trước đó bị phớt lờ.",[["having been ignored",[734]]]],
    "Having been nhấn việc bị tác động xảy ra trước.", "Sau about dùng V-ing, không dùng to have."
  ],
  [
    ["He got hurt and got himself checked.","Anh bị thương rồi đi kiểm tra.",[["got hurt",[736]],["got himself checked",[737]]]],
    ["She had her eyes tested and got her glasses fixed.","Cô đi đo mắt và nhờ sửa kính.",[["had her eyes tested",[738]],["got her glasses fixed",[740]]]],
    "Get + V3 nêu sự cố, thêm tân ngữ khi thu xếp cho việc được làm.", "Have something stolen cũng có thể kể chuyện không mong muốn."
  ],
  [
    ["I got Sam to speak and got everyone talking.","Tôi thuyết phục Sam nói và khiến mọi người trò chuyện.",[["got Sam to speak",[739]],["got everyone talking",[741]]]],
    ["I had Sam speak first.","Tôi nhờ Sam nói trước.",[["had Sam speak",[742]]]],
    "Get dùng to V hoặc V-ing, have dùng nguyên mẫu sau người.", "Không dùng had Sam to speak."
  ],
  [
    ["Were you still working when I called? I was cooking.","Bạn vẫn làm khi tôi gọi à? Tôi đang nấu.",[["was cooking",[743,745]],["Were you still working",[744,746,748]]]],
    ["I wasn't really listening because I was driving.","Tôi không thực sự nghe vì đang lái xe.",[["wasn't really listening",[747,749]],["was driving",[750]]]],
    "Quá khứ tiếp diễn tạo nền hoặc giải thích tình huống.", "Sự kiện ngắt ngang thường dùng quá khứ đơn."
  ],
  [
    ["He was constantly interrupting me.","Anh cứ ngắt lời tôi mãi.",[["was constantly interrupting",[751,752,754]]]],
    ["I was wondering if you could wait.","Tôi muốn hỏi liệu bạn đợi được không.",[["was wondering",[753]]]],
    "Constantly nhấn việc lặp gây phiền, was wondering làm dịu lời nhờ.", "Dạng lịch sự có thể hỏi việc hiện tại."
  ],
  [
    ["Jo, who had been running for an hour when I arrived, was exhausted.","Lúc tôi đến Jo đã chạy một tiếng nên kiệt sức.",[["had been running",[755,756,757]],["who had been running",[758]],["when I arrived",[759]]]],
    ["Had she been sleeping well? She hadn't been sleeping much, so she was tired.","Cô ngủ ngon không? Trước đó ngủ ít nên mệt.",[["hadn't been sleeping",[760]],["hadn't been sleeping much",[761,762]],["Had she been sleeping",[763]]]],
    "Hoàn thành tiếp diễn nối quá trình trước với kết quả khi đó.", "Không khẳng định hoạt động đã dừng chỉ từ thì."
  ],
  [
    ["If only I had listened! I wish I had stayed.","Giá tôi chịu nghe! Ước gì đã ở lại.",[["If only I had listened",[764,781]],["wish I had stayed",[770]]]],
    ["Had it not been for Jo, I'd have lost. If I had listened, I'd have won.","Không nhờ Jo tôi đã thua. Nếu nghe tôi đã thắng.",[["Had it not been for",[780,782]]]],
    "If only tiếc quá khứ, had đầu câu đặt điều kiện.", "Không đảo had nếu vẫn giữ if."
  ],
  [
    ["I had already eaten and had washed up because I hadn't wanted to wait.","Tôi đã ăn và rửa bát rồi vì không muốn chờ.",[["had already eaten",[765,767,768]],["hadn't wanted",[766]],["because I hadn't wanted",[769]],["and had washed up",[773]]]],
    ["Had the shop which had once sold tea already closed? It had become a café.","Tiệm từng bán trà đã đóng rồi sao? Nó đã thành quán.",[["Had the shop",[774]],["had once sold",[775]],["which had once sold",[776]],["had become",[777]]]],
    "Had + V3 xác lập trước một mốc, có thể dùng chung chủ ngữ.", "Already thường đứng sau had."
  ],
  [
    ["Never before had I flown. No sooner had we landed than I called home.","Tôi chưa từng bay. Vừa hạ cánh đã gọi về.",[["Never before had I flown",[771]],["No sooner had we landed",[772]]]],
    ["Hardly had I called when the line went dead.","Vừa gọi thì mất tín hiệu.",[["Hardly had I called",[783]]]],
    "No sooner nối than, hardly nối when.", "Đảo had ở vế đầu."
  ],
  [
    ["She asked whether I had paid. I said I had paid twice.","Cô hỏi tôi trả chưa. Tôi nói đã trả hai lần.",[["whether I had paid",[778]],["I said I had paid",[779]]]],
    ["Had I paid twice?","Tôi đã trả hai lần sao?",[["Had I paid",[774]]]],
    "Tường thuật giữ trật tự chủ ngữ trước had.", "Câu hỏi trực tiếp đảo had."
  ],
  [
    ["Where did you go yesterday? I walked home when it rained. I didn't take a bus.","Hôm qua bạn đi đâu? Tôi đi bộ về khi mưa, không đi xe.",[["walked",[784,785,786,790]],["didn't take",[787,791]],["Where did you go",[788]],["when it rained",[789]],["yesterday",[800]]]],
    ["Didn't you see me? You didn't wave, did you?","Bạn không thấy tôi sao? Bạn đâu có vẫy nhỉ?",[["Didn't you see",[792,804]],["didn't wave",[797]],["did you",[798]]]],
    "Did mang thì, động từ theo sau ở nguyên mẫu.", "Câu đuôi của didn't thường dùng did."
  ],
  [
    ["We walked daily. After school ended, we ate, packed and left before it got dark.","Hằng ngày chúng tôi đi bộ. Tan học thì ăn, xếp đồ rồi rời đi trước tối.",[["walked",[793]],["ate, packed and left",[795,805]],["before it got dark",[799]]]],
    ["I wish I lived closer. If I did, I'd walk.","Ước gì ở gần hơn. Nếu thế tôi sẽ đi bộ.",[["If I did",[794]],["wish I lived",[796]]]],
    "Quá khứ kể thói quen hoặc biểu đạt khoảng cách với thực tại.", "Sau wish dạng quá khứ có thể chỉ hiện tại."
  ],
  [
    ["I wondered if you had a minute. I wanted to ask a favour.","Bạn có rảnh chút không? Tôi muốn nhờ việc.",[["I wondered if",[801,802]]]],
    ["I thought you might like a seat.","Tôi nghĩ có lẽ bạn muốn ngồi.",[["I thought",[807]]]],
    "Lùi thì làm lời mở đầu bớt trực diện.", "Không nhất thiết ý muốn đã kết thúc."
  ],
  [
    ["Not only did he call, but he also wrote.","Anh không chỉ gọi mà còn viết.",[["Not only did he call",[803]]]],
    ["He did call yesterday.","Anh thực sự đã gọi hôm qua.",[["did call",[806]]]],
    "Did đảo khi đưa not only ra đầu, đứng sau chủ ngữ khi nhấn mạnh.", "Giữ call nguyên mẫu."
  ],
  [
    ["Have you been running every day? I've been regularly training here.","Bạn chạy hằng ngày à? Tôi tập đều ở đây.",[["Have you been running",[808,809,810]],["regularly training",[813]]]],
    ["I have been painting this wall all morning. I haven't been resting.","Tôi sơn bức tường này cả sáng, chẳng nghỉ.",[["have been painting",[811,814]],["haven't been resting",[812]]]],
    "Có thể là chuỗi lặp hay một quá trình.", "Khi đếm sản phẩm hoàn tất, ưu tiên hoàn thành đơn."
  ],
  [
    ["Not only has she been writing, but she's also been teaching.","Cô vừa viết vừa dạy suốt thời gian qua.",[["Not only has she been writing",[815]]]],
    ["I have lived here for a year, since May.","Tôi sống đây một năm, từ tháng Năm.",[["for a year",[816]],["have lived",[818]],["since May",[823]]]],
    "Đảo has khi nhấn mạnh, for đo khoảng và since nêu mốc.", "Live có thể dùng cả hai thể."
  ],
  [
    ["Have you eaten yet? I haven't eaten, but Jo has already left.","Bạn ăn chưa? Tôi chưa ăn nhưng Jo đã đi.",[["Have you eaten yet",[817,820]],["haven't eaten",[819]],["already",[821]],["has already left",[824]]]],
    ["Haven't you ever tried it? It's the best tea I've tasted.","Bạn chưa từng thử à? Đây là trà ngon nhất tôi từng nếm.",[["Haven't you ever tried",[822,827]],["the best tea I've tasted",[831]]]],
    "Yet hỏi đến lúc này, ever xét trải nghiệm.", "Already cũng có thể hỏi với ý ngạc nhiên."
  ],
  [
    ["We have just arrived. We still haven't found a room. We have visited four hotels so far this week.","Ta vừa đến. Ta vẫn chưa tìm được phòng. Tính đến giờ trong tuần này ta đã xem bốn khách sạn.",[["have just arrived",[825,828,829]],["haven't found",[826]],["so far this week",[830]],["still haven't found",[832]]]],
    ["Has the council voted? It has approved the plan but has not announced a date.","Hội đồng bỏ phiếu chưa? Đã duyệt kế hoạch nhưng chưa công bố ngày.",[["Has the council voted",[833]],["has not announced",[834]],["has approved",[835]]]],
    "Hoàn thành nối việc gần đây với tin hiện tại.", "Still đứng trước haven't trong mẫu này."
  ],
  [
    ["It's just in front of the shop, near the park.","Ngay trước cửa hàng gần công viên.",[["just in front of",[836,837,839,840]],["near",[838]]]],
    ["Wait right outside the gate instead of going in.","Đợi ngay ngoài cổng thay vì vào.",[["right outside",[843,845]],["instead of",[844]]]],
    "Just và right nhấn vị trí, in front of là một cụm.", "Outside không cần thêm of ở đây."
  ],
  [
    ["Who are you waiting for after finishing work?","Tan làm bạn chờ ai?",[["after finishing",[841]],["Who are you waiting for",[842,846]]]],
    ["We talked about what she wanted.","Chúng tôi nói về điều cô muốn.",[["about what",[848]]]],
    "Giới từ có thể ở cuối câu hỏi, trước mệnh đề wh hoặc trước V-ing.", "Không đảo trong what she wanted."
  ],
  [
    ["Owing to delays, flights ceased amid protests in accordance with the order.","Do chậm trễ, các chuyến bay dừng giữa phản đối theo lệnh.",[["Owing to",[847]],["amid",[849]],["in accordance with",[850]]]],
    ["Flights stopped because of snow.","Các chuyến bay dừng do tuyết.",[["because of",[839]]]],
    "Cụm giới từ có thể nêu lý do, hoàn cảnh và căn cứ trang trọng.", "Because không có of khi theo sau là mệnh đề."
  ],
  [
    ["What are you doing? I'm packing, not leaving. I'm not moving out.","Bạn làm gì vậy? Tôi xếp đồ chứ chưa đi. Tôi không dọn đi.",[["I'm packing",[851,852,856]],["I'm not moving",[853]],["What are you doing",[854]]]],
    ["I'm staying here and walking to work every day this month.","Tháng này tôi ở đây và đi bộ đi làm mỗi ngày.",[["staying",[857,859,860]],["walking to work",[858]]]],
    "Tiếp diễn diễn tả ngay bây giờ hoặc tình trạng tạm thời.", "Every day vẫn đi với tiếp diễn khi có giới hạn tạm thời."
  ],
  [
    ["You're always borrowing my pen!","Bạn cứ mượn bút tôi suốt!",[["always borrowing",[855,861,863]]]],
    ["I'm hoping you can help. What am I doing here, anyway?","Tôi mong bạn giúp. Rốt cuộc tôi làm gì ở đây vậy nhỉ?",[["What am I doing",[862]],["I'm hoping",[864]]]],
    "Tiếp diễn gợi cảm xúc hoặc làm mềm mong muốn.", "Câu hỏi tu từ không luôn cần câu trả lời."
  ],
  [
    ["I really like tea and often drink it. Jo doesn't drink it.","Tôi rất thích trà và hay uống. Jo không uống.",[["really like",[865,867,870]],["doesn't drink",[866,872]],["often drink",[868,874]]]],
    ["Why don't we walk? If you like, you turn left here. Do you see the sign?","Ta đi bộ nhé? Nếu thích bạn rẽ trái đây. Bạn thấy biển chứ?",[["If you like",[869]],["Do you see",[873]],["turn left",[875]],["Why don't we walk",[877]]]],
    "Hiện tại đơn cho thói quen, gợi ý hoặc hướng dẫn.", "Why don't we thường là lời rủ."
  ],
  [
    ["I wonder where he lives. Does Jo know? What does she think?","Tôi tự hỏi anh sống đâu. Jo biết chứ? Cô nghĩ sao?",[["wonder where",[871,876,880]],["What does she think",[879]]]],
    ["Don't you agree? You see my point, don't you? Won't you join us?","Bạn đồng ý chứ? Bạn hiểu ý tôi nhỉ? Bạn tham gia với chúng tôi nhé?",[["don't you",[878]],["Won't you join",[886]],["Don't you agree",[887]]]],
    "Câu gián tiếp giữ trật tự kể, câu trực tiếp đảo trợ động từ.", "Câu hỏi phủ định thường đã có kỳ vọng."
  ],
  [
    ["She claims it works. I agree and accept your offer.","Cô khẳng định có hiệu quả. Tôi đồng ý và nhận đề nghị.",[["claims",[881,888]],["agree",[882]],["accept",[884]]]],
    ["In the final scene, Jo returns, opens the gate and frees the birds. Not only does she escape, but she also saves them.","Trong cảnh cuối, Jo quay về, mở cổng và thả chim. Cô không chỉ thoát mà còn cứu được chúng.",[["Not only does she escape",[883]],["returns, opens the gate and frees",[885]]]],
    "Hiện tại đơn dẫn nhận định hoặc tóm tắt cốt truyện cho sinh động. Not only đưa lên đầu mệnh đề kéo does lên trước she.", "Sau does giữ động từ nguyên mẫu."
  ],
  [
    ["A friend of mine likes yours better than mine. Is that coat a favourite of yours?","Bạn tôi thích áo bạn hơn áo tôi. Áo đó là một trong những chiếc bạn thích à?",[["A friend of mine",[889]],["than mine",[890]],["likes yours",[891]],["a favourite of yours",[892]],["better than mine",[893]]]],
    ["Yours is new. Ours is older than hers. Take hers or use ours. Call a friend of ours.","Cái của bạn mới. Của ta cũ hơn của cô ấy. Lấy của cô hoặc dùng của ta. Hãy gọi một người bạn của chúng ta.",[["Yours",[894]],["a friend of ours",[896]],["Ours is older than hers",[897]],["Take hers",[898]],["use ours",[899]],["Ours",[900]]]],
    "Đại từ sở hữu thay cả cụm, dùng làm chủ ngữ hoặc tân ngữ.", "Nói a friend of ours, không nói of our."
  ],
  [
    ["Theirs is ready. Hers and ours are too. His is blue. I chose theirs over his.","Của họ xong rồi. Của cô và ta cũng thế. Của anh màu xanh. Tôi chọn của họ thay vì của anh.",[["chose theirs",[901]],["ours",[902]],["Hers",[904]],["His",[905]],["Theirs",[907]]]],
    ["That dog of his woke a friend of hers and a neighbour of theirs!","Con chó ấy của anh ta đánh thức bạn cô ấy và hàng xóm của họ!",[["That dog of his",[903]],["a neighbour of theirs",[906]]]],
    "That … of his có thể bộc lộ thái độ.", "His dùng được cả trước danh từ và độc lập."
  ],
  [
    ["I cut myself cooking by myself and made tea for myself.","Tôi tự nấu bị đứt tay rồi pha trà cho mình.",[["cut myself",[908,910]],["by myself",[909]],["for myself",[911]]]],
    ["I myself saw the door itself open by itself.","Chính tôi thấy cánh cửa tự mở.",[["myself",[912]],["by itself",[914]],["the door itself",[918]]]],
    "Phản thân nhận tác động, by oneself chỉ tự làm, đại từ nhấn mạnh lược được.", "Không dùng myself thay I làm chủ ngữ đơn."
  ],
  [
    ["We taught ourselves and made these for ourselves, all by ourselves. We ourselves paid.","Chúng tôi tự học và tự làm những thứ này cho mình. Chính chúng tôi trả tiền.",[["by ourselves",[913]],["for ourselves",[915]],["taught ourselves",[916]],["We ourselves",[919]]]],
    ["As for myself, the act in itself matters. Would guests like yourselves agree?","Riêng tôi coi trọng chính hành động. Quý vị có đồng ý không?",[["in itself",[917]],["yourselves",[920]],["As for myself",[921]]]],
    "As for myself nêu quan điểm, in itself xét riêng sự vật.", "Yourselves có thể mang sắc thái xã giao, you trung tính hơn."
  ],
  [
    ["It's me. She gave it to him and called us.","Tôi đây. Cô đưa nó cho anh và gọi chúng tôi.",[["gave it",[922]],["called us",[923]],["to him",[924]],["It's me",[925]]]],
    ["Are you ready? Did they see her? We saw them.","Bạn sẵn sàng chưa? Họ thấy cô chứ? Chúng tôi thấy họ.",[["Did they see",[926]],["Are you ready",[927]],["We saw",[928]]]],
    "I, we làm chủ ngữ, me, us sau động từ hay giới từ.", "It's me tự nhiên trong hội thoại."
  ],
  [
    ["Hope you enjoyed it. See you soon.","Mong bạn thích. Hẹn sớm gặp.",[["Hope you",[929]],["See you",[933]]]],
    ["It's raining. It's important to wait.","Trời mưa. Quan trọng là chờ.",[["It's raining",[930]],["It's important to",[931,934]]]],
    "Tin thân mật lược I, it giả chiếm vị trí chủ ngữ.", "Văn trang trọng nên giữ chủ ngữ."
  ],
  [
    ["One can make it clear that time matters.","Người ta có thể nói rõ thời gian quan trọng.",[["make it clear",[932]],["One",[935]]]],
    ["It was Jo who called. It is believed that she saw us.","Chính Jo gọi. Người ta cho là cô thấy ta.",[["It is believed",[936]],["It was Jo who",[937]]]],
    "Make it clear đẩy nội dung ra sau, it was … who nhấn người.", "It is believed là bị động vô nhân xưng."
  ],
  [
    ["This is my desk. I lost my key. This is a problem now.","Đây là bàn tôi. Tôi mất chìa. Giờ đây là một vấn đề.",[["This is my desk",[938,939]],["This is a problem",[940,941,946]]]],
    ["That's true. That's all for today.","Đúng vậy. Hôm nay đến đây thôi.",[["That's true",[942,943,944]],["That's all",[945]]]],
    "This hướng sự chú ý, that phản hồi hoặc kết lại.", "That's là that is trong câu này."
  ],
  [
    ["Here are two maps. Both of these are new. Those are old. Keep those.","Đây là hai bản đồ. Cả hai mới. Những cái kia cũ. Giữ chúng đi.",[["Both of these",[947,948,951]],["Those",[949]],["Keep those",[950]]]],
    ["This one is better than that one. Try these ones or those ones.","Cái này tốt hơn cái kia. Thử những cái này hay kia.",[["This one",[952,974]],["these ones",[953]],["those ones",[979]]]],
    "One thay danh từ số ít, ones thay số nhiều.", "These và those đứng một mình thường gọn hơn."
  ],
  [
    ["Our rent exceeds that of our neighbours. Our bills exceed those of our friends.","Tiền thuê cao hơn hàng xóm, hóa đơn cao hơn bạn bè.",[["those of",[954]],["that of",[955]]]],
    ["Those who agree may sign.","Những người đồng ý có thể ký.",[["Those who",[954]]]],
    "That of tránh lặp danh từ, those who chỉ nhóm người.", "Chọn that hay those theo danh từ được thay."
  ],
  [
    ["Some of us brought some. Did you bring any? All of them forgot.","Vài người chúng tôi mang một ít. Bạn có mang không? Tất cả bọn họ đều quên.",[["Some of us",[956,957]],["All of them",[959]],["any",[958]]]],
    ["Both of them chose a few. Another wanted both.","Cả hai chọn vài cái. Người khác muốn cả hai.",[["Both of them",[960,961]]]],
    "Some và any có thể đứng độc lập, of dẫn nhóm cụ thể.", "Khi mời dùng some dù là câu hỏi."
  ],
  [
    ["Several of us asked. Neither of them had enough. Each took one. None remained.","Vài người hỏi. Cả hai không đủ. Mỗi người lấy một. Không còn cái nào.",[["Neither of them",[962,963]],["None",[964,980]]]],
    ["Very few agreed. Most refused. Others abstained.","Rất ít người đồng ý. Hầu hết từ chối. Số khác không bỏ phiếu.",[["Very few",[965,966,1200]]]],
    "Neither xét hai, none phủ định lượng. Few ám chỉ ít.", "A few nhấn vẫn có một số."
  ],
  [
    ["Much depends on voters, many of whom are young. A lot remains unclear.","Nhiều điều tùy cử tri, nhiều người còn trẻ. Nhiều chuyện chưa rõ.",[["many of whom",[967]],["Much",[968]]]],
    ["Many are the days I have waited.","Biết bao ngày tôi đã đợi.",[["Many are the days",[969]]]],
    "Much và a lot có thể làm chủ ngữ. Many are the … là lối nhấn văn chương.", "Sau of chỉ người trong mệnh đề này dùng whom."
  ],
  [
    ["Which one do you want? The red one on the left.","Bạn muốn cái nào? Cái đỏ bên trái.",[["Which one",[970,973]],["red one",[971]],["one on the left",[972]]]],
    ["The ones that fit are the small ones. Keep the ones in blue.","Những cái vừa là loại nhỏ. Giữ những cái màu xanh.",[["The ones that",[975,981]],["small ones",[976,978]],["ones in blue",[977]]]],
    "One và ones nhận bổ nghĩa trước hoặc sau.", "Không thay danh từ khối bằng ones khi chưa phân loại."
  ],
  [
    ["Everyone saw something. Everything changed. I didn't hear anything.","Ai cũng thấy gì đó. Mọi thứ đổi. Tôi chẳng nghe gì.",[["something",[982,984]],["Everything",[983]],["Everyone",[985]],["didn't hear anything",[986]]]],
    ["Is there anything else useful to read? I need something new.","Còn gì hữu ích để đọc không? Tôi cần cái mới.",[["something new",[987]],["to read",[988]],["anything else",[989]]]],
    "Tính từ và else đứng sau đại từ bất định.", "Everyone chia động từ số ít."
  ],
  [
    ["Almost everyone wants something or other. Nobody knows everything.","Hầu như ai cũng muốn thứ gì đó. Chẳng ai biết hết.",[["something or other",[990]],["Almost everyone",[991,993]],["everything",[992]],["Nobody",[994]]]],
    ["Anything that helps is welcome. If there's anything I can do, just ask. Anything I can do? Tea or something?","Miễn giúp được là tốt. Nếu tôi giúp được gì thì cứ nói. Tôi giúp gì được không? Trà hay gì đó nhé?",[["Anything that helps",[995,997]],["Tea or something",[996]],["Anything I can do",[998]]]],
    "Anything that helps làm chủ ngữ số ít. Anything I can do? rút gọn Is there anything I can do? khi đề nghị giúp.", "Trong thư trang trọng có thể giữ đầy đủ If there is anything I can do, please let me know."
  ],
  [
    ["You learn as you go. We all do. One never knows what awaits us.","Ai cũng vừa làm vừa học. Chẳng ai biết gì đang chờ ta.",[["You",[999]],["One",[1000]],["We all",[1001]]]],
    ["If anyone calls, tell them they can wait here.","Nếu có ai gọi bảo họ đợi đây.",[["them",[1002]],["they",[1003]]]],
    "You, we, one có thể chỉ chung. They chỉ một người chưa rõ giới.", "They vẫn đi với are."
  ],
  [
    ["They help each other and respect one another.","Họ giúp và tôn trọng lẫn nhau.",[["each other",[1004]],["one another",[1005]]]],
    ["Each listened to the other and each thanked the other.","Mỗi người lắng nghe rồi cảm ơn người kia.",[["listened to the other",[1006]],["thanked the other",[1007]]]],
    "Each phân vai riêng, each other gói quan hệ hai chiều.", "One another vẫn dùng cho hai người."
  ],
  [
    ["Tea or coffee? A small cup or a large mug? Or something else?","Trà hay cà phê? Tách nhỏ hay cốc lớn? Hay món khác?",[["Tea or coffee",[1008]],["A small cup or a large mug",[1009]],["Or something else",[1010]]]],
    ["Are you coming or not? Do we wait or do we leave forever?","Bạn có đi không? Ta đợi hay đi luôn?",[["Do we wait or do we leave",[1011]],["Are you coming or not",[1012]],["or do we leave forever",[1013]]]],
    "Or nối từ, cụm hoặc mệnh đề. Cực còn lại có thể tạo sức ép.", "Or not có thể thiếu kiên nhẫn."
  ],
  [
    ["Could we meet today or perhaps tomorrow, or even next week?","Ta gặp hôm nay hay có lẽ mai, hoặc tuần sau?",[["meet today or perhaps tomorrow",[1014,1015]]]],
    ["Do you want to stay or shall I call a cab?","Bạn muốn ở lại hay tôi gọi xe?",[["or shall I call",[1011]]]],
    "Chung chủ thể và động từ cho phép lược, perhaps làm mềm.", "Giữ mệnh đề đủ khi đổi chủ thể."
  ],
  [
    ["You're ready, aren't you? Jo didn't go, did she?","Bạn sẵn sàng rồi nhỉ? Jo không đi nhỉ?",[["aren't you",[1016,1018]],["did she",[1017]]]],
    ["So you won, did you? Fairly, right?","Vậy bạn thắng đấy à? Công bằng chứ?",[["did you",[1019]],["right",[1020]]]],
    "Đổi cực để xác nhận, cùng cực để phản ứng.", "Right là đuôi thân mật không chia thì."
  ],
  [
    ["Close it, will you?","Đóng giúp nhé?",[["will you",[1021]]]],
    ["There's time, isn't there?","Còn thời gian nhỉ?",[["isn't there",[1022]]]],
    "Mệnh lệnh hay dùng will you, câu tồn tại giữ there.", "Let's thường đi với shall we."
  ],
  [
    ["Where are you? What do you need? What have you found? Why are you running?","Ở đâu? Cần gì? Đã thấy gì? Sao chạy?",[["Where are you",[1023]],["What do you need",[1024]],["What have you found",[1025]],["Why are you running",[1026]]]],
    ["What can we do? Why don't we ask? Why can't we wait? Why isn't Jo here?","Làm sao đây? Sao không hỏi? Sao không thể chờ? Sao Jo vắng?",[["What can we do",[1027,1031]],["Why don't we ask",[1028]],["Why can't we wait",[1029]],["Why isn't Jo here",[1030]]]],
    "Chọn trợ động từ theo câu gốc. Wh có thể dẫn dắt lập luận.", "Wh làm chủ ngữ thường không đảo."
  ],
  [
    ["Do you work here? Can you help? Are you free? Are you leaving? Have you finished?","Bạn làm đây à? Giúp được chứ? Rảnh không? Đang về à? Xong chưa?",[["Can you help",[1032,1034]],["Are you free",[1033]],["Do you work",[1035]],["Are you leaving",[1036]],["Have you finished",[1037]]]],
    ["Do you not agree? Isn't it clear? Haven't we tried? Can't you see?","Bạn không đồng ý sao? Chưa rõ à? Ta chưa thử sao? Bạn không thấy à?",[["Isn't it clear",[1038]],["Haven't we tried",[1039]],["Can't you see",[1040]],["Do you not agree",[1041,1042]]]],
    "Câu phủ định thường tìm đồng thuận. Not đầy đủ nhấn mạnh hơn.", "Not không rút gọn đứng sau chủ ngữ."
  ],
  [
    ["I look forward to meeting you. I can't put up with delays.","Tôi mong gặp bạn. Tôi không chịu được chậm trễ.",[["look forward to meeting",[1043]],["put up with",[1044,1045]]]],
    ["What did you put up with? I put the delay down to fog.","Bạn chịu đựng gì? Tôi quy chậm trễ cho sương.",[["put up with",[1046]],["put the delay down to",[1047]]]],
    "Cụm ba phần có thể giữ giới từ cuối câu hỏi.", "To trong look forward to là giới từ."
  ],
  [
    ["Who do you rely on? I listen to Jo and depend on her.","Bạn dựa vào ai? Tôi nghe Jo và dựa vào cô.",[["listen to",[1048]],["depend on",[1049]],["Who do you rely on",[1050]]]],
    ["It depends entirely on price.","Điều đó tùy hoàn toàn vào giá.",[["depends entirely on",[1051]]]],
    "Trạng từ có thể xen trước giới từ.", "Không bỏ on chỉ vì tân ngữ đứng đầu."
  ],
  [
    ["Jo said that we won. I think she's right.","Jo nói ta thắng. Tôi nghĩ cô đúng.",[["said that",[1052,1055]],["think she's right",[1053]]]],
    ["Jo told me that we won and explained to Sam that it was close.","Jo báo tôi ta thắng rồi giải thích với Sam là sát nút.",[["told me that",[1054]],["explained to Sam that",[1056]]]],
    "Tell nhận trực tiếp người nghe, explain dùng to.", "Có thể bỏ that sau think."
  ],
  [
    ["The car broke down. We got out and set off on foot.","Xe hỏng. Chúng tôi xuống đi bộ.",[["broke down",[1057]],["got out",[1059]],["set off",[1062]]]],
    ["Turn off the light and put the books away.","Tắt đèn và cất sách.",[["Turn off the light",[1060,1063]],["put the books away",[1064]]]],
    "Một số cụm không có tân ngữ, một số tách được.", "Không suy rộng cách tách sang look after."
  ],
  [
    ["Pick it up, turn it over and put it back.","Nhặt nó, lật lại rồi đặt về.",[["Pick it up",[1058]],["turn it over",[1061]],["put it back",[1065]]]],
    ["Pick the parcel up.","Nhặt bưu kiện lên.",[["the parcel",[1064]]]],
    "Đại từ ngắn đi giữa động từ và tiểu từ khi cụm tách được.", "Danh từ đầy đủ còn có thể đứng sau up."
  ],
  [
    ["She is cooking. She is a chef. Has she finished? Does she work here?","Cô đang nấu. Cô là đầu bếp. Xong chưa? Làm đây à?",[["work",[1066]],["is a chef",[1067]],["is cooking",[1068]],["Has she finished",[1070]]]],
    ["She can cook and has to taste the soup. It smells good.","Cô biết nấu, phải nếm súp. Mùi thơm.",[["can cook",[1069,1072]],["smells good",[1071]],["has to taste",[1073]]]],
    "Be có thể là động từ nối hoặc trợ động từ, can đi với động từ trần.", "Sau smells mô tả mùi dùng tính từ."
  ],
  [
    ["We used to sing and ought to practise.","Ta từng hát và nên luyện.",[["used to sing",[1074]]]],
    ["I dare not sing. You needn't worry.","Tôi chẳng dám hát. Bạn không cần lo.",[["dare not",[1075]]]],
    "Used và ought giữ to, dare và need tình thái không cần to.", "Dạng động từ thường dùng need to."
  ],
  [
    ["I like swimming and like to swim early. I plan to train and hope to win.","Tôi thích bơi, thích bơi sớm. Tôi định tập và mong thắng.",[["plan to train",[1076]],["like swimming",[1077]],["hope to win",[1079]],["like to swim",[1080]]]],
    ["I'd like to join. I'd love to help but would prefer to wait. I'd hate to rush.","Tôi muốn tham gia, rất muốn giúp nhưng muốn đợi hơn. Tôi rất ngại vội.",[["I'd like to join",[1078]],["I'd love to help",[1081]],["would prefer to wait",[1084]],["I'd hate to rush",[1094]]]],
    "Like nhận cả hai dạng. Would like nêu mong muốn cụ thể.", "Không dùng would like doing để yêu cầu làm việc gì."
  ],
  [
    ["I enjoy reading, avoid driving and suggest walking.","Tôi thích đọc, tránh lái xe và đề nghị đi bộ.",[["enjoy reading",[1082]],["avoid driving",[1085]],["suggest walking",[1089]]]],
    ["I asked Jo to wait and decided to stay. I don't mind Jo leaving.","Tôi nhờ Jo đợi rồi quyết ở lại. Tôi không phiền nếu Jo đi.",[["decided to stay",[1083]],["asked Jo to wait",[1087]],["mind Jo leaving",[1090]]]],
    "Động từ chính quyết định to V hoặc V-ing và chủ thể thứ hai.", "Sau mind có thể dùng sở hữu như Jo's leaving."
  ],
  [
    ["I helped him cook and helped her to clean.","Tôi giúp anh nấu và cô dọn.",[["helped him cook",[1086]]]],
    ["They made me wait but let Jo leave.","Họ bắt tôi đợi nhưng cho Jo về.",[["made me wait",[1088]]]],
    "Help cho phép to, make và let chủ động dùng nguyên mẫu trần.", "Bị động dùng was made to wait."
  ],
  [
    ["I stopped reading and stopped to rest.","Tôi ngừng đọc rồi dừng lại để nghỉ.",[["stopped reading",[1091]]]],
    ["I saw Jo cross the road and heard Kim singing.","Tôi chứng kiến Jo sang đường và nghe Kim đang hát.",[["heard Kim singing",[1092]],["saw Jo cross",[1093]]]],
    "Stop to V nêu mục đích. Sau tri giác, V trần nhìn toàn sự việc, V-ing nhìn diễn biến.", "Không thêm to sau saw trong mẫu chủ động."
  ],
  [
    ["There is a tap. There is water. There are a lot of cups.","Có vòi nước, có nước và nhiều cốc.",[["There is a tap",[1095]],["There are",[1096]],["There is water",[1097]],["There are a lot of",[1098]]]],
    ["There seems to be no water. There isn't a tap. There may be a tank.","Dường như hết nước. Không có vòi. Có thể có bể.",[["There isn't",[1099]],["There may be",[1100]],["There seems to be",[1101]]]],
    "Chia be theo danh từ, thêm seem hoặc may để giảm khẳng định.", "Sau may dùng be nguyên mẫu."
  ],
  [
    ["She is a doctor and seems happy.","Cô là bác sĩ và có vẻ vui.",[["is a doctor",[1102]],["seems happy",[1103]]]],
    ["The sky turned grey and grew darker.","Trời chuyển xám và tối dần.",[["turned grey",[1104]]]],
    "Động từ nối gắn chủ thể với danh tính, trạng thái hoặc biến đổi.", "Turn cũng là động từ hành động khi có tân ngữ."
  ],
  [
    ["If you like, call me. If ice melts, it turns to water.","Nếu muốn cứ gọi tôi. Băng tan thành nước.",[["If you like",[1105,1106,1108]],["If ice melts",[1107]]]],
    ["If you're travelling tomorrow, you might need cash.","Nếu mai đi bạn có thể cần tiền mặt.",[["might need",[1110]],["If you're travelling",[1111]]]],
    "If dẫn lời mời, sự thật hay kế hoạch. Modal cho kết quả chưa chắc.", "Không cần will trong vế điều kiện thông thường."
  ],
  [
    ["If I were you, I'd wait. If I won, I'd travel. If we had time, we could walk.","Nếu là bạn tôi sẽ chờ. Nếu thắng tôi sẽ đi du lịch. Có thời gian thì ta đi bộ được.",[["If I won",[1112]],["If I were you",[1113]],["If we had time",[1115]]]],
    ["If we had left earlier, we'd have won. We might have qualified.","Nếu đi sớm ta đã thắng. Có lẽ đã qua vòng.",[["If we had left",[1116]],["might have qualified",[1120]]]],
    "Giả định hiện tại dùng quá khứ, giả định đã qua dùng had + V3.", "Could và might thay đổi mức cam kết."
  ],
  [
    ["We'll go provided that it's safe, unless it rains.","Ta đi miễn an toàn, trừ khi mưa.",[["unless",[1114]],["provided that",[1119,1127]]]],
    ["We'll go whether or not it rains.","Mưa hay không ta vẫn đi.",[["whether or not",[1131]]]],
    "Provided that đặt điều kiện, whether or not loại ảnh hưởng.", "Unless đã chứa ý phủ định."
  ],
  [
    ["Ready? If so, start. If not, wait.","Sẵn sàng chưa? Rồi thì bắt đầu, chưa thì đợi.",[["If not",[1117]],["If so",[1118]]]],
    ["If selected, contact us.","Nếu được chọn, hãy liên hệ.",[["If selected",[1121]]]],
    "So và not thay ý trước, V3 rút gọn bị động.", "Phải rõ ai được chọn."
  ],
  [
    ["If you should need a copy, ask. Should you need two, call.","Nếu cần bản sao hãy hỏi. Nếu cần hai bản hãy gọi.",[["If you should need",[1122]],["Should you need",[1123]]]],
    ["Had you called, I'd have come.","Nếu bạn gọi tôi đã đến.",[["Had you called",[1125]]]],
    "Đảo should cho khả năng, had cho giả định quá khứ.", "Không dùng if khi đã đảo."
  ],
  [
    ["Were it not for rain, we'd go. If it were not for fog, we'd drive.","Không vì mưa ta đã đi. Không sương ta đã lái.",[["Were it not for",[1128]],["If it were not for",[1129]]]],
    ["If it were to rain, we'd stay.","Nếu trời có mưa ta sẽ ở.",[["If it were to rain",[1130]]]],
    "Not for loại bỏ trở ngại, were to dựng khả năng.", "Quá khứ dùng had it not been for."
  ],
  [
    ["As you know, we moved. By the way, Jo did too. First we unpacked, then slept. So that's it.","Như bạn biết ta chuyển nhà. Tiện thể Jo cũng vậy. Dỡ đồ rồi ngủ. Vậy thôi.",[["As you know",[1132]],["So that's it",[1133]],["First we unpacked",[1134]],["By the way",[1137]]]],
    ["Similarly, costs fell. Moreover, output rose. However, jobs disappeared. Sadly, pay fell too.","Tương tự, chi phí giảm. Sản lượng còn tăng. Tuy vậy việc làm mất đi. Đáng buồn là lương cũng giảm.",[["However",[1135]],["Moreover",[1136]],["Sadly",[1138]],["Similarly",[1139]]]],
    "Phân biệt nhắc điều chung, chuyển ý, thêm ý và tương phản.", "By the way thiên về giọng thân mật."
  ],
  [
    ["As noted above, demand fell. In summary, we need a review.","Như đã nói trên, cầu giảm. Tóm lại cần rà soát.",[["As noted above",[1140,1142]],["In summary",[1141]]]],
    ["To begin with, we examine costs. In conclusion, savings are possible.","Trước hết xét chi phí. Kết lại có thể tiết kiệm.",[["To begin with",[1140]]]],
    "Above dẫn lại văn bản, in summary cô đọng ý.", "Không viện dẫn above khi chưa có thông tin trước."
  ],
  [
    ["Lan said she would return the next day. She told me she was tired.","Lan nói hôm sau sẽ về. Cô bảo tôi cô mệt.",[["she would return the next day",[1143,1145,1152]],["told me",[1144]]]],
    ["Jo said he had left the day before.","Jo nói hôm trước anh đã đi.",[["had left the day before",[1159]]]],
    "Đổi đại từ và mốc thời gian theo lúc kể.", "Không cần đổi tomorrow nếu mốc kể chưa thay đổi."
  ],
  [
    ["She asked if I knew where he lived. I wondered why he had left.","Cô hỏi tôi có biết anh ở đâu. Tôi tự hỏi sao anh đi.",[["if I knew",[1146]],["where he lived",[1147]],["I wondered",[1148]]]],
    ["She told me not to wait and asked me to call.","Cô bảo đừng chờ và nhờ tôi gọi.",[["asked me to call",[1151]],["told me not to wait",[1156]]]],
    "Hỏi dùng if hoặc wh, yêu cầu dùng người + to V.", "Đặt not trước to khi cấm."
  ],
  [
    ["Jo said quietly, “Wait.” “Why?” I asked.","Jo khẽ nói đợi đi. Tôi hỏi sao.",[["said quietly",[1149,1155]],["I asked",[1150]]]],
    ["“Please,” said Jo, “give me time.”","Jo nói xin hãy cho mình thời gian.",[["said Jo",[1153,1154]]]],
    "Lời dẫn đứng đầu, cuối hoặc xen giữa. Danh từ có thể đảo sau said.", "Với đại từ thường dùng she said."
  ],
  [
    ["This report argues that rent is rising.","Báo cáo này cho rằng tiền thuê tăng.",[["argues",[1157]]]],
    ["Jo was saying that rent had risen.","Jo đang kể tiền thuê đã tăng.",[["was saying",[1158]]]],
    "Hiện tại khi dẫn văn bản, tiếp diễn tạo nền cho lời nói.", "Tác giả cũ vẫn có thể được dẫn bằng hiện tại."
  ],
  [
    ["On the wall hung a bell. Nearby stood a clock.","Trên tường treo chuông. Gần đó có đồng hồ.",[["On the wall",[1160]],["Nearby",[1161]]]],
    ["It is clear that time matters.","Rõ ràng thời gian quan trọng.",[["It is clear that",[1162]]]],
    "Đưa nơi chốn lên đầu dựng cảnh, it giả mở đánh giá.", "Đại từ thường không đảo trong Here it is."
  ],
  [
    ["The reason I left was noise. The problem is that I need sleep.","Tôi đi vì ồn. Vấn đề là cần ngủ.",[["The reason I left",[1163]],["The problem is that",[1164]]]],
    ["The surprising thing is that Jo slept.","Điều bất ngờ là Jo ngủ được.",[["The surprising thing is that",[1172]]]],
    "Danh từ mở khung lý do hoặc đánh giá trước nội dung.", "Không nhất thiết ghép the reason với because."
  ],
  [
    ["First of all, and more importantly, remember the date.","Trước tiên và quan trọng hơn cả, hãy nhớ ngày.",[["First of all",[1165]],["First of all, and more importantly",[1174]],["remember the date",[1166]]]],
    ["Given enough time, we can improve.","Nếu đủ thời gian ta có thể tiến bộ.",[["Given enough time",[1169]]]],
    "Cụm mở đầu định hướng chú ý, given nêu điều kiện.", "Tránh chồng quá nhiều cụm mở đầu."
  ],
  [
    ["What matters most\nWhat we need is time to rebuild.","Điều quan trọng nhất\nĐiều chúng ta cần là thời gian để xây dựng lại.",[["What we need is time",[1167]],["What matters most",[1168]]]],
    ["It was time that we needed.","Chính thời gian là thứ ta cần.",[["It was time that",[1173]]]],
    "Dòng đầu là tiêu đề dẫn vào nội dung. Câu sau tiêu đề đặt thông tin mới sau is. Câu chẻ It was … that đặt phần nhấn vào giữa.", "Tiêu đề dạng mệnh đề giữ trật tự kể. Câu hỏi trực tiếp về tân ngữ thường cần đảo trợ động từ."
  ],
  [
    ["Not a sound did we hear.","Chúng tôi không nghe dù một tiếng.",[["Not a sound did we hear",[1170,1202]]]],
    ["We aren't lost. We don't need help. We can't stop. We haven't finished and aren't leaving.","Ta không lạc, không cần giúp, không thể dừng, chưa xong và chưa đi.",[["aren't lost",[1175]],["don't need",[1176]],["can't stop",[1177]],["haven't finished",[1178]]]],
    "Phủ định đầu câu nhấn tuyệt đối, dạng thường đặt not sau trợ động từ.", "Không đảo nếu chính chủ ngữ bị phủ định."
  ],
  [
    ["Don't wait. I didn't call and won't come.","Đừng đợi. Tôi không gọi và sẽ không đến.",[["didn't call",[1179]],["Don't wait",[1180]],["won't come",[1181]]]],
    ["I don't think she was listening. She wasn't ready and hadn't slept.","Tôi nghĩ cô không nghe. Cô chưa sẵn sàng và chưa ngủ.",[["hadn't slept",[1185]],["don't think",[1186]]]],
    "Don't cho mệnh lệnh, didn't cho quá khứ. Think có thể nhận phủ định thay mệnh đề sau.", "Sau didn't dùng nguyên mẫu."
  ],
  [
    ["Nobody had any cash. We had no food, not much water and not many cups.","Không ai có tiền mặt. Không đồ ăn, ít nước và ít cốc.",[["Nobody",[1182,1189]],["no food",[1183]],["not many",[1184]]]],
    ["Isn't that enough?","Thế chưa đủ sao?",[["Isn't that",[1187,1188]]]],
    "No trước danh từ, nobody đứng độc lập, any thường nằm trong phủ định.", "Tránh thêm didn't trước no trong văn chuẩn."
  ],
  [
    ["Not wanting to wait, I left. I do not regret it. I rarely do.","Không muốn đợi tôi đi. Tôi không hối tiếc. Hiếm khi lắm.",[["rarely",[1190]],["Not wanting to wait",[1191]],["do not",[1192]]]],
    ["Never have I lied. Not only did I reply, but I also apologised.","Tôi chưa từng nói dối. Tôi không chỉ trả lời mà còn xin lỗi.",[["Never have I lied",[1193]],["Not only did I reply",[1198]]]],
    "Not trước V-ing không đảo, never đầu mệnh đề hữu hạn cần đảo.", "Rarely đã mang nghĩa gần phủ định."
  ],
  [
    ["Neither of us had keys. None of them did either. Neither Jo nor Kim had any. I found none.","Cả hai ta và họ đều không có chìa. Jo lẫn Kim cũng vậy. Tôi chẳng tìm thấy chiếc nào.",[["Neither Jo nor Kim",[1194]],["Neither of us",[1195]],["found none",[1196]]]],
    ["Not all failed. Not every delay is necessarily bad. It's not necessarily over.","Không phải ai cũng trượt. Không phải chậm là xấu. Chưa chắc đã hết.",[["Not all",[1197]],["not necessarily",[1199]]]],
    "None phủ định toàn bộ, not all chỉ phủ định tính toàn thể.", "Not necessarily không khẳng định điều ngược lại."
  ],
  [
    ["I have no interest whatsoever. I'm not in the least worried.","Tôi chẳng quan tâm chút nào. Tôi không hề lo.",[["no interest whatsoever",[1201]],["not in the least",[1205]]]],
    ["I'm not worried. Neither am I.","Tôi không lo. Tôi cũng thế.",[["Neither am I",[1204]]]],
    "Whatsoever nhấn sau danh từ, neither đồng tình phủ định.", "Lặp đúng trợ động từ của người trước."
  ],
  [
    ["At six I could read but couldn't write.","Sáu tuổi tôi biết đọc nhưng chưa biết viết.",[["could read",[1206,1207,1212,1213,1218,1219]],["couldn't write",[1208,1209]]]],
    ["Could you help? Could I sit here?","Bạn giúp được không? Tôi ngồi đây được chứ?",[["Could you help",[1210,1211,1214,1215]],["Could I sit",[1220,1221]]]],
    "Could chỉ khả năng trước đây, lời nhờ hoặc xin phép hiện tại.", "Cho phép trực tiếp thường đáp Yes, you can."
  ],
  [
    ["We could try a different route.","Ta có thể thử đường khác.",[["could try",[1216,1217,1224,1225]]]],
    ["Jo said it could snow tonight.","Jo nói tối nay có thể tuyết rơi.",[["could snow",[1222,1223,1234,1235]]]],
    "Gợi ý hành động khác dự đoán sự việc.", "Could trong tường thuật có thể giữ nguyên."
  ],
  [
    ["I could have won if I'd trained. What a pity!","Giá tập thì tôi đã có thể thắng. Tiếc thật!",[["could have won",[1226,1227,1228,1229,1232,1233]]]],
    ["It could have been Jo. It couldn't have been Kim.","Có thể là Jo. Không thể là Kim.",[["could have been",[1230,1231]],["couldn't have been",[1238,1239]]]],
    "Could have cho cơ hội đã mất hoặc suy đoán, couldn't have loại trừ.", "Không mặc định mọi could have đều là tiếc nuối."
  ],
  [
    ["You could have warned me!","Lẽ ra bạn có thể báo trước tôi chứ!",[["could have warned",[1236,1237]]]],
    ["Could you warn me next time?","Lần tới nhắc tôi trước nhé?",[["Could you warn",[1214]]]],
    "Hoàn thành ở ngôi hai có thể trách móc, câu hỏi hướng tới lần tới.", "Ngữ điệu giúp phân biệt trách móc với khả năng."
  ],
];
