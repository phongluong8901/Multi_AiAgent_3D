"""Additional bilingual excerpts, conversation starters and WordNet contrasts.
python -B scripts/build_english_parallel.py <directory>
Inputs eng.bz2 & vie.bz2 are Tatoeba detailed sentence exports (eng and vie).
links.bz2 is https://downloads.tatoeba.org/exports/per_language/eng/eng-vie_links.tsv.bz2
"""
import json
import re
import sys
import bz2
from pathlib import Path
from english_filter import safe

root=Path('public/dict/atlas')
source=Path(sys.argv[1])
def lines(name):
    with bz2.open(source/(name+'.bz2'),'rt',encoding='utf8') as rows:
        for line in rows:
            yield line.rstrip('\n\r').split('\t')
def emit(name,obj):
    (root/(name+'.json')).write_text(json.dumps(obj,ensure_ascii=False,separators=(',',':')),'utf8')
def valid(text,author):
    return 12<=len(text)<=210 and text[0].isupper() and text[-1] in '.?!' and re.fullmatch('[a-zA-Z0-9_-]+',author) and safe(text) and not re.search(r'[<>#@/|{}\[\]]|\.\.\.|[0-9]|[\U00010000-\U0010ffff]',text)
viet={i:(s,i+'@'+a) for i,lang,s,a,*_ in lines('vie') if lang=='vie' and valid(s,a) and re.search('[À-ỹ]',s) and not re.search(r'\b(?:bắn|giết|rượu|bia|chết|máu|thuốc|nghiện|ma túy|tình dục|vũ khí|đánh bạc|cá cược|điên|ngu|chém|đâm|đạn|súng|tự sát|đồ ngốc)\b',s,re.I)}
links={x:y for x,y,*_ in lines('links') if y in viet}
prompts={}
readings={}
for i,lang,en,a,*_ in lines('eng'):
    if i not in links or not valid(en,a) or lang!='eng':continue
    vi,src=viet[links[i]]
    if en.count('?')!=vi.count('?') or not 0.45<len(vi)/len(en)<2.8:continue
    if not re.fullmatch(r"[a-zA-Z ,.!?:;’'\-]+",en):continue
    if len(en.split())<5:continue
    target=prompts if en.endswith('?') else readings
    if target is readings and len(en.split())<10:continue
    target.setdefault(en.lower(),[en,vi,i+'@'+a,src])
for name,items in [('starters',prompts),('extracts',readings)]:
    values=list(items.values())
    values.sort(key=lambda r:(len(r[0].split()),r[0]))
    print(name,len(values))
    emit(name,values)
pairs={}
for k in 'abcdefghijklmnopqrstuvwxyz':
    entries=json.loads((root/(k+'.json')).read_text('utf8'))
    for w,d in entries.items():
        if not re.fullmatch('[a-z]+',w):continue
        for pos,gloss,_,opposites in d.get('senses',[]):
            for other in opposites:
                if not re.fullmatch('[a-z]+',other) or w==other:continue
                reverse=next((s[1] for s in entries.get(other,{}).get('senses',[]) if s[0]==pos and w in s[3]),'')
                pairs.setdefault((pos,*sorted([w,other])),[w,other,pos,gloss,reverse])
for k in 'abcdefghijklmnopqrstuvwxyz':
    entries=json.loads((root/(k+'.json')).read_text('utf8'))
    for w,other,pos,gloss,reverse in pairs.values():
        if not reverse and other.startswith(k):
            paired=next((s[1] for s in entries.get(other,{}).get('senses',[]) if s[0]==pos and w in s[3]),'')
            if paired:pairs[(pos,*sorted([w,other]))][4]=paired
print('opposites',len(pairs))
emit('opposites',list(pairs.values()))
