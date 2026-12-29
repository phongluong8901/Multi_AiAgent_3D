"""Append additional Tatoeba examples without renumbering existing review targets.
After build_english_atlas.py, run python scripts/extend_english_atlas.py <same directory>.
"""
import bz2
import json
import re
import sys
from collections import Counter
from pathlib import Path
from english_filter import safe

root=Path('public/dict/atlas')
source=Path(sys.argv[1])
shards={}
lookup={}
seen=set()
counts=Counter()
for key in 'abcdefghijklmnopqrstuvwxyz_':
    data=json.loads((root/(key+'.json')).read_text('utf8'))
    shards[key]=data
    for w,d in data.items():
        for sentence,_ in d.get('samples',[]):
            seen.add(sentence)
            counts[w]+=1
        if len(w)>=3 and w.isalpha() and w.isascii() and ('local' in d or 'levels' in d):
            lookup[w]=d

words=re.compile(r"[a-z]+(?:[-'’][a-z]+)*")
invalid=re.compile(r"[^a-zA-Z ,.!?;:\-’']|\.\.\.")
# Keep original sentences unmodified. Only use unambiguous, explicit subjects for the agreement task.
agreement=re.compile(r"^(I|You|He|She|It|They|We) (am|is|are|was|were|have|has|do|does|don't|doesn't|haven't|hasn't|wasn't|weren't|isn't|aren't) ",re.I)
tasks={}
for file in ('cc0.bz2','eng.bz2'):
    with bz2.open(source/file,'rt',encoding='utf8') as stream:
        for line in stream:
            num,lang,en,*other=line.rstrip('\r\n').split('\t')
            if lang!='eng' or not num.isdigit() or not 17<=len(en)<=108 or not en[0].isupper() or en[-1] not in '.?!' or invalid.search(en):
                continue
            author='' if file=='cc0.bz2' else other[0] if other else ''
            if file=='eng.bz2' and not re.fullmatch('[a-zA-Z0-9_-]+',author):
                continue
            origin=num+('@'+author if author else '')
            tokens=words.findall(en.lower())
            if not 4<=len(tokens)<=18:
                continue
            match=agreement.match(en)
            if match and len(tasks)<25000 and en not in tasks and safe(en):
                pronoun,aux=match.groups()
                if pronoun.lower() not in ('i','you','he','she','it','we','they'):
                    continue
                tasks[en]=origin
            if en in seen or len(seen)>=510000:
                if len(seen)>=510000 and len(tasks)>=25000:
                    break
                continue
            eligible=[w for w in tokens if w in lookup and counts[w]<180 and tokens.count(w)==1]
            if not eligible or not safe(en):
                continue
            target=min(eligible,key=lambda w:(counts[w],-len(w)))
            lookup[target].setdefault('samples',[]).append([en,origin])
            counts[target]+=1
            seen.add(en)

def write(name,rows):
    (root/(name+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),'utf8')
for key,data in shards.items():
    write(key,data)
write('drills',sorted(counts.items()))
write('agreement',list(tasks.items()))
print('Examples',len(seen),'targets',len(counts),'agreement candidates',len(tasks))
