"""Extract supplemental CC BY-SA fields from the English Wiktionary Kaikki dump.
python -B scripts/build_english_wiki.py path/to/kaikki.org-dictionary-English.jsonl.gz
"""
import json
import gzip
import sys
import re
from pathlib import Path
from collections import defaultdict,Counter
from english_filter import safe

root=Path('public/dict/atlas')
vocab=set(row.split('\t')[0].lower() for row in (root.parent/'flashcards_bank.tsv').read_text('utf8').splitlines())
freq={w:n for w,n in json.loads((root/'drills.json').read_text('utf8'))}
expressions=defaultdict(dict)
shards=defaultdict(dict)
parts={'in','out','off','on','up','down','through','about','apart','forward','back','over','along','by','away','around','under','together','across','aside'}
omit={'obsolete','archaic','historical','offensive','vulgar','slang','derogatory','profanity','rare','dated','form-of','alternative','alt-of','nonstandard','eye-dialect','uncommon','chiefly','humorous'}
for line in gzip.open(sys.argv[1]):
    word_match=re.search(rb'"word":\s*"([a-z][a-z \'-]{0,55})"\s*,\s*"lang":',line)
    if not word_match:
        continue
    w=word_match[1].decode()
    multi=' ' in w
    if not multi and w not in vocab:continue
    if not safe(w):continue
    x=json.loads(line)
    if x.get('word')!=w or x.get('lang_code')!='en':continue
    if not multi:
        d=shards[w[0]].setdefault(w,{})
        for s in x.get('sounds',[]):
            ipa=s.get('ipa','')
            if not ipa.startswith('/') or len(ipa)>70:continue
            tags=set(s.get('tags',[]))
            if tags & {'UK','RP','Received-Pronunciation','Britain','British','Southern-England','Standard-British'}:
                d.setdefault('uk',ipa)
            if tags & {'US','General-American','GA'}:d.setdefault('us',ipa)
        ety=x.get('etymology_text','').split('\n')[0]
        if 12<len(ety)<380 and safe(ety) and not re.search(r'\[[0-9]+\]|https?:',ety):
            d.setdefault('origin',ety)
        continue
    for s in x.get('senses',[]):
        tags=set(s.get('tags',[]))
        if tags & omit:continue
        gloss=(s.get('glosses') or [''])[0]
        if not 8<len(gloss)<=220 or not safe(gloss) or re.match('^(past |simple |third-|present |plural |Alternative )',gloss,re.I):continue
        cat=str(s.get('categories',[])).lower()
        verb=x.get('pos')=='verb'
        kind='phrasal' if verb and ('phrasal verb' in cat or 'phrasal' in tags or 'phrasal-verb' in tags) else 'idiom' if 'idiomatic' in tags or 'english idioms' in cat else 'particle' if verb and w.split()[-1] in parts else ''
        if not kind or w in expressions[kind]:continue
        register=[t for t in ['informal','formal','transitive','intransitive','UK','US','figurative'] if t in tags]
        expressions[kind][w]=[w,gloss,register]
def emit(name,data):
    (root/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,separators=(',',':')),'utf8')
totals=Counter()
for k in 'abcdefghijklmnopqrstuvwxyz':
    out={w:d for w,d in shards[k].items() if d}
    for d in out.values():totals.update(d.keys())
    emit('wiki-'+k,out)
print(totals)
rows=[]
for kind,entries in expressions.items():
    print(kind,len(entries))
    for w,gloss,tags in sorted(entries.values()):
        rows.append([kind,w,gloss,tags])
emit('expressions',rows)
(root/'wiki-license.txt').write_text("""Wiktionary contributors. English definitions, etymologies and IPA from English Wiktionary,
via https://kaikki.org/dictionary/English/kaikki.org-dictionary-English.jsonl.gz
Wiktextract by Tatu Ylonen et al. https://github.com/tatuylonen/wiktextract
Adapted: selected first entries and glosses, filtered labels, converted to JSON.
Source and contributor history per term:
https://en.wiktionary.org/wiki/TERM#English and https://en.wiktionary.org/w/index.php?title=TERM&action=history
Replace TERM with the headword, spaces as underscores.
These data files (wiki-*.json, expressions.json, collocations.json) are distributed under CC BY-SA 4.0.
https://creativecommons.org/licenses/by-sa/4.0/
""",'utf8')
