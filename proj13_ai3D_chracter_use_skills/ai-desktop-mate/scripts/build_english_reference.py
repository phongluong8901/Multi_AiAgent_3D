"""Author examples for CEFR-J entries. Input: grammar.csv in source directory.
Run after build_english_atlas.py. IDs and codes from CEFR-J 20180315, examples written here.
"""
import csv
import json
import sys
from pathlib import Path

examples={}
def block(start, lines):
    for i, s in enumerate(lines.strip().splitlines(),start):
        assert str(i) not in examples,i
        examples[str(i)]=s.strip()
def series(i,subject,aux,rest,affirm=''):
    # Biến đổi dựa trên trợ động từ của chính câu mẫu.
    def cap(s):return s[:1].upper()+s[1:]
    sub=subject if subject=='I' else subject.lower()
    neg={'am':'am I not','will':"won't",'can':"can't",'shall':"shan't"}.get(aux,aux+"n't")
    examples[str(i)]=cap(subject+' '+(affirm or aux+' '+rest))+'.'
    examples[str(i)+'-1']=cap(subject+' '+aux+' not '+rest)+'.'
    examples[str(i)+'-2']=cap(aux+' '+sub+' '+rest)+'?'
    examples[str(i)+'-3']=cap((neg if aux=='am' else neg+' '+sub)+' '+rest)+'?'

for i,sub,aux,s in [(1,'I','am','early'),(2,'you','are','ready'),(3,'she','is','at home'),(4,'we','are','on time'),(5,'they','are','friends'),(8,'this','is','your seat'),(9,'those','are','your keys'),(10,'it','is','cold outside')]:
    series(i,sub,aux,s)
block(6,"""My brother visits our grandparents every Sunday.
She showed me a photo of them.""")
block(11,"""This jacket fits me well.
These shoes are too small.
I saw an owl in a tree.
Please close the window.
I have some tea but no sugar. Do you have any?
There is no milk left.
Could I have another cup?
How much time do we have?
There is little hope of finding it today.
Few people know the answer.
The cat slept under the table.
That blue bike is mine.
He introduced himself to the class.
Nobody said anything.
I prefer the red ones.
None of us noticed the change.
We help each other.
The team members respect one another.
Some students walked, and others took the bus.
One glove is here. Where is the other?
I have something interesting to show you.
We usually eat at home.
She speaks very clearly.
Fortunately, the bus was late.
He never drinks coffee.
We seldom eat out.
My bag is as heavy as yours.
This road is shorter than that one.
The second route is more convenient.
This is the tallest building in town.
That was the most useful lesson.
The train is less expensive than the plane.
She is old enough to travel alone.
The box is too heavy to lift.
The music was so loud that we could not talk.
It was such a cold day that we stayed inside.
I have never seen so large a crowd.
It is too expensive a trip for us.
The days are getting longer and longer.
The more you read, the faster you learn.
This version is even better.
She is by far the best player on the team.
Does your sister play chess?
Did you lock the door?
Our plane took off at noon.
Please turn the light off.
I look forward to seeing you.""")
examples['37-1']='This path is not as steep as the other one.'
series(58,'the shop','is','open on Sundays')
series(59,'they','do','walk to work','walk to work')
series(60,'he','does','work from home','works from home')
series(61,'she','is','reading a novel')
series(62,'they','have','finished the report')
series(63,'he','has','been waiting for an hour')
series(64,'we','were','at the library yesterday')
series(65,'she','did','write the letter yesterday','wrote the letter yesterday')
series(66,'they','were','playing tennis at noon')
series(67,'he','had','left before the rain started')
series(68,'she','had','been studying for an hour before the call')
series(69,'we','will','meet again tomorrow')
series(70,'you','will','be working at six')
series(71,'they','will','have arrived by then')
series(72,'she','will','have been working here for a year by June')
for i,aux,rest in [
 (73,'is','checked every week'),(74,'is','being repaired'),(75,'has','been delivered'),
 (76,'was','painted last year'),(77,'was','being cleaned at noon'),(78,'had','been sold before we arrived'),
 (79,'will','be replaced tomorrow'),(80,'will','be being inspected at noon'),(81,'will','have been repaired by Friday'),
 (82,'can','be recycled'),(83,'could','be being tested right now'),(84,'should','have been replaced earlier')
]:
    series(i,'the machine',aux,rest)
series(85,'she','was','given a new key')
series(86,'a new key','was','given to her')
block(87,"""My bag got damaged on the trip.
I want to learn French.
I decided not to go.
She seems to have forgotten my name.
The form needs to be signed.
The door appears to have been locked from inside.
It is unusual for him to be late.
I need something to read.
We left early in order to catch the train.
She whispered in order not to wake the baby.
He moved closer so as to hear better.
I took notes so as not to forget.
All visitors are to sign in.
The train is about to leave.
I hope to see you soon.
We agreed not to tell anyone.
They asked us to wait.
She warned me not to touch the glass.
Walking is good exercise.
Not knowing the answer can be frustrating.
She admitted having made a mistake.
I dislike being interrupted.
He was proud of having been chosen.
Thank you for helping me.
I appreciate your coming early.
She enjoys reading novels.
He admitted not knowing the answer.
I remember him playing the piano.
I remember him not saying a word.""")

examples['99-1']='Visitors are not to enter this room.'
examples['100-1']='I am not about to give up.'
def variants(i,*values):
    for j,s in enumerate(values):
        examples[str(i)+('-'+str(j) if j else '')]=s
variants(116,"Be careful.","Do not be late.")
variants(117,"Turn left here.","Do not touch the glass.")
variants(118,"Do come in.")
variants(119,"Please sit down.","Please do not interrupt.")
variants(120,"Let's go for a walk.","Let's not rush.")
series(121,'she','is','able to swim')
series(122,'they','are','going to move')
series(123,'you','can','play the guitar')
examples['123-1']='You cannot play the guitar.'
series(124,'he','could','read at the age of four')
series(125,'she','does','dare to ask','dares to ask')
variants(126,'We had better leave now.','We had better not wait.')
series(127,'they','do','have to register','have to register')
series(128,'you','have','got to go')
variants(129,'You may leave early.','You may not enter.','May I enter?','May I not ask a question?')
variants(130,'We may as well walk.','We may as well not go at all.','May we just as well walk?','May we not just as well wait?')
variants(131,'It may well rain tonight.','It may well not rain tonight.','May this well be the answer?','May this not well be the answer?')
series(132,'they','might','arrive late')
variants(133,'We might as well leave.','We might as well not mention it.','Might we just as well walk?','Might we not just as well walk?')
variants(134,'She might well be right.','She might well not remember us.','Might that well be true?','Might that not well be true?')
series(135,'we','must','show our tickets')
series(136,'they','do','need to apply','need to apply')
series(137,'we','ought','to tell them')
series(138,'we','shall','meet again')
examples['138-3']='Shall we not meet again?'
series(139,'you','should','take a break')
series(140,'she','did','use to live here','used to live here')
series(141,'they','will','join us')
series(142,'he','would','like some tea')
series(143,'you','would','rather stay here')
examples['143-1']='You would rather not stay here.'
series(144,'they','could','be waiting outside')
series(145,'he','could','have missed the bus')
series(146,'there','is','a café nearby')
series(147,'there','has','been a change')
series(148,'there','could','be a delay')
block(149,"""Here are your tickets.
I wanted to stay, but I had to leave.
The fact that he came surprised us.
I believe that she is right.
I know what you mean.
I wonder whether she will join us.
Call me when you arrive.
If it rains, we will stay home.
As I was leaving, the phone rang.
I will call as soon as I arrive.
By the time we got there, the shop had closed.
I wrote it down so that I would remember it.
Although the road was busy, we arrived on time.
I think you are right.""")
series(163,'it','is','easy to understand')
examples['164']='I find it difficult to concentrate here.'
series(165,'it','is','true that the museum is closed')
block(166,"""I find it surprising that nobody called.
She showed me how to open the door.
We listened to the falling rain.
The woman holding the map is my aunt.
He replaced the broken handle.
The letter written in pencil was hard to read.
The person who called you is here.
I found a key which opens this door.
The bus that stops here goes downtown.
The artist who we met yesterday lives nearby.
The writer whom I admire is visiting us.
The book which you lent me was excellent.
I found the pen that you lost.
The film we watched was funny.
I met a student whose sister lives in Hanoi.
My sister, who lives in Hue, is a nurse.
Take such books as you need.
What you said was helpful.
This is the desk at which I work.
This is the place where we first met.
Stay where you are.
We visited York, where my uncle lives.
Choose whichever one you like.
Who are you talking to?
How quickly time passes!
How I wish you were here!
What a lovely garden!""")
variants(193,"You are ready, aren't you?","You aren't tired, are you?")
series(194,'birds','do','fly','fly')
series(195,'she','is','a scientist')
series(196,'they','do','play chess','play chess')
series(197,'she','did','give him a book','gave him a book')
series(198,'he','did','send a letter to his friend','sent a letter to his friend')
series(199,'they','did','paint the door blue','painted the door blue')
block(200,"""She said that she was busy.
He told us that the shop was closed.
I wonder where the station is.
She asked me whether I needed help.""")
series(204,'it','was','at the library that they met')
variants(205,'What I need is a rest.','What I need is not another meeting.')
block(206,"""The coach made us run faster.
I had my watch repaired.
She got everyone talking.
I asked them to wait.
I heard the door close.
I saw a bird flying over the lake.
I heard my name called.""")
variants(213,'Walking home, I saw a rainbow.','Not knowing the address, I called her.')
variants(214,'Built in 1900, the house still looks beautiful.','Not invited to the meeting, he stayed home.')
variants(215,'If I had more time, I would learn Italian.','If I did not have to work, I would come.')
variants(216,'If I had known, I would have called.','If I had not missed the bus, I would have arrived on time.')
variants(217,'They insist that he be present.','They insist that he not be late.')
block(218,"""I wish I lived closer.
I wish I had taken your advice.
He talks as if he knew everything.
She looked as though she had seen a ghost.
If only I knew the answer!
If only we had arrived earlier!
If you should need help, call me.
Were I in your position, I would wait.
Had I known, I would have stayed.
Should you need help, call reception.
If it were not for the rain, we would walk.
Were it not for you, I would be lost.
If it had not been for your help, I would have failed.
Had it not been for the map, we would have got lost.
I like music, and so does she.
I cannot swim, and neither can he.
Never have I seen such a view.
Why did you leave early?
When does the train arrive?
Who called you?
Whom did you invite?
What happened?
What time does the film start?
Which do you prefer?
Which jacket is yours?
Whose is this?
Whose phone is ringing?
Where are you going?
How did you get here?
How often do you run?
To whom should I send this letter?""")
variants(249,'Can you help me?',"Can't you stay a little longer?")
variants(250,'Could you open the window?',"Couldn't you call tomorrow?")
variants(251,'Will you join us?',"Won't you come in?")
variants(252,'Would you pass the salt?',"Wouldn't you prefer a quieter table?")
block(253,"""Can I sit here?
Could I borrow your pen?
May I ask a question?
Shall I open the door?
Shall we start?
Should I call her?
Why don't you take a break?
Why don't we meet tomorrow?
Why not try again?
How about going for a walk?""")
root=Path('public/dict/atlas')
with (Path(sys.argv[1])/'grammar.csv').open(encoding='utf-8-sig') as fp:
    rows=list(csv.DictReader(fp))
result=[]
for row in rows:
    num=row['ID']
    code=row['Shorthand Code']
    level=row['CEFR-J Level']
    example=examples[num]
    result.append([num,row['Grammatical Item'],level,code.split('.')[0],code,example])
assert len(result)==len({r[4] for r in result})==500
assert len(set(r[5] for r in result))==500
(root/'grammar.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':')),'utf8')
print('Example coverage',len(result))
