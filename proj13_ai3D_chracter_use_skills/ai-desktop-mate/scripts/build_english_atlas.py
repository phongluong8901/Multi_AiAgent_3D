"""Build the offline language lab. Run from the app root with the input directory as argv[1].
See SOURCES below for the input filenames and attribution. No network access required.
"""
import bz2
import csv
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from pathlib import Path

SOURCES = """English Lab. Data and licenses apply to the respective fields only.
levels.csv, grammar.csv: The CEFR-J Wordlist Version 1.5, The CEFR-J Grammar Profile Version 20180315.
Compiled by Yukio Tono, Tokyo University of Foreign Studies. Copyright Tono Laboratory at TUFS.
http://www.cefr-j.org/download.html via https://github.com/openlanguageprofiles/olp-en-cefrj
c12.csv: Octanove Labs Vocabulary Profile C1/C2 v1.0, same repository.
Octanove fields (C1/C2 lexical labels converted to JSON by headword and POS) distributed under
CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0/
CEFR-J grammar reference is an excerpt. Unlabelled levels are left blank.
cc0.bz2, eng.bz2: https://downloads.tatoeba.org/exports/per_language/eng/
eng_sentences_CC0.tsv.bz2 and eng_sentences_detailed.tsv.bz2.
Numeric id = CC0. For id@author, author is the Tatoeba contributor, sentence unmodified,
https://tatoeba.org/en/sentences/show/{id} CC BY 2.0 FR https://creativecommons.org/licenses/by/2.0/fr/
Pairs are occurrence counts in this filtered sample, not grammatical recommendations.
wordnet.zip: Princeton WordNet 3.0 via https://raw.githubusercontent.com/nltk/nltk_data/gh-pages/packages/corpora/wordnet.zip
cmu.dict, cmu.txt: cmudict.dict and LICENSE at https://github.com/cmusphinx/cmudict
"""
source = Path(sys.argv[1])
root = Path('public/dict')
out = root / 'atlas'
out.mkdir(exist_ok=True)
def emit(name, data):
    (out / (name+'.json')).write_text(json.dumps(data, ensure_ascii=False, separators=(',',':')), 'utf8')

def table(name):
    with (source/name).open(encoding='utf-8-sig') as fp:
        yield from csv.DictReader(fp)

# Keep POS labels separate: the noun and the verb may be taught at different levels.
cards = {r[0].lower():r for r in csv.reader((root/'flashcards_bank.tsv').open(encoding='utf8'), delimiter='\t', quoting=csv.QUOTE_NONE)}
entries = defaultdict(dict)
for file in ['levels.csv','c12.csv']:
    for r in table(file):
        for w in r['headword'].split('/'):
            level = [r['pos'], r['CEFR']]
            if w.strip() and level not in entries[w.strip().lower()].setdefault('levels',[]):
                entries[w.strip().lower()]['levels'].append(level)
grammar = [[r['ID'],r['Grammatical Item'],r['CEFR-J Level'],r['Shorthand Code'].split('.')[0]] for r in table('grammar.csv') if r['Grammatical Item']]
emit('grammar',grammar)
vocab = set(cards) | set(entries)
exclude = re.compile(r'\b(?:porn\w*|sex\w*|rape\w*|pregnan\w*|kill\w*|murder\w*|guns?|death|dead|drug\w*|hate\w*|suicid\w*|cocaine|alcohol\w*|beer|wine|drunk\w*|smok\w*|gamb\w*|casino\w*|slav\w*|naked|nude|god|hell|racis\w*|stupid|bomb\w*|nazi\w*|abus\w*|viol\w*|idiot|weapons?|marihuana|marijuana|cigarette\w*|whisk\w*|vodka|ass|fuck\w*|bitch\w*|shit\w*|damn\w*|bastard\w*|assault\w*|hang\w*|tortur\w*|piss\w*|terror\w*|prostitut\w*|obscene|breast\w*|erotic\w*|homosex\w*|nigger\w*|vulgar|derogatory|offensive|disparaging|slur|pejorative|genital\w*|penis|vagina|anus|urine|feces|excrement|testicle\w*|sperm\w*|pubic|buttock\w*|condom\w*|intercourse|orgasm\w*|seduc\w*|masturb\w*|profanity|scrotum|cock|dick|pussy|suck\w*|bikini\w*|underwear)\b',re.I)
def safe(s):
    return not exclude.search(s) and not re.search(r'\b(?:racist|slut|orgies|mutilat\w*|despir\w*|crap|fagg\w*|bloody|knives|knife|blood|bodies|adultery|hooker|injur\w*|threat\w*|loser|dumb|moron|drown\w*|die[ds]?|dying|war|shoot\w*)\b',s,re.I)

for line in (source/'cmu.dict').read_text('utf8').splitlines():
    w, _, pronunciation = line.partition(' ')
    w = w.split('(')[0]
    if w in vocab:
        entries[w].setdefault('us',[]).append(pronunciation.partition('#')[0].strip())
z = zipfile.ZipFile(source/'wordnet.zip')
(out/'sources.txt').write_text(SOURCES+'\n'+z.read('wordnet/LICENSE').decode()+'\n'+(source/'cmu.txt').read_text('utf8'),'utf8')

# Use frequency order from index files. Respect lexical pointer source/target indices.
particles = set('about across after ahead along apart around aside away back by down for forward from in into off on out over through to together up with'.split())
phrases = []
for part in ['verb','noun','adj','adv']:
    synsets = {}
    for line in z.read('wordnet/data.'+part).decode().splitlines():
        if line.startswith(' '):
            continue
        raw, gloss = line.split('|',1)
        a = raw.split()
        end = 4+2*int(a[3],16)
        words = [s.replace('_',' ').split('(')[0] for s in a[4:end:2]]
        ptrs = [a[i:i+4] for i in range(end+1,end+1+int(a[end])*4,4) if a[i] in ('!','+')]
        synsets[a[0]] = (words,ptrs,gloss.strip())
    for line in z.read('wordnet/index.'+part).decode().splitlines():
        if line.startswith(' '):
            continue
        a = line.split()
        w = a[0].replace('_',' ')
        parts = w.split()
        multi = 2 <= len(parts) <= 4 and parts[0] in vocab and re.fullmatch('[a-z ]+', w)
        if (not multi and w not in vocab) or not safe(w):
            continue
        for key in a[-int(a[2]):][:5]:
            words, pointers, gloss = synsets[key]
            if not safe(gloss):
                continue
            if multi:
                if part=='verb' or w in vocab:
                    phrases.append([w,gloss,int(part=='verb' and len(parts)==2 and parts[-1] in particles)])
                if w not in vocab:
                    break
            synonyms = [v for v in words if v.lower()!=w and safe(v)][:5]
            opposite = []
            for rel, dest, _, indices in pointers:
                n, m = int(indices[:2],16), int(indices[2:],16)
                if not n or not m or words[n-1].lower()!=w or dest not in synsets or rel!='!':
                    continue
                value = synsets[dest][0][m-1]
                if safe(value):
                    opposite.append(value)
            entries[w].setdefault('senses',[]).append([part,gloss,synonyms,opposite])
            if multi:
                break
emit('phrases',phrases)

# Each drill has a distinct sentence and one recoverable answer. Keep contractions intact.
token = re.compile(r"[a-z]+(?:[-'’][a-z]+)*")
pairs = Counter()
seen = set()
counts = Counter()
for file in ('cc0.bz2','eng.bz2'):
    with bz2.open(source/file,'rt',encoding='utf8') as stream:
        for line in stream:
            num, lang, en, *other = line.rstrip('\r\n').split('\t')
            if lang!='eng' or not num.isdigit() or not 17<=len(en)<=102 or not en[0].isupper() or not en.endswith(('.','?','!')) or en in seen:
                continue
            author = '' if file=='cc0.bz2' else other[0] if other else ''
            if file=='eng.bz2' and not re.fullmatch('[a-zA-Z0-9_-]+',author):
                continue
            words = token.findall(en.lower())
            if not 4<=len(words)<=18 or re.search(r'[^a-zA-Z ,.!?;:\-’' + "'" + r']|\.\.\.',en):
                continue
            eligible = [w for w in words if w in vocab and len(w)>=3 and counts[w]<15 and words.count(w)==1 and w.isalpha()]
            if not eligible or not safe(en):
                continue
            w = min(eligible,key=lambda v:(counts[v],-len(v)))
            seen.add(en)
            counts[w]+=1
            entries[w].setdefault('samples',[]).append([en,num+('@'+author if author else '')])
            for a,b in zip(words,words[1:]):
                if a in vocab and b in vocab and a!=b and min(len(a),len(b))>=3:
                    pairs[a,b]+=1

for (a,b),count in pairs.most_common():
    if count<3:
        break
    for w in [a,b]:
        values = entries[w].setdefault('pairs',[])
        if len(values)<10:
            values.append([a+' '+b,count])
index = []
shards = defaultdict(dict)
for w,data in sorted(entries.items()):
    if not data:
        continue
    if w in cards:
        row=cards[w]
        data['local']=[row[1],row[2],row[5],row[6],row[7]] if len(row)>=8 else []
    shards[w[0] if w[0] in 'abcdefghijklmnopqrstuvwxyz' else '_'][w] = data
    if 'samples' in data:
        index.append([w,len(data['samples'])])
for key, shard in shards.items():
    emit(key,shard)
emit('drills',index)
print('grammar',len(grammar),'phrases',len(phrases),'verb + particle/preposition',sum(p[2] for p in phrases),'drills',sum(counts.values()),'targets',len(index),'shards',len(shards))
print('contrasts',sum(bool(s[2] or s[3]) for d in entries.values() for s in d.get('senses',[])), 'pairs',len({v[0] for d in entries.values() for v in d.get('pairs',[])}))
print({k:sum(k in d for d in entries.values()) for k in ['levels','us','senses','local']})
