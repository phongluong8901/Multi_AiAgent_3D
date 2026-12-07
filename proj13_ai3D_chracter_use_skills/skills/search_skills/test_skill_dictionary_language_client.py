from skill_dictionary_language_client import DictionaryLanguageClient


def test_lookup_word_success(monkeypatch):
    c = DictionaryLanguageClient()
    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: [
            {
                "word": "serendipity",
                "phonetic": "/ˌsɛɹ.ənˈdɪp.ɪ.ti/",
                "phonetics": [
                    {"text": "/ˌsɛɹ.ənˈdɪp.ɪ.ti/", "audio": "https://audio.example/ser.mp3"}
                ],
                "meanings": [
                    {
                        "partOfSpeech": "noun",
                        "definitions": [
                            {
                                "definition": "Finding valuable things unexpectedly.",
                                "example": "Meeting her was pure serendipity.",
                            }
                        ],
                        "synonyms": ["fortune", "luck"],
                        "antonyms": ["misfortune"],
                    }
                ],
            }
        ],
    )
    res = c.lookup_word("serendipity")
    assert res["ok"] is True
    assert res["phonetic"] == "/ˌsɛɹ.ənˈdɪp.ɪ.ti/"
    assert res["audio_url"] == "https://audio.example/ser.mp3"
    assert res["meanings"][0]["part_of_speech"] == "noun"
    assert "fortune" in res["synonyms"]


def test_lookup_word_not_found_and_related(monkeypatch):
    c = DictionaryLanguageClient()
    monkeypatch.setattr(c, "_get_json", lambda url: None)
    nf = c.lookup_word("asdfghjklz")
    assert nf["ok"] is False

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: [{"word": "creativity", "score": 900}, {"word": "invention", "score": 850}],
    )
    rel = c.find_related_words("innovation", "synonyms", 5)
    assert rel["ok"] is True
    assert rel["count"] == 2
    assert rel["words"][0]["word"] == "creativity"


def test_translate_text(monkeypatch):
    c = DictionaryLanguageClient()
    assert c.translate_text("")["ok"] is False
    same = c.translate_text("Xin chao", "vi", "vi")
    assert same["ok"] is True and same["translated_text"] == "Xin chao"

    monkeypatch.setattr(
        c,
        "_get_json",
        lambda url: {
            "responseData": {"translatedText": "Xin chào thế giới"},
            "matches": [{"segment": "Hello world", "translation": "Xin chào thế giới", "quality": 99}],
        },
    )
    tr = c.translate_text("Hello world", "en", "vi")
    assert tr["ok"] is True
    assert tr["translated_text"] == "Xin chào thế giới"
