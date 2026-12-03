import pytest
import skill_web_markdown_article_clipper as mod


def test_tool_schema_contract():
    """Verify that TOOL_SCHEMA is properly structured and contains all required actions."""
    schema = mod.TOOL_SCHEMA
    assert isinstance(schema, dict)
    assert schema.get("name") == "skill_web_markdown_article_clipper"

    params = schema.get("parameters", {})
    assert params.get("type") == "object"

    required_fields = params.get("required", [])
    assert "action" in required_fields

    properties = params.get("properties", {})
    action_prop = properties.get("action", {})
    enum_actions = action_prop.get("enum", [])

    expected_actions = [
        "html_to_clean_markdown",
        "extract_article_metadata",
        "strip_boilerplate_tags",
        "chunk_markdown_for_llm",
    ]
    for act in expected_actions:
        assert act in enum_actions


def test_unknown_action():
    """Verify that calling execute with an unknown action returns success=False / ok=False."""
    result = mod.execute(action="unknown_action_xyz")
    assert isinstance(result, dict)
    assert result.get("ok") is False
    assert "error" in result or "message" in result


def test_strip_boilerplate_tags():
    """Test stripping unwanted boilerplate tags (script, style, nav, footer, ads) from HTML."""
    sample_html = """
    <html>
        <head><style>body { color: red; }</style></head>
        <body>
            <nav>Navigation Bar</nav>
            <script>console.log('ads');</script>
            <div class="ad-banner">Buy stuff</div>
            <main>
                <h1>Main Article Title</h1>
                <p>This is the core content of the article.</p>
            </main>
            <footer>Footer content</footer>
        </body>
    </html>
    """
    result = mod.execute(action="strip_boilerplate_tags", html=sample_html)
    assert isinstance(result, dict)
    assert result.get("ok") is True

    cleaned = result.get("html", "")
    assert "Navigation Bar" not in cleaned
    assert "console.log" not in cleaned
    assert "Buy stuff" not in cleaned
    assert "Footer content" not in cleaned
    assert "Main Article Title" in cleaned
    assert "core content" in cleaned


def test_extract_article_metadata():
    """Test extracting title, meta description, canonical, and open graph tags."""
    sample_html = """
    <html>
        <head>
            <title>Test Article Title - MyBlog</title>
            <meta name="description" content="This is a summary of the test article.">
            <link rel="canonical" href="https://example.com/article">
            <meta property="og:title" content="OG Test Article Title">
            <meta property="og:description" content="OG summary description.">
        </head>
        <body>
            <h1>Page Heading</h1>
        </body>
    </html>
    """
    result = mod.execute(action="extract_article_metadata", html=sample_html)
    assert isinstance(result, dict)
    assert result.get("ok") is True

    metadata = result.get("metadata", {})
    assert metadata.get("title") == "Test Article Title - MyBlog"
    assert metadata.get("description") == "This is a summary of the test article."
    assert metadata.get("canonical") == "https://example.com/article"
    assert metadata.get("og_title") == "OG Test Article Title"
    assert metadata.get("og_description") == "OG summary description."


def test_html_to_clean_markdown():
    """Test converting raw HTML into clean LLM-ready Markdown preserving structure."""
    sample_html = """
    <html>
        <body>
            <nav>Skip this nav</nav>
            <h1>Heading One</h1>
            <p>Here is a paragraph with a <a href="https://example.com">link</a>.</p>
            <ul>
                <li>Item One</li>
                <li>Item Two</li>
            </ul>
            <pre><code>print("Hello World")</code></pre>
            <footer>Footer info</footer>
        </body>
    </html>
    """
    result = mod.execute(action="html_to_clean_markdown", html=sample_html)
    assert isinstance(result, dict)
    assert result.get("ok") is True

    markdown = result.get("markdown", "")
    assert "# Heading One" in markdown
    assert "[link](https://example.com)" in markdown
    assert "Item One" in markdown
    assert "print(\"Hello World\")" in markdown
    assert "Skip this nav" not in markdown
    assert "Footer info" not in markdown


def test_chunk_markdown_for_llm():
    """Test splitting long markdown content into token/char-bounded chunks."""
    long_markdown = "# Chunk 1\n\n" + ("A" * 100) + "\n\n# Chunk 2\n\n" + ("B" * 100)
    result = mod.execute(
        action="chunk_markdown_for_llm",
        markdown=long_markdown,
        max_chars=60,
    )
    assert isinstance(result, dict)
    assert result.get("ok") is True

    chunks = result.get("chunks", [])
    assert isinstance(chunks, list)
    assert len(chunks) > 1
    for chunk in chunks:
        assert isinstance(chunk, str)
        assert len(chunk) <= 65  # Allowing small margin depending on chunking strategy


def test_html_to_clean_markdown_edge_cases():
    """Test handling of empty or malformed HTML gracefully."""
    result = mod.execute(action="html_to_clean_markdown", html="")
    assert isinstance(result, dict)
    assert result.get("ok") is True
    assert result.get("markdown") == ""
