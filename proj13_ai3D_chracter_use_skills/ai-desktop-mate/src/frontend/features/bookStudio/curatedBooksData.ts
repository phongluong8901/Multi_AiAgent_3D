/**
 * Curated High-Value Long-Form Knowledge Library — 16 Deep Books across 8 Core Topics:
 * Kinh tế, Tâm lý, Kinh doanh, Bán hàng, Marketing, Self-help, Công nghệ & Khoa học, Vĩ nhân.
 * Written in rich, flowing, uninterrupted Vietnamese for genuine knowledge acquisition
 * and smooth audiobook listening, with verified open-library full-text & MP3 audio links.
 * Strictly zero emojis.
 */

import type { BookItem } from './bookCatalog';
import { EXTRA_CHAPTERS_BY_BOOK_ID, EXTRA_CURATED_BOOKS } from './curatedBooksExpansion';

const BASE_CURATED_BOOKS: BookItem[] = [
  // ==========================================================================
  // 1. KINH TẾ (ECONOMICS)
  // ==========================================================================
  {
    id: 'curated-wealth-of-nations',
    title: 'Của Cải Của Các Quốc Gia',
    subtitle: 'Phân công lao động, bàn tay vô hình & động cơ tạo thịnh vượng',
    author: 'Adam Smith',
    year: '1776',
    language: 'vi',
    category: 'economics',
    source: 'curated',
    coverAccent: '#0f766e',
    gutenbergId: 3300,
    enWikisourceTitle: 'The Wealth of Nations',
    librivoxQuery: 'Wealth of Nations Adam Smith',
    archiveAudioId: 'wealth_of_nations_1006_librivox',
    summaryVi:
      'Tác phẩm đặt nền móng cho toàn bộ kinh tế học hiện đại: giải thích vì sao một quốc gia giàu lên không phải nhờ tích trữ vàng bạc, mà nhờ năng suất lao động, chuyên môn hóa, tích lũy tư bản và tự do trao đổi.',
    keyTakeawaysVi: [
      'Năng suất lao động là gốc rễ của thịnh vượng: ví dụ xưởng làm đinh ghim cho thấy chuyên môn hóa tăng sản lượng lên gấp hàng trăm lần.',
      'Quy mô thị trường quyết định mức độ phân công lao động — thị trường càng mở rộng và kết nối tốt, nền kinh tế càng hiệu quả.',
      'Cơ chế "bàn tay vô hình": khi mỗi cá nhân tạo ra sản phẩm tốt nhất để phục vụ nhu cầu thị trường vì lợi ích chính đáng của mình, tổng phúc lợi xã hội đồng thời tăng lên.',
      'Giá cả thị trường là tín hiệu thông tin cực nhanh điều phối nguồn lực khan hiếm đến nơi xã hội cần nhất.',
    ],
    chapters: [
      {
        id: 'econ-smith-1',
        title: 'Chương 1: Phân Công Lao Động & Bí Mật Của Năng Suất Vượt Trội',
        paragraphs: [
          'Trước thế kỷ XVIII, phần lớn các quốc gia châu Âu tin vào chủ nghĩa trọng thương: họ cho rằng sự giàu có của một đất nước được đo bằng lượng vàng bạc cất giữ trong kho bạc, vì thế nhà nước cần hạn chế nhập khẩu và độc quyền buôn bán. Năm 1776, Adam Smith đảo ngược hoàn toàn tư duy đó bằng một luận điểm sáng suốt: thước đo thực sự của sự thịnh vượng không phải là kim loại quý nằm im trong két sắt, mà là tổng lượng hàng hóa và dịch vụ hữu ích mà mỗi người dân có thể sản xuất và trao đổi hàng năm.',
          'Để chứng minh động lực lớn nhất thúc đẩy năng suất, Smith đưa người đọc vào một xưởng sản xuất đinh ghim nhỏ bé. Nếu một người thợ lành nghề phải tự làm từ đầu đến cuối mọi công đoạn — kéo dây thép, duỗi thẳng, cắt đoạn, mài nhọn đầu, dập mũ ghim và đóng gói — cả ngày vất vả anh ta giỏi lắm chỉ làm được hai mươi chiếc ghim. Nhưng khi xưởng chia quy trình thành mười tám thao tác chuyên biệt cho mười công nhân, mỗi người chỉ tinh thông một khâu, tổng sản lượng lập tức nhảy vọt lên hơn bốn mươi tám nghìn chiếc ghim mỗi ngày — tức bình quân mỗi người tăng năng suất lên gấp hai trăm bốn mươi lần.',
          'Sự kỳ diệu của chuyên môn hóa đến từ ba cơ chế rõ ràng: thứ nhất, lặp lại một kỹ năng cốt lõi giúp độ khéo léo đạt tới mức bậc thầy; thứ hai, tiết kiệm toàn bộ thời gian chết và chi phí chuyển đổi ngữ cảnh giữa các công việc khác nhau; và thứ ba, khi con người tập trung sâu vào một mắt xích hẹp, họ dễ dàng phát minh ra công cụ, máy móc và phần mềm tự động hóa khâu đó. Tuy nhiên, Smith cũng nhấn mạnh một điều kiện tiên quyết: phân công lao động bị giới hạn bởi độ rộng của thị trường. Một vùng hẻo lánh ít giao thương không thể nuôi sống một chuyên gia làm một việc duy nhất; chỉ khi hạ tầng kết nối, thương mại mở rộng và chi phí giao dịch giảm xuống thì chuyên môn hóa sâu mới bùng nổ.',
        ],
      },
      {
        id: 'econ-smith-2',
        title: 'Chương 2: Cơ Chế Giá, Bàn Tay Vô Hình & Vai Trò Của Tích Lũy Tư Bản',
        paragraphs: [
          'Làm thế nào một thành phố hàng triệu dân mỗi sáng thức dậy vẫn có đủ bánh mì, cà phê, điện nước, xăng xe và thực phẩm tươi sống mà không cần một cơ quan trung ương nào phải ra lệnh chi tiết từng người dân hôm nay phải nướng bao nhiêu ổ bánh? Câu trả lời kinh điển của Adam Smith nằm ở cơ chế trao đổi tự nguyện và tín hiệu giá cả. Chúng ta có bữa tối trên bàn không phải nhờ lòng từ tâm của người làm bánh hay người bán thịt, mà nhờ họ quan tâm đến lợi ích chính đáng của chính mình — và cách duy nhất để họ kiếm được lợi nhuận bền vững trong môi trường cạnh tranh tự do là phục vụ khách hàng thật tốt với mức giá hợp lý.',
          'Khi một mặt hàng khan hiếm, giá của nó tăng lên; mức giá cao đó lập tức gửi tín hiệu rõ ràng cho hàng nghìn nhà sản xuất mở rộng quy mô, đầu tư công nghệ và đưa thêm nguồn cung ra thị trường, đồng thời khuyến khích người tiêu dùng sử dụng tiết kiệm hoặc tìm sản phẩm thay thế. Nhờ vậy, thị trường tự cân bằng mà không ai cần nắm hết mọi thông tin cục bộ. Dù vậy, Adam Smith không hề ngây thơ về mặt trái của độc quyền: ông cảnh báo rất thẳng thắn rằng các doanh nghiệp lớn luôn có xu hướng liên kết ngầm để giữ giá cao và ngăn cản đối thủ mới, vì thế nhà nước có ba vai trò không thể thiếu — bảo vệ an ninh, đảm bảo hệ thống tư pháp công bằng bảo vệ quyền sở hữu tài sản, và đầu tư vào hạ tầng công cộng cùng giáo dục cơ bản.',
          'Cuối cùng, Smith giải thích sự khác biệt giữa "tiêu dùng thuần túy" và "tích lũy tư bản". Thu nhập được đem đi tiêu xài hết sẽ biến mất ngay lập tức, còn phần thu nhập được tiết kiệm và tái đầu tư vào máy móc, nhà xưởng, tri thức và công nghệ sẽ nhân rộng năng lực sản xuất cho nhiều năm sau. Quy luật này đúng cho cả một nền kinh tế quốc gia lẫn tài chính cá nhân của mỗi người: sự tự do tài chính luôn bắt đầu từ tỷ lệ tái đầu tư vào tài sản sinh lời thay vì tiêu dùng phô trương.',
        ],
      },
    ],
  },
  {
    id: 'curated-economics-one-lesson',
    title: 'Kinh Tế Học Trong Một Bài Học & Chu Kỳ Thị Trường',
    subtitle: 'Chi phí cơ hội, hệ quả bậc hai, lạm phát & tư duy phân bổ nguồn lực',
    author: 'Henry Hazlitt · Nền Tảng Kinh Tế Ứng Dụng',
    year: '1946',
    language: 'vi',
    category: 'economics',
    source: 'curated',
    coverAccent: '#0d9488',
    summaryVi:
      'Bài học cốt lõi nhất của tư duy kinh tế: đừng chỉ nhìn kết quả ngắn hạn trước mắt của một chính sách hay quyết định tài chính — hãy nhìn cả những hệ quả dài hạn và chi phí cơ hội vô hình đối với toàn bộ hệ thống.',
    keyTakeawaysVi: [
      'Ngụy biện cửa kính vỡ: phá hủy không bao giờ tạo ra sự giàu có; số tiền bỏ ra sửa chữa thực chất lấy đi cơ hội chi tiêu cho một giá trị mới đáng lẽ đã được tạo ra.',
      'Mọi lựa chọn đều có chi phí cơ hội: chọn làm việc A đồng nghĩa từ bỏ toàn bộ giá trị tốt nhất của việc B mà cùng nguồn lực đó có thể mang lại.',
      'Hiểu bản chất lạm phát và lãi suất: cung tiền mở rộng nhanh hơn hàng hóa thực sẽ làm giảm sức mua tiền mặt và đẩy giá tài sản biến động mạnh theo chu kỳ tín dụng.',
    ],
    chapters: [
      {
        id: 'econ-haz-1',
        title: 'Chương 1: Ngụy Biện Cửa Kính Vỡ & Tư Duy Hệ Quả Bậc Hai',
        paragraphs: [
          'Toàn bộ nghệ thuật của tư duy kinh tế học xuất sắc có thể cô đọng vào một nguyên tắc duy nhất: không chỉ quan sát tác động tức thời của một hành động đối với một nhóm người nhìn thấy được, mà phải truy đến cùng những hệ quả dài hạn đối với tất cả các nhóm người còn lại. Henry Hazlitt minh họa điều này bằng câu chuyện "Ô cửa kính vỡ" kinh điển của Frédéric Bastiat. Một cậu bé ném đá làm vỡ tấm kính lớn của tiệm bánh. Đám đông vây quanh an ủi chủ tiệm rằng dù sao sự cố này cũng tốt cho nền kinh tế: thợ kính sẽ kiếm thêm được tiền, rồi anh thợ kính lại dùng tiền đó mua đồ từ các cửa hàng khác, tạo ra vòng quay việc làm.',
          'Đám đông chỉ nhìn thấy phần "hữu hình" (anh thợ kính có thêm việc làm) mà hoàn toàn bỏ quên phần "vô hình". Trước khi tấm kính bị vỡ, chủ tiệm bánh có dự định dùng đúng số tiền đó để may một bộ vest mới. Bây giờ tiền đã phải trả cho thợ kính nên người thợ may bị mất đơn hàng. Chung cuộc, toàn xã hội không hề giàu thêm một đồng nào; ngược lại, xã hội bị nghèo đi đúng một bộ vest đáng lẽ đã tồn tại song song với tấm kính lành lặn. Mọi sự phá hủy, lãng phí hay công việc hình thức vô ích không bao giờ tạo ra tăng trưởng thực — tăng trưởng thực chỉ đến khi năng suất tạo ra nhiều giá trị hữu dụng hơn trên cùng một đơn vị tài nguyên.',
          'Tư duy hệ quả bậc hai này cực kỳ sắc bén khi bạn đánh giá bất kỳ chính sách kinh tế hay chiến lược đầu tư nào. Ví dụ, khi một quy định áp trần giá quá thấp dưới chi phí sản xuất nhằm "bảo vệ người mua", hệ quả bậc một là giá rẻ hơn trong vài tuần đầu, nhưng hệ quả bậc hai tất yếu là nhà sản xuất thua lỗ, cắt giảm nguồn cung, tạo ra khan hiếm hàng hóa và thị trường chợ đen đắt đỏ hơn trước rất nhiều.',
        ],
      },
      {
        id: 'econ-haz-2',
        title: 'Chương 2: Lạm Phát, Lãi Suất & Cách Vận Hành Của Chu Kỳ Tín Dụng',
        paragraphs: [
          'Để bảo vệ và gia tăng tài sản trong thế giới hiện đại, hiểu đúng cơ chế tiền tệ và chu kỳ tín dụng là kỹ năng bắt buộc. Tiền mặt về bản chất không phải là của cải thực, mà là phiếu quy đổi quyền tiếp cận hàng hóa và dịch vụ. Khi lượng tiền và tín dụng được bơm vào nền kinh tế nhanh hơn nhiều so với tốc độ sản xuất hàng hóa thực, mỗi đơn vị tiền tệ bị pha loãng sức mua — đó chính là lạm phát. Người nắm giữ thuần tiền mặt hoặc thu nhập cố định bị thiệt hại nặng nhất, trong khi các tài sản khan hiếm có dòng tiền thực (như doanh nghiệp tạo lợi nhuận bền vững, bất động sản có nhu cầu ở thực, kỹ năng chuyên môn cao) có xu hướng điều chỉnh giá tăng theo.',
          'Chu kỳ tín dụng vận hành theo nhịp sóng lặp đi lặp lại: trong giai đoạn lãi suất thấp, vay vốn rẻ kích thích chi tiêu, mở rộng kinh doanh và đẩy giá tài sản tăng nhanh, kéo theo tâm lý lạc quan quá mức. Khi lạm phát nóng lên, ngân hàng trung ương buộc phải nâng lãi suất để hạ nhiệt; chi phí vay tăng cao làm chậm lại đầu tư và phơi bày những dự án yếu kém sống nhờ đòn bẩy nợ quá mức. Người hiểu chu kỳ kinh tế sẽ không hưng phấn mua đuổi bằng nợ vay ở đỉnh sóng, mà duy trì dự phòng tiền mặt lành mạnh, nâng cao năng lực tạo dòng tiền chủ động và kiên nhẫn tích lũy tài sản chất lượng cao khi thị trường điều chỉnh sâu.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 2. TÂM LÝ (PSYCHOLOGY)
  // ==========================================================================
  {
    id: 'curated-the-crowd',
    title: 'Tâm Lý Học Đám Đông (The Crowd)',
    subtitle: 'Cơ chế lây lan cảm xúc, hiệu ứng bầy đàn & giữ tư duy độc lập',
    author: 'Gustave Le Bon',
    year: '1895',
    language: 'vi',
    category: 'psychology',
    source: 'curated',
    coverAccent: '#7c3aed',
    gutenbergId: 445,
    enWikisourceTitle: 'The Crowd: A Study of the Popular Mind',
    librivoxQuery: 'The Crowd Gustave Le Bon',
    archiveAudioId: 'crowd_study_popular_mind_librivox',
    summaryVi:
      'Kiệt tác tâm lý học xã hội giải mã hiện tượng kỳ lạ: vì sao những cá nhân rất thông minh khi đứng một mình lại có thể hành động cực đoan, cảm tính và dễ bị dẫn dắt khi hòa vào đám đông hoặc mạng xã hội.',
    keyTakeawaysVi: [
      'Trong đám đông, ý thức cá nhân và khả năng kiểm chứng lý trí bị suy giảm mạnh; cảm xúc đơn giản, cực đoan lây lan nhanh hơn nhiều so với lập luận logic phức tạp.',
      'Đám đông tư duy bằng hình ảnh sống động chứ không bằng số liệu khô khan — ai làm chủ biểu tượng và câu chuyện đơn giản sẽ dẫn dắt được cảm xúc số đông.',
      'Ba cơ chế định hình niềm tin số đông: Khẳng định ngắn gọn, Lặp đi lặp lại liên tục, và Lây lan tâm lý (hiệu ứng FOMO trên thị trường và mạng xã hội).',
    ],
    chapters: [
      {
        id: 'psy-lebon-1',
        title: 'Chương 1: Vì Sao Cá Nhân Thông Minh Lại Dễ Bị Cuốn Theo Đám Đông?',
        paragraphs: [
          'Hơn một thế kỷ trước khi mạng xã hội và bong bóng tài chính hiện đại ra đời, bác sĩ và nhà tâm lý học người Pháp Gustave Le Bon đã mô tả chính xác đến rùng mình cách tâm lý tập thể vận hành. Ông phát hiện ra rằng một đám đông tâm lý không đơn thuần là phép cộng của nhiều cá nhân đứng cạnh nhau; nó tạo thành một thực thể mới với quy luật vận hành hoàn toàn khác biệt. Dù từng thành viên có thể là kỹ sư, bác sĩ hay giáo sư rất tỉnh táo ngoài đời, ngay khi hòa vào cơn sốt chung, phần lý trí phản biện của họ tạm thời lùi lại nhường chỗ cho cảm xúc bản năng chung.',
          'Le Bon chỉ ra ba nguyên nhân cốt lõi tạo nên hiện tượng này. Thứ nhất là cảm giác ẩn danh và sức mạnh số đông: cá nhân cảm thấy mình không còn phải chịu trách nhiệm một mình cho quyết định sai lầm, giống như khi hàng nghìn nhà đầu tư cùng mua một tài sản đang sốt nóng vì nghĩ "ai cũng mua thì chắc không sai được". Thứ hai là tính lây lan cảm xúc: nỗi sợ hãi hoảng loạn hay cơn hưng phấn FOMO lan truyền trong tập thể nhanh như dịch bệnh. Thứ ba là tính dễ ám thị: trong trạng thái kích thích cảm xúc cao, bộ não giảm hẳn khả năng đặt câu hỏi kiểm chứng nguồn tin và sẵn sàng tin ngay vào những lời đồn giật gân.',
        ],
      },
      {
        id: 'psy-lebon-2',
        title: 'Chương 2: Ba Vũ Khí Dẫn Dắt Dư Luận & Cách Tự Miễn Nhiễm Trước FOMO',
        paragraphs: [
          'Đám đông không bao giờ bị thuyết phục bằng những bản phân tích dày đặc phương trình phức tạp; họ bị tác động mạnh nhất bởi ba kỹ thuật tâm lý: Khẳng định dứt khoát (một thông điệp cực ngắn, không rào đón), Lặp lại bền bỉ (một ý niệm được lặp đi lặp lại đủ nhiều lần sẽ đi thẳng vào tiềm thức và được não bộ mặc định coi là chân lý), và Sự lây lan xã hội (khi thấy đám đông đồng thuận, người đứng ngoài chịu áp lực tâm lý cực lớn phải làm theo để không bị bỏ rơi).',
          'Hiểu cơ chế này giúp bạn xây dựng "hệ miễn dịch tư duy độc lập" cực kỳ mạnh mẽ trong kỷ nguyên thuật toán mạng xã hội. Mỗi khi bạn thấy một xu hướng đang gây bão dư luận, một cơn phẫn nộ tập thể hay một cơn sốt đầu tư mà ai cũng thúc giục "không làm ngay sẽ lỡ cơ hội", hãy lập tức áp dụng quy tắc trì hoãn 24 giờ. Bước ra khỏi luồng tin ồn ào, viết ra giấy dữ kiện gốc có thể kiểm chứng độc lập, tự hỏi ai là người hưởng lợi nếu mình hành động vội vàng lúc này, và luôn chủ động tìm đọc ít nhất một luận điểm phản biện sắc bén nhất trước khi quyết định.',
        ],
      },
    ],
  },
  {
    id: 'curated-cognitive-biases',
    title: 'Tâm Lý Học Nhận Thức & Thiên Kiến Ra Quyết Định',
    subtitle: 'Cơ chế thói quen thần kinh, hai hệ thống tư duy & tránh bẫy cảm tính',
    author: 'William James · Tổng Hợp Tâm Lý Học Hành Vi',
    year: '1890–Hiện đại',
    language: 'vi',
    category: 'psychology',
    source: 'curated',
    coverAccent: '#9333ea',
    gutenbergId: 57628,
    enWikisourceTitle: 'The Principles of Psychology',
    summaryVi:
      'Khám phá cách bộ não con người thật sự vận hành: từ cơ chế tạo thói quen tự động của William James đến các thiên kiến nhận thức kinh điển như Thiên kiến xác nhận, Hiệu ứng mỏ neo, Ác cảm mất mát và cách nâng cấp chất lượng ra quyết định.',
    keyTakeawaysVi: [
      'Bộ não ưu tiên tiết kiệm năng lượng bằng cách chuyển mọi hành vi lặp lại thành "lối mòn thần kinh" tự động — hãy biến thói quen tốt thành đồng minh tự động hóa.',
      'Thiên kiến xác nhận (Confirmation Bias) khiến ta chỉ nhìn thấy bằng chứng ủng hộ niềm tin sẵn có và mù lòa trước dấu hiệu cảnh báo.',
      'Ác cảm mất mát (Loss Aversion): nỗi đau mất đi 1 đồng mạnh gấp đôi niềm vui kiếm được 1 đồng, dễ khiến ta giữ mãi quyết định sai vì tiếc chi phí chìm.',
    ],
    chapters: [
      {
        id: 'psy-cog-1',
        title: 'Chương 1: Cơ Chế Thói Quen Thần Kinh & Quy Luật Chú Ý Của William James',
        paragraphs: [
          'William James — cha đẻ của tâm lý học hiện đại Mỹ — khẳng định trong bộ Principles of Psychology rằng toàn bộ đời sống của chúng ta thực chất là một khối thói quen được tích tụ qua năm tháng. Bộ não tiêu thụ tới khoảng hai mươi phần trăm tổng năng lượng cơ thể dù chỉ chiếm hai phần trăm trọng lượng; vì vậy để sinh tồn, hệ thần kinh luôn tìm cách biến những hành động lặp lại thành phản xạ tự động giống như dòng nước chảy mãi sẽ khoét sâu thành lòng suối.',
          'Nếu bạn biết tận dụng cơ chế này, kỷ luật không còn là cuộc chiến ý chí mệt mỏi mỗi ngày. William James đề xuất ba quy tắc vàng để cài đặt một thói quen mới bền vững: thứ nhất, khởi đầu với quyết tâm rõ ràng nhất và thiết kế môi trường sao cho hành vi tốt trở nên cực kỳ dễ làm (ví dụ đặt sẵn sách trên bàn, cất điện thoại sang phòng khác); thứ hai, tuyệt đối không cho phép ngoại lệ trong giai đoạn đầu hình thành lối mòn thần kinh — mỗi lần bỏ cuộc nửa chừng giống như làm tuột cuộn chỉ đang quấn dở khiến bạn phải quấn lại từ đầu; thứ ba, hành động ngay lập tức khi có cơ hội thực hành đầu tiên thay vì chỉ dừng ở cảm xúc hào hứng suông.',
        ],
      },
      {
        id: 'psy-cog-2',
        title: 'Chương 2: Năm Thiên Kiến Nhận Thức Âm Thầm Phá Hỏng Quyết Định Lớn',
        paragraphs: [
          'Nghiên cứu tâm lý học nhận thức hiện đại cho thấy bộ não hoạt động theo hai chế độ song song: chế độ Phản xạ nhanh (tự động, cảm tính, dựa trên khuôn mẫu có sẵn) và chế độ Phân tích chậm (cần nỗ lực ý thức, kiểm tra logic và xác suất). Trong hầu hết các tình huống áp lực hoặc mệt mỏi, chế độ Phản xạ nhanh tự động chiếm quyền điều khiển và dễ đẩy ta rơi vào năm cái bẫy phổ biến nhất.',
          'Bẫy thứ nhất là Thiên kiến xác nhận: bạn vô thức chỉ tìm đọc thông tin chứng minh mình đúng. Bẫy thứ hai là Chi phí chìm (Sunk Cost Fallacy): tiếp tục đổ thêm tiền bạc, thời gian vào một dự án hay mối quan hệ đã hỏng chỉ vì tiếc công sức đã bỏ ra trong quá khứ — dù quyết định khôn ngoan chỉ nên dựa trên giá trị tương lai. Bẫy thứ ba là Hiệu ứng mỏ neo: con số đầu tiên bạn nghe thấy (như giá niêm yết ban đầu) âm thầm neo chặt đánh giá của bạn dù con số đó hoàn toàn vô lý. Bẫy thứ tư là Ác cảm mất mát khiến ta sợ rủi ro hợp lý trong sự nghiệp nhưng lại liều lĩnh gỡ gạc khi đang thua lỗ. Và bẫy thứ năm là Thiên kiến sẵn có: đánh giá xác suất một sự việc dựa trên độ dễ nhớ của nó trên truyền thông thay vì thống kê thực tế. Chỉ cần tạo một danh sách kiểm tra 5 câu hỏi trước mỗi quyết định lớn, bạn đã tránh được phần lớn những sai lầm đắt giá nhất đời người.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 3. KINH DOANH (BUSINESS)
  // ==========================================================================
  {
    id: 'curated-art-of-war',
    title: 'Binh Pháp Tôn Tử — Tư Duy Chiến Lược Kinh Doanh',
    subtitle: '13 thiên chiến lược định vị, cạnh tranh & thắng bằng thế trận',
    author: 'Tôn Tử (Sun Tzu)',
    year: 'TK 5 TCN',
    language: 'vi',
    category: 'business',
    source: 'curated',
    coverAccent: '#dc2626',
    gutenbergId: 132,
    enWikisourceTitle: 'The Art of War (Sun)',
    librivoxQuery: 'Art of War Sun Tzu',
    archiveAudioId: 'art_of_war_librivox',
    summaryVi:
      'Kiệt tác chiến lược ứng dụng trực tiếp vào quản trị và cạnh tranh doanh nghiệp: thắng từ khâu chuẩn bị và định vị, tránh đối đầu đốt tiền vô ích, biết mình biết đối thủ và linh hoạt như dòng nước.',
    keyTakeawaysVi: [
      'Thắng trước rồi mới ra trận: phân tích đủ 5 trụ cột Đạo – Thiên – Địa – Tướng – Pháp trước khi bỏ vốn mở rộng.',
      'Thượng sách là thắng mà không cần giao chiến trực diện: chọn thị trường ngách và lợi thế khác biệt thay vì chiến tranh giảm giá.',
      'Nguyên lý Hư Thực: tập trung toàn lực vào đúng một điểm đột phá nơi đối thủ lớn đang bỏ ngỏ.',
    ],
    chapters: [
      {
        id: 'biz-aow-1',
        title: 'Chương 1: Năm Trụ Cột Của Một Mô Hình Kinh Doanh Bất Bại',
        paragraphs: [
          'Tôn Tử mở đầu bộ binh pháp bằng lời nhắc sống còn cho mọi người làm kinh doanh: tuyệt đối không bước vào cuộc cạnh tranh bằng cảm tính. Trước khi tung sản phẩm hay mở rộng quy mô, cần soi chiếu kỹ lưỡng năm trụ cột nền tảng. Đạo là sứ mệnh và sự đồng lòng nội bộ — doanh nghiệp có đội ngũ tin vào giá trị sản phẩm tạo ra cho khách hàng luôn có sức bền gấp nhiều lần nơi chỉ gắn kết bằng tiền lương ngắn hạn. Thiên là xu hướng vĩ mô, làn sóng công nghệ và thời điểm thị trường chín muồi. Địa là địa hình cạnh tranh: cấu trúc ngành, biên lợi nhuận, kênh phân phối và rào cản bảo vệ.',
          'Tướng là năng lực lãnh đạo kết hợp đủ năm phẩm chất: Trí (tầm nhìn và dữ liệu sáng suốt), Tín (nhất quán lời nói với hành động), Nhân (thấu hiểu nhân sự và khách hàng), Dũng (dám ra quyết định khó khăn đúng lúc) và Nghiêm (tiêu chuẩn chất lượng và kỷ luật thực thi rõ ràng). Cuối cùng, Pháp là hệ thống vận hành, kiểm soát dòng tiền, phân quyền và đo lường KPI. Người chiến thắng luôn tính xong thế trận trong phòng họp trước khi chi đồng vốn đầu tiên.',
        ],
      },
      {
        id: 'biz-aow-2',
        title: 'Chương 2: Mưu Công, Hư Thực & Chiến Lược Bất Đối Xứng Của Doanh Nghiệp Nhỏ',
        paragraphs: [
          'Trong kinh doanh, cạnh tranh đối đầu trực diện kiểu giảm giá phá thị trường luôn khiến cả hai bên chảy máu lợi nhuận. Tôn Tử khẳng định thượng sách cao nhất là phá vỡ thế cạnh tranh của đối thủ ngay từ khâu định vị — tạo ra mô hình sản phẩm, trải nghiệm dịch vụ hoặc phân khúc khách hàng khác biệt hẳn khiến lợi thế cũ của đối thủ không còn phát huy tác dụng.',
          'Đây cũng là bí quyết giúp các startup nhỏ đánh bại những tập đoàn cồng kềnh nhờ nguyên lý "Hư Thực": tránh chỗ mạnh nhất của người khổng lồ, dồn toàn bộ tinh hoa nguồn lực vào đúng điểm yếu hoặc nhu cầu đang bị bỏ quên của khách hàng. Giống như dòng nước uyển chuyển luôn tìm khe hở để chảy qua và biến hóa hình dạng theo địa hình, doanh nghiệp biết giữ tốc độ thử nghiệm nhanh, lắng nghe phản hồi thực tế và xoay trục linh hoạt theo biến động thị trường sẽ luôn nắm thế chủ động.',
        ],
      },
    ],
  },
  {
    id: 'curated-the-prince',
    title: 'Quân Vương — Lãnh Đạo Thực Chiến & Quản Trị Tổ Chức',
    subtitle: 'Tự chủ năng lực lõi, chế ngự khủng hoảng & nghệ thuật dùng người',
    author: 'Niccolò Machiavelli',
    year: '1532',
    language: 'vi',
    category: 'business',
    source: 'curated',
    coverAccent: '#be123c',
    gutenbergId: 1232,
    enWikisourceTitle: 'The Prince (Machiavelli)',
    librivoxQuery: 'The Prince Machiavelli',
    archiveAudioId: 'the_prince_librivox',
    summaryVi:
      'Góc nhìn sắc lạnh, không tô hồng về bản chất lãnh đạo và vận hành tổ chức: nhìn thẳng vào sự thật, xây dựng năng lực tự chủ không lệ thuộc, phòng ngừa rủi ro từ lúc thuận lợi và tạo văn hóa nói thẳng.',
    keyTakeawaysVi: [
      'Lãnh đạo bằng thực tế khách quan thay vì ảo tưởng — nhận diện sớm vấn đề khi nó còn nhỏ thì dễ chữa, để lớn thành khủng hoảng sẽ vô phương cứu chữa.',
      'Không bao giờ lệ thuộc hoàn toàn vào lực lượng đánh thuê hay một kênh phân phối duy nhất — hãy tự làm chủ năng lực cốt lõi.',
      'Tránh xa kẻ nịnh hót: xây dựng vòng cố vấn dám nói sự thật mất lòng nhưng giữ nguyên tắc chịu trách nhiệm quyết định cuối cùng.',
    ],
    chapters: [
      {
        id: 'biz-pr-1',
        title: 'Chương 1: Tự Chủ Năng Lực Lõi & Đắp Đê Trước Khi Mùa Lũ Tới',
        paragraphs: [
          'Một trong những bài học quản trị sắc bén nhất Machiavelli để lại cho giới doanh nhân là lời cảnh báo về "quân đánh thuê". Nếu một doanh nghiệp giao phó toàn bộ công nghệ lõi, tệp khách hàng hay kênh bán hàng duy nhất vào tay bên thứ ba mà không tự xây dựng nền móng độc lập của riêng mình, doanh nghiệp đó thực chất đang xây lâu đài trên cát: khi làm ăn phát đạt đối tác sẽ tăng chiết khấu rút cạn biên lợi nhuận, còn khi thị trường khó khăn họ sẽ rời đi đầu tiên.',
          'Machiavelli cũng ví biến động thị trường (Fortuna) như dòng sông dữ: khi cơn lũ khủng hoảng đã ập xuống thì không nỗ lực chắp vá tức thời nào ngăn nổi. Nhà quản trị bản lĩnh (Virtù) tận dụng chính những năm tháng thuận lợi nhất để đắp đê — tích lũy quỹ dự phòng tiền mặt, chuẩn hóa quy trình, đa dạng hóa nguồn thu và đào tạo đội ngũ kế cận. Khi sóng gió ập tới toàn ngành, doanh nghiệp có sự chuẩn bị sẵn không chỉ sống sót mà còn bứt phá chiếm lĩnh thị phần.',
        ],
      },
      {
        id: 'biz-pr-2',
        title: 'Chương 2: Dụng Nhân, Chống Bệnh Nịnh Hót & Quyết Đoán Đúng Lúc',
        paragraphs: [
          'Machiavelli viết một câu khiến mọi CEO phải suy ngẫm: cách nhanh nhất để đánh giá trí tuệ của một nhà lãnh đạo là nhìn vào chất lượng những người ông ta chọn làm cận thần. Nếu cộng sự của bạn có năng lực độc lập và trung thực, bạn là nhà lãnh đạo khôn ngoan vì bạn biết nhận ra người tài và giữ được họ; ngược lại, nếu xung quanh bạn chỉ toàn những người đồng ý mọi thứ bạn nói, tổ chức đang mất đi toàn bộ hệ thống cảnh báo sớm.',
          'Muốn nghe được sự thật mà không rơi vào hỗn loạn vô kỷ luật, hãy thiết lập cơ chế rõ ràng: khuyến khích đội ngũ tinh hoa phản biện thẳng thắn bằng dữ liệu khi đang thảo luận phương án, tuyệt đối không trừng phạt người báo tin xấu sớm; nhưng một khi đã cân nhắc đủ góc nhìn và chốt quyết định, toàn bộ tổ chức phải đồng lòng thực thi dứt khoát và đo lường kết quả minh bạch.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 4. BÁN HÀNG (SALES)
  // ==========================================================================
  {
    id: 'curated-public-speaking-sales',
    title: 'Nghệ Thuật Thuyết Trình & Giao Tiếp Bán Hàng',
    subtitle: 'Vượt qua rụt rè, làm chủ giọng nói & thuyết phục bằng niềm tin thật',
    author: 'Dale Carnegie & J. Berg Esenwein',
    year: '1915',
    language: 'vi',
    category: 'sales',
    source: 'curated',
    coverAccent: '#ea580c',
    gutenbergId: 16317,
    enWikisourceTitle: 'The Art of Public Speaking',
    librivoxQuery: 'The Art of Public Speaking Dale Carnegie',
    archiveAudioId: 'art_of_public_speaking_librivox',
    summaryVi:
      'Kinh điển của Dale Carnegie về nghệ thuật thuyết phục trực diện: cách truyền năng lượng tự tin qua giọng nói, đặt trọng tâm vào lợi ích người nghe, kể chuyện sống động và chạm vào cảm xúc ra quyết định.',
    keyTakeawaysVi: [
      'Người bán hàng xuất sắc không cố "chào hàng" bằng kịch bản thuộc lòng — họ nói bằng sự hiểu biết sâu gấp 3 lần và mong muốn giải quyết thật sự vấn đề của khách.',
      'Sức mạnh của khoảng lặng 2 giây, nhấn trọng âm đúng từ khóa giá trị và biến đổi nhịp điệu giọng nói để giữ trọn sự chú ý.',
      'Kể một câu chuyện khách hàng cụ thể có bối cảnh và kết quả đo được thuyết phục gấp 10 lần bản liệt kê thông số kỹ thuật khô khan.',
    ],
    chapters: [
      {
        id: 'sales-dc-1',
        title: 'Chương 1: Tâm Thế Người Thuyết Phục — Chuyển Trọng Tâm Sang Khách Hàng',
        paragraphs: [
          'Điều khiến nhiều người bán hàng mới vào nghề cảm thấy gượng gạo, ngại gọi điện hay lúng túng khi gặp khách hàng lớn là vì họ đang tập trung hoàn toàn vào bản thân mình: sợ bị từ chối, sợ nói sai, lo lắng về doanh số tháng này. Dale Carnegie chỉ ra một bước chuyển tâm thế cực kỳ giải phóng: ngay khoảnh khắc bạn ngừng nghĩ về việc "làm sao để bán được món này" mà chuyển sang "làm sao để hiểu đúng vấn đề của người đối diện và giúp họ đạt kết quả tốt hơn", nỗi sợ tự nhiên tan biến và sự chân thành của bạn trở thành sức hút mạnh nhất.',
          'Sự tự tin trong giao tiếp bán hàng không đến từ lời tự động viên sáo rỗng trước gương, mà đến từ sự chuẩn bị kỹ lưỡng đến mức nhuần nhuyễn: nắm chắc sản phẩm của mình, hiểu rõ ngành nghề của khách hàng, dự đoán trước năm băn khoăn lớn nhất họ sẽ hỏi và có sẵn ví dụ thực tế chứng minh. Khi bạn bước vào cuộc trò chuyện với tư cách một chuyên gia tư vấn mang giải pháp chứ không phải người đi xin đơn hàng, vị thế đàm phán của bạn lập tức ngang hàng và được tôn trọng.',
        ],
      },
      {
        id: 'sales-dc-2',
        title: 'Chương 2: Giọng Nói, Câu Chuyện & Nghệ Thuật Dẫn Dắt Cuộc Hội Thoại',
        paragraphs: [
          'Trong bán hàng qua điện thoại, họp trực tuyến hay gặp mặt trực tiếp, cách bạn nói chiếm trọng số không kém gì nội dung bạn nói. Một bài giới thiệu đọc nhanh, đều đều không ngắt nghỉ khiến khách hàng bật ngay chế độ phòng thủ vì cảm nhận mùi "tiếp thị công nghiệp". Carnegie hướng dẫn nghệ thuật kiểm soát giọng nói cực kỳ thực dụng: nói với tốc độ điềm tĩnh, hạ giọng nhấn mạnh vào những con số lợi ích cốt lõi, và đặc biệt là biết dừng lại hai giây sau khi đặt một câu hỏi sâu để khách hàng có không gian suy nghĩ và chia sẻ nỗi đau thật của họ.',
          'Thay vì liệt kê mười tính năng sản phẩm mà khách hàng không nhớ nổi, hãy biến giải pháp thành một câu chuyện cụ thể gồm ba phần: tình huống khó khăn trước đây của một khách hàng tương tự, bước thay đổi cốt lõi khi áp dụng giải pháp, và kết quả đo lường được sau ba mươi đến chín mươi ngày. Bộ não con người ghi nhớ câu chuyện và hình ảnh sống động dễ dàng hơn rất nhiều so với bảng tính năng khô cứng.',
        ],
      },
    ],
  },
  {
    id: 'curated-consultative-sales',
    title: 'Bán Hàng Tư Vấn & Tâm Lý Chốt Giao Dịch Thực Chiến',
    subtitle: 'Quy trình đặt câu hỏi khám phá, định khung giá trị & xử lý từ chối',
    author: 'Tổng Hợp Kinh Điển Sales Hiện Đại',
    year: 'Thực chiến',
    language: 'vi',
    category: 'sales',
    source: 'curated',
    coverAccent: '#d97706',
    summaryVi:
      'Cẩm nang bán hàng B2B và B2C giá trị cao: chuyển từ ép chốt sang tư vấn giải quyết bài toán kinh doanh, lắng nghe chủ động 70/30, chứng minh ROI trước khi báo giá và hóa giải mọi lời từ chối về giá.',
    keyTakeawaysVi: [
      'Quy tắc 70/30: trong giai đoạn khám phá nhu cầu, hãy để khách hàng nói 70% thời lượng thông qua các câu hỏi mở về hiện trạng, điểm nghẽn và chi phí của việc không hành động.',
      'Bác sĩ giỏi luôn khám bệnh kỹ rồi mới kê đơn: báo giá trước khi khách hàng tự nhận ra độ cấp bách của vấn đề sẽ luôn bị chê đắt.',
      'Xử lý từ chối "Giá cao quá" bằng cách đồng cảm, làm rõ tiêu chí so sánh và quy đổi chi phí sang giá trị hoàn vốn dài hạn.',
    ],
    chapters: [
      {
        id: 'sales-pro-1',
        title: 'Chương 1: Khám Phá Nỗi Đau Thật Bằng Hệ Thống 4 Tầng Câu Hỏi',
        paragraphs: [
          'Sai lầm kinh điển nhất của người bán hàng trung bình là vừa ngồi xuống đã mở slide thuyết trình thao thao bất tuyệt suốt ba mươi phút về công ty mình tuyệt vời ra sao. Khách hàng thực chất không quan tâm đến công ty bạn — họ chỉ quan tâm vấn đề đau đầu nhất của chính họ có được giải quyết an toàn và hiệu quả hay không. Bán hàng tư vấn đỉnh cao vận hành như một bác sĩ chuyên khoa: tuyệt đối không kê đơn trước khi chẩn đoán thật kỹ.',
          'Bốn tầng câu hỏi giúp bạn mở khóa nhu cầu thực sự của khách hàng gồm: Câu hỏi Bối cảnh (hiện tại anh/chị đang vận hành quy trình này như thế nào?), Câu hỏi Vấn đề (khâu nào đang tốn nhiều thời gian, chi phí hoặc gây lỗi nhất?), Câu hỏi Hệ quả (nếu điểm nghẽn này tiếp tục kéo dài thêm sáu tháng nữa, nó sẽ ảnh hưởng thế nào đến doanh thu và đội ngũ?), và Câu hỏi Giá trị mong muốn (nếu giải quyết triệt để được khâu này, kết quả lý tưởng nhất anh/chị muốn thấy là gì?). Chính lúc khách hàng tự nói ra cái giá đắt đỏ của việc giữ nguyên hiện trạng, họ sẽ tự thuyết phục bản thân rằng cần phải đầu tư giải pháp ngay.',
        ],
      },
      {
        id: 'sales-pro-2',
        title: 'Chương 2: Định Khung Giá Trị, Xử Lý Từ Chối & Xây Dựng Khách Hàng Trọn Đời',
        paragraphs: [
          'Lời từ chối "đắt quá" hoặc "để tôi suy nghĩ thêm" hiếm khi là dấu chấm hết; phần lớn trường hợp nó đơn giản có nghĩa là khách hàng chưa thấy giá trị nhận được lớn hơn rõ rệt so với số tiền bỏ ra, hoặc họ vẫn còn một nỗi lo rủi ro chưa được tháo gỡ. Thay vì vội vàng giảm giá — hành động làm mất ngay uy tín và biến sản phẩm thành hàng chợ — hãy bình tĩnh thực hiện ba bước: Đồng cảm (ghi nhận ngân sách là yếu tố rất quan trọng), Cô lập nguyên nhân (hỏi nhẹ nhàng xem ngoài ngân sách còn yếu tố nào về kỹ thuật hay tiến độ khiến anh/chị băn khoăn không?), và Định khung lại theo giá trị hoàn vốn (so sánh chi phí đầu tư với khoản tiết kiệm hoặc doanh thu tăng thêm mỗi tháng).',
          'Cuối cùng, hợp đồng ký xong không phải là kết thúc quá trình bán hàng mà mới là khởi đầu của mối quan hệ giá trị nhất. Chi phí tìm một khách hàng mới luôn cao gấp năm đến bảy lần chi phí giữ chân và mở rộng doanh thu từ khách hàng cũ hài lòng. Chủ động theo sát kết quả sử dụng của khách sau khi bàn giao, gửi thêm tài liệu hữu ích và hỗ trợ nhanh khi có trục trặc sẽ biến khách hàng thành người giới thiệu nhiệt thành nhất cho bạn.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 5. MARKETING
  // ==========================================================================
  {
    id: 'curated-scientific-advertising',
    title: 'Quảng Cáo Khoa Học (Scientific Advertising)',
    subtitle: 'Kinh thánh của Copywriting, đo lường A/B & Marketing tạo doanh số',
    author: 'Claude C. Hopkins',
    year: '1923',
    language: 'vi',
    category: 'marketing',
    source: 'curated',
    coverAccent: '#e11d48',
    enWikisourceTitle: 'Scientific Advertising',
    librivoxQuery: 'Scientific Advertising Claude Hopkins',
    archiveAudioId: 'scientific_advertising_1610_librivox',
    summaryVi:
      'Cuốn sách kinh điển mà David Ogilvy từng tuyên bố không ai nên làm quảng cáo nếu chưa đọc ít nhất bảy lần: mọi đồng chi cho marketing phải được đo lường bằng thực nghiệm khoa học, tập trung bán hàng bằng sự cụ thể và lợi ích thật.',
    keyTakeawaysVi: [
      'Quảng cáo là bán hàng trên diện rộng — mục tiêu duy nhất của nó không phải để được khen hay hay hài hước, mà là tạo ra hành động mua hàng đo đếm được.',
      'Tiêu đề quyết định 80% hiệu quả: hãy chọn lọc đúng đối tượng khách hàng mục tiêu ngay từ dòng tiêu đề bằng lợi ích cụ thể nhất.',
      'Sự cụ thể đánh bại lời khen chung chung: nói "tinh khiết 99,94% và tiệt trùng bằng hơi nước 120 độ" thuyết phục gấp nhiều lần câu "chất lượng hàng đầu thế giới".',
      'Luôn thử nghiệm ngân sách nhỏ (A/B Testing) trước khi đổ tiền lớn — hãy để dữ liệu khách hàng bỏ phiếu thay vì tranh cãi bằng cảm tính trong phòng họp.',
    ],
    chapters: [
      {
        id: 'mkt-hop-1',
        title: 'Chương 1: Marketing Là Khoa Học Thực Nghiệm — Đo Lường Trước Khi Mở Rộng',
        paragraphs: [
          'Hơn một trăm năm trước khi Facebook Ads hay Google Analytics xuất hiện, Claude Hopkins đã khai sinh toàn bộ tư duy Performance Marketing hiện đại. Ông nhìn thấy vô số doanh nghiệp đốt sạch ngân sách vào những mẫu quảng cáo bóng bẩy chỉ để làm đẹp lòng giám đốc mà không hề biết chiến dịch đó mang về được bao nhiêu khách hàng thật. Hopkins khẳng định: quảng cáo tốt là một ngành khoa học chính xác dựa trên các định luật tâm lý đã được kiểm chứng, và quy tắc vàng số một là không bao giờ đoán mò khi bạn có thể đo lường bằng thử nghiệm nhỏ.',
          'Trước khi tung chiến dịch lớn trên toàn quốc, Hopkins luôn chạy thử ba đến năm phiên bản thông điệp, tiêu đề và ưu đãi khác nhau trên những nhóm khách hàng nhỏ với mã theo dõi riêng biệt. Phiên bản nào mang lại chi phí trên mỗi khách hàng thấp nhất và tỷ lệ chuyển đổi cao nhất sẽ được giữ lại và tối ưu tiếp, còn những ý tưởng nghe rất thông minh nhưng không bán được hàng bị loại bỏ không thương tiếc. Trong thế giới marketing số ngày nay, nguyên lý A/B testing này vẫn là vũ khí sắc bén nhất giúp doanh nghiệp nhỏ vượt mặt đối thủ có ngân sách lớn gấp mười lần.',
        ],
      },
      {
        id: 'mkt-hop-2',
        title: 'Chương 2: Nghệ Thuật Viết Tiêu Đề, Sức Mạnh Của Sự Cụ Thể & Lời Chào Hàng Không Rủi Ro',
        paragraphs: [
          'Người tiêu dùng lướt qua hàng trăm thông điệp mỗi ngày với sự chú ý cực kỳ khan hiếm. Nhiệm vụ của dòng tiêu đề không phải là tỏ ra bí ẩn hay chơi chữ khó hiểu, mà là giơ cao tấm biển gọi đúng những người đang có vấn đề cần giải quyết. Hãy nói thẳng vào điều khách hàng khao khát nhận được hoặc nỗi phiền toái họ muốn chấm dứt. Khi viết nội dung, hãy tưởng tượng bạn đang trò chuyện trực tiếp với một người duy nhất ngồi trước mặt thay vì phát biểu trước sân vận động.',
          'Một trong những phát hiện thiên tài nhất của Hopkins là sức mạnh của "sự cụ thể và câu chuyện quy trình". Khi nhận tư vấn cho một hãng bia đang đứng thứ năm thị trường, các đối thủ đều quảng cáo sáo rỗng rằng bia của họ "tinh khiết". Hopkins đi tham quan nhà máy, thấy nguồn nước giếng khoan sâu bốn nghìn feet, phòng lên men lọc không khí vô trùng và chai thủy tinh được rửa bằng hơi nước nóng bốn lần liên tiếp. Ông đưa toàn bộ chi tiết thật đó lên quảng cáo dù đối thủ cũng làm quy trình tương tự — và chỉ trong vài tháng, thương hiệu đó vọt lên dẫn đầu thị trường vì là người đầu tiên kể ra bằng chứng cụ thể tạo niềm tin tuyệt đối.',
        ],
      },
    ],
  },
  {
    id: 'curated-brand-positioning',
    title: 'Định Vị Thương Hiệu & Phễu Nội Dung Lan Truyền',
    subtitle: 'Chiếm lĩnh một từ khóa duy nhất trong tâm trí khách hàng & tăng trưởng hữu cơ',
    author: 'Tinh Hoa Marketing Chiến Lược',
    year: 'Hiện đại',
    language: 'vi',
    category: 'marketing',
    source: 'curated',
    coverAccent: '#db2777',
    summaryVi:
      'Chiến lược xây dựng thương hiệu bền vững trong thời đại quá tải thông tin: làm sao để khách hàng nhớ ngay đến bạn khi phát sinh nhu cầu, thiết kế phễu nội dung giáo dục thị trường và tạo động lực truyền miệng tự nhiên.',
    keyTakeawaysVi: [
      'Chiến trường thực sự của Marketing không nằm trên kệ hàng mà nằm trong tâm trí khách hàng — nơi mỗi ngành hàng chỉ nhớ tối đa 2 đến 3 thương hiệu đầu bảng.',
      'Thay vì cố làm tốt hơn đối thủ lớn ở cùng một cuộc chơi, hãy tạo ra một phân khúc mới nơi bạn là số một duy nhất.',
      'Phễu nội dung 3 tầng (Thu hút giá trị – Xây dựng niềm tin chuyên gia – Chuyển đổi tự nhiên) giúp giảm phụ thuộc vào tiền quảng cáo trả phí.',
    ],
    chapters: [
      {
        id: 'mkt-pos-1',
        title: 'Chương 1: Cuộc Chiến Trong Tâm Trí & Quy Luật Khác Biệt Hóa',
        paragraphs: [
          'Mỗi ngày não bộ con người tiếp xúc với hàng nghìn thông điệp thương mại và tự động bật cơ chế lọc bỏ hầu hết những gì mờ nhạt. Vì thế, cái chết chậm của một thương hiệu nằm ở việc cố gắng làm hài lòng tất cả mọi người: sản phẩm vừa muốn rẻ, vừa muốn sang, vừa cho sinh viên lại vừa cho doanh nhân. Kết quả là không một nhóm khách hàng nào cảm thấy thương hiệu đó sinh ra dành riêng cho mình.',
          'Định vị sắc bén bắt đầu từ sự dũng cảm dám "hy sinh" những phân khúc không cốt lõi để sở hữu trọn vẹn một vị trí rõ ràng trong tâm trí khách hàng: Volvo gắn liền với "An toàn", FedEx gắn liền với "Giao qua đêm đúng hẹn". Nếu bạn không thể trở thành người đầu tiên trong một danh mục rộng đã bị thống trị, hãy thu hẹp và tạo ra một danh mục ngách mới nơi bạn là chuyên gia số một — một khi đã thống trị ngách đó và tạo ra cộng đồng trung thành, bạn có đủ uy tín và dòng tiền để mở rộng dần ra thị trường lớn.',
        ],
      },
      {
        id: 'mkt-pos-2',
        title: 'Chương 2: Thiết Kế Phễu Nội Dung & Động Cơ Truyền Miệng Tự Nhiên',
        paragraphs: [
          'Marketing bền vững nhất là khi khách hàng tự tìm đến bạn nhờ những giá trị miễn phí bạn đã hào phóng chia sẻ trước khi họ rút ví. Một phễu nội dung bài bản gồm ba tầng phối hợp chặt chẽ: tầng Đầu phễu chia sẻ kiến thức ngắn gọn, dễ hiểu, giải quyết ngay những câu hỏi phổ biến nhất để thu hút đúng tệp người quan tâm; tầng Giữa phễu đi sâu vào nghiên cứu tình huống, phân tích so sánh minh bạch và hướng dẫn chi tiết để khẳng định vị thế chuyên gia đáng tin cậy; và tầng Cuối phễu đưa ra sản phẩm cốt lõi, đánh giá từ người dùng thật cùng cam kết bảo vệ rủi ro rõ ràng.',
          'Cuối cùng, không có ngân sách truyền thông nào mạnh bằng lời khuyên chân thành từ một người bạn thân. Muốn kích hoạt hiệu ứng truyền miệng (Word-of-Mouth), sản phẩm của bạn phải có ít nhất một "điểm chạm vượt kỳ vọng" đủ đáng nhớ để người dùng muốn kể lại cho người khác, đồng thời mang lại giá trị xã hội khiến người chia sẻ cảm thấy mình tinh tế và hữu ích khi giới thiệu thương hiệu của bạn.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 6. SELF-HELP
  // ==========================================================================
  {
    id: 'curated-meditations',
    title: 'Suy Tưởng (Meditations) — Khắc Kỷ & Rèn Tâm Vững Vàng',
    subtitle: 'Nhật ký rèn kỷ luật nội tâm & biến nghịch cảnh thành sức mạnh',
    author: 'Marcus Aurelius',
    year: '180 SCN',
    language: 'vi',
    category: 'selfhelp',
    source: 'curated',
    coverAccent: '#4f46e5',
    gutenbergId: 2680,
    enWikisourceTitle: 'The Thoughts of the Emperor Marcus Aurelius Antoninus',
    librivoxQuery: 'Meditations Marcus Aurelius',
    archiveAudioId: 'meditations_0708_librivox',
    summaryVi:
      'Tác phẩm nền tảng của Chủ nghĩa Khắc Kỷ: rèn khả năng giữ tâm trí bình tĩnh giữa áp lực cực đại, chỉ tập trung vào điều nằm trong quyền kiểm soát và biến mọi chướng ngại thành nhiên liệu trưởng thành.',
    keyTakeawaysVi: [
      'Bạn có quyền kiểm soát tâm trí mình, không phải các biến cố bên ngoài — nhận ra ranh giới này là nguồn gốc của sức mạnh bình an.',
      'Chướng ngại không chặn đường: chính chướng ngại trở thành con đường mới để rèn năng lực vượt trội.',
      'Cắt bỏ mọi hành động và suy nghĩ thừa thãi để sống sâu sắc và tập trung trọn vẹn vào điều thiết yếu.',
    ],
    chapters: [
      {
        id: 'sh-med-1',
        title: 'Chương 1: Thành Trì Nội Tâm & Quy Tắc Phân Đôi Kiểm Soát',
        paragraphs: [
          'Khi Marcus Aurelius viết những dòng nhật ký này trong lều chỉ huy giữa mùa đông khắc nghiệt, ông đang gánh trên vai cả Đế chế La Mã với dịch bệnh, chiến tranh biên giới và sự phản bội. Ông viết không phải để dạy đời ai mà để tự rèn chính mình mỗi sáng. Nguyên lý cốt lõi xuyên suốt toàn bộ tác phẩm nằm gọn trong một nhận thức sắc bén: bạn có toàn quyền với suy nghĩ, thái độ và hành động của bản thân, nhưng không hề kiểm soát được thời tiết, thị trường hay phản ứng của người khác.',
          'Con người hiện đại kiệt sức phần lớn vì tiêu hao năng lượng tinh thần vào những thứ nằm ngoài tầm tay. Bài tập Khắc Kỷ hiệu quả nhất là tách rời "sự kiện khách quan" khỏi "câu chuyện cảm xúc" bộ não tự thêu dệt. Sự kiện khách quan là một dự án bị từ chối hoặc gặp lỗi; câu chuyện tự thêu dệt là mình thất bại và mọi thứ sụp đổ. Chính lớp phán xét thứ hai mới sinh ra lo âu. Hãy mô tả vấn đề bằng ngôn ngữ sự thật lạnh lùng như nhà khoa học, sau đó dồn 100% sức lực vào bước hành động nhỏ tiếp theo nằm trong tay bạn.',
        ],
      },
      {
        id: 'sh-med-2',
        title: 'Chương 2: Chướng Ngại Là Con Đường & Nghệ Thuật Cắt Bỏ Điều Thừa Thãi',
        paragraphs: [
          'Marcus viết rằng ngọn lửa nhỏ bị gió thổi tắt, nhưng đám cháy lớn hút chính cơn gió đó để bùng lên mạnh mẽ hơn. Tâm trí biết thích nghi biến mọi vật cản thành chất liệu để tiến lên: chướng ngại đối với hành động thúc đẩy hành động, và thứ chắn ngang con đường sẽ trở thành chính con đường. Khi đối mặt nghịch cảnh, hãy hỏi xem khó khăn này đang phơi bày kỹ năng nào mình cần nâng cấp và cơ hội ẩn nào mà người bỏ cuộc sẽ không bao giờ thấy.',
          'Đồng thời, ý thức về thời gian hữu hạn nhắc ta sống tối giản và sắc bén hơn: phần lớn những cuộc tranh cãi vô bổ, thói quen so sánh bản thân hay việc lướt mạng vô định đều không hề cần thiết. Đừng lãng phí thêm thời gian bàn luận thế nào là một người kỷ luật hay xuất sắc — hãy trở thành người đó ngay bằng việc ngồi xuống hoàn thành trọn vẹn việc quan trọng nhất trước mắt.',
        ],
      },
    ],
  },
  {
    id: 'curated-24-hours',
    title: 'Làm Chủ 24 Giờ Mỗi Ngày & Khu Vườn Tâm Trí',
    subtitle: 'Chiến lược 90 phút vàng mỗi ngày, tập trung sâu & xây thói quen bền vững',
    author: 'Arnold Bennett · James Allen',
    year: '1903–1908',
    language: 'vi',
    category: 'selfhelp',
    source: 'curated',
    coverAccent: '#059669',
    gutenbergId: 2274,
    enWikisourceTitle: 'How to Live on 24 Hours a Day',
    librivoxQuery: 'How to Live on 24 Hours a Day',
    archiveAudioId: 'how_to_live_24_hours_0806_librivox',
    summaryVi:
      'Kết hợp hai kiệt tác phát triển bản thân kinh điển: cách người đi làm bận rộn tận dụng 90 phút vàng ngoài giờ hành chính để tự nâng cấp trí tuệ, kết hợp nghệ thuật gieo trồng tư duy và sự bình tĩnh nội tâm.',
    keyTakeawaysVi: [
      'Mỗi sáng thức dậy bạn được nạp đúng 24 giờ mới công bằng như mọi thiên tài — 16 giờ ngoài giờ hành chính mới là quỹ vốn định hình tương lai.',
      'Tránh lập lịch quá sức rồi bỏ cuộc sau 3 ngày: bắt đầu bằng 90 phút tập trung sâu vào 3 buổi tối mỗi tuần và giữ kỷ luật tuyệt đối.',
      'Đọc để suy ngẫm và áp dụng thực tế, không đọc lướt chạy theo số lượng.',
    ],
    chapters: [
      {
        id: 'sh-24h-1',
        title: 'Chương 1: Phép Màu 24 Giờ & Chiến Lược 90 Phút Vàng Không Bỏ Cuộc',
        paragraphs: [
          'Ai cũng biết lập ngân sách cho tiền bạc nhưng rất ít người lập ngân sách cho tài sản quý giá hơn gấp bội là thời gian. Mỗi sáng mở mắt, chiếc ví thời gian của bạn tự động đầy lại đúng 24 giờ nguyên vẹn. Sai lầm của số đông là xem 8 tiếng đi làm kiếm sống là toàn bộ cuộc đời, còn buổi tối chỉ dùng để tiêu thụ giải trí thụ động trong sự uể oải. Kết quả là nhiều năm trôi qua mà năng lực cốt lõi không hề tăng tiến.',
          'Arnold Bennett khuyên rằng đừng đặt kế hoạch anh hùng kiểu dậy 5 giờ sáng học ba tiếng mỗi ngày vì tâm trí giống như cơ bắp lâu ngày chưa tập — quá tải sẽ dẫn tới bỏ cuộc ngay trong tuần đầu. Thay vào đó, hãy cam kết đúng ba buổi tối mỗi tuần, mỗi buổi chín mươi phút tập trung sâu tuyệt đối vào một kỹ năng hoặc một cuốn sách giá trị. Tắt hết thông báo gây nhiễu, ghi chép lại ý chính bằng ngôn ngữ của mình và dành mười lăm phút cuối để suy ngẫm xem áp dụng điều vừa học vào ngày mai như thế nào.',
        ],
      },
      {
        id: 'sh-24h-2',
        title: 'Chương 2: Khu Vườn Tâm Trí & Sức Mạnh Của Một Mục Đích Rõ Ràng',
        paragraphs: [
          'James Allen ví tâm trí con người như một mảnh vườn màu mỡ: dù bạn có chủ ý gieo hạt hay không, đất vẫn sẽ luôn mọc lên một thứ gì đó. Nếu bạn không chủ động gieo vào đó hạt giống của sự tò mò học hỏi, lòng kiên trì và tư duy giải pháp, cỏ dại của sự phàn nàn, trì hoãn và lo âu sẽ tự mọc kín rất nhanh. Mọi hành động bên ngoài đều là bông hoa nảy nở từ những suy nghĩ âm thầm lặp lại bên trong.',
          'Khi bạn gắn tư duy vào một mục đích trung tâm đủ rõ ràng trong từng quý, năng lượng tinh thần lập tức hội tụ như ánh nắng qua kính lúp. Những xao nhãng nhỏ nhặt và lời bàn tán xung quanh tự mất đi sức nặng. Rèn luyện sự tập trung và giữ tâm trí trầm tĩnh mỗi ngày chính là con đường chắc chắn nhất để tạo ra thành tựu bền vững.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 7. CÔNG NGHỆ & KHOA HỌC (TECH & SCIENCE)
  // ==========================================================================
  {
    id: 'curated-relativity',
    title: 'Thuyết Tương Đối Cho Mọi Người (Albert Einstein)',
    subtitle: 'Không–thời gian, tốc độ ánh sáng, E = mc² & tư duy thí nghiệm tưởng tượng',
    author: 'Albert Einstein',
    year: '1916',
    language: 'vi',
    category: 'tech_science',
    source: 'curated',
    coverAccent: '#2563eb',
    gutenbergId: 5001,
    enWikisourceTitle: 'Relativity: The Special and General Theory',
    librivoxQuery: 'Relativity Special and General Theory Einstein',
    archiveAudioId: 'relativity_special_general_1001_librivox',
    summaryVi:
      'Tác phẩm khoa học kinh điển do chính Einstein viết cho đại chúng: lật đổ trực giác thời gian tuyệt đối bằng những thí nghiệm tưởng tượng sắc sảo, giải thích E = mc², không–thời gian cong và ứng dụng thực tế vào vệ tinh GPS.',
    keyTakeawaysVi: [
      'Tốc độ ánh sáng trong chân không là hằng số tuyệt đối trong mọi hệ quy chiếu quán tính.',
      'Thời gian trôi chậm hơn khi chuyển động gần tốc độ ánh sáng hoặc ở gần trường hấp dẫn mạnh — vệ tinh GPS phải hiệu chỉnh 38 micro-giây mỗi ngày theo công thức Einstein.',
      'Hấp dẫn không phải sợi dây vô hình kéo vật thể, mà là độ cong của tấm lưới không–thời gian do khối lượng và năng lượng tạo ra.',
    ],
    chapters: [
      {
        id: 'tech-ein-1',
        title: 'Chương 1: Con Tàu Hỏa, Tia Sét & Cú Đảo Ngược Tư Duy Thời Gian',
        paragraphs: [
          'Suốt hơn hai trăm năm sau Newton, nhân loại tin chắc thời gian là một dòng chảy tuyệt đối giống hệt nhau ở mọi ngóc ngách vũ trụ. Einstein đã làm rung chuyển toàn bộ vật lý hiện đại bằng phương pháp thí nghiệm tưởng tượng cực kỳ trực quan: đặt hai tia sét đánh đồng thời xuống đầu và cuối một đoàn tàu đang chạy nhanh. Người đứng giữa sân ga thấy ánh sáng từ hai tia sét tới mắt cùng lúc nên kết luận chúng đồng thời. Nhưng hành khách ngồi giữa toa tàu đang lao về phía tia sét phía trước sẽ nhận ánh sáng phía trước sớm hơn ánh sáng phía sau.',
          'Vì tốc độ ánh sáng là hằng số bất biến đối với cả hai người quan sát, kết luận logic duy nhất không thể tránh khỏi là: tính đồng thời và tốc độ trôi của thời gian không hề tuyệt đối mà phụ thuộc trực tiếp vào chuyển động. Càng di chuyển nhanh gần tốc độ ánh sáng, đồng hồ càng chạy chậm lại. Tư duy dám đặt câu hỏi lại những giả định "hiển nhiên nhất" chính là tinh thần đỉnh cao của khoa học đột phá.',
        ],
      },
      {
        id: 'tech-ein-2',
        title: 'Chương 2: E = mc², Không–Thời Gian Cong & Công Nghệ GPS Quanh Ta',
        paragraphs: [
          'Từ Thuyết Tương Đối Hẹp, Einstein rút ra hệ thức nổi tiếng E = mc², chứng minh khối lượng thực chất là một dạng năng lượng cực kỳ cô đặc. Sau đó với Thuyết Tương Đối Rộng, ông giải thích lực hấp dẫn thông qua thí nghiệm thang máy rơi tự do: vật chất và năng lượng làm uốn cong cấu trúc không–thời gian xung quanh nó, và các hành tinh hay tia sáng đơn giản đi theo đường ngắn nhất trên bề mặt cong ấy.',
          'Điều thú vị là những phương trình tưởng chừng chỉ dành cho các thiên hà xa xôi lại đang chạy ngay trong chiếc điện thoại bạn cầm trên tay. Hệ thống định vị toàn cầu GPS hoạt động nhờ đo thời gian tín hiệu radio từ các vệ tinh bay trên quỹ đạo; nếu không áp dụng hiệu chỉnh chênh lệch thời gian tổng cộng 38 micro-giây mỗi ngày từ cả Thuyết Tương Đối Hẹp và Rộng, bản đồ định vị sẽ sai lệch hơn mười kilômét chỉ sau một ngày.',
        ],
      },
    ],
  },
  {
    id: 'curated-first-principles-ai',
    title: 'Tư Duy Nguyên Bản, Hệ Thống & Kỷ Nguyên Trí Tuệ Nhân Tạo',
    subtitle: 'First Principles, kiến trúc phần mềm, xác suất & cách AI thay đổi thế giới',
    author: 'Tổng Hợp Khoa Học & Công Nghệ Hiện Đại',
    year: 'Kỷ nguyên AI',
    language: 'vi',
    category: 'tech_science',
    source: 'curated',
    coverAccent: '#0284c7',
    summaryVi:
      'Trang bị bộ công cụ tư duy cốt lõi của các kỹ sư và nhà khoa học công nghệ hàng đầu: tư duy từ nguyên lý gốc (First Principles), tư duy hệ thống & vòng phản hồi, trực giác xác suất Bayes và bản chất hoạt động của các mô hình AI hiện đại.',
    keyTakeawaysVi: [
      'Tư duy Nguyên lý gốc: bóc tách bài toán xuống tới các sự thật vật lý/toán học cơ bản nhất rồi xây giải pháp từ dưới lên thay vì sao chép lối mòn tương tự.',
      'Tư duy Hệ thống: tập trung tìm "điểm nghẽn cổ chai" và các vòng lặp phản hồi (feedback loops) thay vì tối ưu cục bộ từng mảnh rời rạc.',
      'Bản chất AI hiện đại là học phân phối xác suất biểu diễn trên dữ liệu khổng lồ — lợi thế của con người nằm ở đặt câu hỏi sắc bén, kiểm chứng sự thật và thiết kế hệ thống.',
    ],
    chapters: [
      {
        id: 'tech-ai-1',
        title: 'Chương 1: Tư Duy Nguyên Lý Gốc (First Principles) & Tư Duy Hệ Thống',
        paragraphs: [
          'Trong đời sống và công nghệ, phần lớn mọi người giải quyết vấn đề bằng "tư duy tương tự" — nhìn xem người khác đang làm gì rồi cải tiến nhẹ thêm mười phần trăm. Cách làm này an toàn nhưng không bao giờ tạo ra bước nhảy vọt gấp mười lần. Tư duy Nguyên lý gốc — bắt nguồn từ Aristotle và được các nhà vật lý lẫn kỹ sư công nghệ hiện đại áp dụng triệt để — đòi hỏi bạn đập vỡ mọi giả định mặc định xuống tận những sự thật nền tảng không thể rút gọn hơn nữa, rồi tự lắp ráp lời giải mới từ gốc.',
          'Ví dụ kinh điển: thay vì chấp nhận giá bộ pin xe điện cực đắt theo mặt bằng lịch sử, hãy hỏi cấu thành vật lý của pin thực chất gồm những nguyên tố gì (carbon, niken, nhôm, lithium...) và giá nguyên liệu thô trên thị trường hàng hóa là bao nhiêu — bạn lập tức nhận ra chi phí nằm ở quy trình thiết kế và sản xuất chứ không phải giới hạn vật lý. Kết hợp với Tư duy Hệ thống (nhìn rõ đầu vào, độ trễ, điểm nghẽn cổ chai và vòng lặp phản hồi tự khuếch đại), kỹ sư và nhà sáng lập có thể thiết kế những sản phẩm có độ tin cậy và sức mở rộng vượt trội.',
        ],
      },
      {
        id: 'tech-ai-2',
        title: 'Chương 2: Bản Chất Của Học Máy, Mô Hình Ngôn Ngữ Lớn & Lợi Thế Con Người',
        paragraphs: [
          'Lập trình truyền thống yêu cầu con người viết tường minh từng quy tắc "nếu A thì B". Học máy (Machine Learning) đảo ngược quy trình: ta cung cấp dữ liệu mẫu và hàm mục tiêu đánh giá sai số, để thuật toán tối ưu (như Gradient Descent) tự điều chỉnh hàng tỷ tham số trọng số nhằm tìm ra quy luật ẩn trong dữ liệu. Các mô hình ngôn ngữ lớn (LLM) hiện đại dựa trên kiến trúc Transformer và cơ chế tự chú ý (Self-Attention) học cách biểu diễn mối quan hệ ngữ nghĩa cực kỳ tinh vi trong không gian vector nhiều chiều.',
          'Hiểu bản chất xác suất của AI giúp bạn khai thác nó hiệu quả gấp nhiều lần mà không rơi vào hai thái cực sai lầm: tin mù quáng hoặc bài trừ cực đoan. AI cực mạnh ở tổng hợp tri thức rộng, viết mã mẫu, phân tích cấu trúc dữ liệu và thử nghiệm ý tưởng tốc độ cao, nhưng vẫn có thể tạo ra thông tin sai nghe rất hợp lý khi thiếu ngữ cảnh kiểm chứng. Vì vậy, năng lực quý giá nhất trong kỷ nguyên AI là tư duy phản biện, khả năng đặt bài toán chuẩn xác, kiến trúc hệ thống kiểm thử chặt chẽ và sự thấu hiểu sâu sắc nhu cầu thực của con người.',
        ],
      },
    ],
  },

  // ==========================================================================
  // 8. VĨ NHÂN (BIOGRAPHIES / GREAT MINDS)
  // ==========================================================================
  {
    id: 'curated-ben-franklin',
    title: 'Tự Truyện Benjamin Franklin — Đa Tài Từ Hai Bàn Tay Trắng',
    subtitle: 'Hành trình tự học, 13 đức tính vàng & câu lạc bộ tri thức Junto',
    author: 'Benjamin Franklin',
    year: '1791',
    language: 'vi',
    category: 'biographies',
    source: 'curated',
    coverAccent: '#1d4ed8',
    gutenbergId: 20203,
    enWikisourceTitle: 'The Autobiography of Benjamin Franklin',
    librivoxQuery: 'Autobiography of Benjamin Franklin',
    archiveAudioId: 'autobiography_ben_franklin_librivox',
    summaryVi:
      'Chân dung sống động của một trong những bộ óc toàn diện nhất lịch sử: bỏ học năm 10 tuổi nhưng nhờ phương pháp tự học sắc bén, kỷ luật 13 đức tính và tinh thần phụng sự cộng đồng đã trở thành nhà khoa học, doanh nhân và chính khách kiệt xuất.',
    keyTakeawaysVi: [
      'Tự rèn kỹ năng viết đỉnh cao bằng cách tóm tắt bài luận xuất sắc rồi tự viết lại và đối chiếu từng câu với bản gốc.',
      'Hệ thống 13 đức tính: mỗi tuần chỉ tập trung rèn đúng 1 thói quen, chấm điểm cuối ngày và xoay vòng 4 chu kỳ mỗi năm.',
      'Lập câu lạc bộ Junto cùng bạn bè trao đổi sách, ý tưởng kinh doanh và giúp nhau mở rộng cơ hội suốt 40 năm.',
    ],
    chapters: [
      {
        id: 'bio-bf-1',
        title: 'Chương 1: Tự Học Vượt Nghịch Cảnh & Kỹ Thuật Luyện Viết Bậc Thầy',
        paragraphs: [
          'Benjamin Franklin chỉ được học trường chính quy đúng hai năm trước khi phải đi làm phụ việc trong xưởng in để phụ giúp gia đình đông con. Tuy nhiên, ông sở hữu một phẩm chất chung của mọi vĩ nhân: cơn khát tri thức không bao giờ cạn và tinh thần biến mọi hoàn cảnh thành lớp học. Ông tiết kiệm tiền ăn bằng cách chuyển sang chế độ ăn đạm bạc hơn để lấy tiền mua sách, đọc thâu đêm rồi sáng trả lại tiệm sách nguyên vẹn không một vết nhăn.',
          'Nhận ra sức mạnh của tư duy mạch lạc qua ngòi bút, ông tự thiết kế bài tập tái cấu trúc bài luận từ tạp chí The Spectator: đọc kỹ, ghi chú vài từ khóa mỗi câu, cất đi vài ngày rồi tự viết lại hoàn chỉnh và so sánh từng câu với bản gốc để sửa lỗi lập luận. Chính phương pháp tự học chủ động này biến một cậu thợ in vô danh thành cây bút có sức ảnh hưởng hàng đầu châu Mỹ và châu Âu.',
        ],
      },
      {
        id: 'bio-bf-2',
        title: 'Chương 2: Bảng Kỷ Luật 13 Đức Tính, Junto & Di Sản Phụng Sự Cộng Đồng',
        paragraphs: [
          'Thay vì sửa tất cả thói quen xấu cùng lúc rồi nản chí, Franklin kẻ một bảng gồm 13 đức tính cốt lõi — từ Điều độ, Ngăn nắp, Quyết tâm, Chăm chỉ đến Chân thành, Bình thản và Khiêm tốn. Mỗi tuần ông tập trung toàn lực vào duy nhất một đức tính và chấm điểm cuối ngày. Song song đó, ông sáng lập nhóm Junto gồm những người bạn trẻ đủ ngành nghề gặp nhau mỗi tối thứ Sáu để chia sẻ kiến thức, cho nhau mượn sách và khởi xướng hàng loạt dự án công ích như thư viện công cộng đầu tiên, đội cứu hỏa, bệnh viện và trường đại học.',
          'Một điểm sáng đáng ngưỡng mộ khác ở Franklin là khi phát minh ra chiếc bếp sưởi tiết kiệm củi và cột thu lôi cứu sống vô số người, ông từ chối đăng ký bằng sáng chế độc quyền để mọi người dân đều được dùng miễn phí. Ông tin rằng chúng ta được hưởng rất nhiều thành quả từ phát minh của người đi trước, nên việc trao lại tri thức miễn phí cho xã hội là niềm hạnh phúc lớn nhất của một đời người.',
        ],
      },
    ],
  },
  {
    id: 'curated-vn-great-minds',
    title: 'Trần Quốc Tuấn & Nguyễn Trãi — Tầm Nhìn & Bản Lĩnh Vĩ Nhân Việt',
    subtitle: 'Nghệ thuật dụng nhân, tư tưởng nhân nghĩa lấy dân làm gốc & bản lĩnh vượt thời đại',
    author: 'Tinh Hoa Lịch Sử Việt Nam',
    year: 'TK 13–15',
    language: 'vi',
    category: 'biographies',
    source: 'curated',
    coverAccent: '#b45309',
    wikisourceTitle: 'Bình Ngô đại cáo',
    summaryVi:
      'Khắc họa chân dung và tư tưởng vượt thời đại của hai bậc đại anh hùng – danh nhân văn hóa dân tộc: Hưng Đạo Đại Vương Trần Quốc Tuấn với nghệ thuật đoàn kết toàn dân thắng đế quốc Mông Nguyên, và Ức Trai Nguyễn Trãi với tư tưởng nhân nghĩa khai mở nền thái bình.',
    keyTakeawaysVi: [
      'Trần Quốc Tuấn gạt bỏ hoàn toàn hiềm khích cá nhân vì đại cuộc quốc gia — bài học tối thượng về tầm vóc của người lãnh đạo chân chính.',
      'Di chúc chiến lược vượt thời đại: "Khoan thư sức dân để làm kế sâu rễ bền gốc, đó là thượng sách giữ nước".',
      'Nguyễn Trãi nâng chiến lược lên tầm văn hóa và nhân đạo: "Đem đại nghĩa để thắng hung tàn, lấy chí nhân để thay cường bạo".',
    ],
    chapters: [
      {
        id: 'bio-vn-1',
        title: 'Chương 1: Hưng Đạo Đại Vương Trần Quốc Tuấn — Gạt Hiềm Khích Vì Đại Nghĩa',
        paragraphs: [
          'Tầm vóc của một vĩ nhân không chỉ thể hiện ở những chiến thắng lẫy lừng trên chiến trường, mà bộc lộ rõ nhất ở cách họ vượt lên trên lợi ích và tự ái cá nhân trước vận mệnh chung. Trước khi lâm chung, cha của Trần Quốc Tuấn là An Sinh Vương Trần Liễu từng mang mối hiềm khích sâu sắc với chi vua Trần Thái Tông và trăng trối dặn con phải giành lại ngôi báu. Trong tay nắm toàn bộ binh quyền quốc gia vào thời khắc đế quốc Mông Nguyên hùng mạnh nhất thế giới đang kéo tới biên giới, Trần Quốc Tuấn đã chọn một quyết định đi vào bất tử: đặt sự tồn vong của dân tộc lên trên mọi thù riêng gia tộc.',
          'Ông chủ động làm lễ tắm gội hóa giải hiềm khích với Thượng tướng Trần Quang Khải, xây dựng khối đoàn kết thép từ hoàng tộc tới muôn dân tại Hội nghị Diên Hồng, tự tay biên soạn Binh Thư Yếu Lược và viết Hịch Tướng Sĩ truyền lửa khắp ba quân. Nhờ hiểu sâu địa hình sông nước, biết tránh thế mạnh kỵ binh giặc lúc đầu và chọn đúng thời cơ phản công quyết định tại Chương Dương, Hàm Tử, Vạn Kiếp, Bạch Đằng, ông cùng quân dân nhà Trần ba lần làm nên kỳ tích chấn động lịch sử thế giới.',
        ],
      },
      {
        id: 'bio-vn-2',
        title: 'Chương 2: Nguyễn Trãi — Trí Tuệ Chiến Lược Tâm Công & Tư Tưởng Nhân Nghĩa',
        paragraphs: [
          'Nguyễn Trãi (hiệu Ức Trai) là biểu tượng hiếm có của sự kết hợp giữa nhà tư tưởng lớn, nhà chiến lược quân sự sắc sảo, nhà ngoại giao xuất chúng và đại thi hào dân tộc. Trong mười năm kháng chiến Lam Sơn gian khổ, ông hiến kế "Bình Ngô sách" với triết lý cốt lõi không lấy giết chóc làm mục tiêu mà dùng chiến lược "Tâm công" — đánh vào lòng người, kết hợp sức mạnh quân sự với những bức thư địch vận sắc bén khiến hàng vạn quân đối phương tự rã ngũ mà không cần đổ máu vô ích.',
          'Trong Bình Ngô Đại Cáo, Nguyễn Trãi xác lập một định nghĩa quốc gia hiện đại vượt trước châu Âu hàng trăm năm: độc lập được xây trên nền văn hiến lâu đời, cương vực minh bạch, phong tục bản sắc, lịch sử tự chủ và nguồn nhân tài nối tiếp. Ngay khi thắng lợi trọn vẹn, ông chủ trương cấp thuyền cấp ngựa cho hàng binh hồi hương để khép lại chiến tranh và gieo mầm hòa bình lâu dài. Tư tưởng lấy dân làm gốc — "Chở thuyền cũng là dân, lật thuyền cũng là dân" — đến hôm nay vẫn là nguyên lý vàng của mọi nhà lãnh đạo.',
        ],
      },
    ],
  },
];

export const CURATED_BOOKS: BookItem[] = [
  ...BASE_CURATED_BOOKS.map((book) => {
    const extraChapters = EXTRA_CHAPTERS_BY_BOOK_ID[book.id];
    if (!extraChapters || extraChapters.length === 0) return book;
    return {
      ...book,
      chapters: [...book.chapters, ...extraChapters],
    };
  }),
  ...EXTRA_CURATED_BOOKS,
];
