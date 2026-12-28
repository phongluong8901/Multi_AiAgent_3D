// Hai vế được đọc riêng để so âm. IPA trong mỗi hàng chỉ ghi phần cần chú ý.
type Pair = [left:string, soundLeft:string, right:string, soundRight:string, reason:string];
export const contrasts: Record<string, Pair[]> = {
  A: [
    ['late','/leɪt/','LAN','/læn/','Trong late, mẫu a + một phụ âm + e câm thường cho /eɪ/. LAN (mạng nội bộ) khi đọc thành một từ có âm /æ/ như man. Tên riêng Lan có cách đọc riêng.'],
    ['cap','/kæp/','cape','/keɪp/','Cap là mũ lưỡi trai, cape là áo choàng. Thêm e câm làm đổi âm ở giữa. Với /æ/, mở hàm rộng hơn. Với /eɪ/, lướt về /ɪ/.'],
    ['save','/seɪv/','have','/hæv/','Cùng tận cùng bằng -ave nhưng have là ngoại lệ. Nghe âm giữa khi đọc riêng từng từ. Đừng suy ra cách đọc chỉ từ chữ e cuối.'],
    ['about','/əˈbaʊt/','map','/mæp/','Âm tiết đầu của about không mang trọng âm, nên a đọc nhẹ /ə/. Trong map, a mang trọng âm và thường được đọc /æ/.'],
    ['the letter A','A · /eɪ/','a book','a · /ə/','Tên chữ cái là /eɪ/. Mạo từ a trong lời nói tự nhiên thường đọc nhẹ /ə/, khi nhấn mạnh có thể đọc /eɪ/.'],
    ['a university','/ə/ + /j/','an hour','/ən/ + /aʊ/','Chọn theo âm đầu của từ kế tiếp. University bắt đầu bằng phụ âm /j/. Hour có h câm. Mạo từ an thường là /ən/, khi nhấn mạnh là /æn/.'],
    ['an apple','an + /æ/','a red apple','a + /r/','Thêm red thì âm ngay sau mạo từ đổi thành /r/. Cả hai cụm vẫn chỉ một quả táo.'],
    ['a one-way ticket','a + /w/','an MBA','an + /e/','One bắt đầu bằng /w/. MBA đọc từng chữ và M bắt đầu bằng /e/ trong /em/. Không chọn theo mặt chữ.'],
  ],
  B: [['bat','/b/','pat','/p/','Bat và pat khác âm đầu. Khép môi cho cả hai, chú ý luồng hơi bật mạnh hơn ở đầu pat.'],['climb','b câm','number','/b/','Trong climb, b cuối sau m thường câm. Trong number, b mở đầu âm tiết kế và được phát ra.']],
  C: [['city','/s/','cat','/k/','C thường đọc /s/ trước e, i, y và /k/ trước a, o, u. Hãy nhìn chữ đứng sau c.'],['chair','/tʃ/','chef','/ʃ/','CH có nhiều cách đọc. Chair bắt đầu bằng một âm tắc rồi xát, chef chỉ xát. Trong school, ch lại đọc /k/.']],
  D: [['played','-ed · /d/','wanted','-ed · /ɪd/','Sau /t/ hay /d/, -ed tạo thêm âm tiết /ɪd/. Sau nguyên âm như trong play, chỉ thêm /d/. Sau /k/ như trong worked, đọc /t/.']],
  E: [['bed','/e/','bead','/iː/','Bed là giường, bead là hạt cườm. Với /iː/, nâng lưỡi cao hơn, môi hơi kéo ngang.'],['head','/e/','heat','/iː/','Cùng viết ea nhưng head cùng vần với bed, heat cùng vần với meet. Học từng nhóm vần.']],
  F: [['fan','/f/','van','/v/','Răng trên chạm nhẹ môi dưới. /v/ có rung thanh quản, /f/ chủ yếu là tiếng hơi.'],['off','/f/','of','/v/','Off kết thúc bằng âm vô thanh /f/. Of thường kết thúc bằng /v/.']],
  G: [['gem','/dʒ/','get','/ɡ/','Trước e, g có thể đọc /dʒ/ như gem nhưng get vẫn giữ /ɡ/. Give và girl cũng giữ /ɡ/.']],
  H: [['a house','/h/','an hour','h câm','House bật hơi đầu nên đi với a. Hour mở đầu bằng nguyên âm như our nên đi với an.']],
  I: [['ship','/ɪ/','sheep','/iː/','Ship là tàu, sheep là cừu. Với /ɪ/, thả lỏng và hạ lưỡi nhẹ so với /iː/.'],['sit','/ɪ/','site','/aɪ/','I trong âm tiết đóng của sit đọc /ɪ/. Mẫu i…e trong site thường đọc /aɪ/, nhưng give vẫn là /ɪ/.']],
  J: [['jest','/dʒ/','yes','/j/','J trong jest bắt đầu bằng động tác chặn rồi nhả hơi. Ký hiệu IPA /j/ lại là âm đầu của yes.']],
  K: [['kite','/k/','knee','k câm','K đứng trước n ở đầu knee và know thường câm. Knee bắt đầu bằng âm /n/.']],
  L: [['light','/l/','right','/r/','Với light, đầu lưỡi chạm lợi sau răng trên. Với right, giữ lưỡi không chạm vị trí đó.']],
  M: [['sum','/m/','sun','/n/','Cuối sum khép hai môi, cuối sun đặt đầu lưỡi lên lợi. Giữ âm mũi, tránh thêm âm ơ phía sau.']],
  N: [['sin','/n/','sing','/ŋ/','Sin kết thúc bằng đầu lưỡi chạm lợi. Sing nâng phần sau lưỡi và không bật /ɡ/ riêng.']],
  O: [['home','UK /əʊ/ · US /oʊ/','come','/ʌ/','Home có nguyên âm đôi. Come cùng vần với some, là ngoại lệ của mẫu o…e.'],['food','/uː/','good','/ʊ/','Không phải mọi oo đều đọc /uː/. Good và book có âm /ʊ/ ngắn, lưỡi thả lỏng hơn.']],
  P: [['pen','/p/','phone','/f/','P trong pen bật ra khi mở môi. Ph trong phone là một nhóm chữ biểu thị /f/.']],
  Q: [['queen','/kw/','unique','/k/','Qu ở đầu queen thường đọc /kw/. Trong đuôi -que của unique chỉ có âm /k/.']],
  R: [['red','/r/','led','/l/','Red và led chỉ khác âm đầu. Tránh rung đầu lưỡi khi đọc r trong hai giọng mẫu Anh và Mỹ.']],
  S: [['books','/s/','bags','/z/','Đuôi số nhiều theo âm cuối. Sau /k/ đọc /s/, sau /ɡ/ đọc /z/. Trong buses, sau /s/ cần thêm /ɪz/.']],
  T: [['thin','/θ/','then','/ð/','Đặt đầu lưỡi nhẹ giữa hai hàm răng. Âm đầu thin vô thanh, then hữu thanh. Hai từ còn khác cả nguyên âm.']],
  U: [['a unit','/juː/','an umbrella','/ʌ/','Unit bắt đầu bằng phụ âm /j/ như yes, umbrella bắt đầu bằng nguyên âm /ʌ/.'],['cut','/ʌ/','put','/ʊ/','Cùng có u trước t. Put cùng vần với foot, còn cut cùng vần với but trong giọng mẫu.']],
  V: [['vine','/v/','wine','/w/','Với vine, răng trên chạm môi dưới. Với wine, tròn hai môi và không chạm răng.']],
  W: [['write','w câm','white','/w/','Trong write, wr mở đầu bằng âm /r/. Trong cách đọc phổ biến của white, mở đầu bằng /w/.']],
  X: [['box','/ks/','exam','/ɡz/','X trong box tạo cụm vô thanh. Trong exam, x đứng trước nguyên âm mang trọng âm và đọc /ɡz/.']],
  Y: [['yes','/j/','my','/aɪ/','Y đầu yes là phụ âm. Y cuối my biểu thị nguyên âm đôi. Ở cuối happy, y thường đọc /i/.']],
  Z: [['zip','/z/','sip','/s/','Giữ vị trí lưỡi gần như nhau. Âm đầu zip có rung thanh quản, sip thì không.']],
};

export const soundChecks: [string,string,string,string][] = [
  ['Từ nào có âm /eɪ/ như tên chữ A?', 'late', 'have', 'Late theo mẫu a…e. Have là ngoại lệ với /æ/ khi đọc riêng.'],
  ['Nếu đọc LAN thành một từ, nó cùng vần với từ nào?', 'man','lane','LAN và man có vần /æn/. Lane có vần /eɪn/.'],
  ['Cụm nào đúng khi nói về một trường đại học?', 'a university','an university','Âm đầu /j/ là phụ âm, dù chữ đầu là u.'],
  ['Cụm nào đúng khi nói về một giờ?', 'an hour','a hour','H câm, âm đầu thực sự là nguyên âm.'],
  ['Chọn cách nói tự nhiên về một quả táo đỏ.', 'a red apple','an red apple','Âm ngay sau mạo từ là /r/ của red.'],
  ['Chữ a đầu trong about thường đọc thế nào?', '/ə/','/eɪ/','Trọng âm rơi vào âm tiết thứ hai, âm đầu được đọc nhẹ.'],
  ['Trong câu I need a pen, khi không nhấn mạnh a, âm nào thường gặp?', '/ə/','/æ/','A là mạo từ không mang trọng âm ở đây.'],
  ['Khi đọc MBA từng chữ, dùng cụm nào?', 'an MBA','a MBA','M đọc /em/ nên âm đầu là nguyên âm.'],
];

// Mỗi lần chọn chữ, giữ nguyên cặp đang nghe cho tới khi người học chủ động đổi.
export function mountContrasts(root:HTMLElement, letter:string, speak:(text:string,slow:boolean)=>void,
  practice:(text:string,note:string)=>void, quiz:()=>void) {
  const pairs=contrasts[letter];
  if (!pairs?.length) return;
  const selector=document.createElement('select');
  selector.setAttribute('aria-label','Chọn cặp để so sánh cách đọc');
  pairs.forEach(([left,,right],i)=>selector.add(new Option(left+' · '+right,String(i))));
  const title=document.createElement('strong');
  title.textContent=letter==='A'?'Vì sao cùng chữ A lại đọc khác nhau?':'Nghe đối chiếu · '+letter;
  const header=document.createElement('div');
  header.className='ec-pair-top';
  header.append(title);
  if(pairs.length>1)header.append(selector);
  const note=document.createElement('p');
  const grid=document.createElement('div');
  grid.className='ec-pair-grid';
  const actions=document.createElement('div');
  actions.className='ec-pair-actions';
  function action(label:string,run:()=>void) {
    const b=document.createElement('button');
    b.type='button';
    b.textContent=label;
    b.onclick=run;
    return b;
  }
  function show() {
    const [left,s1,right,s2,reason]=pairs[selector.selectedIndex<0?0:selector.selectedIndex];
    grid.replaceChildren();
    for (const [word,sound] of [[left,s1],[right,s2]]) {
      const b=action(word,()=>speak(word,false));
      const ipa=document.createElement('span');
      ipa.textContent=sound;
      b.append(ipa);
      b.title='Nghe '+word;
      grid.append(b);
    }
    note.textContent=reason;
    const sample=left+', '+right;
    actions.replaceChildren(action('Nghe chậm cả cặp',()=>speak(sample,true)),
      action('Đọc nhại',()=>practice(sample,reason)));
    if(letter==='A') actions.append(action('Thử sức với chữ A',quiz));
  }
  selector.onchange=show;
  root.replaceChildren(header,grid,note,actions);
  show();
}
