"""Build offline context and lexical contrasts. Inputs are read as data only.
python scripts/build_english_context.py /path/to/downloads
Save eng_sentences_detailed.tsv.bz2 from the same directory as english-detail.tsv.bz2.
Save as english-CC0.tsv.bz2 the file eng_sentences_CC0.tsv.bz2 from https://downloads.tatoeba.org/exports/per_language/eng/
and as english-wordnet.zip from https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/
"""
import bz2, csv, json, re, sys, zipfile
from pathlib import Path

root = Path('public/dict')
source = Path(sys.argv[1])
rows = list(csv.reader((root/'flashcards_bank.tsv').open(encoding='utf8'),delimiter='\t',quoting=csv.QUOTE_NONE))
vocab = {r[0]:r for r in rows}
pos = {'noun':'n','verb':'v','adjective':'a','adverb':'r'}
entries = {}
exclude = re.compile(r'\b(?:porn\w*|sex\w*|rape\w*|pregnan\w*|kill\w*|murder\w*|guns?|death|dead|drug\w*|hate\w*|suicid\w*|cocaine|alcohol\w*|beer|wine|drunk\w*|smok\w*|gamb\w*|casino\w*|slav\w*|naked|nude|god|hell|racis\w*|stupid|bomb\w*|nazi\w*|abus\w*|viol\w*|idiot|weapons?|marihuana|marijuana|cigarette\w*|whisk\w*|vodka|ass|fuck\w*|bitch\w*|shit\w*|damn\w*|bastard\w*|assault\w*|hang\w*|tortur\w*|piss\w*|terror\w*|prostitut\w*|obscene|breast\w*|erotic\w*|homosex\w*|nigger\w*|vulgar|derogatory|offensive|disparaging|slur|pejorative|genital\w*|penis|vagina|anus|urine|feces|excrement|testicle\w*|sperm\w*|pubic|buttock\w*|condom\w*|intercourse|orgasm\w*|seduc\w*|masturb\w*|profanity|scrotum|cock|dick|pussy|suck\w*|bikini\w*|underwear)\b',re.I)
word_re = re.compile(r"[a-z]+(?:[-'][a-z]+)*")
def add(en,vi,src):
    if not 18 <= len(en) <= 108 or not en.endswith(('.','?','!')) or not en[0].isupper() or exclude.search(en) or re.search(r'[<>#@/|{}\[\]]|\.\.\.',en): return
    words=word_re.findall(en.lower())
    if not 4 <=len(words)<=18:return
    for w in set(words):
        if '@' in src and w in existing: continue
        if len(w)<3 or w not in vocab or words.count(w)!=1: continue
        d=entries.setdefault(w,{})
        # Prefer local parallel sentences. Never invent a translation.
        if 's' in d and (bool(d['s'][1])>bool(vi) or (bool(d['s'][1])==bool(vi) and abs(len(d['s'][0])-55)<=abs(len(en)-55))):continue
        d['s']=[en,vi,src]

for file,group in [('stories_bank','paragraphs'),('dialogues_extra','turns')]:
    for item in json.loads((root/(file+'.json')).read_text('utf8')):
        for seg in item[group]:
            add(seg['en'],seg['vi'],file)
for row in csv.reader((root/'examples_bank.tsv').open(encoding='utf8'),delimiter='\t',quoting=csv.QUOTE_NONE):
    if len(row)==3 and row[2] and row[1].count('.')<=1: add(row[1],row[2],'bank')
with bz2.open(source/'english-CC0.tsv.bz2','rt',encoding='utf8') as sentences:
    for line in sentences:
        num,lang,en,*_=line.split('\t')
        if lang=='eng' and num.isdigit():add(en,'',num)
# CC BY 2.0 FR: retain original text, author and id. Prefer parallel or CC0 examples.
existing=set(entries)
with bz2.open(source/'english-detail.tsv.bz2','rt',encoding='utf8') as sentences:
    for line in sentences:
        num,lang,en,author,*_=line.split('\t')
        if not num.isdigit() or lang!='eng' or not re.fullmatch('[a-zA-Z0-9_-]+',author) or len(en)>92:continue
        if not any(w in vocab and w not in existing and len(w)>2 for w in word_re.findall(en.lower())):continue
        add(en,'',num+'@'+author)
z=zipfile.ZipFile(source/'english-wordnet.zip')
license_text=z.read('wordnet/LICENSE').decode().strip()
for part,k in pos.items():
    synsets={}
    primary={}
    for line in z.read('wordnet/index.'+part.replace('adjective','adj').replace('adverb','adv')).decode().splitlines():
        if line.startswith(' '):continue
        chunks=line.split()
        w=chunks[0]
        if w in vocab and vocab[w][2]==part and not exclude.search(w):primary[w]=chunks[-int(chunks[2])]
    for line in z.read('wordnet/data.'+part.replace('adjective','adj').replace('adverb','adv')).decode().splitlines():
        if line.startswith(' '):continue
        raw,gloss=line.split('|',1)
        a=raw.split()
        end=4+2*int(a[3],16)
        words=[word.replace('_',' ').split('(')[0] for word in a[4:end:2]]
        ptrs=[a[i+1:i+4] for i in range(end+1,end+1+int(a[end])*4,4) if a[i]=='!']
        synsets[a[0]]=(words,ptrs,gloss.strip())
    for w,offset in primary.items():
        words,ptrs,gloss=synsets[offset]
        if exclude.search(' '.join(words)+' '+gloss) or len(gloss)>580:continue
        meaning=gloss.split('; "')[0].strip()
        if len(meaning)>260:continue
        synonyms=[s for s in words if s.lower()!=w][:3]
        opposites=[]
        for target,kind,idx in ptrs:
            if target not in synsets or kind!=k:continue
            src,dest=int(idx[:2],16),int(idx[2:],16)
            if src and dest and words[src-1].lower()==w:
                opp=synsets[target][0][dest-1]
                if not exclude.search(opp):opposites.append(opp)
        d=entries.setdefault(w,{})
        d['sense']=[meaning,synonyms,opposites]
        for ex in re.findall(r'"([^"]+)"',gloss):
            if w in word_re.findall(ex.lower()) and len(ex)<140:
                d['usage']=ex
                break
# Keep source identifiers for attribution and QA. Sort keys for reproducible diffs.
(root/'english_context.json').write_text(json.dumps(entries,sort_keys=True,ensure_ascii=False,separators=(',',':')),encoding='utf8')
(root/'english_sources.txt').write_text('English Studio\nEnglish sentence examples: Tatoeba CC0 export. Numeric keys identify https://tatoeba.org/en/sentences/show/{id}\nhttps://downloads.tatoeba.org/exports/per_language/eng/eng_sentences_CC0.tsv.bz2\nEntries with id@author: unmodified sentences by that author, https://tatoeba.org/en/sentences/show/{id} under https://creativecommons.org/licenses/by/2.0/fr/ . See english_credits.tsv for the full author list.\nBilingual text: local stories, dialogues and examples.\nDefinitions, usage, synonyms and antonyms: selected entries from Princeton WordNet 3.0.\n\n'+license_text+'\n',encoding='utf8')
print('entries',len(entries),'sentences',sum('s' in d for d in entries.values()),'examples',sum('usage' in d for d in entries.values()),'antonyms',sum(bool(d.get('sense',[0,0,[]])[2]) for d in entries.values()))
print('no context',sum(not (len(v)>6 and v[6]) and not any(k in entries.get(w,{}) for k in ['usage','s']) for w,v in vocab.items()))

with (root/'english_credits.tsv').open('w',encoding='utf8') as out:
    for source_id in sorted(set(d['s'][2] for d in entries.values() if 's' in d and '@' in d['s'][2])):
        num,author=source_id.split('@')
        print(author,'https://tatoeba.org/en/sentences/show/'+num,'https://creativecommons.org/licenses/by/2.0/fr/',sep='\t',file=out)

