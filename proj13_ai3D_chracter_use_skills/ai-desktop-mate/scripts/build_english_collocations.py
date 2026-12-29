"""Run after build_english_wiki.py with the same .jsonl.gz argument.
Keep the definition attached to the exact source sense of each labelled example.
"""
import sys
import re
import gzip
import json
from pathlib import Path
from english_filter import safe

root=Path('public/dict/atlas')
records={}
with gzip.open(sys.argv[1]) as source:
    for raw in source:
        if b'"collocation"' not in raw:
            continue
        item=json.loads(raw)
        w=item.get('word','')
        if not re.fullmatch("[a-z][a-z'-]*",w) or item.get('lang_code')!='en' or not safe(w):continue
        for sense in item.get('senses',[]):
            if {'vulgar','offensive','slang','obsolete','archaic','derogatory','form-of'} & set(sense.get('tags',[])):continue
            definition=(sense.get('glosses') or [''])[0]
            if not 6<len(definition)<225 or not safe(definition):continue
            for example in sense.get('examples',[]):
                if example.get('type')!='example' or 'collocation' not in example.get('tags',[]):continue
                phrase=example.get('text','').strip()
                if not 2<=len(phrase.split())<=8 or not re.fullmatch(r"[a-zA-Z][a-zA-Z '-]{3,78}",phrase) or not safe(phrase):continue
                records.setdefault(phrase.lower(),['collocation',phrase,definition,[w]])
rows=sorted(records.values(),key=lambda v:v[1].lower())
(root/'collocations.json').write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),'utf8')
print('Distinct labelled collocations',len(rows))
