import type { BookChapter, BookItem } from './bookCatalog';

/**
 * Offline Knowledge Expansion Pack:
 * - Adds Chapters 3 & 4 to all 16 base curated books (total 4 deep chapters each)
 * - Adds 8 brand-new 4-chapter books (1 more per topic across all 8 topics -> 24 books, 96 offline chapters)
 * Strictly zero emojis.
 */

export const EXTRA_CHAPTERS_BY_BOOK_ID: Record<string, BookChapter[]> = {
  'curated-wealth-of-nations': [
    {
      id: 'econ-smith-3',
      title: 'Chương 3: Thương Mại Tự Do, Lợi Thế So Sánh & Sự Sụp Đổ Của Chủ Nghĩa Trọng Thương',
      paragraphs: [
        'Trước thời Adam Smith, hầu hết các cường quốc châu Âu tin vào chủ nghĩa trọng thương: họ cho rằng sự giàu có của một quốc gia được đo bằng lượng vàng bạc chất đống trong kho bạc hoàng gia, vì vậy phải tìm mọi cách cấm nhập khẩu, trợ cấp xuất khẩu và dựng hàng rào thuế quan thật cao. Adam Smith chỉ ra sai lầm cốt lõi của tư duy này: vàng bạc chỉ là phương tiện trao đổi, còn sự thịnh vượng thật sự nằm ở tổng lượng hàng hóa và dịch vụ hữu ích mà người dân có thể sản xuất và tiêu dùng.',
        'Ông đặt một phép so sánh giản dị nhưng sắc bén: không một người chủ gia đình khôn ngoan nào lại cố tự may giày và tự đóng bàn ghế nếu mua ngoài rẻ hơn nhiều so với công sức bỏ ra. Điều đúng với một hộ gia đình cũng đúng với một quốc gia. Khi các vùng đất và các nước tập trung vào thứ mình làm hiệu quả nhất rồi trao đổi tự do với nhau, chiếc bánh kinh tế chung phình to ra cho mọi bên tham gia, thay vì trò chơi có tổng bằng không nơi kẻ này giàu lên chỉ khi kẻ kia nghèo đi.',
        'Trong đời sống nghề nghiệp cá nhân ngày nay, nguyên lý thương mại tự do và chuyên môn hóa nhắc nhở chúng ta không nên dàn trải làm tất cả mọi việc ở mức trung bình. Hãy xác định năng lực mang lại giá trị biên cao nhất của bản thân, đầu tư sâu vào lợi thế so sánh đó, và trao đổi phần còn lại thông qua hợp tác hoặc công cụ hỗ trợ.',
      ],
    },
    {
      id: 'econ-smith-4',
      title: 'Chương 4: Vai Trò Đúng Đắn Của Nhà Nước & Thể Chế Minh Bạch Trong Tăng Trưởng',
      paragraphs: [
        'Nhiều người hiểu nhầm rằng Adam Smith chủ trương một thị trường hoàn toàn vô chính phủ. Thực tế trong quyển năm của Của Cải Của Các Quốc Gia, ông dành rất nhiều trang phân tích ba trụ cột không thể thiếu của nhà nước: bảo vệ quốc phòng, xây dựng hệ thống tư pháp công minh để bảo vệ quyền sở hữu và hợp đồng, cùng với việc đầu tư những công trình hạ tầng công cộng và giáo dục nền tảng mà tư nhân đơn lẻ khó tự gánh vác.',
        'Adam Smith cũng sớm cảnh báo về nguy cơ các nhóm lợi ích độc quyền câu kết để ép giá người tiêu dùng và bóp nghẹt đối thủ mới. Một thị trường chỉ thực sự tạo ra phồn vinh khi luật chơi rõ ràng, quyền tài sản được tôn trọng và cánh cửa cạnh tranh luôn mở cho người sáng tạo. Hai trăm năm lịch sử kinh tế hiện đại đã chứng minh nhận định này: sự khác biệt lớn nhất giữa quốc gia thịnh vượng và quốc gia trì trệ không nằm ở tài nguyên thiên nhiên mà nằm ở chất lượng thể chế và niềm tin xã hội.',
        'Nhìn rộng ra quản trị doanh nghiệp, một tổ chức vững mạnh cũng cần cân bằng giữa tự do sáng tạo ở tuyến đầu và bộ quy tắc minh bạch, công bằng ở tầng hệ thống. Tự do không có kỷ luật sẽ sinh hỗn loạn, còn kỷ luật không có tự do sẽ triệt tiêu động lực đổi mới.',
      ],
    },
  ],

  'curated-economics-one-lesson': [
    {
      id: 'econ-haz-3',
      title: 'Chương 3: Giá Trần, Trợ Cấp & Những Hệ Quả Trái Ngược Của Can Thiệp Ngắn Hạn',
      paragraphs: [
        'Một trong những bài học sâu sắc nhất của kinh tế học ứng dụng là cơ chế giá không phải con số tùy tiện mà là tín hiệu thông tin cực kỳ tinh vi. Khi một mặt hàng khan hiếm, giá tăng lên lập tức gửi hai thông điệp song song: nhắc người tiêu dùng sử dụng tiết kiệm hơn và khuyến khích các nhà sản xuất đổ thêm vốn, công nghệ để tăng nguồn cung. Khi ta ép giữ giá thấp bằng mệnh lệnh hành chính mà không giải quyết nguồn cung, tình trạng thiếu hụt lập tức xuất hiện kèm theo thị trường chợ đen và chất lượng đi xuống.',
        'Tương tự, mọi khoản trợ cấp cho một ngành kém hiệu quả đều phải lấy từ thuế thu trên những ngành đang làm ăn hiệu quả hoặc từ việc in thêm tiền làm giảm sức mua chung. Người làm kinh tế tỉnh táo luôn đặt câu hỏi kép: khoản hỗ trợ này giúp ai trước mắt, và nó âm thầm lấy đi cơ hội đầu tư ở những lĩnh vực nào về lâu dài?',
        'Áp dụng vào tài chính cá nhân, những giải pháp cắt ngọn như vay thẻ tín dụng trả nợ cũ hay ham lợi nhuận cam kết cao phi thực tế đều là dạng can thiệp ngắn hạn tạo hệ quả dài hạn nặng nề. Giải pháp bền vững luôn bắt đầu từ việc đối diện thẳng với dòng tiền thực và tăng năng lực tạo giá trị thật.',
      ],
    },
    {
      id: 'econ-haz-4',
      title: 'Chương 4: Tiết Kiệm, Đầu Tư Sản Xuất & Nghệ Thuật Đọc Chu Kỳ Vĩ Mô',
      paragraphs: [
        'Xã hội thường tung hô tiêu dùng như động cơ tăng trưởng duy nhất, nhưng kinh tế học nền tảng chỉ rõ: không có tích lũy tiết kiệm và đầu tư vào máy móc, tri thức, hạ tầng thì không thể có năng suất cao để tiêu dùng lâu dài. Tiết kiệm không phải là hành vi cất tiền chết một chỗ, mà là nguồn vốn chảy vào các dự án sản xuất, phát minh công nghệ và mở rộng doanh nghiệp.',
        'Khi đọc tin tức vĩ mô hằng ngày, bạn chỉ cần theo dõi bốn biến số cốt lõi để không bị nhiễu loạn bởi tiếng ồn thị trường: xu hướng lạm phát thực, mặt bằng lãi suất điều hành, tốc độ tăng trưởng tín dụng và năng suất lao động dài hạn. Khi tín dụng bơm quá nhanh vượt xa năng suất thật, bong bóng tài sản sẽ hình thành; khi lãi suất tăng để hạ nhiệt lạm phát, những mô hình kinh doanh dựa vào đòn bẩy mỏng sẽ bị sàng lọc đầu tiên.',
        'Người hiểu chu kỳ không cố đoán đỉnh đáy từng tuần, mà xây dựng cấu trúc tài chính đủ sức sống sót qua mùa đông tín dụng và có sẵn nguồn lực để nắm bắt cơ hội khi tài sản tốt bị định giá thấp.',
      ],
    },
  ],

  'curated-the-crowd': [
    {
      id: 'psy-lebon-3',
      title: 'Chương 3: Tâm Lý Bầy Đàn Trên Thị Trường Tài Chính & Mạng Xã Hội Hiện Đại',
      paragraphs: [
        'Dù Gustave Le Bon viết cuốn Tâm Lý Học Đám Đông từ cuối thế kỷ mười chín, mọi quy luật ông mô tả đang diễn ra mạnh mẽ gấp nhiều lần trên không gian số hôm nay. Thuật toán mạng xã hội vô tình biến hàng triệu người ngồi một mình trước màn hình thành một đám đông tâm lý khổng lồ: cảm xúc phẫn nộ, sợ hãi hay hưng phấn được khuếch đại chỉ trong vài phút, tạo ra những cơn bão dư luận và sóng đầu cơ dữ dội.',
        'Trên thị trường chứng khoán, bất động sản hay tiền mã hóa, đám đông thường đi qua bốn giai đoạn lặp lại suốt hàng trăm năm: nghi ngờ âm thầm ở vùng đáy, hào hứng nhập cuộc khi giá đã tăng mạnh, cuồng nhiệt tin rằng lần này sẽ khác và cuối cùng là hoảng loạn bán tháo đúng lúc giá trị thật hấp dẫn nhất. Sở dĩ vòng lặp này chưa từng biến mất là vì công nghệ thay đổi rất nhanh, nhưng cấu trúc não bộ cảm xúc của con người gần như không đổi sau hàng vạn năm tiến hóa.',
        'Biết cách nhận diện các dấu hiệu quá nhiệt của đám đông — như khi những người chưa từng tìm hiểu tài chính bắt đầu bàn tán chắc nịch về lợi nhuận dễ dàng — là tấm khiên quý giá giúp bạn bảo vệ thành quả lao động của mình.',
      ],
    },
    {
      id: 'psy-lebon-4',
      title: 'Chương 4: Rèn Luyện Bản Lĩnh Tư Duy Độc Lập Giữa Tiếng Ồn Tập Thể',
      paragraphs: [
        'Độc lập tư duy không có nghĩa là lúc nào cũng làm ngược lại số đông một cách cố chấp, vì đôi khi đám đông vẫn đúng ở giai đoạn đầu của một xu hướng lớn. Độc lập tư duy nghĩa là bạn đưa ra quyết định dựa trên dữ liệu kiểm chứng được, nguyên lý nền tảng và khung quản trị rủi ro riêng, thay vì dựa trên cảm giác an toàn giả tạo khi thấy nhiều người làm giống mình.',
        'Một kỹ thuật thực hành rất hiệu quả là quy tắc trì hoãn hai mươi bốn giờ cho mọi quyết định lớn phát sinh từ cảm xúc mạnh. Khi bạn thấy một thông tin gây bức xúc hoặc một cơ hội khiến tim đập nhanh vì sợ lỡ tàu, hãy viết lập luận phản biện mạnh nhất chống lại quyết định đó ra giấy và ngủ một giấc trước khi hành động. Phần lớn cơn sốt tâm lý sẽ tan biến chỉ sau một đêm.',
        'Ngoài ra, hãy chủ động chọn lọc môi trường thông tin và nhóm bạn đồng hành. Khi xung quanh bạn là những người điềm tĩnh, trọng bằng chứng và sẵn sàng góp ý thẳng thắn, sức đề kháng tâm lý trước hiệu ứng đám đông sẽ tăng lên rõ rệt.',
      ],
    },
  ],

  'curated-cognitive-biases': [
    {
      id: 'psy-cog-3',
      title: 'Chương 3: Hai Hệ Thống Tư Duy — Bản Năng Tốc Độ Cao & Lý Trí Chậm Rãi',
      paragraphs: [
        'Tâm lý học nhận thức hiện đại mô tả bộ não con người vận hành qua hai cơ chế phối hợp: Hệ thống Một hoạt động tự động, cực nhanh, dựa vào trực giác và cảm xúc; Hệ thống Hai hoạt động chậm rãi, đòi hỏi nỗ lực tập trung để tính toán, so sánh xác suất và kiểm chứng lập luận. Vì não bộ có xu hướng tiết kiệm năng lượng sinh học, Hệ thống Một thường giành quyền trả lời trước cả khi Hệ thống Hai kịp vào cuộc.',
        'Cơ chế này giúp ta phản xạ nhanh trong đời sống hằng ngày như né xe trên đường hay nhận ra gương mặt người quen, nhưng lại gây ra hàng loạt sai lầm nghiêm trọng trước các bài toán phức tạp: ta dễ đánh giá xác suất dựa vào mức độ sinh động của câu chuyện vừa nghe thay vì thống kê thực tế, và ta hay nhầm lẫn sự trôi chảy của một lập luận với tính đúng đắn của nó.',
        'Người làm tri thức xuất sắc không tìm cách loại bỏ trực giác, mà biết rõ khi nào nên tin trực giác và khi nào bắt buộc phải đánh thức Hệ thống Hai: đặc biệt khi đặt cược tiền bạc lớn, ký kết hợp đồng dài hạn, tuyển người chủ chốt hoặc đánh giá nguyên nhân thất bại.',
      ],
    },
    {
      id: 'psy-cog-4',
      title: 'Chương 4: Bộ Công Cụ Chống Thiên Kiến — Checklist, Pre-Mortem & Nhật Ký Quyết Định',
      paragraphs: [
        'Chỉ biết tên các thiên kiến nhận thức là chưa đủ, bởi bộ não rất giỏi nhận ra sai lệch ở người khác nhưng lại mù mờ trước sai lệch của chính mình. Để cải thiện chất lượng ra quyết định thật sự, chúng ta cần biến tư duy phản biện thành quy trình cụ thể thay vì trông chờ vào trí nhớ lúc căng thẳng.',
        'Kỹ thuật đầu tiên là phân tích tiền tử vong (Pre-Mortem): trước khi bắt đầu một dự án hoặc khoản đầu tư, hãy giả định rằng một năm sau mọi thứ đã thất bại hoàn toàn và viết ra năm nguyên nhân khả dĩ nhất dẫn đến kết cục đó. Bài tập này phá vỡ ảo tưởng lạc quan và giúp bạn vá lỗ hổng ngay từ trên giấy.',
        'Kỹ thuật thứ hai là nhật ký quyết định: mỗi lần đưa ra lựa chọn quan trọng, hãy ghi lại bạn dự đoán điều gì sẽ xảy ra, vì sao bạn tin như vậy và xác suất thành công ước tính là bao nhiêu. Sáu tháng sau đọc lại, bạn sẽ nhìn thấy rõ đâu là năng lực phán đoán thật và đâu chỉ là may mắn nhất thời, từ đó tiến bộ nhanh vượt bậc.',
      ],
    },
  ],

  'curated-art-of-war': [
    {
      id: 'biz-aow-3',
      title: 'Chương 3: Nghệ Thuật Quản Trị Nguồn Lực, Hậu Cần & Tốc Độ Thực Thi',
      paragraphs: [
        'Tôn Tử đặc biệt nhấn mạnh yếu tố hậu cần trong chương Tác Chiến: một đội quân tinh nhuệ đến đâu mà kéo dài chiến dịch quá sức chịu đựng của ngân khố và tiếp vận thì sớm muộn cũng tự suy kiệt trước khi đánh thắng địch. Trong kinh doanh hiện đại, dòng tiền và biên lợi nhuận chính là mạch máu hậu cần của doanh nghiệp. Rất nhiều công ty có sản phẩm tốt nhưng sụp đổ vì đốt tiền mở rộng quá nhanh trước khi chứng minh được mô hình kinh tế đơn vị dương.',
        'Ông cũng dạy nguyên tắc "Binh quý thần tốc" — tốc độ ra quyết định và triển khai sau khi đã chuẩn bị kỹ lưỡng. Chuẩn bị phải thật cẩn trọng, đo đếm từng giả định như người đánh cờ tính trước nhiều nước; nhưng một khi đã nhìn thấy cửa sổ cơ hội mở ra, hành động phải dứt khoát và tập trung toàn lực vào một điểm đột phá duy nhất thay vì rải quân mỏng khắp nơi.',
        'Một bài học quý khác là "Nhân lương ư địch" — tận dụng nguồn lực từ chính hệ sinh thái và khách hàng. Doanh nghiệp thông minh xây sản phẩm giải quyết nỗi đau cấp thiết đến mức doanh thu từ khách hàng đầu tiên tự nuôi dưỡng chu kỳ phát triển tiếp theo, giảm tối đa sự lệ thuộc vào vốn vay đắt đỏ.',
      ],
    },
    {
      id: 'biz-aow-4',
      title: 'Chương 4: Dụng Gián & Tình Báo Thị Trường — Hiểu Khách Hàng Hơn Chính Đối Thủ',
      paragraphs: [
        'Chương cuối cùng của Binh Pháp Tôn Tử nói về Dụng Gián — tức là thu thập thông tin tình báo chính xác để "biết mình biết người, trăm trận không nguy". Trong thương trường văn minh ngày nay, tình báo chiến lược không phải là mánh khóe mờ ám mà là năng lực nghiên cứu thị trường sâu sắc, lắng nghe trực tiếp khách hàng, phân tích dữ liệu hành vi và thử nghiệm thực địa liên tục.',
        'Phần lớn lãnh đạo thất bại không phải vì thiếu ý tưởng vĩ đại, mà vì ra quyết định trong phòng kín dựa trên giả định chủ quan đã lỗi thời. Họ nghe báo cáo đã được tô hồng thay vì xuống trực tiếp điểm bán, đọc phản hồi chê bai của khách hàng hay trải nghiệm sản phẩm đối thủ như một người dùng bình thường.',
        'Khi bạn xây được vòng phản hồi thông tin trung thực và nhanh hơn đối thủ, bạn sẽ nhìn thấy sự dịch chuyển nhu cầu thị trường sớm hơn vài quý, điều chỉnh sản phẩm kịp lúc và chiến thắng bằng sự chuẩn bị thay vì phải lao vào cuộc chiến đốt tiền giảm giá.',
      ],
    },
  ],

  'curated-the-prince': [
    {
      id: 'biz-mac-3',
      title: 'Chương 3: Quản Trị Sự Thay Đổi & Cái Giá Của Việc Cải Cách Tổ Chức',
      paragraphs: [
        'Machiavelli viết một nhận xét nổi tiếng vẫn khiến các nhà quản trị hiện đại phải gật đầu: không có việc gì khó thực hiện, bấp bênh khi dẫn dắt và nguy hiểm lúc triển khai hơn việc thiết lập một trật tự mới. Lý do rất thực tế: những người đang hưởng lợi từ quy trình cũ sẽ chống đối quyết liệt, còn những người có thể hưởng lợi từ quy trình mới thường chỉ ủng hộ dè dặt vì chưa tin chắc cải cách sẽ thành công.',
        'Hiểu rõ bản chất tâm lý tổ chức này giúp người lãnh đạo không rơi vào thất vọng khi đề xuất đổi mới gặp lực cản. Cải cách hiệu quả không thể chỉ dựa vào bài phát biểu truyền cảm hứng; nó đòi hỏi một nhóm tiên phong đủ tin cậy, những thắng lợi nhỏ nhưng rõ ràng trong chín mươi ngày đầu để tạo niềm tin, và cơ chế thưởng phạt gắn chặt với hành vi mới.',
        'Lãnh đạo thực chiến cũng hiểu rằng sự do dự nửa vời còn tai hại hơn một quyết định cứng rắn nhưng minh bạch. Khi tổ chức cần tái cấu trúc hoặc cắt bỏ dự án kém hiệu quả, hãy làm gọn gàng, nhân văn nhưng dứt khoát một lần thay vì kéo dài nỗi bất an qua nhiều tháng.',
      ],
    },
    {
      id: 'biz-mac-4',
      title: 'Chương 4: Nghệ Thuật Cân Bằng Giữa Sự Kính Trọng, Niềm Tin & Kỷ Luật Thực Thi',
      paragraphs: [
        'Một câu hỏi kinh điển trong Quân Vương là nhà lãnh đạo nên được yêu quý hay được kính nể? Ở góc nhìn quản trị hiện đại, lãnh đạo dễ dãi chiều lòng tất cả mọi người sẽ nhanh chóng mất tiêu chuẩn chất lượng, khiến người giỏi chán nản rời đi còn người làm việc hời hợt ở lại. Ngược lại, lãnh đạo độc đoán gieo rắc sợ hãi sẽ bóp nghẹt sáng tạo và khiến cấp dưới giấu giếm sự cố.',
        'Điểm cân bằng bền vững nằm ở sự tôn trọng được xây từ hai trụ cột: chuẩn mực công việc cao nhất quán và sự công bằng tuyệt đối. Nhân sự chấp nhận áp lực mục tiêu cao khi họ thấy người đứng đầu cũng giữ kỷ luật nghiêm ngặt với chính mình, bảo vệ đội ngũ trước bất công và ghi nhận xứng đáng công sức của người làm thật.',
        'Cuối cùng, Machiavelli nhấn mạnh rằng thước đo đầu tiên để đánh giá trí tuệ của một người đứng đầu chính là nhìn vào đội ngũ cố vấn quanh họ. Người lãnh đạo giỏi chọn người dám nói sự thật khó nghe, tôn trọng chuyên môn của họ và luôn giữ quyền quyết định cuối cùng trên vai mình.',
      ],
    },
  ],

  'curated-public-speaking-sales': [
    {
      id: 'sales-carn-3',
      title: 'Chương 3: Cấu Trúc Một Bài Trình Bày Thuyết Phục Trong 5 Phút',
      paragraphs: [
        'Phần lớn bài thuyết trình bán hàng và gọi vốn thất bại ngay từ hai phút đầu vì người nói mở màn bằng lịch sử công ty dài dòng và danh sách tính năng khô khan. Khán giả và khách hàng luôn mang trong đầu một câu hỏi thầm lặng: điều này giải quyết vấn đề gì cho tôi ngay lúc này? Một cấu trúc thuyết phục kinh điển luôn đảo ngược trình tự đó.',
        'Bước một là mở đầu bằng một bối cảnh quen thuộc hoặc con số chạm đúng nỗi đau hiện tại của người nghe. Bước hai là vẽ rõ bức tranh chi phí nếu tiếp tục giữ nguyên hiện trạng. Bước ba mới giới thiệu giải pháp cốt lõi của bạn bằng ngôn ngữ giản dị, tránh biệt ngữ kỹ thuật rườm rà. Bước bốn là chứng minh bằng một câu chuyện khách hàng thực tế có kết quả đo được trước và sau. Bước năm là lời kêu gọi hành động cụ thể, dễ thực hiện ngay.',
        'Hãy nhớ nguyên tắc vàng của Dale Carnegie: chuẩn bị thừa gấp ba lần nội dung sẽ nói, nhưng khi đứng trước người nghe chỉ giữ lại ba ý sắc bén nhất. Sự mạch lạc và tự tin luôn đến từ việc bạn thực sự làm chủ chủ đề chứ không phải học thuộc lòng từng chữ.',
      ],
    },
    {
      id: 'sales-carn-4',
      title: 'Chương 4: Vượt Qua Nỗi Sợ Sân Khấu & Nghệ Thuật Kết Nối Bằng Ngôn Ngữ Cơ Thể',
      paragraphs: [
        'Cảm giác hồi hộp trước một buổi trình bày quan trọng không phải là dấu hiệu yếu kém mà là phản ứng sinh học bình thường giúp cơ thể bơm thêm năng lượng tập trung. Thay vì tự nhủ phải hết run, các diễn giả hàng đầu chuyển hóa sự căng thẳng đó thành sự hào hứng muốn chia sẻ một điều thực sự có ích cho người ngồi đối diện.',
        'Ngôn ngữ cơ thể và nhịp thở quyết định phần lớn ấn tượng tin cậy. Trước khi bắt đầu, hãy đứng vững trên cả hai bàn chân, thả lỏng vai, hít sâu chậm rãi và dành trọn hai giây mỉm cười giao tiếp bằng mắt với người nghe trước khi cất lời đầu tiên. Tốc độ nói vừa phải kèm những khoảng dừng có chủ ý sau mỗi ý quan trọng tạo ra uy lực thuyết phục mạnh hơn rất nhiều so với việc nói nhanh liên tục.',
        'Kỹ năng thuyết trình cũng giống như bơi lội: bạn không thể giỏi chỉ bằng việc đọc sách mà phải luyện tập qua những tình huống thật, ghi âm lại giọng mình, lắng nghe chỗ nào còn thừa từ đệm và tinh chỉnh từng chút một sau mỗi lần xuất hiện.',
      ],
    },
  ],

  'curated-consultative-sales': [
    {
      id: 'sales-cons-3',
      title: 'Chương 3: Bản Đồ Ra Quyết Định B2B & Cách Đồng Hành Cùng Người Ủng Hộ Nội Bộ',
      paragraphs: [
        'Trong bán hàng giá trị cao hoặc bán hàng doanh nghiệp, người đầu tiên nói chuyện với bạn hiếm khi là người duy nhất ký duyệt ngân sách. Thường có ít nhất ba vai trò tham gia: người sử dụng trực tiếp quan tâm đến sự tiện lợi, trưởng bộ phận quan tâm đến hiệu quả vận hành, và giám đốc tài chính hoặc chủ doanh nghiệp quan tâm đến tỷ suất hoàn vốn và rủi ro triển khai.',
        'Sai lầm phổ biến của người bán hàng là chỉ thuyết phục người liên hệ đầu tiên rồi hy vọng họ sẽ đi thuyết phục sếp hộ mình. Thực tế, người liên hệ đó hiếm khi trình bày trọn vẹn giá trị sản phẩm như bạn. Người bán hàng tư vấn xuất sắc sẽ chủ động trang bị cho người ủng hộ nội bộ một bản tóm tắt một trang rõ ràng gồm bài toán hiện tại, phương án triển khai, thời gian hoàn vốn dự kiến và phương án giảm rủi ro.',
        'Khi bạn giúp khách hàng dễ dàng bảo vệ quyết định mua hàng trước ban lãnh đạo bằng số liệu minh bạch, bạn không còn đứng ở phía đối diện bàn đàm phán mà đã trở thành đối tác đáng tin cậy cùng phía với họ.',
      ],
    },
    {
      id: 'sales-cons-4',
      title: 'Chương 4: Kỷ Luật Chăm Sóc Sau Bán & Biến Khách Hàng Thành Kênh Giới Thiệu Vàng',
      paragraphs: [
        'Khoảnh khắc khách hàng ký hợp đồng hoặc chuyển khoản không phải điểm kết thúc của quy trình bán hàng, mà là điểm khởi đầu của niềm tin dài hạn. Rất nhiều đội ngũ bán hàng nhiệt tình săn đón trước khi chốt đơn nhưng lại biến mất ngay sau khi thu tiền, để lại cảm giác hụt hẫng khiến khách hàng không bao giờ quay lại.',
        'Chi phí tìm một khách hàng mới luôn cao gấp năm đến bảy lần chi phí giữ chân và mở rộng giá trị từ khách hàng hiện hữu. Một quy trình chăm sóc chuyên nghiệp bao gồm việc hướng dẫn nhận giá trị sớm trong bảy ngày đầu, chủ động kiểm tra kết quả sau ba mươi ngày và gửi thêm những gợi ý tối ưu thực tế mà khách hàng chưa nghĩ tới.',
        'Khi khách hàng nhận được kết quả vượt mong đợi và cảm thấy được đồng hành thật tâm, lời giới thiệu từ họ sẽ mang lại những giao dịch mới với tỷ lệ thành công cao gấp nhiều lần mọi chiến dịch quảng cáo lạnh.',
      ],
    },
  ],

  'curated-scientific-advertising': [
    {
      id: 'mkt-hop-3',
      title: 'Chương 3: Tâm Lý Khách Hàng Khi Đọc Quảng Cáo & Sức Mạnh Của Lợi Ích Rõ Ràng',
      paragraphs: [
        'Claude Hopkins nhấn mạnh một sự thật giản dị nhưng bị lãng quên trong hàng nghìn chiến dịch truyền thông tốn kém: khách hàng không quan tâm đến công ty của bạn vĩ đại thế nào hay bạn tự hào về giải thưởng gì; họ chỉ quan tâm sản phẩm của bạn giúp cuộc sống và công việc của họ tốt đẹp hơn ra sao. Mọi câu chữ tự ca ngợi chung chung đều là sự lãng phí ngân sách.',
        'Thay vì dùng những tính từ sáo rỗng như tốt nhất, hàng đầu hay đột phá, quảng cáo khoa học dùng bằng chứng cụ thể và câu chuyện hậu trường đáng tin cậy. Chẳng hạn khi Hopkins quảng bá cho một hãng bia, ông không nói bia tinh khiết nhất mà mô tả chi tiết quy trình rửa chai bằng hơi nước nóng bốn lần và lọc không khí phòng ủ men. Dù các hãng khác cũng làm gần giống vậy, việc người đầu tiên giải thích rõ quy trình khiến khách hàng lập tức tin tưởng tuyệt đối.',
        'Trong môi trường số hiện đại, nguyên tắc này đúng nguyên vẹn cho trang bán hàng, bài viết chuyên môn và video ngắn: hãy cho người xem thấy quy trình thật, con số thật, kết quả kiểm chứng thật và hướng dẫn họ bước tiếp theo thật rõ ràng.',
      ],
    },
    {
      id: 'mkt-hop-4',
      title: 'Chương 4: Thử Nghiệm A/B, Chi Phí Thu Hút Khách Hàng & Mở Rộng Quy Mô An Toàn',
      paragraphs: [
        'Điều làm nên tên tuổi vĩ đại của Claude Hopkins là ông chưa bao giờ đánh cược toàn bộ ngân sách vào một ý tưởng sáng tạo chưa qua kiểm chứng. Ngay từ đầu thế kỷ hai mươi, ông đã dùng mã phiếu cắt báo khác nhau cho từng phiên bản tiêu đề và từng tờ báo để đo chính xác từng đồng quảng cáo mang về bao nhiêu đơn hàng thật.',
        'Tư duy thử nghiệm nhỏ trước khi đánh lớn cực kỳ quan trọng với chủ doanh nghiệp và marketer ngày nay. Khi có ý tưởng mới, hãy thử nghiệm trên một nhóm khách hàng nhỏ với hai phiên bản khác nhau ở duy nhất một biến số — ví dụ thay đổi tiêu đề hoặc lời đề nghị dùng thử — rồi nhìn vào tỷ lệ chuyển đổi và chi phí trên mỗi đơn hàng thực tế thay vì tranh cãi bằng cảm tính trong phòng họp.',
        'Khi bạn tìm ra một thông điệp có lợi nhuận dương ổn định trên quy mô nhỏ, việc tăng ngân sách lúc đó không còn là canh bạc may rủi mà trở thành một cỗ máy tăng trưởng có thể dự báo được.',
      ],
    },
  ],

  'curated-brand-positioning': [
    {
      id: 'mkt-pos-3',
      title: 'Chương 3: Tìm Ngách Độc Tôn & Chiến Lược Dẫn Đầu Một Phân Khúc Nhỏ Trước Khi Mở Rộng',
      paragraphs: [
        'Sai lầm chết người của hầu hết thương hiệu mới là muốn bán cho tất cả mọi người ngay từ ngày đầu. Khi cố gắng chiều lòng mọi phân khúc, thông điệp trở nên nhạt nhòa, sản phẩm thiếu điểm nhấn và bạn buộc phải đối đầu trực diện với những gã khổng lồ đã có ngân sách marketing gấp trăm lần.',
        'Định vị thông minh đi theo hướng ngược lại: thu hẹp mặt trận để trở thành lựa chọn số một không thể thay thế trong một ngách cụ thể có nỗi đau rõ ràng. Khi khách hàng trong ngách đó nhắc đến vấn đề của họ và nghĩ ngay đến tên thương hiệu của bạn, bạn đã chiếm được cứ điểm vững chắc trong tâm trí thị trường.',
        'Chỉ sau khi thống trị ngách đầu tiên với dòng tiền khỏe mạnh và cộng đồng khách hàng trung thành, thương hiệu mới nên mở rộng dần sang các phân khúc lân cận giống như cách giọt dầu loang từng vòng chắc chắn.',
      ],
    },
    {
      id: 'mkt-pos-4',
      title: 'Chương 4: Xây Dựng Tài Sản Nội Dung Dài Hạn & Hệ Sinh Thái Khách Hàng Tự Vận Hành',
      paragraphs: [
        'Quảng cáo trả phí giống như thuê nhà: ngày nào còn trả tiền ngày đó còn có khách ghé thăm, dừng trả tiền là lưu lượng biến mất. Trong khi đó, nội dung giá trị sâu sắc, thương hiệu uy tín và danh sách cộng đồng tự nguyện theo dõi giống như xây ngôi nhà thuộc sở hữu của riêng bạn, tạo ra giá trị cộng dồn năm này qua năm khác.',
        'Một hệ thống nội dung bền vững cần kết hợp ba tầng: tầng thu hút giải đáp những câu hỏi phổ biến nhất của người mới, tầng chuyên sâu chứng minh năng lực giải quyết vấn đề phức tạp bằng các hướng dẫn thực chiến, và tầng niềm tin chia sẻ câu chuyện thật, giá trị cốt lõi cùng kết quả của khách hàng đã đồng hành.',
        'Khi thương hiệu liên tục cho đi tri thức hữu ích một cách hào phóng và nhất quán, khách hàng sẽ tự tìm đến bạn trong tâm thế tin tưởng sẵn, biến quá trình bán hàng trở nên nhẹ nhàng và bền vững hơn gấp nhiều lần.',
      ],
    },
  ],

  'curated-meditations': [
    {
      id: 'sh-med-3',
      title: 'Chương 3: Nghệ Thuật Làm Chủ Cảm Xúc, Cơn Giận & Lòng Bao Dung Trong Nghịch Cảnh',
      paragraphs: [
        'Mỗi buổi sáng thức dậy, Hoàng đế Marcus Aurelius tự nhắc mình rằng hôm nay ông chắc chắn sẽ gặp những người nóng nảy, vô ơn, ích kỷ hoặc thiển cận. Ông không viết điều đó với thái độ bi quan cay nghiệt, mà để chuẩn bị trước tâm thế bình thản: họ hành xử như vậy bởi họ chưa nhận thức rõ điều gì thực sự tốt đẹp, cũng như một người bước hụt trong bóng tối.',
        'Triết học Khắc Kỷ nhìn nhận cơn giận như một dạng điên loạn ngắn hạn luôn gây tổn hại cho chính người nuôi dưỡng nó nhiều hơn là đối tượng bị giận. Giữa kích thích từ bên ngoài và phản ứng của chúng ta luôn tồn tại một khoảng trống nhỏ. Sức mạnh nội tâm nằm ở việc mở rộng khoảng trống ấy bằng một nhịp thở sâu để lý trí kịp hỏi: phản ứng này có giúp sự việc tốt hơn không, hay chỉ làm tình huống tồi tệ thêm?',
        'Khi bạn ngừng đòi hỏi thế giới và người khác phải vận hành đúng theo kỳ vọng của mình, bạn tiết kiệm được nguồn năng lượng tinh thần khổng lồ để tập trung vào phẩm giá, sự tử tế và trách nhiệm của chính bản thân.',
      ],
    },
    {
      id: 'sh-med-4',
      title: 'Chương 4: Memento Mori — Sống Tỉnh Thức Từng Ngày & Chọn Điều Thực Sự Quan Trọng',
      paragraphs: [
        'Một chủ đề xuyên suốt cuốn Suy Tưởng là suy niệm về sự hữu hạn của đời người. Không phải để sống trong lo âu, mà để tỉnh thức khỏi ảo tưởng rằng chúng ta có vô hạn thời gian để trì hoãn những việc đáng làm, để giữ mãi những giận hờn nhỏ nhặt hay chạy theo sự công nhận hời hợt từ người xa lạ.',
        'Marcus Aurelius khuyên bản thân hãy thực hiện mỗi hành động trong ngày như thể đó là công việc xứng đáng nhất của cuộc đời mình: làm trọn vẹn, không qua loa, không khoe khoang, không phàn nàn. Khi tâm trí thôi lang thang giữa nuối tiếc quá khứ và lo lắng tương lai, hiện tại trở nên sáng rõ và bình an lạ thường.',
        'Cuối mỗi ngày, dành năm phút tự soi chiếu ba câu hỏi của phái Khắc Kỷ — hôm nay mình đã làm tốt điều gì, điều gì chưa trọn vẹn và ngày mai có thể làm tốt hơn ra sao — là phương pháp tự rèn luyện giản dị nhưng bền bỉ nhất qua hai nghìn năm lịch sử.',
      ],
    },
  ],

  'curated-24-hours': [
    {
      id: 'sh-24h-3',
      title: 'Chương 3: Tiết Kiệm Năng Lượng Tinh Thần & Nghệ Thuật Nói Không Với Sự Phân Tâm',
      paragraphs: [
        'Quản lý thời gian thực chất không phải là nhồi nhét thêm thật nhiều đầu việc vào lịch trình kín mít, mà là quản lý năng lượng và sự tập trung. Một giờ làm việc với tâm trí sáng suốt, không bị cắt vụn bởi thông báo điện thoại và tin nhắn linh tinh mang lại giá trị lớn hơn cả một buổi chiều ngồi trước bàn làm việc trong trạng thái mệt mỏi và phân tán.',
        'Arnold Bennett chỉ ra rằng kẻ đánh cắp thời gian tinh vi nhất không phải là những việc lớn bất ngờ, mà là những thói quen vô thức gặm nhấm mười lăm phút ở đây, ba mươi phút ở kia mỗi tối. Nếu ta không chủ động đặt lịch cho mục tiêu quan trọng nhất của đời mình, thời gian rảnh sẽ tự động bị lấp đầy bởi những thứ giải trí thụ động và lịch trình của người khác.',
        'Hãy thiết lập những khung giờ bất khả xâm phạm mỗi ngày — nơi điện thoại được đặt sang phòng khác, thông báo được tắt hoàn toàn và bạn chỉ tập trung giải quyết một nhiệm vụ tạo ra đột phá dài hạn cho sự nghiệp hoặc sức khỏe.',
      ],
    },
    {
      id: 'sh-24h-4',
      title: 'Chương 4: Đọc Sách Chủ Động, Ghi Chép & Chuyển Hóa Tri Thức Thành Hành Động',
      paragraphs: [
        'Đọc hàng chục cuốn sách mỗi năm nhưng không dừng lại suy ngẫm hay áp dụng cũng giống như ăn thật nhiều mà không tiêu hóa. Giá trị thật của một cuốn sách hay không nằm ở tốc độ bạn lật hết trang cuối, mà nằm ở số lượng thói quen hoặc quyết định cụ thể trong cuộc sống của bạn thay đổi tích cực nhờ cuốn sách ấy.',
        'Một phương pháp thực hành rất hiệu quả là quy tắc ba câu hỏi sau mỗi chương sách: ý tưởng cốt lõi nhất ở đây là gì, nó kết nối với trải nghiệm nào của mình, và trong bốn mươi tám giờ tới mình sẽ thử áp dụng một hành động nhỏ nào từ ý tưởng này? Chỉ cần mỗi tuần thực hành nhuần nhuyễn một nguyên lý nhỏ, sau một năm nền tảng tư duy và năng lực của bạn sẽ bước sang một tầng hoàn toàn khác.',
        'Khu vườn tâm trí của chúng ta không bao giờ để trống: nếu ta không chủ động gieo hạt giống tri thức, kỷ luật và lòng biết ơn mỗi ngày, cỏ dại của sự xao nhãng và bi quan sẽ tự mọc lên. Làm chủ hai mươi bốn giờ mỗi ngày chính là làm chủ vận mệnh của chính mình.',
      ],
    },
  ],

  'curated-relativity': [
    {
      id: 'tech-ein-3',
      title: 'Chương 3: Thí Nghiệm Tưởng Tượng & Nghệ Thuật Đặt Câu Hỏi Đảo Ngược Giả Định',
      paragraphs: [
        'Một trong những bài học quý giá nhất từ Albert Einstein không chỉ nằm ở các phương trình vật lý, mà ở cách ông tư duy bằng thí nghiệm tưởng tượng. Ngay từ tuổi thiếu niên, ông đã tự hỏi điều gì sẽ xảy ra nếu mình cưỡi trên một chùm ánh sáng, hay vì sao một người rơi tự do trong thang máy kín lại không cảm thấy trọng lượng của chính mình.',
        'Chính câu hỏi tưởng chừng giản đơn về chiếc thang máy rơi tự do ấy — điều mà ông gọi là ý nghĩ hạnh phúc nhất đời mình — đã dẫn đến Nguyên lý Tương đương và mở đường cho Thuyết Tương Đối Tổng Quát vĩ đại. Điều đó cho thấy những bước nhảy vọt khoa học lớn nhất thường không bắt đầu từ việc tính toán nhanh hơn người khác, mà từ việc dám nghi ngờ những điều ai cũng mặc nhiên coi là hiển nhiên.',
        'Trong học tập và sáng tạo công nghệ, thay vì chỉ học thuộc công thức để giải bài mẫu, hãy tập thói quen hình dung bản chất vật lý và trực quan đằng sau mỗi khái niệm. Khi bạn hiểu sâu đến mức có thể giải thích một ý tưởng phức tạp bằng ví dụ đời thường giản dị, tri thức đó mới thực sự thuộc về bạn.',
      ],
    },
    {
      id: 'tech-ein-4',
      title: 'Chương 4: Lỗ Đen, Sóng Hấp Dẫn & Sức Mạnh Của Khoa Học Cơ Bản Trước Thời Gian',
      paragraphs: [
        'Khi Einstein công bố Thuyết Tương Đối Tổng Quát vào năm một nghìn chín trăm mười lăm, nhiều hệ quả toán học của nó nghe như khoa học viễn tưởng: ánh sáng bị bẻ cong khi đi ngang ngôi sao lớn, tồn tại những vùng không thời gian cong cực độ đến mức ánh sáng không thoát ra được gọi là lỗ đen, và những gợn sóng lan truyền trên chính tấm vải không thời gian gọi là sóng hấp dẫn.',
        'Gần đúng một trăm năm sau, đài quan sát LIGO đã đo được trực tiếp sóng hấp dẫn từ hai lỗ đen va chạm cách Trái Đất hơn một tỷ năm ánh sáng, với độ chính xác nhỏ hơn một phần nghìn đường kính hạt proton. Kính thiên văn Chân Trời Sự Kiện cũng đã chụp được bức ảnh bóng lỗ đen đầu tiên trong lịch sử loài người.',
        'Câu chuyện này là minh chứng hùng hồn cho giá trị của nghiên cứu khoa học cơ bản: những câu hỏi thuần túy vì tò mò tìm hiểu quy luật tự nhiên hôm nay thường trở thành nền tảng cho những công nghệ thay đổi cả nền văn minh hàng chục năm sau.',
      ],
    },
  ],

  'curated-first-principles-ai': [
    {
      id: 'tech-ai-3',
      title: 'Chương 3: Vòng Phản Hồi Hệ Thống, Điểm Đòn Bẩy & Nghệ Thuật Kiến Trúc Sản Phẩm',
      paragraphs: [
        'Tư duy tuyến tính khiến ta tin rằng nguyên nhân A dẫn đến kết quả B theo đường thẳng đơn giản. Nhưng mọi hệ thống phức tạp trong công nghệ, kinh tế và tự nhiên đều vận hành bằng các vòng phản hồi: vòng phản hồi tăng cường khuếch đại xu hướng theo cấp số nhân như lãi kép hay hiệu ứng mạng lưới, còn vòng phản hồi cân bằng kéo hệ thống về trạng thái ổn định như bộ điều nhiệt.',
        'Khi thiết kế phần mềm, tổ chức hay quy trình làm việc với AI, người có tư duy hệ thống không vội vá từng triệu chứng bề mặt mà đi tìm điểm đòn bẩy — nơi một thay đổi nhỏ đúng vị trí có thể cải thiện hiệu suất toàn hệ thống gấp nhiều lần. Họ cũng luôn tính đến độ trễ phản hồi để không hành động thái quá khi kết quả chưa kịp hiển thị.',
        'Một nguyên tắc kỹ thuật then chốt là thiết kế theo mô-đun rõ ràng với giao diện đơn giản và khả năng quan sát trạng thái minh bạch. Hệ thống càng lớn thì sự đơn giản có kỷ luật càng trở thành lợi thế cạnh tranh sống còn.',
      ],
    },
    {
      id: 'tech-ai-4',
      title: 'Chương 4: Hợp Tác Người – AI & Xây Dựng Năng Lực Bền Vững Trong Kỷ Nguyên Tự Động Hóa',
      paragraphs: [
        'Mỗi làn sóng công nghệ lớn trong lịch sử đều làm giảm mạnh chi phí của một năng lực từng rất đắt đỏ: động cơ hơi nước giảm chi phí sức cơ bắp, điện toán đám mây giảm chi phí hạ tầng máy chủ, và trí tuệ nhân tạo tạo sinh đang làm giảm mạnh chi phí tổng hợp thông tin, viết mã và sản xuất bản nháp đầu tiên.',
        'Khi chi phí tạo ra câu trả lời trung bình tiệm cận bằng không, giá trị kinh tế sẽ dịch chuyển mạnh sang bốn năng lực mà con người vẫn giữ vai trò trung tâm: năng lực định nghĩa đúng bài toán đáng giải, năng lực thẩm định chất lượng và chịu trách nhiệm cuối cùng trước rủi ro thực tế, sự thấu cảm sâu sắc với nhu cầu con người, và khả năng kết nối nhiều lĩnh vực để tạo ra sản phẩm hoàn chỉnh.',
        'Người làm chủ kỷ nguyên mới không đứng ngoài lo sợ AI thay thế, cũng không giao phó tư duy một cách mù quáng cho máy móc. Họ coi AI như một đội ngũ cộng sự tăng tốc gấp mười lần tốc độ thử nghiệm và học hỏi, còn bản thân giữ vững la bàn tư duy phản biện, thẩm mỹ và đạo đức nghề nghiệp.',
      ],
    },
  ],

  'curated-ben-franklin': [
    {
      id: 'bio-bf-3',
      title: 'Chương 3: Khoa Học Thực Nghiệm, Cột Thu Lôi & Tinh Thần Chia Sẻ Không Độc Quyền',
      paragraphs: [
        'Ít ai nhớ rằng ngoài vai trò nhà xuất bản, doanh nhân và nhà ngoại giao kiệt xuất, Benjamin Franklin còn là một trong những nhà khoa học thực nghiệm xuất sắc nhất thế kỷ mười tám. Sau khi đạt tự do tài chính sớm ở tuổi bốn mươi hai nhờ công việc in ấn và xuất bản kỷ luật, ông dành trọn niềm say mê cho nghiên cứu điện học, hải lưu và khí tượng.',
        'Bằng những thí nghiệm cẩn trọng, Franklin chứng minh sét trên bầu trời và tia lửa điện trong phòng thí nghiệm có cùng bản chất vật lý, đồng thời phát minh ra cột thu lôi bảo vệ hàng triệu ngôi nhà và con tàu khỏi hỏa hoạn. Điều đáng kính nể nhất là ông từ chối đăng ký bằng sáng chế độc quyền cho cả cột thu lôi lẫn bếp lò Franklin, với tâm niệm giản dị: vì chúng ta đã thừa hưởng vô vàn phát minh từ người đi trước, ta cũng nên vui lòng cống hiến phát minh của mình cho lợi ích chung của nhân loại.',
        'Hành trình của Franklin cho thấy một mô hình sống tuyệt đẹp: xây dựng nền tảng tài chính vững chắc bằng lao động trung thực và tiết kiệm, rồi dùng tự do đó để theo đuổi tri thức, khoa học và phụng sự cộng đồng.',
      ],
    },
    {
      id: 'bio-bf-4',
      title: 'Chương 4: Nghệ Thuật Ngoại Giao Khiêm Nhường & Bí Quyết Xây Dựng Ảnh Hưởng Bền Vững',
      paragraphs: [
        'Thuở trẻ, Benjamin Franklin từng rất thích tranh luận thắng thua để chứng tỏ mình thông minh, nhưng ông sớm nhận ra rằng chiến thắng một cuộc cãi vã thường làm mất đi thiện cảm và sự hợp tác của đối phương. Từ đó, ông đặt ra quy tắc giao tiếp suốt đời: bỏ hẳn những từ khẳng định gay gắt như chắc chắn hay hiển nhiên, thay bằng những cách diễn đạt ôn hòa như theo tôi hiểu hoặc có vẻ như thế này.',
        'Nhờ sự khéo léo, hài hước và khả năng lắng nghe sâu sắc ấy, khi sang Pháp ở tuổi bảy mươi trong vai trò sứ giả ngoại giao, Franklin đã chinh phục được lòng tin của cả giới trí thức lẫn triều đình, mang về liên minh quyết định giúp nước Mỹ non trẻ giành độc lập.',
        'Di sản lớn nhất Benjamin Franklin để lại không chỉ nằm ở những chức vụ cao quý, mà ở niềm tin rằng bất kỳ ai xuất phát từ hai bàn tay trắng đều có thể tự rèn giũa bản thân từng ngày qua việc đọc sách, ghi chép, giữ chữ tín và sống có ích cho xã hội.',
      ],
    },
  ],

  'curated-vn-great-minds': [
    {
      id: 'bio-vn-3',
      title: 'Chương 3: Binh Thư Yếu Lược & Nghệ Thuật Dùng Thế Nhỏ Thắng Lớn Của Nhà Trần',
      paragraphs: [
        'Đối diện với đội quân kỵ binh Mông Nguyên từng chinh phục gần khắp lục địa Á Âu, Trần Quốc Tuấn hiểu rõ nếu đem quân chính quy đối đầu trực diện trên đồng bằng ngay từ đầu sẽ rơi đúng vào sở trường của đối phương. Ông xây dựng chiến lược toàn diện kết hợp vườn không nhà trống, đánh tiêu hao tuyến hậu cần, giữ vững tinh thần toàn dân và kiên nhẫn chờ thời cơ khi giặc mệt mỏi, thiếu lương thảo và sa lầy vào mùa mưa nóng ẩm.',
        'Trận thủy chiến Bạch Đằng năm một nghìn hai trăm tám mươi tám là đỉnh cao của tư duy kết hợp tri thức tự nhiên với nghệ thuật quân sự: hiểu tường tận quy luật thủy triều lên xuống, lợi dụng địa hình cửa sông và giăng trận địa cọc ngầm khiến hạm đội hùng mạnh của địch tan rã hoàn toàn chỉ trong một ngày.',
        'Bài học lớn nhất cho thế hệ hôm nay nằm ở tư duy chủ động chuẩn bị trước thời cuộc: không ỷ lại vào may mắn, không sợ hãi trước quy mô của đối thủ, mà nghiên cứu sâu quy luật tự nhiên và nội lực của chính mình để biến bất lợi thành lợi thế quyết định.',
      ],
    },
    {
      id: 'bio-vn-4',
      title: 'Chương 4: Khí Tiết Thanh Cao, Tầm Nhìn Văn Hiến & Di Sản Cho Thế Hệ Hôm Nay',
      paragraphs: [
        'Dù ở đỉnh cao danh vọng hay giữa sóng gió oan khuất, điều làm nên ánh sáng bất diệt của Trần Quốc Tuấn và Nguyễn Trãi là sự thống nhất giữa lời nói và việc làm, giữa tài năng xuất chúng và đạo đức trong sáng. Trước khi mất, Trần Quốc Tuấn căn dặn vua Trần Anh Tông về đạo trị nước: khoan thư sức dân để làm kế sâu rễ bền gốc, luôn giữ lòng nhân ái và tinh thần đoàn kết từ trên xuống dưới như cha con một nhà.',
        'Còn Nguyễn Trãi, ngay cả khi lui về Côn Sơn sống cảnh thanh bần bên suối rừng, trái tim ông vẫn đau đáu nỗi lo cho đời sống muôn dân, gửi gắm qua những vần thơ giản dị mà sâu nặng tình người. Ông để lại bài học lớn về văn hóa: sức mạnh quân sự có thể giúp giành độc lập trong một giai đoạn, nhưng chỉ có nền văn hiến, giáo dục và nhân nghĩa mới giữ được bản sắc và sự trường tồn của một dân tộc qua hàng nghìn năm.',
        'Đọc lại sử xưa không phải để hoài niệm quá khứ, mà để nuôi dưỡng lòng tự trọng, tầm nhìn xa và tinh thần phụng sự trong từng công việc chuyên môn chúng ta đang làm hôm nay.',
      ],
    },
  ],
};

export const EXTRA_CURATED_BOOKS: BookItem[] = [
  // 1. ECONOMICS #3
  {
    id: 'curated-compound-wealth',
    title: 'Tài Chính Cá Nhân, Lãi Kép & Biên Độ An Toàn',
    subtitle: 'Quy luật tích lũy tài sản dài hạn, phân biệt tài sản – tiêu sản và quản trị rủi ro đầu tư',
    author: 'Tổng Hợp Kinh Điển Tài Chính Thực Hành',
    year: 'Kinh điển',
    language: 'vi',
    category: 'economics',
    source: 'curated',
    coverAccent: '#047857',
    summaryVi:
      'Cẩm nang tài chính thực chiến tổng hợp những nguyên lý trường tồn về quản trị dòng tiền, kỳ quan thứ tám mang tên lãi kép, biên độ an toàn của Benjamin Graham và cách giữ tâm lý vững vàng qua mọi chu kỳ thị trường.',
    keyTakeawaysVi: [
      'Lãi kép không đòi hỏi mức sinh lời phi thực tế mà đòi hỏi hai điều: bắt đầu đủ sớm và không bao giờ để mất vốn nặng làm đứt gãy chuỗi tăng trưởng.',
      'Tài sản thật đưa tiền vào túi bạn hoặc tăng giá trị nội tại theo thời gian; tiêu sản âm thầm rút dòng tiền ra mỗi tháng.',
      'Biên độ an toàn là tấm đệm bảo vệ bạn khỏi những sai sót dự báo không thể tránh khỏi trong thế giới bất định.',
    ],
    chapters: [
      {
        id: 'econ-cw-1',
        title: 'Chương 1: Kỳ Quan Lãi Kép & Phương Trình Tự Do Tài Chính Dài Hạn',
        paragraphs: [
          'Lãi kép là một trong những quy luật toán học đơn giản nhất nhưng lại khó cảm nhận nhất đối với trực giác con người. Bộ não chúng ta quen tư duy theo đường thẳng, nên thường đánh giá quá cao kết quả có thể đạt được trong một năm nhưng lại đánh giá quá thấp sức mạnh tích lũy sau mười đến hai mươi năm. Phần lớn thành quả của lãi kép không xuất hiện ở giai đoạn đầu mà bùng nổ ở chặng sau cùng, khi phần lợi nhuận tái đầu tư bắt đầu sinh ra nhiều tiền hơn cả số tiền bạn góp thêm mỗi tháng.',
          'Vì bản chất hàm mũ ấy, quy tắc quan trọng nhất của người xây dựng tài sản không phải là tìm kiếm thương vụ đổi đời sau một đêm, mà là duy trì tỷ lệ tiết kiệm ổn định, đầu tư vào những tài sản sinh lời bền vững và tuyệt đối tránh những cú sụt giảm thảm khốc. Một danh mục giảm năm mươi phần trăm cần phải tăng tới một trăm phần trăm chỉ để hòa vốn, làm lãng phí nhiều năm quý giá của lãi kép.',
          'Hãy bắt đầu bằng việc trả cho tương lai của chính mình trước tiên: ngay khi nhận thu nhập, tự động tách một tỷ lệ cố định vào quỹ dự phòng và tài khoản tích lũy đầu tư trước khi phân bổ phần còn lại cho chi tiêu sinh hoạt.',
        ],
      },
      {
        id: 'econ-cw-2',
        title: 'Chương 2: Dòng Tiền, Tài Sản Sản Xuất & Cạm Bẫy Lạm Phát Lối Sống',
        paragraphs: [
          'Nhiều người có mức thu nhập rất cao nhưng vẫn luôn sống trong cảm giác bất an tài chính vì mắc phải bẫy lạm phát lối sống: mỗi khi lương hoặc lợi nhuận tăng thêm, chi phí cố định cho xe cộ, nhà ở, đồ hiệu và các khoản trả góp cũng lập tức phình to tương ứng. Khi đó, thu nhập cao chỉ biến thành một chiếc vòng quay nhanh hơn chứ không mang lại tự do thật sự.',
          'Sự giàu có thật sự không phải thứ người khác nhìn thấy qua những món đồ đắt tiền bạn mua, mà là phần tài sản sản xuất bạn âm thầm sở hữu — như năng lực nghề nghiệp quý hiếm, cổ phần doanh nghiệp tốt, quỹ chỉ số rộng, trái phiếu an toàn hay bất động sản tạo dòng tiền thực. Chúng làm việc ngay cả khi bạn đang ngủ.',
          'Bước đầu tiên để kiểm soát dòng tiền là xây dựng quỹ dự phòng khẩn cấp đủ trang trải sáu đến mười hai tháng chi tiêu thiết yếu. Quỹ này không sinh lời cao nhưng mang lại giá trị vô giá: giúp bạn không bao giờ bị ép bán tháo tài sản tốt đúng lúc thị trường khủng hoảng hoặc phải chấp nhận những công việc trái nguyên tắc chỉ vì áp lực hóa đơn cuối tháng.',
        ],
      },
      {
        id: 'econ-cw-3',
        title: 'Chương 3: Biên Độ An Toàn & Phân Biệt Đầu Tư Với Đầu Cơ',
        paragraphs: [
          'Benjamin Graham — người thầy của Warren Buffett — đúc kết bí quyết đầu tư thông minh trong ba từ ngắn gọn: Biên độ an toàn. Tương tự như kỹ sư xây cầu chỉ cho phép xe mười tấn đi qua nhưng thiết kế sức chịu tải tới ba mươi tấn, nhà đầu tư kỷ luật chỉ bỏ vốn khi giá thị trường thấp hơn đáng kể so với giá trị nội tại ước tính thận trọng.',
          'Ranh giới giữa đầu tư và đầu cơ nằm ở nền tảng phân tích và kỳ vọng rủi ro. Nhà đầu tư nghiên cứu kỹ năng lực tạo dòng tiền, bảng cân đối tài chính và lợi thế cạnh tranh của tài sản, hướng tới sự an toàn gốc vốn và mức sinh lời hợp lý trong nhiều năm. Kẻ đầu cơ mua một thứ chỉ với hy vọng tuần sau có người khác sẵn sàng trả giá cao hơn mà không quan tâm giá trị thật của nó là bao nhiêu.',
          'Khi bạn không đủ thời gian hoặc chuyên môn phân tích từng doanh nghiệp riêng lẻ, chiến lược phân bổ đều đặn định kỳ vào các quỹ chỉ số thị trường chi phí thấp kết hợp tài sản phòng thủ là phương án vượt trội hơn phần lớn các giao dịch lướt sóng ngắn hạn.',
        ],
      },
      {
        id: 'econ-cw-4',
        title: 'Chương 4: Tâm Lý Kỷ Luật Qua Biến Động & Đích Đến Thật Sự Của Tiền Bạc',
        paragraphs: [
          'Kết quả tài chính dài hạn phụ thuộc vào hành vi và cảm xúc nhiều hơn là chỉ số thông minh. Trong những năm thị trường tăng nóng, lòng tham khiến ta muốn dùng đòn bẩy vay nợ để mua đuổi; trong những giai đoạn suy thoái, nỗi sợ khiến ta bán sạch tài sản tốt ở vùng giá rẻ mạt. Thiết lập một bản kế hoạch phân bổ tài sản rõ ràng bằng văn bản từ lúc bình tĩnh sẽ là mỏ neo cứu bạn khi sóng gió ập tới.',
          'Cuối cùng, hãy nhớ rằng tiền bạc là công cụ tuyệt vời nhưng là ông chủ tồi tệ. Cổ tức cao nhất mà tài sản mang lại không phải là con số lớn hơn trên màn hình, mà là quyền tự chủ đối với thời gian của chính bạn: được chọn công việc có ý nghĩa, được làm cùng những người bạn tôn trọng, được chăm sóc gia đình trọn vẹn và ngủ ngon mỗi tối không lo âu.',
        ],
      },
    ],
  },

  // 2. PSYCHOLOGY #3
  {
    id: 'curated-emotional-mastery',
    title: 'Trí Tuệ Cảm Xúc & Giao Tiếp Phi Bạo Lực',
    subtitle: 'Làm chủ phản ứng cảm xúc, thấu hiểu nhu cầu ẩn sau xung đột và xây dựng kết nối sâu sắc',
    author: 'Tâm Lý Học Ứng Dụng & Giao Tiếp Chữa Lành',
    year: 'Ứng dụng hiện đại',
    language: 'vi',
    category: 'psychology',
    source: 'curated',
    coverAccent: '#7c3aed',
    summaryVi:
      'Khám phá cơ chế vận hành của cảm xúc trong não bộ, phương pháp bốn bước Giao Tiếp Phi Bạo Lực giúp hóa giải mâu thuẫn gia đình và công sở, cùng nghệ thuật đặt ranh giới tâm lý lành mạnh mà không gây tổn thương.',
    keyTakeawaysVi: [
      'Gọi tên chính xác cảm xúc đang diễn ra giúp làm dịu hạch hạnh nhân và kích hoạt lại vùng vỏ não trước trán lý trí.',
      'Bốn bước giao tiếp hóa giải xung đột: Quan sát khách quan — Nêu cảm xúc thật — Nói rõ nhu cầu — Đưa đề nghị cụ thể.',
      'Đặt ranh giới rõ ràng không phải là ích kỷ mà là điều kiện bắt buộc để duy trì sự tôn trọng và gắn bó bền lâu.',
    ],
    chapters: [
      {
        id: 'psy-eq-1',
        title: 'Chương 1: Cơ Chế Cướp Quyền Cảm Xúc & Sức Mạnh Của Việc Tự Nhận Thức',
        paragraphs: [
          'Khi gặp một lời chỉ trích bất ngờ hay một tình huống đe dọa cái tôi, trung tâm báo động trong não bộ mang tên hạch hạnh nhân phản ứng nhanh hơn vùng vỏ não lý trí vài trăm mili giây. Hiện tượng này tạo ra trạng thái cướp quyền cảm xúc: tim đập nhanh, hơi thở gấp gáp, và ta buột miệng nói ra những câu sát thương mà chỉ mười phút sau khi bình tĩnh lại đã thấy ân hận.',
          'Trí tuệ cảm xúc không có nghĩa là kìm nén hay giả vờ mình luôn vui vẻ. Kìm nén cảm xúc giống như nén lò xo dưới nước, đến lúc mệt mỏi nó sẽ bật tung mạnh hơn nhiều. Bước đầu tiên của làm chủ cảm xúc là tự nhận thức: tách bản thân khỏi cơn sóng cảm xúc bằng cách quan sát và gọi tên chính xác — thay vì nói tôi đang phát điên, hãy nhận diện rằng mình đang cảm thấy lo lắng vì sợ mất kiểm soát hoặc tổn thương vì cảm thấy không được tôn trọng.',
          'Các nghiên cứu thần kinh học cho thấy chỉ riêng hành động đặt tên cụ thể cho cảm xúc đã làm giảm rõ rệt mức độ kích hoạt căng thẳng trong não bộ, trả lại quyền điều khiển cho lý trí.',
        ],
      },
      {
        id: 'psy-eq-2',
        title: 'Chương 2: Bốn Bước Giao Tiếp Phi Bạo Lực Hóa Giải Xung Đột',
        paragraphs: [
          'Phần lớn tranh cãi leo thang không phải vì hai người không có điểm chung, mà vì chúng ta quen trộn lẫn sự thật với lời phán xét quy chụp. Khi bạn nói anh lúc nào cũng vô tâm hay em chẳng bao giờ chịu lắng nghe, não bộ đối phương lập tức bật chế độ phòng thủ và phản công thay vì tiếp nhận thông điệp.',
          'Mô hình Giao Tiếp Phi Bạo Lực đề xuất bốn bước rõ ràng. Thứ nhất là quan sát không phán xét: nêu sự việc cụ thể như máy quay ghi lại, ví dụ ba buổi họp gần đây tài liệu được gửi sát giờ bắt đầu. Thứ hai là bày tỏ cảm xúc thật của mình: tôi thấy khá căng thẳng và bị động. Thứ ba là nói rõ nhu cầu cốt lõi đằng sau: tôi cần có đủ thời gian chuẩn bị để buổi làm việc đạt chất lượng cao. Thứ tư là đưa ra đề nghị tích cực và khả thi: liệu chúng ta có thể chốt gửi bản nháp trước chiều hôm trước được không?',
          'Cách diễn đạt này giữ trọn vẹn sự trung thực và thẳng thắn, đồng thời mở ra không gian hợp tác an toàn cho cả hai phía.',
        ],
      },
      {
        id: 'psy-eq-3',
        title: 'Chương 3: Lắng Nghe Sâu — Món Quà Hiếm Hoi Trong Thời Đại Vội Vã',
        paragraphs: [
          'Hầu hết chúng ta nghe không phải để hiểu, mà nghe để chờ đến lượt mình đáp trả, sửa sai hoặc kể câu chuyện của bản thân. Khi ai đó đang buồn bã chia sẻ khó khăn, phản xạ vội vàng đưa ra lời khuyên hay câu nói có gì đâu mà phải lo thường khiến họ cảm thấy cô đơn hơn, vì cảm xúc của họ chưa hề được công nhận.',
          'Lắng nghe sâu đòi hỏi sự hiện diện trọn vẹn: tạm gác điện thoại, giữ ánh mắt ấm áp, lắng nghe cả những điều chưa nói thành lời đằng sau giọng điệu, rồi phản hồi lại bằng cách diễn đạt tóm ý để xác nhận xem mình đã hiểu đúng tâm trạng của họ chưa. Chỉ sau khi đối phương cảm nhận rõ mình thực sự được lắng nghe, cánh cửa tâm trí họ mới mở ra để cùng bàn giải pháp.',
          'Trong lãnh đạo, gia đình và bán hàng, người biết lắng nghe sâu luôn tạo ra sức hút tự nhiên mạnh mẽ hơn rất nhiều so với người nói hay nhất phòng.',
        ],
      },
      {
        id: 'psy-eq-4',
        title: 'Chương 4: Nghệ Thuật Đặt Ranh Giới Lành Mạnh & Nuôi Dưỡng Bình An Nội Tâm',
        paragraphs: [
          'Nhiều người tốt bụng rơi vào kiệt sức cảm xúc vì không dám từ chối những yêu cầu vượt quá khả năng, sợ người khác phật lòng. Hệ quả là họ âm thầm tích tụ oán giận bên trong rồi một ngày bùng nổ khiến mối quan hệ rạn nứt nặng nề hơn nhiều so với một lời từ chối nhẹ nhàng ngay từ đầu.',
          'Ranh giới lành mạnh không phải là bức tường ngăn cách lạnh lùng, mà là tấm biển chỉ dẫn rõ ràng giúp người khác biết cách đối xử tôn trọng với bạn. Bạn hoàn toàn có thể nói không một cách điềm tĩnh, tử tế mà không cần viện cớ vòng vo hay cảm thấy tội lỗi: tôi rất trân trọng lời mời, nhưng tuần này tôi đã kín lịch ưu tiên gia đình nên xin hẹn dịp khác.',
          'Khi bạn học cách chăm sóc bình an nội tâm của chính mình trước, lòng tử tế bạn trao đi cho thế giới sẽ xuất phát từ sự dồi dào thật sự chứ không phải từ sự cố gắng gượng ép.',
        ],
      },
    ],
  },

  // 3. BUSINESS #3
  {
    id: 'curated-moat-flywheel',
    title: 'Hào Kinh Tế, Lợi Thế Bền Vững & Bánh Đà Tăng Trưởng',
    subtitle: 'Xây dựng doanh nghiệp trường tồn từ năng lực cốt lõi, hào cạnh tranh và kỷ luật thực thi',
    author: 'Chiến Lược Doanh Nghiệp Trường Tồn',
    year: 'Quản trị hiện đại',
    language: 'vi',
    category: 'business',
    source: 'curated',
    coverAccent: '#1d4ed8',
    summaryVi:
      'Giải mã những cấu trúc tạo nên doanh nghiệp xuất sắc vượt thời gian: Khái niệm Con Nhím xác định trọng tâm duy nhất, năm loại Hào kinh tế bảo vệ biên lợi nhuận, hiệu ứng Bánh Đà tích lũy đà tăng trưởng và văn hóa đối diện sự thật.',
    keyTakeawaysVi: [
      'Không có Hào kinh tế bảo vệ, mọi mô hình kinh doanh siêu lợi nhuận sẽ nhanh chóng bị đối thủ sao chép kéo biên lãi về mức hòa vốn.',
      'Bánh Đà tăng trưởng không quay nhờ một cú hích thần kỳ, mà nhờ hàng trăm bước cải tiến nhỏ cùng đẩy về một hướng nhất quán.',
      'Văn hóa đối diện sự thật phũ phàng song hành với niềm tin vững chắc vào mục tiêu dài hạn là nền tảng vượt khủng hoảng.',
    ],
    chapters: [
      {
        id: 'biz-mf-1',
        title: 'Chương 1: Khái Niệm Con Nhím — Tìm Giao Điểm Của Sự Xuất Sắc Bền Vững',
        paragraphs: [
          'Trong truyện ngụ ngôn cổ Hy Lạp, con cáo biết rất nhiều mánh khóe phức tạp nhưng con nhím chỉ biết một việc lớn duy nhất là cuộn tròn bộ gai tự vệ, và lần nào con nhím cũng thắng. Các doanh nghiệp bền vững nhất thế giới đều vận hành theo tư duy Con Nhím: họ không chạy theo mọi xu hướng ồn ào mà tập trung toàn bộ nguồn lực vào giao điểm của ba vòng tròn cốt lõi.',
          'Vòng tròn thứ nhất là lĩnh vực mà tổ chức có thể làm xuất sắc vượt trội nhất. Vòng tròn thứ hai là động cơ kinh tế cốt lõi tạo ra dòng tiền khỏe mạnh nhất — tức là hiểu chính xác chỉ số lợi nhuận trên từng đơn vị giá trị là gì. Vòng tròn thứ ba là điều đội ngũ thực sự say mê theo đuổi bền bỉ qua nhiều thập kỷ.',
          'Hiểu rõ mình KHÔNG nên làm gì cũng quan trọng ngang với biết mình nên làm gì. Thiết lập danh sách những việc kiên quyết dừng làm mỗi quý giúp giải phóng năng lượng tổ chức cho mục tiêu tạo đột phá thật sự.',
        ],
      },
      {
        id: 'biz-mf-2',
        title: 'Chương 2: Năm Loại Hào Kinh Tế Bảo Vệ Doanh Nghiệp Trước Cạnh Tranh',
        paragraphs: [
          'Trong chủ nghĩa tư bản cạnh tranh, bất kỳ doanh nghiệp nào đạt lợi nhuận cao cũng giống như một tòa lâu đài chứa đầy vàng: sớm muộn các đối thủ mới sẽ kéo tới bao vây. Để giữ vững vị thế trong nhiều năm, lâu đài đó bắt buộc phải có Hào kinh tế rộng và sâu xung quanh.',
          'Có năm loại hào kinh tế bền vững nhất đã được kiểm chứng. Một là hiệu ứng mạng lưới: sản phẩm càng có nhiều người dùng thì càng hữu ích hơn cho mỗi thành viên mới. Hai là chi phí chuyển đổi cao: khi sản phẩm gắn sâu vào quy trình hằng ngày khiến khách hàng tốn nhiều thời gian và rủi ro nếu đổi sang nhà cung cấp khác. Ba là tài sản vô hình gồm thương hiệu uy tín, bằng sáng chế hoặc giấy phép độc quyền. Bốn là lợi thế quy mô chi phí thấp nhờ chuỗi cung ứng và công nghệ tối ưu. Năm là hệ sinh thái dữ liệu và học máy càng dùng càng thông minh.',
          'Khi đánh giá một ý tưởng khởi nghiệp hay kế hoạch mở rộng, hãy luôn tự hỏi: sau ba năm nữa, điều gì ngăn cản một đối thủ có nhiều tiền hơn sao chép y hệt sản phẩm của mình với giá rẻ hơn hai mươi phần trăm?',
        ],
      },
      {
        id: 'biz-mf-3',
        title: 'Chương 3: Hiệu Ứng Bánh Đà & Sức Mạnh Của Sự Nhất Quán Lặp Lại',
        paragraphs: [
          'Người ngoài nhìn vào những công ty đột phá thường tưởng họ thành công nhờ một quyết định thiên tài hay một chiến dịch truyền thông bùng nổ duy nhất. Nhưng khi nhìn từ bên trong, sự chuyển mình vĩ đại luôn giống như việc đẩy một bánh đà bằng thép nặng hàng chục tấn: những vòng quay đầu tiên cực kỳ nặng nhọc, tưởng như không nhúc nhích, nhưng nhờ đẩy liên tục đúng hướng, đến vòng thứ mười, thứ một trăm, chính quán tính khổng lồ của bánh đà sẽ tự đẩy doanh nghiệp tiến lên với tốc độ không thể cản nổi.',
          'Bánh đà kinh doanh chuẩn mực là một vòng khép kín tự củng cố: trải nghiệm sản phẩm vượt trội thu hút thêm khách hàng hài lòng, lượng khách hàng tăng giúp tăng quy mô và dữ liệu cải tiến, chi phí đơn vị giảm xuống cho phép đầu tư ngược lại vào chất lượng và giá trị tốt hơn nữa cho khách hàng.',
          'Kẻ thù lớn nhất của bánh đà là vòng lặp diệt vong: mỗi quý lại đổi chiến lược mới theo cảm hứng, chưa kịp tích lũy quán tính đã vội bỏ ngang tìm thuốc tiên khác.',
        ],
      },
      {
        id: 'biz-mf-4',
        title: 'Chương 4: Tuyển Người Đúng Lên Chuyến Xe & Văn Hóa Đối Diện Sự Thật Phũ Phàng',
        paragraphs: [
          'Tài sản quan trọng nhất của một công ty không phải là nhân sự nói chung, mà là đúng người ở đúng vị trí. Người có tinh thần tự kỷ luật cao không cần sự giám sát chặt chẽ từng giờ, vì họ tự đặt ra tiêu chuẩn khắt khe cho sản phẩm và giữ lời hứa với đồng đội ngay cả khi không ai đứng nhìn.',
          'Để đưa ra quyết định đúng trong môi trường biến động nhanh, lãnh đạo phải xây dựng bầu không khí nơi sự thật phũ phàng được nói thẳng mà không sợ bị trừng phạt. Hãy dẫn dắt bằng câu hỏi thay vì áp đặt câu trả lời, tổ chức phân tích sự cố để tìm lỗi hệ thống chứ không tìm người đổ lỗi, và gắn cờ đỏ tự động ở những chỉ số sức khỏe cốt lõi để không ai có thể phớt lờ tín hiệu cảnh báo sớm.',
          'Khi sự thật được tôn trọng tuyệt đối, tổ chức sở hữu khả năng tự sửa sai nhanh hơn mọi đối thủ trên thị trường.',
        ],
      },
    ],
  },

  // 4. SALES #3
  {
    id: 'curated-negotiation-mastery',
    title: 'Nghệ Thuật Đàm Phán Cùng Thắng & Xử Lý Phản Đối Giá',
    subtitle: 'Chiến lược đàm phán dựa trên lợi ích, sức mạnh BATNA và bảo vệ biên lợi nhuận không cần giảm giá',
    author: 'Đàm Phán Chiến Lược & Thương Lượng Thực Chiến',
    year: 'Thực chiến',
    language: 'vi',
    category: 'sales',
    source: 'curated',
    coverAccent: '#d97706',
    summaryVi:
      'Hệ thống hóa nghệ thuật đàm phán hiện đại giúp bạn thương lượng tự tin trong bán hàng, hợp đồng đối tác và thu nhập cá nhân: tách con người khỏi vấn đề, xây dựng phương án thay thế BATNA và xử lý phản đối giá đầy bản lĩnh.',
    keyTakeawaysVi: [
      'Đàm phán xuất sắc không phải là ép đối phương thua cuộc mà là mở rộng chiếc bánh lợi ích trước khi phân chia.',
      'Sức mạnh lớn nhất trên bàn đàm phán không nằm ở giọng nói to mà nằm ở phương án thay thế tốt nhất (BATNA) bạn chuẩn bị sẵn.',
      'Không bao giờ nhượng bộ miễn phí: mọi điều chỉnh giá hoặc điều khoản đều phải đi kèm một cam kết trao đổi tương xứng từ phía đối tác.',
    ],
    chapters: [
      {
        id: 'sales-neg-1',
        title: 'Chương 1: Tách Con Người Khỏi Vấn Đề & Nhìn Sau Lập Trường Để Thấy Lợi Ích Thật',
        paragraphs: [
          'Phần lớn cuộc đàm phán rơi vào bế tắc vì hai bên sa lầy vào mặc cả lập trường: một bên khăng khăng giá một trăm triệu, bên kia nhất quyết chỉ trả bảy mươi triệu. Khi bám chặt vào lập trường, bất kỳ bước lùi nào cũng bị coi là mất thể diện, khiến cái tôi lấn át lợi ích thực tế.',
          'Bí quyết của đàm phán nguyên tắc là đào sâu xuống bên dưới lập trường để tìm ra lợi ích và mối lo thật sự. Có thể đối tác đòi giảm giá không phải vì họ nghĩ sản phẩm không xứng đáng, mà vì ngân sách quý này đã bị siết chặt và họ cần giãn tiến độ thanh toán thành ba đợt, hoặc họ lo ngại rủi ro triển khai không đúng hẹn sẽ ảnh hưởng uy tín cá nhân trước ban giám đốc.',
          'Khi bạn giữ thái độ mềm mỏng, tôn trọng với con người nhưng vững vàng, rõ ràng trước vấn đề và tiêu chuẩn công bằng, không khí đối đầu lập tức chuyển hóa thành buổi cùng tìm lời giải chung.',
        ],
      },
      {
        id: 'sales-neg-2',
        title: 'Chương 2: Sức Mạnh Của BATNA — Phương Án Thay Thế Tốt Nhất Khi Rời Bàn Đàm Phán',
        paragraphs: [
          'Nỗi sợ lớn nhất làm suy yếu người đàm phán là tâm lý bằng mọi giá phải chốt được thương vụ này. Khi đối phương cảm nhận được sự nôn nóng hoặc thấy bạn không còn lựa chọn nào khác, họ sẽ liên tục ép thêm điều kiện cho tới khi biên lợi nhuận của bạn cạn kiệt.',
          'Vũ khí tạo nên sự điềm tĩnh tuyệt đối mang tên BATNA — Phương án thay thế tốt nhất nếu không đạt thỏa thuận. Trước mọi cuộc thương lượng quan trọng, hãy xác định rõ: nếu không ký hợp đồng này, phương án tốt nhất kế tiếp của mình là gì, và làm cách nào để nâng cấp phương án dự phòng đó trước khi bước vào phòng họp? Trong bán hàng, BATNA mạnh đến từ đường ống khách hàng tiềm năng dồi dào; trong sự nghiệp, BATNA mạnh đến từ năng lực chuyên môn được nhiều tổ chức săn đón.',
          'Khi bạn thực sự sẵn sàng lịch sự đứng dậy rút lui nếu thỏa thuận đi dưới ngưỡng giá trị công bằng, chính sự tự tin bình thản ấy lại khiến đối tác tôn trọng và muốn hợp tác với bạn hơn.',
        ],
      },
      {
        id: 'sales-neg-3',
        title: 'Chương 3: Chiến Thuật Neo Giá, Khoảng Lặng Chiến Lược & Nhượng Bộ Có Điều Kiện',
        paragraphs: [
          'Trong tâm lý thương lượng, con số đầu tiên hợp lý được đặt lên bàn kèm cơ sở dữ liệu rõ ràng sẽ tạo ra hiệu ứng mỏ neo định hình khung tham chiếu cho toàn bộ cuộc thảo luận sau đó. Khi đưa ra mức giá hoặc đề xuất đầu tiên, hãy kèm theo tiêu chuẩn khách quan của thị trường và những giá trị đo lường được thay vì nêu một con số trơ trọi.',
          'Một kỹ năng cực kỳ lợi hại nhưng ít người dùng tốt là sức mạnh của khoảng lặng sau khi đưa ra đề nghị. Nhiều người bán hàng sợ sự im lặng kéo dài năm giây đến mức vội vàng tự nói thêm lời bào chữa hoặc tự động hạ giá khi khách hàng còn chưa kịp phản hồi. Hãy trình bày rõ ràng mức đầu tư, rồi mỉm cười giữ im lặng để đối phương suy nghĩ và lên tiếng trước.',
          'Nếu buộc phải điều chỉnh điều khoản, hãy áp dụng quy tắc vàng: không bao giờ nhượng bộ một chiều. Luôn gắn điều kiện trao đổi công bằng — ví dụ chúng tôi có thể chiết khấu thêm năm phần trăm nếu quý công ty ký hợp đồng mười hai tháng và thanh toán sớm trong bảy ngày.',
        ],
      },
      {
        id: 'sales-neg-4',
        title: 'Chương 4: Xử Lý Phản Đối Giá Chuyên Nghiệp & Bảo Vệ Vị Thế Chuyên Gia',
        paragraphs: [
          'Câu nói "giá bên em cao quá" là lời phản đối quen thuộc nhất trong mọi ngành nghề, nhưng hiếm khi nó mang đúng nghĩa đen. Đôi khi đó chỉ là phản xạ thăm dò xem bạn có dễ dàng giảm giá hay không; đôi khi là dấu hiệu họ chưa nhìn thấy sự khác biệt giữa bạn với lựa chọn rẻ hơn; và đôi khi đơn giản là họ chưa thấy rõ chi phí cơ hội nếu không giải quyết vấn đề.',
          'Thay vì vội vàng phòng thủ hay lập tức cắt giá làm mất uy tín thương hiệu, hãy bình tĩnh đáp lại bằng sự đồng cảm và câu hỏi làm rõ: cảm ơn anh đã chia sẻ thẳng thắn, cho em hỏi anh đang so sánh mức đầu tư này với phương án nào, hay điều gì khiến anh còn băn khoăn về hiệu quả mang lại? Câu hỏi này lập tức kéo cuộc trò chuyện trở lại giá trị thực.',
          'Khi đối phương thực sự có ngân sách giới hạn, thay vì giảm giá cho cùng một gói sản phẩm, hãy đề xuất phương án điều chỉnh phạm vi phù hợp hơn — giữ nguyên đơn giá giá trị của từng hạng mục. Nhờ đó bạn vừa giúp được khách hàng, vừa bảo vệ trọn vẹn uy tín chuyên nghiệp dài lâu.',
        ],
      },
    ],
  },

  // 5. MARKETING #3
  {
    id: 'curated-brand-storytelling',
    title: 'Kể Chuyện Thương Hiệu & Tâm Lý Lan Truyền Tự Nhiên',
    subtitle: 'Biến khách hàng thành nhân vật chính, thiết kế ý tưởng dễ lan truyền và nuôi dưỡng cộng đồng',
    author: 'Marketing Truyền Thông & Tăng Trưởng Hiện Đại',
    year: 'Truyền thông số',
    language: 'vi',
    category: 'marketing',
    source: 'curated',
    coverAccent: '#db2777',
    summaryVi:
      'Nghệ thuật chạm tới trái tim thị trường bằng những câu chuyện sáng rõ: đặt khách hàng ở vị trí người hùng còn thương hiệu là người dẫn đường, ứng dụng sáu động lực lan truyền truyền miệng và tối ưu vòng đời giá trị khách hàng.',
    keyTakeawaysVi: [
      'Đừng biến thương hiệu thành nhân vật anh hùng tự khen mình; hãy để khách hàng là nhân vật chính còn thương hiệu là người dẫn đường trao bản đồ.',
      'Ý tưởng lan truyền tự nhiên khi mang lại giá trị xã hội cho người chia sẻ, gắn với cảm xúc tích cực cao và có tính hữu ích thực tế.',
      'Tăng trưởng bền vững dựa trên tỷ lệ giá trị vòng đời khách hàng (LTV) vượt trội so với chi phí thu hút (CAC).',
    ],
    chapters: [
      {
        id: 'mkt-st-1',
        title: 'Chương 1: Khung Kể Chuyện Thương Hiệu — Khách Hàng Là Người Hùng, Bạn Là Người Dẫn Đường',
        paragraphs: [
          'Não bộ con người tiến hóa hàng trăm nghìn năm để ghi nhớ thông tin thông qua cấu trúc câu chuyện chứ không phải bảng liệt kê thông số khô khan. Khi bạn mở một trang giới thiệu đầy rẫy câu chữ rối rắm về lịch sử thành lập và tầm nhìn trừu tượng, người đọc phải tốn quá nhiều calo tinh thần để hiểu bạn thực sự giúp gì cho họ, và họ sẽ đóng trang chỉ sau năm giây.',
          'Cấu trúc kể chuyện thương hiệu hiệu quả nhất đặt khách hàng làm nhân vật chính đang mang một mong muốn rõ ràng nhưng gặp phải chướng ngại vật cụ thể. Thương hiệu của bạn xuất hiện trong vai trò người dẫn đường giàu kinh nghiệm — thể hiện sự thấu hiểu nỗi khó khăn của họ cùng năng lực đã được chứng minh — rồi trao cho họ một kế hoạch ba bước đơn giản, kêu gọi hành động và chỉ rõ kết quả tốt đẹp đạt được so với rủi ro nếu không hành động.',
          'Bất kỳ ai bước vào trang web, cửa hàng hay nghe đoạn giới thiệu ba mươi giây của bạn đều phải trả lời được ngay ba câu hỏi: bạn cung cấp điều gì, nó làm cuộc sống tôi tốt hơn thế nào, và tôi cần làm gì để bắt đầu?',
        ],
      },
      {
        id: 'mkt-st-2',
        title: 'Chương 2: Sáu Yếu Tố Tâm Lý Khiến Một Ý Tưởng Lan Truyền Mạnh Mẽ',
        paragraphs: [
          'Vì sao có những nội dung và sản phẩm được mọi người tự nguyện giới thiệu cho bạn bè khắp nơi trong khi hàng triệu chiến dịch tốn tiền quảng cáo lại chìm vào quên lãng? Nghiên cứu tâm lý truyền miệng chỉ ra sáu đòn bẩy then chốt.',
          'Thứ nhất là giá trị xã hội: con người thích chia sẻ những điều khiến bản thân trông hiểu biết, tinh tế hoặc hài hước trong mắt bạn bè. Thứ hai là điểm kích hoạt thường nhật: gắn thương hiệu với một thói quen diễn ra hằng ngày để khách hàng tự nhớ tới. Thứ ba là cảm xúc khơi gợi mạnh như sự trầm trồ, cảm hứng hoặc tiếng cười sảng khoái. Thứ tư là tính dễ quan sát công khai: thiết kế sản phẩm sao cho khi một người sử dụng, người xung quanh lập tức nhìn thấy và tò mò. Thứ năm là giá trị thực dụng dễ áp dụng ngay. Thứ sáu là đóng gói thông điệp bên trong một câu chuyện hấp dẫn đến mức không thể tách rời tên thương hiệu khi kể lại.',
          'Chỉ cần lồng ghép hai đến ba đòn bẩy này ngay từ khâu thiết kế sản phẩm và trải nghiệm mở hộp, bạn sẽ tạo ra hiệu ứng lan truyền tự nhiên mạnh gấp nhiều lần ngân sách truyền thông.',
        ],
      },
      {
        id: 'mkt-st-3',
        title: 'Chương 3: Xây Dựng Cộng Đồng Trung Thành & Sức Mạnh Của 1.000 Người Ủng Hộ Thật Sự',
        paragraphs: [
          'Trong thế giới tràn ngập nội dung tạo sẵn và cạnh tranh chú ý khốc liệt, việc chạy theo hàng triệu lượt xem hời hợt không còn là thước đo thành công bền vững. Điều nuôi sống một thương hiệu cá nhân hay doanh nghiệp độc lập là một cộng đồng những người thực sự tin yêu giá trị bạn tạo ra, sẵn sàng lắng nghe, góp ý cải tiến và giới thiệu bạn cho người thân.',
          'Cộng đồng bền vững không được xây bằng những chiêu trò tặng quà câu tương tác ngắn hạn, mà bằng một hệ giá trị chung rõ ràng và không gian nơi các thành viên nhận được sự tiến bộ thật sự. Khi bạn tổ chức những buổi chia sẻ chuyên môn chân thành, lắng nghe phản hồi để nâng cấp sản phẩm và tôn vinh thành quả của chính người dùng, khách hàng sẽ cảm thấy mình là một phần của hành trình chung chứ không chỉ là người mua lẻ.',
          'Một cộng đồng gắn kết cũng chính là rào cản cạnh tranh khó sao chép nhất: đối thủ có thể bắt chước tính năng sản phẩm trong vài tháng, nhưng không thể sao chép niềm tin và văn hóa cộng đồng bạn vun đắp qua nhiều năm.',
        ],
      },
      {
        id: 'mkt-st-4',
        title: 'Chương 4: Kỷ Luật Số Liệu Marketing — Tỷ Lệ LTV/CAC & Tối Ưu Vòng Đời Khách Hàng',
        paragraphs: [
          'Sáng tạo câu chuyện phải luôn song hành cùng kỷ luật tài chính để marketing trở thành khoản đầu tư sinh lời thay vì khoản chi phí tiêu tốn. Chỉ số xương sống của mọi hệ thống tăng trưởng là tương quan giữa Giá trị vòng đời khách hàng (LTV) và Chi phí thu hút một khách hàng mới (CAC). Một doanh nghiệp khỏe mạnh thường hướng tới mức LTV lớn hơn ít nhất ba lần CAC và thu hồi chi phí thu hút trong thời gian ngắn hợp lý.',
          'Nhiều đội ngũ chỉ tập trung tối ưu giá từng lượt nhấp chuột mà quên mất hai đòn bẩy còn mạnh hơn nhiều: tăng tỷ lệ chuyển đổi trên trang bằng thông điệp sắc bén và tăng tỷ lệ khách hàng quay lại mua thêm thông qua chất lượng trải nghiệm xuất sắc. Khi tỷ lệ giữ chân tăng lên, bạn có dư địa ngân sách lớn hơn hẳn đối thủ để mở rộng thị phần bền vững.',
          'Marketing đỉnh cao là sự kết hợp hài hòa giữa trái tim thấu cảm con người và khối óc trung thực với dữ liệu thực tế.',
        ],
      },
    ],
  },

  // 6. SELF-HELP #3
  {
    id: 'curated-habits-deepwork',
    title: 'Hệ Thống Thói Quen Bền Vững & Làm Việc Sâu (Deep Work)',
    subtitle: 'Thiết kế vòng lặp thói quen tự động, rèn sự tập trung sâu và bứt phá năng suất bền vững',
    author: 'Khoa Học Hành Vi & Hiệu Suất Đỉnh Cao',
    year: 'Hành vi ứng dụng',
    language: 'vi',
    category: 'selfhelp',
    source: 'curated',
    coverAccent: '#0891b2',
    summaryVi:
      'Kết hợp khoa học hình thành thói quen và nghệ thuật làm việc sâu: lý giải vì sao hệ thống luôn thắng mục tiêu mơ hồ, cách thiết kế môi trường tự động hóa kỷ luật và phương pháp bảo vệ sự tập trung trong kỷ nguyên xao nhãng.',
    keyTakeawaysVi: [
      'Bạn không vươn tới tầm mức của mục tiêu mình đặt ra, mà rơi xuống tầm mức của hệ thống thói quen mình vận hành mỗi ngày.',
      'Thay vì cố gồng ý chí chống cám dỗ, hãy thiết kế môi trường làm cho thói quen tốt trở nên cực kỳ dễ bắt đầu và thói quen xấu trở nên phiền phức.',
      'Hai đến ba giờ Làm Việc Sâu không gián đoạn mỗi sáng tạo ra giá trị vượt xa cả ngày làm việc hời hợt bị cắt vụn bởi thông báo.',
    ],
    chapters: [
      {
        id: 'sh-hd-1',
        title: 'Chương 1: Vòng Lặp Thói Quen & Nguyên Tắc Tiến Bộ 1% Mỗi Ngày',
        paragraphs: [
          'Chúng ta thường đánh giá thấp những cải thiện nhỏ bé trong ngày hôm nay vì không thấy sự thay đổi tức thì trước gương, nhưng toán học của thói quen cũng tuân theo đường cong lãi kép: tốt hơn chỉ một phần trăm mỗi ngày sẽ giúp bạn mạnh mẽ hơn gấp ba mươi bảy lần sau một năm, trong khi buông thả mỗi ngày một chút sẽ âm thầm kéo năng lực đi xuống rất sâu.',
          'Mọi thói quen trong não bộ đều chạy theo vòng lặp bốn bước: Tín hiệu kích hoạt, Khao khát mong đợi, Phản hồi hành động và Phần thưởng củng cố. Để xây dựng một thói quen tốt bền vững, hãy áp dụng bốn quy luật tương ứng: làm tín hiệu thật rõ ràng trước mắt, khiến hành động trở nên hấp dẫn, giảm tối đa độ khó ở bước khởi động xuống dưới hai phút, và tạo cảm giác hoàn thành thỏa mãn ngay sau khi làm xong.',
          'Điều sâu sắc nhất là gắn thói quen với bản sắc cá nhân: thay vì nói tôi đang cố đọc sách, hãy nhìn nhận mình là một người yêu tri thức mỗi ngày đều đọc ít nhất mười trang. Mỗi hành động nhỏ chính là một lá phiếu củng cố con người bạn muốn trở thành.',
        ],
      },
      {
        id: 'sh-hd-2',
        title: 'Chương 2: Thiết Kế Môi Trường Đánh Bại Ý Chí Mong Manh',
        paragraphs: [
          'Những người trông có vẻ giàu ý chí nhất thực ra không phải là người ngày nào cũng phải gồng mình chiến đấu với cám dỗ, mà là người biết sắp xếp không gian sống và làm việc sao cho ít phải đối mặt với cám dỗ nhất. Ý chí giống như pin điện thoại: buổi sáng còn đầy nhưng đến chiều tối sau hàng chục quyết định nhỏ, nó cạn rất nhanh.',
          'Muốn duy trì thói quen tốt tự động, hãy giảm ma sát cho việc đúng và tăng ma sát cho việc gây nghiện. Nếu muốn đọc sách buổi tối, hãy đặt sẵn cuốn sách mở ngay trên gối và để điện thoại sạc ở phòng ngoài. Nếu muốn tập thể dục buổi sáng, hãy chuẩn bị sẵn giày và trang phục từ tối hôm trước. Nếu muốn giảm lướt mạng xã hội vô thức, hãy gỡ ứng dụng khỏi màn hình chính hoặc đăng xuất sau mỗi lần dùng.',
          'Chỉ cần điều chỉnh vài chi tiết nhỏ trong không gian quanh bàn làm việc, bạn sẽ ngạc nhiên khi thấy kỷ luật trở nên nhẹ nhàng hơn rất nhiều.',
        ],
      },
      {
        id: 'sh-hd-3',
        title: 'Chương 3: Làm Việc Sâu Trong Thế Giới Gây Nhiễu Liên Tục',
        paragraphs: [
          'Trong nền kinh tế tri thức hiện đại, hai năng lực hiếm và được trả giá cao nhất là khả năng học nhanh những kỹ năng phức tạp và khả năng tạo ra sản phẩm chất lượng xuất sắc trong thời gian ngắn. Cả hai đều đòi hỏi Làm Việc Sâu — trạng thái tập trung toàn bộ trí tuệ vào một nhiệm vụ duy nhất có độ thách thức cao mà không bị ngắt quãng.',
          'Khoa học nhận thức chỉ ra hiện tượng tàn dư chú ý: mỗi lần bạn đang suy nghĩ sâu mà liếc sang kiểm tra một tin nhắn mới rồi quay lại công việc cũ, một phần đáng kể năng lực xử lý của não vẫn mắc kẹt ở tin nhắn kia suốt mười lăm đến hai mươi phút. Làm việc đa nhiệm thực chất là chuyển đổi liên tục với hiệu suất thấp và tỷ lệ sai sót cao.',
          'Hãy bắt đầu bằng việc quy hoạch mỗi ngày ít nhất hai khối Làm Việc Sâu kéo dài từ sáu mươi đến chín mươi phút, hoàn toàn tách biệt với email và tin nhắn. Gom toàn bộ các công việc hành chính nông như trả lời thư từ, kiểm tra thông báo vào hai khung giờ cố định trong ngày.',
        ],
      },
      {
        id: 'sh-hd-4',
        title: 'Chương 4: Nghệ Thuật Nghỉ Ngơi Đúng Nghĩa & Kỷ Luật Không Đứt Chuỗi Quá Hai Ngày',
        paragraphs: [
          'Não bộ cũng giống như cơ bắp vận động viên: chỉ thực sự phát triển và ghi nhớ sâu trong giai đoạn phục hồi chất lượng. Giấc ngủ đủ bảy đến tám tiếng, vận động thể chất đều đặn và những khoảng nghỉ thật sự rời xa màn hình không phải là sự lười biếng, mà là một phần bắt buộc của hiệu suất đỉnh cao. Nhiều ý tưởng sáng tạo đột phá xuất hiện ngay khi bạn đi bộ thư giãn chứ không phải lúc gồng mình ngồi lì trước máy tính mười hai tiếng.',
          'Cuối cùng, đừng để chủ nghĩa hoàn hảo phá hỏng tiến trình của bạn. Ai cũng sẽ có những ngày bận rộn, mệt mỏi hoặc lỡ bỏ một buổi tập hay buổi đọc. Nguyên tắc vàng của người bền bỉ là Không bao giờ bỏ lỡ hai ngày liên tiếp: lỡ một lần là tai nạn, lỡ hai lần là bắt đầu của một thói quen xấu mới. Chỉ cần quay lại nhịp điệu ngay ngày hôm sau với phiên bản nhỏ nhất, hành trình phát triển của bạn sẽ tiến xa không ngừng.',
        ],
      },
    ],
  },

  // 7. TECH & SCIENCE #3
  {
    id: 'curated-origin-scientific-method',
    title: 'Tiến Hóa, Phương Pháp Khoa Học & Lý Thuyết Thông Tin',
    subtitle: 'Từ chọn lọc tự nhiên của Darwin đến tư duy thực nghiệm và nền tảng toán học của kỷ nguyên số',
    author: 'Charles Darwin & Tư Duy Khoa Học Hiện Đại',
    year: '1859 – Hiện đại',
    language: 'vi',
    category: 'tech_science',
    source: 'curated',
    coverAccent: '#4f46e5',
    gutenbergId: 1228,
    enWikisourceTitle: 'On the Origin of Species (1859)',
    archiveAudioId: 'origin_of_species_librivox',
    librivoxQuery: 'Origin of Species',
    summaryVi:
      'Kết nối ba cột mốc vĩ đại của tư duy khoa học – công nghệ: quy luật thích nghi tiến hóa của Charles Darwin, phương pháp kiểm chứng thực nghiệm chống ngụy khoa học, và Lý thuyết Thông tin của Claude Shannon khai sinh toàn bộ thế giới số ngày nay.',
    keyTakeawaysVi: [
      'Trong tự nhiên lẫn công nghệ, sinh vật tồn tại không phải kẻ mạnh nhất hay thông minh nhất mà là kẻ thích nghi nhanh nhất với sự thay đổi.',
      'Phương pháp khoa học tiến bộ bằng cách đặt giả thuyết có thể kiểm chứng sai và trung thực để dữ liệu thực nghiệm quyết định.',
      'Lý thuyết Thông tin của Claude Shannon đã biến mọi văn bản, âm thanh, hình ảnh thành bit 0–1, mở ra Internet và trí tuệ nhân tạo.',
    ],
    chapters: [
      {
        id: 'tech-sci-1',
        title: 'Chương 1: Chọn Lọc Tự Nhiên & Bài Học Thích Nghi Sinh Tồn Của Charles Darwin',
        paragraphs: [
          'Trước khi công bố Nguồn Gốc Các Loài vào năm một nghìn tám trăm năm mươi chín, Charles Darwin đã dành hơn hai mươi năm thu thập mẫu vật tỉ mỉ từ chuyến hải trình vòng quanh thế giới trên con tàu Beagle, ghi chép từng biến dị nhỏ ở mỏ chim sẻ trên quần đảo Galápagos đến cách nhà nông lai tạo cây trồng vật nuôi. Ông không vội kết luận mà kiểm tra ngược lại chính những bằng chứng có thể bác bỏ giả thuyết của mình.',
          'Ý tưởng cốt lõi của Darwin vừa giản dị vừa làm rung chuyển toàn bộ lịch sử khoa học: mọi quần thể đều phát sinh biến dị ngẫu nhiên, nguồn tài nguyên tự nhiên luôn hữu hạn, nên những đặc điểm giúp thích nghi tốt hơn với môi trường hiện tại có xác suất sinh tồn và truyền lại cao hơn. Qua hàng triệu thế hệ tích lũy những thay đổi nhỏ, sự đa dạng kỳ diệu của sự sống hình thành.',
          'Nhìn sang thế giới công nghệ và sản phẩm số, quy luật tiến hóa vận hành với tốc độ nhanh hơn gấp triệu lần: những sản phẩm không liên tục thử nghiệm biến thể mới, không lắng nghe tín hiệu chọn lọc từ người dùng và bám víu vào thành công cũ sẽ nhanh chóng bị đào thải khi môi trường nền tảng thay đổi.',
        ],
      },
      {
        id: 'tech-sci-2',
        title: 'Chương 2: Phương Pháp Khoa Học & Nghệ Thuật Phân Biệt Bằng Chứng Với Niềm Tin',
        paragraphs: [
          'Điều làm nên sức mạnh phi thường của khoa học hiện đại không phải là các nhà khoa học không bao giờ sai, mà là khoa học sở hữu một cơ chế tự sửa sai công khai dựa trên bằng chứng kiểm chứng được. Một giả thuyết chỉ mang tính khoa học khi nó đủ rõ ràng để có thể thiết kế thí nghiệm kiểm tra xem nó đúng hay sai.',
          'Tư duy khoa học nhắc chúng ta luôn phân biệt rạch ròi giữa tương quan và nhân quả: hai sự kiện cùng xảy ra không đồng nghĩa sự kiện này gây ra sự kiện kia. Nó cũng yêu cầu cẩn trọng với cỡ mẫu quá nhỏ, thiên kiến chọn lọc dữ liệu chỉ giữ lại kết quả hợp ý và ảo giác nhìn thấy quy luật trong nhiễu ngẫu nhiên.',
          'Mang tinh thần thực nghiệm này vào công việc hằng ngày, mỗi quyết định sản phẩm hay kế hoạch kinh doanh đều nên được viết dưới dạng một giả thuyết rõ ràng kèm tiêu chí đo lường thành công hoặc thất bại. Khi đó, thất bại không còn là đòn giáng vào cái tôi mà là một điểm dữ liệu quý giá giúp ta tiến gần sự thật hơn.',
        ],
      },
      {
        id: 'tech-sci-3',
        title: 'Chương 3: Claude Shannon, Lý Thuyết Thông Tin & Khai Sinh Thời Đại Số',
        paragraphs: [
          'Nếu phải chọn một bài báo khoa học đơn lẻ đặt nền móng cho toàn bộ điện thoại thông minh, Internet, mạng không dây và trí tuệ nhân tạo hôm nay, đó chính là công trình Lý Thuyết Toán Học Về Truyền Thông năm một nghìn chín trăm bốn mươi tám của Claude Shannon. Ông nhận ra một chân lý đột phá: có thể tách rời hoàn toàn nội dung biểu diễn khỏi phương tiện truyền tải bằng cách mã hóa mọi thông tin thành đơn vị cơ bản nhất gọi là bit — chỉ gồm hai trạng thái 0 và 1.',
          'Shannon định nghĩa lượng thông tin thông qua mức độ bất ngờ mang tên entropy: một bản tin lặp đi lặp lại điều ai cũng biết trước chứa rất ít thông tin mới và có thể nén lại cực gọn, trong khi thông điệp bất ngờ chứa nhiều thông tin hơn. Ông cũng chứng minh bằng toán học rằng ta hoàn toàn có thể truyền dữ liệu gần như không lỗi qua một kênh nhiễu nhờ các mã sửa lỗi thông minh.',
          'Nhờ nền tảng toán học tinh khiết ấy, âm thanh giọng nói, hình ảnh độ phân giải cao, thư viện hàng triệu cuốn sách và mô hình ngôn ngữ lớn ngày nay đều có thể nén, lưu trữ và truyền đi khắp hành tinh chỉ trong tích tắc.',
        ],
      },
      {
        id: 'tech-sci-4',
        title: 'Chương 4: Quy Luật Mạng Lưới, Tăng Trưởng Hàm Mũ & Đạo Đức Công Nghệ',
        paragraphs: [
          'Thế giới vật lý truyền thống thường tăng trưởng tuyến tính, nhưng công nghệ số vận hành theo các quy luật hàm mũ: mật độ bóng bán dẫn tăng gấp đôi sau mỗi chu kỳ, chi phí lưu trữ và tính toán giảm sâu hàng nghìn lần, còn giá trị của một mạng lưới kết nối tăng nhanh hơn rất nhiều so với số lượng nút tham gia.',
          'Chính tốc độ tăng trưởng hàm mũ này tạo ra hai thách thức lớn cho người sống trong thế kỷ hai mươi mốt. Thứ nhất, kỹ năng kỹ thuật cụ thể có vòng đời ngày càng ngắn, đòi hỏi năng lực tự học liên tục dựa trên những nguyên lý toán học, logic và hệ thống bền vững. Thứ hai, sức mạnh công nghệ càng lớn thì trách nhiệm đạo đức của người chế tạo càng nặng nề: từ bảo mật quyền riêng tư, tính minh bạch thuật toán đến tác động lâu dài lên xã hội.',
          'Công nghệ đỉnh cao luôn là công nghệ phục vụ phẩm giá và sự phát triển tự do của con người.',
        ],
      },
    ],
  },

  // 8. BIOGRAPHIES #3
  {
    id: 'curated-leonardo-davinci',
    title: 'Leonardo da Vinci — Sổ Tay Quan Sát & Tư Duy Đa Ngành',
    subtitle: 'Sự tò mò vô hạn, giao điểm khoa học – nghệ thuật và bài học sáng tạo cho thời đại mới',
    author: 'Tiểu Sử & Sổ Tay Leonardo da Vinci',
    year: '1452 – 1519',
    language: 'vi',
    category: 'biographies',
    source: 'curated',
    coverAccent: '#c2410c',
    gutenbergId: 5000,
    enWikisourceTitle: 'The Notebooks of Leonardo da Vinci',
    summaryVi:
      'Bước vào thế giới sáng tạo kỳ diệu của thiên tài toàn năng thời Phục Hưng Leonardo da Vinci thông qua hơn bảy nghìn trang sổ tay: cách ông rèn luyện đôi mắt quan sát tinh tường, kết nối giải phẫu học, kỹ thuật cơ khí với hội họa để tạo nên những kiệt tác bất tử.',
    keyTakeawaysVi: [
      'Thiên tài của Leonardo không đến từ bằng cấp hàn lâm mà từ sự tò mò bền bỉ như đứa trẻ trước mọi hiện tượng đời thường.',
      'Đột phá sáng tạo lớn nhất luôn xuất hiện ở giao điểm nơi khoa học kỹ thuật gặp gỡ thẩm mỹ nhân văn.',
      'Thói quen luôn mang theo sổ tay ghi chép mọi câu hỏi, phác thảo và quan sát là công cụ rèn tư duy rẻ nhất nhưng hiệu quả nhất.',
    ],
    chapters: [
      {
        id: 'bio-leo-1',
        title: 'Chương 1: Sự Tò Mò Không Giới Hạn & Kho Báu Hơn 7.000 Trang Sổ Tay',
        paragraphs: [
          'Leonardo da Vinci sinh ra ngoài giá thú tại một ngôi làng nhỏ nước Ý, không được theo học đại học kinh viện và cũng không thông thạo tiếng Latinh như giới học giả thời đó. Chính việc không bị đóng khung bởi giáo điều cũ lại trở thành món quà lớn: ông tự gọi mình là "môn đồ của kinh nghiệm", học trực tiếp từ việc quan sát thiên nhiên với đôi mắt tươi mới không ngừng đặt câu hỏi.',
          'Suốt cuộc đời, Leonardo luôn đeo một cuốn sổ tay bên thắt lưng để ghi lại mọi điều khiến ông tò mò: vì sao bầu trời có màu xanh, dòng nước xoáy quanh trụ cầu chuyển động ra sao, cơ chế bay của chim gõ kiến thế nào, cho đến công thức pha màu sơn và danh sách mua sắm hằng ngày. Trong sổ tay của ông có những ghi chú nổi tiếng mang đậm tinh thần tò mò hồn nhiên như "mô tả lưỡi của con chim gõ kiến".',
          'Bài học thiết thực cho mỗi chúng ta: ý tưởng hay rất dễ bay mất nếu chỉ giữ trong đầu. Duy trì một cuốn sổ tay — bằng giấy hay kỹ thuật số — để ghi lại các câu hỏi khó hiểu, những quan sát tinh tế và mối liên hệ bất ngờ mỗi ngày sẽ biến bạn thành người sáng tạo sâu sắc theo thời gian.',
        ],
      },
      {
        id: 'bio-leo-2',
        title: 'Chương 2: Giao Điểm Khoa Học & Nghệ Thuật Đằng Sau Nụ Cười Mona Lisa',
        paragraphs: [
          'Nhiều người nghĩ khoa học khô khan và nghệ thuật bay bổng là hai thế giới tách biệt, nhưng với Leonardo chúng là hai mặt của cùng một khát vọng tìm hiểu chân lý. Ông dành hàng năm trời nghiên cứu quang học về cách ánh sáng chiếu vào võng mạc và giải phẫu tỉ mỉ từng sợi cơ nhỏ quanh môi con người chỉ để vẽ nên một nụ cười sống động nhất lịch sử hội họa.',
          'Bí ẩn nụ cười Mona Lisa thực chất là kết tinh của tri thức khoa học bậc thầy: Leonardo hiểu rằng vùng trung tâm mắt người nhìn rõ chi tiết sắc nét còn vùng ngoại vi lại nhạy với bóng tối và chuyển động mờ. Bằng kỹ thuật chuyển sắc sfumato mượt mà không đường viền cứng, khi bạn nhìn thẳng vào đôi mắt nàng, khóe môi mờ ảo trông như đang mỉm cười rõ rệt; nhưng khi nhìn thẳng vào môi, nụ cười ấy lại trở nên bí ẩn dịu nhẹ.',
          'Trong kỷ nguyên sản phẩm số hôm nay, tinh thần Leonardo vẫn là kim chỉ nam của những nhà kiến tạo vĩ đại nhất: kỹ thuật xuất sắc tạo ra sản phẩm chạy được, nhưng chỉ khi hòa quyện cùng sự tinh tế thẩm mỹ và thấu hiểu cảm xúc con người mới tạo ra sản phẩm đáng nhớ.',
        ],
      },
      {
        id: 'bio-leo-3',
        title: 'Chương 3: Học Từ Thất Bại, Tư Duy Phác Thảo & Kiên Nhẫn Với Kiệt Tác',
        paragraphs: [
          'Cuộc đời Leonardo không phải là chuỗi thành công hoàn hảo không tì vết. Ông từng thiết kế nhiều cỗ máy bay chưa thể cất cánh vì thiếu động cơ đủ nhẹ thời thế kỷ mười lăm, từng có những bức tranh bỏ dở nhiều năm và một bức bích họa thử nghiệm kỹ thuật sơn mới bị hỏng ngay trên tường. Nhưng ông chưa bao giờ sợ bị chê cười vì những thử nghiệm táo bạo.',
          'Thay vì vội vàng hoàn thành cho xong để nộp sớm, Leonardo sẵn sàng mang theo bức Mona Lisa bên mình suốt hơn mười lăm năm để liên tục tinh chỉnh thêm từng lớp men màu mỏng như sương khói mỗi khi ông học thêm được kiến thức mới về ánh sáng. Sự cầu toàn đôi khi làm chậm tiến độ, nhưng tinh thần không bao giờ thỏa hiệp với sự tầm thường đã biến tác phẩm của ông thành biểu tượng vượt hàng thế kỷ.',
          'Giữa nhịp sống hiện đại thúc giục mọi thứ phải ra mắt thật nhanh, chúng ta cần học cách cân bằng giữa tốc độ thử nghiệm linh hoạt ở giai đoạn đầu và sự trau chuốt kiên nhẫn đối với những công trình để đời.',
        ],
      },
      {
        id: 'bio-leo-4',
        title: 'Chương 4: Trở Thành Người Đa Ngành Sâu Sắc Trong Thời Đại Chuyên Môn Hóa',
        paragraphs: [
          'Thế giới hiện đại thường khuyến khích con người đi thật sâu vào một khe hẹp duy nhất. Chuyên sâu là cần thiết, nhưng nếu chỉ biết duy nhất một lĩnh vực, ta dễ rơi vào lối mòn quen thuộc và khó thích nghi khi công nghệ thay đổi luật chơi. Leonardo là hình mẫu đỉnh cao của tư duy chữ T và hình lược: có chiều sâu bậc thầy ở kỹ nghệ cốt lõi nhưng luôn mở rộng cầu nối sang nhiều ngành khác để tìm phép tương tự đột phá.',
          'Ông nhìn thấy dòng chảy của nước xoáy có cấu trúc toán học tương đồng với lọn tóc xoăn và dòng máu chảy qua van tim; nhờ đó kiến thức ở ngành này lập tức soi sáng bí ẩn ở ngành kia. Ngày nay, những cơ hội giá trị nhất cũng nằm ở những giao lộ ít người đứng: người hiểu kỹ thuật lập trình đồng thời am hiểu tâm lý khách hàng, hoặc người làm kinh doanh nắm vững tư duy dữ liệu và kể chuyện.',
          'Hãy giữ cho tâm trí luôn rộng mở, kiên nhẫn quan sát những điều nhỏ bé quanh mình và không ngừng đặt câu hỏi "vì sao". Đó chính là di sản sống động nhất mà Leonardo da Vinci trao lại cho bất kỳ ai khao khát học hỏi suốt đời.',
        ],
      },
    ],
  },
];
