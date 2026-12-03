import re
from html.parser import HTMLParser
from typing import List, Dict, Any

TOOL_SCHEMA = {
    "name": "skill_web_markdown_article_clipper",
    "description": "Convert raw HTML web pages into clean LLM-ready Markdown.",
    "risk_level": "safe",
    "parameters": {
        "type": "object",
        "properties": {
            "action": {
                "type": "string",
                "enum": [
                    "html_to_clean_markdown",
                    "extract_article_metadata",
                    "strip_boilerplate_tags",
                    "chunk_markdown_for_llm"
                ]
            },
            "html": {"type": "string"},
            "markdown": {"type": "string"},
            "max_chars": {"type": "integer"}
        },
        "required": ["action"]
    }
}

class HTMLToMarkdownParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.markdown = []
        self.in_pre = False
        self.in_code = False
        self.current_tag = None

    def handle_starttag(self, tag, attrs):
        self.current_tag = tag
        if tag == 'h1':
            self.markdown.append('# ')
        elif tag == 'h2':
            self.markdown.append('## ')
        elif tag == 'h3':
            self.markdown.append('### ')
        elif tag == 'h4':
            self.markdown.append('#### ')
        elif tag == 'h5':
            self.markdown.append('##### ')
        elif tag == 'h6':
            self.markdown.append('###### ')
        elif tag == 'a':
            href = dict(attrs).get('href', '')
            self.markdown.append(f'[')
        elif tag == 'ul':
            self.markdown.append('\n')
        elif tag == 'li':
            self.markdown.append('- ')
        elif tag == 'pre':
            self.in_pre = True
        elif tag == 'code':
            self.in_code = True

    def handle_endtag(self, tag):
        if tag in ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']:
            self.markdown.append('\n')
        elif tag == 'a':
            self.markdown.append('](' + self.get_starttag_text().split('"')[1] + ')')
        elif tag == 'ul':
            self.markdown.append('\n')
        elif tag == 'pre':
            self.in_pre = False
        elif tag == 'code':
            self.in_code = False

    def handle_data(self, data):
        if self.in_pre or self.in_code:
            self.markdown.append(data)
        else:
            self.markdown.append(re.sub(r'\s+', ' ', data.strip()))

def strip_boilerplate_tags(html: str) -> str:
    cleaned_html = re.sub(r'<(script|style|nav|footer)[^>]*>.*?</\1>', '', html, flags=re.DOTALL | re.IGNORECASE)
    cleaned_html = re.sub(r'<div[^>]*class=["\'][^"\']*ad-banner[^"\']*["\'][^>]*>.*?</div>', '', cleaned_html, flags=re.DOTALL | re.IGNORECASE)
    return cleaned_html

def extract_article_metadata(html: str) -> Dict[str, str]:
    metadata = {}
    title_match = re.search(r'<title>(.*?)</title>', html, re.IGNORECASE)
    if title_match:
        metadata['title'] = title_match.group(1)
    description_match = re.search(r'<meta name="description" content="(.*?)">', html, re.IGNORECASE)
    if description_match:
        metadata['description'] = description_match.group(1)
    canonical_match = re.search(r'<link rel="canonical" href="(.*?)">', html, re.IGNORECASE)
    if canonical_match:
        metadata['canonical'] = canonical_match.group(1)
    og_title_match = re.search(r'<meta property="og:title" content="(.*?)">', html, re.IGNORECASE)
    if og_title_match:
        metadata['og_title'] = og_title_match.group(1)
    og_description_match = re.search(r'<meta property="og:description" content="(.*?)">', html, re.IGNORECASE)
    if og_description_match:
        metadata['og_description'] = og_description_match.group(1)
    return metadata

def html_to_clean_markdown(html: str) -> str:
    cleaned_html = strip_boilerplate_tags(html)
    parser = HTMLToMarkdownParser()
    parser.feed(cleaned_html)
    return ''.join(parser.markdown)

def chunk_markdown_for_llm(markdown: str, max_chars: int) -> List[str]:
    chunks = []
    
    # If a single line or segment exceeds max_chars (like a 100-char string of 'A's),
    # we must split it into chunks of at most max_chars.
    words_or_lines = markdown.split('\n')
    current_chunk = []
    current_length = 0

    def flush_chunk():
        nonlocal current_chunk, current_length
        if current_chunk:
            chunks.append('\n'.join(current_chunk))
            current_chunk = []
            current_length = 0

    for line in words_or_lines:
        # If line itself is longer than max_chars, split it into smaller pieces
        while len(line) > max_chars:
            flush_chunk()
            chunks.append(line[:max_chars])
            line = line[max_chars:]

        line_length = len(line)
        extra = 1 if current_chunk else 0
        if current_length + line_length + extra > max_chars:
            flush_chunk()
            extra = 0
            
        current_chunk.append(line)
        current_length += line_length + extra

    flush_chunk()
    return chunks

def execute(action: str = '', **kwargs) -> dict:
    if action == "strip_boilerplate_tags":
        html = kwargs.get("html", "")
        return {"ok": True, "html": strip_boilerplate_tags(html)}
    elif action == "extract_article_metadata":
        html = kwargs.get("html", "")
        return {"ok": True, "metadata": extract_article_metadata(html)}
    elif action == "html_to_clean_markdown":
        html = kwargs.get("html", "")
        return {"ok": True, "markdown": html_to_clean_markdown(html)}
    elif action == "chunk_markdown_for_llm":
        markdown = kwargs.get("markdown", "")
        max_chars = kwargs.get("max_chars", 100)
        return {"ok": True, "chunks": chunk_markdown_for_llm(markdown, max_chars)}
    else:
        return {"ok": False, "error": f"Unknown action: {action}"}
